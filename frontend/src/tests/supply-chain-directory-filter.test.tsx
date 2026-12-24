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
import type { SupplyChainData, SupplyChainSummary } from "@/lib/api";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/supply-chain",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchSupplyChain: vi.fn(),
  fetchSupplyChainSectors: vi.fn(),
}));

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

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
        data-testid="test-market-switch"
        onClick={() => setMarket(market === "us" ? "hk" : "us")}
      >
        Switch Market ({market})
      </button>
      {children}
    </>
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
    description: "Chips -> servers -> cloud platforms -> power",
    market: "us",
  },
  {
    id: "optical_communications",
    name: "Optical & Light Communication",
    description: "Test -> optical components -> DC networking",
    market: "us",
  },
];

const AI_CHAIN: SupplyChainData = {
  id: "ai_semiconductors",
  name: "AI & Semiconductors",
  description: "Chips -> servers -> data centers -> energy",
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
      receives_from: ["ASML"],
      revenue_segments: {
        "Advanced Process": { pct: 67, description: "AI/HPC nodes" },
      },
      cost_inputs: {
        "Photolithography Equipment": { pct: 22, source: "ASML" },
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
        "Data Center": { pct: 88, description: "AI GPUs" },
      },
      cost_inputs: {
        "Chip Fabrication": { pct: 35, source: "TSMC" },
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
        "AI Server Systems": { pct: 65, description: "GPU clusters" },
      },
      cost_inputs: {
        GPUs: { pct: 45, source: "NVIDIA" },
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
        "Intelligent Cloud": { pct: 44, description: "Azure AI" },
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
        "Google Cloud": { pct: 43, description: "GCP" },
      },
      cost_inputs: {
        "Data Center Capex": { pct: 28, source: "TPUs & servers" },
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
      },
      cost_inputs: {
        "Operations & Maintenance": { pct: 35, source: "US workforce" },
      },
    },
  ],
  key_flows: [
    { from: "TSM", to: "NVDA", label: "Chip fabrication", value: 35 },
    { from: "NVDA", to: "SMCI", label: "GPUs", value: 45 },
    { from: "SMCI", to: "MSFT", label: "AI servers", value: 30 },
    { from: "CEG", to: "MSFT", label: "Nuclear PPA", value: 12 },
  ],
};

const OPTICAL_CHAIN: SupplyChainData = {
  id: "optical_communications",
  name: "Optical & Light Communication",
  description: "Test -> optical components -> DC networking",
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
        "Precision Manufacturing": { pct: 20, source: "Calibration labs" },
      },
    },
    {
      ticker: "LITE",
      name: "Lumentum Holdings",
      layer: "Optical Components",
      products: ["800G transceivers"],
      supplies_to: ["ANET"],
      receives_from: ["KEYS"],
      revenue_segments: {
        "Cloud & Networking": { pct: 60, description: "800G transceivers" },
      },
      cost_inputs: {
        "Precision Manufacturing": { pct: 20, source: "Optics fabs" },
      },
    },
    {
      ticker: "ANET",
      name: "Arista Networks",
      layer: "Data Center Networking",
      products: ["7800R4 spine switches"],
      supplies_to: ["MSFT"],
      receives_from: ["LITE"],
      revenue_segments: {
        "Product Revenue": { pct: 80, description: "800G switches" },
      },
      cost_inputs: {
        "Optical Transceivers": { pct: 15, source: "Lumentum" },
      },
    },
  ],
  key_flows: [
    { from: "KEYS", to: "LITE", label: "Test equipment", value: 12 },
    { from: "LITE", to: "ANET", label: "Optics modules", value: 25 },
  ],
};

const HK_CHAIN: SupplyChainData = {
  id: "hk_cloud_ai",
  name: "HK Cloud & AI Ecosystem",
  description: "Foundry -> cloud platforms",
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
      revenue_segments: {
        Foundry: { pct: 90, description: "Wafer fabrication" },
      },
      cost_inputs: {
        Equipment: { pct: 40, source: "Asia suppliers" },
      },
    },
    {
      ticker: "0700.HK",
      name: "Tencent Holdings",
      layer: "Cloud Platforms",
      products: ["Tencent Cloud", "WeChat"],
      supplies_to: ["end_users"],
      receives_from: ["0981.HK"],
      revenue_segments: {
        VAS: { pct: 50, description: "Gaming & social" },
      },
      cost_inputs: {
        Servers: { pct: 25, source: "Cloud capex" },
      },
    },
  ],
  key_flows: [{ from: "0981.HK", to: "0700.HK", label: "Silicon", value: 18 }],
};

