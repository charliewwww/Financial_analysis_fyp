/**
 * Unit & integration tests for Cycle 195 — Track 195B (222nd Vitest suite):
 * Radical Conciseness & Clean 3-Tab Progressive Disclosure for Single-Stock
 * Decision Desk (`frontend/src/components/TickerBoard.tsx`).
 *
 * Covers:
 * - Exported `DeskWorkspaceTab` type and `resolveDeskTabFromHash` pure helper
 * - Default `Overview` tab (AnalystDebateStrip + 4 Specialist Cards + quick-switch strip)
 *   keeping heavy panels (`FullResearchDossierPanel`, `TradeDisciplinePlanner`,
 *   `FactorAngleMatrix`, `HorizonCard`, `MarketNewsPanel`, `TrustChecklist`,
 *   `DecisionBrief`, `ChiefVerdictPanel`) unmounted until selected
 * - Concise word-count budget (< 950 visible words on initial Overview mount)
 * - Brushed-gold active Light/Dark styling, `playDeskSound("tick")` strictly on tab change,
 *   and keyboard arrow/Home/End tablist navigation
 * - Initial URL `#hash` deep links & live `hashchange` auto-switching
 * - Per-ticker reset to `Overview` without `useEffect` `setState`
 * - Seamless `TickerDeskJumpBar` & `DecisionHero` section jump sync
 * - Zero duplicate DOM IDs, zero legacy frosted-glass/blur classes, zero duplicate checkmarks,
 *   zero nested interactive elements, and mobile 390x844 `min-w-0 max-w-full flex-wrap` safety.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearTickerHeroCatalystCache,
  clearTickerHeroQuoteCache,
  resolveDeskTabFromHash,
  TickerBoard,
  type DeskWorkspaceTab,
} from "@/components/TickerBoard";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as deskAudio from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchRuns: vi.fn(),
  fetchRun: vi.fn(),
  fetchMe: vi.fn(),
  fetchMarkets: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchTickerDossier: vi.fn(async () => null),
  generateTickerDossier: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & foundry checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Price trend & technicals",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation & margin durability",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside catalysts & tail risk",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 5001,
    ticker: "NVDA",
    run_id: "run-5001",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "Blackwell rack deliveries accelerate datacenter revenue.",
    key_catalyst: "Hyperscaler AI capex guidance raised 18% YoY.",
    key_risk: "Daily close below $180.00 invalidates breakout.",
    confidence: 0.9,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS wafer capacity booked." },
    ],
    horizons: {
      short: { stance: "BUY", conviction: 4, why: "Trend holds above 20d SMA." },
      medium: { stance: "BUY", conviction: 5, why: "Blackwell ramp sustains margins." },
      long: { stance: "HOLD", conviction: 3, why: "ASIC competition builds in FY28." },
    },
    price_snapshot: [
      {
        ticker: "NVDA",
        currency: "USD",
        price: 196.4,
        change_1d_pct: 1.8,
        change_1w_pct: 4.2,
        volume: 42_000_000,
        market_cap: 4_820_000_000_000,
        pe_ratio: 31.4,
      },
    ],
    technical_snapshot: [
      {
        ticker: "NVDA",
        current_price: 196.4,
        trend: "bullish",
        rsi_14: 56.2,
        macd_signal: "bullish",
        sma_20: 191.2,
        sma_50: 184.5,
        support_level: 182.0,
        resistance_level: 224.0,
      },
    ],
    sources: [
      {
        url: "https://www.reuters.com/technology/nvda-blackwell",
        title: "NVIDIA Blackwell rack shipments ramp",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [
      { claim: "Data Center revenue +42% YoY", verified: true, source: "SEC 10-Q" },
    ],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-24T09:00:00Z",
    status: "active",
    ...overrides,
  };
}

const NVDA_FOUR_CARDS: SignalCard[] = [
  makeCard({ id: 5001, agent_id: 1, signal: "BULLISH", conviction: 5, confidence: 0.91 }),
  makeCard({
    id: 5002,
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.87,
    one_line: "Price holds cleanly above 20d and 50d moving averages.",
  }),
  makeCard({
    id: 5003,
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.84,
    one_line: "31x P/E reflects near-term hyperscaler upside.",
  }),
  makeCard({
    id: 5004,
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.85,
    one_line: "Export licensing rules cap upside asymmetry.",
  }),
];

const HK_TENCENT_CARD: SignalCard = makeCard({
  id: 6001,
  ticker: "0700.HK",
  run_id: "run-6001",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 4,
  confidence: 0.88,
  one_line: "WeChat Video Accounts monetization lifts ad margins.",
  key_catalyst: "Mini-shop GMV expands 24% YoY.",
  key_risk: "Close below HK$334.00 breaks 50d trend.",
  price_snapshot: [{ ticker: "0700.HK", currency: "HKD", price: 358.0, change_1d_pct: 1.2 }],
  technical_snapshot: [
    {
      ticker: "0700.HK",
      current_price: 358.0,
      sma_20: 350.0,
      sma_50: 340.0,
      support_level: 334.0,
      resistance_level: 398.0,
      rsi_14: 54.0,
    },
  ],
});

function createWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{children}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>
    );
  };
}

async function mockBoardApis(
  signalsByTicker: Record<string, SignalCard[]> = { NVDA: NVDA_FOUR_CARDS },
) {
  const api = await import("@/lib/api");
  vi.mocked(api.fetchMe).mockResolvedValue({
    id: 1,
    email: "desk@fund.io",
    username: "DeskLead",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: null,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
  vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
    const key = (params?.ticker ?? "NVDA").trim().toUpperCase();
    const items = signalsByTicker[key] ?? [];
    return {
      items,
      total: items.length,
      page: 1,
      page_size: params?.page_size ?? 50,
    };
  });
  vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
    const all = Object.values(signalsByTicker).flat();
    return all.find((card) => card.id === id) ?? all[0] ?? makeCard();
  });
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarkets).mockResolvedValue([]);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-24T09:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766566800,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    sectors: [],
  });
  vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);
  return api;
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
});

afterEach(() => {
  cleanup();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Hash-Resolution Helper (3 tests) ─────────────────────────────────

describe("resolveDeskTabFromHash", () => {
  // 1
  it("maps #trade-discipline-planner and #factor-angle-matrix (with or without leading #) to 'plan'", () => {
    const expected: DeskWorkspaceTab = "plan";
    expect(resolveDeskTabFromHash("#trade-discipline-planner")).toBe(expected);
    expect(resolveDeskTabFromHash("trade-discipline-planner")).toBe(expected);
    expect(resolveDeskTabFromHash("#factor-angle-matrix")).toBe(expected);
    expect(resolveDeskTabFromHash("  #FACTOR-ANGLE-MATRIX  ")).toBe(expected);
  });

  // 2
  it("maps #full-research-dossier, #research-dossier-panel, and #trust-checklist to 'dossier'", () => {
    const expected: DeskWorkspaceTab = "dossier";
    expect(resolveDeskTabFromHash("#full-research-dossier")).toBe(expected);
    expect(resolveDeskTabFromHash("#research-dossier-panel")).toBe(expected);
    expect(resolveDeskTabFromHash("research-dossier-panel")).toBe(expected);
    expect(resolveDeskTabFromHash("#trust-checklist")).toBe(expected);
  });

  // 3
  it("maps overview section hashes to 'overview' and returns null for empty or unrecognized hashes", () => {
    expect(resolveDeskTabFromHash("#desk-specialist-cards")).toBe("overview");
    expect(resolveDeskTabFromHash("#specialist-debate-matrix")).toBe("overview");
    expect(resolveDeskTabFromHash("#desk-verdict-hero")).toBe("overview");
    expect(resolveDeskTabFromHash("")).toBeNull();
    expect(resolveDeskTabFromHash("#")).toBeNull();
    expect(resolveDeskTabFromHash(null)).toBeNull();
    expect(resolveDeskTabFromHash(undefined)).toBeNull();
    expect(resolveDeskTabFromHash("#unknown-section")).toBeNull();
  });
});

// ── 2. Clean 3-Tab Workspace Rendering, Switching & Conciseness (7 tests) ────

describe("TickerBoard 3-tab progressive disclosure workspace", () => {
  // 4
  it("renders desk-workspace-tabs with Overview selected by default, high-contrast brushed-gold active styling, AnalystDebateStrip, and 4 Specialist Cards", async () => {
    await mockBoardApis();
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const tabList = await screen.findByTestId("desk-workspace-tabs");
    expect(tabList).toHaveAttribute("role", "tablist");
    expect(tabList).toHaveAttribute(
      "aria-label",
      "Single-stock workspace sections",
    );
    expect(tabList.className).toContain("al-print-hide");
    expect(tabList.className).toContain("print:hidden");

    const overviewTab = within(tabList).getByTestId("desk-tab-overview");
    const dossierTab = within(tabList).getByTestId("desk-tab-dossier");
    const planTab = within(tabList).getByTestId("desk-tab-plan");

    expect(overviewTab).toHaveTextContent("Overview");
    expect(dossierTab).toHaveTextContent("Full Dossier");
    expect(planTab).toHaveTextContent("Trade Plan & Factors");

    expect(overviewTab).toHaveAttribute("role", "tab");
    expect(overviewTab).toHaveAttribute("aria-selected", "true");
    expect(overviewTab).toHaveAttribute("data-active", "true");
    expect(overviewTab.className).toContain("border-[var(--al-gold)]");
    expect(overviewTab.className).toContain("bg-[#fef9eb]");
    expect(overviewTab.className).toContain("text-[#7c5a00]");
    expect(overviewTab.className).toContain("dark:bg-[#241d0c]");
    expect(overviewTab.className).toContain("dark:text-[#f5d57a]");

    expect(dossierTab).toHaveAttribute("aria-selected", "false");
    expect(planTab).toHaveAttribute("aria-selected", "false");

    const panel = screen.getByTestId("desk-workspace-panel");
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("data-active-tab", "overview");
    expect(document.getElementById("specialist-debate-matrix")).not.toBeNull();
    expect(screen.getByTestId("desk-lane-card-1")).toBeInTheDocument();
    expect(screen.getByTestId("desk-lane-card-2")).toBeInTheDocument();
    expect(screen.getByTestId("desk-lane-card-3")).toBeInTheDocument();
    expect(screen.getByTestId("desk-lane-card-4")).toBeInTheDocument();
  });

  // 5
  it("keeps heavyweight panels unmounted on initial Overview tab and enforces concise < 950 visible word count", async () => {
    await mockBoardApis();
    const Wrapper = createWrapper();
    const { container } = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper,
    });

    await screen.findByTestId("desk-workspace-tabs");

    // Heavy secondary panels must NOT be mounted on default Overview tab
    expect(
      screen.queryByTestId("trade-discipline-planner"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("factor-angle-matrix")).not.toBeInTheDocument();
    expect(screen.queryByTestId("market-news-snapshot")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Multi-horizon trajectory/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/House verdict on NVDA/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Decision brief/i)).not.toBeInTheDocument();

    // Concise Overview visible word budget (< 950 words vs 4,077 before)
    const visibleText = (container.textContent ?? "").replace(/\s+/g, " ").trim();
    const wordCount = visibleText ? visibleText.split(" ").length : 0;
    expect(wordCount).toBeGreaterThan(80);
    expect(wordCount).toBeLessThan(950);
  });

  // 6
  it("switches cleanly to Full Dossier tab, mounts FullResearchDossierPanel & audit panels, and fires tick sound", async () => {
    await mockBoardApis();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const dossierTab = await screen.findByTestId("desk-tab-dossier");
    soundSpy.mockClear();
    fireEvent.click(dossierTab);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(dossierTab).toHaveAttribute("aria-selected", "true");
    expect(dossierTab.className).toContain("bg-[#fef9eb]");
    expect(dossierTab.className).toContain("dark:bg-[#241d0c]");
    expect(screen.getByTestId("desk-workspace-panel")).toHaveAttribute(
      "data-active-tab",
      "dossier",
    );

    // Dossier panel + secondary audit panels mount; Overview & Plan panels unmount
    expect(document.getElementById("full-research-dossier")).not.toBeNull();
    expect(document.getElementById("research-dossier-panel")).not.toBeNull();
    expect(await screen.findByTestId("market-news-snapshot")).toBeInTheDocument();
    expect(screen.getByText(/Trust checklist/i)).toBeInTheDocument();
    expect(screen.getByText(/Decision brief/i)).toBeInTheDocument();
    expect(screen.getByText(/House verdict on NVDA/i)).toBeInTheDocument();
    expect(screen.queryByTestId("desk-lane-card-1")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("trade-discipline-planner"),
    ).not.toBeInTheDocument();
  });

  // 7
  it("switches cleanly to Trade Plan & Factors tab, mounts TradeDisciplinePlanner, FactorAngleMatrix, and HorizonCard, and fires tick sound", async () => {
    await mockBoardApis();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const planTab = await screen.findByTestId("desk-tab-plan");
    soundSpy.mockClear();
    fireEvent.click(planTab);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(planTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("desk-workspace-panel")).toHaveAttribute(
      "data-active-tab",
      "plan",
    );

    expect(
      await screen.findByTestId("trade-discipline-planner"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("factor-angle-matrix")).toBeInTheDocument();
    expect(screen.getByText(/Multi-horizon trajectory/i)).toBeInTheDocument();
    expect(screen.queryByTestId("desk-lane-card-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("market-news-snapshot")).not.toBeInTheDocument();
  });

  // 8
  it("suppresses redundant playDeskSound('tick') when clicking the already-active tab", async () => {
    await mockBoardApis();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const overviewTab = await screen.findByTestId("desk-tab-overview");
    const dossierTab = screen.getByTestId("desk-tab-dossier");

    soundSpy.mockClear();
    fireEvent.click(overviewTab);
    expect(soundSpy).not.toHaveBeenCalled();

    fireEvent.click(dossierTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    soundSpy.mockClear();
    fireEvent.click(dossierTab);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  // 9
  it("provides 1-click Open Full Dossier and Plan Trade & Risk quick-switch buttons on Overview tab with tick audio", async () => {
    await mockBoardApis();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const quickStrip = await screen.findByTestId("desk-overview-quick-switch");
    expect(quickStrip.className).toContain("al-print-hide");
    expect(quickStrip.className).toContain("print:hidden");

    const openDossierBtn = within(quickStrip).getByTestId(
      "desk-quick-open-dossier",
    );
    const openPlanBtn = within(quickStrip).getByTestId("desk-quick-open-plan");
    expect(openDossierBtn).toHaveTextContent("Open Full Dossier");
    expect(openPlanBtn).toHaveTextContent("Plan Trade & Risk");

    soundSpy.mockClear();
    fireEvent.click(openDossierBtn);
    expect(screen.getByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Return to Overview, then test Plan Trade & Risk quick switch
    fireEvent.click(screen.getByTestId("desk-tab-overview"));
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("desk-quick-open-plan"));
    expect(screen.getByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId("trade-discipline-planner"),
    ).toBeInTheDocument();
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  // 10
  it("supports ArrowRight, ArrowLeft, End, and Home keyboard navigation inside desk-workspace-tabs", async () => {
    await mockBoardApis();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const tabList = await screen.findByTestId("desk-workspace-tabs");
    const overviewTab = screen.getByTestId("desk-tab-overview");
    overviewTab.focus();

    soundSpy.mockClear();
    fireEvent.keyDown(tabList, { key: "ArrowRight" });
    expect(screen.getByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.activeElement).toBe(screen.getByTestId("desk-tab-dossier"));
    expect(soundSpy).toHaveBeenCalledWith("tick");

    fireEvent.keyDown(tabList, { key: "End" });
    expect(screen.getByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.activeElement).toBe(screen.getByTestId("desk-tab-plan"));

    fireEvent.keyDown(tabList, { key: "ArrowLeft" });
    expect(screen.getByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.keyDown(tabList, { key: "Home" });
    expect(screen.getByTestId("desk-tab-overview")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.activeElement).toBe(overviewTab);
  });
});

// ── 3. URL #hash Deep Links, hashchange & Per-Ticker Reset (6 tests) ─────────

describe("TickerBoard hash deep-links and per-ticker reset", () => {
  // 11
  it("auto-selects Trade Plan & Factors tab on initial mount when URL hash is #trade-discipline-planner", async () => {
    window.history.replaceState(
      {},
      "",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );
    await mockBoardApis();
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const planTab = await screen.findByTestId("desk-tab-plan");
    expect(planTab).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByTestId("trade-discipline-planner"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("factor-angle-matrix")).toBeInTheDocument();
  });

  // 12
  it("auto-selects Trade Plan & Factors tab on initial mount when URL hash is #factor-angle-matrix", async () => {
    window.history.replaceState(
      {},
      "",
      "/tickers?ticker=NVDA#factor-angle-matrix",
    );
    await mockBoardApis();
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    expect(await screen.findByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId("factor-angle-matrix"),
    ).toBeInTheDocument();
  });

  // 13
  it("auto-selects Full Dossier tab on initial mount when URL hash is #full-research-dossier or #research-dossier-panel", async () => {
    window.history.replaceState(
      {},
      "",
      "/tickers?ticker=NVDA#full-research-dossier",
    );
    await mockBoardApis();
    const Wrapper1 = createWrapper();
    const first = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper1,
    });
    expect(await screen.findByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId("market-news-snapshot"),
    ).toBeInTheDocument();
    first.unmount();

    window.history.replaceState(
      {},
      "",
      "/tickers?ticker=NVDA#research-dossier-panel",
    );
    const Wrapper2 = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper2 });
    expect(await screen.findByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.getElementById("research-dossier-panel")).not.toBeNull();
  });

  // 14
  it("reacts to live hashchange events while mounted to switch between Full Dossier and Trade Plan tabs", async () => {
    await mockBoardApis();
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    expect(await screen.findByTestId("desk-tab-overview")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    act(() => {
      window.location.hash = "#full-research-dossier";
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(screen.getByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId("market-news-snapshot"),
    ).toBeInTheDocument();

    act(() => {
      window.location.hash = "#trade-discipline-planner";
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(screen.getByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId("trade-discipline-planner"),
    ).toBeInTheDocument();
  });

  // 15
  it("allows manual tab clicks to override the initial URL hash and still honors subsequent hashchange events", async () => {
    window.history.replaceState(
      {},
      "",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );
    await mockBoardApis();
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    expect(await screen.findByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // User manually returns to Overview while URL hash stays unchanged
    fireEvent.click(screen.getByTestId("desk-tab-overview"));
    expect(screen.getByTestId("desk-tab-overview")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("desk-lane-card-1")).toBeInTheDocument();

    // New hashchange still navigates cleanly to Full Dossier
    act(() => {
      window.location.hash = "#full-research-dossier";
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(screen.getByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  // 16
  it("resets to Overview when switching to a new ticker (without hash), and honors URL hash when switching tickers with #trade-discipline-planner", async () => {
    await mockBoardApis({
      NVDA: NVDA_FOUR_CARDS,
      "0700.HK": [HK_TENCENT_CARD],
    });
    const Wrapper = createWrapper();
    const { rerender } = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper,
    });

    await screen.findByTestId("desk-tab-overview");
    fireEvent.click(screen.getByTestId("desk-tab-dossier"));
    expect(screen.getByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    // Switch ticker with empty hash -> cleanly defaults back to Overview
    rerender(<TickerBoard initialTicker="0700.HK" />);
    expect(await screen.findByTestId("desk-tab-overview")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("desk-lane-card-1")).toBeInTheDocument();

    // Now switch back to NVDA with #trade-discipline-planner -> honors 'plan'
    window.history.replaceState(
      {},
      "",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );
    act(() => {
      window.dispatchEvent(new Event("popstate"));
    });
    rerender(<TickerBoard initialTicker="NVDA" />);
    expect(await screen.findByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});

// ── 4. Jump-Bar Sync, Alerts/Roster Sync, Empty Plan & Craft Guards (4 tests) ─

describe("TickerBoard jump-bar sync, zero-duplicate anchors, and craft guardrails", () => {
  // 17
  it("syncs TickerDeskJumpBar pills (Full Dossier, Trade Plan, 4 Desks) with workspace tabs without double-firing tick sound", async () => {
    await mockBoardApis();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const jumpBar = await screen.findByTestId("ticker-desk-jump-bar");

    soundSpy.mockClear();
    fireEvent.click(
      within(jumpBar).getByTestId("jump-bar-pill-full-research-dossier"),
    );
    expect(screen.getByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId("market-news-snapshot"),
    ).toBeInTheDocument();
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    soundSpy.mockClear();
    fireEvent.click(
      within(jumpBar).getByTestId("jump-bar-pill-trade-discipline-planner"),
    );
    expect(screen.getByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId("trade-discipline-planner"),
    ).toBeInTheDocument();
    expect(soundSpy).toHaveBeenCalledTimes(1);

    soundSpy.mockClear();
    fireEvent.click(
      within(jumpBar).getByTestId("jump-bar-pill-desk-specialist-cards"),
    );
    expect(screen.getByTestId("desk-tab-overview")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("desk-lane-card-1")).toBeInTheDocument();
    expect(soundSpy).toHaveBeenCalledTimes(1);
  });

  // 18
  it("switches tabs cleanly on TickerDeskJumpBar armed alerts badge click and DecisionHero desk-roster-strip click", async () => {
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 192,
      stopPrice: 182,
      targetPrice: 224,
    });
    await mockBoardApis();
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const alertsBadge = await screen.findByTestId("jumpbar-alerts-badge");
    fireEvent.click(alertsBadge);
    expect(screen.getByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      await screen.findByTestId("trade-discipline-planner"),
    ).toBeInTheDocument();

    // Clicking any specialist pill in DecisionHero desk-roster-strip returns to Overview
    const rosterStrip = screen.getByTestId("desk-roster-strip");
    fireEvent.click(within(rosterStrip).getAllByRole("button")[0]);
    expect(screen.getByTestId("desk-tab-overview")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(document.getElementById("specialist-debate-matrix")).not.toBeNull();
  });

  // 19
  it("renders graceful empty-state note on Trade Plan tab when spot price is missing and maintains zero duplicate anchor IDs across all 3 tabs", async () => {
    const noPriceCard = makeCard({
      id: 7001,
      price_snapshot: [],
      technical_snapshot: [],
    });
    await mockBoardApis({ NVDA: [noPriceCard] });
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const tabs: DeskWorkspaceTab[] = ["overview", "dossier", "plan"];
    const anchorIds = [
      "desk-verdict-hero",
      "desk-specialist-cards",
      "trade-discipline-planner",
      "full-research-dossier",
    ];

    for (const tab of tabs) {
      fireEvent.click(await screen.findByTestId(`desk-tab-${tab}`));
      for (const id of anchorIds) {
        expect(document.querySelectorAll(`#${id}`).length).toBeLessThanOrEqual(
          1,
        );
      }
    }

    // Currently on 'plan' tab with missing price_snapshot -> clean empty note shown
    expect(screen.getByTestId("trade-plan-empty-note")).toHaveTextContent(
      /Run the board to unlock entry, stop, and position sizing for NVDA/i,
    );
  });

  // 20
  it("enforces zero legacy frosted-glass or blur classes, zero duplicate checkmarks, zero nested interactives, and mobile-safe classes across the 3-tab workspace", async () => {
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const sourcePath = path.resolve(__dirname, "../components/TickerBoard.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).toContain("export type DeskWorkspaceTab");
    expect(source).toContain("export function resolveDeskTabFromHash");
    expect(source).not.toContain(glassToken);
    expect(source).not.toContain(blurToken);

    await mockBoardApis();
    const Wrapper = createWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const tabList = await screen.findByTestId("desk-workspace-tabs");
    const quickSwitch = screen.getByTestId("desk-overview-quick-switch");

    for (const el of [tabList, quickSwitch]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
      expect(el.className).toContain("flex-wrap");
      expect(el.innerHTML).not.toContain(glassToken);
      expect(el.innerHTML).not.toContain(blurToken);
      expect(el.textContent).not.toContain("✓");
      expect(el.textContent).not.toContain("✔");
      expect(el.querySelectorAll("button button")).toHaveLength(0);
      expect(el.querySelectorAll("a button")).toHaveLength(0);
      expect(el.querySelectorAll("button a")).toHaveLength(0);
      expect(el.querySelectorAll("a a")).toHaveLength(0);
    }
  });
});
