/**
 * Cycle 195 — Track 195A (221st Vitest Suite):
 * Radical Conciseness & Pipeline-First Redesign of the Home Page (`src/app/page.tsx`).
 *
 * Verifies:
 * 1. Strict Next.js 16 default-only export on `src/app/page.tsx`.
 * 2. Focused ultra-concise Hero ("One click to market insight.", 7-word subtitle,
 *    search launch, 3 starter chips, zero workflow-pill bloat).
 * 3. Above-the-fold `<PipelineTrustBar market={market} />` directly beneath Hero
 *    showing live Judgement Rate %, Verified Accuracy %, Reliability %, Engine
 *    Ready/Offline, and 1-click Retry Failed recovery.
 * 4. Clean 3-card `Live Market Insights` pulse grid with US/HKEX switch,
 *    single-card preview toggle, and 0ms `30s Brief` modal without expanding tools.
 * 5. Progressive disclosure `Daily Desk & Tools` drawer collapsed by default
 *    (`showWorkspaceTools = false`) revealing Queue, Pinned, Commute Brief &
 *    Guided Demo only on demand, plus removal of redundant App Map & static strip.
 * 6. Measured initial visible word count strictly < 300 words (vs 909 BEFORE)
 *    and lean button count (vs 93 BEFORE), plus solid-surface, mobile-safe,
 *    zero-nested-interactive, and zero-useEffect guardrails.
 */

import fs from "node:fs";
import path from "node:path";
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

import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetGuidedDemoWorkspace } from "@/lib/demo-workspace-seed";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
  Signal,
  SignalCard,
} from "@/types/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/",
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
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchPipelineTrust: vi.fn(),
  fetchPipelineHealth: vi.fn(),
  retryFailedPipelineRuns: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  createBatch: vi.fn(),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

function renderHome(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    ...render(
      <QueryClientProvider client={queryClient}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>,
    ),
    queryClient,
  };
}