function visibleCardTickers(): string[] {
  return screen
    .queryAllByTestId("supply-chain-company-card")
    .map((el) => el.getAttribute("data-supply-chain-card") ?? "");
}

async function setupDefaultChain(
  chain: SupplyChainData = AI_CHAIN,
  sectors: SupplyChainSummary[] = SECTORS_LIST,
) {
  const api = await import("@/lib/api");
  vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(sectors);
  vi.mocked(api.fetchSupplyChain).mockImplementation(async (sectorId) => {
    if (sectorId === "optical_communications") return OPTICAL_CHAIN;
    if (sectorId === "hk_cloud_ai") return HK_CHAIN;
    return chain;
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeSignalCard({ id: 1, ticker: "TSM", signal: "BULLISH" }),
      makeSignalCard({ id: 2, ticker: "NVDA", signal: "BULLISH" }),
      makeSignalCard({ id: 3, ticker: "MSFT", signal: "BEARISH" }),
    ],
    total: 3,
    page: 1,
    page_size: 40,
  });

  const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
  return renderWithProviders(<SupplyChainPage />);
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  vi.restoreAllMocks();
});

// ── 1. Conditional Rendering & Layer Ordering ─────────────────────────────────

describe("SupplyChainPage directory filter visibility and layer counts", () => {
  it("hides supply-chain-directory-filter completely when a chain has only 1 company", async () => {
    const singleCompanyChain: SupplyChainData = {
      ...AI_CHAIN,
      id: "single_node",
      name: "Single Node Chain",
      companies: [AI_CHAIN.companies[0]],
      key_flows: [],
    };
    await setupDefaultChain(singleCompanyChain, [
      { id: "single_node", name: "Single Node Chain", market: "us" },
    ]);

    await screen.findByLabelText("Supply chain company cards");
    expect(visibleCardTickers()).toEqual(["TSM"]);
    expect(
      screen.queryByTestId("supply-chain-directory-filter"),
    ).not.toBeInTheDocument();
  });

  it("renders supply-chain-directory-filter when companies > 1 with counter, search input, print:hidden, and mobile-safe layout", async () => {
    await setupDefaultChain();

    const filterBar = await screen.findByTestId("supply-chain-directory-filter");
    expect(filterBar.className).toContain("al-print-hide");
    expect(filterBar.className).toContain("print:hidden");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");

    const countEl = within(filterBar).getByTestId("supply-chain-directory-count");
    expect(countEl).toHaveTextContent("Company breakdown · 6 companies");
    expect(countEl.className).toContain("tabular-nums");

    const searchInput = within(filterBar).getByTestId(
      "supply-chain-directory-search",
    );
    expect(searchInput).toHaveAttribute("type", "search");
    expect(searchInput).toHaveAttribute(
      "aria-label",
      "Filter supply chain companies",
    );
    expect(searchInput).toHaveAttribute(
      "placeholder",
      "Filter ticker, company, or layer…",
    );
    expect(searchInput.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(searchInput.className).toContain("border-[var(--al-outline)]");
    expect(
      within(filterBar).queryByTestId("supply-chain-directory-search-clear"),
    ).not.toBeInTheDocument();
  });

  it("omits supply-chain-layer-filter when fewer than 2 distinct non-empty layers have companies", async () => {
    const singleLayerChain: SupplyChainData = {
      ...AI_CHAIN,
      id: "single_layer",
      name: "Single Layer Chain",
      chain_layers: [
        { name: "Empty Upstream", color: "#B0BEC5" },
        { name: "Cloud & AI Platforms", color: "#CE93D8" },
      ],
      companies: [AI_CHAIN.companies[3], AI_CHAIN.companies[4]],
      key_flows: [],
    };
    await setupDefaultChain(singleLayerChain, [
      { id: "single_layer", name: "Single Layer Chain", market: "us" },
    ]);

    const filterBar = await screen.findByTestId("supply-chain-directory-filter");
    expect(
      within(filterBar).getByTestId("supply-chain-directory-search"),
    ).toBeInTheDocument();
    expect(
      within(filterBar).queryByTestId("supply-chain-layer-filter"),
    ).not.toBeInTheDocument();
  });

  it("orders layer pills from chain_layers, skips 0-company layers, dedupes case-insensitively, and appends extra company layers", async () => {
    const mixedLayerChain: SupplyChainData = {
      ...AI_CHAIN,
      id: "mixed_layers",
      name: "Mixed Layers",
      chain_layers: [
        { name: "Raw Materials & IP" },
        { name: "Fabrication" },
        { name: "FABRICATION" },
        { name: "Cloud & AI Platforms" },
      ],
      companies: [
        { ...AI_CHAIN.companies[0], layer: "fabrication" },
        { ...AI_CHAIN.companies[1], layer: "  Fabrication  " },
        { ...AI_CHAIN.companies[3], layer: "Cloud & AI Platforms" },
        { ...AI_CHAIN.companies[5], layer: "Custom Packaging" },
        { ...AI_CHAIN.companies[2], layer: null },
      ],
    };

    await setupDefaultChain(mixedLayerChain, [
      { id: "mixed_layers", name: "Mixed Layers", market: "us" },
    ]);

    const layerGroup = await screen.findByTestId("supply-chain-layer-filter");
    expect(layerGroup).toHaveAttribute("role", "group");
    expect(layerGroup).toHaveAttribute(
      "aria-label",
      "Filter companies by value-chain layer",
    );

    const allPill = within(layerGroup).getByTestId("supply-chain-layer-pill-all");
    expect(allPill).toHaveTextContent("All Layers (5)");

    // Raw Materials & IP (0) excluded; Fabrication deduped (2); Cloud & AI Platforms (1); Custom Packaging appended (1)
    const p0 = within(layerGroup).getByTestId("supply-chain-layer-pill-0");
    const p1 = within(layerGroup).getByTestId("supply-chain-layer-pill-1");
    const p2 = within(layerGroup).getByTestId("supply-chain-layer-pill-2");

    expect(p0).toHaveAttribute("data-layer-name", "Fabrication");
    expect(p0).toHaveTextContent("Fabrication (2)");
    expect(p1).toHaveAttribute("data-layer-name", "Cloud & AI Platforms");
    expect(p1).toHaveTextContent("Cloud & AI Platforms (1)");
    expect(p2).toHaveAttribute("data-layer-name", "Custom Packaging");
    expect(p2).toHaveTextContent("Custom Packaging (1)");
    expect(
      within(layerGroup).queryByTestId("supply-chain-layer-pill-3"),
    ).not.toBeInTheDocument();
  });
});

// ── 2. Live Company Search Input & Clear Control ──────────────────────────────

describe("SupplyChainPage directory live search input", () => {
  it("filters companies live by ticker case-insensitively with whitespace trimming and updates status count", async () => {
    await setupDefaultChain();
    const searchInput = await screen.findByTestId("supply-chain-directory-search");

    fireEvent.change(searchInput, { target: { value: "  nvda  " } });

    expect(visibleCardTickers()).toEqual(["NVDA"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 1 of 6 companies",
    );
  });

  it("filters companies live by company name", async () => {
    await setupDefaultChain();
    const searchInput = await screen.findByTestId("supply-chain-directory-search");

    fireEvent.change(searchInput, { target: { value: "alphabet" } });
    expect(visibleCardTickers()).toEqual(["GOOGL"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 1 of 6 companies",
    );

    fireEvent.change(searchInput, { target: { value: "Constellation" } });
    expect(visibleCardTickers()).toEqual(["CEG"]);
  });

  it("filters companies live by value-chain layer and product/role keywords", async () => {
    await setupDefaultChain();
    const searchInput = await screen.findByTestId("supply-chain-directory-search");

    // Layer keyword matches both Cloud & AI Platforms companies
    fireEvent.change(searchInput, { target: { value: "cloud & ai" } });
    expect(visibleCardTickers()).toEqual(["MSFT", "GOOGL"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 2 of 6 companies",
    );

    // Product keyword matches TSM via CoWoS packaging
    fireEvent.change(searchInput, { target: { value: "CoWoS" } });
    expect(visibleCardTickers()).toEqual(["TSM"]);

    // Product keyword matches CEG via Nuclear PPAs
    fireEvent.change(searchInput, { target: { value: "nuclear" } });
    expect(visibleCardTickers()).toEqual(["CEG"]);
  });

  it("treats whitespace-only search as non-filtering while still exposing the inline clear button", async () => {
    await setupDefaultChain();
    const searchInput = await screen.findByTestId("supply-chain-directory-search");

    fireEvent.change(searchInput, { target: { value: "   " } });

    expect(visibleCardTickers()).toHaveLength(6);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Company breakdown · 6 companies",
    );
    expect(
      screen.getByTestId("supply-chain-directory-search-clear"),
    ).toBeInTheDocument();
  });

  it("reveals inline clear button when non-empty, plays tick on click, clears query, and restores all cards", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await setupDefaultChain();

    const searchInput = await screen.findByTestId("supply-chain-directory-search");
    expect(
      screen.queryByTestId("supply-chain-directory-search-clear"),
    ).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "SMCI" } });
    expect(visibleCardTickers()).toEqual(["SMCI"]);

    const clearBtn = screen.getByTestId("supply-chain-directory-search-clear");
    expect(clearBtn).toHaveAttribute("aria-label", "Clear company search");

    fireEvent.click(clearBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(searchInput).toHaveValue("");
    expect(
      screen.queryByTestId("supply-chain-directory-search-clear"),
    ).not.toBeInTheDocument();
    expect(visibleCardTickers()).toHaveLength(6);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Company breakdown · 6 companies",
    );
  });

  it("supports HKEX tickers and company names cleanly in search and layer pills", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    await setupDefaultChain(HK_CHAIN, [
      { id: "hk_cloud_ai", name: "HK Cloud & AI Ecosystem", market: "hk" },
    ]);

    const searchInput = await screen.findByTestId("supply-chain-directory-search");
    fireEvent.change(searchInput, { target: { value: "700.hk" } });
    expect(visibleCardTickers()).toEqual(["0700.HK"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 1 of 2 companies",
    );

    fireEvent.change(searchInput, { target: { value: "SMIC" } });
    expect(visibleCardTickers()).toEqual(["0981.HK"]);
  });
});

