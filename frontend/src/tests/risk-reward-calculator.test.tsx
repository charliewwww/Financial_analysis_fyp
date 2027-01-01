/**
 * Unit tests for Cycle 9A:
 * - PriceLevelRuler live Reward-to-Risk Ratio (R:R) pill & Interactive Entry Scenario Simulator
 * - TickerComparePanel mobile non-clipping labels (Conviction / Evidence) & single-icon Swap button
 * - TickerBoard URL query synchronization (?ticker=<PRIMARY>&compare=<PEER>) across compare toggle,
 *   peer switch, primary/peer swap, and close.
 */

import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PriceLevelRuler } from "@/components/IntuitionSignals";
import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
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

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 501,
    ticker: "NVDA",
    run_id: "run-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS utilization stays tight through next quarter.",
    key_catalyst: "Blackwell rack deliveries ramp across Tier-1 cloud buyers.",
    key_risk: "Export controls narrow flagship SKU availability.",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [
      {
        url: "https://reuters.com/nvda",
        title: "Reuters update",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [{ claim: "Revenue +40%", verified: true, source: "10-Q" }],
    sector_context: null,
    horizons: {
      short: { stance: "BUY", conviction: 4 },
      medium: { stance: "BUY", conviction: 5 },
      long: { stance: "BUY", conviction: 5 },
    },
    created_at: "2026-06-10T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// ── 1. PriceLevelRuler Live R:R Pill & Entry Scenario Calculator ──────────────

describe("PriceLevelRuler Risk-Reward & Entry Scenario Calculator", () => {
  it("renders live Spot R:R, simulates 50d SMA & 20d SMA pullbacks, handles Custom entry & Below stop, and resets to Spot", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
        signal="BULLISH"
      />,
    );

    // 1. Live R:R pill at Spot: upside +5.5% ÷ downside 3.3% = 1.6875 -> 1.7:1 R:R (warm-gold)
    const rrPill = screen.getByTestId("price-ruler-rr-pill");
    expect(rrPill).toHaveTextContent("1.7:1 R:R");
    expect(rrPill).toHaveAttribute("data-rr-tier", "balanced");
    expect(rrPill.style.backgroundColor).toBe("var(--al-gold-container)");
    expect(rrPill.getAttribute("title")).toMatch(/upside to Resistance.*downside to Invalidation\/Stop/i);

    // Spot gold diamond exists; simulated marker is absent at default Spot
    expect(container.querySelector('[data-level-marker="spot"]')).not.toBeNull();
    expect(container.querySelector('[data-level-marker="simulated-entry"]')).toBeNull();

    // Entry Scenario simulator strip renders with Spot, 20d SMA, 50d SMA, Custom chips
    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    expect(within(simBar).getByRole("button", { name: "Spot" })).toHaveAttribute("aria-pressed", "true");
    expect(within(simBar).getByRole("button", { name: "20d SMA" })).toHaveAttribute("aria-pressed", "false");
    expect(within(simBar).getByRole("button", { name: "50d SMA" })).toHaveAttribute("aria-pressed", "false");
    expect(within(simBar).getByRole("button", { name: "Custom" })).toHaveAttribute("aria-pressed", "false");

    // 2. Switch to 50d SMA ($192.10) -> Upside +7.9%, Risk -1.1%, 7.2:1 R:R + Asymmetric setup
    fireEvent.click(within(simBar).getByRole("button", { name: "50d SMA" }));

    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("7.2:1 R:R");
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveAttribute("data-rr-tier", "asymmetric");
    expect(screen.getByTestId("price-ruler-rr-pill").style.backgroundColor).toBe("var(--al-green-bg)");

    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent(
      "Entry $192.10 · Upside +7.9% · Risk -1.1% · 7.2:1 R:R",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Asymmetric setup");

    // Simulated Entry marker appears WITHOUT hiding the real Spot diamond
    expect(container.querySelector('[data-level-marker="spot"]')).not.toBeNull();
    expect(container.querySelector('[data-level-marker="simulated-entry"]')).not.toBeNull();

    // 3. Switch to 20d SMA ($194.20) -> 3.1:1 R:R
    fireEvent.click(within(simBar).getByRole("button", { name: "20d SMA" }));
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("3.1:1 R:R");
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent("Entry $194.20");

    // 4. Switch to Custom -> reveals numeric input initialized to spotPrice ($196.40)
    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    const customInput = screen.getByLabelText("Custom entry price") as HTMLInputElement;
    expect(customInput.value).toBe("196.40");

    // Custom entry improving R:R ($191.50 -> 10.5:1 R:R)
    fireEvent.change(customInput, { target: { value: "191.50" } });
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("10.5:1 R:R");
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent(
      "Entry $191.50 · Upside +8.2% · Risk -0.8% · 10.5:1 R:R",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Asymmetric setup");

    // Edge case: Custom entry at or below stop ($188.00 <= $190.00) -> Below stop warning
    fireEvent.change(customInput, { target: { value: "188.00" } });
    expect(screen.queryByTestId("price-ruler-rr-pill")).not.toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Below stop");
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent("Entry $188.00");

    // Edge case: Negative value clamps cleanly to positive finite (0.01 -> Below stop, never NaN)
    fireEvent.change(customInput, { target: { value: "-25" } });
    expect(customInput.value).toBe("0.01");
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Below stop");
    expect(screen.getByTestId("price-ruler-scenario-readout").textContent).not.toMatch(/NaN|Infinity/);

    // Edge case: Custom entry above resistance ($210.00) -> Above target warning
    fireEvent.change(customInput, { target: { value: "210.00" } });
    expect(screen.queryByTestId("price-ruler-rr-pill")).not.toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Above target");

    // 5. Reset back to Spot cleanly
    fireEvent.click(within(simBar).getByRole("button", { name: "Spot" }));
    expect(screen.queryByLabelText("Custom entry price")).not.toBeInTheDocument();
    expect(container.querySelector('[data-level-marker="simulated-entry"]')).toBeNull();
    expect(container.querySelector('[data-level-marker="spot"]')).not.toBeNull();
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("1.7:1 R:R");
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveAttribute("data-rr-tier", "balanced");
  });

  it("falls back to supportPrice when invalidationPrice is absent, renders crimson pill when R:R < 1.2, and filters ineligible SMA chips", () => {
    render(
      <PriceLevelRuler
        ticker="0700.HK"
        spotPrice={202.0}
        sma20={205.0} // above spot -> should NOT appear as chip
        sma50={185.0} // below support stop -> should NOT appear as chip
        supportPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    // Upside 5.2 / Downside 12.0 = 0.433 -> 0.4:1 R:R (crimson)
    const rrPill = screen.getByTestId("price-ruler-rr-pill");
    expect(rrPill).toHaveTextContent("0.4:1 R:R");
    expect(rrPill).toHaveAttribute("data-rr-tier", "unfavorable");
    expect(rrPill.style.backgroundColor).toBe("var(--al-red-bg)");
    expect(rrPill.getAttribute("title")).toMatch(/Support\/Stop/i);

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    expect(within(simBar).getByRole("button", { name: "Spot" })).toBeInTheDocument();
    expect(within(simBar).getByRole("button", { name: "Custom" })).toBeInTheDocument();
    expect(within(simBar).queryByRole("button", { name: "20d SMA" })).not.toBeInTheDocument();
    expect(within(simBar).queryByRole("button", { name: "50d SMA" })).not.toBeInTheDocument();
  });

  it("hides R:R pill and Entry Scenario simulator when resistancePrice is missing", () => {
    render(
      <PriceLevelRuler
        ticker="NVDA"
        spotPrice={196.4}
        sma50={192.1}
        invalidationPrice={190.0}
      />,
    );

    expect(screen.queryByTestId("price-ruler-rr-pill")).not.toBeInTheDocument();
    expect(screen.queryByTestId("price-ruler-entry-simulator")).not.toBeInTheDocument();
  });
});

// ── 2. TickerComparePanel Mobile Labels & Single-Icon Swap Button ─────────────

describe("TickerComparePanel mobile label & Swap button polish", () => {
  it("renders crisp non-clipping Conviction / Evidence labels, stacks gauge below sm:, and omits duplicate ⇄ on Swap", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 601, ticker: "MSFT", agent_id: 1, conviction: 4, confidence: 0.91 }),
        makeCard({ id: 602, ticker: "MSFT", agent_id: 2, conviction: 4, confidence: 0.89 }),
      ],
      total: 2,
      page: 1,
      page_size: 20,
    });

    const onPeerChange = vi.fn();
    const { TickerComparePanel } = await import("@/components/TickerComparePanel");
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={[
          makeCard({ id: 501, ticker: "NVDA", agent_id: 1, conviction: 5, confidence: 0.88 }),
          makeCard({ id: 502, ticker: "NVDA", agent_id: 2, conviction: 4, confidence: 0.84 }),
        ]}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onPeerChange={onPeerChange}
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const primaryCol = screen.getByTestId("compare-col-primary");
    const peerCol = screen.getByTestId("compare-col-peer");

    // Crisp labels without "Avg " prefix that clipped at 390px
    expect(within(primaryCol).getByText("Conviction")).toBeInTheDocument();
    expect(within(primaryCol).getByText("Evidence")).toBeInTheDocument();
    expect(within(primaryCol).queryByText(/Avg Conviction/i)).not.toBeInTheDocument();
    expect(within(primaryCol).queryByText(/Avg Evidence/i)).not.toBeInTheDocument();

    expect(await within(peerCol).findByText("Conviction")).toBeInTheDocument();
    expect(within(peerCol).getByText("Evidence")).toBeInTheDocument();

    // Metric cards carry min-w-0 and gauge container stacks vertically below sm:
    const convictionLabel = within(primaryCol).getByText("Conviction");
    const metricCard = convictionLabel.parentElement!;
    expect(metricCard.className).toContain("min-w-0");

    const gaugeRow = metricCard.parentElement!.parentElement!.parentElement!;
    expect(gaugeRow.className).toContain("flex-col");
    expect(gaugeRow.className).toContain("sm:flex-row");

    // Swap button has ArrowLeftRight SVG icon and clean "Swap" text with NO duplicate "⇄"
    const swapBtn = screen.getByRole("button", { name: "Swap" });
    expect(swapBtn.textContent?.trim()).toBe("Swap");
    expect(swapBtn.textContent).not.toContain("⇄");
    expect(swapBtn.querySelector("svg")).not.toBeNull();

    // Peer switch notifies parent via onPeerChange
    fireEvent.click(screen.getByRole("button", { name: "LLY" }));
    expect(onPeerChange).toHaveBeenCalledWith("LLY");
  });
});

