/**
 * Unit tests for Cycle 10B:
 * - /supply-chain: Interactive Supply-Chain Shock & Ripple Impact Simulator
 *   (Baseline, Upstream Bottleneck, Capex Surge (+15%), Export / Tariff Shock),
 *   directional ripple badges on Value-Chain Position Rail & company cards,
 *   exact real node counts + live desk alignment readout, deterministic cross-sector
 *   behavior, and 1-click Upstream vs Downstream Compare link.
 * - /sectors: Live MarketPulse desk coverage dots on covered movers with clean
 *   consensus tooltips, 1-click "Compare Leader vs Laggard →" pill link when
 *   leader and laggard are distinct, and strict numeric return polarity styling.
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

import { MarketProvider } from "@/lib/market-context";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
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
  MarketSectorsResponse,
  SupplyChainData,
  SupplyChainSummary,
} from "@/lib/api";
import type { SignalCard } from "@/types/api";

let mockedPathname = "/supply-chain";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  fetchAgents: undefined,
  fetchMarketQuotes: undefined,
  fetchMarketSectorCatalog: undefined,
  fetchMarketSectors: vi.fn(),
  fetchReports: vi.fn(),
  fetchSignalCard: undefined,
  fetchSignals: vi.fn(),
  fetchSupplyChain: vi.fn(),
  fetchSupplyChainSectors: vi.fn(),
}));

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

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Demand remains supply constrained.",
    key_catalyst: "CoWoS capacity ramp",
    key_risk: "Export controls",
    confidence: 0.85,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-06-15T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

const SECTORS_LIST: SupplyChainSummary[] = [
  {
    id: "ai_semiconductors",
    name: "AI & Semiconductors",
    description: "Chips → servers → cloud platforms → power",
    market: "us",
  },
  {
    id: "optical_communications",
    name: "Optical & Light Communication",
    description: "Test → optical components → DC networking",
    market: "us",
  },
];

const AI_CHAIN: SupplyChainData = {
  id: "ai_semiconductors",
  name: "AI & Semiconductors",
  description: "Chips → servers → data centers → energy",
  chain_layers: [
    { name: "Raw Materials & IP", color: "#B0BEC5" },
    { name: "Fabrication", color: "#90CAF9" },
    { name: "Chip Design", color: "#81C784" },
    { name: "Server Assembly", color: "#FFB74D" },
    { name: "Cloud & AI Platforms", color: "#CE93D8" },
    { name: "Energy Infrastructure", color: "#F06292" },
  ],
  companies: [
    {
      ticker: "TSM",
      name: "Taiwan Semiconductor (TSMC)",
      layer: "Fabrication",
      products: ["N3E chips", "CoWoS packaging"],
      supplies_to: ["NVDA", "SMCI"],
      receives_from: ["ASML", "Shin-Etsu"],
      revenue_segments: {
        "Advanced Process (<=7nm)": { pct: 67, description: "AI/HPC nodes" },
        "Mature Process": { pct: 33, description: "Auto and IoT" },
      },
      cost_inputs: {
        "Photolithography Equipment": { pct: 22, source: "ASML (Netherlands)" },
        "Labor & R&D": { pct: 18, source: "Taiwan engineers" },
      },
    },
    {
      ticker: "NVDA",
      name: "NVIDIA",
      layer: "Chip Design",
      products: ["B200 GPU", "GB200 NVL72"],
      supplies_to: ["SMCI", "MSFT", "GOOGL"],
      receives_from: ["TSM"],
      revenue_segments: {
        "Data Center": { pct: 88, description: "AI GPUs and networking" },
        Gaming: { pct: 12, description: "GeForce GPUs" },
      },
      cost_inputs: {
        "Chip Fabrication": { pct: 35, source: "TSMC in Taiwan" },
        "Memory (HBM)": { pct: 20, source: "SK Hynix" },
      },
    },
    {
      ticker: "SMCI",
      name: "Super Micro Computer",
      layer: "Server Assembly",
      products: ["Liquid-cooled AI racks"],
      supplies_to: ["MSFT", "GOOGL"],
      receives_from: ["NVDA", "TSM"],
      revenue_segments: {
        "AI/GPU Server Systems": { pct: 65, description: "GPU clusters" },
        Storage: { pct: 35, description: "Enterprise storage" },
      },
      cost_inputs: {
        GPUs: { pct: 45, source: "NVIDIA / Taiwan & Netherlands assembly" },
      },
    },
    {
      ticker: "MSFT",
      name: "Microsoft",
      layer: "Cloud & AI Platforms",
      products: ["Azure AI", "Copilot"],
      supplies_to: ["end_users"],
      receives_from: ["NVDA", "SMCI", "CEG"],
      revenue_segments: {
        "Intelligent Cloud": { pct: 44, description: "Azure AI services" },
        Productivity: { pct: 56, description: "Office 365 & Windows" },
      },
      cost_inputs: {
        "Data Center Capex": { pct: 30, source: "Servers & GPUs" },
      },
    },
    {
      ticker: "GOOGL",
      name: "Alphabet (Google)",
      layer: "Cloud & AI Platforms",
      products: ["Gemini AI", "Google Cloud"],
      supplies_to: ["end_users"],
      receives_from: ["NVDA", "SMCI"],
      revenue_segments: {
        "Google Search": { pct: 57, description: "Search ads" },
        "Google Cloud": { pct: 43, description: "GCP & YouTube" },
      },
      cost_inputs: {
        "Data Center Capex": { pct: 28, source: "Custom TPUs & servers" },
      },
    },
    {
      ticker: "CEG",
      name: "Constellation Energy",
      layer: "Energy Infrastructure",
      products: ["Nuclear PPAs"],
      supplies_to: ["MSFT"],
      receives_from: ["Cameco"],
      revenue_segments: {
        "Nuclear Generation": { pct: 55, description: "US nuclear fleet" },
        "Power Marketing": { pct: 45, description: "Wholesale power" },
      },
      cost_inputs: {
        "Operations & Maintenance": { pct: 35, source: "US plant workforce" },
      },
    },
  ],
  key_flows: [
    { from: "ASML", to: "TSM", label: "EUV lithography", value: 22 },
    { from: "TSM", to: "NVDA", label: "Chip fabrication", value: 35 },
    { from: "TSM", to: "SMCI", label: "Subsystems", value: 15 },
    { from: "NVDA", to: "SMCI", label: "GPUs", value: 45 },
    { from: "SMCI", to: "MSFT", label: "AI servers", value: 30 },
    { from: "SMCI", to: "GOOGL", label: "AI servers", value: 25 },
    { from: "NVDA", to: "MSFT", label: "Direct GPU sales", value: 20 },
    { from: "NVDA", to: "GOOGL", label: "Direct GPU sales", value: 15 },
    { from: "CEG", to: "MSFT", label: "Nuclear PPA", value: 12 },
  ],
};

const OPTICAL_CHAIN: SupplyChainData = {
  id: "optical_communications",
  name: "Optical & Light Communication",
  description: "Test → optical components → DC networking",
  chain_layers: [
    { name: "Test & Measurement", color: "#B0BEC5" },
    { name: "Optical Components", color: "#90CAF9" },
    { name: "Data Center Networking", color: "#FFB74D" },
  ],
  companies: [
    {
      ticker: "KEYS",
      name: "Keysight Technologies",
      layer: "Test & Measurement",
      products: ["Network Analyzers"],
      supplies_to: ["LITE"],
      receives_from: ["semiconductor_suppliers"],
      revenue_segments: {
        "Communications Solutions": { pct: 55, description: "5G/6G test" },
      },
      cost_inputs: {
        "Precision Manufacturing": { pct: 20, source: "In-house calibration labs" },
      },
    },
    {
      ticker: "LITE",
      name: "Lumentum Holdings",
      layer: "Optical Components",
      products: ["800G transceivers"],
      supplies_to: ["ANET"],
      receives_from: ["KEYS", "wafer_suppliers"],
      revenue_segments: {
        "Cloud & Networking": { pct: 60, description: "800G/1.6T transceivers" },
      },
      cost_inputs: {
        "Precision Manufacturing": { pct: 20, source: "San Jose, Thailand fabs" },
      },
    },
    {
      ticker: "ANET",
      name: "Arista Networks",
      layer: "Data Center Networking",
      products: ["7800R4 spine switches"],
      supplies_to: ["MSFT", "META"],
      receives_from: ["LITE"],
      revenue_segments: {
        "Product Revenue": { pct: 80, description: "400G/800G platforms" },
      },
      cost_inputs: {
        "Optical Transceivers": { pct: 15, source: "Lumentum, Coherent" },
      },
    },
  ],
  key_flows: [
    { from: "KEYS", to: "LITE", label: "Test equipment", value: 12 },
    { from: "LITE", to: "ANET", label: "Optics modules", value: 25 },
  ],
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  mockedPathname = "/supply-chain";
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.clearAllMocks();
});

// ── 1. /supply-chain — Ripple Impact Simulator ────────────────────────────────

describe("SupplyChainPage Ripple Impact Simulator", () => {
  it("switches across all 4 shock scenarios, renders directional impact badges on rail & company cards, displays real counts, and links Upstream vs Downstream compare", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockImplementation(async (sectorId) =>
      sectorId === "optical_communications" ? OPTICAL_CHAIN : AI_CHAIN,
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 1, ticker: "TSM", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 2, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 3, ticker: "MSFT", agent_id: 1, signal: "BEARISH" }),
        makeSignalCard({ id: 4, ticker: "GOOGL", agent_id: 1, signal: "NEUTRAL" }),
      ],
      total: 4,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    // Wait for simulator toolbar to appear
    const simulator = await screen.findByRole("region", {
      name: /supply chain shock simulator/i,
    });
    expect(simulator).toBeInTheDocument();

    const baselineBtn = within(simulator).getByRole("button", { name: /^baseline$/i });
    const bottleneckBtn = within(simulator).getByRole("button", {
      name: /upstream bottleneck/i,
    });
    const capexBtn = within(simulator).getByRole("button", {
      name: /capex surge \(\+15%\)/i,
    });
    const tariffBtn = within(simulator).getByRole("button", {
      name: /export \/ tariff shock/i,
    });

    // Default Baseline state: active, no readout banner, no ripple badges
    expect(baselineBtn).toHaveAttribute("aria-pressed", "true");
    expect(baselineBtn).toHaveAttribute("data-active", "true");
    expect(screen.queryByTestId("ripple-readout-banner")).not.toBeInTheDocument();

    const rail = screen.getByLabelText("Value-chain position rail");
    const companyGrid = screen.getByLabelText("Supply chain company cards");
    expect(within(rail).queryByText("Pricing Power")).not.toBeInTheDocument();

    // 1) Switch to Upstream Bottleneck
    fireEvent.click(bottleneckBtn);
    expect(bottleneckBtn).toHaveAttribute("aria-pressed", "true");
    expect(baselineBtn).toHaveAttribute("aria-pressed", "false");

    const banner = screen.getByTestId("ripple-readout-banner");
    expect(banner).toHaveTextContent(/Upstream Bottleneck:/i);
    expect(banner).toHaveTextContent(/2 suppliers gain pricing power/i);
    expect(banner).toHaveTextContent(/2 midstream squeeze/i);
    expect(banner).toHaveTextContent(/2 downstream nodes face lead-time pressure/i);
    expect(banner).toHaveTextContent(/1 bullish desk aligned/i);

    const compareLink = within(banner).getByRole("link", {
      name: /compare upstream vs downstream/i,
    });
    expect(compareLink).toHaveAttribute("href", "/tickers?ticker=TSM&compare=MSFT");

    // Verify directional badges across BOTH Value-Chain Position Rail AND Company Cards
    const railTsm = within(rail).getByRole("button", { name: /TSM/i });
    const railNvda = within(rail).getByRole("button", { name: /NVDA/i });
    const railMsft = within(rail).getByRole("button", { name: /MSFT/i });
    expect(railTsm).toHaveAttribute("data-ripple-impact", "Pricing Power");
    expect(railTsm).toHaveTextContent("Pricing Power");
    expect(railNvda).toHaveAttribute("data-ripple-impact", "Margin Squeeze");
    expect(railMsft).toHaveAttribute("data-ripple-impact", "Supply Constrained");

    const cardCeg = within(companyGrid).getByRole("button", { name: /CEG/i });
    const cardSmci = within(companyGrid).getByRole("button", { name: /SMCI/i });
    const cardGoogl = within(companyGrid).getByRole("button", { name: /GOOGL/i });
    expect(cardCeg).toHaveAttribute("data-ripple-impact", "Pricing Power");
    expect(cardSmci).toHaveAttribute("data-ripple-impact", "Margin Squeeze");
    expect(cardGoogl).toHaveAttribute("data-ripple-impact", "Supply Constrained");

    // 2) Switch to Capex Surge (+15%)
    fireEvent.click(capexBtn);
    expect(capexBtn).toHaveAttribute("aria-pressed", "true");
    expect(bottleneckBtn).toHaveAttribute("aria-pressed", "false");

    const capexBanner = screen.getByTestId("ripple-readout-banner");
    expect(capexBanner).toHaveTextContent(/Capex Surge \(\+15%\):/i);
    expect(capexBanner).toHaveTextContent(/4 high-beta enablers/i);
    expect(capexBanner).toHaveTextContent(/2 volume tailwind nodes/i);
    expect(capexBanner).toHaveTextContent(/2 bullish desks aligned/i);
    expect(within(rail).getByRole("button", { name: /TSM/i })).toHaveAttribute(
      "data-ripple-impact",
      "High-Beta Tailwind",
    );
    expect(within(rail).getByRole("button", { name: /NVDA/i })).toHaveAttribute(
      "data-ripple-impact",
      "High-Beta Tailwind",
    );
    expect(within(companyGrid).getByRole("button", { name: /MSFT/i })).toHaveAttribute(
      "data-ripple-impact",
      "Volume Tailwind",
    );

    // 3) Switch to Export / Tariff Shock
    fireEvent.click(tariffBtn);
    expect(tariffBtn).toHaveAttribute("aria-pressed", "true");

    const tariffBanner = screen.getByTestId("ripple-readout-banner");
    expect(tariffBanner).toHaveTextContent(/Export \/ Tariff Shock:/i);
    expect(tariffBanner).toHaveTextContent(/5 nodes flagged for policy risk/i);
    expect(tariffBanner).toHaveTextContent(/1 substitution watch/i);
    expect(tariffBanner).toHaveTextContent(/1 bearish desk aligned/i);
    expect(within(rail).getByRole("button", { name: /NVDA/i })).toHaveAttribute(
      "data-ripple-impact",
      "Policy Risk",
    );
    expect(within(companyGrid).getByRole("button", { name: /CEG/i })).toHaveAttribute(
      "data-ripple-impact",
      "Substitution Watch",
    );

    // 4) Switch sector to Optical & Light Communication while shock is active — deterministic recomputation
    const sectorSelect = screen.getByRole("combobox");
    fireEvent.change(sectorSelect, { target: { value: "optical_communications" } });

    await waitFor(() => {
      const optBanner = screen.getByTestId("ripple-readout-banner");
      const optCompare = within(optBanner).getByRole("link", {
        name: /compare upstream vs downstream/i,
      });
      expect(optCompare).toHaveAttribute("href", "/tickers?ticker=KEYS&compare=ANET");
    });

    const optRail = screen.getByLabelText("Value-chain position rail");
    expect(within(optRail).getByRole("button", { name: /KEYS/i })).toHaveAttribute(
      "data-ripple-impact",
      "Substitution Watch",
    );
    expect(within(optRail).getByRole("button", { name: /ANET/i })).toHaveAttribute(
      "data-ripple-impact",
      "Policy Risk",
    );

    // Re-query buttons on the active Optical simulator & switch back to Upstream Bottleneck
    const optSimulator = screen.getByRole("region", {
      name: /supply chain shock simulator/i,
    });
    fireEvent.click(
      within(optSimulator).getByRole("button", { name: /upstream bottleneck/i }),
    );
    expect(within(optRail).getByRole("button", { name: /KEYS/i })).toHaveAttribute(
      "data-ripple-impact",
      "Pricing Power",
    );
    expect(within(optRail).getByRole("button", { name: /LITE/i })).toHaveAttribute(
      "data-ripple-impact",
      "Margin Squeeze",
    );
    expect(within(optRail).getByRole("button", { name: /ANET/i })).toHaveAttribute(
      "data-ripple-impact",
      "Supply Constrained",
    );

    // 5) Reset to Baseline clears banner and badges
    const optBaselineBtn = within(optSimulator).getByRole("button", {
      name: /^baseline$/i,
    });
    fireEvent.click(optBaselineBtn);
    expect(optBaselineBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("ripple-readout-banner")).not.toBeInTheDocument();
    expect(within(optRail).getByRole("button", { name: /KEYS/i })).toHaveAttribute(
      "data-ripple-impact",
      "none",
    );
  });

  it("renders sibling 30s quick-inspect buttons on covered nodes & cards, opens InstantThesisPulseModal in-place, and syncs R review state via commute-review-store", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 1,
          ticker: "TSM",
          agent_id: 1,
          signal: "BULLISH",
          one_line: "N3E and CoWoS capacity remains sold out.",
        }),
        makeSignalCard({
          id: 2,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          one_line: "Blackwell rack shipments accelerating.",
        }),
        makeSignalCard({
          id: 3,
          ticker: "MSFT",
          agent_id: 1,
          signal: "BEARISH",
          one_line: "Capex intensity pressuring near-term FCF.",
        }),
        makeSignalCard({
          id: 4,
          ticker: "GOOGL",
          agent_id: 1,
          signal: "NEUTRAL",
          one_line: "Cloud backlog steady against search transition.",
        }),
      ],
      total: 4,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const rail = await screen.findByLabelText("Value-chain position rail");
    const companyGrid = screen.getByLabelText("Supply chain company cards");

    // Covered nodes render sibling 30s buttons (never nested inside <a> or outer <button>)
    const railNvdaBriefBtn = within(rail).getByTestId("supply-chain-brief-NVDA");
    const cardTsmBriefBtn = within(companyGrid).getByTestId("supply-chain-brief-TSM");
    expect(railNvdaBriefBtn).toHaveTextContent("30s");
    expect(cardTsmBriefBtn).toHaveTextContent("30s");
    expect(railNvdaBriefBtn.closest("a")).toBeNull();
    expect(railNvdaBriefBtn.parentElement?.closest("button")).toBeNull();
    expect(cardTsmBriefBtn.closest("a")).toBeNull();
    expect(cardTsmBriefBtn.parentElement?.closest("button")).toBeNull();

    // Uncovered companies (SMCI, CEG) do not render 30s buttons
    expect(screen.queryByTestId("supply-chain-brief-SMCI")).not.toBeInTheDocument();
    expect(screen.queryByTestId("supply-chain-brief-CEG")).not.toBeInTheDocument();

    // Clicking 30s on NVDA opens InstantThesisPulseModal in-place with coveredChainTickers queue
    fireEvent.click(railNvdaBriefBtn);
    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-synthesis")).toHaveTextContent(
      "Blackwell rack shipments accelerating.",
    );
    expect(within(drawer).getByTestId("instant-brief-stepper-position")).toHaveTextContent(
      "2 / 4",
    );

    // Pressing R marks NVDA reviewed in commute-review-store, syncs ✓ badge onto node & card, and advances to MSFT
    fireEvent.keyDown(document, { key: "r" });

    await waitFor(() => {
      expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    });
    expect(within(drawer).getByTestId("instant-brief-stepper-position")).toHaveTextContent(
      "3 / 4",
    );

    const stored = JSON.parse(
      window.localStorage.getItem(getCommuteReviewedStorageKey()) ?? "[]",
    ) as string[];
    expect(stored).toContain("NVDA");

    const railReviewedBadge = within(rail).getByTestId("supply-chain-reviewed-NVDA");
    expect(railReviewedBadge).toHaveAttribute("aria-label", "Reviewed today");
    expect(railReviewedBadge).toHaveTextContent("✓");

    const cardReviewedBadge = within(companyGrid).getByTestId(
      "supply-chain-card-reviewed-NVDA",
    );
    expect(cardReviewedBadge).toHaveAttribute("aria-label", "Reviewed today");
    expect(cardReviewedBadge).toHaveTextContent("✓");

    // Escape closes drawer, and clicking card 30s button on TSM opens drawer on TSM
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    });

    fireEvent.click(cardTsmBriefBtn);
    const tsmDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(tsmDrawer).getByRole("heading", { name: "TSM" })).toBeInTheDocument();
    expect(within(tsmDrawer).getByTestId("instant-brief-stepper-position")).toHaveTextContent(
      "1 / 4",
    );
  });

  it("renders Covered Exposure Triage clickable chips on active shock scenarios and Cross-Market HKEX/US bridge links", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 1,
          ticker: "TSM",
          agent_id: 1,
          signal: "BULLISH",
          one_line: "Foundry pricing power stays firm.",
        }),
        makeSignalCard({
          id: 2,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          one_line: "Supply allocation drives gross margin resilience.",
        }),
        makeSignalCard({
          id: 3,
          ticker: "MSFT",
          agent_id: 1,
          signal: "BEARISH",
          one_line: "GPU lead times push out Azure capacity ramp.",
        }),
        makeSignalCard({
          id: 4,
          ticker: "GOOGL",
          agent_id: 1,
          signal: "NEUTRAL",
          one_line: "TPU deployment offsets external server bottlenecks.",
        }),
      ],
      total: 4,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const simulator = await screen.findByRole("region", {
      name: /supply chain shock simulator/i,
    });

    // Cross-market HKEX bridge renders with 0700.HK / 9988.HK / 0981.HK links on US AI/Semis chain
    const hkBridge = screen.getByTestId("supply-chain-hkex-bridge");
    expect(within(hkBridge).getByRole("link", { name: /0700\.HK.*Tencent/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK",
    );
    expect(within(hkBridge).getByRole("link", { name: /9988\.HK.*Alibaba/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=9988.HK",
    );
    expect(within(hkBridge).getByRole("link", { name: /0981\.HK.*SMIC/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=0981.HK",
    );
    expect(screen.queryByTestId("ripple-covered-exposure")).not.toBeInTheDocument();

    // Activate Upstream Bottleneck -> shows both Covered pressured and Covered beneficiaries strictly for covered tickers
    fireEvent.click(within(simulator).getByRole("button", { name: /upstream bottleneck/i }));

    const exposure = screen.getByTestId("ripple-covered-exposure");
    expect(within(exposure).getByText(/covered pressured/i)).toBeInTheDocument();
    expect(within(exposure).getByText(/covered beneficiaries/i)).toBeInTheDocument();

    const nvdaChip = within(exposure).getByTestId("ripple-exposure-chip-NVDA");
    const msftChip = within(exposure).getByTestId("ripple-exposure-chip-MSFT");
    const tsmChip = within(exposure).getByTestId("ripple-exposure-chip-TSM");
    expect(nvdaChip).toHaveAttribute("data-exposure-bucket", "pressured");
    expect(msftChip).toHaveAttribute("data-exposure-bucket", "pressured");
    expect(tsmChip).toHaveAttribute("data-exposure-bucket", "beneficiary");

    // Uncovered companies (SMCI, CEG) are excluded from Covered Exposure Triage
    expect(
      within(exposure).queryByTestId("ripple-exposure-chip-SMCI"),
    ).not.toBeInTheDocument();
    expect(
      within(exposure).queryByTestId("ripple-exposure-chip-CEG"),
    ).not.toBeInTheDocument();

    // Clicking a covered exposure chip immediately opens InstantThesisPulseModal for that ticker
    fireEvent.click(msftChip);
    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-synthesis")).toHaveTextContent(
      "GPU lead times push out Azure capacity ramp.",
    );

    // Close drawer and switch to Capex Surge (+15%) -> empty pressured bucket omitted cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    });

    fireEvent.click(within(simulator).getByRole("button", { name: /capex surge \(\+15%\)/i }));
    const capexExposure = screen.getByTestId("ripple-covered-exposure");
    expect(within(capexExposure).queryByText(/covered pressured/i)).not.toBeInTheDocument();
    expect(within(capexExposure).getByText(/covered beneficiaries/i)).toBeInTheDocument();
    expect(within(capexExposure).getByTestId("ripple-exposure-chip-NVDA")).toHaveAttribute(
      "data-exposure-bucket",
      "beneficiary",
    );

    // HK market mode renders Cross-Market US counterparts bridge (NVDA / TSM / MSFT)
    cleanup();
    window.localStorage.setItem("marketpulse-market", "hk");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue([]);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<SupplyChainPage />);
    const usBridge = await screen.findByTestId("supply-chain-hkex-bridge");
    expect(within(usBridge).getByRole("link", { name: /NVDA.*NVIDIA/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );
    expect(within(usBridge).getByRole("link", { name: /TSM.*TSMC/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=TSM",
    );
    expect(within(usBridge).getByRole("link", { name: /MSFT.*Microsoft/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=MSFT",
    );
  });

  it("copies a structured Markdown shock impact table matching the active scenario (updating on scenario switch) with 2s emerald 'Copied table' confirmation", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 1, ticker: "TSM", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 2, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 3, ticker: "MSFT", agent_id: 1, signal: "BEARISH" }),
        makeSignalCard({ id: 4, ticker: "GOOGL", agent_id: 1, signal: "NEUTRAL" }),
      ],
      total: 4,
      page: 1,
      page_size: 40,
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const simulator = await screen.findByRole("region", {
      name: /supply chain shock simulator/i,
    });
    const copyBtn = within(simulator).getByTestId(
      "supply-chain-copy-shock-btn",
    );
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Shock Table");

    // Wait for live signals to hydrate before activating fake timers
    await waitFor(() => {
      expect(api.fetchSignals).toHaveBeenCalled();
    });

    vi.useFakeTimers();
    try {
      // 1) Copy Baseline shock matrix
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const mdBaseline = writeText.mock.calls[0][0] as string;
      expect(mdBaseline).toMatch(
        /^# MarketPulse Supply-Chain Shock Matrix — Baseline \(\d{4}-\d{2}-\d{2}\)/,
      );
      expect(mdBaseline).toContain("Covered exposure: 4/6 desk-covered");
      expect(mdBaseline).toContain(
        "| Value-Chain Stage | Shock Direction | Key Equities & Covered Stance | Transmission Mechanism |",
      );
      expect(mdBaseline).toContain(
        "| Fabrication | Baseline (Live Consensus) | TSM (BULLISH) |",
      );
      expect(mdBaseline).toContain(
        "Cross-Market Asia / HKEX Bridge: 0700.HK / 9988.HK / 0981.HK ↔ NVDA / TSM / MSFT",
      );
      expect(mdBaseline).toContain(
        "> Generated by MarketPulse · Supply-chain shock mapping · Not financial advice.",
      );

      // Emerald confirmation holds for 2s then reverts
      expect(copyBtn).toHaveTextContent("✓ Copied table");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied table");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Shock Table");

      // 2) Switch to Upstream Bottleneck -> table updates dynamically
      fireEvent.click(
        within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
      );

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(2);
      const mdBottleneck = writeText.mock.calls[1][0] as string;
      expect(mdBottleneck).toMatch(
        /^# MarketPulse Supply-Chain Shock Matrix — Upstream Bottleneck \(\d{4}-\d{2}-\d{2}\)/,
      );
      expect(mdBottleneck).toContain(
        "Covered exposure: 4/6 desk-covered (3 pressured, 1 beneficiary)",
      );
      expect(mdBottleneck).toContain(
        "| Fabrication | Pricing Power | TSM (BULLISH) | Earliest bottleneck supplier tier captures scarcity pricing and backlog leverage. |",
      );
      expect(mdBottleneck).toContain(
        "| Chip Design | Margin Squeeze | NVDA (BULLISH) |",
      );
      expect(mdBottleneck).toContain(
        "| Cloud & AI Platforms | Supply Constrained | MSFT (BEARISH), GOOGL (NEUTRAL) |",
      );
      expect(mdBottleneck).toContain(
        "0700.HK / 9988.HK / 0981.HK ↔ NVDA / TSM / MSFT",
      );

      // 3) Switch to Export / Tariff Shock -> resets copied state and copies updated table
      fireEvent.click(
        within(simulator).getByRole("button", {
          name: /export \/ tariff shock/i,
        }),
      );
      expect(copyBtn).toHaveTextContent("Copy Shock Table");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(3);
      const mdTariff = writeText.mock.calls[2][0] as string;
      expect(mdTariff).toMatch(
        /^# MarketPulse Supply-Chain Shock Matrix — Export \/ Tariff Shock \(\d{4}-\d{2}-\d{2}\)/,
      );
      expect(mdTariff).toContain(
        "| Chip Design | Policy Risk | NVDA (BULLISH) |",
      );
      expect(mdTariff).toContain(
        "| Energy Infrastructure | Substitution Watch | CEG (Uncovered) |",
      );
      expect(mdTariff).toContain(
        "> Generated by MarketPulse · Supply-chain shock mapping · Not financial advice.",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders Print / PDF button (print:hidden, invokes window.print) and a print-only <section> masthead that updates dynamically across shock scenarios, sectors, and markets", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockImplementation(async (sectorId) =>
      sectorId === "optical_communications" ? OPTICAL_CHAIN : AI_CHAIN,
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 1, ticker: "TSM", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 2, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
      ],
      total: 2,
      page: 1,
      page_size: 40,
    });

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    try {
      const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
      renderWithProviders(<SupplyChainPage />);

      const simulator = await screen.findByRole("region", {
        name: /supply chain shock simulator/i,
      });

      // Print / PDF button sits beside Copy Shock Table with print:hidden and calls window.print()
      const printBtn = within(simulator).getByTestId("supply-chain-print-btn");
      expect(printBtn.className).toContain("al-chip-btn");
      expect(printBtn.className).toContain("print:hidden");
      expect(printBtn).toHaveTextContent("Print / PDF");

      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Print-only institutional masthead uses <section> (never <header>) with hidden print:block
      const masthead = screen.getByTestId("supply-chain-print-masthead");
      expect(masthead.tagName).toBe("SECTION");
      expect(masthead.className).toContain("al-print-block");
      expect(masthead.className).toContain("hidden");
      expect(masthead.className).toContain("print:block");
      expect(masthead).toHaveTextContent(
        "MarketPulse · Supply Chain & Shock Ripple Map",
      );
      expect(masthead.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(masthead).toHaveTextContent("US Equities");
      expect(masthead).toHaveTextContent("AI & Semiconductors");
      expect(masthead).toHaveTextContent("Baseline Map");

      // Switching shock scenarios dynamically updates masthead scenario label
      fireEvent.click(
        within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
      );
      expect(masthead).toHaveTextContent("Upstream Bottleneck");
      expect(masthead).not.toHaveTextContent("Baseline Map");

      fireEvent.click(
        within(simulator).getByRole("button", { name: /capex surge \(\+15%\)/i }),
      );
      expect(masthead).toHaveTextContent("Capex Surge (+15%)");

      fireEvent.click(
        within(simulator).getByRole("button", { name: /export \/ tariff shock/i }),
      );
      expect(masthead).toHaveTextContent("Export / Tariff Shock");

      // Switching sector updates masthead sector name dynamically
      const sectorSelect = screen.getByRole("combobox");
      fireEvent.change(sectorSelect, {
        target: { value: "optical_communications" },
      });
      await waitFor(() => {
        expect(masthead).toHaveTextContent("Optical & Light Communication");
      });

      // Re-query active simulator after sector chain reloads & reset back to Baseline
      const optSimulator = await screen.findByRole("region", {
        name: /supply chain shock simulator/i,
      });
      fireEvent.click(
        within(optSimulator).getByRole("button", { name: /^baseline$/i }),
      );
      expect(masthead).toHaveTextContent("Baseline Map");

      // HKEX market mode renders Hong Kong (HKEX) on the print masthead
      cleanup();
      window.localStorage.setItem("marketpulse-market", "hk");
      vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue([]);
      vi.mocked(api.fetchSignals).mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        page_size: 40,
      });

      renderWithProviders(<SupplyChainPage />);
      const hkMasthead = await screen.findByTestId("supply-chain-print-masthead");
      expect(hkMasthead.tagName).toBe("SECTION");
      await waitFor(() => {
        expect(hkMasthead).toHaveTextContent("Hong Kong (HKEX)");
      });
      expect(hkMasthead).toHaveTextContent("Baseline Map");
    } finally {
      printSpy.mockRestore();
    }
  });

  it("hides supply-chain-my-book-filter-btn when 0 holdings match and shows live count pill when holdings match", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 1, ticker: "NVDA", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const companyGrid = await screen.findByLabelText("Supply chain company cards");
    expect(within(companyGrid).getAllByTestId("supply-chain-company-card")).toHaveLength(6);
    expect(screen.queryByTestId("supply-chain-my-book-filter-btn")).not.toBeInTheDocument();

    // Non-matching holding keeps filter button completely hidden
    act(() => {
      upsertPortfolioHolding({ ticker: "AAPL", shares: 10, avgCost: 210 });
    });
    expect(screen.queryByTestId("supply-chain-my-book-filter-btn")).not.toBeInTheDocument();

    // Matching holdings reveal My Book (2) pill with print:hidden and aria-pressed="false"
    act(() => {
      upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
      upsertPortfolioHolding({ ticker: "TSM", shares: 12, avgCost: 185 });
    });

    const myBookBtn = await screen.findByTestId("supply-chain-my-book-filter-btn");
    expect(myBookBtn).toHaveTextContent("My Book (2)");
    expect(myBookBtn).toHaveAttribute("aria-pressed", "false");
    expect(myBookBtn.className).toContain("print:hidden");
    expect(myBookBtn.className).not.toContain("bg-[#fef9eb]");
  });

  it("toggles supply-chain-my-book-filter-btn with brushed-gold active contrast, playDeskSound('tick'), and filters company cards to owned holdings", async () => {
    upsertPortfolioHolding({ ticker: "nvda", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "TSM", shares: 12, avgCost: 185 });

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 1, ticker: "TSM", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 2, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
      ],
      total: 2,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
      renderWithProviders(<SupplyChainPage />);

      const myBookBtn = await screen.findByTestId("supply-chain-my-book-filter-btn");
      const companyGrid = screen.getByLabelText("Supply chain company cards");
      expect(within(companyGrid).getAllByTestId("supply-chain-company-card")).toHaveLength(6);

      // Toggle ON -> filters cards strictly to TSM + NVDA with brushed-gold contrast + tick cue
      fireEvent.click(myBookBtn);
      expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
      expect(myBookBtn.className).toContain("border-[var(--al-gold)]");
      expect(myBookBtn.className).toContain("bg-[#fef9eb]");
      expect(myBookBtn.className).toContain("text-[#7c5a00]");
      expect(myBookBtn.className).toContain("dark:bg-[#241d0c]");
      expect(myBookBtn.className).toContain("dark:text-[#f5d57a]");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const filteredCards = within(companyGrid).getAllByTestId("supply-chain-company-card");
      expect(filteredCards).toHaveLength(2);
      expect(filteredCards.map((el) => el.getAttribute("data-supply-chain-card"))).toEqual([
        "TSM",
        "NVDA",
      ]);
      expect(within(companyGrid).queryByRole("button", { name: /MSFT/i })).not.toBeInTheDocument();
      expect(within(companyGrid).queryByRole("button", { name: /SMCI/i })).not.toBeInTheDocument();

      // Toggle OFF -> restores all 6 company cards
      soundSpy.mockClear();
      fireEvent.click(myBookBtn);
      expect(myBookBtn).toHaveAttribute("aria-pressed", "false");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(within(companyGrid).getAllByTestId("supply-chain-company-card")).toHaveLength(6);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("resets supply-chain-my-book-filter-btn cleanly when switching sectors", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "TSM", shares: 12, avgCost: 185 });
    upsertPortfolioHolding({ ticker: "ANET", shares: 8, avgCost: 310 });

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockImplementation(async (sectorId) =>
      sectorId === "optical_communications" ? OPTICAL_CHAIN : AI_CHAIN,
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const myBookBtn = await screen.findByTestId("supply-chain-my-book-filter-btn");
    fireEvent.click(myBookBtn);
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      within(screen.getByLabelText("Supply chain company cards")).getAllByTestId(
        "supply-chain-company-card",
      ),
    ).toHaveLength(2);

    // Switch to Optical & Light Communication (1 owned holding: ANET) -> resets filter to false and renders all 3 cards
    const sectorSelect = screen.getByRole("combobox");
    fireEvent.change(sectorSelect, { target: { value: "optical_communications" } });

    await waitFor(() => {
      const optBtn = screen.getByTestId("supply-chain-my-book-filter-btn");
      expect(optBtn).toHaveTextContent("My Book (1)");
      expect(optBtn).toHaveAttribute("aria-pressed", "false");
    });

    const optGrid = screen.getByLabelText("Supply chain company cards");
    expect(within(optGrid).getAllByTestId("supply-chain-company-card")).toHaveLength(3);

    // Switch back to AI & Semiconductors -> stays reset (aria-pressed="false", all 6 cards visible)
    fireEvent.change(sectorSelect, { target: { value: "ai_semiconductors" } });
    await waitFor(() => {
      const aiBtn = screen.getByTestId("supply-chain-my-book-filter-btn");
      expect(aiBtn).toHaveTextContent("My Book (2)");
      expect(aiBtn).toHaveAttribute("aria-pressed", "false");
    });
    expect(
      within(screen.getByLabelText("Supply chain company cards")).getAllByTestId(
        "supply-chain-company-card",
      ),
    ).toHaveLength(6);
  });

  it("saves baseline supply-chain role into ticker-notes-store (<= 200 chars), plays complete cue, shows single-icon Saved without duplicate checkmark, and resets on company or shock change", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 1, ticker: "NVDA", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
      renderWithProviders(<SupplyChainPage />);

      const companyGrid = await screen.findByLabelText("Supply chain company cards");
      fireEvent.click(within(companyGrid).getByRole("button", { name: /NVDA/i }));

      const saveBtn = screen.getByTestId("supply-chain-save-note-btn");
      expect(saveBtn.className).toContain("print:hidden");
      expect(saveBtn).toHaveTextContent("Save Risk to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      // Save baseline supply-chain role for NVDA
      fireEvent.click(saveBtn);

      const savedEntry = getTickerNote("NVDA");
      expect(savedEntry).not.toBeNull();
      expect(savedEntry!.note).toMatch(
        /^\[Supply Chain · AI & Semiconductors\] NVDA \(Chip Design\):/,
      );
      expect(savedEntry!.note).toContain("B200 GPU");
      expect(savedEntry!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn.textContent).toBe("Saved");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelector("svg")).not.toBeNull();

      // Switching company resets Saved state immediately without useEffect setState
      fireEvent.click(within(companyGrid).getByRole("button", { name: /TSM/i }));
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save Risk to Note");

      // Saving TSM then activating a shock scenario also resets Saved state immediately
      fireEvent.click(saveBtn);
      expect(saveBtn.textContent).toBe("Saved");
      const simulator = screen.getByRole("region", {
        name: /supply chain shock simulator/i,
      });
      fireEvent.click(
        within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
      );
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save Risk to Note");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("saves active shock scenario impact with clean ellipsis truncation <= 200 chars, reverts Saved after 1800ms, and clears timer on unmount", async () => {
    const longChain: SupplyChainData = {
      ...AI_CHAIN,
      companies: [
        ...AI_CHAIN.companies,
        {
          ticker: "AVGO",
          name: "Broadcom Custom AI Silicon & Optical Networking Platform",
          layer: "Custom Silicon Packaging, Optical Interconnect & Hyperscale Infrastructure Fabrication",
          products: ["XPU ASICs", "Tomahawk 5 switches"],
          supplies_to: ["end_users"],
          receives_from: ["TSM"],
          revenue_segments: {
            "AI Accelerators & Networking": {
              pct: 75,
              description: "Global hyperscale custom accelerators and switches",
            },
          },
          cost_inputs: {
            "Wafer Foundry": { pct: 40, source: "TSMC in Taiwan and Japan" },
          },
        },
      ],
    };

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(longChain);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 1, ticker: "NVDA", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
      const { unmount } = renderWithProviders(<SupplyChainPage />);

      const simulator = await screen.findByRole("region", {
        name: /supply chain shock simulator/i,
      });
      const companyGrid = screen.getByLabelText("Supply chain company cards");
      fireEvent.click(within(companyGrid).getByRole("button", { name: /NVDA/i }));
      fireEvent.click(
        within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
      );

      vi.useFakeTimers();
      try {
        const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
        const saveBtn = screen.getByTestId("supply-chain-save-note-btn");

        // 1) Save Upstream Bottleneck impact for NVDA
        fireEvent.click(saveBtn);
        const shockNote = getTickerNote("NVDA");
        expect(shockNote).not.toBeNull();
        expect(shockNote!.note).toMatch(
          /^\[Supply Chain · Upstream Bottleneck · Margin Squeeze\] NVDA \(Chip Design\):/,
        );
        expect(shockNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
        expect(soundSpy).toHaveBeenCalledWith("complete");
        expect(saveBtn.textContent).toBe("Saved");
        expect(saveBtn.textContent).not.toContain("✓");

        // Holds Saved through 1700ms, resets cleanly after 1800ms
        act(() => {
          vi.advanceTimersByTime(1700);
        });
        expect(saveBtn.textContent).toBe("Saved");

        act(() => {
          vi.advanceTimersByTime(150);
        });
        expect(saveBtn).toHaveTextContent("Save Risk to Note");
        expect(saveBtn).toHaveAttribute("data-saved", "false");

        // 2) Long layer + Export / Tariff Shock -> cleanly truncated with … and strictly <= 200 chars
        fireEvent.click(within(companyGrid).getByRole("button", { name: /AVGO/i }));
        fireEvent.click(
          within(simulator).getByRole("button", { name: /export \/ tariff shock/i }),
        );
        clearTimeoutSpy.mockClear();
        fireEvent.click(saveBtn);

        const truncatedNote = getTickerNote("AVGO");
        expect(truncatedNote).not.toBeNull();
        expect(truncatedNote!.note).toMatch(
          /^\[Supply Chain · Export \/ Tariff Shock · Policy Risk\] AVGO \(/,
        );
        expect(truncatedNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
        expect(truncatedNote!.note.endsWith("…")).toBe(true);
        expect(saveBtn.textContent).toBe("Saved");

        // 3) Unmounting while 1800ms timer is pending clears the timeout
        unmount();
        expect(clearTimeoutSpy).toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces Next.js 16 default-only export invariant and zero .al-glass tokens with My Book filter and Save Risk to Note active", async () => {
    const supplyChainModule = await import("@/app/supply-chain/page");
    expect(Object.keys(supplyChainModule)).toEqual(["default"]);
    expect(typeof supplyChainModule.default).toBe("function");

    upsertPortfolioHolding({ ticker: "TSM", shares: 12, avgCost: 185 });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 1, ticker: "TSM", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const SupplyChainPage = supplyChainModule.default;
    const { container } = renderWithProviders(<SupplyChainPage />);

    const myBookBtn = await screen.findByTestId("supply-chain-my-book-filter-btn");
    fireEvent.click(myBookBtn);
    const simulator = screen.getByRole("region", {
      name: /supply chain shock simulator/i,
    });
    fireEvent.click(
      within(simulator).getByRole("button", { name: /capex surge \(\+15%\)/i }),
    );
    const saveBtn = screen.getByTestId("supply-chain-save-note-btn");
    fireEvent.click(saveBtn);

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(myBookBtn.className).toContain("print:hidden");
    expect(myBookBtn.className).toContain("max-w-full");
    expect(saveBtn.className).toContain("print:hidden");
    expect(saveBtn.className).toContain("max-w-full");
    expect(saveBtn.textContent).toBe("Saved");
    expect(saveBtn.textContent).not.toContain("✓");
  });
});

// ── 2. /sectors — Live Desk Coverage Dots & Leader vs Laggard Compare ────────

describe("SectorsPage live desk coverage and Leader vs Laggard compare", () => {
  it("renders live desk consensus dots on covered movers, generates Leader vs Laggard compare links, and preserves strict numeric return polarity", async () => {
    mockedPathname = "/sectors";
    const api = await import("@/lib/api");

    const sectorsResponse: MarketSectorsResponse = {
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        {
          id: "technology",
          name: "Technology",
          instrument: {
            ticker: "XLK",
            name: "Technology Select Sector SPDR",
            price: 232.4,
            change_1w_pct: 2.85,
            change_1m_pct: 5.4,
          },
          cap_weighted_change_1w_pct: 3.1,
          breadth: { advancers: 14, decliners: 4, total: 18 },
          constituent_count: 18,
          top_movers: [
            { ticker: "NVDA", price: 145.2, change_1w_pct: 5.4, market_cap: 3_500_000_000_000 },
            { ticker: "AVGO", price: 188.0, change_1w_pct: 2.1, market_cap: 880_000_000_000 },
          ],
          bottom_movers: [
            { ticker: "INTC", price: 21.4, change_1w_pct: -4.2, market_cap: 92_000_000_000 },
            { ticker: "AMD", price: 156.8, change_1w_pct: 0.65, market_cap: 254_000_000_000 },
          ],
        },
        {
          id: "energy",
          name: "Energy",
          instrument: {
            ticker: "XLE",
            name: "Energy Select Sector SPDR",
            price: 91.2,
            change_1w_pct: -1.15,
            change_1m_pct: -2.0,
          },
          cap_weighted_change_1w_pct: -0.95,
          breadth: { advancers: 3, decliners: 9, total: 12 },
          constituent_count: 12,
          top_movers: [
            { ticker: "XOM", price: 118.5, change_1w_pct: 1.8, market_cap: 520_000_000_000 },
          ],
          bottom_movers: [
            { ticker: "SLB", price: 42.1, change_1w_pct: -2.9, market_cap: 60_000_000_000 },
          ],
        },
        {
          id: "single_mover_sector",
          name: "Utilities",
          instrument: {
            ticker: "XLU",
            name: "Utilities Select Sector SPDR",
            price: 76.0,
            change_1w_pct: 0.4,
            change_1m_pct: 1.1,
          },
          cap_weighted_change_1w_pct: 0.4,
          breadth: { advancers: 1, decliners: 0, total: 1 },
          constituent_count: 1,
          top_movers: [
            { ticker: "CEG", price: 240.0, change_1w_pct: 3.15, market_cap: 75_000_000_000 },
          ],
          bottom_movers: [
            { ticker: "CEG", price: 240.0, change_1w_pct: 3.15, market_cap: 75_000_000_000 },
          ],
        },
      ],
    };

    vi.mocked(api.fetchMarketSectors).mockResolvedValue(sectorsResponse);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // NVDA: 2 BULLISH desks -> BULLISH consensus
        makeSignalCard({ id: 10, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 11, ticker: "NVDA", agent_id: 2, signal: "BULLISH" }),
        // INTC: 2 BEARISH desks -> BEARISH consensus
        makeSignalCard({ id: 12, ticker: "INTC", agent_id: 1, signal: "BEARISH" }),
        makeSignalCard({ id: 13, ticker: "INTC", agent_id: 2, signal: "BEARISH" }),
        // AMD: split 1 BULLISH + 1 BEARISH -> NEUTRAL consensus
        makeSignalCard({ id: 14, ticker: "AMD", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 15, ticker: "AMD", agent_id: 2, signal: "BEARISH" }),
      ],
      total: 6,
      page: 1,
      page_size: 40,
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    renderWithProviders(<SectorsPage />);

    // Live signals fetched for active market with page=1, page_size=40
    await waitFor(() => {
      expect(api.fetchSignals).toHaveBeenCalledWith({
        market: "us",
        page: 1,
        page_size: 40,
      });
    });

    const techCard = (await screen.findByRole("heading", { name: "Technology" })).closest(
      "article",
    ) as HTMLElement;
    const energyCard = screen.getByRole("heading", { name: "Energy" }).closest(
      "article",
    ) as HTMLElement;
    const utilitiesCard = screen.getByRole("heading", { name: "Utilities" }).closest(
      "article",
    ) as HTMLElement;

    // Live colored desk coverage dots on covered movers with clean tooltips
    const nvdaDot = await within(techCard).findByRole("img", {
      name: "NVDA · BULLISH consensus",
    });
    expect(nvdaDot).toHaveAttribute("title", "NVDA · BULLISH consensus");
    expect(nvdaDot).toHaveAttribute("data-consensus", "BULLISH");

    const intcDot = within(techCard).getByRole("img", {
      name: "INTC · BEARISH consensus",
    });
    expect(intcDot).toHaveAttribute("title", "INTC · BEARISH consensus");
    expect(intcDot).toHaveAttribute("data-consensus", "BEARISH");

    const amdDot = within(techCard).getByRole("img", {
      name: "AMD · NEUTRAL consensus",
    });
    expect(amdDot).toHaveAttribute("title", "AMD · NEUTRAL consensus");
    expect(amdDot).toHaveAttribute("data-consensus", "NEUTRAL");

    // Uncovered mover (AVGO) has no desk coverage dot
    expect(
      within(techCard).queryByRole("img", { name: /AVGO ·/i }),
    ).not.toBeInTheDocument();

    // Leader vs Laggard compare link on Technology & Energy cards
    const techCompare = within(techCard).getByRole("link", {
      name: /compare leader vs laggard/i,
    });
    expect(techCompare).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=INTC",
    );

    const energyCompare = within(energyCard).getByRole("link", {
      name: /compare leader vs laggard/i,
    });
    expect(energyCompare).toHaveAttribute(
      "href",
      "/tickers?ticker=XOM&compare=SLB",
    );

    // Distinctness guard: when top_movers[0] === bottom_movers[0], do NOT render self-compare link
    expect(
      within(utilitiesCard).queryByRole("link", {
        name: /compare leader vs laggard/i,
      }),
    ).not.toBeInTheDocument();

    // Numeric return polarity strictly accurate:
    // +5.40% leader -> positive & green; -4.20% laggard -> negative & red; +0.65% relative laggard -> positive & NEVER red
    const nvdaMoverLink = within(techCard).getByRole("link", { name: /NVDA.*\+5\.40%/i });
    expect(nvdaMoverLink).toHaveAttribute("data-polarity", "positive");
    expect(nvdaMoverLink).toHaveStyle({ color: "var(--al-bullish)" });

    const intcMoverLink = within(techCard).getByRole("link", { name: /INTC.*-4\.20%/i });
    expect(intcMoverLink).toHaveAttribute("data-polarity", "negative");
    expect(intcMoverLink).toHaveStyle({ color: "var(--al-bearish)" });

    const amdMoverLink = within(techCard).getByRole("link", { name: /AMD.*\+0\.65%/i });
    expect(amdMoverLink).toHaveAttribute("data-polarity", "positive");
    expect(amdMoverLink.style.color).not.toBe("var(--al-bearish)");
  });
});

// ── 3. Cycle 92B: Personal-Portfolio-Aware /supply-chain & /sectors ─────────

describe("Cycle 92B: Personal-Portfolio-Aware /supply-chain & /sectors", () => {
  beforeEach(() => {
    clearPortfolioState();
  });

  afterEach(() => {
    cleanup();
    clearPortfolioState();
  });

  it("/supply-chain hides Your Book Exposure and In Book badges when portfolio is empty or has no matching tickers, and exports default ONLY", async () => {
    const supplyChainModule = await import("@/app/supply-chain/page");
    expect(Object.keys(supplyChainModule)).toEqual(["default"]);
    expect(typeof supplyChainModule.default).toBe("function");

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 1, ticker: "NVDA", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const SupplyChainPage = supplyChainModule.default;
    const { container } = renderWithProviders(<SupplyChainPage />);

    await screen.findByLabelText("Supply chain company cards");
    expect(
      screen.queryByTestId("supply-chain-portfolio-exposure"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("supply-chain-in-book-NVDA"),
    ).not.toBeInTheDocument();
    expect(container.querySelector(".al-glass")).toBeNull();

    // Add a non-matching holding (AAPL is not in AI_CHAIN) -> strip remains hidden
    act(() => {
      upsertPortfolioHolding({ ticker: "AAPL", shares: 25, avgCost: 210 });
    });
    expect(
      screen.queryByTestId("supply-chain-portfolio-exposure"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("supply-chain-in-book-NVDA"),
    ).not.toBeInTheDocument();
  });

  it("/supply-chain renders Your Book Exposure with share counts, live shock impact badges, sibling 30s brief trigger, Portfolio link, and In Book card pills for owned holdings", async () => {
    upsertPortfolioHolding({ ticker: "nvda", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "TSM", shares: 12, avgCost: 185 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352 });

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockImplementation(async (sectorId) =>
      sectorId === "optical_communications" ? OPTICAL_CHAIN : AI_CHAIN,
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 101,
          ticker: "TSM",
          agent_id: 1,
          signal: "BULLISH",
          one_line: "Foundry utilization near full capacity.",
        }),
        makeSignalCard({
          id: 102,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          one_line: "Blackwell rack deliveries accelerating.",
        }),
      ],
      total: 2,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    const { container } = renderWithProviders(<SupplyChainPage />);

    const exposure = await screen.findByTestId("supply-chain-portfolio-exposure");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(exposure.className).not.toContain("al-glass");
    expect(exposure).toHaveTextContent("Your Book Exposure (2 held)");

    // Portfolio link is a clean print:hidden sibling (never wrapping a button)
    const portfolioLink = within(exposure).getByTestId("supply-chain-portfolio-link");
    expect(portfolioLink).toHaveAttribute("href", "/portfolio");
    expect(portfolioLink).toHaveTextContent("Portfolio →");
    expect(portfolioLink.className).toContain("print:hidden");
    expect(portfolioLink.querySelector("button")).toBeNull();

    // Owned items list shares + stage, and exclude non-chain holding 0700.HK
    const tsmItem = within(exposure).getByTestId("supply-chain-exposure-item-TSM");
    const nvdaItem = within(exposure).getByTestId("supply-chain-exposure-item-NVDA");
    expect(tsmItem).toHaveTextContent("TSM");
    expect(tsmItem).toHaveTextContent("12 sh");
    expect(tsmItem).toHaveTextContent("Fabrication");
    expect(nvdaItem).toHaveTextContent("NVDA");
    expect(nvdaItem).toHaveTextContent("15 sh");
    expect(nvdaItem).toHaveTextContent("Chip Design");
    expect(
      within(exposure).queryByTestId("supply-chain-exposure-item-0700.HK"),
    ).not.toBeInTheDocument();

    // Baseline has no shock impact pills
    expect(
      within(exposure).queryByTestId("supply-chain-exposure-impact-TSM"),
    ).not.toBeInTheDocument();

    // Company cards render In Book micro-pills strictly on owned companies
    const companyGrid = screen.getByLabelText("Supply chain company cards");
    expect(within(companyGrid).getByTestId("supply-chain-in-book-TSM")).toHaveTextContent(
      "In Book",
    );
    expect(within(companyGrid).getByTestId("supply-chain-in-book-NVDA")).toHaveTextContent(
      "In Book",
    );
    expect(
      within(companyGrid).queryByTestId("supply-chain-in-book-MSFT"),
    ).not.toBeInTheDocument();

    // Sibling 30s inspect button is never nested inside <a> or <button> and opens InstantThesisPulseModal
    const nvdaBriefBtn = within(exposure).getByTestId(
      "supply-chain-exposure-brief-NVDA",
    );
    expect(nvdaBriefBtn.closest("a")).toBeNull();
    expect(nvdaBriefBtn.parentElement?.closest("button")).toBeNull();
    expect(nvdaBriefBtn.className).toContain("print:hidden");

    fireEvent.click(nvdaBriefBtn);
    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    });

    // Activate Upstream Bottleneck -> directional shock badges appear on owned holdings
    const simulator = screen.getByRole("region", {
      name: /supply chain shock simulator/i,
    });
    fireEvent.click(
      within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
    );
    const tsmImpact = within(exposure).getByTestId(
      "supply-chain-exposure-impact-TSM",
    );
    const nvdaImpact = within(exposure).getByTestId(
      "supply-chain-exposure-impact-NVDA",
    );
    expect(tsmImpact).toHaveAttribute("data-shock-direction", "tailwind");
    expect(tsmImpact).toHaveTextContent(/Tailwind · Pricing Power/i);
    expect(nvdaImpact).toHaveAttribute("data-shock-direction", "at_risk");
    expect(nvdaImpact).toHaveTextContent(/At Risk · Margin Squeeze/i);

    // Activate Export / Tariff Shock -> NVDA tagged Headwind · Policy Risk
    fireEvent.click(
      within(simulator).getByRole("button", { name: /export \/ tariff shock/i }),
    );
    expect(
      within(exposure).getByTestId("supply-chain-exposure-impact-NVDA"),
    ).toHaveAttribute("data-shock-direction", "headwind");
    expect(
      within(exposure).getByTestId("supply-chain-exposure-impact-NVDA"),
    ).toHaveTextContent(/Headwind · Policy Risk/i);

    // Switching to Optical chain (0 owned holdings) hides Your Book Exposure completely
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "optical_communications" },
    });
    await waitFor(() => {
      expect(
        screen.queryByTestId("supply-chain-portfolio-exposure"),
      ).not.toBeInTheDocument();
    });
  });

  it("/supply-chain normalizes HKEX tickers across short/zero-padded forms (700.hk -> 0700.HK)", async () => {
    upsertPortfolioHolding({ ticker: "700.hk", shares: 200, avgCost: 350, currency: "HKD" });

    const hkChain: SupplyChainData = {
      id: "hk_cloud_ai",
      name: "HK Cloud & AI Ecosystem",
      description: "Foundry → cloud platforms",
      chain_layers: [
        { name: "Domestic Foundry", color: "#90CAF9" },
        { name: "Cloud Platforms", color: "#CE93D8" },
      ],
      companies: [
        {
          ticker: "0981.HK",
          name: "SMIC",
          layer: "Domestic Foundry",
          products: ["Mature node wafers"],
          supplies_to: ["0700.HK"],
          receives_from: ["equipment_suppliers"],
          revenue_segments: { Foundry: { pct: 90, description: "Wafer fabrication" } },
          cost_inputs: { Equipment: { pct: 40, source: "China & Asia" } },
        },
        {
          ticker: "0700.HK",
          name: "Tencent Holdings",
          layer: "Cloud Platforms",
          products: ["Tencent Cloud", "WeChat"],
          supplies_to: ["end_users"],
          receives_from: ["0981.HK"],
          revenue_segments: { VAS: { pct: 50, description: "Gaming & social" } },
          cost_inputs: { Servers: { pct: 25, source: "Cloud capex" } },
        },
      ],
      key_flows: [{ from: "0981.HK", to: "0700.HK", label: "Silicon", value: 18 }],
    };

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue([
      {
        id: "hk_cloud_ai",
        name: "HK Cloud & AI Ecosystem",
        description: "Foundry → cloud platforms",
        market: "hk",
      },
    ]);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(hkChain);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const exposure = await screen.findByTestId("supply-chain-portfolio-exposure");
    expect(exposure).toHaveTextContent("Your Book Exposure (1 held)");
    expect(
      within(exposure).getByTestId("supply-chain-exposure-item-0700.HK"),
    ).toHaveTextContent("200 sh");
    expect(screen.getByTestId("supply-chain-in-book-0700.HK")).toHaveTextContent(
      "In Book",
    );
    expect(
      screen.queryByTestId("supply-chain-in-book-0981.HK"),
    ).not.toBeInTheDocument();
  });

  it("/sectors hides In Book badges when portfolio is empty, renders In Book (N) and brushed-gold mover indicators on matching US sectors without duplicating, and exports default ONLY", async () => {
    mockedPathname = "/sectors";
    const sectorsModule = await import("@/app/sectors/page");
    expect(Object.keys(sectorsModule)).toEqual(["default"]);
    expect(typeof sectorsModule.default).toBe("function");

    const api = await import("@/lib/api");
    const sectorsResponse: MarketSectorsResponse = {
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        {
          id: "technology",
          name: "Technology",
          instrument: {
            ticker: "XLK",
            name: "Technology Select Sector SPDR",
            price: 232.4,
            change_1w_pct: 2.85,
            change_1m_pct: 5.4,
          },
          cap_weighted_change_1w_pct: 3.1,
          breadth: { advancers: 14, decliners: 4, total: 18 },
          constituent_count: 18,
          top_movers: [
            { ticker: "NVDA", price: 145.2, change_1w_pct: 5.4, market_cap: 3_500_000_000_000 },
            { ticker: "AVGO", price: 188.0, change_1w_pct: 2.1, market_cap: 880_000_000_000 },
          ],
          bottom_movers: [
            { ticker: "INTC", price: 21.4, change_1w_pct: -4.2, market_cap: 92_000_000_000 },
          ],
        },
        {
          id: "energy",
          name: "Energy",
          instrument: {
            ticker: "XLE",
            name: "Energy Select Sector SPDR",
            price: 91.2,
            change_1w_pct: -1.15,
            change_1m_pct: -2.0,
          },
          cap_weighted_change_1w_pct: -0.95,
          breadth: { advancers: 3, decliners: 9, total: 12 },
          constituent_count: 12,
          top_movers: [
            { ticker: "XOM", price: 118.5, change_1w_pct: 1.8, market_cap: 520_000_000_000 },
          ],
          bottom_movers: [
            { ticker: "SLB", price: 42.1, change_1w_pct: -2.9, market_cap: 60_000_000_000 },
          ],
        },
      ],
    };

    vi.mocked(api.fetchMarketSectors).mockResolvedValue(sectorsResponse);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 201, ticker: "NVDA", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const SectorsPage = sectorsModule.default;
    const { container } = renderWithProviders(<SectorsPage />);

    const techHeading = await screen.findByRole("heading", { name: "Technology" });
    const techCard = techHeading.closest("article") as HTMLElement;
    const energyCard = screen
      .getByRole("heading", { name: "Energy" })
      .closest("article") as HTMLElement;

    // Empty portfolio -> zero In Book badges or mover dots
    expect(
      screen.queryByTestId("sector-in-book-badge-technology"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("sector-mover-in-book-NVDA"),
    ).not.toBeInTheDocument();
    expect(container.querySelector(".al-glass")).toBeNull();

    // Add NVDA (direct mover), MSFT (canonical Software & Cloud match), and 0700.HK (HKEX -> excluded from US Technology)
    act(() => {
      upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5 });
      upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 438 });
      upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    });

    const techBadge = await within(techCard).findByTestId(
      "sector-in-book-badge-technology",
    );
    expect(techBadge).toHaveTextContent("In Book (2)");
    expect(techBadge).toHaveAttribute("title", "Held: NVDA, MSFT");
    expect(techBadge.className).toContain("shrink-0");
    expect(techBadge.className).toContain("whitespace-nowrap");
    expect(techBadge.closest("button")).toBeNull();
    expect(techBadge.closest("a")).toBeNull();

    // Energy has 0 owned holdings -> badge stays hidden
    expect(
      within(energyCard).queryByTestId("sector-in-book-badge-energy"),
    ).not.toBeInTheDocument();

    // NVDA mover chip gets data-in-book="true" + brushed-gold dot while preserving strict positive return color
    const nvdaMoverLink = within(techCard).getByRole("link", {
      name: /NVDA.*\+5\.40%/i,
    });
    expect(nvdaMoverLink).toHaveAttribute("data-in-book", "true");
    expect(nvdaMoverLink).toHaveAttribute("data-polarity", "positive");
    expect(nvdaMoverLink).toHaveStyle({ color: "var(--al-bullish)" });
    expect(
      within(nvdaMoverLink).getByTestId("sector-mover-in-book-NVDA"),
    ).toBeInTheDocument();

    // Non-owned mover (AVGO) has no in-book marker
    const avgoMoverLink = within(techCard).getByRole("link", {
      name: /AVGO.*\+2\.10%/i,
    });
    expect(avgoMoverLink).not.toHaveAttribute("data-in-book");
    expect(
      within(techCard).queryByTestId("sector-mover-in-book-AVGO"),
    ).not.toBeInTheDocument();
    expect(container.querySelector(".al-glass")).toBeNull();
  });

  it("/sectors in HKEX mode matches 0700.HK on Hang Seng TECH and 1299.HK on HK Financials without cross-market US leakage", async () => {
    mockedPathname = "/sectors";
    window.localStorage.setItem("marketpulse-market", "hk");
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "1299.HK", shares: 1000, avgCost: 68.5, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 438, currency: "USD" });

    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketSectors).mockResolvedValue({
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
            { ticker: "0700.HK", price: 420.0, change_1w_pct: 4.1, market_cap: 3_800_000_000_000 },
          ],
          bottom_movers: [
            { ticker: "9988.HK", price: 96.5, change_1w_pct: -1.4, market_cap: 1_800_000_000_000 },
          ],
        },
        {
          id: "hk_financials",
          name: "Financials",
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
            { ticker: "0388.HK", price: 310.0, change_1w_pct: 1.5, market_cap: 390_000_000_000 },
          ],
          bottom_movers: [
            { ticker: "2318.HK", price: 46.2, change_1w_pct: -0.6, market_cap: 820_000_000_000 },
          ],
        },
      ],
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const { default: SectorsPage } = await import("@/app/sectors/page");
    const { container } = renderWithProviders(<SectorsPage />);

    const hkTechCard = (
      await screen.findByRole("heading", { name: "Hang Seng TECH" })
    ).closest("article") as HTMLElement;
    const hkFinCard = screen
      .getByRole("heading", { name: "Financials" })
      .closest("article") as HTMLElement;

    // 0700.HK matches once (deduped across direct mover + canonical China Internet), NVDA/MSFT excluded
    const hkTechBadge = within(hkTechCard).getByTestId(
      "sector-in-book-badge-hk_tech",
    );
    expect(hkTechBadge).toHaveTextContent("In Book (1)");
    expect(hkTechBadge).toHaveAttribute("title", "Held: 0700.HK");

    const tencentMover = within(hkTechCard).getByRole("link", {
      name: /0700\.HK.*\+4\.10%/i,
    });
    expect(tencentMover).toHaveAttribute("data-in-book", "true");
    expect(
      within(tencentMover).getByTestId("sector-mover-in-book-0700.HK"),
    ).toBeInTheDocument();

    // 1299.HK matches HK Financials via canonical Financials & Insurance classification
    const hkFinBadge = within(hkFinCard).getByTestId(
      "sector-in-book-badge-hk_financials",
    );
    expect(hkFinBadge).toHaveTextContent("In Book (1)");
    expect(hkFinBadge).toHaveAttribute("title", "Held: 1299.HK");
    expect(container.querySelector(".al-glass")).toBeNull();
  });
});

// ── 4. Cycle 131C: Blitz Shock Exposure & Selected Node Pin Toggle ──────────

describe("Cycle 131C: Supply-Chain Blitz Shock Exposure & Active Node Pin Toggle", () => {
  beforeEach(() => {
    clearPinnedTickers();
  });

  afterEach(() => {
    cleanup();
    clearPinnedTickers();
  });

  it("hides supply-chain-blitz-shock-btn on baseline and when 0 covered nodes are impacted during an active shock", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 301, ticker: "AAPL", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const simulator = await screen.findByRole("region", {
      name: /supply chain shock simulator/i,
    });

    // Hidden on baseline
    expect(
      within(simulator).queryByTestId("supply-chain-blitz-shock-btn"),
    ).not.toBeInTheDocument();

    // Still hidden on active shocks when 0 chain companies are covered
    fireEvent.click(
      within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
    );
    expect(screen.getByTestId("ripple-readout-banner")).toBeInTheDocument();
    expect(
      within(simulator).queryByTestId("supply-chain-blitz-shock-btn"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(simulator).getByRole("button", { name: /export \/ tariff shock/i }),
    );
    expect(
      within(simulator).queryByTestId("supply-chain-blitz-shock-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders supply-chain-blitz-shock-btn with brushed-gold highlight, Zap icon, print:hidden, and accurate count across active shock scenarios", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 311, ticker: "TSM", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 312, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 313, ticker: "MSFT", agent_id: 1, signal: "BEARISH" }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const simulator = await screen.findByRole("region", {
      name: /supply chain shock simulator/i,
    });

    // Hidden on baseline even with covered signals present
    expect(
      within(simulator).queryByTestId("supply-chain-blitz-shock-btn"),
    ).not.toBeInTheDocument();

    // Upstream Bottleneck -> visible with count 3 + brushed-gold highlight + print:hidden + Zap svg
    fireEvent.click(
      within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
    );
    const blitzBtn = within(simulator).getByTestId("supply-chain-blitz-shock-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Shock (3)");
    expect(blitzBtn.className).toContain("al-print-hide");
    expect(blitzBtn.className).toContain("print:hidden");
    expect(blitzBtn.className).toContain("border-[var(--al-gold)]");
    expect(blitzBtn.className).toContain("bg-[#fef9eb]");
    expect(blitzBtn.className).toContain("text-[#7c5a00]");
    expect(blitzBtn.className).toContain("dark:bg-[#241d0c]");
    expect(blitzBtn.className).toContain("dark:text-[#f5d57a]");
    expect(blitzBtn.querySelector("svg")).not.toBeNull();

    // Capex Surge (+15%) -> stays visible with count 3
    fireEvent.click(
      within(simulator).getByRole("button", { name: /capex surge \(\+15%\)/i }),
    );
    expect(
      within(simulator).getByTestId("supply-chain-blitz-shock-btn"),
    ).toHaveTextContent("Blitz Shock (3)");

    // Export / Tariff Shock -> stays visible with count 3
    fireEvent.click(
      within(simulator).getByRole("button", { name: /export \/ tariff shock/i }),
    );
    expect(
      within(simulator).getByTestId("supply-chain-blitz-shock-btn"),
    ).toHaveTextContent("Blitz Shock (3)");

    // Back to Baseline -> hidden again cleanly
    fireEvent.click(
      within(simulator).getByRole("button", { name: /^baseline$/i }),
    );
    expect(
      within(simulator).queryByTestId("supply-chain-blitz-shock-btn"),
    ).not.toBeInTheDocument();
  });

  it("clicks Blitz Shock on Upstream Bottleneck -> plays tick, opens InstantThesisPulseModal on first pressured ticker, steps across pressured-first queue, and restores full queue on close", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 321,
          ticker: "TSM",
          agent_id: 1,
          signal: "BULLISH",
          one_line: "Foundry pricing leverage holds.",
        }),
        makeSignalCard({
          id: 322,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          one_line: "Wafer allocation tightens near-term margins.",
        }),
        makeSignalCard({
          id: 323,
          ticker: "MSFT",
          agent_id: 1,
          signal: "BEARISH",
          one_line: "Cloud GPU lead times stretch.",
        }),
        makeSignalCard({
          id: 324,
          ticker: "GOOGL",
          agent_id: 1,
          signal: "NEUTRAL",
          one_line: "Server bottlenecks weigh on external racks.",
        }),
      ],
      total: 4,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
      renderWithProviders(<SupplyChainPage />);

      const simulator = await screen.findByRole("region", {
        name: /supply chain shock simulator/i,
      });
      fireEvent.click(
        within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
      );
      soundSpy.mockClear();

      const blitzBtn = within(simulator).getByTestId("supply-chain-blitz-shock-btn");
      expect(blitzBtn).toHaveTextContent("Blitz Shock (4)");

      fireEvent.click(blitzBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Opens on first pressured covered ticker: NVDA (NOT beneficiary TSM!)
      const drawer = await screen.findByTestId("instant-brief-drawer");
      expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 4");

      // Step Next through entire pressured-first queue: NVDA -> MSFT -> GOOGL -> TSM
      const nextBtn = within(drawer).getByRole("button", {
        name: /next stock in brief/i,
      });

      fireEvent.click(nextBtn);
      await waitFor(() => {
        expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
      });
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("2 / 4");

      fireEvent.click(nextBtn);
      await waitFor(() => {
        expect(within(drawer).getByRole("heading", { name: "GOOGL" })).toBeInTheDocument();
      });
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("3 / 4");

      fireEvent.click(nextBtn);
      await waitFor(() => {
        expect(within(drawer).getByRole("heading", { name: "TSM" })).toBeInTheDocument();
      });
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("4 / 4");

      // Closing modal clears shock override queue; regular 30s brief restores chain order (NVDA = 2 / 4)
      fireEvent.keyDown(document, { key: "Escape" });
      await waitFor(() => {
        expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
      });

      const rail = screen.getByLabelText("Value-chain position rail");
      fireEvent.click(within(rail).getByTestId("supply-chain-brief-NVDA"));
      const reopened = await screen.findByTestId("instant-brief-drawer");
      expect(within(reopened).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
      expect(
        within(reopened).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("2 / 4");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("orders pressured Policy Risk names ahead of shielded Substitution Watch nodes when blitzing Export / Tariff Shock", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 331, ticker: "CEG", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 332, ticker: "NVDA", agent_id: 1, signal: "BEARISH" }),
        makeSignalCard({ id: 333, ticker: "MSFT", agent_id: 1, signal: "NEUTRAL" }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
      renderWithProviders(<SupplyChainPage />);

      const simulator = await screen.findByRole("region", {
        name: /supply chain shock simulator/i,
      });
      fireEvent.click(
        within(simulator).getByRole("button", { name: /export \/ tariff shock/i }),
      );
      soundSpy.mockClear();

      const blitzBtn = within(simulator).getByTestId("supply-chain-blitz-shock-btn");
      expect(blitzBtn).toHaveTextContent("Blitz Shock (3)");
      fireEvent.click(blitzBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Policy Risk pressured tickers (NVDA, MSFT) come first; shielded CEG is last (3 / 3)
      const drawer = await screen.findByTestId("instant-brief-drawer");
      expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 3");

      const nextBtn = within(drawer).getByRole("button", {
        name: /next stock in brief/i,
      });
      fireEvent.click(nextBtn);
      await waitFor(() => {
        expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
      });

      fireEvent.click(nextBtn);
      await waitFor(() => {
        expect(within(drawer).getByRole("heading", { name: "CEG" })).toBeInTheDocument();
      });
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("3 / 3");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders supply-chain-pin-active-btn beside Save Risk to Note and toggles active US company in pinned-tickers-store with brushed-gold state, filled star, and tick cue", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 341, ticker: "TSM", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
      renderWithProviders(<SupplyChainPage />);

      const saveBtn = await screen.findByTestId("supply-chain-save-note-btn");
      const pinBtn = screen.getByTestId("supply-chain-pin-active-btn");

      // Placed beside Save Risk to Note in the same action container
      expect(pinBtn.parentElement).toBe(saveBtn.parentElement);
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn.className).toContain("al-print-hide");
      expect(pinBtn.className).toContain("print:hidden");
      expect(pinBtn.className).not.toContain("bg-[#fef9eb]");

      const inactiveStar = pinBtn.querySelector("svg");
      expect(inactiveStar).not.toBeNull();
      expect(inactiveStar?.getAttribute("class") ?? "").not.toContain("fill-current");

      // Click to pin default active company (TSM)
      fireEvent.click(pinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual(["TSM"]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      expect(pinBtn).toHaveTextContent("Pinned");
      expect(pinBtn.className).toContain("border-[var(--al-gold)]");
      expect(pinBtn.className).toContain("bg-[#fef9eb]");
      expect(pinBtn.className).toContain("text-[#7c5a00]");
      expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
      expect(pinBtn.className).toContain("dark:text-[#f5d57a]");

      const activeStar = pinBtn.querySelector("svg");
      expect(activeStar).not.toBeNull();
      expect(activeStar?.getAttribute("class") ?? "").toContain("fill-current");

      // Second click unpins TSM cleanly and replays tick
      soundSpy.mockClear();
      fireEvent.click(pinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual([]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("toggles HKEX supply-chain nodes (0700.HK and 0981.HK) cleanly via supply-chain-pin-active-btn", async () => {
    const hkChain: SupplyChainData = {
      id: "hk_cloud_ai",
      name: "HK Cloud & AI Ecosystem",
      description: "Foundry → cloud platforms",
      chain_layers: [
        { name: "Domestic Foundry", color: "#90CAF9" },
        { name: "Cloud Platforms", color: "#CE93D8" },
      ],
      companies: [
        {
          ticker: "0981.HK",
          name: "SMIC",
          layer: "Domestic Foundry",
          products: ["Mature node wafers"],
          supplies_to: ["0700.HK"],
          receives_from: ["equipment_suppliers"],
          revenue_segments: { Foundry: { pct: 90, description: "Wafer fabrication" } },
          cost_inputs: { Equipment: { pct: 40, source: "China & Asia" } },
        },
        {
          ticker: "0700.HK",
          name: "Tencent Holdings",
          layer: "Cloud Platforms",
          products: ["Tencent Cloud", "WeChat"],
          supplies_to: ["end_users"],
          receives_from: ["0981.HK"],
          revenue_segments: { VAS: { pct: 50, description: "Gaming & social" } },
          cost_inputs: { Servers: { pct: 25, source: "Cloud capex" } },
        },
      ],
      key_flows: [{ from: "0981.HK", to: "0700.HK", label: "Silicon", value: 18 }],
    };

    window.localStorage.setItem("marketpulse-market", "hk");
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue([
      {
        id: "hk_cloud_ai",
        name: "HK Cloud & AI Ecosystem",
        description: "Foundry → cloud platforms",
        market: "hk",
      },
    ]);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(hkChain);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
      renderWithProviders(<SupplyChainPage />);

      // Select 0700.HK node from company cards and pin it
      const companyGrid = await screen.findByLabelText("Supply chain company cards");
      fireEvent.click(within(companyGrid).getByRole("button", { name: /0700\.HK/i }));

      const pinBtn = screen.getByTestId("supply-chain-pin-active-btn");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");

      fireEvent.click(pinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual(["0700.HK"]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      expect(pinBtn).toHaveTextContent("Pinned");

      // Switch to 0981.HK -> unpinned, click to pin -> both stored in pinned-tickers-store
      fireEvent.click(within(companyGrid).getByRole("button", { name: /0981\.HK/i }));
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveTextContent("Pin");

      fireEvent.click(pinBtn);
      expect(readPinnedTickers()).toEqual(["0981.HK", "0700.HK"]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveTextContent("Pinned");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("syncs supply-chain-pin-active-btn live when switching selected nodes across rail, cards, and linked peers", async () => {
    togglePinnedTicker("NVDA");

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    // Default active company is TSM (unpinned)
    const pinBtn = await screen.findByTestId("supply-chain-pin-active-btn");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");

    // Select NVDA via Value-Chain Position Rail -> immediately Pinned
    const rail = screen.getByLabelText("Value-chain position rail");
    fireEvent.click(within(rail).getByRole("button", { name: /NVDA/i }));
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn).toHaveTextContent("Pinned");

    // Select MSFT via Company Cards -> immediately Pin
    const companyGrid = screen.getByLabelText("Supply chain company cards");
    fireEvent.click(within(companyGrid).getByRole("button", { name: /MSFT/i }));
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");

    // Jump back to NVDA via CompanyAtGlance upstream peer pill -> immediately Pinned
    const glanceSection = pinBtn.closest("section") as HTMLElement;
    fireEvent.click(within(glanceSection).getByRole("button", { name: /^NVDA$/i }));
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
  });

  it("syncs supply-chain-pin-active-btn live across external togglePinnedTicker updates and InstantThesisPulseModal P hotkey", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 351, ticker: "TSM", agent_id: 1, signal: "BULLISH" })],
      total: 1,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(<SupplyChainPage />);

    const pinBtn = await screen.findByTestId("supply-chain-pin-active-btn");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");

    // External togglePinnedTicker("TSM") updates button reactively
    act(() => {
      togglePinnedTicker("TSM");
    });
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn).toHaveTextContent("Pinned");

    // External togglePinnedTicker("tsm") unpins reactively
    act(() => {
      togglePinnedTicker("tsm");
    });
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");

    // Pinning via InstantThesisPulseModal 'P' hotkey syncs back to CompanyAtGlance Pin button
    fireEvent.click(screen.getByTestId("company-glance-brief-btn"));
    await screen.findByTestId("instant-brief-drawer");
    fireEvent.keyDown(document, { key: "p" });
    await waitFor(() => {
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveTextContent("Pinned");
    });
  });

  it("enforces strict default-only export, zero .al-glass, zero backdrop-blur, print:hidden, and mobile-safe wrapping with Blitz Shock & Pin active", async () => {
    const supplyChainModule = await import("@/app/supply-chain/page");
    expect(Object.keys(supplyChainModule)).toEqual(["default"]);
    expect(typeof supplyChainModule.default).toBe("function");

    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SECTORS_LIST);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(AI_CHAIN);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 361, ticker: "TSM", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 362, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
      ],
      total: 2,
      page: 1,
      page_size: 40,
    });

    const SupplyChainPage = supplyChainModule.default;
    const { container } = renderWithProviders(<SupplyChainPage />);

    const simulator = await screen.findByRole("region", {
      name: /supply chain shock simulator/i,
    });
    fireEvent.click(
      within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
    );
    const blitzBtn = within(simulator).getByTestId("supply-chain-blitz-shock-btn");
    const pinBtn = screen.getByTestId("supply-chain-pin-active-btn");
    fireEvent.click(pinBtn);

    // Zero .al-glass and zero backdrop-blur anywhere in the rendered page DOM
    expect(container.querySelector(".al-glass")).toBeNull();
    const allClassStrings = Array.from(container.querySelectorAll("*"))
      .map((el) =>
        typeof el.className === "string"
          ? el.className
          : el.getAttribute("class") ?? "",
      )
      .join(" ");
    expect(allClassStrings).not.toContain("al-glass");
    expect(allClassStrings).not.toContain("backdrop-blur");

    // Both controls are print-hidden and mobile-safe (max-w-full + flex-wrap parents with min-w-0)
    expect(blitzBtn.className).toContain("al-print-hide");
    expect(blitzBtn.className).toContain("print:hidden");
    expect(blitzBtn.className).toContain("max-w-full");
    expect(blitzBtn.parentElement?.className).toContain("min-w-0");
    expect(blitzBtn.parentElement?.className).toContain("flex-wrap");

    expect(pinBtn.className).toContain("al-print-hide");
    expect(pinBtn.className).toContain("print:hidden");
    expect(pinBtn.className).toContain("max-w-full");
    expect(pinBtn.parentElement?.className).toContain("min-w-0");
    expect(pinBtn.parentElement?.className).toContain("flex-wrap");
  });
});