// ── 3. Value-Chain Layer Filter Pills ─────────────────────────────────────────

describe("SupplyChainPage value-chain layer filter pills", () => {
  it("renders All Layers active by default with brushed-gold contrast and inactive pills with solid tokens (zero .al-chip-btn)", async () => {
    await setupDefaultChain();

    const allPill = await screen.findByTestId("supply-chain-layer-pill-all");
    const firstLayerPill = screen.getByTestId("supply-chain-layer-pill-0");

    expect(allPill).toHaveTextContent("All Layers (6)");
    expect(allPill).toHaveAttribute("aria-pressed", "true");
    expect(allPill).toHaveAttribute("data-active", "true");
    expect(allPill.className).toContain("border-[var(--al-gold)]");
    expect(allPill.className).toContain("bg-[#fef9eb]");
    expect(allPill.className).toContain("text-[#7c5a00]");
    expect(allPill.className).toContain("dark:bg-[#241d0c]");
    expect(allPill.className).toContain("dark:text-[#f5d57a]");
    expect(allPill.className).not.toContain("al-chip-btn");

    expect(firstLayerPill).toHaveAttribute("data-layer-name", "Fabrication");
    expect(firstLayerPill).toHaveTextContent("Fabrication (1)");
    expect(firstLayerPill).toHaveAttribute("aria-pressed", "false");
    expect(firstLayerPill).toHaveAttribute("data-active", "false");
    expect(firstLayerPill.className).toContain("border-[var(--al-outline)]");
    expect(firstLayerPill.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(firstLayerPill.className).not.toContain("al-chip-btn");
  });

  it("filters companies strictly to the clicked layer, applies brushed-gold active styling, and plays tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await setupDefaultChain();

    const cloudPill = await screen.findByTestId("supply-chain-layer-pill-3");
    const allPill = screen.getByTestId("supply-chain-layer-pill-all");
    expect(cloudPill).toHaveAttribute("data-layer-name", "Cloud & AI Platforms");
    expect(cloudPill).toHaveTextContent("Cloud & AI Platforms (2)");

    fireEvent.click(cloudPill);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(cloudPill).toHaveAttribute("aria-pressed", "true");
    expect(cloudPill).toHaveAttribute("data-active", "true");
    expect(cloudPill.className).toContain("bg-[#fef9eb]");
    expect(cloudPill.className).toContain("text-[#7c5a00]");
    expect(cloudPill.className).toContain("dark:bg-[#241d0c]");
    expect(cloudPill.className).toContain("dark:text-[#f5d57a]");

    expect(allPill).toHaveAttribute("aria-pressed", "false");
    expect(allPill).toHaveAttribute("data-active", "false");

    expect(visibleCardTickers()).toEqual(["MSFT", "GOOGL"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 2 of 6 companies",
    );
  });

  it("toggles an active layer pill OFF on second click and resets cleanly via All Layers pill", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await setupDefaultChain();

    const chipPill = await screen.findByTestId("supply-chain-layer-pill-1");
    const allPill = screen.getByTestId("supply-chain-layer-pill-all");
    expect(chipPill).toHaveAttribute("data-layer-name", "Chip Design");

    // Click ON
    fireEvent.click(chipPill);
    expect(visibleCardTickers()).toEqual(["NVDA"]);
    expect(chipPill).toHaveAttribute("aria-pressed", "true");

    // Click same pill again -> toggles OFF back to All Layers
    soundSpy.mockClear();
    fireEvent.click(chipPill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(chipPill).toHaveAttribute("aria-pressed", "false");
    expect(allPill).toHaveAttribute("aria-pressed", "true");
    expect(visibleCardTickers()).toHaveLength(6);

    // Click ON then reset explicitly with All Layers pill
    fireEvent.click(chipPill);
    expect(visibleCardTickers()).toEqual(["NVDA"]);
    soundSpy.mockClear();
    fireEvent.click(allPill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(allPill).toHaveAttribute("aria-pressed", "true");
    expect(visibleCardTickers()).toHaveLength(6);
  });

  it("switches directly between distinct layer pills without intermediate flicker", async () => {
    await setupDefaultChain();

    const fabPill = await screen.findByTestId("supply-chain-layer-pill-0");
    const energyPill = screen.getByTestId("supply-chain-layer-pill-4");
    expect(energyPill).toHaveAttribute(
      "data-layer-name",
      "Energy Infrastructure",
    );

    fireEvent.click(fabPill);
    expect(visibleCardTickers()).toEqual(["TSM"]);
    expect(fabPill).toHaveAttribute("aria-pressed", "true");
    expect(energyPill).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(energyPill);
    expect(visibleCardTickers()).toEqual(["CEG"]);
    expect(fabPill).toHaveAttribute("aria-pressed", "false");
    expect(energyPill).toHaveAttribute("aria-pressed", "true");
  });
});

// ── 4. Composed Filtering (My Book + Layer + Search) ──────────────────────────

describe("SupplyChainPage composed filtering with My Book, Layer, and Search", () => {
  it("composes My Book toggle with value-chain layer pills seamlessly", async () => {
    upsertPortfolioHolding({ ticker: "TSM", shares: 10, avgCost: 185 });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 136 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 8, avgCost: 420 });

    await setupDefaultChain();

    const myBookBtn = await screen.findByTestId("supply-chain-my-book-filter-btn");
    const cloudPill = screen.getByTestId("supply-chain-layer-pill-3");

    // My Book alone -> 3 held companies (TSM, NVDA, MSFT)
    fireEvent.click(myBookBtn);
    expect(visibleCardTickers()).toEqual(["TSM", "NVDA", "MSFT"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 3 of 6 companies",
    );

    // Layer + My Book -> narrows strictly to MSFT (excludes unheld GOOGL)
    fireEvent.click(cloudPill);
    expect(visibleCardTickers()).toEqual(["MSFT"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 1 of 6 companies",
    );

    // Turning My Book off keeps Cloud & AI Platforms active -> MSFT + GOOGL
    fireEvent.click(myBookBtn);
    expect(visibleCardTickers()).toEqual(["MSFT", "GOOGL"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 2 of 6 companies",
    );
  });

  it("composes My Book + Layer + Search together and preserves Layer + My Book when clearing search only", async () => {
    upsertPortfolioHolding({ ticker: "MSFT", shares: 8, avgCost: 420 });
    upsertPortfolioHolding({ ticker: "GOOGL", shares: 12, avgCost: 175 });

    await setupDefaultChain();

    const myBookBtn = await screen.findByTestId("supply-chain-my-book-filter-btn");
    const cloudPill = screen.getByTestId("supply-chain-layer-pill-3");
    const searchInput = screen.getByTestId("supply-chain-directory-search");

    fireEvent.click(myBookBtn);
    fireEvent.click(cloudPill);
    fireEvent.change(searchInput, { target: { value: "Gemini" } });

    expect(visibleCardTickers()).toEqual(["GOOGL"]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 1 of 6 companies",
    );

    // Clear search only -> retains active My Book + Cloud & AI Platforms filter
    fireEvent.click(screen.getByTestId("supply-chain-directory-search-clear"));
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(cloudPill).toHaveAttribute("aria-pressed", "true");
    expect(visibleCardTickers()).toEqual(["MSFT", "GOOGL"]);
  });

  it("allows selecting a filtered company card for deep-dive without dropping active filters", async () => {
    await setupDefaultChain();

    const searchInput = await screen.findByTestId("supply-chain-directory-search");
    fireEvent.change(searchInput, { target: { value: "CEG" } });
    expect(visibleCardTickers()).toEqual(["CEG"]);

    const companyGrid = screen.getByLabelText("Supply chain company cards");
    const cegBtn = within(companyGrid).getByRole("button", { name: /CEG/i });
    fireEvent.click(cegBtn);

    expect(cegBtn).toHaveAttribute("aria-pressed", "true");
    expect(searchInput).toHaveValue("CEG");
    expect(visibleCardTickers()).toEqual(["CEG"]);
  });
});

// ── 5. Empty-Filter Fallback & Reset Filters ──────────────────────────────────

describe("SupplyChainPage directory empty-filter fallback and Reset filters", () => {
  it("renders solid dashed empty card on zero matches and resets search, layer, and My Book with tick cue", async () => {
    upsertPortfolioHolding({ ticker: "TSM", shares: 10, avgCost: 185 });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    await setupDefaultChain();

    const myBookBtn = await screen.findByTestId("supply-chain-my-book-filter-btn");
    const cloudPill = screen.getByTestId("supply-chain-layer-pill-3");
    const searchInput = screen.getByTestId("supply-chain-directory-search");

    // Combine My Book (TSM) + Cloud & AI Platforms (MSFT, GOOGL) + search -> 0 matches
    fireEvent.click(myBookBtn);
    fireEvent.click(cloudPill);
    fireEvent.change(searchInput, { target: { value: "nonexistent" } });

    expect(visibleCardTickers()).toEqual([]);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Showing 0 of 6 companies",
    );

    const emptyCard = screen.getByTestId("supply-chain-directory-empty");
    expect(emptyCard).toHaveAttribute("role", "status");
    expect(emptyCard.className).toContain("border-dashed");
    expect(emptyCard.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(emptyCard).toHaveTextContent("No companies match the active filters.");

    const resetBtn = within(emptyCard).getByTestId(
      "supply-chain-directory-reset-btn",
    );
    expect(resetBtn).toHaveTextContent("Reset filters");
    expect(resetBtn.className).toContain("print:hidden");

    soundSpy.mockClear();
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("supply-chain-directory-empty"),
    ).not.toBeInTheDocument();
    expect(searchInput).toHaveValue("");
    expect(myBookBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("supply-chain-layer-pill-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(visibleCardTickers()).toHaveLength(6);
    expect(screen.getByTestId("supply-chain-directory-count")).toHaveTextContent(
      "Company breakdown · 6 companies",
    );
  });
});

// ── 6. Scope-Synced Auto-Reset (Sector & Market Switching) ────────────────────

describe("SupplyChainPage directory filter scope-synced auto-reset", () => {
  it("resets search, layer pill, and My Book cleanly when switching sectors and stays reset on return", async () => {
    upsertPortfolioHolding({ ticker: "TSM", shares: 10, avgCost: 185 });
    upsertPortfolioHolding({ ticker: "ANET", shares: 6, avgCost: 310 });

    await setupDefaultChain();

    const searchInput = await screen.findByTestId("supply-chain-directory-search");
    const fabPill = screen.getByTestId("supply-chain-layer-pill-0");
    const myBookBtn = screen.getByTestId("supply-chain-my-book-filter-btn");

    fireEvent.click(myBookBtn);
    fireEvent.click(fabPill);
    fireEvent.change(searchInput, { target: { value: "TSM" } });
    expect(visibleCardTickers()).toEqual(["TSM"]);

    // Switch to Optical & Light Communication -> all directory filters reset
    const sectorSelect = screen.getByRole("combobox");
    fireEvent.change(sectorSelect, {
      target: { value: "optical_communications" },
    });

    await waitFor(() => {
      expect(visibleCardTickers()).toEqual(["KEYS", "LITE", "ANET"]);
    });
    expect(screen.getByTestId("supply-chain-directory-search")).toHaveValue("");
    expect(screen.getByTestId("supply-chain-layer-pill-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("supply-chain-my-book-filter-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Switch back to AI & Semiconductors -> stays cleanly reset
    fireEvent.change(sectorSelect, { target: { value: "ai_semiconductors" } });
    await waitFor(() => {
      expect(visibleCardTickers()).toHaveLength(6);
    });
    expect(screen.getByTestId("supply-chain-directory-search")).toHaveValue("");
    expect(screen.getByTestId("supply-chain-layer-pill-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("supply-chain-my-book-filter-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("auto-scopes search and layer filters across US <-> HK market switches without useEffect setState", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSupplyChainSectors).mockImplementation(async (market) =>
      market === "hk"
        ? [{ id: "hk_cloud_ai", name: "HK Cloud & AI Ecosystem", market: "hk" }]
        : SECTORS_LIST,
    );
    vi.mocked(api.fetchSupplyChain).mockImplementation(async (sectorId) =>
      sectorId === "hk_cloud_ai" ? HK_CHAIN : AI_CHAIN,
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const { default: SupplyChainPage } = await import("@/app/supply-chain/page");
    renderWithProviders(
      <MarketSwitchHarness>
        <SupplyChainPage />
      </MarketSwitchHarness>,
    );

    const searchInput = await screen.findByTestId("supply-chain-directory-search");
    fireEvent.change(searchInput, { target: { value: "NVDA" } });
    fireEvent.click(screen.getByTestId("supply-chain-layer-pill-1"));
    expect(visibleCardTickers()).toEqual(["NVDA"]);

    // Switch market from US -> HK -> scope key changes -> search & layer auto-reset
    act(() => {
      fireEvent.click(screen.getByTestId("test-market-switch"));
    });

    await waitFor(() => {
      expect(visibleCardTickers()).toEqual(["0981.HK", "0700.HK"]);
    });
    expect(screen.getByTestId("supply-chain-directory-search")).toHaveValue("");
    expect(screen.getByTestId("supply-chain-layer-pill-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

// ── 7. Strict Architectural, Export & Museum-Editorial Craft Guards ───────────

describe("SupplyChainPage directory filter architectural & UI craft guards", () => {
  it("enforces Next.js 16 default-only export, zero forbidden glass/blur classes, zero setState-in-useEffect, and mobile-safe solid controls", async () => {
    const supplyChainModule = await import("@/app/supply-chain/page");
    expect(Object.keys(supplyChainModule)).toEqual(["default"]);
    expect(typeof supplyChainModule.default).toBe("function");

    const sourcePath = path.resolve(__dirname, "../app/supply-chain/page.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");
    expect(source).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(source).not.toContain(FORBIDDEN_BLUR_TOKEN);

    // Ensure zero directory filter setState calls occur inside any useEffect block
    const useEffectMatches =
      source.match(/useEffect\s*\(\s*\(\)\s*=>\s*\{[\s\S]*?\},\s*\[[^\]]*\]\s*\)/g) ??
      [];
    for (const block of useEffectMatches) {
      expect(block).not.toContain("setDirectorySearchState");
      expect(block).not.toContain("setDirectoryLayerState");
      expect(block).not.toContain("setMyBookFilterScope");
    }

    upsertPortfolioHolding({ ticker: "TSM", shares: 10, avgCost: 185 });
    const { container } = await setupDefaultChain();

    const filterBar = await screen.findByTestId("supply-chain-directory-filter");
    const layerGroup = screen.getByTestId("supply-chain-layer-filter");
    const searchInput = screen.getByTestId("supply-chain-directory-search");
    const myBookBtn = screen.getByTestId("supply-chain-my-book-filter-btn");

    // Exercise active layer + active My Book + empty fallback state in DOM
    fireEvent.click(myBookBtn);
    fireEvent.click(screen.getByTestId("supply-chain-layer-pill-3"));
    fireEvent.change(searchInput, { target: { value: "zzzz" } });
    expect(screen.getByTestId("supply-chain-directory-empty")).toBeInTheDocument();

    expect(container.innerHTML).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(container.innerHTML).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(filterBar.className).toContain("al-print-hide");
    expect(filterBar.className).toContain("print:hidden");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
    expect(layerGroup.className).toContain("min-w-0");
    expect(layerGroup.className).toContain("max-w-full");
    expect(layerGroup.className).toContain("flex-wrap");
  });
});