// ── 3. TickerBoard URL Query Sync on Compare Toggle, Peer Change & Swap ───────

describe("TickerBoard Compare URL query synchronization", () => {
  it("syncs ?ticker=<PRIMARY>&compare=<PEER> on open, peer switch, swap, and removes compare on close", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "analyst@fund.io",
      username: "Analyst",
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
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => ({
      items: [makeCard({ ticker: params?.ticker ?? "NVDA" })],
      total: 1,
      page: 1,
      page_size: 20,
    }));
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [],
    });

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    // Open Compare Mode -> syncs ?ticker=NVDA&compare=MSFT
    const compareBtn = await screen.findByRole("button", { name: /^compare$/i });
    fireEvent.click(compareBtn);
    expect(await screen.findByTestId("ticker-compare-panel")).toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("ticker")).toBe("NVDA");
    expect(new URLSearchParams(window.location.search).get("compare")).toBe("MSFT");

    // Pick peer chip LLY -> syncs ?ticker=NVDA&compare=LLY
    fireEvent.click(screen.getByRole("button", { name: "LLY" }));
    await waitFor(() => {
      expect(new URLSearchParams(window.location.search).get("compare")).toBe("LLY");
    });
    expect(new URLSearchParams(window.location.search).get("ticker")).toBe("NVDA");

    // Swap primary ↔ peer -> syncs ?ticker=LLY&compare=NVDA
    fireEvent.click(screen.getByRole("button", { name: "Swap" }));
    await waitFor(() => {
      expect(new URLSearchParams(window.location.search).get("ticker")).toBe("LLY");
      expect(new URLSearchParams(window.location.search).get("compare")).toBe("NVDA");
    });

    // Close Compare Mode -> removes compare param while keeping ticker=LLY
    fireEvent.click(screen.getByRole("button", { name: /close head-to-head compare/i }));
    expect(screen.queryByTestId("ticker-compare-panel")).not.toBeInTheDocument();
    expect(new URLSearchParams(window.location.search).get("ticker")).toBe("LLY");
    expect(new URLSearchParams(window.location.search).get("compare")).toBeNull();
  });
});
