/**
 * Unit & integration tests for Cycle 86 Track 86B:
 * - Sector Concentration & Hidden Tech-Beta Guard (`PortfolioSectorBalanceStrip.tsx`)
 * - Pure sector classifier (`getPortfolioHoldingSector`) & calculator (`computePortfolioSectorBalance`)
 * - Live mount, interactive pills, and dynamic concentration updates inside `PortfolioCopilotPanel.tsx`
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearPortfolioCatalystCache } from "@/components/PortfolioCatalystRadar";
import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import {
  buildPortfolioSectorNoteSummary,
  buildSectorBalanceMarkdown,
  computePortfolioSectorBalance,
  computeSectorDiversificationScore,
  getPortfolioHoldingSector,
  PortfolioSectorBalanceStrip,
  type PortfolioSectorBalanceRowInput,
  type PortfolioSectorSlice,
  type PortfolioSectorSummary,
  type SectorDiversificationScore,
} from "@/components/PortfolioSectorBalanceStrip";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/portfolio",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
}));

function makeCard(
  overrides: Partial<SignalCard> & {
    ticker: string;
    signal: Signal;
    spot?: number;
    support?: number;
    resistance?: number;
  },
): SignalCard {
  const { ticker, signal, spot, support, resistance, ...rest } = overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;

  return {
    id: 1,
    ticker,
    run_id: "run-86b",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Sector momentum",
    key_risk: null,
    confidence: 0.85,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot: Object.keys(techRow).length > 1 ? [techRow] : [],
    created_at: "2026-12-23T00:00:00Z",
    status: "published",
    ...rest,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  resetPersonalRiskProfile();
  clearTickerNotes();
  clearTradeJournal();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 861,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 395,
        support: 365,
        resistance: 445,
      }),
      makeCard({
        id: 862,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 150,
        support: 135,
        resistance: 180,
      }),
      makeCard({
        id: 863,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 445,
        support: 420,
        resistance: 475,
      }),
      makeCard({
        id: 864,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 72,
        support: 65,
        resistance: 84,
      }),
      makeCard({
        id: 865,
        ticker: "AVGO",
        signal: "BULLISH",
        spot: 200,
        support: 180,
        resistance: 235,
      }),
    ],
    total: 5,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500000,
        count: 2,
        rows: [
          {
            ticker: "0700.HK",
            sectors: [],
            price: 395,
            change_1d_pct: 1.1,
            change_1w_pct: 2.3,
            volume: 11_000_000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 72,
            change_1d_pct: 0.4,
            change_1w_pct: 1.0,
            volume: 8_000_000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766500000,
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: [],
          price: 150,
          change_1d_pct: 1.6,
          change_1w_pct: 3.8,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 445,
          change_1d_pct: 0.6,
          change_1w_pct: 1.2,
          volume: 15_000_000,
          error: null,
        },
        {
          ticker: "AVGO",
          sectors: [],
          price: 200,
          change_1d_pct: 1.2,
          change_1w_pct: 2.4,
          volume: 12_000_000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-23T00:00:00Z",
    source: "yfinance",
    cached: true,
  });

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T00:00:00Z",
    items: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  resetPersonalRiskProfile();
  clearTickerNotes();
  clearTradeJournal();
});

// ── 1. Sector Classification (`getPortfolioHoldingSector`) ───────────────────

describe("getPortfolioHoldingSector", () => {
  it("maps canonical US & HKEX tickers accurately across all 7 sectors and falls back cleanly for unknown tickers", () => {
    // Core prompt verification cases
    expect(getPortfolioHoldingSector("0700.HK")).toBe(
      "China Internet & Platform",
    );
    expect(getPortfolioHoldingSector("1299.HK")).toBe(
      "Financials & Insurance",
    );
    expect(getPortfolioHoldingSector("NVDA")).toBe(
      "Semiconductors & AI Hardware",
    );
    expect(getPortfolioHoldingSector("MSFT")).toBe("Software & Cloud");
    expect(getPortfolioHoldingSector("LLY")).toBe("Healthcare & Biotech");
    expect(getPortfolioHoldingSector("UNKNOWN")).toBe("Other / Multi-Sector");

    // Additional US & HKEX canonical coverage + normalization
    expect(getPortfolioHoldingSector(" 0981.hk ")).toBe(
      "Semiconductors & AI Hardware",
    );
    expect(getPortfolioHoldingSector("700.hk")).toBe(
      "China Internet & Platform",
    );
    expect(getPortfolioHoldingSector("3690.HK")).toBe("Software & Cloud");
    expect(getPortfolioHoldingSector("PDD")).toBe("China Internet & Platform");
    expect(getPortfolioHoldingSector("BRK.B")).toBe("Financials & Insurance");
    expect(getPortfolioHoldingSector("2269.HK")).toBe("Healthcare & Biotech");
    expect(getPortfolioHoldingSector("1211.HK")).toBe("Consumer, Auto & EV");
    expect(getPortfolioHoldingSector("TSLA")).toBe("Consumer, Auto & EV");
    expect(getPortfolioHoldingSector("0941.HK")).toBe(
      "Energy, Telecom & Utilities",
    );
    expect(getPortfolioHoldingSector("XOM")).toBe(
      "Energy, Telecom & Utilities",
    );
    expect(getPortfolioHoldingSector("")).toBe("Other / Multi-Sector");
  });
});

// ── 2. Sector Balance & Concentration Engine (`computePortfolioSectorBalance`)

describe("computePortfolioSectorBalance", () => {
  it("computes sector weights in displayCurrency, sorts largest first, and detects balanced multi-sector portfolios", () => {
    // Total USD = $100,000 (FX = 7.80 -> HK$780,000)
    // Financials & Insurance: 1299.HK ($15k) + JPM ($15k) = $30k (30.0%)
    // Healthcare & Biotech: LLY ($25k) = $25k (25.0%)
    // Semiconductors & AI Hardware: NVDA ($20k) = $20k (20.0%) [Tech]
    // Consumer, Auto & EV: 1211.HK ($15k) = $15k (15.0%)
    // Energy, Telecom & Utilities: 0941.HK ($10k) = $10k (10.0%)
    // Tech cluster = 20.0% <= 65%, top sector = 30.0% <= 50% -> balanced!
    const rows: PortfolioSectorBalanceRowInput[] = [
      {
        ticker: "0941.HK",
        currency: "HKD",
        marketValueHkd: 78_000,
      },
      {
        ticker: "1299.HK",
        currency: "HKD",
        marketValueHkd: 117_000,
      },
      {
        ticker: "JPM",
        currency: "USD",
        marketValueUsd: 15_000,
      },
      {
        ticker: "LLY",
        currency: "USD",
        marketValueUsd: 25_000,
      },
      {
        ticker: "NVDA",
        currency: "USD",
        marketValueUsd: 20_000,
      },
      {
        ticker: "1211.HK",
        currency: "HKD",
        marketValueHkd: 117_000,
      },
    ];

    const usdSummary = computePortfolioSectorBalance(rows, 7.8, "USD");
    expect(usdSummary.totalInvestedDisplay).toBe(100_000);
    expect(usdSummary.sectorCount).toBe(5);
    expect(usdSummary.holdingCount).toBe(6);
    expect(usdSummary.sectors.map((s) => s.sector)).toEqual([
      "Financials & Insurance",
      "Healthcare & Biotech",
      "Semiconductors & AI Hardware",
      "Consumer, Auto & EV",
      "Energy, Telecom & Utilities",
    ]);
    expect(usdSummary.sectors.map((s) => s.weightPct)).toEqual([
      30, 25, 20, 15, 10,
    ]);
    expect(usdSummary.sectors[0].tickers).toEqual(["1299.HK", "JPM"]);
    expect(usdSummary.techClusterPct).toBe(20);
    expect(usdSummary.hasSingleSectorConcentration).toBe(false);
    expect(usdSummary.hasTechClusterConcentration).toBe(false);
    expect(usdSummary.hasSectorConcentration).toBe(false);

    // Same book in HKD converts seamlessly at FX = 7.80
    const hkdSummary = computePortfolioSectorBalance(rows, 7.8, "HKD");
    expect(hkdSummary.totalInvestedDisplay).toBe(780_000);
    expect(hkdSummary.topSector?.valueDisplay).toBe(234_000);
    expect(hkdSummary.topSector?.weightPct).toBe(30);
  });

  it("flags > 50% single-sector concentration even for non-tech sectors, while keeping exactly 50.0% balanced", () => {
    const concentratedFinancials = computePortfolioSectorBalance(
      [
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 35_000 },
        { ticker: "0005.HK", currency: "HKD", marketValueUsd: 20_000 },
        { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
        { ticker: "XOM", currency: "USD", marketValueUsd: 20_000 },
      ],
      7.78,
      "USD",
    );

    expect(concentratedFinancials.topSector?.sector).toBe(
      "Financials & Insurance",
    );
    expect(concentratedFinancials.topSector?.weightPct).toBe(55);
    expect(concentratedFinancials.techClusterPct).toBe(0);
    expect(concentratedFinancials.hasSingleSectorConcentration).toBe(true);
    expect(concentratedFinancials.hasTechClusterConcentration).toBe(false);
    expect(concentratedFinancials.hasSectorConcentration).toBe(true);

    // Exact 50.0% boundary is NOT > 50
    const boundary50 = computePortfolioSectorBalance(
      [
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 50_000 },
        { ticker: "LLY", currency: "USD", marketValueUsd: 50_000 },
      ],
      7.78,
      "USD",
    );
    expect(boundary50.topSector?.weightPct).toBe(50);
    expect(boundary50.hasSingleSectorConcentration).toBe(false);
    expect(boundary50.hasSectorConcentration).toBe(false);
  });

  it("flags > 65% hidden Tech / AI & Internet clustering even when every single sector is <= 50%, while keeping exact 65.0% balanced", () => {
    // Semis 24% + Software 23% + China Internet 21.4% = 68.4% Tech Cluster (each <= 50%)!
    const hiddenTechBeta = computePortfolioSectorBalance(
      [
        { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
        { ticker: "MSFT", currency: "USD", marketValueUsd: 23_000 },
        { ticker: "0700.HK", currency: "HKD", marketValueUsd: 21_400 },
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 16_600 },
        { ticker: "LLY", currency: "USD", marketValueUsd: 15_000 },
      ],
      7.78,
      "USD",
    );

    expect(hiddenTechBeta.topSector?.sector).toBe(
      "Semiconductors & AI Hardware",
    );
    expect(hiddenTechBeta.topSector?.weightPct).toBe(24);
    expect(hiddenTechBeta.techClusterPct).toBe(68.4);
    expect(hiddenTechBeta.techClusterTickers).toEqual([
      "NVDA",
      "MSFT",
      "0700.HK",
    ]);
    expect(hiddenTechBeta.hasSingleSectorConcentration).toBe(false);
    expect(hiddenTechBeta.hasTechClusterConcentration).toBe(true);
    expect(hiddenTechBeta.hasSectorConcentration).toBe(true);

    // Exact 65.0% Tech Cluster boundary is NOT > 65
    const boundary65 = computePortfolioSectorBalance(
      [
        { ticker: "NVDA", currency: "USD", marketValueUsd: 25_000 },
        { ticker: "MSFT", currency: "USD", marketValueUsd: 20_000 },
        { ticker: "0700.HK", currency: "HKD", marketValueUsd: 20_000 },
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 35_000 },
      ],
      7.78,
      "USD",
    );
    expect(boundary65.techClusterPct).toBe(65);
    expect(boundary65.hasTechClusterConcentration).toBe(false);
    expect(boundary65.hasSectorConcentration).toBe(false);
  });

  it("handles empty or zero-value input rows safely", () => {
    const empty = computePortfolioSectorBalance([], 7.78, "HKD");
    expect(empty.sectors).toEqual([]);
    expect(empty.topSector).toBeNull();
    expect(empty.hasSectorConcentration).toBe(false);
    expect(empty.techClusterPct).toBe(0);
  });
});

// ── 3. Standalone PortfolioSectorBalanceStrip UI Tests ───────────────────────

describe("PortfolioSectorBalanceStrip component", () => {
  it("returns null when rows are empty", () => {
    const { container } = render(
      <PortfolioSectorBalanceStrip
        rows={[]}
        displayCurrency="HKD"
        fxRate={7.78}
      />,
    );
    expect(container.firstChild).toBeNull();
    expect(
      screen.queryByTestId("portfolio-sector-balance-strip"),
    ).not.toBeInTheDocument();
  });

  it("renders solid opaque Light/Dark .al-magnetic-card surface (zero al-glass), hidden Tech-Beta amber warning, /sectors link, and interactive sector pill click showing exact tickers + tick sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 16_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 8_000 },
          { ticker: "MSFT", currency: "USD", marketValueUsd: 23_000 },
          { ticker: "0700.HK", currency: "HKD", marketValueUsd: 21_400 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 31_600 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    expect(strip).toBeInTheDocument();

    // Critical CI invariants: solid opaque Light/Dark surface, .al-magnetic-card, mobile-safe, ZERO .al-glass, ZERO backdrop-blur
    expect(strip.className).toContain("al-magnetic-card");
    expect(strip.className).toContain("bg-white");
    expect(strip.className).toContain("dark:bg-[#161e2e]");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.className).not.toContain("al-glass");
    expect(strip.className).not.toContain("backdrop-blur");
    expect(strip.querySelector(".al-glass")).toBeNull();
    expect(strip.innerHTML).not.toContain("al-glass");

    // Exact eyebrow copy
    expect(strip).toHaveTextContent(
      "SECTOR DIVERSIFICATION & HIDDEN TECH-BETA GUARD",
    );

    // Amber concentration warning for Tech & Internet Cluster 68.4% + 1-click Explore Sectors -> link (/sectors, print:hidden)
    const warning = screen.getByTestId("sector-concentration-warning");
    expect(warning).toHaveTextContent(
      "Tech & Internet Cluster 68.4% · High correlated beta",
    );
    expect(
      screen.queryByTestId("sector-concentration-balanced"),
    ).not.toBeInTheDocument();

    const exploreLink = screen.getByTestId("sector-explore-link");
    expect(exploreLink).toHaveTextContent("Explore Sectors →");
    expect(exploreLink).toHaveAttribute("href", "/sectors");
    expect(exploreLink.className).toContain("print:hidden");

    // Stacked sector ribbon has all 4 sectors
    expect(
      screen.getByTestId("sector-ribbon-segment-financials-insurance"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("sector-ribbon-segment-semiconductors-ai-hardware"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("sector-ribbon-segment-software-cloud"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("sector-ribbon-segment-china-internet-platform"),
    ).toBeInTheDocument();

    // Click Semiconductors & AI Hardware pill -> plays tick, pins pill, reveals exact holdings NVDA & AVGO
    const semisPill = screen.getByTestId(
      "sector-balance-pill-semiconductors-ai-hardware",
    );
    expect(semisPill).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(semisPill);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(semisPill).toHaveAttribute("aria-pressed", "true");

    const detail = screen.getByTestId("sector-balance-detail");
    expect(detail).toHaveTextContent("Semiconductors & AI Hardware");
    expect(detail).toHaveTextContent("$24,000 (24.0%)");
    expect(
      screen.getByTestId("sector-inspector-holding-NVDA"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      screen.getByTestId("sector-inspector-holding-AVGO"),
    ).toHaveAttribute("href", "/tickers?ticker=AVGO");

    // Click China Internet pill -> switches pinned detail to 0700.HK
    const chinaInternetPill = screen.getByTestId(
      "sector-balance-pill-china-internet-platform",
    );
    fireEvent.click(chinaInternetPill);
    expect(chinaInternetPill).toHaveAttribute("aria-pressed", "true");
    expect(semisPill).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("sector-inspector-holding-0700.HK"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    // Click again to unpin cleanly
    fireEvent.click(chinaInternetPill);
    expect(chinaInternetPill).toHaveAttribute("aria-pressed", "false");
    expect(detail).toHaveTextContent("Click or hover a sector pill");
  });

  it("renders calm Diversified badge when no sector exceeds 50% and Tech/Internet cluster is <= 65%", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 30_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
          { ticker: "NVDA", currency: "USD", marketValueUsd: 20_000 },
          { ticker: "1211.HK", currency: "HKD", marketValueUsd: 15_000 },
          { ticker: "0941.HK", currency: "HKD", marketValueUsd: 10_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    expect(
      screen.queryByTestId("sector-concentration-warning"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("sector-explore-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("sector-concentration-balanced"),
    ).toHaveTextContent("Diversified · 5 sectors · Max sector 30.0%");
    expect(
      screen.getByTestId("sector-tech-cluster-metric"),
    ).toHaveTextContent("20.0%");
  });
});

// ── 4. Live Mount Integration Inside PortfolioCopilotPanel ───────────────────

describe("PortfolioSectorBalanceStrip integration inside PortfolioCopilotPanel", () => {
  it("hides when empty, mounts between PortfolioExposureCard and PortfolioRecoveryStrip when holdings exist, updates dynamically on new holdings and currency toggle, and keeps zero al-glass", async () => {
    render(<PortfolioCopilotPanel />);

    // Hidden when empty
    expect(
      screen.queryByTestId("portfolio-sector-balance-strip"),
    ).not.toBeInTheDocument();

    // Load sample HK/US portfolio (0700.HK, NVDA, MSFT, 1299.HK)
    act(() => {
      loadSampleHkUsPortfolio();
      // Make NVDA underwater so PortfolioRecoveryStrip also mounts to verify exact DOM order
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 180,
        currency: "USD",
      });
      setPortfolioIdleCash({ idleCashUsd: 12_000, idleCashHkd: 120_000 });
    });

    expect(await screen.findByTestId("portfolio-exposure-card")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("portfolio-tab-risk"));

    const sectorStrip = await screen.findByTestId(
      "portfolio-sector-balance-strip",
    );
    const recoveryStrip = await screen.findByTestId("portfolio-recovery-strip");

    // Verify exact DOM order inside Risk & Stress tab: PortfolioSectorBalanceStrip -> PortfolioRecoveryStrip
    expect(
      sectorStrip.compareDocumentPosition(recoveryStrip) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Wait for live quotes hydration: sample book has 4 sectors (Tech cluster ~64.6% <= 65%, max sector ~38.9% <= 50% -> Diversified)
    await waitFor(() => {
      expect(
        screen.getByTestId("sector-concentration-balanced"),
      ).toHaveTextContent("Diversified · 4 sectors");
    });

    // Click China Internet pill -> shows 0700.HK in HK$ (default displayCurrency is HKD)
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-china-internet-platform"),
    );
    expect(screen.getByTestId("sector-balance-detail")).toHaveTextContent(
      "HK$",
    );
    expect(
      screen.getByTestId("sector-inspector-holding-0700.HK"),
    ).toBeInTheDocument();

    // Toggle currency to US$ Equiv -> detail strip switches to USD formatting
    fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
    expect(screen.getByTestId("sector-balance-detail")).toHaveTextContent("$");
    expect(screen.getByTestId("sector-balance-detail")).not.toHaveTextContent(
      "HK$",
    );

    // Add AVGO (Semiconductors & AI Hardware) -> pushes combined Tech / AI & Internet cluster > 65%!
    act(() => {
      upsertPortfolioHolding({
        ticker: "AVGO",
        shares: 50,
        avgCost: 190,
        currency: "USD",
      });
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("sector-concentration-warning"),
      ).toHaveTextContent("Tech & Internet Cluster");
    });
    expect(screen.getByTestId("sector-explore-link")).toHaveAttribute(
      "href",
      "/sectors",
    );

    // Zero .al-glass anywhere in PortfolioCopilotPanel
    expect(
      screen.getByTestId("portfolio-copilot-panel").querySelector(".al-glass"),
    ).toBeNull();
  });
});

// ── 5. Cycle 89C: Sector Compare Bridge & Copy Sector Mix Markdown ───────────

describe("Cycle 89C: PortfolioSectorBalanceStrip compare bridge & Copy Mix Markdown", () => {
  it("renders sector-balance-compare-btn with exact top-2 URL when an inspected sector has >= 2 holdings and omits it for single-holding sectors", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          // Semiconductors & AI Hardware has 3 holdings: AVGO ($12k), NVDA ($24k), AMD ($6k)
          // Sorted descending -> top 2 are NVDA then AVGO
          { ticker: "AMD", currency: "USD", marketValueUsd: 6_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 12_000 },
          { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
          // China Internet & Platform has 1 holding: 0700.HK ($28k)
          { ticker: "0700.HK", currency: "HKD", marketValueUsd: 28_000 },
          // Financials & Insurance has 2 holdings: 1299.HK ($18k), JPM ($12k)
          { ticker: "JPM", currency: "USD", marketValueUsd: 12_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 18_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    expect(strip.innerHTML).not.toContain("al-glass");

    // Idle state (no inspected sector) -> compare button not shown
    expect(
      screen.queryByTestId("sector-balance-compare-btn"),
    ).not.toBeInTheDocument();

    // Inspect Semiconductors & AI Hardware (3 holdings) -> Compare NVDA vs AVGO
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-semiconductors-ai-hardware"),
    );
    const semisCompare = screen.getByTestId("sector-balance-compare-btn");
    expect(semisCompare).toHaveTextContent("Compare NVDA vs AVGO");
    expect(semisCompare).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=AVGO",
    );
    expect(semisCompare.className).toContain("print:hidden");
    expect(semisCompare.className).toContain("shrink-0");
    expect(semisCompare.className).not.toContain("al-glass");
    expect(semisCompare.closest("button")).toBeNull();
    expect(semisCompare.querySelectorAll("button")).toHaveLength(0);

    // Inspect Financials & Insurance (2 holdings) -> Compare 1299.HK vs JPM
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-financials-insurance"),
    );
    const finCompare = screen.getByTestId("sector-balance-compare-btn");
    expect(finCompare).toHaveTextContent("Compare 1299.HK vs JPM");
    expect(finCompare).toHaveAttribute(
      "href",
      "/tickers?ticker=1299.HK&compare=JPM",
    );

    // Inspect China Internet & Platform (1 holding) -> compare button omitted
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-china-internet-platform"),
    );
    expect(
      screen.queryByTestId("sector-balance-compare-btn"),
    ).not.toBeInTheDocument();
  });

  it("builds a clean Markdown table + Tech / AI Cluster summary line via buildSectorBalanceMarkdown", () => {
    const fixedDate = new Date("2026-12-23T18:00:00.000Z");
    const summary: PortfolioSectorSummary = computePortfolioSectorBalance(
      [
        { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
        { ticker: "AVGO", currency: "USD", marketValueUsd: 16_000 },
        { ticker: "MSFT", currency: "USD", marketValueUsd: 15_000 },
        { ticker: "0700.HK", currency: "HKD", marketValueUsd: 15_000 },
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 30_000 },
      ],
      7.78,
      "USD",
    );

    const markdown = buildSectorBalanceMarkdown(summary, "$", fixedDate);
    expect(markdown).toContain(
      "# MarketPulse Portfolio Sector Balance (2026-12-23)",
    );
    expect(markdown).toContain(
      "Total Invested: $100,000 · 4 sectors · 5 holdings",
    );
    expect(markdown).toContain(
      "Tech / AI Cluster: 70.0% ($70,000) · High correlated beta (> 65% cap)",
    );
    expect(markdown).toContain("| Sector | Value | Weight | Holdings |");
    expect(markdown).toContain(
      "| Semiconductors & AI Hardware | $40,000 | 40.0% | NVDA (24.0%), AVGO (16.0%) |",
    );
    expect(markdown).toContain(
      "| Financials & Insurance | $30,000 | 30.0% | 1299.HK (30.0%) |",
    );
    expect(markdown).toContain(
      "| China Internet & Platform | $15,000 | 15.0% | 0700.HK (15.0%) |",
    );
    expect(markdown).toContain(
      "| Software & Cloud | $15,000 | 15.0% | MSFT (15.0%) |",
    );

    const emptySummary = computePortfolioSectorBalance([], 7.78, "HKD");
    const emptyMd = buildSectorBalanceMarkdown(emptySummary, "HK$", fixedDate);
    expect(emptyMd).toContain(
      "# MarketPulse Portfolio Sector Balance (2026-12-23)",
    );
    expect(emptyMd).toContain("_No invested sector holdings._");
  });

  it("copies full sector allocation Markdown via sector-balance-copy-btn with tick audio, 2s emerald ✓ Copied feedback, print:hidden, zero al-glass, and timer cleanup on unmount", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { unmount } = render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueHkd: 200_000 },
          { ticker: "AVGO", currency: "USD", marketValueHkd: 100_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueHkd: 200_000 },
        ]}
        displayCurrency="HKD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.querySelectorAll("a button")).toHaveLength(0);
    expect(strip.querySelectorAll("button a")).toHaveLength(0);

    const copyBtn = screen.getByTestId("sector-balance-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Mix");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("shrink-0");
    expect(copyBtn.className).not.toContain("al-glass");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMarkdown = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedMarkdown).toContain("| Sector | Value | Weight | Holdings |");
    expect(copiedMarkdown).toContain(
      "Tech / AI Cluster: 60.0% (HK$300,000) · Within 65% cap",
    );
    expect(copiedMarkdown).toContain(
      "| Semiconductors & AI Hardware | HK$300,000 | 60.0% | NVDA (40.0%), AVGO (20.0%) |",
    );
    expect(copiedMarkdown).toContain(
      "| Financials & Insurance | HK$200,000 | 40.0% | 1299.HK (40.0%) |",
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("✓ Copied");
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");

    // Still confirmed before 2s, reverts cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("✓ Copied");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Mix");
    expect(copyBtn.style.backgroundColor).toBe("");

    // Unmount with active timer -> cleans up cleanly without console errors
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("✓ Copied");
    unmount();
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});

// ── 6. Cycle 108A: Interactive Click-to-Inspect Sector Drilldown Panel ───────

describe("Cycle 108A: Interactive Click-to-Inspect Sector Drilldown Panel", () => {
  it("populates holdingDetails sorted descending by valueDisplay with exact weightOfInvestedPct while keeping all existing slice fields unchanged", () => {
    const summary = computePortfolioSectorBalance(
      [
        { ticker: "AMD", currency: "USD", marketValueUsd: 4_000 },
        { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
        { ticker: "AVGO", currency: "USD", marketValueUsd: 12_000 },
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 60_000 },
      ],
      7.8,
      "USD",
    );

    const semis: PortfolioSectorSlice | undefined = summary.sectors.find(
      (s) => s.slug === "semiconductors-ai-hardware",
    );
    expect(semis).toBeDefined();
    expect(semis?.sector).toBe("Semiconductors & AI Hardware");
    expect(semis?.isTechCluster).toBe(true);
    expect(semis?.valueDisplay).toBe(40_000);
    expect(semis?.weightPct).toBe(40);
    expect(semis?.tickers).toEqual(["NVDA", "AVGO", "AMD"]);
    expect(semis?.holdingCount).toBe(3);
    expect(semis?.holdingDetails).toEqual([
      { ticker: "NVDA", valueDisplay: 24_000, weightOfInvestedPct: 24 },
      { ticker: "AVGO", valueDisplay: 12_000, weightOfInvestedPct: 12 },
      { ticker: "AMD", valueDisplay: 4_000, weightOfInvestedPct: 4 },
    ]);

    const hkdSummary = computePortfolioSectorBalance(
      [
        { ticker: "NVDA", currency: "USD", marketValueUsd: 10_000 },
        { ticker: "1299.HK", currency: "HKD", marketValueHkd: 78_000 },
      ],
      7.8,
      "HKD",
    );
    const hkdSemis = hkdSummary.sectors.find(
      (s) => s.slug === "semiconductors-ai-hardware",
    );
    expect(hkdSemis?.holdingDetails).toEqual([
      { ticker: "NVDA", valueDisplay: 78_000, weightOfInvestedPct: 50 },
    ]);
  });

  it("opens solid opaque sector-balance-inspector on legend pill click with per-holding weights, formatted USD/HK$ values, Tech/AI Cluster badge, /tickers links, and brushed-gold active pill styling", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 16_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 60_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.8}
      />,
    );

    // Closed by default
    expect(
      screen.queryByTestId("sector-balance-inspector"),
    ).not.toBeInTheDocument();

    const semisPill = screen.getByTestId(
      "sector-balance-pill-semiconductors-ai-hardware",
    );
    expect(semisPill.tagName).toBe("BUTTON");
    expect(semisPill).toHaveAttribute("type", "button");
    expect(semisPill).toHaveAttribute("aria-pressed", "false");
    expect(semisPill.className).not.toContain("al-chip-btn");
    expect(semisPill.className).not.toContain("bg-[#fef9eb]");

    fireEvent.click(semisPill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(semisPill).toHaveAttribute("aria-pressed", "true");
    expect(semisPill.className).toContain("border-[var(--al-gold)]");
    expect(semisPill.className).toContain("bg-[#fef9eb]");
    expect(semisPill.className).toContain("text-[#7c5a00]");
    expect(semisPill.className).toContain("dark:bg-[#241d0c]");
    expect(semisPill.className).toContain("dark:text-[#f5d57a]");

    const inspector = screen.getByTestId("sector-balance-inspector");
    expect(inspector.className).toContain("rounded-xl");
    expect(inspector.className).toContain("border-[var(--al-outline)]");
    expect(inspector.className).toContain("bg-slate-50");
    expect(inspector.className).toContain("dark:bg-[#1e293b]");
    expect(inspector.className).not.toContain("al-glass");
    expect(inspector.className).not.toContain("backdrop-blur");
    expect(inspector).toHaveTextContent("Semiconductors & AI Hardware");
    expect(inspector).toHaveTextContent("$40,000 (40.0%)");
    expect(
      screen.getByTestId("sector-inspector-tech-badge"),
    ).toHaveTextContent("Tech/AI Cluster");

    const nvdaLink = screen.getByTestId("sector-inspector-holding-NVDA");
    expect(nvdaLink.tagName).toBe("A");
    expect(nvdaLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaLink).toHaveTextContent("NVDA");
    expect(nvdaLink).toHaveTextContent("24.0%");
    expect(nvdaLink).toHaveTextContent("$24,000");
    expect(nvdaLink.className).toContain("font-mono");
    expect(nvdaLink.className).toContain("tabular-nums");
    expect(nvdaLink.className).toContain("hover:border-[var(--al-gold)]");

    const avgoLink = screen.getByTestId("sector-inspector-holding-AVGO");
    expect(avgoLink).toHaveAttribute("href", "/tickers?ticker=AVGO");
    expect(avgoLink).toHaveTextContent("AVGO");
    expect(avgoLink).toHaveTextContent("16.0%");
    expect(avgoLink).toHaveTextContent("$16,000");

    // Switching displayCurrency to HKD updates inspector + holding chips live
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 16_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 60_000 },
        ]}
        displayCurrency="HKD"
        fxRate={7.8}
      />,
    );
    expect(screen.getByTestId("sector-balance-inspector")).toHaveTextContent(
      "HK$312,000 (40.0%)",
    );
    expect(
      screen.getByTestId("sector-inspector-holding-NVDA"),
    ).toHaveTextContent("HK$187,200");
  });

  it("opens, switches, and toggles closed when clicking stacked ribbon segments with tick sound and synced active styling", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 55_000 },
          { ticker: "0700.HK", currency: "HKD", marketValueUsd: 45_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const finSegment = screen.getByTestId(
      "sector-ribbon-segment-financials-insurance",
    );
    const chinaSegment = screen.getByTestId(
      "sector-ribbon-segment-china-internet-platform",
    );
    const finPill = screen.getByTestId(
      "sector-balance-pill-financials-insurance",
    );
    const chinaPill = screen.getByTestId(
      "sector-balance-pill-china-internet-platform",
    );

    expect(finSegment.tagName).toBe("BUTTON");
    expect(finSegment).toHaveAttribute("type", "button");
    expect(finSegment).toHaveAttribute("aria-pressed", "false");

    // 1. Click Financials ribbon segment -> opens non-tech inspector (no Tech/AI Cluster badge)
    fireEvent.click(finSegment);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(finSegment).toHaveAttribute("aria-pressed", "true");
    expect(finPill).toHaveAttribute("aria-pressed", "true");
    expect(finPill.className).toContain("bg-[#fef9eb]");
    expect(chinaSegment.style.opacity).toBe("0.32");

    const inspector = screen.getByTestId("sector-balance-inspector");
    expect(inspector).toHaveTextContent("Financials & Insurance");
    expect(inspector).toHaveTextContent("$55,000 (55.0%)");
    expect(
      screen.queryByTestId("sector-inspector-tech-badge"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("sector-inspector-holding-1299.HK"),
    ).toHaveTextContent("1299.HK");
    expect(
      screen.getByTestId("sector-inspector-holding-1299.HK"),
    ).toHaveTextContent("55.0%");
    expect(
      screen.getByTestId("sector-inspector-holding-1299.HK"),
    ).toHaveTextContent("$55,000");

    // 2. Click China Internet ribbon segment -> switches live + plays tick + moves gold highlight
    fireEvent.click(chinaSegment);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(chinaSegment).toHaveAttribute("aria-pressed", "true");
    expect(chinaPill).toHaveAttribute("aria-pressed", "true");
    expect(chinaPill.className).toContain("bg-[#fef9eb]");
    expect(finPill).toHaveAttribute("aria-pressed", "false");
    expect(finPill.className).not.toContain("bg-[#fef9eb]");
    expect(
      screen.getByTestId("sector-inspector-tech-badge"),
    ).toHaveTextContent("Tech/AI Cluster");
    expect(
      screen.getByTestId("sector-inspector-holding-0700.HK"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    // 3. Click active China Internet ribbon segment again -> toggles closed cleanly
    fireEvent.click(chinaSegment);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(chinaSegment).toHaveAttribute("aria-pressed", "false");
    expect(chinaPill).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByTestId("sector-balance-inspector"),
    ).not.toBeInTheDocument();
  });

  it("dismisses sector-balance-inspector cleanly via sector-inspector-close-btn and plays tick", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 70_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const semisPill = screen.getByTestId(
      "sector-balance-pill-semiconductors-ai-hardware",
    );
    fireEvent.click(semisPill);
    expect(screen.getByTestId("sector-balance-inspector")).toBeInTheDocument();

    const closeBtn = screen.getByTestId("sector-inspector-close-btn");
    expect(closeBtn.tagName).toBe("BUTTON");
    expect(closeBtn).toHaveAttribute("type", "button");
    expect(closeBtn).toHaveTextContent("Close");
    expect(closeBtn.className).toContain("print:hidden");

    fireEvent.click(closeBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(
      screen.queryByTestId("sector-balance-inspector"),
    ).not.toBeInTheDocument();
    expect(semisPill).toHaveAttribute("aria-pressed", "false");
    expect(semisPill.className).not.toContain("bg-[#fef9eb]");
  });

  it("auto-closes sector-balance-inspector safely when holdings change and remove the selected sector", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const { rerender } = render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 40_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 60_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    fireEvent.click(
      screen.getByTestId("sector-balance-pill-semiconductors-ai-hardware"),
    );
    expect(screen.getByTestId("sector-balance-inspector")).toHaveTextContent(
      "Semiconductors & AI Hardware",
    );

    // Holdings change: NVDA sold, leaving only Financials & Insurance
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[{ ticker: "1299.HK", currency: "HKD", marketValueUsd: 60_000 }]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    expect(
      screen.queryByTestId("sector-balance-inspector"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("sector-balance-pill-financials-insurance"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("enforces zero .al-glass, zero nested <a><button>, and mobile wrap-safe layout while sector-balance-inspector is open", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 20_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 15_000 },
          { ticker: "AMD", currency: "USD", marketValueUsd: 10_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 55_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    fireEvent.click(
      screen.getByTestId("sector-balance-pill-semiconductors-ai-hardware"),
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    const inspector = screen.getByTestId("sector-balance-inspector");

    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
    expect(strip.querySelector(".al-glass")).toBeNull();
    expect(strip.querySelectorAll("a button")).toHaveLength(0);
    expect(strip.querySelectorAll("button a")).toHaveLength(0);
    expect(inspector.className).toContain("min-w-0");
    expect(inspector.className).toContain("max-w-full");
  });
});

// ── 7. Cycle 123B: Effective Independent Sectors (HHI) & 1-Click Hide $ Mask ─

describe("Cycle 123B: Effective Independent Sectors (HHI) & 1-Click Hide $ Privacy Mask", () => {
  it("computes exact HHI, Effective Independent Sectors, tiers, and labels across empty, 1-sector, 2-equal, 4-equal, and unnormalized inputs", () => {
    const empty: SectorDiversificationScore =
      computeSectorDiversificationScore([]);
    expect(empty).toEqual({
      hhi: 0,
      effectiveSectors: 0,
      tier: "concentrated",
      label: "Concentrated",
    });

    const invalidOnly = computeSectorDiversificationScore([
      { weightPct: 0 },
      { weightPct: -25 },
      { weightPct: Number.NaN },
    ]);
    expect(invalidOnly).toEqual({
      hhi: 0,
      effectiveSectors: 0,
      tier: "concentrated",
      label: "Concentrated",
    });

    const oneSector = computeSectorDiversificationScore([{ weightPct: 100 }]);
    expect(oneSector).toEqual({
      hhi: 1,
      effectiveSectors: 1,
      tier: "concentrated",
      label: "Concentrated",
    });

    const twoEqual = computeSectorDiversificationScore([
      { weightPct: 50 },
      { weightPct: 50 },
    ]);
    expect(twoEqual).toEqual({
      hhi: 0.5,
      effectiveSectors: 2,
      tier: "moderate",
      label: "Moderate Spread",
    });

    const fourEqual = computeSectorDiversificationScore([
      { weightPct: 25 },
      { weightPct: 25 },
      { weightPct: 25 },
      { weightPct: 25 },
    ]);
    expect(fourEqual).toEqual({
      hhi: 0.25,
      effectiveSectors: 4,
      tier: "diversified",
      label: "Well Diversified",
    });

    // Normalizes positive weights that don't sum to 100% due to rounding drift
    const threeRounded = computeSectorDiversificationScore([
      { weightPct: 33.3 },
      { weightPct: 33.3 },
      { weightPct: 33.3 },
    ]);
    expect(threeRounded).toEqual({
      hhi: 0.333,
      effectiveSectors: 3,
      tier: "diversified",
      label: "Well Diversified",
    });
  });

  it("enforces exact tier thresholds at effectiveSectors >= 1.8 (moderate) and >= 3.0 (diversified)", () => {
    // 70 / 30 -> HHI = 0.49 + 0.09 = 0.580 -> 1 / 0.58 = 1.724 -> 1.7 (concentrated)
    const belowModerate = computeSectorDiversificationScore([
      { weightPct: 70 },
      { weightPct: 30 },
    ]);
    expect(belowModerate).toEqual({
      hhi: 0.58,
      effectiveSectors: 1.7,
      tier: "concentrated",
      label: "Concentrated",
    });

    // 66 / 34 -> HHI = 0.4356 + 0.1156 = 0.5512 -> 1 / 0.5512 = 1.814 -> 1.8 (moderate)
    const atModerate = computeSectorDiversificationScore([
      { weightPct: 66 },
      { weightPct: 34 },
    ]);
    expect(atModerate).toEqual({
      hhi: 0.551,
      effectiveSectors: 1.8,
      tier: "moderate",
      label: "Moderate Spread",
    });

    // 40 / 35 / 25 -> HHI = 0.16 + 0.1225 + 0.0625 = 0.345 -> 1 / 0.345 = 2.899 -> 2.9 (moderate)
    const belowDiversified = computeSectorDiversificationScore([
      { weightPct: 40 },
      { weightPct: 35 },
      { weightPct: 25 },
    ]);
    expect(belowDiversified).toEqual({
      hhi: 0.345,
      effectiveSectors: 2.9,
      tier: "moderate",
      label: "Moderate Spread",
    });
  });

  it("renders sector-balance-hhi-pill right beside sector-tech-cluster-metric and updates dynamically as holdings change", () => {
    const { rerender } = render(
      <PortfolioSectorBalanceStrip
        rows={[{ ticker: "NVDA", currency: "USD", marketValueUsd: 50_000 }]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const techPill = screen.getByTestId("sector-tech-cluster-metric");
    const hhiPill = screen.getByTestId("sector-balance-hhi-pill");
    expect(
      techPill.compareDocumentPosition(hhiPill) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // 1 sector -> 1.0 Concentrated
    expect(hhiPill).toHaveTextContent("Eff. Sectors");
    expect(hhiPill).toHaveTextContent("1.0");
    expect(hhiPill).toHaveAttribute("data-tier", "concentrated");
    expect(hhiPill).toHaveAttribute(
      "title",
      "Effective independent sector bets (1 / Σ w²) — Concentrated",
    );

    // 2 equal sectors -> 2.0 Moderate Spread
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 50_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 50_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );
    expect(hhiPill).toHaveTextContent("2.0");
    expect(hhiPill).toHaveAttribute("data-tier", "moderate");
    expect(hhiPill).toHaveAttribute(
      "title",
      "Effective independent sector bets (1 / Σ w²) — Moderate Spread",
    );

    // 4 equal sectors -> 4.0 Well Diversified
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 25_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 25_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );
    expect(hhiPill).toHaveTextContent("4.0");
    expect(hhiPill).toHaveAttribute("data-tier", "diversified");
    expect(hhiPill).toHaveAttribute(
      "title",
      "Effective independent sector bets (1 / Σ w²) — Well Diversified",
    );
  });

  it("masks dollar values inside expanded sector-balance-inspector with •••• via Hide $ while keeping % weights, HHI, Tech Cluster %, and ticker links visible with brushed-gold active contrast and tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 16_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 30_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 30_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.8}
      />,
    );

    const privacyBtn = screen.getByTestId("sector-balance-privacy-btn");
    const copyBtn = screen.getByTestId("sector-balance-copy-btn");

    // Placed right beside Copy Mix with print:hidden and solid neutral inactive surface
    expect(
      privacyBtn.compareDocumentPosition(copyBtn) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(privacyBtn.tagName).toBe("BUTTON");
    expect(privacyBtn).toHaveAttribute("type", "button");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn.className).toContain("al-print-hide");
    expect(privacyBtn.className).toContain("print:hidden");
    expect(privacyBtn.className).toContain("bg-slate-50");
    expect(privacyBtn.className).toContain("dark:bg-[#1e293b]");
    expect(privacyBtn.className).not.toContain("bg-[#fef9eb]");

    // Expand Semiconductors & AI Hardware inspector first
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-semiconductors-ai-hardware"),
    );
    const inspector = screen.getByTestId("sector-balance-inspector");
    expect(inspector).toHaveTextContent("$40,000 (40.0%)");
    expect(
      screen.getByTestId("sector-inspector-holding-NVDA"),
    ).toHaveTextContent("$24,000");
    expect(
      screen.getByTestId("sector-inspector-holding-AVGO"),
    ).toHaveTextContent("$16,000");

    // Toggle Hide $ ON -> plays tick, applies brushed-gold active contrast, masks inspector $ with ••••
    soundSpy.mockClear();
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("text-[#7c5a00]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

    // Sector total & every holding dollar amount masked; % weights, tickers, Tech Cluster %, and Eff. Sectors stay visible
    expect(inspector).toHaveTextContent("•••• (40.0%)");
    expect(inspector).not.toHaveTextContent("$40,000");
    expect(inspector).not.toHaveTextContent("$24,000");
    expect(inspector).not.toHaveTextContent("$16,000");

    const nvdaLink = screen.getByTestId("sector-inspector-holding-NVDA");
    expect(nvdaLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaLink).toHaveTextContent("NVDA");
    expect(nvdaLink).toHaveTextContent("24.0%");
    expect(nvdaLink).toHaveTextContent("••••");

    const avgoLink = screen.getByTestId("sector-inspector-holding-AVGO");
    expect(avgoLink).toHaveAttribute("href", "/tickers?ticker=AVGO");
    expect(avgoLink).toHaveTextContent("AVGO");
    expect(avgoLink).toHaveTextContent("16.0%");
    expect(avgoLink).toHaveTextContent("••••");

    expect(
      screen.getByTestId("sector-tech-cluster-metric"),
    ).toHaveTextContent("40.0%");
    expect(screen.getByTestId("sector-balance-hhi-pill")).toHaveTextContent(
      "2.9",
    );

    // Close inspector while Hide $ is ON -> idle footer also masks total invested with ••••
    fireEvent.click(screen.getByTestId("sector-inspector-close-btn"));
    const detail = screen.getByTestId("sector-balance-detail");
    expect(detail).toHaveTextContent("(•••• invested)");
    expect(detail).not.toHaveTextContent("$100,000");

    // Toggle Show $ back OFF -> restores dollar figures cleanly
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(detail).toHaveTextContent("($100,000 invested)");
  });

  it("includes Effective Independent Sectors in buildSectorBalanceMarkdown and redacts all dollar figures as [Hidden] when hideMoney is true", () => {
    const fixedDate = new Date("2026-12-24T12:00:00.000Z");
    const summary = computePortfolioSectorBalance(
      [
        { ticker: "NVDA", currency: "USD", marketValueUsd: 25_000 },
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 25_000 },
        { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
        { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
      ],
      7.78,
      "USD",
    );

    // Default unmasked Markdown includes Effective Independent Sectors
    const unmasked = buildSectorBalanceMarkdown(summary, "$", fixedDate);
    expect(unmasked).toContain(
      "Effective Independent Sectors: 4.0 (HHI 0.250) · Well Diversified",
    );
    expect(unmasked).toContain("Total Invested: $100,000");
    expect(unmasked).toContain("| Semiconductors & AI Hardware | $25,000 | 25.0% |");

    // Masked Markdown via options object { hideMoney: true } redacts all dollar values with [Hidden]
    const masked = buildSectorBalanceMarkdown(summary, "$", {
      hideMoney: true,
      now: fixedDate,
    });
    expect(masked).toContain(
      "# MarketPulse Portfolio Sector Balance (2026-12-24)",
    );
    expect(masked).toContain(
      "Total Invested: [Hidden] · 4 sectors · 4 holdings",
    );
    expect(masked).toContain(
      "Tech / AI Cluster: 25.0% ([Hidden]) · Within 65% cap",
    );
    expect(masked).toContain(
      "Effective Independent Sectors: 4.0 (HHI 0.250) · Well Diversified",
    );
    expect(masked).toContain(
      "| Semiconductors & AI Hardware | [Hidden] | 25.0% | NVDA (25.0%) |",
    );
    expect(masked).toContain(
      "| Financials & Insurance | [Hidden] | 25.0% | 1299.HK (25.0%) |",
    );
    expect(masked).not.toMatch(/\$|HK\$|100,000|25,000/);
  });

  it("wires Hide $ privacy state into Copy Mix so copied Markdown contains Effective Independent Sectors and [Hidden] with zero leaked dollar amounts", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueHkd: 250_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueHkd: 250_000 },
        ]}
        displayCurrency="HKD"
        fxRate={7.78}
      />,
    );

    // Enable Hide $
    fireEvent.click(screen.getByTestId("sector-balance-privacy-btn"));
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Click Copy Mix
    await act(async () => {
      fireEvent.click(screen.getByTestId("sector-balance-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copied = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copied).toContain(
      "Total Invested: [Hidden] · 2 sectors · 2 holdings",
    );
    expect(copied).toContain(
      "Tech / AI Cluster: 50.0% ([Hidden]) · Within 65% cap",
    );
    expect(copied).toContain(
      "Effective Independent Sectors: 2.0 (HHI 0.500) · Moderate Spread",
    );
    expect(copied).toContain(
      "| Semiconductors & AI Hardware | [Hidden] | 50.0% | NVDA (50.0%) |",
    );
    expect(copied).toContain(
      "| Financials & Insurance | [Hidden] | 50.0% | 1299.HK (50.0%) |",
    );
    expect(copied).not.toMatch(/HK\$|\$|500,000|250,000/);
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero duplicate visible checkmarks, print:hidden actions, and mobile wrap-safe containers", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 35_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 15_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 25_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    const hhiPill = screen.getByTestId("sector-balance-hhi-pill");
    const privacyBtn = screen.getByTestId("sector-balance-privacy-btn");
    const copyBtn = screen.getByTestId("sector-balance-copy-btn");

    // Open inspector, activate privacy mask, and trigger Copy Mix confirmed state
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-semiconductors-ai-hardware"),
    );
    fireEvent.click(privacyBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    // Zero .al-glass / backdrop-blur anywhere in DOM
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
    expect(strip.querySelector(".al-glass")).toBeNull();

    // Print hiding on interactive privacy & copy buttons, solid opaque HHI pill stays printable
    expect(privacyBtn.className).toContain("al-print-hide");
    expect(privacyBtn.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");
    expect(hhiPill.className).not.toContain("print:hidden");

    // Zero duplicate visible checkmarks on confirmed Copy Mix button (1 SVG Check icon + sr-only ✓ only)
    const visibleTextNodes = Array.from(copyBtn.querySelectorAll("span"))
      .filter((el) => !el.className.includes("sr-only"))
      .map((el) => el.textContent ?? "")
      .join("");
    expect(visibleTextNodes).not.toContain("✓✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    // Mobile wrap safety at 390x844
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(hhiPill.parentElement?.className).toContain("flex-wrap");
    expect(hhiPill.parentElement?.className).toContain("min-w-0");
    expect(hhiPill.parentElement?.className).toContain("max-w-full");
    expect(strip.querySelectorAll("a button")).toHaveLength(0);
    expect(strip.querySelectorAll("button a")).toHaveLength(0);
  });

  it("mounts sector-balance-hhi-pill and sector-balance-privacy-btn inside PortfolioCopilotPanel and updates Eff. Sectors live as holdings change", async () => {
    render(<PortfolioCopilotPanel />);

    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 100,
        avgCost: 140,
        currency: "USD",
      });
    });

    fireEvent.click(await screen.findByTestId("portfolio-tab-risk"));
    const hhiPill = await screen.findByTestId("sector-balance-hhi-pill");
    expect(hhiPill).toHaveTextContent("Eff. Sectors");
    expect(hhiPill).toHaveTextContent("1.0");
    expect(
      screen.getByTestId("sector-balance-privacy-btn"),
    ).toHaveTextContent("Hide $");

    // Add 3 additional sectors -> Eff. Sectors increases well above 1.0
    act(() => {
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 300,
        avgCost: 380,
        currency: "HKD",
      });
      upsertPortfolioHolding({
        ticker: "1299.HK",
        shares: 1500,
        avgCost: 70,
        currency: "HKD",
      });
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 35,
        avgCost: 430,
        currency: "USD",
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId("sector-balance-hhi-pill")).toHaveAttribute(
        "data-tier",
        "diversified",
      );
    });
  });
});

// ── 8. Cycle 136 Track 136B: Privacy-Safe 1-Click Save Sector Mix Note ───────

describe("Cycle 136 Track 136B: buildPortfolioSectorNoteSummary pure helper", () => {
  it("formats a concentrated US Tech portfolio with [Sector Mix] prefix, lead sector weight %, CONCENTRATED status, Tech Cluster %, HHI Eff. sectors, total sector count, and zero $/HK$ leaks", () => {
    const summary = computePortfolioSectorBalance(
      [
        { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
        { ticker: "AVGO", currency: "USD", marketValueUsd: 16_000 },
        { ticker: "MSFT", currency: "USD", marketValueUsd: 15_000 },
        { ticker: "0700.HK", currency: "HKD", marketValueUsd: 15_000 },
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 30_000 },
      ],
      7.78,
      "USD",
    );

    const note = buildPortfolioSectorNoteSummary(summary);
    expect(note).toBe(
      "[Sector Mix] NVDA leads Semiconductors & AI Hardware 40.0% (CONCENTRATED) · Tech Cluster 70.0% · Eff. 3.4 sectors (4 sectors)",
    );
    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(note).not.toMatch(/[\r\n]/);
    expect(note).not.toContain("$");
    expect(note).not.toContain("HK$");
    expect(note).not.toContain("24,000");
    expect(note).not.toContain("40,000");
    expect(note).not.toContain("100,000");
  });

  it("handles diversified HKEX .HK lead tickers as Balanced, omits Tech Cluster when techClusterPct is 0, and leaks zero HK$/USD balances", () => {
    const diversifiedHk = computePortfolioSectorBalance(
      [
        { ticker: "1299.HK", currency: "HKD", marketValueHkd: 156_000 },
        { ticker: "JPM", currency: "USD", marketValueUsd: 10_000 },
        { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
        { ticker: "NVDA", currency: "USD", marketValueUsd: 20_000 },
        { ticker: "1211.HK", currency: "HKD", marketValueHkd: 117_000 },
        { ticker: "0941.HK", currency: "HKD", marketValueHkd: 78_000 },
      ],
      7.8,
      "HKD",
    );

    const balancedNote = buildPortfolioSectorNoteSummary(diversifiedHk);
    expect(balancedNote).toContain(
      "[Sector Mix] 1299.HK leads Financials & Insurance 30.0% (Balanced)",
    );
    expect(balancedNote).toContain("Tech Cluster 20.0%");
    expect(balancedNote).toContain("Eff. 4.4 sectors (5 sectors)");
    expect(balancedNote).not.toContain("CONCENTRATED");
    expect(balancedNote).not.toContain("$");
    expect(balancedNote).not.toContain("HK$");
    expect(balancedNote).not.toContain("156,000");
    expect(balancedNote).not.toContain("780,000");

    // Non-tech concentrated book (techClusterPct === 0) omits Tech Cluster segment
    const zeroTech = computePortfolioSectorBalance(
      [
        { ticker: "1299.HK", currency: "HKD", marketValueHkd: 429_000 },
        { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
        { ticker: "XOM", currency: "USD", marketValueUsd: 20_000 },
      ],
      7.8,
      "HKD",
    );

    const zeroTechNote = buildPortfolioSectorNoteSummary(zeroTech);
    expect(zeroTechNote).toContain(
      "[Sector Mix] 1299.HK leads Financials & Insurance 55.0% (CONCENTRATED)",
    );
    expect(zeroTechNote).not.toContain("Tech Cluster");
    expect(zeroTechNote).toContain("Eff. 2.5 sectors (3 sectors)");
    expect(zeroTechNote).not.toContain("$");
    expect(zeroTechNote).not.toContain("HK$");
    expect(zeroTechNote).not.toContain("429,000");
  });

  it("returns empty string when topSector is null or has no tickers, and caps oversized text strictly at 200 chars with clean ellipsis truncation", () => {
    const emptySummary = computePortfolioSectorBalance([], 7.78, "HKD");
    expect(buildPortfolioSectorNoteSummary(emptySummary)).toBe("");

    const baseSummary = computePortfolioSectorBalance(
      [{ ticker: "NVDA", currency: "USD", marketValueUsd: 50_000 }],
      7.78,
      "USD",
    );
    expect(
      buildPortfolioSectorNoteSummary({
        ...baseSummary,
        topSector: baseSummary.topSector
          ? { ...baseSummary.topSector, tickers: [] }
          : null,
      }),
    ).toBe("");

    const oversizedTicker = `MEGA${"X".repeat(175)}`;
    const oversizedSummary: PortfolioSectorSummary = {
      ...baseSummary,
      topSector: baseSummary.topSector
        ? {
            ...baseSummary.topSector,
            tickers: [oversizedTicker],
          }
        : null,
    };

    const truncated = buildPortfolioSectorNoteSummary(oversizedSummary);
    expect(truncated.startsWith("[Sector Mix] ")).toBe(true);
    expect(truncated.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(truncated.endsWith("…")).toBe(true);
    expect(truncated).not.toMatch(/[\r\n]/);
    expect(truncated).not.toContain("$");
    expect(truncated).not.toContain("HK$");
  });
});

describe("Cycle 136 Track 136B: PortfolioSectorBalanceStrip Save Note button", () => {
  it("hides sector-balance-save-note-btn when 0 holdings exist and renders a solid non-glass print:hidden pill beside Copy Mix when holdings exist", () => {
    const { rerender } = render(
      <PortfolioSectorBalanceStrip
        rows={[]}
        displayCurrency="HKD"
        fxRate={7.78}
      />,
    );
    expect(
      screen.queryByTestId("sector-balance-save-note-btn"),
    ).not.toBeInTheDocument();

    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 35_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 25_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 20_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 20_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const copyBtn = screen.getByTestId("sector-balance-copy-btn");
    const saveBtn = screen.getByTestId("sector-balance-save-note-btn");

    expect(
      copyBtn.compareDocumentPosition(saveBtn) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(saveBtn.tagName).toBe("BUTTON");
    expect(saveBtn).toHaveAttribute("type", "button");
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn.textContent).toBe("Save Note");
    expect(saveBtn.className).toContain("al-chip-btn");
    expect(saveBtn.className).toContain("al-print-hide");
    expect(saveBtn.className).toContain("print:hidden");
    expect(saveBtn.className).toContain("shrink-0");
    expect(saveBtn.className).toContain("whitespace-nowrap");
    expect(saveBtn.className).not.toContain("al-glass");
    expect(saveBtn.className).not.toContain("backdrop-blur");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveBtn.parentElement?.className).toContain("min-w-0");
    expect(saveBtn.parentElement?.className).toContain("max-w-full");
    expect(saveBtn.parentElement?.className).toContain("flex-wrap");
  });

  it("persists note under US lead ticker (NVDA), plays complete sound, flips to single-SVG emerald Saved with zero literal ✓, and reverts after 2000ms", () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 40_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 15_000 },
          { ticker: "MSFT", currency: "USD", marketValueUsd: 15_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 30_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const saveBtn = screen.getByTestId("sector-balance-save-note-btn");
    fireEvent.click(saveBtn);

    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved?.ticker).toBe("NVDA");
    expect(saved?.note).toBe(
      "[Sector Mix] NVDA leads Semiconductors & AI Hardware 55.0% (CONCENTRATED) · Tech Cluster 70.0% · Eff. 2.4 sectors (3 sectors)",
    );
    expect(saved?.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(saved?.note).not.toContain("$");
    expect(saved?.note).not.toContain("HK$");

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(saveBtn.style.color).toBe("var(--al-green-fg)");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn.textContent).toBe("Save Note");
    expect(saveBtn.style.backgroundColor).toBe("");
  });

  it("saves privacy-safe sector mix note under HKEX .HK lead ticker (0700.HK) with complete sound and zero HK$ balance leaks", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "0700.HK", currency: "HKD", marketValueHkd: 390_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueHkd: 234_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 20_000 },
        ]}
        displayCurrency="HKD"
        fxRate={7.8}
      />,
    );

    const saveBtn = screen.getByTestId("sector-balance-save-note-btn");
    fireEvent.click(saveBtn);

    const saved = getTickerNote("0700.HK");
    expect(saved).not.toBeNull();
    expect(saved?.ticker).toBe("0700.HK");
    expect(saved?.note).toContain(
      "[Sector Mix] 0700.HK leads China Internet & Platform 50.0% (Balanced)",
    );
    expect(saved?.note).toContain("Tech Cluster 50.0%");
    expect(saved?.note).toContain("Eff. 2.6 sectors (3 sectors)");
    expect(saved?.note).not.toContain("HK$");
    expect(saved?.note).not.toContain("$");
    expect(saved?.note).not.toContain("390,000");
    expect(saved?.note).not.toContain("234,000");
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved");
    expect(saveBtn.textContent).not.toContain("✓");
  });

  it("auto-resets Saved state cleanly via scoped key when lead ticker or sector count changes without useEffect setState", () => {
    vi.useFakeTimers();
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const { rerender } = render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 60_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 40_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const saveBtn = screen.getByTestId("sector-balance-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved");

    // 1. Sector count changes (2 -> 3) while lead ticker remains NVDA -> immediate reset
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 60_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 25_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 15_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn.textContent).toBe("Save Note");

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")?.note).toContain("(3 sectors)");

    // 2. Lead ticker & sector change to 0700.HK -> immediate reset
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "0700.HK", currency: "HKD", marketValueUsd: 65_000 },
          { ticker: "NVDA", currency: "USD", marketValueUsd: 20_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 15_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn.textContent).toBe("Save Note");

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("0700.HK")?.note).toContain(
      "[Sector Mix] 0700.HK leads China Internet & Platform 65.0% (CONCENTRATED)",
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("stays strictly privacy-safe with zero $/HK$ leaks both when Hide $ is OFF and when toggled ON", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "0700.HK", currency: "HKD", marketValueHkd: 420_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueHkd: 280_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="HKD"
        fxRate={7.8}
      />,
    );

    const privacyBtn = screen.getByTestId("sector-balance-privacy-btn");
    const saveBtn = screen.getByTestId("sector-balance-save-note-btn");

    // Default Hide $ OFF
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(saveBtn);
    const noteWithHideOff = getTickerNote("0700.HK")?.note ?? "";
    expect(noteWithHideOff).toContain("[Sector Mix] 0700.HK leads");
    expect(noteWithHideOff).not.toContain("$");
    expect(noteWithHideOff).not.toContain("HK$");
    expect(noteWithHideOff).not.toContain("420,000");
    expect(noteWithHideOff).not.toContain("280,000");

    // Toggle Hide $ ON -> saved note stays identical and 100% privacy-safe
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(saveBtn);
    const noteWithHideOn = getTickerNote("0700.HK")?.note ?? "";
    expect(noteWithHideOn).toBe(noteWithHideOff);
    expect(noteWithHideOn).not.toContain("$");
    expect(noteWithHideOn).not.toContain("HK$");
    expect(noteWithHideOn).not.toContain("420,000");
    expect(noteWithHideOn).not.toContain("••••");
  });

  it("cleans up the 2000ms Save Note confirmation timer on unmount and enforces zero .al-glass, zero backdrop-blur, and print:hidden invariants", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const { unmount } = render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 45_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 35_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 20_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    const saveBtn = screen.getByTestId("sector-balance-save-note-btn");

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);

    // Engineering & UI craft invariants
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
    expect(strip.querySelector(".al-glass")).toBeNull();
    expect(saveBtn.className).toContain("al-print-hide");
    expect(saveBtn.className).toContain("print:hidden");
    expect(strip.querySelectorAll("a button")).toHaveLength(0);
    expect(strip.querySelectorAll("button a")).toHaveLength(0);

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
