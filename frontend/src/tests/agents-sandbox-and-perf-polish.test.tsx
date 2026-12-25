/**
 * Unit tests for Cycle 10C:
 * - AgentGallery: Live Specialist Desk Weighting & Consensus Sandbox
 *   (covered ticker chips US & HK, deduplication, Equal Weight / Risk-First /
 *    Accuracy-Weighted presets, 4 range sliders, live weighted verdict score,
 *    SignalCompassGauge, Posture pill, Verdict shift badge, Decision Desk link)
 *   + expandable Playbook mandate drawer on built-in specialist cards.
 * - PerformancePage: Balanced Market & Evaluation Snapshot beside Calibration
 *   (By market hit-rate bars, 2x2 regime stats grid, Resolution Progress bar)
 *   + tidy From / To pill containers wrapping native date filter inputs.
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

import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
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
  TICKER_NOTE_MAX_LENGTH,
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";
import type {
  MarketSectorsResponse,
  PerformanceReport,
  SupplyChainData,
} from "@/lib/api";

let mockedPathname = "/agents";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  createAgentSkill: vi.fn(),
  deleteAgent: vi.fn(),
  fetchAgents: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchMarketSectors: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchReports: vi.fn(),
  fetchSignals: vi.fn(),
  fetchSupplyChain: vi.fn(),
  fetchSupplyChainSectors: vi.fn(),
  resolveOutcomes: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  AgentGallery,
  buildAgentRegimeNoteSummary,
  buildAgentSandboxMarkdown,
  computeRegimeSensitivityMatrix,
} from "@/components/AgentGallery";
import PerformancePage from "@/app/performance/page";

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

const BUILTIN_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Maps upstream bottlenecks and capex ripple effects.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Tracks trend structure and breakout follow-through.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Evaluates cash flow durability and valuation multiples.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Stress-tests downside asymmetry and invalidation triggers.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
];

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Strong hyperscaler demand across AI racks.",
    key_catalyst: "Packaging expansion",
    key_risk: "Export controls",
    confidence: 0.84,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-15T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makePerformanceReport(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 8,
      scored: 7,
      pending: 1,
      correct: 5,
      directional_scored: 6,
      directional_correct: 5,
      neutral_scored: 1,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 5 / 7,
    directional_hit_rate: 5 / 6,
    directional_wilson_low: 0.44,
    directional_wilson_high: 0.97,
    coverage_rate: 6 / 7,
    wilson_low: 0.36,
    wilson_high: 0.92,
    p_value_vs_coin: 0.45,
    significant: false,
    avg_followed_return_pct: 1.79,
    median_followed_return_pct: 2.6,
    avg_excess_followed_pct: 0.66,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.7143,
      momentum: 0.5714,
      benchmark_avg_pct: 1.13,
    },
    brier_score: 0.19,
    information_coefficient: 0.34,
    calibration: [
      { bucket: "0.4-0.7", n: 3, avg_predicted: 0.58, actual_up_rate: 0.67 },
      { bucket: "0.7-1.0", n: 4, avg_predicted: 0.81, actual_up_rate: 0.75 },
    ],
    by_agent: [
      { key: "Supply Chain Analyst", n: 10, correct: 9, hit_rate: 0.9 },
      { key: "Momentum Analyst", n: 8, correct: 6, hit_rate: 0.75 },
      { key: "Value Analyst", n: 6, correct: 3, hit_rate: 0.5 },
      { key: "Risk Analyst", n: 4, correct: 1, hit_rate: 0.25 },
    ],
    by_source: [
      { key: "analyst", n: 7, correct: 5, hit_rate: 5 / 7 },
    ],
    by_market: [
      { key: "us", n: 7, correct: 5, hit_rate: 5 / 7 },
    ],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-12", equity: 1.064 },
    ],
    max_drawdown_pct: 1.4,
    sharpe: 1.62,
    turnover: 7,
    cost_per_correct_usd: 0.018,
    estimated_cost_usd: 0.09,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  mockedPathname = "/agents";
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.clearAllMocks();
});

// ── AgentGallery: Desk Weighting Sandbox & Playbooks ──────────────────────────

describe("AgentGallery Desk Weighting Sandbox & Playbooks", () => {
  it("renders covered US ticker chips, shifts score/posture on Risk-First & Accuracy-Weighted presets, and responds to slider drags", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // Stale older NVDA Supply Chain card that must be superseded by id=11
        makeSignalCard({
          id: 1,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BEARISH",
          conviction: 5,
          created_at: "2026-12-10T09:00:00Z",
        }),
        // Latest deduplicated 4-desk set for NVDA:
        // Supply Chain BULLISH 4 (+4), Momentum BULLISH 3 (+3), Value NEUTRAL 3 (0), Risk BEARISH 4 (-4)
        // Equal Weight: (+4 + 3 + 0 - 4) / (4 + 3 + 3 + 4) = +3/14 = +21 (BULLISH)
        // Risk-First (Risk 2.0x): (+4 + 3 + 0 - 8) / (4 + 3 + 3 + 8) = -1/18 = -6 (MIXED)
        // Accuracy-Weighted (SC 1.75x, Mom 1.50x, Val 1.00x, Risk 0.50x):
        //   (+7.0 + 4.5 + 0 - 2.0) / (7.0 + 4.5 + 3.0 + 2.0) = +9.5/16.5 = +58 (BULLISH, +37 pts)
        makeSignalCard({
          id: 11,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.86,
          created_at: "2026-12-15T12:00:00Z",
        }),
        makeSignalCard({
          id: 12,
          ticker: "NVDA",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 3,
          confidence: 0.8,
          created_at: "2026-12-15T12:01:00Z",
        }),
        makeSignalCard({
          id: 13,
          ticker: "NVDA",
          agent_id: 3,
          signal: "NEUTRAL",
          conviction: 3,
          confidence: 0.74,
          created_at: "2026-12-15T12:02:00Z",
        }),
        makeSignalCard({
          id: 14,
          ticker: "NVDA",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 4,
          confidence: 0.78,
          created_at: "2026-12-15T12:03:00Z",
        }),
        // MSFT & LLY coverage so all 3 US featured chips appear in deterministic order
        makeSignalCard({
          id: 21,
          ticker: "LLY",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          created_at: "2026-12-15T11:00:00Z",
        }),
        makeSignalCard({
          id: 31,
          ticker: "MSFT",
          agent_id: 3,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T11:30:00Z",
        }),
      ],
      total: 7,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);

    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    expect(api.fetchSignals).toHaveBeenCalledWith({
      market: "us",
      page: 1,
      page_size: 40,
    });

    // Covered ticker selector chips render in priority US order: NVDA, MSFT, LLY
    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });
    const tickerButtons = within(tickerGroup).getAllByRole("button");
    expect(tickerButtons.map((btn) => btn.textContent)).toEqual([
      expect.stringContaining("NVDA"),
      expect.stringContaining("MSFT"),
      expect.stringContaining("LLY"),
    ]);

    // Equal Weight baseline on NVDA: +21, BULLISH, no Verdict shift badge
    expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent(
      "+21",
    );
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent(
      "BULLISH",
    );
    expect(
      within(sandbox).queryByTestId("sandbox-verdict-shift-badge"),
    ).not.toBeInTheDocument();

    // SignalCompassGauge compact and Open on Decision Desk link render
    expect(
      within(sandbox).getByRole("img", { name: /Signal compass:/i }),
    ).toBeInTheDocument();
    expect(
      within(sandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");

    // 1. Click "Risk-First" preset -> Risk becomes 2.00x, score shifts to -6 (MIXED) + Verdict shift badge
    fireEvent.click(
      within(sandbox).getByRole("button", { name: "Risk-First" }),
    );
    expect(within(sandbox).getByTestId("sandbox-weight-risk")).toHaveTextContent(
      "2.00×",
    );
    expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent(
      "-6",
    );
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent(
      "MIXED",
    );
    expect(
      within(sandbox).getByTestId("sandbox-verdict-shift-badge"),
    ).toHaveTextContent("Verdict shift");

    // 2. Click "Accuracy-Weighted" preset -> scales live 5d hit rates cleanly (0.50x to 2.00x)
    fireEvent.click(
      within(sandbox).getByRole("button", { name: "Accuracy-Weighted" }),
    );
    expect(
      within(sandbox).getByTestId("sandbox-weight-supply_chain"),
    ).toHaveTextContent("1.75×");
    expect(
      within(sandbox).getByTestId("sandbox-weight-momentum"),
    ).toHaveTextContent("1.50×");
    expect(within(sandbox).getByTestId("sandbox-weight-value")).toHaveTextContent(
      "1.00×",
    );
    expect(within(sandbox).getByTestId("sandbox-weight-risk")).toHaveTextContent(
      "0.50×",
    );
    expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent(
      "+58",
    );
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent(
      "BULLISH",
    );
    expect(
      within(sandbox).getByTestId("sandbox-verdict-shift-badge"),
    ).toBeInTheDocument();

    // 3. Reset to "Equal Weight" -> returns to +21, removes Verdict shift badge
    fireEvent.click(
      within(sandbox).getByRole("button", { name: "Equal Weight" }),
    );
    expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent(
      "+21",
    );
    expect(
      within(sandbox).queryByTestId("sandbox-verdict-shift-badge"),
    ).not.toBeInTheDocument();

    // 4. Drag Risk range slider directly -> updates multiplier, switches to Custom mix, shifts score/posture
    const riskSlider = within(sandbox).getByRole("slider", {
      name: "Risk weight",
    });
    fireEvent.change(riskSlider, { target: { value: "2" } });
    expect(within(sandbox).getByTestId("sandbox-weight-risk")).toHaveTextContent(
      "2.00×",
    );
    expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent(
      "-6",
    );
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent(
      "MIXED",
    );
    expect(within(sandbox).getByText("Custom mix")).toBeInTheDocument();
    expect(
      within(sandbox).getByTestId("sandbox-verdict-shift-badge"),
    ).toBeInTheDocument();

    // 5. Switch ticker chip to MSFT -> updates Decision Desk deep-link & score
    fireEvent.click(
      within(tickerGroup).getByRole("button", { name: /MSFT/i }),
    );
    expect(
      within(sandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent(
      "BEARISH",
    );
  });

  it("renders HK covered ticker chips (0700.HK, 9988.HK, 1299.HK) when market is hk", async () => {
    localStorage.setItem("marketpulse-market", "hk");
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport({ by_market: [{ key: "hk", n: 4, correct: 3, hit_rate: 0.75 }] }),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 51, ticker: "1299.HK", agent_id: 3, signal: "NEUTRAL", conviction: 3 }),
        makeSignalCard({ id: 52, ticker: "0700.HK", agent_id: 1, signal: "BULLISH", conviction: 4 }),
        makeSignalCard({ id: 53, ticker: "9988.HK", agent_id: 4, signal: "BEARISH", conviction: 4 }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);

    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });
    await waitFor(() => {
      const labels = within(tickerGroup)
        .getAllByRole("button")
        .map((btn) => btn.textContent);
      expect(labels).toEqual([
        expect.stringContaining("0700.HK"),
        expect.stringContaining("9988.HK"),
        expect.stringContaining("1299.HK"),
      ]);
    });

    expect(
      within(sandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("expands and collapses a built-in specialist desk's Playbook mandate drawer with retrieval badges", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue([
      ...BUILTIN_AGENTS,
      {
        id: 99,
        name: "Custom Options Desk",
        description: "User-defined options positioning analyst.",
        is_builtin: false,
        created_at: "2026-06-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);

    const supplyCard = await screen.findByTestId("agent-card-1");
    expect(screen.queryByTestId("agent-playbook-1")).not.toBeInTheDocument();

    const playbookBtn = within(supplyCard).getByRole("button", {
      name: /View Supply Chain Analyst playbook/i,
    });
    expect(playbookBtn).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(playbookBtn);

    expect(playbookBtn).toHaveAttribute("aria-expanded", "true");
    const drawer = within(supplyCard).getByTestId("agent-playbook-1");
    expect(within(drawer).getByText("PageIndex Filings")).toBeInTheDocument();
    expect(within(drawer).getByText("Hybrid RRF")).toBeInTheDocument();
    expect(within(drawer).getByText("Zero-Lookahead Memory")).toBeInTheDocument();
    expect(drawer).toHaveTextContent(/bottlenecks/i);

    // Custom agent card does not render a built-in Playbook toggle
    const customCard = screen.getByTestId("agent-card-99");
    expect(
      within(customCard).queryByRole("button", { name: /playbook/i }),
    ).not.toBeInTheDocument();

    // Clicking again collapses the drawer
    fireEvent.click(playbookBtn);
    expect(screen.queryByTestId("agent-playbook-1")).not.toBeInTheDocument();
  });

  it("displays calm Evenly Matched neutral pills when all scored desks tie, subtle Tied #1 on partial tie, and gold Top Performing only on a unique leader", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    // 1. All 4 desks tied at 66.7% (2/3 scored) -> calm neutral slate "Evenly Matched" pills, zero gold Top Performing pills
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport({
        by_agent: [
          { key: "Supply Chain Analyst", n: 3, correct: 2, hit_rate: 2 / 3 },
          { key: "Momentum Analyst", n: 3, correct: 2, hit_rate: 2 / 3 },
          { key: "Value Analyst", n: 3, correct: 2, hit_rate: 2 / 3 },
          { key: "Risk Analyst", n: 3, correct: 2, hit_rate: 2 / 3 },
        ],
      }),
    );

    const firstRender = renderWithProviders(<AgentGallery />);
    const evenlyBadges = await screen.findAllByTestId("evenly-matched-desk-badge");
    expect(evenlyBadges).toHaveLength(4);
    for (const badge of evenlyBadges) {
      expect(badge).toHaveTextContent("Evenly Matched");
      expect(badge).toHaveAttribute("data-variant", "gray");
    }
    expect(screen.queryByTestId("top-performing-desk-badge")).not.toBeInTheDocument();
    expect(screen.queryByText(/Top Performing \(Tied\)/i)).not.toBeInTheDocument();
    firstRender.unmount();

    // 2. Partial tie (2 of 4 scored desks tied at 75.0%) -> subtle gold "Tied #1" on only those 2 desks
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport({
        by_agent: [
          { key: "Supply Chain Analyst", n: 4, correct: 3, hit_rate: 0.75 },
          { key: "Momentum Analyst", n: 4, correct: 3, hit_rate: 0.75 },
          { key: "Value Analyst", n: 4, correct: 2, hit_rate: 0.5 },
          { key: "Risk Analyst", n: 4, correct: 1, hit_rate: 0.25 },
        ],
      }),
    );

    const secondRender = renderWithProviders(<AgentGallery />);
    const tiedBadges = await screen.findAllByTestId("top-performing-desk-badge");
    expect(tiedBadges).toHaveLength(2);
    for (const badge of tiedBadges) {
      expect(badge).toHaveTextContent("Tied #1");
    }
    expect(screen.queryByTestId("evenly-matched-desk-badge")).not.toBeInTheDocument();
    secondRender.unmount();

    // 3. Unique clear leader -> warm gold "Top Performing" on only the leading desk
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());

    renderWithProviders(<AgentGallery />);
    const uniqueBadges = await screen.findAllByTestId("top-performing-desk-badge");
    expect(uniqueBadges).toHaveLength(1);
    expect(uniqueBadges[0]).toHaveTextContent(/Top Performing/i);
    expect(
      within(screen.getByTestId("agent-card-1")).getByTestId(
        "top-performing-desk-badge",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("agent-card-2")).queryByTestId(
        "top-performing-desk-badge",
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("evenly-matched-desk-badge")).not.toBeInTheDocument();
  });

  it("renders Live Desk Stance Profile with Bull/Neut/Bear percentages, omitted 0% buckets, avg conviction, and Track Record deep-links", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue([
      ...BUILTIN_AGENTS,
      {
        id: 99,
        name: "Custom Options Desk",
        description: "User-defined options positioning analyst.",
        is_builtin: false,
        created_at: "2026-06-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // Supply Chain (agent_id: 1): 2 Bullish (conv 4, 4) + 1 Neutral (conv 3) -> 67% Bull · 33% Neut · avg 3.7/5 (0% Bear omitted)
        makeSignalCard({ id: 101, ticker: "NVDA", agent_id: 1, signal: "BULLISH", conviction: 4 }),
        makeSignalCard({ id: 102, ticker: "MSFT", agent_id: 1, signal: "BULLISH", conviction: 4 }),
        makeSignalCard({ id: 103, ticker: "LLY", agent_id: 1, signal: "NEUTRAL", conviction: 3 }),
        // Momentum (agent_id: 2): 1 Bullish (5), 1 Neutral (3), 1 Bearish (4) -> 33% Bull · 33% Neut · 33% Bear · avg 4.0/5
        makeSignalCard({ id: 104, ticker: "NVDA", agent_id: 2, signal: "BULLISH", conviction: 5 }),
        makeSignalCard({ id: 105, ticker: "MSFT", agent_id: 2, signal: "NEUTRAL", conviction: 3 }),
        makeSignalCard({ id: 106, ticker: "LLY", agent_id: 2, signal: "BEARISH", conviction: 4 }),
        // Risk (matched by normalized agent_name when agent_id is null): 2 Bearish (4, 5) -> 100% Bear · avg 4.5/5
        {
          ...makeSignalCard({
            id: 107,
            ticker: "NVDA",
            agent_id: null,
            signal_type: null,
            signal: "BEARISH",
            conviction: 4,
          }),
          agent_name: "risk analyst",
        } as SignalCard,
        {
          ...makeSignalCard({
            id: 108,
            ticker: "MSFT",
            agent_id: null,
            signal_type: null,
            signal: "BEARISH",
            conviction: 5,
          }),
          agent_name: "Risk Analyst",
        } as SignalCard,
      ],
      total: 8,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);

    // Supply Chain stance profile omits 0% Bear bucket
    const supplyProfile = await screen.findByTestId("desk-stance-profile-supply_chain");
    expect(supplyProfile).toHaveTextContent("67% Bull · 33% Neut · avg 3.7/5");
    expect(supplyProfile).not.toHaveTextContent(/Bear/i);

    // Momentum stance profile shows all 3 segments + avg conviction
    const momentumProfile = screen.getByTestId("desk-stance-profile-momentum");
    expect(momentumProfile).toHaveTextContent("33% Bull · 33% Neut · 33% Bear · avg 4.0/5");
    const momentumBar = within(momentumProfile).getByRole("img", {
      name: /Momentum Analyst stance profile/i,
    });
    expect(momentumBar.children).toHaveLength(3);

    // Risk stance profile matches normalized agent_name fallback and omits 0% Bull/Neut
    const riskProfile = screen.getByTestId("desk-stance-profile-risk");
    expect(riskProfile).toHaveTextContent("100% Bear · avg 4.5/5");
    expect(riskProfile).not.toHaveTextContent(/Bull|Neut/i);

    // Value Analyst had 0 published calls -> stance profile strip omitted cleanly
    expect(screen.queryByTestId("desk-stance-profile-value")).not.toBeInTheDocument();

    // Every analyst card (built-in & custom) exposes a 1-click "Track Record →" deep-link
    const expectedLinks = [
      { slug: "supply-chain-analyst", name: "Supply Chain Analyst" },
      { slug: "momentum-analyst", name: "Momentum Analyst" },
      { slug: "value-analyst", name: "Value Analyst" },
      { slug: "risk-analyst", name: "Risk Analyst" },
      { slug: "custom-options-desk", name: "Custom Options Desk" },
    ];
    for (const item of expectedLinks) {
      const link = screen.getByTestId(`agent-track-record-link-${item.slug}`);
      expect(link).toHaveTextContent("Track Record →");
      expect(link).toHaveAttribute(
        "href",
        `/performance?analyst=${encodeURIComponent(item.name)}`,
      );
    }
  });

  it("copies structured sandbox Markdown on Risk-First with 2s emerald confirmation & clipboard fallback, invokes window.print(), and renders <section> agents-print-masthead", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 301,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.86,
          created_at: "2026-12-15T12:00:00Z",
        }),
        makeSignalCard({
          id: 302,
          ticker: "NVDA",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 3,
          confidence: 0.8,
          created_at: "2026-12-15T12:01:00Z",
        }),
        makeSignalCard({
          id: 303,
          ticker: "NVDA",
          agent_id: 3,
          signal: "NEUTRAL",
          conviction: 3,
          confidence: 0.74,
          created_at: "2026-12-15T12:02:00Z",
        }),
        makeSignalCard({
          id: 304,
          ticker: "NVDA",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 4,
          confidence: 0.78,
          created_at: "2026-12-15T12:03:00Z",
        }),
        makeSignalCard({
          id: 305,
          ticker: "MSFT",
          agent_id: 3,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T11:30:00Z",
        }),
      ],
      total: 5,
      page: 1,
      page_size: 40,
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const originalExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: execCommandMock,
    });

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = renderWithProviders(<AgentGallery />);

      const sandbox = await screen.findByTestId("desk-weighting-sandbox");
      const copyBtn = within(sandbox).getByTestId("agents-copy-sandbox-btn");
      const printBtn = within(sandbox).getByTestId("agents-print-btn");

      expect(copyBtn).toHaveClass("al-chip-btn", "print:hidden", "transition-shadow");
      expect(copyBtn).toHaveTextContent("Copy Desk Weights");
      expect(copyBtn.nextElementSibling).toBe(printBtn);

      expect(printBtn).toHaveClass("al-chip-btn", "print:hidden", "transition-shadow");
      expect(printBtn).toHaveTextContent("Print / PDF");

      // Print-only institutional masthead must be <section> (never <header>) with hidden print:block
      const masthead = screen.getByTestId("agents-print-masthead");
      expect(masthead.tagName).toBe("SECTION");
      expect(masthead).toHaveClass("al-print-block", "hidden", "print:block");
      expect(masthead).toHaveTextContent(
        "MarketPulse · Specialist Analyst Board & Weight Sandbox",
      );
      expect(masthead.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(masthead).toHaveTextContent("Market: US Equities");
      expect(masthead).toHaveTextContent("Ticker: NVDA");
      expect(masthead).toHaveTextContent("Preset: Equal Weight");

      // Print / PDF invokes window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Switch to Risk-First preset -> masthead updates and copied Markdown reflects Risk-First & NVDA
      fireEvent.click(
        within(sandbox).getByRole("button", { name: "Risk-First" }),
      );
      expect(masthead).toHaveTextContent("Preset: Risk-First");

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toMatch(
        /^# MarketPulse Specialist Board & Weight Sandbox \(NVDA · Risk-First · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(md).toContain(
        "**Posture:** MIXED (Mixed Consensus) · **Weighted Score:** -6 (-27 pts vs Equal baseline +21) · **Active Preset:** Risk-First",
      );
      expect(md).toContain(
        "| Desk | Weight | Signal | Conviction | Retrieval Stack |",
      );
      expect(md).toContain(
        "| Supply Chain Analyst | 1.00× | BULLISH | 4/5 | PageIndex Filings · Hybrid RRF · Zero-Lookahead Memory |",
      );
      expect(md).toContain(
        "| Momentum Analyst | 1.00× | BULLISH | 3/5 | Hybrid RRF · Zero-Lookahead Memory · PageIndex Filings |",
      );
      expect(md).toContain(
        "| Value Analyst | 1.00× | NEUTRAL | 3/5 | PageIndex Filings · Hybrid RRF · Zero-Lookahead Memory |",
      );
      expect(md).toContain(
        "| Risk Analyst | 2.00× | BEARISH | 4/5 | Zero-Lookahead Memory · PageIndex Filings · Hybrid RRF |",
      );
      expect(md).toContain(
        "> Generated by MarketPulse · 4-Desk Adversarial Research Board · Not financial advice.",
      );

      // Emerald confirmation holds for 2000ms then reverts cleanly
      expect(copyBtn).toHaveTextContent("✓ Copied weights");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied weights");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Desk Weights");

      // Clipboard rejection triggers focused-textarea fallback, still flips to emerald, and cleans timer on unmount
      writeText.mockRejectedValueOnce(new Error("Clipboard permission denied"));
      execCommandMock.mockReturnValueOnce(false).mockReturnValueOnce(true);

      // Switch active ticker to MSFT to verify dynamic Markdown + masthead update on partial desk coverage
      const tickerGroup = within(sandbox).getByRole("group", {
        name: /Covered tickers/i,
      });
      fireEvent.click(within(tickerGroup).getByRole("button", { name: /MSFT/i }));
      expect(masthead).toHaveTextContent("Ticker: MSFT");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(copyBtn).toHaveTextContent("✓ Copied weights");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      const msftMd = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(msftMd).toContain("MSFT · Risk-First");
      expect(msftMd).toContain("| Value Analyst | 1.00× | BEARISH | 4/5 |");
      expect(msftMd).toContain("| Supply Chain Analyst | 1.00× | Unassigned | — |");

      // Unmounting while confirmation timeout is pending cleans up cleanly with zero console errors
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();

      // Direct pure helper check with explicit dateStamp
      const pureMd = buildAgentSandboxMarkdown({
        ticker: "0700.hk",
        presetLabel: "Equal Weight",
        weights: { supply_chain: 1, momentum: 1, value: 1, risk: 1 },
        cardsByDesk: {
          supply_chain: makeSignalCard({
            id: 401,
            ticker: "0700.HK",
            signal: "BULLISH",
            conviction: 5,
          }),
        },
        dateStamp: "2026-12-20",
      });
      expect(pureMd).toContain(
        "# MarketPulse Specialist Board & Weight Sandbox (0700.HK · Equal Weight · 2026-12-20)",
      );
      expect(pureMd).toContain(
        "| Supply Chain Analyst | 1.00× | BULLISH | 5/5 | PageIndex Filings · Hybrid RRF · Zero-Lookahead Memory |",
      );
    } finally {
      vi.useRealTimers();
      printSpy.mockRestore();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        delete (document as { execCommand?: unknown }).execCommand;
      }
    }
  });

  it("applies .al-magnetic-card specular craft with zero .al-glass, animates normalized desk weights & weighted score, and fires opt-in tick cues on presets, ticker chips, and Copy Desk Weights", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 501,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          created_at: "2026-12-15T12:00:00Z",
        }),
        makeSignalCard({
          id: 502,
          ticker: "NVDA",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 3,
          created_at: "2026-12-15T12:01:00Z",
        }),
        makeSignalCard({
          id: 503,
          ticker: "NVDA",
          agent_id: 3,
          signal: "NEUTRAL",
          conviction: 3,
          created_at: "2026-12-15T12:02:00Z",
        }),
        makeSignalCard({
          id: 504,
          ticker: "NVDA",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T12:03:00Z",
        }),
        makeSignalCard({
          id: 505,
          ticker: "MSFT",
          agent_id: 3,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T11:30:00Z",
        }),
      ],
      total: 5,
      page: 1,
      page_size: 40,
    });

    let reduceMotion = false;
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches:
          query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    let rafNow = 0;
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        rafNow += 300;
        cb(rafNow);
        return rafNow;
      });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      const { container } = renderWithProviders(<AgentGallery />);

      const sandbox = await screen.findByTestId("desk-weighting-sandbox");
      const firstCard = screen.getByTestId("agent-card-1");

      // Zero legacy .al-glass anywhere in AgentGallery; specular .al-magnetic-card on specialist cards & sandbox
      expect(container.querySelector(".al-glass")).toBeNull();
      for (const id of [1, 2, 3, 4]) {
        const card = screen.getByTestId(`agent-card-${id}`);
        expect(card).toHaveClass("al-magnetic-card");
        expect(card.className).toContain("bg-[var(--al-surface-card)]");
        expect(card.className).not.toContain("al-glass");
      }
      expect(sandbox).toHaveClass("al-magnetic-card");
      expect(sandbox.className).toContain("bg-[var(--al-surface-card)]");
      expect(sandbox.className).not.toContain("al-glass");

      // Specular pointer tracking writes --mx/--my and honors prefers-reduced-motion
      vi.spyOn(firstCard, "getBoundingClientRect").mockReturnValue({
        left: 20,
        top: 30,
        right: 320,
        bottom: 260,
        width: 300,
        height: 230,
        x: 20,
        y: 30,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(firstCard, { clientX: 110, clientY: 95 });
      expect(firstCard.style.getPropertyValue("--mx")).toBe("90px");
      expect(firstCard.style.getPropertyValue("--my")).toBe("65px");

      reduceMotion = true;
      fireEvent.mouseMove(firstCard, { clientX: 200, clientY: 140 });
      expect(firstCard.style.getPropertyValue("--mx")).toBe("90px");
      expect(firstCard.style.getPropertyValue("--my")).toBe("65px");
      reduceMotion = false;

      // AnimatedNumber normalized desk weight % and composite score readouts
      expect(
        within(sandbox).getByTestId("sandbox-weight-pct-risk"),
      ).toHaveTextContent("25%");
      expect(
        within(sandbox).getByTestId("sandbox-weighted-score"),
      ).toHaveTextContent("+21");

      // Preset switches emit opt-in playDeskSound("tick") & update normalized %
      soundSpy.mockClear();
      fireEvent.click(
        within(sandbox).getByRole("button", { name: "Risk-First" }),
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(
        within(sandbox).getByTestId("sandbox-weight-pct-risk"),
      ).toHaveTextContent("40%");
      expect(
        within(sandbox).getByTestId("sandbox-weight-pct-supply_chain"),
      ).toHaveTextContent("20%");
      expect(
        within(sandbox).getByTestId("sandbox-weighted-score"),
      ).toHaveTextContent("-6");

      soundSpy.mockClear();
      fireEvent.click(
        within(sandbox).getByRole("button", { name: "Accuracy-Weighted" }),
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(
        within(sandbox).getByTestId("sandbox-weight-pct-supply_chain"),
      ).toHaveTextContent("37%");
      expect(
        within(sandbox).getByTestId("sandbox-weight-pct-risk"),
      ).toHaveTextContent("11%");

      // Covered ticker chip click fires opt-in tick
      soundSpy.mockClear();
      const tickerGroup = within(sandbox).getByRole("group", {
        name: /Covered tickers/i,
      });
      fireEvent.click(within(tickerGroup).getByRole("button", { name: /MSFT/i }));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Copy Desk Weights fires opt-in tick
      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(within(sandbox).getByTestId("agents-copy-sandbox-btn"));
      });
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

// ── Cycle 77B: /sectors & /supply-chain Specular Craft, Stagger & Exports ────

describe("Cycle 77B: /sectors and /supply-chain default-only exports, specular craft, stagger & desk audio", () => {
  it("enforces strictly default-only export on /sectors, applies .al-magnetic-card & capped .al-stagger-in on sector cards, and fires opt-in tick on horizon toggles and Copy Brief", async () => {
    mockedPathname = "/sectors";
    const sectorsModule = await import("@/app/sectors/page");
    expect(Object.keys(sectorsModule)).toEqual(["default"]);
    expect(typeof sectorsModule.default).toBe("function");

    const SectorsPage = sectorsModule.default;

    const tenSectors: MarketSectorsResponse = {
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: Array.from({ length: 10 }, (_, idx) => ({
        id: `sector_${idx + 1}`,
        name: `Sector ${String(idx + 1).padStart(2, "0")}`,
        instrument: {
          ticker: `XL${idx}`,
          name: `Sector ${idx + 1} ETF`,
          price: 100 + idx,
          change_1w_pct: 5 - idx * 0.8,
          change_1m_pct: -2 + idx * 0.9,
        },
        cap_weighted_change_1w_pct: 5 - idx * 0.8,
        breadth: { advancers: 6, decliners: 2, total: 8 },
        constituent_count: 8,
        top_movers: [
          {
            ticker: `TOP${idx}`,
            price: 120,
            change_1w_pct: 4.2,
            market_cap: 100_000_000_000,
          },
        ],
        bottom_movers: [
          {
            ticker: `BOT${idx}`,
            price: 45,
            change_1w_pct: -2.1,
            market_cap: 20_000_000_000,
          },
        ],
      })),
    };

    vi.mocked(api.fetchMarketSectors).mockResolvedValue(tenSectors);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [],
    });
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_750_000_000,
      count: 0,
      rows: [],
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 20,
    });

    const origMatchMedia = window.matchMedia;
    let reduceMotion = false;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches:
          query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(16);
        return 1;
      });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      const { container } = renderWithProviders(<SectorsPage />);

      const cards = await screen.findAllByTestId("sector-pulse-card");
      expect(cards).toHaveLength(10);
      expect(container.querySelector(".al-glass")).toBeNull();

      cards.forEach((card, idx) => {
        expect(card).toHaveClass("al-magnetic-card", "al-stagger-in");
        expect(card.className).toContain("bg-[var(--al-surface-card)]");
        expect(card).not.toHaveClass("al-glass");
        expect(card.style.getPropertyValue("--stagger-idx")).toBe(
          String(Math.min(idx, 8)),
        );
      });
      expect(cards[9].style.getPropertyValue("--stagger-idx")).toBe("8");

      // Specular pointer tracking writes --mx/--my and respects prefers-reduced-motion
      vi.spyOn(cards[0], "getBoundingClientRect").mockReturnValue({
        left: 10,
        top: 15,
        right: 310,
        bottom: 215,
        width: 300,
        height: 200,
        x: 10,
        y: 15,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(cards[0], { clientX: 80, clientY: 70 });
      expect(cards[0].style.getPropertyValue("--mx")).toBe("70px");
      expect(cards[0].style.getPropertyValue("--my")).toBe("55px");

      reduceMotion = true;
      fireEvent.mouseMove(cards[0], { clientX: 160, clientY: 120 });
      expect(cards[0].style.getPropertyValue("--mx")).toBe("70px");
      expect(cards[0].style.getPropertyValue("--my")).toBe("55px");
      reduceMotion = false;

      // Horizon toggle replays stagger via fresh card mount and fires opt-in tick
      const prevFirstCard = cards[0];
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("sector-horizon-1m"));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const updatedCards = screen.getAllByTestId("sector-pulse-card");
      expect(updatedCards[0]).not.toBe(prevFirstCard);
      expect(updatedCards[0]).toHaveClass("al-magnetic-card", "al-stagger-in");

      // Copy Rotation Brief fires opt-in tick
      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(screen.getByTestId("sectors-copy-brief-btn"));
      });
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces strictly default-only export on /supply-chain, applies .al-magnetic-card & capped .al-stagger-in on solid company cards, and fires opt-in tick on shock switches and Copy Shock Table", async () => {
    mockedPathname = "/supply-chain";
    const supplyChainModule = await import("@/app/supply-chain/page");
    expect(Object.keys(supplyChainModule)).toEqual(["default"]);
    expect(typeof supplyChainModule.default).toBe("function");

    const SupplyChainPage = supplyChainModule.default;

    const tenCompanyChain: SupplyChainData = {
      id: "ai_semiconductors",
      name: "AI & Semiconductors",
      description: "Upstream fabrication to cloud platforms",
      chain_layers: [
        { name: "Fabrication", color: "#90CAF9" },
        { name: "Chip Design", color: "#81C784" },
        { name: "Cloud Platforms", color: "#CE93D8" },
      ],
      companies: Array.from({ length: 10 }, (_, idx) => ({
        ticker: `SYM${idx + 1}`,
        name: `Company ${idx + 1}`,
        layer:
          idx < 3
            ? "Fabrication"
            : idx < 7
              ? "Chip Design"
              : "Cloud Platforms",
        products: [`Product ${idx + 1}`],
        supplies_to: idx < 9 ? [`SYM${idx + 2}`] : ["end_users"],
        receives_from: idx > 0 ? [`SYM${idx}`] : ["ASML"],
        revenue_segments: {
          Core: { pct: 70, description: "Primary product line" },
        },
        cost_inputs: {
          Silicon: { pct: 30, source: "Taiwan foundry" },
        },
      })),
      key_flows: [
        { from: "SYM1", to: "SYM4", label: "Wafers", value: 30 },
        { from: "SYM4", to: "SYM10", label: "Accelerators", value: 45 },
      ],
    };

    vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue([
      {
        id: "ai_semiconductors",
        name: "AI & Semiconductors",
        description: "Upstream fabrication to cloud platforms",
        market: "us",
      },
    ]);
    vi.mocked(api.fetchSupplyChain).mockResolvedValue(tenCompanyChain);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 601, ticker: "SYM1", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 602, ticker: "SYM10", agent_id: 1, signal: "BEARISH" }),
      ],
      total: 2,
      page: 1,
      page_size: 40,
    });

    const origMatchMedia = window.matchMedia;
    let reduceMotion = false;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches:
          query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(16);
        return 1;
      });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      const { container } = renderWithProviders(<SupplyChainPage />);

      const cards = await screen.findAllByTestId("supply-chain-company-card");
      expect(cards).toHaveLength(10);
      expect(container.querySelector(".al-glass")).toBeNull();

      cards.forEach((card, idx) => {
        expect(card).toHaveClass("al-magnetic-card", "al-stagger-in");
        expect(card.className).toContain("bg-[var(--al-surface-elevated)]");
        expect(card).not.toHaveClass("al-glass");
        expect(card.style.getPropertyValue("--stagger-idx")).toBe(
          String(Math.min(idx, 8)),
        );
      });
      expect(cards[9].style.getPropertyValue("--stagger-idx")).toBe("8");

      // Specular pointer tracking writes --mx/--my and respects prefers-reduced-motion
      vi.spyOn(cards[0], "getBoundingClientRect").mockReturnValue({
        left: 5,
        top: 10,
        right: 185,
        bottom: 130,
        width: 180,
        height: 120,
        x: 5,
        y: 10,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(cards[0], { clientX: 65, clientY: 50 });
      expect(cards[0].style.getPropertyValue("--mx")).toBe("60px");
      expect(cards[0].style.getPropertyValue("--my")).toBe("40px");

      reduceMotion = true;
      fireEvent.mouseMove(cards[0], { clientX: 120, clientY: 90 });
      expect(cards[0].style.getPropertyValue("--mx")).toBe("60px");
      expect(cards[0].style.getPropertyValue("--my")).toBe("40px");
      reduceMotion = false;

      // Switching shock scenario remounts cards cleanly to replay stagger & fires opt-in tick
      const simulator = screen.getByRole("region", {
        name: /supply chain shock simulator/i,
      });
      const prevFirstCard = cards[0];
      soundSpy.mockClear();
      fireEvent.click(
        within(simulator).getByRole("button", { name: /upstream bottleneck/i }),
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const shockedCards = screen.getAllByTestId("supply-chain-company-card");
      expect(shockedCards[0]).not.toBe(prevFirstCard);
      expect(shockedCards[0]).toHaveClass("al-magnetic-card", "al-stagger-in");

      // Copy Shock Table fires opt-in tick
      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(
          within(simulator).getByTestId("supply-chain-copy-shock-btn"),
        );
      });
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

// ── PerformancePage: Market & Evaluation Snapshot + Date Filter Wrappers ──────

describe("PerformancePage Market & Evaluation Snapshot & Date Filter Polish", () => {
  it("renders Market & Evaluation Snapshot with By market bars, 2x2 regime stats, Resolution Progress, and From/To date filter wrappers", async () => {
    mockedPathname = "/performance";
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());

    renderWithProviders(<PerformancePage />);

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const snapshot = await screen.findByTestId("breakdown-by-market");
    expect(
      within(snapshot).getByRole("heading", {
        name: /Market & Evaluation Snapshot/i,
      }),
    ).toBeInTheDocument();
    expect(within(snapshot).getByText("By market")).toBeInTheDocument();
    expect(within(snapshot).getByText("71.4%")).toBeInTheDocument();
    expect(within(snapshot).getByText("(5/7)")).toBeInTheDocument();

    // 2x2 Regime Stats Grid computed from report data
    const statsGrid = within(snapshot).getByTestId("market-snapshot-stats");
    expect(within(statsGrid).getByText("Active Benchmark")).toBeInTheDocument();
    expect(within(statsGrid).getByText("SPY")).toBeInTheDocument();
    expect(within(statsGrid).getByText("Active Coverage")).toBeInTheDocument();
    expect(within(statsGrid).getByText("86%")).toBeInTheDocument();
    expect(within(statsGrid).getByText("6 directional · 1 hold")).toBeInTheDocument();
    expect(within(statsGrid).getByText("Mean Followed Return")).toBeInTheDocument();
    expect(within(statsGrid).getByText("+1.79%")).toBeInTheDocument();
    expect(within(statsGrid).getByText("Mean Excess Return")).toBeInTheDocument();
    expect(within(statsGrid).getByText("+0.66%")).toBeInTheDocument();

    // Resolution Progress Bar showing scored vs pending calls
    const resolution = within(snapshot).getByTestId("resolution-progress");
    expect(within(resolution).getByText("Resolution Progress")).toBeInTheDocument();
    expect(within(resolution).getByText("7 scored · 1 pending")).toBeInTheDocument();
    const resBar = within(resolution).getByRole("progressbar", {
      name: /Resolution progress/i,
    });
    expect(resBar).toHaveAttribute("aria-valuenow", "7");
    expect(resBar).toHaveAttribute("aria-valuemax", "8");

    // Clean From / To pill containers wrapping date inputs with crisp micro-labels
    const fromWrap = screen.getByTestId("date-filter-from");
    const toWrap = screen.getByTestId("date-filter-to");
    const fromLabel = within(fromWrap).getByText("From");
    const toLabel = within(toWrap).getByText("To");
    expect(fromLabel.className).toContain("text-[10px]");
    expect(fromLabel.className).toContain("uppercase");
    expect(toLabel.className).toContain("text-[10px]");
    expect(toLabel.className).toContain("uppercase");

    const startInput = within(fromWrap).getByLabelText("Start date");
    const endInput = within(toWrap).getByLabelText("End date");
    expect(startInput).toHaveAttribute("type", "date");
    expect(endInput).toHaveAttribute("type", "date");

    // Changing wrapped date inputs propagates into Active Filter chips
    fireEvent.change(startInput, { target: { value: "2026-12-01" } });
    fireEvent.change(endInput, { target: { value: "2026-12-15" } });
    expect(screen.getByTestId("active-filter-chip-dateFrom")).toHaveTextContent(
      "2026-12-01",
    );
    expect(screen.getByTestId("active-filter-chip-dateTo")).toHaveTextContent(
      "2026-12-15",
    );
  });

  it("displays ^HSI Active Benchmark and HK · HKD regime pill in HK market mode", async () => {
    mockedPathname = "/performance";
    localStorage.setItem("marketpulse-market", "hk");
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport({
        by_market: [{ key: "hk", n: 4, correct: 3, hit_rate: 0.75 }],
      }),
    );

    renderWithProviders(<PerformancePage />);

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const snapshot = await screen.findByTestId("breakdown-by-market");
    await waitFor(() => {
      expect(within(snapshot).getByText("^HSI")).toBeInTheDocument();
    });
    expect(within(snapshot).getByText("HK · HKD")).toBeInTheDocument();
    expect(within(snapshot).getByText("Hong Kong")).toBeInTheDocument();
  });
});

// ── Cycle 96C: Persistent Desk Weights & Portfolio In Book Awareness ─────────

describe("Cycle 96C: Persistent Desk Weights & Portfolio In Book Awareness", () => {
  function mockUsSandboxApi() {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 9601,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.86,
          created_at: "2026-12-15T12:00:00Z",
        }),
        makeSignalCard({
          id: 9602,
          ticker: "NVDA",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 3,
          confidence: 0.8,
          created_at: "2026-12-15T12:01:00Z",
        }),
        makeSignalCard({
          id: 9603,
          ticker: "NVDA",
          agent_id: 3,
          signal: "NEUTRAL",
          conviction: 3,
          confidence: 0.74,
          created_at: "2026-12-15T12:02:00Z",
        }),
        makeSignalCard({
          id: 9604,
          ticker: "NVDA",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 4,
          confidence: 0.78,
          created_at: "2026-12-15T12:03:00Z",
        }),
        makeSignalCard({
          id: 9605,
          ticker: "MSFT",
          agent_id: 3,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T11:30:00Z",
        }),
        makeSignalCard({
          id: 9606,
          ticker: "LLY",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          created_at: "2026-12-15T11:15:00Z",
        }),
      ],
      total: 6,
      page: 1,
      page_size: 40,
    });
  }

  it("saves custom slider weights to marketpulse-desk-weights-v1 with playDeskSound('complete'), 2s emerald Saved (zero duplicate ✓), hydrates on remount, and resets cleanly via agents-reset-weights-btn", async () => {
    mockUsSandboxApi();

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const firstView = renderWithProviders(<AgentGallery />);
      const sandbox = await screen.findByTestId("desk-weighting-sandbox");

      // Nothing saved initially -> Reset Saved is hidden, Save Weights is visible & print:hidden
      const saveBtn = within(sandbox).getByTestId("agents-save-weights-btn");
      expect(saveBtn).toHaveClass("al-chip-btn", "print:hidden", "shrink-0");
      expect(saveBtn).toHaveTextContent("Save Weights");
      expect(
        within(sandbox).queryByTestId("agents-reset-weights-btn"),
      ).not.toBeInTheDocument();

      // Customize sliders: Supply Chain -> 1.75x, Risk -> 2.00x
      fireEvent.change(
        within(sandbox).getByRole("slider", { name: "Supply Chain weight" }),
        { target: { value: "1.75" } },
      );
      fireEvent.change(
        within(sandbox).getByRole("slider", { name: "Risk weight" }),
        { target: { value: "2" } },
      );
      expect(
        within(sandbox).getByTestId("sandbox-weight-supply_chain"),
      ).toHaveTextContent("1.75×");
      expect(within(sandbox).getByTestId("sandbox-weight-risk")).toHaveTextContent(
        "2.00×",
      );

      vi.useFakeTimers();
      soundSpy.mockClear();

      fireEvent.click(saveBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");

      // Stored in marketpulse-desk-weights-v1
      const storedRaw = localStorage.getItem("marketpulse-desk-weights-v1");
      expect(storedRaw).not.toBeNull();
      expect(JSON.parse(storedRaw ?? "{}")).toEqual({
        supply_chain: 1.75,
        momentum: 1,
        value: 1,
        risk: 2,
        preset: "custom",
      });

      // Emerald Saved confirmation with SVG <Check /> and ZERO literal duplicate "✓"
      expect(saveBtn).toHaveTextContent("Saved");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelector("svg")).not.toBeNull();
      expect(saveBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(saveBtn.style.color).toBe("var(--al-green-fg)");

      // Conditional Reset Saved button appears immediately
      const resetBtn = within(sandbox).getByTestId("agents-reset-weights-btn");
      expect(resetBtn).toHaveClass("al-chip-btn", "print:hidden", "shrink-0");
      expect(resetBtn).toHaveTextContent("Reset Saved");

      // Holds emerald Saved for 2000ms then reverts cleanly
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(saveBtn).toHaveTextContent("Saved");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(saveBtn).toHaveTextContent("Save Weights");

      // Trigger confirmation timer again, then unmount before it fires -> zero errors
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveTextContent("Saved");
      firstView.unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();

      vi.useRealTimers();

      // Remount fresh AgentGallery -> lazy useState hydrates exact saved weights immediately
      renderWithProviders(<AgentGallery />);
      const remountedSandbox = await screen.findByTestId("desk-weighting-sandbox");

      expect(
        within(remountedSandbox).getByTestId("sandbox-weight-supply_chain"),
      ).toHaveTextContent("1.75×");
      expect(
        within(remountedSandbox).getByTestId("sandbox-weight-momentum"),
      ).toHaveTextContent("1.00×");
      expect(
        within(remountedSandbox).getByTestId("sandbox-weight-value"),
      ).toHaveTextContent("1.00×");
      expect(
        within(remountedSandbox).getByTestId("sandbox-weight-risk"),
      ).toHaveTextContent("2.00×");
      expect(within(remountedSandbox).getByText("Custom mix")).toBeInTheDocument();

      // Click Reset Saved -> clears storage, fires tick, restores equal 1.00x defaults (+21), hides Reset Saved
      const remountedResetBtn = within(remountedSandbox).getByTestId(
        "agents-reset-weights-btn",
      );
      soundSpy.mockClear();
      fireEvent.click(remountedResetBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(localStorage.getItem("marketpulse-desk-weights-v1")).toBeNull();
      expect(
        within(remountedSandbox).queryByTestId("agents-reset-weights-btn"),
      ).not.toBeInTheDocument();
      expect(
        within(remountedSandbox).getByTestId("sandbox-weight-supply_chain"),
      ).toHaveTextContent("1.00×");
      expect(
        within(remountedSandbox).getByTestId("sandbox-weight-risk"),
      ).toHaveTextContent("1.00×");
      expect(
        within(remountedSandbox).getByTestId("sandbox-weighted-score"),
      ).toHaveTextContent("+21");
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("hydrates a saved Risk-First preset across remounts and falls back gracefully on corrupted storage", async () => {
    mockUsSandboxApi();

    // Corrupted JSON in storage must fall back silently to balanced defaults
    localStorage.setItem("marketpulse-desk-weights-v1", "{bad-json");
    const corruptView = renderWithProviders(<AgentGallery />);
    const corruptSandbox = await screen.findByTestId("desk-weighting-sandbox");
    expect(
      within(corruptSandbox).getByTestId("sandbox-weighted-score"),
    ).toHaveTextContent("+21");
    expect(
      within(corruptSandbox).queryByTestId("agents-reset-weights-btn"),
    ).not.toBeInTheDocument();

    // Select Risk-First and save
    fireEvent.click(
      within(corruptSandbox).getByRole("button", { name: "Risk-First" }),
    );
    fireEvent.click(
      within(corruptSandbox).getByTestId("agents-save-weights-btn"),
    );
    corruptView.unmount();

    // Remount -> Risk-First is active with -6 MIXED and Reset Saved visible
    renderWithProviders(<AgentGallery />);
    const remounted = await screen.findByTestId("desk-weighting-sandbox");
    expect(
      within(remounted).getByRole("button", { name: "Risk-First" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(remounted).getByTestId("sandbox-weight-risk")).toHaveTextContent(
      "2.00×",
    );
    expect(within(remounted).getByTestId("sandbox-weighted-score")).toHaveTextContent(
      "-6",
    );
    expect(within(remounted).getByTestId("sandbox-posture-pill")).toHaveTextContent(
      "MIXED",
    );
    expect(
      within(remounted).getByTestId("agents-reset-weights-btn"),
    ).toBeInTheDocument();
  });

  it("displays high-contrast brushed-gold In Book badges on owned US & HKEX-normalized covered ticker chips and hides them when portfolio is empty", async () => {
    mockUsSandboxApi();

    // 1. Empty portfolio -> zero In Book badges
    const usView = renderWithProviders(<AgentGallery />);
    const usSandbox = await screen.findByTestId("desk-weighting-sandbox");
    expect(
      within(usSandbox).queryByTestId("agents-ticker-in-book-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      within(usSandbox).queryByTestId("agents-ticker-in-book-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      within(usSandbox).queryByTestId("agents-ticker-in-book-LLY"),
    ).not.toBeInTheDocument();

    // 2. Adding NVDA reactively surfaces brushed-gold In Book pill with high-contrast light/dark classes
    act(() => {
      upsertPortfolioHolding({ ticker: " nvda ", shares: 15, avgCost: 136.5 });
    });

    const nvdaBadge = await within(usSandbox).findByTestId(
      "agents-ticker-in-book-NVDA",
    );
    expect(nvdaBadge).toHaveAttribute("title", "Held in portfolio");
    expect(nvdaBadge).toHaveTextContent("In Book");
    expect(nvdaBadge.className).toContain("bg-[#fef9eb]");
    expect(nvdaBadge.className).toContain("text-[#7c5a00]");
    expect(nvdaBadge.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaBadge.className).toContain("dark:text-[#f5d57a]");
    expect(nvdaBadge.className).toContain("border-[var(--al-gold)]");
    expect(
      within(usSandbox).queryByTestId("agents-ticker-in-book-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      within(usSandbox).queryByTestId("agents-ticker-in-book-LLY"),
    ).not.toBeInTheDocument();

    // Clearing portfolio hides In Book badge again
    act(() => {
      clearPortfolioState();
    });
    await waitFor(() => {
      expect(
        within(usSandbox).queryByTestId("agents-ticker-in-book-NVDA"),
      ).not.toBeInTheDocument();
    });
    usView.unmount();

    // 3. HKEX normalization: holdings stored as "700.HK" and "009988.HK" match covered chips "0700.HK" & "9988.HK"
    localStorage.setItem("marketpulse-market", "hk");
    upsertPortfolioHolding({ ticker: "700.HK", shares: 200, avgCost: 352 });
    upsertPortfolioHolding({ ticker: "009988.HK", shares: 500, avgCost: 85 });

    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport({
        by_market: [{ key: "hk", n: 4, correct: 3, hit_rate: 0.75 }],
      }),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 9701, ticker: "0700.HK", agent_id: 1, signal: "BULLISH", conviction: 4 }),
        makeSignalCard({ id: 9702, ticker: "9988.HK", agent_id: 4, signal: "BEARISH", conviction: 4 }),
        makeSignalCard({ id: 9703, ticker: "1299.HK", agent_id: 3, signal: "NEUTRAL", conviction: 3 }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);
    const hkSandbox = await screen.findByTestId("desk-weighting-sandbox");

    const tencentBadge = await within(hkSandbox).findByTestId(
      "agents-ticker-in-book-0700.HK",
    );
    const babaBadge = within(hkSandbox).getByTestId(
      "agents-ticker-in-book-9988.HK",
    );
    expect(tencentBadge).toHaveAttribute("title", "Held in portfolio");
    expect(tencentBadge).toHaveTextContent("In Book");
    expect(babaBadge).toHaveAttribute("title", "Held in portfolio");
    expect(babaBadge).toHaveTextContent("In Book");
    expect(
      within(hkSandbox).queryByTestId("agents-ticker-in-book-1299.HK"),
    ).not.toBeInTheDocument();
  });

  it("preserves valid Next.js 16 exports on app/agents/page.tsx and keeps zero .al-glass across agents/page.tsx and AgentGallery.tsx", async () => {
    const agentsPageModule = await import("@/app/agents/page");
    const allowedNextPageExports = new Set(["default", "metadata"]);
    expect(typeof agentsPageModule.default).toBe("function");
    for (const exportKey of Object.keys(agentsPageModule)) {
      expect(
        allowedNextPageExports.has(exportKey),
        `Unexpected non-Next.js export on app/agents/page.tsx: ${exportKey}`,
      ).toBe(true);
    }

    const agentsPageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/agents/page.tsx"),
      "utf8",
    );
    const agentGallerySource = fs.readFileSync(
      path.resolve(__dirname, "../components/AgentGallery.tsx"),
      "utf8",
    );

    expect(agentsPageSource).not.toMatch(/\bal-glass\b/);
    expect(agentGallerySource).not.toMatch(/\bal-glass\b/);
    expect(agentGallerySource).toContain("marketpulse-desk-weights-v1");
    expect(agentGallerySource).not.toMatch(/useEffect\([\s\S]{0,400}\bset[A-Z]\w*\(/);
  });
});

// ── Cycle 107A: 4-Philosophy Regime Sensitivity Matrix ───────────────────────

describe("Cycle 107A: 4-Philosophy Regime Sensitivity Matrix", () => {
  function mockSensitivitySandboxApi() {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // NVDA (Weight-Sensitive):
        // Equal: +21 (BULLISH), Risk-First: -6 (MIXED), Accuracy: +58 (BULLISH) -> spread 64
        makeSignalCard({
          id: 10701,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.86,
          created_at: "2026-12-15T12:00:00Z",
        }),
        makeSignalCard({
          id: 10702,
          ticker: "NVDA",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 3,
          confidence: 0.8,
          created_at: "2026-12-15T12:01:00Z",
        }),
        makeSignalCard({
          id: 10703,
          ticker: "NVDA",
          agent_id: 3,
          signal: "NEUTRAL",
          conviction: 3,
          confidence: 0.74,
          created_at: "2026-12-15T12:02:00Z",
        }),
        makeSignalCard({
          id: 10704,
          ticker: "NVDA",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 4,
          confidence: 0.78,
          created_at: "2026-12-15T12:03:00Z",
        }),
        // MSFT (Unanimous Bearish across all 3 regimes: -100, spread 0)
        makeSignalCard({
          id: 10705,
          ticker: "MSFT",
          agent_id: 3,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T11:30:00Z",
        }),
        // LLY (Unanimous Bullish across all 3 regimes with non-zero spread)
        makeSignalCard({
          id: 10706,
          ticker: "LLY",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          created_at: "2026-12-15T11:15:00Z",
        }),
        makeSignalCard({
          id: 10707,
          ticker: "LLY",
          agent_id: 4,
          signal: "NEUTRAL",
          conviction: 3,
          created_at: "2026-12-15T11:16:00Z",
        }),
      ],
      total: 7,
      page: 1,
      page_size: 40,
    });
  }

  it("computeRegimeSensitivityMatrix computes weight-sensitive spread, normalized weights, and matched preset cleanly", () => {
    const cardsByDesk = {
      supply_chain: makeSignalCard({ id: 1, agent_id: 1, signal: "BULLISH", conviction: 4 }),
      momentum: makeSignalCard({ id: 2, agent_id: 2, signal: "BULLISH", conviction: 3 }),
      value: makeSignalCard({ id: 3, agent_id: 3, signal: "NEUTRAL", conviction: 3 }),
      risk: makeSignalCard({ id: 4, agent_id: 4, signal: "BEARISH", conviction: 4 }),
    };

    const result = computeRegimeSensitivityMatrix({
      cardsByDesk,
      activeWeights: { supply_chain: 1, momentum: 1, value: 1, risk: 2 },
      accuracyWeights: { supply_chain: 1.75, momentum: 1.5, value: 1, risk: 0.5 },
    });

    expect(result.isUnanimous).toBe(false);
    expect(result.stabilityLabel).toBe("Weight-sensitive call");
    expect(result.minScore).toBe(-6);
    expect(result.maxScore).toBe(58);
    expect(result.scoreSpread).toBe(64);

    expect(result.rows.map((r) => r.id)).toEqual([
      "equal",
      "risk_first",
      "accuracy_weighted",
      "active",
    ]);

    const [equalRow, riskRow, accuracyRow, activeRow] = result.rows;
    expect(equalRow.score).toBe(21);
    expect(equalRow.posture).toBe("BULLISH");
    expect(equalRow.normalizedWeights).toEqual({
      supply_chain: 0.25,
      momentum: 0.25,
      value: 0.25,
      risk: 0.25,
    });
    expect(equalRow.isMatched).toBe(false);

    expect(riskRow.score).toBe(-6);
    expect(riskRow.posture).toBe("MIXED");
    expect(riskRow.normalizedWeights).toEqual({
      supply_chain: 0.2,
      momentum: 0.2,
      value: 0.2,
      risk: 0.4,
    });
    expect(riskRow.isMatched).toBe(true);

    expect(accuracyRow.score).toBe(58);
    expect(accuracyRow.posture).toBe("BULLISH");
    expect(accuracyRow.isMatched).toBe(false);

    expect(activeRow.score).toBe(-6);
    expect(activeRow.posture).toBe("MIXED");
    expect(activeRow.isMatched).toBe(false);
  });

  it("computeRegimeSensitivityMatrix flags unanimous calls across all 3 canonical regimes with exact rounded spread", () => {
    const cardsByDesk = {
      supply_chain: makeSignalCard({ id: 11, agent_id: 1, signal: "BULLISH", conviction: 4 }),
      momentum: makeSignalCard({ id: 12, agent_id: 2, signal: "BULLISH", conviction: 4 }),
      value: makeSignalCard({ id: 13, agent_id: 3, signal: "BULLISH", conviction: 3 }),
      risk: makeSignalCard({ id: 14, agent_id: 4, signal: "NEUTRAL", conviction: 3 }),
    };

    const result = computeRegimeSensitivityMatrix({
      cardsByDesk,
      activeWeights: { supply_chain: 0.5, momentum: 1.5, value: 1.0, risk: 1.0 },
      accuracyWeights: { supply_chain: 1.75, momentum: 1.5, value: 1.0, risk: 0.5 },
      activePreset: "custom",
    });

    // Equal: +79 BULLISH, Risk-First: +65 BULLISH, Accuracy: +91 BULLISH -> unanimous, spread 26
    expect(result.isUnanimous).toBe(true);
    expect(result.stabilityLabel).toBe("Unanimous across regimes");
    expect(result.minScore).toBe(65);
    expect(result.maxScore).toBe(91);
    expect(result.scoreSpread).toBe(26);
    expect(result.rows[0].posture).toBe("BULLISH");
    expect(result.rows[1].posture).toBe("BULLISH");
    expect(result.rows[2].posture).toBe("BULLISH");
    expect(result.rows[3].isMatched).toBe(true);
  });

  it("renders agents-preset-comparison with solid opaque surface, all 4 philosophy rows, and amber Weight-Sensitive badge on NVDA", async () => {
    mockSensitivitySandboxApi();

    const { container } = renderWithProviders(<AgentGallery />);
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const matrix = within(sandbox).getByTestId("agents-preset-comparison");

    // Solid opaque surface — zero .al-glass, zero backdrop-blur
    expect(matrix.className).toContain("bg-slate-50");
    expect(matrix.className).toContain("dark:bg-[#1e293b]");
    expect(matrix.className).toContain("border-[var(--al-outline)]");
    expect(matrix.className).not.toContain("al-glass");
    expect(matrix.className).not.toContain("backdrop-blur");
    expect(container.querySelector(".al-glass")).toBeNull();

    // Header eyebrow & amber Weight-Sensitive stability pill
    expect(within(matrix).getByText("REGIME SENSITIVITY MATRIX")).toBeInTheDocument();
    const badge = within(matrix).getByTestId("agents-sensitivity-badge");
    expect(badge).toHaveAttribute("data-variant", "amber");
    expect(badge).toHaveTextContent("Weight-Sensitive · Δ64");

    // All 4 philosophy rows rendered with labels, scores, and posture pills
    const equalRow = within(matrix).getByTestId("agents-regime-row-equal");
    const riskRow = within(matrix).getByTestId("agents-regime-row-risk_first");
    const accuracyRow = within(matrix).getByTestId("agents-regime-row-accuracy_weighted");
    const activeRow = within(matrix).getByTestId("agents-regime-row-active");

    expect(equalRow).toHaveTextContent("Equal (25% × 4)");
    expect(within(equalRow).getByTestId("agents-regime-score-equal")).toHaveTextContent("+21");
    expect(within(equalRow).getByTestId("agents-regime-posture-equal")).toHaveTextContent("BULLISH");

    expect(riskRow).toHaveTextContent("Risk-First");
    expect(within(riskRow).getByTestId("agents-regime-score-risk_first")).toHaveTextContent("-6");
    expect(within(riskRow).getByTestId("agents-regime-posture-risk_first")).toHaveTextContent("MIXED");

    expect(accuracyRow).toHaveTextContent("Accuracy-Weighted");
    expect(within(accuracyRow).getByTestId("agents-regime-score-accuracy_weighted")).toHaveTextContent("+58");
    expect(within(accuracyRow).getByTestId("agents-regime-posture-accuracy_weighted")).toHaveTextContent("BULLISH");

    expect(activeRow).toHaveTextContent("Active Mix");
    expect(within(activeRow).getByTestId("agents-regime-score-active")).toHaveTextContent("+21");
    expect(within(activeRow).getByTestId("agents-regime-posture-active")).toHaveTextContent("BULLISH");
  });

  it("clicking any regime preset card applies that preset, plays tick, and moves explicit high-contrast brushed-gold highlight cleanly", async () => {
    mockSensitivitySandboxApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<AgentGallery />);
      const sandbox = await screen.findByTestId("desk-weighting-sandbox");
      const matrix = within(sandbox).getByTestId("agents-preset-comparison");

      const equalRow = within(matrix).getByTestId("agents-regime-row-equal");
      const riskRow = within(matrix).getByTestId("agents-regime-row-risk_first");
      const accuracyRow = within(matrix).getByTestId("agents-regime-row-accuracy_weighted");

      // Never uses .al-chip-btn dark-mode gold clash on matrix cards
      for (const row of [equalRow, riskRow, accuracyRow]) {
        expect(row.className).not.toContain("al-chip-btn");
      }

      // Initially Equal is highlighted in high-contrast light & dark brushed gold
      expect(equalRow).toHaveAttribute("aria-pressed", "true");
      expect(equalRow.className).toContain("border-[var(--al-gold)]");
      expect(equalRow.className).toContain("bg-[#fef9eb]");
      expect(equalRow.className).toContain("text-[#7c5a00]");
      expect(equalRow.className).toContain("dark:bg-[#241d0c]");
      expect(equalRow.className).toContain("dark:text-[#f5d57a]");
      expect(riskRow).toHaveAttribute("aria-pressed", "false");

      // Click Risk-First card -> applies Risk-First preset, plays tick, shifts score to -6 MIXED & moves brushed-gold highlight
      soundSpy.mockClear();
      fireEvent.click(riskRow);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent("-6");
      expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent("MIXED");
      expect(within(sandbox).getByTestId("sandbox-weight-risk")).toHaveTextContent("2.00×");
      expect(riskRow).toHaveAttribute("aria-pressed", "true");
      expect(riskRow.className).toContain("bg-[#fef9eb]");
      expect(riskRow.className).toContain("dark:bg-[#241d0c]");
      expect(riskRow.className).toContain("dark:text-[#f5d57a]");
      expect(equalRow).toHaveAttribute("aria-pressed", "false");
      expect(equalRow.className).not.toContain("bg-[#fef9eb]");

      // Click Accuracy-Weighted card -> applies Accuracy-Weighted preset, plays tick, shifts score to +58 BULLISH
      soundSpy.mockClear();
      fireEvent.click(accuracyRow);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent("+58");
      expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent("BULLISH");
      expect(accuracyRow).toHaveAttribute("aria-pressed", "true");
      expect(accuracyRow.className).toContain("bg-[#fef9eb]");
      expect(riskRow).toHaveAttribute("aria-pressed", "false");

      // Click Equal card -> returns to +21 baseline and restores brushed-gold highlight on Equal
      soundSpy.mockClear();
      fireEvent.click(equalRow);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent("+21");
      expect(equalRow).toHaveAttribute("aria-pressed", "true");
      expect(accuracyRow).toHaveAttribute("aria-pressed", "false");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("highlights Active Mix row in brushed gold when custom sliders diverge from canonical presets", async () => {
    mockSensitivitySandboxApi();

    renderWithProviders(<AgentGallery />);
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const matrix = within(sandbox).getByTestId("agents-preset-comparison");

    // Drag Supply Chain down to 0.5x and Risk up to 2.0x -> Active Mix becomes BEARISH (-19)
    fireEvent.change(
      within(sandbox).getByRole("slider", { name: "Supply Chain weight" }),
      { target: { value: "0.5" } },
    );
    fireEvent.change(
      within(sandbox).getByRole("slider", { name: "Risk weight" }),
      { target: { value: "2" } },
    );

    const activeRow = within(matrix).getByTestId("agents-regime-row-active");
    expect(activeRow).toHaveAttribute("data-active", "true");
    expect(activeRow.className).toContain("border-[var(--al-gold)]");
    expect(activeRow.className).toContain("bg-[#fef9eb]");
    expect(activeRow.className).toContain("text-[#7c5a00]");
    expect(activeRow.className).toContain("dark:bg-[#241d0c]");
    expect(activeRow.className).toContain("dark:text-[#f5d57a]");
    expect(within(activeRow).getByTestId("agents-regime-score-active")).toHaveTextContent("-19");
    expect(within(activeRow).getByTestId("agents-regime-posture-active")).toHaveTextContent("BEARISH");

    // Canonical preset cards remain unselected and preserve their reference scores
    expect(within(matrix).getByTestId("agents-regime-row-equal")).toHaveAttribute("aria-pressed", "false");
    expect(within(matrix).getByTestId("agents-regime-row-risk_first")).toHaveAttribute("aria-pressed", "false");
    expect(within(matrix).getByTestId("agents-regime-row-accuracy_weighted")).toHaveAttribute("aria-pressed", "false");
  });

  it("flips agents-sensitivity-badge to emerald Unanimous on unanimous tickers and enforces zero .al-glass / backdrop-blur in AgentGallery source", async () => {
    mockSensitivitySandboxApi();

    renderWithProviders(<AgentGallery />);
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const tickerGroup = within(sandbox).getByRole("group", { name: /Covered tickers/i });

    // Switch to MSFT (unanimous BEARISH across all regimes)
    fireEvent.click(within(tickerGroup).getByRole("button", { name: /MSFT/i }));

    const matrix = within(sandbox).getByTestId("agents-preset-comparison");
    const badge = within(matrix).getByTestId("agents-sensitivity-badge");
    expect(badge).toHaveAttribute("data-variant", "green");
    expect(badge).toHaveTextContent("Unanimous across regimes");
    expect(within(matrix).getByTestId("agents-regime-score-equal")).toHaveTextContent("-100");
    expect(within(matrix).getByTestId("agents-regime-score-risk_first")).toHaveTextContent("-100");
    expect(within(matrix).getByTestId("agents-regime-score-accuracy_weighted")).toHaveTextContent("-100");

    // Switch to LLY (unanimous BULLISH across all regimes)
    fireEvent.click(within(tickerGroup).getByRole("button", { name: /LLY/i }));
    expect(badge).toHaveAttribute("data-variant", "green");
    expect(badge).toHaveTextContent("Unanimous across regimes");
    expect(within(matrix).getByTestId("agents-regime-posture-equal")).toHaveTextContent("BULLISH");
    expect(within(matrix).getByTestId("agents-regime-posture-risk_first")).toHaveTextContent("BULLISH");
    expect(within(matrix).getByTestId("agents-regime-posture-accuracy_weighted")).toHaveTextContent("BULLISH");

    // Source invariant check: zero .al-glass, zero backdrop-blur
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/AgentGallery.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
  });
});

// ── Cycle 124C: Regime Note Summary Helper, 1-Click Save to Note & Pin ───────

describe("Cycle 124C: Regime Note Summary, 1-Click Save to Note & Pin in Regime Matrix Header", () => {
  function mockUsRegimeActionApi() {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // NVDA (Weight-Sensitive):
        // Equal: +21 (BULLISH), Risk-First: -6 (MIXED), Accuracy: +58 (BULLISH) -> spread 64
        makeSignalCard({
          id: 12401,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.86,
          created_at: "2026-12-15T12:00:00Z",
        }),
        makeSignalCard({
          id: 12402,
          ticker: "NVDA",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 3,
          confidence: 0.8,
          created_at: "2026-12-15T12:01:00Z",
        }),
        makeSignalCard({
          id: 12403,
          ticker: "NVDA",
          agent_id: 3,
          signal: "NEUTRAL",
          conviction: 3,
          confidence: 0.74,
          created_at: "2026-12-15T12:02:00Z",
        }),
        makeSignalCard({
          id: 12404,
          ticker: "NVDA",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 4,
          confidence: 0.78,
          created_at: "2026-12-15T12:03:00Z",
        }),
        // MSFT (Unanimous BEARISH across all regimes: -100, spread 0)
        makeSignalCard({
          id: 12405,
          ticker: "MSFT",
          agent_id: 3,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T11:30:00Z",
        }),
      ],
      total: 5,
      page: 1,
      page_size: 40,
    });
  }

  function mockHkRegimeActionApi() {
    localStorage.setItem("marketpulse-market", "hk");
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport({
        by_market: [{ key: "hk", n: 4, correct: 3, hit_rate: 0.75 }],
      }),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 12421,
          ticker: "0700.HK",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          created_at: "2026-12-15T12:00:00Z",
        }),
        makeSignalCard({
          id: 12422,
          ticker: "0700.HK",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 3,
          created_at: "2026-12-15T12:01:00Z",
        }),
        makeSignalCard({
          id: 12423,
          ticker: "0700.HK",
          agent_id: 3,
          signal: "NEUTRAL",
          conviction: 3,
          created_at: "2026-12-15T12:02:00Z",
        }),
        makeSignalCard({
          id: 12424,
          ticker: "0700.HK",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T12:03:00Z",
        }),
        makeSignalCard({
          id: 12425,
          ticker: "9988.HK",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 4,
          created_at: "2026-12-15T11:45:00Z",
        }),
      ],
      total: 5,
      page: 1,
      page_size: 40,
    });
  }

  it("buildAgentRegimeNoteSummary formats crisp single-line unanimous Equal Weight notes cleanly", () => {
    const note = buildAgentRegimeNoteSummary({
      ticker: " nvda ",
      presetLabel: "Equal Weight",
      posture: "BULLISH",
      score: 48,
      isUnanimous: true,
      scoreSpread: 0,
      weights: { supply_chain: 1, momentum: 1, value: 1, risk: 1 },
    });

    expect(note).toBe(
      "[Desk Regime · Equal Weight] NVDA · BULLISH (+48) · Unanimous across 4 regimes · Weights SC 25%/Mom 25%/Val 25%/Risk 25%",
    );
    expect(note).not.toMatch(/[\r\n]/);
    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
  });

  it("buildAgentRegimeNoteSummary formats weight-sensitive HKEX notes with Δ spread and Risk-First shares", () => {
    const note = buildAgentRegimeNoteSummary({
      ticker: "700.hk",
      presetLabel: "Risk-First",
      posture: "MIXED",
      score: 10,
      isUnanimous: false,
      scoreSpread: 34,
      weights: { supply_chain: 1, momentum: 1, value: 1, risk: 2 },
    });

    expect(note).toBe(
      "[Desk Regime · Risk-First] 0700.HK · MIXED (+10) · Weight-Sensitive Δ34 · Weights SC 20%/Mom 20%/Val 20%/Risk 40%",
    );
    expect(note).not.toMatch(/[\r\n]/);
    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    const bearishNote = buildAgentRegimeNoteSummary({
      ticker: "MSFT",
      presetLabel: "Equal Weight",
      posture: "BEARISH",
      score: -100,
      isUnanimous: true,
      scoreSpread: 0,
      weights: { supply_chain: 1, momentum: 1, value: 1, risk: 1 },
    });
    expect(bearishNote).toContain("MSFT · BEARISH (-100)");
  });

  it("buildAgentRegimeNoteSummary normalizes custom weights cleanly and strictly caps output at TICKER_NOTE_MAX_LENGTH with ellipsis", () => {
    const accuracyNote = buildAgentRegimeNoteSummary({
      ticker: "NVDA",
      presetLabel: "Accuracy-Weighted",
      posture: "BULLISH",
      score: 58,
      isUnanimous: false,
      scoreSpread: 64,
      weights: { supply_chain: 1.75, momentum: 1.5, value: 1.0, risk: 0.5 },
    });
    expect(accuracyNote).toBe(
      "[Desk Regime · Accuracy-Weighted] NVDA · BULLISH (+58) · Weight-Sensitive Δ64 · Weights SC 37%/Mom 32%/Val 21%/Risk 11%",
    );

    // Zero/invalid weights fall back cleanly to 25% each
    const zeroWeightNote = buildAgentRegimeNoteSummary({
      ticker: "AAPL",
      presetLabel: "Custom Mix",
      posture: "NEUTRAL",
      score: 0,
      isUnanimous: true,
      scoreSpread: 0,
      weights: { supply_chain: 0, momentum: 0, value: 0, risk: 0 },
    });
    expect(zeroWeightNote).toContain(
      "AAPL · NEUTRAL (0) · Unanimous across 4 regimes · Weights SC 25%/Mom 25%/Val 25%/Risk 25%",
    );

    // Oversized preset label with embedded newlines strictly truncates to <= 200 chars with "…"
    const longNote = buildAgentRegimeNoteSummary({
      ticker: "NVDA",
      presetLabel: `Institutional Multi-Desk Stress\nScenario ${"Alpha ".repeat(35)}`,
      posture: "BULLISH",
      score: 48,
      isUnanimous: false,
      scoreSpread: 64,
      weights: { supply_chain: 1.5, momentum: 1.25, value: 0.75, risk: 0.5 },
    });
    expect(longNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(longNote.endsWith("…")).toBe(true);
    expect(longNote).not.toMatch(/[\r\n]/);
    expect(longNote).not.toMatch(/\s…$/);
  });

  it("agents-save-regime-note-btn saves active ticker regime summary to ticker-notes-store, plays complete chime, displays solid emerald <Check /> Saved (zero duplicate ✓) for 2000ms, and cleans timer on unmount", async () => {
    mockUsRegimeActionApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const view = renderWithProviders(<AgentGallery />);
      const sandbox = await screen.findByTestId("desk-weighting-sandbox");
      const matrix = within(sandbox).getByTestId("agents-preset-comparison");

      const saveNoteBtn = within(matrix).getByTestId("agents-save-regime-note-btn");
      expect(saveNoteBtn).toHaveClass("al-print-hide", "print:hidden", "shrink-0");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "false");
      expect(saveNoteBtn).toHaveTextContent("Save to Note");
      expect(saveNoteBtn.querySelector("svg")).not.toBeNull();
      expect(getTickerNote("NVDA")).toBeNull();

      vi.useFakeTimers();
      soundSpy.mockClear();

      fireEvent.click(saveNoteBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");

      // Stored cleanly in private ticker notebook
      const savedEntry = getTickerNote("NVDA");
      expect(savedEntry).not.toBeNull();
      expect(savedEntry?.note).toBe(
        "[Desk Regime · Equal Weight] NVDA · BULLISH (+21) · Weight-Sensitive Δ64 · Weights SC 25%/Mom 25%/Val 25%/Risk 25%",
      );

      // Solid emerald Saved confirmation with SVG <Check /> and ZERO literal "✓"
      expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
      expect(saveNoteBtn).toHaveTextContent("Saved");
      expect(saveNoteBtn.textContent).not.toContain("✓");
      expect(saveNoteBtn.querySelector("svg")).not.toBeNull();
      expect(saveNoteBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(saveNoteBtn.style.color).toBe("var(--al-green-fg)");

      // Holds emerald Saved for 2000ms then reverts cleanly
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(saveNoteBtn).toHaveTextContent("Saved");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "true");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(saveNoteBtn).toHaveTextContent("Save to Note");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "false");
      expect(saveNoteBtn.style.backgroundColor).toBe("");

      // Trigger again and unmount while timer is pending -> zero console errors
      fireEvent.click(saveNoteBtn);
      expect(saveNoteBtn).toHaveTextContent("Saved");
      view.unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("agents-save-regime-note-btn updates saved summary dynamically across preset & ticker switches and immediately resets emerald Saved on ticker switch", async () => {
    mockUsRegimeActionApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<AgentGallery />);
      const sandbox = await screen.findByTestId("desk-weighting-sandbox");
      const matrix = within(sandbox).getByTestId("agents-preset-comparison");
      const saveNoteBtn = within(matrix).getByTestId("agents-save-regime-note-btn");

      // 1. Switch to Risk-First preset -> save NVDA Risk-First summary
      fireEvent.click(within(sandbox).getByRole("button", { name: "Risk-First" }));
      soundSpy.mockClear();
      fireEvent.click(saveNoteBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveNoteBtn).toHaveTextContent("Saved");
      expect(getTickerNote("NVDA")?.note).toBe(
        "[Desk Regime · Risk-First] NVDA · MIXED (-6) · Weight-Sensitive Δ64 · Weights SC 20%/Mom 20%/Val 20%/Risk 40%",
      );

      // 2. Immediately switch active ticker to MSFT -> Saved state resets cleanly without waiting 2000ms
      const tickerGroup = within(sandbox).getByRole("group", {
        name: /Covered tickers/i,
      });
      fireEvent.click(within(tickerGroup).getByRole("button", { name: /MSFT/i }));
      expect(saveNoteBtn).toHaveTextContent("Save to Note");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "false");

      // 3. Save MSFT (unanimous BEARISH -100 under Risk-First) -> stored under MSFT without clobbering NVDA
      soundSpy.mockClear();
      fireEvent.click(saveNoteBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveNoteBtn).toHaveTextContent("Saved");
      expect(getTickerNote("MSFT")?.note).toBe(
        "[Desk Regime · Risk-First] MSFT · BEARISH (-100) · Unanimous across 4 regimes · Weights SC 20%/Mom 20%/Val 20%/Risk 40%",
      );
      expect(getTickerNote("NVDA")?.note).toContain("NVDA · MIXED (-6)");

      // 4. Switch preset to Equal Weight on MSFT -> resets feedback & updates saved note when clicked
      fireEvent.click(within(sandbox).getByRole("button", { name: "Equal Weight" }));
      expect(saveNoteBtn).toHaveTextContent("Save to Note");
      fireEvent.click(saveNoteBtn);
      expect(getTickerNote("MSFT")?.note).toBe(
        "[Desk Regime · Equal Weight] MSFT · BEARISH (-100) · Unanimous across 4 regimes · Weights SC 25%/Mom 25%/Val 25%/Risk 25%",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("agents-pin-ticker-btn toggles US ticker in pinned-tickers-store with aria-pressed, data-pinned, brushed-gold active styling, filled star, and tick audio", async () => {
    mockUsRegimeActionApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<AgentGallery />);
      const sandbox = await screen.findByTestId("desk-weighting-sandbox");
      const matrix = within(sandbox).getByTestId("agents-preset-comparison");

      const pinBtn = within(matrix).getByTestId("agents-pin-ticker-btn");
      expect(pinBtn).toHaveClass("al-print-hide", "print:hidden", "shrink-0");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
      expect(pinBtn.querySelector("svg")).toHaveAttribute("fill", "none");
      expect(readPinnedTickers()).toEqual([]);

      // Click to pin NVDA
      soundSpy.mockClear();
      fireEvent.click(pinBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual(["NVDA"]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      expect(pinBtn).toHaveTextContent("Pinned");
      expect(pinBtn.className).toContain("border-[var(--al-gold)]");
      expect(pinBtn.className).toContain("bg-[#fef9eb]");
      expect(pinBtn.className).toContain("text-[#7c5a00]");
      expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
      expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
      const pinnedStar = pinBtn.querySelector("svg");
      expect(pinnedStar).not.toBeNull();
      expect(pinnedStar).toHaveAttribute("fill", "currentColor");
      expect(pinnedStar?.getAttribute("class")).toContain("fill-current");

      // Click again to unpin NVDA
      soundSpy.mockClear();
      fireEvent.click(pinBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual([]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
      expect(pinBtn.querySelector("svg")).toHaveAttribute("fill", "none");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("agents-pin-ticker-btn syncs live across ticker switches and external pinned-tickers-store updates", async () => {
    mockUsRegimeActionApi();

    renderWithProviders(<AgentGallery />);
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const matrix = within(sandbox).getByTestId("agents-preset-comparison");
    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });
    const pinBtn = within(matrix).getByTestId("agents-pin-ticker-btn");

    // Pin NVDA via button
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn).toHaveTextContent("Pinned");

    // Switch to MSFT -> reflects unpinned state
    fireEvent.click(within(tickerGroup).getByRole("button", { name: /MSFT/i }));
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");

    // External store pin of MSFT live-syncs button immediately
    act(() => {
      togglePinnedTicker("MSFT");
    });
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");

    // Switch back to NVDA -> still pinned
    fireEvent.click(within(tickerGroup).getByRole("button", { name: /NVDA/i }));
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
  });

  it("supports HKEX tickers (0700.HK & 9988.HK) for both 1-click pinning (including 700.HK canonical sync) and saving regime notes", async () => {
    mockHkRegimeActionApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      // Pre-pin unpadded "700.HK" externally -> 0700.HK must detect as Pinned & unpin cleanly
      togglePinnedTicker("700.HK");

      renderWithProviders(<AgentGallery />);
      const sandbox = await screen.findByTestId("desk-weighting-sandbox");
      const matrix = within(sandbox).getByTestId("agents-preset-comparison");
      const pinBtn = within(matrix).getByTestId("agents-pin-ticker-btn");
      const saveNoteBtn = within(matrix).getByTestId("agents-save-regime-note-btn");

      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveTextContent("Pinned");

      // Unpin 0700.HK removes the canonical match cleanly
      soundSpy.mockClear();
      fireEvent.click(pinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual([]);
      expect(pinBtn).toHaveAttribute("data-pinned", "false");

      // Re-pin 0700.HK stores canonical "0700.HK"
      fireEvent.click(pinBtn);
      expect(readPinnedTickers()).toEqual(["0700.HK"]);
      expect(pinBtn).toHaveAttribute("data-pinned", "true");

      // Save 0700.HK Risk-First regime note
      fireEvent.click(within(sandbox).getByRole("button", { name: "Risk-First" }));
      soundSpy.mockClear();
      fireEvent.click(saveNoteBtn);
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(getTickerNote("0700.HK")?.note).toBe(
        "[Desk Regime · Risk-First] 0700.HK · MIXED (-6) · Weight-Sensitive Δ64 · Weights SC 20%/Mom 20%/Val 20%/Risk 40%",
      );

      // Switch to 9988.HK and pin it
      const tickerGroup = within(sandbox).getByRole("group", {
        name: /Covered tickers/i,
      });
      fireEvent.click(within(tickerGroup).getByRole("button", { name: /9988\.HK/i }));
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      fireEvent.click(pinBtn);
      expect(readPinnedTickers()).toEqual(["9988.HK", "0700.HK"]);
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces mobile-responsive flex-wrap grouping next to agents-sensitivity-badge and preserves zero .al-glass / backdrop-blur / useEffect setState", async () => {
    mockUsRegimeActionApi();

    const { container } = renderWithProviders(<AgentGallery />);
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const matrix = within(sandbox).getByTestId("agents-preset-comparison");

    const badge = within(matrix).getByTestId("agents-sensitivity-badge");
    const pinBtn = within(matrix).getByTestId("agents-pin-ticker-btn");
    const saveNoteBtn = within(matrix).getByTestId("agents-save-regime-note-btn");

    // Badge, Pin, and Save to Note share the same mobile-safe flex-wrap container
    expect(pinBtn.parentElement).toBe(badge.parentElement);
    expect(saveNoteBtn.parentElement).toBe(badge.parentElement);
    expect(badge.parentElement?.className).toContain("flex");
    expect(badge.parentElement?.className).toContain("min-w-0");
    expect(badge.parentElement?.className).toContain("max-w-full");
    expect(badge.parentElement?.className).toContain("flex-wrap");
    expect(badge.parentElement?.className).toContain("gap-1.5");

    expect(container.querySelector(".al-glass")).toBeNull();

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/AgentGallery.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toMatch(/useEffect\([\s\S]{0,400}\bset[A-Z]\w*\(/);
  });
});
