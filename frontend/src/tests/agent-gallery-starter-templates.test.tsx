/**
 * Cycle 168 Track 168B (147th Vitest suite — 18 tests):
 * - Pure unit tests (7): AGENT_MAKER_STARTER_TEMPLATES & filterCoveredSandboxTickers
 * - Component tests (11): AgentGallery 1-click Institutional Starter Templates
 *   and conditional Desk Weighting Sandbox `In Book (N)` filter pill.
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
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";
import type { PerformanceReport } from "@/lib/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/agents",
}));

vi.mock("@/lib/api", () => ({
  createAgentSkill: vi.fn(),
  deleteAgent: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  AGENT_MAKER_STARTER_TEMPLATES,
  AgentGallery,
  filterCoveredSandboxTickers,
} from "@/components/AgentGallery";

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

async function openSandboxTab() {
  fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));
  return screen.findByTestId("desk-weighting-sandbox");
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
    run_id: "run-168",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler demand supports rack shipments.",
    key_catalyst: "CoWoS allocation expansion",
    key_risk: "Export license tightening",
    confidence: 0.85,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-20T10:00:00Z",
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
    calibration: [],
    by_agent: [
      { key: "Supply Chain Analyst", n: 10, correct: 8, hit_rate: 0.8 },
      { key: "Momentum Analyst", n: 8, correct: 6, hit_rate: 0.75 },
      { key: "Value Analyst", n: 6, correct: 3, hit_rate: 0.5 },
      { key: "Risk Analyst", n: 4, correct: 2, hit_rate: 0.5 },
    ],
    by_source: [{ key: "analyst", n: 7, correct: 5, hit_rate: 5 / 7 }],
    by_market: [{ key: "us", n: 7, correct: 5, hit_rate: 5 / 7 }],
    equity_curve: [],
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

function mockUsSandboxApi() {
  vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeSignalCard({
        id: 16801,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        created_at: "2026-12-20T12:00:00Z",
      }),
      makeSignalCard({
        id: 16802,
        ticker: "NVDA",
        agent_id: 4,
        signal: "BEARISH",
        conviction: 3,
        created_at: "2026-12-20T12:01:00Z",
      }),
      makeSignalCard({
        id: 16803,
        ticker: "MSFT",
        agent_id: 3,
        signal: "BEARISH",
        conviction: 4,
        created_at: "2026-12-20T11:30:00Z",
      }),
      makeSignalCard({
        id: 16804,
        ticker: "LLY",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        created_at: "2026-12-20T11:15:00Z",
      }),
    ],
    total: 4,
    page: 1,
    page_size: 40,
  });
}

function mockHkSandboxApi() {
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
        id: 16821,
        ticker: "0700.HK",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        created_at: "2026-12-20T12:00:00Z",
      }),
      makeSignalCard({
        id: 16822,
        ticker: "9988.HK",
        agent_id: 4,
        signal: "BEARISH",
        conviction: 4,
        created_at: "2026-12-20T11:45:00Z",
      }),
      makeSignalCard({
        id: 16823,
        ticker: "1299.HK",
        agent_id: 3,
        signal: "NEUTRAL",
        conviction: 3,
        created_at: "2026-12-20T11:30:00Z",
      }),
    ],
    total: 3,
    page: 1,
    page_size: 40,
  });
}

beforeEach(() => {
  localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Pure Unit Tests (7) ───────────────────────────────────────────────────────

describe("AGENT_MAKER_STARTER_TEMPLATES & filterCoveredSandboxTickers (pure unit tests)", () => {
  it("exports 3 starter templates with unique IDs, names >= 3 chars, and instructions >= 40 chars", () => {
    expect(AGENT_MAKER_STARTER_TEMPLATES).toHaveLength(3);

    const ids = AGENT_MAKER_STARTER_TEMPLATES.map((tpl) => tpl.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toEqual(["hkex_southbound", "earnings_tone", "options_flow"]);

    for (const tpl of AGENT_MAKER_STARTER_TEMPLATES) {
      expect(tpl.label.trim().length).toBeGreaterThanOrEqual(3);
      expect(tpl.name.trim().length).toBeGreaterThanOrEqual(3);
      expect(tpl.description.trim().length).toBeGreaterThanOrEqual(10);
      expect(tpl.skillContent.trim().length).toBeGreaterThanOrEqual(40);
    }
  });

  it("includes institutional mandates for HKEX Southbound Flow, Earnings & Guidance Tone, and Options & Volatility Flow", () => {
    const [hkex, earnings, options] = AGENT_MAKER_STARTER_TEMPLATES;

    expect(hkex.label).toBe("HKEX Southbound Flow");
    expect(hkex.name).toBe("HKEX Southbound Flow Analyst");
    expect(hkex.skillContent).toContain("Stock Connect");
    expect(hkex.skillContent).toContain("HK$");

    expect(earnings.label).toBe("Earnings & Guidance Tone");
    expect(earnings.name).toBe("Earnings Guidance Tone Analyst");
    expect(earnings.skillContent).toContain("gross-margin guidance");

    expect(options.label).toBe("Options & Volatility Flow");
    expect(options.name).toBe("Options Volatility Analyst");
    expect(options.skillContent).toContain("implied volatility rank");
  });

  it("filterCoveredSandboxTickers returns all entries in original order when inBookOnly is false", () => {
    const entries = [
      { ticker: "NVDA", coveredCount: 4 },
      { ticker: "MSFT", coveredCount: 2 },
      { ticker: "LLY", coveredCount: 3 },
    ];
    const owned = new Set(["MSFT"]);

    const result = filterCoveredSandboxTickers(entries, owned, false);
    expect(result).toEqual(entries);
    expect(result).not.toBe(entries);
  });

  it("filterCoveredSandboxTickers keeps only held US tickers (case & whitespace tolerant) when inBookOnly is true", () => {
    const entries = [
      { ticker: "NVDA", id: 1 },
      { ticker: " msft ", id: 2 },
      { ticker: "LLY", id: 3 },
    ];
    const owned = new Set(["MSFT", "lly"]);

    const result = filterCoveredSandboxTickers(entries, owned, true);
    expect(result).toEqual([
      { ticker: " msft ", id: 2 },
      { ticker: "LLY", id: 3 },
    ]);
  });

  it("filterCoveredSandboxTickers normalizes HKEX tickers bidirectionally (700.HK ↔ 0700.HK & 009988.HK ↔ 9988.HK)", () => {
    const entries = [
      { ticker: "0700.HK", label: "Tencent padded" },
      { ticker: "700.HK", label: "Tencent unpadded" },
      { ticker: "9988.HK", label: "Alibaba" },
      { ticker: "1299.HK", label: "AIA" },
    ];

    const matchedFromUnpaddedOwned = filterCoveredSandboxTickers(
      entries,
      new Set(["700.HK", "009988.HK"]),
      true,
    );
    expect(matchedFromUnpaddedOwned.map((e) => e.label)).toEqual([
      "Tencent padded",
      "Tencent unpadded",
      "Alibaba",
    ]);

    const matchedFromPaddedOwned = filterCoveredSandboxTickers(
      [{ ticker: "700.HK" }, { ticker: "1299.HK" }],
      new Set(["0700.HK"]),
      true,
    );
    expect(matchedFromPaddedOwned).toEqual([{ ticker: "700.HK" }]);
  });

  it("filterCoveredSandboxTickers returns an empty array when inBookOnly is true and ownedNormalizedKeys is empty", () => {
    const entries = [{ ticker: "NVDA" }, { ticker: "0700.HK" }];
    expect(filterCoveredSandboxTickers(entries, new Set<string>(), true)).toEqual([]);
  });

  it("filterCoveredSandboxTickers is strictly pure and never mutates frozen input arrays", () => {
    const frozenEntries = Object.freeze([
      Object.freeze({ ticker: "NVDA", score: 21 }),
      Object.freeze({ ticker: "MSFT", score: -100 }),
      Object.freeze({ ticker: "0700.HK", score: 45 }),
    ]);
    const owned = new Set(["0700.HK"]);

    const allCopy = filterCoveredSandboxTickers(frozenEntries, owned, false);
    const filtered = filterCoveredSandboxTickers(frozenEntries, owned, true);

    expect(allCopy).toHaveLength(3);
    expect(allCopy).not.toBe(frozenEntries);
    expect(filtered).toEqual([{ ticker: "0700.HK", score: 45 }]);
    expect(frozenEntries.map((e) => e.ticker)).toEqual(["NVDA", "MSFT", "0700.HK"]);
  });
});

// ── Component Tests (11) ──────────────────────────────────────────────────────

describe("AgentGallery 1-click starter templates & sandbox In Book filter (component tests)", () => {
  it("renders agent-maker-templates strip directly above the Agent Maker form with Quick Templates label and 3 starter pills", async () => {
    mockUsSandboxApi();
    renderWithProviders(<AgentGallery />);

    const strip = await screen.findByTestId("agent-maker-templates");
    expect(strip).toHaveAttribute("role", "group");
    expect(strip).toHaveAttribute("aria-label", "Starter specialist templates");
    expect(within(strip).getByText("Quick Templates:")).toBeInTheDocument();
    expect(strip.nextElementSibling?.tagName).toBe("FORM");

    const buttons = within(strip).getAllByRole("button");
    expect(buttons).toHaveLength(3);

    for (const tpl of AGENT_MAKER_STARTER_TEMPLATES) {
      const btn = within(strip).getByTestId(`agent-template-${tpl.id}`);
      expect(btn).toHaveTextContent(tpl.label);
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-active", "false");
      expect(btn.className).not.toContain("bg-[#fef9eb]");
    }

    expect(screen.getByRole("button", { name: /create agent/i })).toBeDisabled();
  });

  it("clicking HKEX Southbound Flow template fills all 3 form fields, highlights active pill in brushed gold, enables Create agent, and plays tick", async () => {
    mockUsSandboxApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<AgentGallery />);

    const hkexTpl = AGENT_MAKER_STARTER_TEMPLATES[0];
    const hkexBtn = await screen.findByTestId("agent-template-hkex_southbound");
    const createBtn = screen.getByRole("button", { name: /create agent/i });
    expect(createBtn).toBeDisabled();

    soundSpy.mockClear();
    fireEvent.click(hkexBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(screen.getByLabelText("Agent name")).toHaveValue(hkexTpl.name);
    expect(screen.getByLabelText("Description")).toHaveValue(hkexTpl.description);
    expect(screen.getByLabelText("Agent instructions")).toHaveValue(
      hkexTpl.skillContent,
    );
    expect(createBtn).toBeEnabled();

    expect(hkexBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkexBtn).toHaveAttribute("data-active", "true");
    expect(hkexBtn.className).toContain("border-[var(--al-gold)]");
    expect(hkexBtn.className).toContain("bg-[#fef9eb]");
    expect(hkexBtn.className).toContain("text-[#7c5a00]");
    expect(hkexBtn.className).toContain("dark:bg-[#241d0c]");
    expect(hkexBtn.className).toContain("dark:text-[#f5d57a]");
  });

  it("clicking Earnings & Guidance Tone and Options & Volatility Flow templates updates inputs, moves brushed-gold highlight, and fires tick each time", async () => {
    mockUsSandboxApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<AgentGallery />);

    const [, earningsTpl, optionsTpl] = AGENT_MAKER_STARTER_TEMPLATES;
    const earningsBtn = await screen.findByTestId("agent-template-earnings_tone");
    const optionsBtn = screen.getByTestId("agent-template-options_flow");

    soundSpy.mockClear();
    fireEvent.click(earningsBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByLabelText("Agent name")).toHaveValue(earningsTpl.name);
    expect(screen.getByLabelText("Description")).toHaveValue(earningsTpl.description);
    expect(screen.getByLabelText("Agent instructions")).toHaveValue(
      earningsTpl.skillContent,
    );
    expect(earningsBtn).toHaveAttribute("aria-pressed", "true");
    expect(earningsBtn.className).toContain("bg-[#fef9eb]");
    expect(optionsBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: /create agent/i })).toBeEnabled();

    soundSpy.mockClear();
    fireEvent.click(optionsBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByLabelText("Agent name")).toHaveValue(optionsTpl.name);
    expect(screen.getByLabelText("Description")).toHaveValue(optionsTpl.description);
    expect(screen.getByLabelText("Agent instructions")).toHaveValue(
      optionsTpl.skillContent,
    );
    expect(optionsBtn).toHaveAttribute("aria-pressed", "true");
    expect(optionsBtn.className).toContain("bg-[#fef9eb]");
    expect(earningsBtn).toHaveAttribute("aria-pressed", "false");
    expect(earningsBtn.className).not.toContain("bg-[#fef9eb]");
    expect(screen.getByRole("button", { name: /create agent/i })).toBeEnabled();
  });

  it("cleanly un-highlights the active template pill when user edits Agent instructions after applying", async () => {
    mockUsSandboxApi();
    renderWithProviders(<AgentGallery />);

    const optionsBtn = await screen.findByTestId("agent-template-options_flow");
    fireEvent.click(optionsBtn);
    expect(optionsBtn).toHaveAttribute("aria-pressed", "true");
    expect(optionsBtn.className).toContain("bg-[#fef9eb]");

    const instructionsInput = screen.getByLabelText("Agent instructions");
    fireEvent.change(instructionsInput, {
      target: {
        value: `${AGENT_MAKER_STARTER_TEMPLATES[2].skillContent} Add 0DTE dealer gamma checks.`,
      },
    });

    expect(optionsBtn).toHaveAttribute("aria-pressed", "false");
    expect(optionsBtn).toHaveAttribute("data-active", "false");
    expect(optionsBtn.className).not.toContain("bg-[#fef9eb]");
    expect(screen.getByRole("button", { name: /create agent/i })).toBeEnabled();
  });

  it("submitting an applied starter template calls createAgentSkill with exact payload and resets active highlight on success", async () => {
    mockUsSandboxApi();
    const hkexTpl = AGENT_MAKER_STARTER_TEMPLATES[0];
    vi.mocked(api.createAgentSkill).mockResolvedValue({
      id: 168,
      name: hkexTpl.name,
      description: hkexTpl.description,
      is_builtin: false,
      created_at: "2026-12-24T00:00:00Z",
      updated_at: null,
    });

    renderWithProviders(<AgentGallery />);

    const hkexBtn = await screen.findByTestId("agent-template-hkex_southbound");
    fireEvent.click(hkexBtn);
    fireEvent.click(screen.getByRole("button", { name: /create agent/i }));

    await waitFor(() => {
      expect(api.createAgentSkill).toHaveBeenCalledWith({
        name: hkexTpl.name,
        description: hkexTpl.description,
        skill_name: `${hkexTpl.name} Skill`,
        skill_type: "domain",
        skill_content: hkexTpl.skillContent,
      });
    });

    await waitFor(() => {
      expect(screen.getByLabelText("Agent name")).toHaveValue("");
      expect(screen.getByLabelText("Description")).toHaveValue("");
      expect(screen.getByLabelText("Agent instructions")).toHaveValue("");
      expect(hkexBtn).toHaveAttribute("aria-pressed", "false");
    });
  });

  it("hides agent-sandbox-inbook-filter when 0 covered tickers are held in portfolio", async () => {
    mockUsSandboxApi();
    renderWithProviders(<AgentGallery />);

    const sandbox = await openSandboxTab();
    expect(
      within(sandbox).queryByTestId("agent-sandbox-inbook-filter"),
    ).not.toBeInTheDocument();

    // Holding an uncovered ticker still leaves 0 covered overlap -> filter remains hidden
    act(() => {
      upsertPortfolioHolding({ ticker: "AAPL", shares: 10, avgCost: 220 });
    });
    expect(
      within(sandbox).queryByTestId("agent-sandbox-inbook-filter"),
    ).not.toBeInTheDocument();
  });

  it("hides agent-sandbox-inbook-filter when all covered tickers are held in portfolio", async () => {
    mockUsSandboxApi();
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 8, avgCost: 410 });
    upsertPortfolioHolding({ ticker: "LLY", shares: 5, avgCost: 820 });

    renderWithProviders(<AgentGallery />);

    const sandbox = await openSandboxTab();
    expect(
      within(sandbox).queryByTestId("agent-sandbox-inbook-filter"),
    ).not.toBeInTheDocument();

    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });
    expect(within(tickerGroup).getAllByRole("button")).toHaveLength(3);
  });

  it("shows In Book (N) toggle pill on partial overlap, filters covered chips to held stocks, highlights brushed gold, and plays tick", async () => {
    mockUsSandboxApi();
    upsertPortfolioHolding({ ticker: "MSFT", shares: 12, avgCost: 420 });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<AgentGallery />);

    const sandbox = await openSandboxTab();
    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });
    const filterPill = within(tickerGroup).getByTestId(
      "agent-sandbox-inbook-filter",
    );

    expect(filterPill).toHaveTextContent("In Book (1)");
    expect(filterPill).toHaveAttribute("aria-pressed", "false");
    expect(filterPill).toHaveAttribute("data-active", "false");
    expect(filterPill.className).not.toContain("bg-[#fef9eb]");

    // All 3 covered tickers initially visible alongside filter pill
    expect(within(tickerGroup).getByRole("button", { name: /NVDA/i })).toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /MSFT/i })).toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /LLY/i })).toBeInTheDocument();

    // Activate In Book filter -> brushed gold + tick + only MSFT chip remains
    soundSpy.mockClear();
    fireEvent.click(filterPill);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(filterPill).toHaveAttribute("aria-pressed", "true");
    expect(filterPill).toHaveAttribute("data-active", "true");
    expect(filterPill.className).toContain("border-[var(--al-gold)]");
    expect(filterPill.className).toContain("bg-[#fef9eb]");
    expect(filterPill.className).toContain("text-[#7c5a00]");
    expect(filterPill.className).toContain("dark:bg-[#241d0c]");
    expect(filterPill.className).toContain("dark:text-[#f5d57a]");

    expect(within(tickerGroup).queryByRole("button", { name: /NVDA/i })).not.toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /MSFT/i })).toBeInTheDocument();
    expect(within(tickerGroup).queryByRole("button", { name: /LLY/i })).not.toBeInTheDocument();

    // Click again to disengage -> all 3 covered tickers return cleanly
    soundSpy.mockClear();
    fireEvent.click(filterPill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(filterPill).toHaveAttribute("aria-pressed", "false");
    expect(within(tickerGroup).getByRole("button", { name: /NVDA/i })).toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /LLY/i })).toBeInTheDocument();
  });

  it("shifts active sandbox ticker cleanly to the first visible held ticker when current ticker is filtered out (US & HKEX 700.HK ↔ 0700.HK)", async () => {
    // 1. US case: NVDA selected initially, only MSFT held -> toggling In Book shifts active ticker to MSFT
    mockUsSandboxApi();
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 400 });

    const usView = renderWithProviders(<AgentGallery />);
    const usSandbox = await openSandboxTab();

    expect(
      within(usSandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");

    fireEvent.click(within(usSandbox).getByTestId("agent-sandbox-inbook-filter"));

    expect(
      within(usSandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");
    expect(within(usSandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent(
      "BEARISH",
    );
    usView.unmount();

    // 2. HKEX case: select 1299.HK, hold unpadded "700.HK" -> toggling In Book (1) shifts cleanly to 0700.HK
    clearPortfolioState();
    upsertPortfolioHolding({ ticker: "700.HK", shares: 200, avgCost: 360 });
    mockHkSandboxApi();

    renderWithProviders(<AgentGallery />);
    const hkSandbox = await openSandboxTab();
    const hkTickerGroup = within(hkSandbox).getByRole("group", {
      name: /Covered tickers/i,
    });

    fireEvent.click(within(hkTickerGroup).getByRole("button", { name: /1299\.HK/i }));
    expect(
      within(hkSandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=1299.HK");

    const hkFilterPill = within(hkTickerGroup).getByTestId(
      "agent-sandbox-inbook-filter",
    );
    expect(hkFilterPill).toHaveTextContent("In Book (1)");
    fireEvent.click(hkFilterPill);

    expect(
      within(hkTickerGroup).queryByRole("button", { name: /1299\.HK/i }),
    ).not.toBeInTheDocument();
    expect(
      within(hkTickerGroup).getByRole("button", { name: /0700\.HK/i }),
    ).toBeInTheDocument();
    expect(
      within(hkSandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("auto-disengages In Book filter cleanly on portfolio clear with zero console warnings or useEffect setState", async () => {
    mockUsSandboxApi();
    upsertPortfolioHolding({ ticker: "MSFT", shares: 15, avgCost: 410 });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    renderWithProviders(<AgentGallery />);
    const sandbox = await openSandboxTab();
    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });

    fireEvent.click(
      within(tickerGroup).getByTestId("agent-sandbox-inbook-filter"),
    );
    expect(within(tickerGroup).queryByRole("button", { name: /NVDA/i })).not.toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /MSFT/i })).toBeInTheDocument();

    // Clearing portfolio auto-disengages the filter immediately via derived state -> all 3 chips reappear
    act(() => {
      clearPortfolioState();
    });

    await waitFor(() => {
      expect(
        within(tickerGroup).queryByTestId("agent-sandbox-inbook-filter"),
      ).not.toBeInTheDocument();
      expect(within(tickerGroup).getByRole("button", { name: /NVDA/i })).toBeInTheDocument();
      expect(within(tickerGroup).getByRole("button", { name: /MSFT/i })).toBeInTheDocument();
      expect(within(tickerGroup).getByRole("button", { name: /LLY/i })).toBeInTheDocument();
    });

    expect(errorSpy).not.toHaveBeenCalled();

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/AgentGallery.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/useEffect\([\s\S]{0,400}\bset[A-Z]\w*\(/);
  });

  it("enforces print:hidden + al-print-hide, mobile-safe flex-wrap, zero .al-glass / zero backdrop-blur, and zero .al-chip-btn on new pills", async () => {
    mockUsSandboxApi();
    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 135 });

    const { container } = renderWithProviders(<AgentGallery />);
    const templatesStrip = await screen.findByTestId("agent-maker-templates");

    // Print hiding & mobile-safe flex-wrap on templates strip
    expect(templatesStrip).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "gap-1.5",
    );

    // Zero .al-chip-btn, zero .al-glass, zero backdrop-blur on template pills (inactive & active states)
    const templatePills = AGENT_MAKER_STARTER_TEMPLATES.map((tpl) =>
      screen.getByTestId(`agent-template-${tpl.id}`),
    );
    for (const pill of templatePills) {
      expect(pill.className).not.toContain("al-chip-btn");
      expect(pill.className).not.toContain("al-glass");
      expect(pill.className).not.toContain("backdrop-blur");
    }

    fireEvent.click(templatePills[0]);
    expect(templatePills[0].className).not.toContain("al-chip-btn");
    expect(templatePills[0].className).not.toContain("al-glass");
    expect(templatePills[0].className).not.toContain("backdrop-blur");

    // Switch to Conviction Sandbox tab to verify In Book filter pill classes & surface guardrails
    const sandbox = await openSandboxTab();
    const inBookPill = within(sandbox).getByTestId(
      "agent-sandbox-inbook-filter",
    );

    expect(inBookPill).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "shrink-0",
    );
    expect(inBookPill.parentElement?.className).toContain("min-w-0");
    expect(inBookPill.parentElement?.className).toContain("max-w-full");
    expect(inBookPill.parentElement?.className).toContain("flex-wrap");

    expect(inBookPill.className).not.toContain("al-chip-btn");
    expect(inBookPill.className).not.toContain("al-glass");
    expect(inBookPill.className).not.toContain("backdrop-blur");

    fireEvent.click(inBookPill);
    expect(inBookPill.className).not.toContain("al-chip-btn");
    expect(inBookPill.className).not.toContain("al-glass");
    expect(inBookPill.className).not.toContain("backdrop-blur");

    expect(container.querySelector(".al-glass")).toBeNull();

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/AgentGallery.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
  });
});
