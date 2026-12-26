/**
 * Unit + component + integration tests for Cycle 81 Track 81B:
 * Live "In Portfolio" Hero Context Pill & 1-Click Inline Track Holding Popover
 * (`QuickPortfolioBadge.tsx`) mounted inside `TickerBoard.tsx` DecisionHero.
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  computeQuickAddWeightPreview,
  getQuickSharePresets,
  QuickPortfolioBadge,
} from "@/components/QuickPortfolioBadge";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPortfolioState,
  getPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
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
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeHydratedCard(
  ticker: string,
  spot: number,
  currency: "USD" | "HKD",
): SignalCard {
  return {
    id: ticker === "0700.HK" ? 902 : 901,
    ticker,
    run_id: `run-${ticker}`,
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Disciplined institutional thesis.",
    key_catalyst: "Recurring demand visibility.",
    key_risk: "Support break invalidates setup.",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [
      {
        url: "https://reuters.com/story",
        title: "Reuters",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [],
    price_snapshot: [
      {
        ticker,
        currency,
        price: spot,
        change_1d_pct: 1.8,
      },
    ],
    technical_snapshot: [
      {
        ticker,
        sma_20: Math.round(spot * 0.96 * 100) / 100,
        sma_50: Math.round(spot * 0.9 * 100) / 100,
        support_level: Math.round(spot * 0.9 * 100) / 100,
        resistance_level: Math.round(spot * 1.15 * 100) / 100,
        rsi_14: 58,
      },
    ],
    sector_context: null,
    created_at: "2026-06-12T10:00:00Z",
    status: "active",
  };
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

async function setupTickerBoardMocks(
  ticker: string,
  spot: number,
  currency: "USD" | "HKD",
) {
  const api = await import("@/lib/api");
  const card = makeHydratedCard(ticker, spot, currency);

  vi.mocked(api.fetchMe).mockResolvedValue({
    id: 1,
    email: "pm@fund.io",
    username: "PM",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: null,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [card],
    total: 1,
    page: 1,
    page_size: 50,
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(card);
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarkets).mockResolvedValue([]);
  vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
    market: {
      id: currency === "HKD" ? "hk" : "us",
      name: currency === "HKD" ? "Hong Kong" : "United States",
      currency,
    },
    sectors: [],
  });
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-06-12T10:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: {
      id: currency === "HKD" ? "hk" : "us",
      name: currency === "HKD" ? "Hong Kong" : "United States",
      currency,
    },
    scanned_at: 1749722400,
    count: 1,
    rows: [
      {
        ticker,
        sectors: [],
        price: spot,
        change_1d_pct: 1.8,
        change_1w_pct: null,
        volume: null,
        error: null,
      },
    ],
  });
}

beforeEach(async () => {
  window.localStorage.clear();
  clearPortfolioState();
  resetPersonalRiskProfile();
  const { clearTickerHeroCatalystCache, clearTickerHeroQuoteCache } =
    await import("@/components/TickerBoard");
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  resetPersonalRiskProfile();
});

// ── 1. Unit Tests: QuickPortfolioBadge ────────────────────────────────────────

describe("QuickPortfolioBadge", () => {
  it("renders unowned + Track Holding trigger, opens a 100% solid opaque popover (zero al-glass), pre-fills US 10 shares & spot, saves with Compounder tag & note, plays complete cue, and flips live to In Book pill", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150}
        displayName="NVIDIA"
      />,
    );

    // State B: unowned trigger button
    const triggerBtn = screen.getByTestId("hero-track-holding-btn");
    expect(triggerBtn).toHaveTextContent("+");
    expect(triggerBtn).toHaveTextContent("Track Holding");
    expect(triggerBtn).toHaveClass("print:hidden");
    expect(triggerBtn.className).not.toContain("al-glass");
    expect(
      screen.queryByTestId("hero-in-portfolio-pill"),
    ).not.toBeInTheDocument();

    // Open inline popover
    fireEvent.click(triggerBtn);

    const popover = screen.getByTestId("quick-portfolio-popover");
    expect(popover).toBeInTheDocument();
    expect(popover).toHaveAttribute("role", "dialog");
    expect(popover).toHaveAttribute(
      "aria-label",
      "Track holding in Portfolio Co-Pilot",
    );
    expect(popover).toHaveClass("bg-white");
    expect(popover).toHaveClass("dark:bg-[#161e2e]");
    expect(popover).toHaveClass("border-slate-200");
    expect(popover).toHaveClass("dark:border-slate-700");
    expect(popover).toHaveClass("opacity-100");
    expect(popover).toHaveClass("shadow-2xl");
    expect(popover.className).toContain("w-[min(20rem,calc(100vw-2rem))]");
    expect(popover.style.opacity).toBe("1");
    expect(popover.style.isolation).toBe("isolate");
    expect(popover.className).not.toContain("al-glass");
    expect(popover.innerHTML).not.toContain("al-glass");
    expect(popover.className).not.toContain("backdrop-blur");
    expect(popover.innerHTML).not.toContain("backdrop-blur");

    // Pre-filled US defaults: 10 shares & spot formatted to 2 decimals
    const sharesInput = screen.getByTestId(
      "quick-portfolio-shares-input",
    ) as HTMLInputElement;
    const avgCostInput = screen.getByTestId(
      "quick-portfolio-avg-cost-input",
    ) as HTMLInputElement;
    expect(sharesInput.value).toBe("10");
    expect(avgCostInput.value).toBe("150.00");

    // Customize cost basis to $120.00 (for +25.0% unrealized vs $150 spot), pick Compounder & note
    fireEvent.change(avgCostInput, { target: { value: "120.00" } });
    fireEvent.click(screen.getByTestId("quick-portfolio-thesis-compounder"));
    expect(
      screen.getByTestId("quick-portfolio-thesis-compounder"),
    ).toHaveAttribute("aria-pressed", "true");

    const noteInput = screen.getByTestId(
      "quick-portfolio-note-input",
    ) as HTMLInputElement;
    expect(noteInput.placeholder).toBe("Why I own this...");
    fireEvent.change(noteInput, {
      target: { value: "AI datacenter capex moat" },
    });

    // Save to Portfolio -> persists, plays complete sound, closes popover, flips to State A pill
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(
      screen.queryByTestId("quick-portfolio-popover"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("hero-track-holding-btn"),
    ).not.toBeInTheDocument();

    const inBookPill = screen.getByTestId("hero-in-portfolio-pill");
    expect(inBookPill).toHaveAttribute("href", "/portfolio");
    expect(inBookPill).toHaveAttribute(
      "title",
      "Open in Personal Portfolio Co-Pilot",
    );
    expect(inBookPill).toHaveTextContent("In Book · 10 sh");
    expect(inBookPill).toHaveTextContent("+25.0%");
    expect(inBookPill).toHaveTextContent("Compounder");
    expect(inBookPill.className).not.toContain("al-glass");

    const pnlSpan = screen.getByTestId("hero-in-portfolio-pnl");
    expect(pnlSpan).toHaveAttribute("data-pnl-polarity", "positive");
    expect(pnlSpan.className).toContain("text-emerald-700");

    // Store persistence verification
    const state = getPortfolioState();
    expect(state.holdings).toHaveLength(1);
    expect(state.holdings[0]).toMatchObject({
      ticker: "NVDA",
      shares: 10,
      avgCost: 120,
      currency: "USD",
      thesisTag: "Compounder",
      note: "AI datacenter capex moat",
    });
  });

  it("pre-fills 100 shares and HK$ currency for .HK HKEX stocks and persists HKD holding", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={368.2}
        displayName="Tencent 騰訊"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const sharesInput = screen.getByTestId(
      "quick-portfolio-shares-input",
    ) as HTMLInputElement;
    const avgCostInput = screen.getByTestId(
      "quick-portfolio-avg-cost-input",
    ) as HTMLInputElement;

    expect(sharesInput.value).toBe("100");
    expect(avgCostInput.value).toBe("368.20");
    expect(screen.getByLabelText("Avg Cost (HK$)")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("quick-portfolio-thesis-swing"));
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    const inBookPill = screen.getByTestId("hero-in-portfolio-pill");
    expect(inBookPill).toHaveTextContent("In Book · 100 sh");
    expect(inBookPill).toHaveTextContent("0.0%");
    expect(inBookPill).toHaveTextContent("Swing");

    const state = getPortfolioState();
    expect(state.holdings[0]).toMatchObject({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 368.2,
      currency: "HKD",
      thesisTag: "Swing",
    });
  });

  it("matches owned holdings case-insensitively, renders crimson negative unrealized % polarity, formats thousands, and omits % when spotPrice is absent", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 1000,
      avgCost: 400,
      thesisTag: "Dividend",
    });

    const { rerender } = render(
      <QuickPortfolioBadge ticker=" 0700.hk " spotPrice={360} />,
    );

    const pill = screen.getByTestId("hero-in-portfolio-pill");
    expect(pill).toHaveAttribute("href", "/portfolio");
    expect(pill).toHaveTextContent("In Book · 1,000 sh");
    expect(pill).toHaveTextContent("-10.0%");
    expect(pill).toHaveTextContent("Dividend");

    const pnlSpan = screen.getByTestId("hero-in-portfolio-pnl");
    expect(pnlSpan).toHaveAttribute("data-pnl-polarity", "negative");
    expect(pnlSpan.className).toContain("text-rose-700");

    // When spotPrice is missing or 0, omit unrealized % cleanly
    rerender(<QuickPortfolioBadge ticker="0700.HK" spotPrice={null} />);
    expect(
      screen.queryByTestId("hero-in-portfolio-pnl"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("hero-in-portfolio-pill")).toHaveTextContent(
      "In Book · 1,000 sh",
    );
  });

  it("dismisses cleanly on Escape key and outside click without closing when clicking inside popover", () => {
    render(
      <div>
        <button type="button" data-testid="outside-target">
          Outside
        </button>
        <QuickPortfolioBadge ticker="AAPL" spotPrice={210.5} />
      </div>,
    );

    const triggerBtn = screen.getByTestId("hero-track-holding-btn");
    fireEvent.click(triggerBtn);
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();

    // Clicking inside the popover keeps it open
    fireEvent.mouseDown(screen.getByTestId("quick-portfolio-note-input"));
    fireEvent.click(screen.getByTestId("quick-portfolio-note-input"));
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();

    // Escape closes and restores focus to trigger button
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByTestId("quick-portfolio-popover"),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(triggerBtn);

    // Reopen and dismiss via outside mousedown
    fireEvent.click(triggerBtn);
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId("outside-target"));
    expect(
      screen.queryByTestId("quick-portfolio-popover"),
    ).not.toBeInTheDocument();

    // Reopen and dismiss via outside click
    fireEvent.click(triggerBtn);
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("outside-target"));
    expect(
      screen.queryByTestId("quick-portfolio-popover"),
    ).not.toBeInTheDocument();
  });

  it("shows validation alert if invalid numbers are submitted without corrupting store", () => {
    render(<QuickPortfolioBadge ticker="MSFT" spotPrice={null} />);

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter positive shares and average cost.",
    );
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
    expect(getPortfolioState().holdings).toHaveLength(0);
  });

  it("horizontally centers quick-portfolio-popover at left === 35px on 390px mobile viewports with zero overflow and preserves anchor-aligned clamping on desktop >= 640px", () => {
    const originalInnerWidth = window.innerWidth;
    const originalInnerHeight = window.innerHeight;

    const setViewport = (width: number, height: number) => {
      Object.defineProperty(window, "innerWidth", {
        configurable: true,
        writable: true,
        value: width,
      });
      Object.defineProperty(window, "innerHeight", {
        configurable: true,
        writable: true,
        value: height,
      });
    };

    try {
      setViewport(390, 844);
      render(
        <QuickPortfolioBadge
          ticker="NVDA"
          spotPrice={150}
          displayName="NVIDIA"
        />,
      );

      const triggerBtn = screen.getByTestId("hero-track-holding-btn");
      const mockRect = (left: number) =>
        vi.spyOn(triggerBtn, "getBoundingClientRect").mockReturnValue({
          x: left,
          y: 148,
          left,
          top: 148,
          right: left + 130,
          bottom: 180,
          width: 130,
          height: 32,
          toJSON: () => ({}),
        } as DOMRect);

      mockRect(244);
      fireEvent.click(triggerBtn);

      const popover = screen.getByTestId("quick-portfolio-popover");
      // 390px viewport with 320px popover -> centered symmetrically at left = (390 - 320) / 2 = 35px (35..355 <= 390)
      expect(popover.style.left).toBe("35px");
      expect(Number.parseInt(popover.style.left, 10) + 320).toBeLessThanOrEqual(
        390,
      );
      expect(popover.className).not.toContain("al-glass");

      // Desktop >= 640px preserves anchor-aligned left & right-edge clamping
      setViewport(1280, 800);
      mockRect(420);
      fireEvent(window, new Event("resize"));
      expect(popover.style.left).toBe("420px");

      // Anchor near desktop right edge clamps to viewportWidth - 320 - 16 = 944px
      mockRect(1120);
      fireEvent(window, new Event("resize"));
      expect(popover.style.left).toBe("944px");

      // Resizing back to 390px mobile cleanly re-centers at 35px
      setViewport(390, 844);
      mockRect(244);
      fireEvent(window, new Event("resize"));
      expect(popover.style.left).toBe("35px");
    } finally {
      setViewport(originalInnerWidth, originalInnerHeight);
    }
  });
});

// ── 2. Live TickerBoard Integration ───────────────────────────────────────────

describe("QuickPortfolioBadge live TickerBoard DecisionHero integration", () => {
  it("mounts beside Should I Buy Now?, blocks B/P shortcuts while popover dialog is open, and morphs live into In Book pill on save", async () => {
    await setupTickerBoardMocks("NVDA", 150, "USD");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    const buyCheckBtn = await screen.findByTestId("ticker-buy-check-btn");
    const trackBtn = await screen.findByTestId("hero-track-holding-btn");
    expect(buyCheckBtn).toBeInTheDocument();
    expect(trackBtn).toBeInTheDocument();
    // Both live in the same DecisionHero action cluster
    expect(trackBtn.closest("section")).toBe(buyCheckBtn.closest("section"));

    // Open Track Holding popover
    fireEvent.click(trackBtn);
    const popover = await screen.findByTestId("quick-portfolio-popover");
    expect(popover).toHaveAttribute("role", "dialog");

    // Pre-filled with hydrated NVDA spot price & US 10 shares
    await waitFor(() => {
      expect(
        (
          screen.getByTestId(
            "quick-portfolio-avg-cost-input",
          ) as HTMLInputElement
        ).value,
      ).toBe("150.00");
    });
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("10");

    // Because popover uses role="dialog", TickerBoard B / P shortcuts must NOT trigger
    const plannerEl = document.getElementById("trade-discipline-planner");
    const plannerScrollSpy = vi.fn();
    if (plannerEl) plannerEl.scrollIntoView = plannerScrollSpy;

    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "p" });
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
    expect(plannerScrollSpy).not.toHaveBeenCalled();

    // Update cost basis to 125.00 (+20.0% unrealized vs 150.00), pick Compounder, save
    fireEvent.change(screen.getByTestId("quick-portfolio-avg-cost-input"), {
      target: { value: "125.00" },
    });
    fireEvent.click(screen.getByTestId("quick-portfolio-thesis-compounder"));
    fireEvent.change(screen.getByTestId("quick-portfolio-note-input"), {
      target: { value: "Core AI leader" },
    });
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    const inBookPill = await screen.findByTestId("hero-in-portfolio-pill");
    expect(inBookPill).toHaveAttribute("href", "/portfolio");
    expect(inBookPill).toHaveTextContent("In Book · 10 sh");
    expect(inBookPill).toHaveTextContent("+20.0%");
    expect(inBookPill).toHaveTextContent("Compounder");
  });

  it("renders pre-existing HKEX holding immediately as a live In Book pill inside TickerBoard DecisionHero", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      thesisTag: "Compounder",
      note: "Core HKEX compounder",
    });
    await setupTickerBoardMocks("0700.HK", 385, "HKD");

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="0700.HK" />);

    const inBookPill = await screen.findByTestId("hero-in-portfolio-pill");
    expect(inBookPill).toHaveAttribute("href", "/portfolio");
    expect(inBookPill).toHaveTextContent("In Book · 200 sh");
    expect(inBookPill).toHaveTextContent("Compounder");

    await waitFor(() => {
      expect(inBookPill).toHaveTextContent("+10.0%");
    });
    expect(
      screen.queryByTestId("hero-track-holding-btn"),
    ).not.toBeInTheDocument();
  });
});

// ── 3. Cycle 113 Track 113C: Official HKEX Board-Lot Default & Share Presets ──

describe("QuickPortfolioBadge HKEX board-lot defaults & 1-tap share presets", () => {
  it("computes official HKEX board-lot presets (0700.HK, 0005.HK, 1211.HK) and US share presets (NVDA) via getQuickSharePresets", () => {
    expect(getQuickSharePresets("NVDA")).toEqual([
      { shares: 10, label: "10 sh" },
      { shares: 25, label: "25 sh" },
      { shares: 50, label: "50 sh" },
    ]);

    expect(getQuickSharePresets("0700.HK")).toEqual([
      { shares: 100, label: "1 lot", lots: 1 },
      { shares: 200, label: "2 lots", lots: 2 },
      { shares: 500, label: "5 lots", lots: 5 },
    ]);

    expect(getQuickSharePresets(" 0005.hk ")).toEqual([
      { shares: 400, label: "1 lot", lots: 1 },
      { shares: 800, label: "2 lots", lots: 2 },
      { shares: 2000, label: "5 lots", lots: 5 },
    ]);

    expect(getQuickSharePresets("1211.HK")).toEqual([
      { shares: 500, label: "1 lot", lots: 1 },
      { shares: 1000, label: "2 lots", lots: 2 },
      { shares: 2500, label: "5 lots", lots: 5 },
    ]);
  });

  it("defaults 0005.HK (HSBC) shares input to 400 (1 lot), highlights 1 lot active, and renders quick-portfolio-lot-hint (400 sh/lot)", () => {
    render(
      <QuickPortfolioBadge
        ticker="0005.HK"
        spotPrice={88.5}
        displayName="HSBC Holdings"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const sharesInput = screen.getByTestId(
      "quick-portfolio-shares-input",
    ) as HTMLInputElement;
    expect(sharesInput.value).toBe("400");

    const presetGroup = screen.getByTestId("quick-portfolio-lot-presets");
    expect(presetGroup).toHaveAttribute("role", "group");
    expect(presetGroup).toHaveAttribute("aria-label", "Quick share presets");

    const oneLotBtn = screen.getByTestId("quick-share-preset-400");
    const twoLotsBtn = screen.getByTestId("quick-share-preset-800");
    const fiveLotsBtn = screen.getByTestId("quick-share-preset-2000");

    expect(oneLotBtn).toHaveAttribute("aria-pressed", "true");
    expect(oneLotBtn).toHaveTextContent("1 lot");
    expect(twoLotsBtn).toHaveAttribute("aria-pressed", "false");
    expect(fiveLotsBtn).toHaveAttribute("aria-pressed", "false");

    const lotHint = screen.getByTestId("quick-portfolio-lot-hint");
    expect(lotHint).toHaveTextContent("HKEX board lot · 400 sh/lot");
    expect(lotHint).not.toHaveTextContent("Odd lot");
  });

  it("clicking quick-share-preset-800 (2 lots) on 0005.HK updates shares to 800, updates live Est. cost basis, applies solid brushed-gold active styling + aria-pressed, and plays tick cue", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="0005.HK"
        spotPrice={88.5}
        displayName="HSBC Holdings"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const costBasisRow = screen.getByTestId("quick-portfolio-cost-basis");
    expect(costBasisRow).toHaveTextContent("Est. cost basis");
    expect(costBasisRow).toHaveTextContent("HK$35,400.00");

    const twoLotsBtn = screen.getByTestId("quick-share-preset-800");
    fireEvent.click(twoLotsBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("800");
    expect(costBasisRow).toHaveTextContent("HK$70,800.00");

    expect(twoLotsBtn).toHaveAttribute("aria-pressed", "true");
    expect(twoLotsBtn.className).toContain("border-[var(--al-gold)]");
    expect(twoLotsBtn.className).toContain("bg-[#fef9eb]");
    expect(twoLotsBtn.className).toContain("text-[#7c5a00]");
    expect(twoLotsBtn.className).toContain("dark:bg-[#241d0c]");
    expect(twoLotsBtn.className).toContain("dark:text-[#f5d57a]");
    expect(screen.getByTestId("quick-share-preset-400")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("surfaces calm odd-lot advisory inside quick-portfolio-lot-hint when typing 150 on 0700.HK without blocking submission", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={380}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const sharesInput = screen.getByTestId(
      "quick-portfolio-shares-input",
    ) as HTMLInputElement;
    fireEvent.change(sharesInput, { target: { value: "150" } });

    const lotHint = screen.getByTestId("quick-portfolio-lot-hint");
    expect(lotHint).toHaveTextContent("HKEX board lot · 100 sh/lot");
    expect(lotHint).toHaveTextContent(
      "· Odd lot — HKEX trades in multiples of 100",
    );

    // Clicking save MUST still succeed so holders with scrip-dividend odd lots aren't blocked
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("hero-in-portfolio-pill")).toHaveTextContent(
      "In Book · 150 sh",
    );
    expect(getPortfolioState().holdings[0]).toMatchObject({
      ticker: "0700.HK",
      shares: 150,
      avgCost: 380,
      currency: "HKD",
    });
  });

  it("renders 10 sh / 25 sh / 50 sh presets on US ticker (NVDA), omits quick-portfolio-lot-hint, and updates cost basis on tap", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={140}
        displayName="NVIDIA"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    expect(
      screen.queryByTestId("quick-portfolio-lot-hint"),
    ).not.toBeInTheDocument();

    const p10 = screen.getByTestId("quick-share-preset-10");
    const p25 = screen.getByTestId("quick-share-preset-25");
    const p50 = screen.getByTestId("quick-share-preset-50");

    expect(p10).toHaveTextContent("10 sh");
    expect(p10).toHaveAttribute("aria-pressed", "true");
    expect(p25).toHaveTextContent("25 sh");
    expect(p50).toHaveTextContent("50 sh");

    fireEvent.click(p25);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(p25).toHaveAttribute("aria-pressed", "true");
    expect(p10).toHaveAttribute("aria-pressed", "false");
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("25");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "$3,500.00",
    );
  });

  it("uses real official HKEX board-lot defaults for 1299.HK (200), 1211.HK (500), and 0388.HK (100)", () => {
    const cases: Array<{ ticker: string; expectedLot: string }> = [
      { ticker: "1299.HK", expectedLot: "200" },
      { ticker: "1211.HK", expectedLot: "500" },
      { ticker: "0388.HK", expectedLot: "100" },
    ];

    for (const { ticker, expectedLot } of cases) {
      render(<QuickPortfolioBadge ticker={ticker} spotPrice={100} />);
      fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
      expect(
        (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
          .value,
      ).toBe(expectedLot);
      expect(screen.getByTestId("quick-portfolio-lot-hint")).toHaveTextContent(
        `HKEX board lot · ${expectedLot} sh/lot`,
      );
      cleanup();
    }
  });

  it("enforces zero al-glass tokens, zero duplicate checkmarks, and flex-wrap mobile safety across presets and lot hint", () => {
    render(
      <QuickPortfolioBadge
        ticker="1211.HK"
        spotPrice={260}
        displayName="BYD Company"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const popover = screen.getByTestId("quick-portfolio-popover");
    const presetGroup = screen.getByTestId("quick-portfolio-lot-presets");
    const lotHint = screen.getByTestId("quick-portfolio-lot-hint");

    expect(popover.className).not.toContain("al-glass");
    expect(popover.innerHTML).not.toContain("al-glass");
    expect(popover.textContent).not.toContain("✓");

    expect(presetGroup.className).toContain("flex-wrap");
    expect(presetGroup.className).toContain("min-w-0");
    expect(presetGroup.className).toContain("max-w-full");
    expect(lotHint.className).toContain("min-w-0");
    expect(lotHint.className).toContain("max-w-full");
  });
});

// ── 4. Cycle 137 Track 137B: HKEX Rule 501 Tick-Snap & Post-Add Weight Cap ───

describe("QuickPortfolioBadge HKEX Rule 501 tick-snap & post-add weight cap preview", () => {
  it("computeQuickAddWeightPreview returns 100% post-add weight and exceedsCap=true for an empty portfolio", () => {
    const emptyPortfolio: PortfolioState = {
      holdings: [],
      idleCashUsd: 0,
      idleCashHkd: 0,
    };

    const result = computeQuickAddWeightPreview({
      portfolio: emptyPortfolio,
      newTicker: "NVDA",
      newBasisLocal: 1500,
      maxSingleNameCapPct: 30,
    });

    expect(result).toEqual({
      postAddWeightPct: 100,
      maxSingleNameCapPct: 30,
      exceedsCap: true,
      existingBookValueDisplay: 0,
    });
  });

  it("computeQuickAddWeightPreview converts multi-currency HKEX+US holdings and idle cash accurately across FX rates", () => {
    const mixedPortfolio: PortfolioState = {
      holdings: [
        {
          id: "h-msft",
          ticker: "MSFT",
          shares: 20,
          avgCost: 400,
          currency: "USD",
          addedAt: "2026-06-01T00:00:00Z",
        },
        {
          id: "h-0700",
          ticker: "0700.HK",
          shares: 100,
          avgCost: 389,
          currency: "HKD",
          addedAt: "2026-06-01T00:00:00Z",
        },
      ],
      idleCashUsd: 2000,
      idleCashHkd: 38900,
    };

    // At default 7.78 USD/HKD:
    // MSFT = $8,000, 0700.HK = HK$38,900 ($5,000), idleUsd = $2,000, idleHkd = HK$38,900 ($5,000)
    // Total existing book = $20,000 USD (HK$155,600 HKD)
    const usAdd = computeQuickAddWeightPreview({
      portfolio: mixedPortfolio,
      newTicker: "NVDA",
      newBasisLocal: 5000,
      maxSingleNameCapPct: 30,
    });
    expect(usAdd).toEqual({
      postAddWeightPct: 20,
      maxSingleNameCapPct: 30,
      exceedsCap: false,
      existingBookValueDisplay: 20000,
    });

    const hkAdd = computeQuickAddWeightPreview({
      portfolio: mixedPortfolio,
      newTicker: "9988.HK",
      newBasisLocal: 38900,
      maxSingleNameCapPct: 15,
    });
    expect(hkAdd).toEqual({
      postAddWeightPct: 20,
      maxSingleNameCapPct: 15,
      exceedsCap: true,
      existingBookValueDisplay: 155600,
    });

    // Custom FX rate override (7.80): $8,000 + $2,000 = $10,000 USD -> HK$78,000 + HK$77,800 = HK$155,800
    const customFxAdd = computeQuickAddWeightPreview({
      portfolio: mixedPortfolio,
      newTicker: "9988.HK",
      newBasisLocal: 38950,
      maxSingleNameCapPct: 25,
      fxRate: 7.8,
    });
    expect(customFxAdd).toEqual({
      postAddWeightPct: 20,
      maxSingleNameCapPct: 25,
      exceedsCap: false,
      existingBookValueDisplay: 155800,
    });
  });

  it("computeQuickAddWeightPreview distinguishes exact cap boundary vs breach and returns null on invalid inputs", () => {
    const basePortfolio: PortfolioState = {
      holdings: [],
      idleCashUsd: 10000,
      idleCashHkd: 0,
    };

    const atExactCap = computeQuickAddWeightPreview({
      portfolio: basePortfolio,
      newTicker: "AAPL",
      newBasisLocal: 2500,
      maxSingleNameCapPct: 20,
    });
    expect(atExactCap).toMatchObject({
      postAddWeightPct: 20,
      exceedsCap: false,
    });

    const overCap = computeQuickAddWeightPreview({
      portfolio: basePortfolio,
      newTicker: "AAPL",
      newBasisLocal: 2600,
      maxSingleNameCapPct: 20,
    });
    expect(overCap).toMatchObject({
      postAddWeightPct: 20.6,
      exceedsCap: true,
    });

    expect(
      computeQuickAddWeightPreview({
        portfolio: basePortfolio,
        newTicker: "AAPL",
        newBasisLocal: 0,
        maxSingleNameCapPct: 20,
      }),
    ).toBeNull();
    expect(
      computeQuickAddWeightPreview({
        portfolio: basePortfolio,
        newTicker: "AAPL",
        newBasisLocal: -250,
        maxSingleNameCapPct: 20,
      }),
    ).toBeNull();
    expect(
      computeQuickAddWeightPreview({
        portfolio: basePortfolio,
        newTicker: "AAPL",
        newBasisLocal: Number.NaN,
        maxSingleNameCapPct: 20,
      }),
    ).toBeNull();
    expect(
      computeQuickAddWeightPreview({
        portfolio: basePortfolio,
        newTicker: "AAPL",
        newBasisLocal: Number.POSITIVE_INFINITY,
        maxSingleNameCapPct: 20,
      }),
    ).toBeNull();
    expect(
      computeQuickAddWeightPreview({
        portfolio: basePortfolio,
        newTicker: "   ",
        newBasisLocal: 1000,
        maxSingleNameCapPct: 20,
      }),
    ).toBeNull();
  });

  it("hides quick-portfolio-hkex-tick-hint and quick-portfolio-snap-tick-btn completely for US tickers (NVDA)", () => {
    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150.13}
        displayName="NVIDIA"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    expect(
      screen.queryByTestId("quick-portfolio-hkex-tick-hint"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("quick-portfolio-snap-tick-btn"),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId("quick-portfolio-avg-cost-input"), {
      target: { value: "150.17" },
    });
    expect(
      screen.queryByTestId("quick-portfolio-hkex-tick-hint"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("quick-portfolio-snap-tick-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders calm Rule 501 valid pill when 0700.HK avg cost sits on official tick (418.00, tick HK$0.20)", () => {
    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={418.0}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const tickHint = screen.getByTestId("quick-portfolio-hkex-tick-hint");
    expect(tickHint).toHaveTextContent("Rule 501 valid · tick HK$0.20");
    expect(
      screen.queryByTestId("quick-portfolio-snap-tick-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders clickable brushed-gold snap button for off-tick 0700.HK (418.13), snaps to 418.20 on click, plays tick sound, and updates cost basis", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={418.0}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const avgCostInput = screen.getByTestId(
      "quick-portfolio-avg-cost-input",
    ) as HTMLInputElement;
    fireEvent.change(avgCostInput, { target: { value: "418.13" } });

    const snapBtn = screen.getByTestId("quick-portfolio-snap-tick-btn");
    expect(snapBtn).toHaveTextContent("Snap to HK$418.20 (tick HK$0.20)");
    expect(snapBtn.className).toContain("border-[var(--al-gold)]");

    fireEvent.click(snapBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(avgCostInput.value).toBe("418.20");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "HK$41,820.00",
    );
    expect(
      screen.queryByTestId("quick-portfolio-snap-tick-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("quick-portfolio-hkex-tick-hint"),
    ).toHaveTextContent("Rule 501 valid · tick HK$0.20");
  });

  it("handles HKEX Rule 501 sub-band boundary for 9988.HK (85.03 -> snaps to 85.05 at tick HK$0.05)", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="9988.HK"
        spotPrice={85.03}
        displayName="Alibaba"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const avgCostInput = screen.getByTestId(
      "quick-portfolio-avg-cost-input",
    ) as HTMLInputElement;
    expect(avgCostInput.value).toBe("85.03");

    const snapBtn = screen.getByTestId("quick-portfolio-snap-tick-btn");
    expect(snapBtn).toHaveTextContent("Snap to HK$85.05 (tick HK$0.05)");

    fireEvent.click(snapBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(avgCostInput.value).toBe("85.05");
    expect(
      screen.getByTestId("quick-portfolio-hkex-tick-hint"),
    ).toHaveTextContent("Rule 501 valid · tick HK$0.05");
  });

  it("renders quick-portfolio-weight-preview calm within-cap readout and flips live to amber data-over-cap warning across share presets and saved maxSingleNameCapPct", () => {
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 25,
      avgCost: 400,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 10000 });

    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150}
        displayName="NVIDIA"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    // Existing book = $20,000; default 10 sh @ $150 = $1,500 -> 1500 / 21500 = 7.0% (within 30% cap)
    const preview = screen.getByTestId("quick-portfolio-weight-preview");
    expect(preview).toHaveAttribute("data-over-cap", "false");
    expect(preview).toHaveTextContent("Est. weight 7.0% (within 30% cap)");

    // Tap 50 sh preset -> $7,500 -> 7500 / 27500 = 27.3% (still within 30% cap)
    fireEvent.click(screen.getByTestId("quick-share-preset-50"));
    expect(preview).toHaveAttribute("data-over-cap", "false");
    expect(preview).toHaveTextContent("Est. weight 27.3% (within 30% cap)");

    // Lower user's personal risk profile single-name cap to 20% -> flips live to amber warning
    act(() => {
      savePersonalRiskProfile({ maxSingleNameCapPct: 20 });
    });

    expect(preview).toHaveAttribute("data-over-cap", "true");
    expect(preview).toHaveTextContent(
      "Est. weight 27.3% (> 20% cap — consider trimming size)",
    );
    expect(preview.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(preview.style.color).toBe("var(--al-amber-fg)");

    // Step size back down via 10 sh preset -> 7.0% <= 20% cap -> returns to calm within-cap state
    fireEvent.click(screen.getByTestId("quick-share-preset-10"));
    expect(preview).toHaveAttribute("data-over-cap", "false");
    expect(preview).toHaveTextContent("Est. weight 7.0% (within 20% cap)");
  });

  it("enforces zero al-glass, zero backdrop-blur, zero duplicate checkmarks, and mobile-safe min-w-0 max-w-full across tick-snap control and over-cap weight preview", () => {
    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={418.13}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const popover = screen.getByTestId("quick-portfolio-popover");
    const tickHint = screen.getByTestId("quick-portfolio-hkex-tick-hint");
    const snapBtn = screen.getByTestId("quick-portfolio-snap-tick-btn");
    const weightPreview = screen.getByTestId("quick-portfolio-weight-preview");

    expect(weightPreview).toHaveAttribute("data-over-cap", "true");
    expect(weightPreview).toHaveTextContent(
      "Est. weight 100.0% (> 30% cap — consider trimming size)",
    );

    expect(popover.className).not.toContain("al-glass");
    expect(popover.innerHTML).not.toContain("al-glass");
    expect(popover.className).not.toContain("backdrop-blur");
    expect(popover.innerHTML).not.toContain("backdrop-blur");
    expect(popover.textContent).not.toContain("✓");

    for (const el of [tickHint, snapBtn, weightPreview]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }
  });

  it("keeps quick-portfolio-popover open and preserves snapped HKEX price even when native mousedown + click bubble to document after snap button unmounts (Cycle 137 P1 regression)", () => {
    render(
      <QuickPortfolioBadge
        ticker="9988.HK"
        spotPrice={81.45}
        displayName="Alibaba"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    const avgCostInput = screen.getByTestId(
      "quick-portfolio-avg-cost-input",
    ) as HTMLInputElement;
    fireEvent.change(avgCostInput, { target: { value: "85.03" } });

    const snapBtn = screen.getByTestId("quick-portfolio-snap-tick-btn");
    expect(snapBtn).toHaveTextContent("Snap to HK$85.05 (tick HK$0.05)");

    // Simulate real browser native mousedown + click bubbling up to document
    // even as React unmounts snapBtn on click.
    fireEvent.mouseDown(snapBtn);
    fireEvent.click(snapBtn);

    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
    expect(avgCostInput.value).toBe("85.05");
    expect(
      screen.queryByTestId("quick-portfolio-snap-tick-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("quick-portfolio-hkex-tick-hint")).toHaveTextContent(
      "Rule 501 valid · tick HK$0.05",
    );
  });
});