let nextCardId = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-195a-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} specialist thesis highlights resilient margin expansion [SOURCE: Filing p.4].`,
    key_catalyst: `${ticker} quarterly revenue guidance beat.`,
    key_risk: `${ticker} valuation multiple compression.`,
    confidence: 0.86,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      { title: "Filing", url: "https://example.com/filing", domain: "example.com" },
    ],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-24T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
    makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),
    makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),
    makeCard("MSFT", 3, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("MSFT", 4, "NEUTRAL", 3, { confidence: 0.8 }),
    makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
    makeCard("LLY", 2, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
    makeCard("LLY", 4, "BEARISH", 3, { confidence: 0.82 }),
    makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
    makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),
    makeCard("9988.HK", 1, "BEARISH", 4, { confidence: 0.82 }),
    makeCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
    makeCard("9988.HK", 3, "NEUTRAL", 2, { confidence: 0.78 }),
    makeCard("9988.HK", 4, "BULLISH", 3, { confidence: 0.78 }),
    makeCard("1299.HK", 1, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("1299.HK", 2, "BULLISH", 3, { confidence: 0.8 }),
    makeCard("1299.HK", 3, "NEUTRAL", 3, { confidence: 0.78 }),
    makeCard("1299.HK", 4, "NEUTRAL", 3, { confidence: 0.76 }),
  ];
}

function makeTrustSummary(
  overrides: Partial<PipelineTrustSummary> = {},
): PipelineTrustSummary {
  return {
    judgement_rate_pct: 95,
    judged_runs: 19,
    completed_runs: 20,
    directional_rate_pct: 80,
    directional_cards: 16,
    total_cards: 20,
    reliability_pct: 100,
    terminal_runs: 20,
    failed_runs: 0,
    active_runs: 0,
    accuracy_pct: 75.5,
    accuracy_correct: 9,
    accuracy_scored: 12,
    accuracy_pending: 4,
    avg_excess_return_pct: 2.3,
    top_failures: [],
    recent_failed_run_ids: [],
    provider_name: "ollama",
    provider_model: "qwen2.5:14b",
    ...overrides,
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen2.5:14b",
    latency_ms: 35,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function countVisibleWords(container: HTMLElement): number {
  const raw = container.textContent ?? "";
  return raw
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
}

beforeEach(() => {
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  resetGuidedDemoWorkspace();
  mockPush.mockReset();
  vi.clearAllMocks();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);

  const cards = buildCrossMarketCards();
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 80,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchAgents).mockResolvedValue([]);
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 2,
    skipped_count: 0,
    runs: [],
  });
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-24T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockRejectedValue(new Error("offline"));
  vi.mocked(api.fetchMarketRegime).mockRejectedValue(new Error("offline"));
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  resetGuidedDemoWorkspace();
  window.localStorage.clear();
});

describe("Cycle 195A — Radical Conciseness & Pipeline-First Home Page", () => {
  it("1. enforces strict Next.js 16 default-only export on src/app/page.tsx", async () => {
    const pageModule = await import("@/app/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");
  });

  it("2. renders razor-concise Hero with exact headline, 7-word subtitle, search bar, 3 starter chips, and zero workflow-pill bloat", async () => {
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    expect(
      within(hero).getByRole("heading", {
        level: 1,
        name: "One click to market insight.",
      }),
    ).toBeInTheDocument();
    expect(
      within(hero).getByText("4 AI analysts · cited sources · tracked accuracy."),
    ).toBeInTheDocument();

    // Old verbose subtitle and 2-step workflow noise pills are gone
    expect(
      within(hero).queryByText(/whenever you want to go deep/i),
    ).not.toBeInTheDocument();
    expect(
      within(hero).queryByText("1. Instant 4-Desk Signal"),
    ).not.toBeInTheDocument();
    expect(
      within(hero).queryByText("2. Optional Full Dossier & Proof"),
    ).not.toBeInTheDocument();

    expect(
      within(hero).getByPlaceholderText("NVDA, MSFT, 0700.HK…"),
    ).toBeInTheDocument();
    expect(
      within(hero).getByRole("button", { name: "Get Insight →" }),
    ).toBeInTheDocument();

    expect(within(hero).getByRole("link", { name: /NVDA/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );
    expect(within(hero).getByRole("link", { name: /MSFT/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=MSFT",
    );
    expect(within(hero).getByRole("link", { name: /LLY/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=LLY",
    );
  });

  it("3. normalizes ticker search input, routes to /tickers?ticker=..., and switches starter chips when an HKEX symbol is submitted", async () => {
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    const input = within(hero).getByLabelText(
      /enter ticker symbol for instant market insight/i,
    );
    fireEvent.change(input, { target: { value: " 0700.hk " } });
    fireEvent.click(within(hero).getByRole("button", { name: "Get Insight →" }));

    expect(mockPush).toHaveBeenCalledWith("/tickers?ticker=0700.HK");
    expect(within(hero).getByRole("link", { name: /0700\.HK/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK",
    );
    expect(within(hero).getByRole("link", { name: /9988\.HK/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=9988.HK",
    );
    expect(within(hero).getByRole("link", { name: /1299\.HK/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=1299.HK",
    );
  });

  it("4. mounts <PipelineTrustBar /> directly beneath Hero (Section 2 above the fold) before Live Market Insights and Daily Desk & Tools", async () => {
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const pulseSection = screen.getByRole("region", {
      name: /ready-to-read market insights for us/i,
    });
    const toolsSection = screen.getByTestId("home-workspace-tools-section");

    // Verify exact vertical document order: Hero -> PipelineTrustBar -> Live Market Insights -> Daily Desk & Tools
    expect(
      hero.compareDocumentPosition(trustBar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      trustBar.compareDocumentPosition(pulseSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      pulseSection.compareDocumentPosition(toolsSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(within(trustBar).getByTestId("trust-kpi-judgement")).toHaveTextContent(
      "95%",
    );
    expect(within(trustBar).getByTestId("trust-kpi-accuracy")).toHaveTextContent(
      "75.5%",
    );
    expect(
      within(trustBar).getByTestId("trust-kpi-reliability"),
    ).toHaveTextContent("100%");
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Ready");
  });

  it("5. passes active market to <PipelineTrustBar market={market} /> and updates live on US <-> HKEX switch", async () => {
    vi.mocked(api.fetchPipelineTrust).mockImplementation(async (mkt) =>
      mkt === "hk"
        ? makeTrustSummary({
            judgement_rate_pct: 92,
            accuracy_pct: 81.2,
            reliability_pct: 96,
          })
        : makeTrustSummary({
            judgement_rate_pct: 95,
            accuracy_pct: 75.5,
            reliability_pct: 100,
          }),
    );

    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    await waitFor(() => {
      expect(api.fetchPipelineTrust).toHaveBeenCalledWith("us");
    });
    expect(await screen.findByTestId("trust-kpi-accuracy")).toHaveTextContent(
      "75.5%",
    );

    const hkBtn = await screen.findByRole("button", { name: "HKEX · 3 covered" });
    fireEvent.click(hkBtn);

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(api.fetchPipelineTrust).toHaveBeenCalledWith("hk");
    });
    await waitFor(() => {
      expect(screen.getByTestId("trust-kpi-accuracy")).toHaveTextContent("81.2%");
    });
    expect(screen.getByTestId("trust-kpi-judgement")).toHaveTextContent("92%");
  });

  it("6. surfaces Engine Offline warning and 1-click Retry Failed recovery directly above the fold on /", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        category: "engine_offline",
        label: "Engine Offline",
        hint: "Start Ollama or switch provider.",
      }),
    );
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        reliability_pct: 85,
        failed_runs: 2,
        recent_failed_run_ids: ["run-fail-1", "run-fail-2"],
        top_failures: [
          {
            category: "engine_offline",
            label: "Engine offline",
            count: 2,
            hint: "Start Ollama.",
          },
        ],
      }),
    );

    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Offline");
    expect(
      within(trustBar).getByRole("link", { name: "Settings" }),
    ).toHaveAttribute("href", "/settings");

    const retryBtn = within(trustBar).getByTestId("pipeline-trust-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry Failed (2)");
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(api.retryFailedPipelineRuns).toHaveBeenCalledWith({
        run_ids: ["run-fail-1", "run-fail-2"],
      });
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 2");
    });
  });

  it("7. renders Home cleanly with zero console errors when PipelineTrustBar backend is unreachable", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(api.fetchPipelineTrust).mockRejectedValue(
      new Error("Backend unreachable"),
    );
    vi.mocked(api.fetchPipelineHealth).mockRejectedValue(
      new Error("Backend unreachable"),
    );

    try {
      const { default: HomePage } = await import("@/app/page");
      renderHome(<HomePage />);

      await screen.findByTestId("pulse-card-NVDA");
      expect(screen.queryByTestId("pipeline-trust-bar")).not.toBeInTheDocument();
      expect(screen.getByTestId("home-workspace-tools-toggle")).toBeInTheDocument();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("8. renders 3 concise Live Market Insights Pulse cards with stripped citations and Open / 30s Brief / Compare actions", async () => {
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
    const msftCard = screen.getByTestId("pulse-card-MSFT");
    const llyCard = screen.getByTestId("pulse-card-LLY");

    for (const card of [nvdaCard, msftCard, llyCard]) {
      expect(card).toHaveClass("al-magnetic-card");
      expect(card.className).not.toContain("al-glass");
    }

    const nvdaThesis = within(nvdaCard).getByTestId("pulse-thesis-NVDA");
    expect(nvdaThesis).toHaveTextContent(
      "NVDA specialist thesis highlights resilient margin expansion.",
    );
    expect(nvdaThesis).not.toHaveTextContent("[SOURCE:");

    expect(
      within(nvdaCard).getByRole("link", { name: "Open insight for NVDA" }),
    ).toHaveTextContent("Open");
    expect(
      within(nvdaCard).getByRole("button", { name: "30s Read for NVDA" }),
    ).toHaveTextContent("30s Brief");
    expect(
      within(nvdaCard).getByRole("link", { name: "Compare NVDA with MSFT" }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");
  });

  it("9. applies high-contrast Light & Dark brushed-gold active tokens on market switch, 30s Brief pill, and expanded drawer pill", async () => {
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    const usBtn = await screen.findByRole("button", { name: "US · 3 covered" });
    const hkBtn = screen.getByRole("button", { name: "HKEX · 3 covered" });
    const quickBtn = screen.getByRole("button", { name: "30s Read for NVDA" });

    const brushedGoldTokens = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ];

    for (const token of brushedGoldTokens) {
      expect(usBtn.className).toContain(token);
      expect(quickBtn.className).toContain(token);
    }
    expect(hkBtn.className).not.toContain("bg-[#fef9eb]");

    // Expand Daily Desk & Tools -> Hide pill receives high-contrast brushed-gold active styling
    const toggleBtn = screen.getByTestId("home-workspace-tools-toggle");
    fireEvent.click(toggleBtn);
    const hideSpan = within(toggleBtn).getByText("Hide").parentElement!;
    for (const token of brushedGoldTokens) {
      expect(hideSpan.className).toContain(token);
    }
  });

  it("10. toggles single-card CompactTickerPreview on Pulse card click, closes on X, and clears preview on market switch", async () => {
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    expect(screen.queryByTestId("home-ticker-preview")).not.toBeInTheDocument();

    const previewBtn = await screen.findByRole("button", {
      name: "Preview NVDA insight",
    });
    fireEvent.click(previewBtn);

    const preview = screen.getByTestId("home-ticker-preview");
    expect(preview).toHaveTextContent("NVDA");
    expect(preview).toHaveTextContent("NVDA quarterly revenue guidance beat.");
    expect(preview).toHaveTextContent("NVDA valuation multiple compression.");
    expect(
      within(preview).getByRole("link", { name: /Open Full Dossier/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");

    // Switching market clears preview cleanly
    fireEvent.click(screen.getByRole("button", { name: "HKEX · 3 covered" }));
    expect(screen.queryByTestId("home-ticker-preview")).not.toBeInTheDocument();

    // Open HKEX preview and close with X button
    fireEvent.click(
      await screen.findByRole("button", { name: "Preview 0700.HK insight" }),
    );
    const hkPreview = screen.getByTestId("home-ticker-preview");
    expect(hkPreview).toHaveTextContent("0700.HK");
    fireEvent.click(within(hkPreview).getByRole("button", { name: "Close preview" }));
    expect(screen.queryByTestId("home-ticker-preview")).not.toBeInTheDocument();
  });

  it("11. opens 30s Brief InstantThesisPulseModal from Live Market Insights WITHOUT expanding Daily Desk & Tools", async () => {
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    const toggleBtn = screen.getByTestId("home-workspace-tools-toggle");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");

    const briefBtn = await screen.findByRole("button", {
      name: "30s Read for NVDA",
    });
    fireEvent.click(briefBtn);

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-stepper")).toHaveTextContent(
      "1 / 3",
    );
    // Secondary tools drawer stays untouched & collapsed
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByTestId("home-workspace-tools-content"),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
  });

  it("12. displays concise market-scoped empty state CTA when active market has zero covered stocks", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 80,
    });

    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    expect(await screen.findByText("No US insights yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Analyze NVDA/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );

    fireEvent.click(screen.getByRole("button", { name: "HKEX · 0 covered" }));
    expect(screen.getByText("No HKEX insights yet")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Analyze 0700\.HK/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("13. keeps Daily Desk & Tools drawer collapsed by default with solid opaque print-hidden toggle bar and unmounted secondary panels", async () => {
    togglePinnedTicker("LLY");
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    await screen.findByTestId("pulse-card-NVDA");

    const section = screen.getByTestId("home-workspace-tools-section");
    const toggle = within(section).getByTestId("home-workspace-tools-toggle");

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "home-workspace-tools-content");
    expect(toggle.className).toContain("al-print-hide");
    expect(toggle.className).toContain("print:hidden");
    expect(toggle.className).toContain("bg-white");
    expect(toggle.className).toContain("dark:bg-[#161e2e]");
    expect(toggle).toHaveTextContent("Daily Desk & Tools");
    expect(
      within(toggle).getByTestId("home-workspace-tools-summary"),
    ).toHaveTextContent("Queue · Pinned · Commute Brief · Guided Demo");
    expect(toggle).toHaveTextContent("Expand");

    // All 4 secondary panels remain unmounted on initial load
    expect(
      screen.queryByTestId("home-workspace-tools-content"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("home-pinned-ideas-ribbon"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: /60-second commute brief/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("guided-demo-launcher")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("daily-action-queue"),
    ).not.toBeInTheDocument();
  });

  it("14. expands and collapses Daily Desk & Tools on click, playing tick audio and revealing Queue, Pinned, Commute Brief, and Guided Demo", async () => {
    togglePinnedTicker("LLY");
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    await screen.findByTestId("pulse-card-NVDA");
    const toggle = screen.getByTestId("home-workspace-tools-toggle");

    // Expand
    fireEvent.click(toggle);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("Hide");

    const content = screen.getByTestId("home-workspace-tools-content");
    expect(
      within(content).getByTestId("home-pinned-ideas-ribbon"),
    ).toBeInTheDocument();
    expect(
      within(content).getByRole("region", { name: /60-second commute brief/i }),
    ).toBeInTheDocument();
    expect(
      within(content).getByTestId("guided-demo-launcher"),
    ).toBeInTheDocument();
    expect(
      within(content).getByTestId("daily-action-queue"),
    ).toBeInTheDocument();

    // Collapse cleanly
    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(toggle);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Expand");
    expect(
      screen.queryByTestId("home-workspace-tools-content"),
    ).not.toBeInTheDocument();
  });

  it("15. removes redundant App Map ('How MarketPulse is Organized') and static Verified Rationale Strip in both collapsed and expanded states", async () => {
    const { default: HomePage } = await import("@/app/page");
    renderHome(<HomePage />);

    await screen.findByTestId("pipeline-trust-bar");

    expect(
      screen.queryByRole("region", { name: /how marketpulse is organized/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("home-verified-rationale-strip"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("home-track-record-stat"),
    ).not.toBeInTheDocument();
    expect(api.fetchPerformance).not.toHaveBeenCalled();

    // Still absent when drawer is expanded
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    expect(
      screen.queryByRole("region", { name: /how marketpulse is organized/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("home-verified-rationale-strip"),
    ).not.toBeInTheDocument();
  });

  it("16. keeps initial rendered Home visible word count strictly under 300 words across US and HKEX (down 67%+ from 909-word baseline)", async () => {
    const { default: HomePage } = await import("@/app/page");
    const { container } = renderHome(<HomePage />);

    // Wait for both PipelineTrustBar and 3-card Live Market Insights to fully hydrate
    await screen.findByTestId("pipeline-trust-bar");
    await screen.findByTestId("pipeline-engine-status");
    await screen.findByTestId("pulse-card-NVDA");
    expect(screen.getByTestId("pulse-card-MSFT")).toBeInTheDocument();
    expect(screen.getByTestId("pulse-card-LLY")).toBeInTheDocument();

    const usWordCount = countVisibleWords(container);
    expect(usWordCount).toBeGreaterThan(80);
    expect(usWordCount).toBeLessThan(300);

    // Also verify HKEX active view stays strictly < 300 words
    fireEvent.click(screen.getByRole("button", { name: "HKEX · 3 covered" }));
    await screen.findByTestId("pulse-card-0700.HK");
    const hkWordCount = countVisibleWords(container);
    expect(hkWordCount).toBeLessThan(300);
  });

  it("17. slashes initial interactive button count to <= 15 buttons (down >83% from 93-button baseline)", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        recent_failed_run_ids: ["f-1", "f-2"],
      }),
    );

    const { default: HomePage } = await import("@/app/page");
    const { container } = renderHome(<HomePage />);

    await screen.findByTestId("pipeline-trust-retry-btn");
    await screen.findByTestId("pulse-card-NVDA");

    const buttons = container.querySelectorAll("button");
    expect(buttons.length).toBeGreaterThanOrEqual(9);
    expect(buttons.length).toBeLessThanOrEqual(15);
  });

  it("18. enforces zero nested interactive elements and zero duplicate checkmarks across collapsed and expanded Home states", async () => {
    togglePinnedTicker("LLY");
    const { default: HomePage } = await import("@/app/page");
    const { container } = renderHome(<HomePage />);

    await screen.findByTestId("pipeline-trust-bar");
    await screen.findByTestId("pulse-card-NVDA");

    // Collapsed state check
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    const toggle = screen.getByTestId("home-workspace-tools-toggle");
    expect(toggle.querySelector("a, button")).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");

    // Expanded state check
    fireEvent.click(toggle);
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");
  });

  it("19. enforces mobile 390x844 overflow safety (min-w-0 max-w-full) across all 4 sections and drawer container", async () => {
    const { default: HomePage } = await import("@/app/page");
    const { container } = renderHome(<HomePage />);

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    await screen.findByTestId("pulse-card-NVDA");

    const rootEl = container.firstElementChild as HTMLElement;
    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    const pulseSection = screen.getByRole("region", {
      name: /ready-to-read market insights for us/i,
    });
    const toolsSection = screen.getByTestId("home-workspace-tools-section");
    const toolsToggle = screen.getByTestId("home-workspace-tools-toggle");

    for (const el of [
      rootEl,
      hero,
      trustBar,
      pulseSection,
      toolsSection,
      toolsToggle,
    ]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    fireEvent.click(toolsToggle);
    const toolsContent = screen.getByTestId("home-workspace-tools-content");
    expect(toolsContent.className).toContain("min-w-0");
    expect(toolsContent.className).toContain("max-w-full");
  });

  it("20. enforces permanent solid-surface, zero-useEffect, zero-private-paths, and default-only export invariants in src/app/page.tsx source", () => {
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");
    const forbiddenWinPath = ["C:", "Users"].join("\\");

    const pageSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/page.tsx"),
      "utf8",
    );

    expect(pageSource).not.toContain(forbiddenGlass);
    expect(pageSource).not.toContain(forbiddenBlur);
    expect(pageSource).not.toMatch(/\buseEffect\b/);
    expect(pageSource).not.toContain(forbiddenWinPath);
    expect(pageSource).not.toContain("/Users/");

    // Strictly default-only export (no named exports in page.tsx)
    expect(pageSource).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|interface|type|enum|\{)/m,
    );
    expect(pageSource).toMatch(/^\s*export\s+default\s+function\s+HomePage/m);
  });
});
