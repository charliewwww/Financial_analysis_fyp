/**
 * Unit & component tests for Cycle 198 — Track 198C (232nd Vitest Suite — 20 tests):
 * Clean 2-Tab Separation (`Analysts` | `Conviction Sandbox`) & Concise Copy Diet
 * for `/agents` (`frontend/src/components/AgentGallery.tsx`).
 *
 * Covers:
 * - Exported `AgentWorkspaceTab` type (`"analysts" | "sandbox"`), zero forbidden
 *   glass/blur tokens, zero `setState` in `useEffect`, and zero nested interactive controls.
 * - Sleek solid-opaque brushed-gold 2-tab bar (`data-testid="agents-workspace-tabs"`)
 *   right beneath the concise page header (`role="tablist"`, `aria-label="Analyst workspace sections"`,
 *   `al-print-hide print:hidden`, `min-w-0 max-w-full flex-wrap`).
 * - Default `Analysts` tab hiding the heavy Conviction Weighting Sandbox & 4-Regime
 *   Stress-Test Matrix for measurable initial visible word-count & control reduction.
 * - Clicking `Conviction Sandbox` mounting sandbox, ticker search, presets, 4-regime
 *   matrix, and Copy Desk Weights / Print controls with strict on-change `playDeskSound("tick")`.
 * - WAI-ARIA `ArrowRight` / `ArrowLeft` / `Home` / `End` keyboard nav with wrap-around & focus sync.
 * - Light & Dark solid brushed-gold active styling, custom weights / ticker / directory /
 *   Agent Maker draft persistence across tab switches, HKEX support, empty & loading states,
 *   zero duplicate checkmarks, zero duplicate DOM IDs, and mobile `390×844` overflow safety.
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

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
  type AgentWorkspaceTab,
} from "@/components/AgentGallery";

const BRUSHED_GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS_RE = new RegExp("\\bal-" + "glass\\b");
const FORBIDDEN_BLUR_RE = new RegExp("backdrop-" + "blur", "i");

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

const CUSTOM_AGENT: AgentSummary = {
  id: 91,
  name: "HKEX Southbound Flow Analyst",
  description: "Tracks Stock Connect inflows and short-interest shifts.",
  is_builtin: false,
  created_at: "2026-06-01T00:00:00Z",
  updated_at: null,
};

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-198c",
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
    created_at: "2026-12-20T12:00:00Z",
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
      calls: 12,
      scored: 10,
      pending: 2,
      correct: 7,
      directional_scored: 9,
      directional_correct: 7,
      neutral_scored: 1,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 0.7,
    directional_hit_rate: 7 / 9,
    directional_wilson_low: 0.45,
    directional_wilson_high: 0.94,
    coverage_rate: 0.9,
    wilson_low: 0.4,
    wilson_high: 0.9,
    p_value_vs_coin: 0.34,
    significant: false,
    avg_followed_return_pct: 1.92,
    median_followed_return_pct: 2.1,
    avg_excess_followed_pct: 0.71,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.65,
      momentum: 0.55,
      benchmark_avg_pct: 1.21,
    },
    brier_score: 0.18,
    information_coefficient: 0.31,
    calibration: [],
    by_agent: [
      { key: "Supply Chain Analyst", n: 10, correct: 9, hit_rate: 0.9 },
      { key: "Momentum Analyst", n: 8, correct: 6, hit_rate: 0.75 },
      { key: "Value Analyst", n: 6, correct: 3, hit_rate: 0.5 },
      { key: "Risk Analyst", n: 4, correct: 1, hit_rate: 0.25 },
    ],
    by_source: [{ key: "analyst", n: 10, correct: 7, hit_rate: 0.7 }],
    by_market: [{ key: "us", n: 10, correct: 7, hit_rate: 0.7 }],
    equity_curve: [],
    max_drawdown_pct: 1.2,
    sharpe: 1.74,
    turnover: 10,
    cost_per_correct_usd: 0.016,
    estimated_cost_usd: 0.11,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

function makeUsFourTickerSignals(): SignalCard[] {
  return [
    makeSignalCard({
      id: 19801,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.86,
      created_at: "2026-12-20T12:00:00Z",
    }),
    makeSignalCard({
      id: 19802,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 3,
      confidence: 0.8,
      created_at: "2026-12-20T12:01:00Z",
    }),
    makeSignalCard({
      id: 19803,
      ticker: "NVDA",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      confidence: 0.74,
      created_at: "2026-12-20T12:02:00Z",
    }),
    makeSignalCard({
      id: 19804,
      ticker: "NVDA",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      confidence: 0.78,
      created_at: "2026-12-20T12:03:00Z",
    }),
    makeSignalCard({
      id: 19805,
      ticker: "MSFT",
      agent_id: 3,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-20T11:45:00Z",
    }),
    makeSignalCard({
      id: 19806,
      ticker: "LLY",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-12-20T11:30:00Z",
    }),
    makeSignalCard({
      id: 19807,
      ticker: "AVGO",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-20T11:15:00Z",
    }),
  ];
}

function makeHkFourTickerSignals(): SignalCard[] {
  return [
    makeSignalCard({
      id: 19851,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-20T12:00:00Z",
    }),
    makeSignalCard({
      id: 19852,
      ticker: "9988.HK",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-20T11:50:00Z",
    }),
    makeSignalCard({
      id: 19853,
      ticker: "1299.HK",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: "2026-12-20T11:40:00Z",
    }),
    makeSignalCard({
      id: 19854,
      ticker: "0005.HK",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-12-20T11:30:00Z",
    }),
  ];
}

function mockDefaultUsApi(options?: {
  agents?: AgentSummary[];
  signals?: SignalCard[];
}) {
  vi.mocked(api.fetchAgents).mockResolvedValue(options?.agents ?? BUILTIN_AGENTS);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
  const items = options?.signals ?? makeUsFourTickerSignals();
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items,
    total: items.length,
    page: 1,
    page_size: 40,
  });
}

function renderAgentGallery() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <AgentGallery />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function countVisibleWords(root: HTMLElement): number {
  const clone = root.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('[data-testid="agents-print-masthead"], .hidden')
    .forEach((node) => node.remove());
  const text = (clone.textContent ?? "").trim();
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove("dark");
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("AgentGallery — Clean 2-Tab Separation & Copy Diet (Cycle 198C)", () => {
  it("1. exports AgentWorkspaceTab type and enforces zero glass/blur, zero useEffect setState, and zero nested Link+Button in source", () => {
    const validTabs: readonly AgentWorkspaceTab[] = ["analysts", "sandbox"];
    expect(validTabs).toEqual(["analysts", "sandbox"]);

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/AgentGallery.tsx"),
      "utf8",
    );
    expect(source).toMatch(
      /export type AgentWorkspaceTab\s*=\s*"analysts"\s*\|\s*"sandbox"/,
    );
    expect(source).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(source).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(source).not.toMatch(/useEffect\([\s\S]{0,400}\bset[A-Z]\w*\(/);
    expect(source).not.toMatch(/<Link[^>]*>\s*<Button\b/);
  });

  it("2. renders sleek solid-opaque brushed-gold 2-tab bar directly beneath the page header with WAI-ARIA tablist semantics", async () => {
    mockDefaultUsApi();
    const { container } = renderAgentGallery();

    const header = container.querySelector("header");
    expect(header).not.toBeNull();

    const tablist = await screen.findByTestId("agents-workspace-tabs");
    expect(tablist).toHaveAttribute("role", "tablist");
    expect(tablist).toHaveAttribute("aria-label", "Analyst workspace sections");
    expect(tablist).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    // Tab bar appears immediately after <header>
    expect(header?.nextElementSibling).toBe(tablist);

    const tabs = within(tablist).getAllByRole("tab");
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveAttribute("data-testid", "agents-tab-analysts");
    expect(tabs[0]).toHaveTextContent("Analysts");
    expect(tabs[1]).toHaveAttribute("data-testid", "agents-tab-sandbox");
    expect(tabs[1]).toHaveTextContent("Conviction Sandbox");
  });

  it("3. defaults to Analysts tab, keeping 4 core desks & Agent Maker front-and-center while hiding the heavy Sandbox and 4-Regime Matrix", async () => {
    mockDefaultUsApi();
    renderAgentGallery();

    const analystsTab = await screen.findByTestId("agents-tab-analysts");
    const sandboxTab = screen.getByTestId("agents-tab-sandbox");

    expect(analystsTab).toHaveAttribute("aria-selected", "true");
    expect(analystsTab).toHaveAttribute("tabIndex", "0");
    expect(analystsTab).toHaveAttribute("data-active", "true");
    expect(sandboxTab).toHaveAttribute("aria-selected", "false");
    expect(sandboxTab).toHaveAttribute("tabIndex", "-1");
    expect(sandboxTab).toHaveAttribute("data-active", "false");

    // Analysts panel is mounted with directory, 4 core desks, and Agent Maker
    const panel = screen.getByTestId("agents-tabpanel-analysts");
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", "agents-tab-analysts");
    expect(await screen.findByTestId("agent-directory-controls")).toBeInTheDocument();
    expect(screen.getByTestId("agent-cards-grid")).toBeInTheDocument();
    for (const id of [1, 2, 3, 4]) {
      expect(screen.getByTestId(`agent-card-${id}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId("agent-maker-templates")).toBeInTheDocument();

    // Heavy Sandbox & 4-Regime Matrix are completely unmounted on initial load
    expect(screen.queryByTestId("desk-weighting-sandbox")).not.toBeInTheDocument();
    expect(screen.queryByTestId("agents-preset-comparison")).not.toBeInTheDocument();
    expect(screen.queryByTestId("agents-tabpanel-sandbox")).not.toBeInTheDocument();
  });

  it("4. switches cleanly to Conviction Sandbox tab, mounting sandbox, ticker search, presets, 4-regime matrix, and export buttons while unmounting directory", async () => {
    mockDefaultUsApi();
    renderAgentGallery();

    await screen.findByTestId("agent-cards-grid");

    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));

    const sandboxTab = screen.getByTestId("agents-tab-sandbox");
    const analystsTab = screen.getByTestId("agents-tab-analysts");
    expect(sandboxTab).toHaveAttribute("aria-selected", "true");
    expect(sandboxTab).toHaveAttribute("tabIndex", "0");
    expect(analystsTab).toHaveAttribute("aria-selected", "false");
    expect(analystsTab).toHaveAttribute("tabIndex", "-1");

    const panel = screen.getByTestId("agents-tabpanel-sandbox");
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", "agents-tab-sandbox");

    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    expect(within(sandbox).getByTestId("agent-sandbox-search-input")).toBeInTheDocument();
    expect(within(sandbox).getByRole("button", { name: "Equal Weight" })).toBeInTheDocument();
    expect(within(sandbox).getByRole("button", { name: "Risk-First" })).toBeInTheDocument();
    expect(within(sandbox).getByRole("button", { name: "Accuracy-Weighted" })).toBeInTheDocument();
    expect(within(sandbox).getByTestId("agents-preset-comparison")).toBeInTheDocument();
    expect(within(sandbox).getByTestId("agents-copy-sandbox-btn")).toBeInTheDocument();
    expect(within(sandbox).getByTestId("agents-print-btn")).toBeInTheDocument();

    // Directory & Agent Maker unmount while viewing Sandbox
    expect(screen.queryByTestId("agent-cards-grid")).not.toBeInTheDocument();
    expect(screen.queryByTestId("agent-maker-templates")).not.toBeInTheDocument();
  });

  it("5. fires playDeskSound('tick') strictly on tab change and never when clicking an already-active tab", async () => {
    mockDefaultUsApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAgentGallery();
    const analystsTab = await screen.findByTestId("agents-tab-analysts");
    const sandboxTab = screen.getByTestId("agents-tab-sandbox");

    soundSpy.mockClear();

    // Clicking already-active Analysts tab -> silent
    fireEvent.click(analystsTab);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Conviction Sandbox -> exactly 1 tick
    fireEvent.click(sandboxTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Clicking already-active Conviction Sandbox tab -> silent
    soundSpy.mockClear();
    fireEvent.click(sandboxTab);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching back to Analysts -> exactly 1 tick
    fireEvent.click(analystsTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("6. supports WAI-ARIA ArrowRight, ArrowLeft, Home, and End keyboard navigation with wrap-around and focus sync", async () => {
    mockDefaultUsApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAgentGallery();
    const tablist = await screen.findByTestId("agents-workspace-tabs");
    const analystsTab = screen.getByTestId("agents-tab-analysts");
    const sandboxTab = screen.getByTestId("agents-tab-sandbox");

    analystsTab.focus();
    soundSpy.mockClear();

    // ArrowRight -> Conviction Sandbox
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(sandboxTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(sandboxTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // ArrowRight wraps -> Analysts
    soundSpy.mockClear();
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(analystsTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(analystsTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // ArrowLeft wraps -> Conviction Sandbox
    soundSpy.mockClear();
    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    expect(sandboxTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(sandboxTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // End while already on last tab -> stays silent and keeps focus
    soundSpy.mockClear();
    fireEvent.keyDown(tablist, { key: "End" });
    expect(sandboxTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(sandboxTab);
    expect(soundSpy).not.toHaveBeenCalled();

    // Home -> Analysts
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(analystsTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(analystsTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // End -> Conviction Sandbox
    soundSpy.mockClear();
    fireEvent.keyDown(tablist, { key: "End" });
    expect(sandboxTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(sandboxTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
  });

  it("7. applies solid high-contrast Light & Dark brushed-gold styling exclusively to the active tab (zero .al-chip-btn)", async () => {
    mockDefaultUsApi();
    renderAgentGallery();

    const analystsTab = await screen.findByTestId("agents-tab-analysts");
    const sandboxTab = screen.getByTestId("agents-tab-sandbox");

    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(analystsTab).toHaveClass(cls);
      expect(sandboxTab).not.toHaveClass(cls);
    }
    expect(analystsTab).not.toHaveClass("al-chip-btn");
    expect(sandboxTab).not.toHaveClass("al-chip-btn");

    // Toggle dark mode and switch tabs -> brushed-gold classes move cleanly
    document.documentElement.classList.add("dark");
    fireEvent.click(sandboxTab);

    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(sandboxTab).toHaveClass(cls);
      expect(analystsTab).not.toHaveClass(cls);
    }
  });

  it("8. achieves measurable visible word-count & interactive-control reduction on initial load compared to stacking the Sandbox", async () => {
    mockDefaultUsApi();
    const { container } = renderAgentGallery();

    // Wait for both agents and signals hydration on default Analysts tab
    await screen.findByTestId("agent-card-4");
    await screen.findByTestId("desk-stance-profile-supply_chain");

    const analystsVisibleWords = countVisibleWords(container);
    const analystsPanelControls = screen
      .getByTestId("agents-tabpanel-analysts")
      .querySelectorAll("button, a, input, textarea, select").length;

    // Switch to Conviction Sandbox tab and measure the heavy sandbox footprint it deferred
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    const sandboxSection = await screen.findByTestId("desk-weighting-sandbox");
    const sandboxWords = countVisibleWords(sandboxSection);
    const sandboxControls = sandboxSection.querySelectorAll(
      "button, a, input, textarea, select",
    ).length;

    const combinedStackedWords = analystsVisibleWords + sandboxWords;
    const wordReductionRatio = sandboxWords / combinedStackedWords;
    const combinedControls = analystsPanelControls + sandboxControls;
    const controlReductionRatio = sandboxControls / combinedControls;

    expect(sandboxWords).toBeGreaterThan(100);
    expect(wordReductionRatio).toBeGreaterThan(0.28);
    expect(controlReductionRatio).toBeGreaterThan(0.4);
  });

  it("9. enforces concise 4-8 word subtitles across header, Agent Maker, and Conviction Sandbox while removing verbose copy", async () => {
    mockDefaultUsApi();
    const { container } = renderAgentGallery();

    const headerSub = await screen.findByTestId("agents-header-subtitle");
    expect(headerSub).toHaveTextContent(
      "4 AI specialist desks and custom analyst prompts.",
    );
    expect(countWords(headerSub.textContent ?? "")).toBeLessThanOrEqual(8);

    const makerSub = screen.getByTestId("agents-maker-subtitle");
    expect(countWords(makerSub.textContent ?? "")).toBeGreaterThanOrEqual(4);
    expect(countWords(makerSub.textContent ?? "")).toBeLessThanOrEqual(8);

    expect(container.textContent).not.toContain(
      "Built-in specialist desks are seeded by the backend registry",
    );
    expect(container.textContent).not.toContain(
      "Create a custom skill-backed analyst lane",
    );

    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    const sandboxSub = await screen.findByTestId("agents-sandbox-subtitle");
    expect(countWords(sandboxSub.textContent ?? "")).toBeGreaterThanOrEqual(4);
    expect(countWords(sandboxSub.textContent ?? "")).toBeLessThanOrEqual(8);
    expect(container.textContent).not.toContain(
      "Re-weight live specialist stances to stress-test consensus shifts before acting",
    );
  });

  it("10. preserves custom slider weights, Custom mix state, and weighted score across tab switches", async () => {
    mockDefaultUsApi();
    renderAgentGallery();

    await screen.findByTestId("agent-cards-grid");
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");

    fireEvent.change(
      within(sandbox).getByRole("slider", { name: "Supply Chain weight" }),
      { target: { value: "1.75" } },
    );
    fireEvent.change(
      within(sandbox).getByRole("slider", { name: "Risk weight" }),
      { target: { value: "2" } },
    );

    expect(within(sandbox).getByTestId("sandbox-weight-supply_chain")).toHaveTextContent("1.75×");
    expect(within(sandbox).getByTestId("sandbox-weight-risk")).toHaveTextContent("2.00×");
    expect(within(sandbox).getByText("Custom mix")).toBeInTheDocument();
    const scoreBeforeSwitch = within(sandbox).getByTestId("sandbox-weighted-score").textContent;

    // Switch to Analysts, then return to Conviction Sandbox
    fireEvent.click(screen.getByTestId("agents-tab-analysts"));
    expect(screen.getByTestId("agent-cards-grid")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    const remountedSandbox = await screen.findByTestId("desk-weighting-sandbox");

    expect(within(remountedSandbox).getByTestId("sandbox-weight-supply_chain")).toHaveTextContent("1.75×");
    expect(within(remountedSandbox).getByTestId("sandbox-weight-risk")).toHaveTextContent("2.00×");
    expect(within(remountedSandbox).getByText("Custom mix")).toBeInTheDocument();
    expect(within(remountedSandbox).getByTestId("sandbox-weighted-score").textContent).toBe(
      scoreBeforeSwitch,
    );
  });

  it("11. preserves selected covered ticker, ticker search query, and In Book filter state across tab switches", async () => {
    mockDefaultUsApi();
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 420 });
    upsertPortfolioHolding({ ticker: "AVGO", shares: 6, avgCost: 175 });

    renderAgentGallery();
    await screen.findByTestId("agent-cards-grid");

    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");

    fireEvent.click(within(sandbox).getByTestId("agent-sandbox-inbook-filter"));
    fireEvent.change(within(sandbox).getByTestId("agent-sandbox-search-input"), {
      target: { value: "ms" },
    });
    expect(
      within(sandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");

    // Round-trip via Analysts tab
    fireEvent.click(screen.getByTestId("agents-tab-analysts"));
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));

    const restored = await screen.findByTestId("desk-weighting-sandbox");
    expect(within(restored).getByTestId("agent-sandbox-inbook-filter")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(restored).getByTestId("agent-sandbox-search-input")).toHaveValue("ms");
    expect(
      within(restored).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");
  });

  it("12. preserves Specialist Directory filter, sort lens, and expanded Playbook drawer across tab switches", async () => {
    mockDefaultUsApi({ agents: [...BUILTIN_AGENTS, CUSTOM_AGENT] });
    renderAgentGallery();

    await screen.findByText("90.0% hit");
    fireEvent.click(screen.getByTestId("agent-sort-hit_rate"));
    fireEvent.click(screen.getByTestId("agent-filter-builtin"));
    fireEvent.click(
      screen.getByRole("button", { name: /View Supply Chain Analyst playbook/i }),
    );
    expect(screen.getByTestId("agent-playbook-1")).toBeInTheDocument();

    // Round-trip via Conviction Sandbox tab
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    await screen.findByTestId("desk-weighting-sandbox");
    fireEvent.click(screen.getByTestId("agents-tab-analysts"));

    expect(screen.getByTestId("agent-sort-hit_rate")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("agent-filter-builtin")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("agent-playbook-1")).toBeInTheDocument();
  });

  it("13. preserves Agent Maker starter template draft inputs across tab switches and submits cleanly", async () => {
    const hkexTpl = AGENT_MAKER_STARTER_TEMPLATES[0];
    mockDefaultUsApi();
    vi.mocked(api.createAgentSkill).mockResolvedValue({
      id: 198,
      name: hkexTpl.name,
      description: hkexTpl.description,
      is_builtin: false,
      created_at: "2026-12-25T00:00:00Z",
      updated_at: null,
    });

    renderAgentGallery();
    const tplBtn = await screen.findByTestId("agent-template-hkex_southbound");
    fireEvent.click(tplBtn);

    // Switch to Sandbox and back to Analysts
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    await screen.findByTestId("desk-weighting-sandbox");
    fireEvent.click(screen.getByTestId("agents-tab-analysts"));

    expect(screen.getByLabelText("Agent name")).toHaveValue(hkexTpl.name);
    expect(screen.getByLabelText("Description")).toHaveValue(hkexTpl.description);
    expect(screen.getByLabelText("Agent instructions")).toHaveValue(hkexTpl.skillContent);
    expect(screen.getByTestId("agent-template-hkex_southbound")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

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
  });

  it("14. executes preset weights and 4-Regime Stress-Test Matrix interactions accurately inside Conviction Sandbox tab", async () => {
    mockDefaultUsApi();
    renderAgentGallery();

    fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const matrix = within(sandbox).getByTestId("agents-preset-comparison");

    expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent("+21");
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent("BULLISH");
    expect(within(matrix).getByTestId("agents-sensitivity-badge")).toHaveTextContent(
      "Weight-Sensitive · Δ64",
    );

    fireEvent.click(within(matrix).getByTestId("agents-regime-row-risk_first"));
    expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent("-6");
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent("MIXED");

    fireEvent.click(within(sandbox).getByRole("button", { name: "Accuracy-Weighted" }));
    expect(within(sandbox).getByTestId("sandbox-weighted-score")).toHaveTextContent("+58");
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent("BULLISH");
  });

  it("15. supports HKEX covered tickers and shorthand search cleanly inside Conviction Sandbox tab", async () => {
    localStorage.setItem("marketpulse-market", "hk");
    mockDefaultUsApi({ signals: makeHkFourTickerSignals() });

    renderAgentGallery();
    fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));

    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const searchInput = within(sandbox).getByTestId("agent-sandbox-search-input");
    expect(searchInput).toHaveAttribute("placeholder", "Filter ticker, 700…");

    fireEvent.change(searchInput, { target: { value: "700" } });
    const tickerGroup = within(sandbox).getByRole("group", { name: /Covered tickers/i });
    expect(within(tickerGroup).getByRole("button", { name: /0700\.HK/i })).toBeInTheDocument();
    expect(within(tickerGroup).queryByRole("button", { name: /9988\.HK/i })).not.toBeInTheDocument();
    expect(
      within(sandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("16. renders crisp loading skeleton and concise empty state on Conviction Sandbox tab when signals are loading or empty", async () => {
    // 1. Pending signals -> loading skeleton on Sandbox tab
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockReturnValue(new Promise(() => {}));

    const loadingView = renderAgentGallery();
    fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));
    expect(screen.getByTestId("agents-sandbox-loading")).toBeInTheDocument();
    loadingView.unmount();

    // 2. Empty signals -> concise empty state with Decision Desk CTA
    mockDefaultUsApi({ signals: [] });
    renderAgentGallery();
    fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));

    const empty = await screen.findByTestId("agents-sandbox-empty");
    expect(empty).toHaveTextContent("No live signals to weight.");
    expect(empty).toHaveTextContent("Run the board to test weights.");
    expect(
      within(empty).getByRole("link", { name: /Open Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers");
    expect(screen.queryByTestId("desk-weighting-sandbox")).not.toBeInTheDocument();
  });

  it("17. keeps print masthead reactive across tabs, hides 2-tab bar in print, and invokes window.print() from Sandbox", async () => {
    mockDefaultUsApi();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    renderAgentGallery();
    const masthead = await screen.findByTestId("agents-print-masthead");
    const tablist = screen.getByTestId("agents-workspace-tabs");

    expect(tablist).toHaveClass("al-print-hide", "print:hidden");
    expect(masthead.tagName).toBe("SECTION");
    expect(masthead).toHaveClass("al-print-block", "hidden", "print:block");
    expect(masthead).toHaveTextContent("Preset: Equal Weight");

    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");

    fireEvent.click(within(sandbox).getByRole("button", { name: "Risk-First" }));
    expect(masthead).toHaveTextContent("Preset: Risk-First");

    fireEvent.click(within(sandbox).getByTestId("agents-print-btn"));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("18. renders zero duplicate checkmarks on Save Weights, Save to Note, and Copy Desk Weights", async () => {
    mockDefaultUsApi();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      renderAgentGallery();
      fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));
      const sandbox = await screen.findByTestId("desk-weighting-sandbox");

      const saveWeightsBtn = within(sandbox).getByTestId("agents-save-weights-btn");
      const saveNoteBtn = within(sandbox).getByTestId("agents-save-regime-note-btn");
      const copyBtn = within(sandbox).getByTestId("agents-copy-sandbox-btn");

      fireEvent.click(saveWeightsBtn);
      fireEvent.click(saveNoteBtn);
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      // Save Weights & Save to Note use SVG <Check /> with ZERO literal "✓"
      for (const btn of [saveWeightsBtn, saveNoteBtn]) {
        expect(btn.querySelectorAll("svg")).toHaveLength(1);
        expect(btn.textContent ?? "").not.toMatch(/[✓✔☑]/);
      }

      // Copy Desk Weights uses single literal "✓" with ZERO SVG icon alongside it
      const copyCheckChars = (copyBtn.textContent ?? "").match(/[✓✔☑]/g) ?? [];
      expect(copyCheckChars).toHaveLength(1);
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(0);
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("19. guarantees zero nested interactive controls, zero duplicate DOM IDs, and valid ARIA tabpanel linkage across both tabs", async () => {
    mockDefaultUsApi({ agents: [...BUILTIN_AGENTS, CUSTOM_AGENT] });
    const { container } = renderAgentGallery();

    await screen.findByTestId("agent-cards-grid");

    const assertDomHygiene = () => {
      // Zero nested interactive controls (e.g., no <button> inside <a> or <a> inside <button>)
      const interactiveSelector = "a, button, input, textarea, select";
      const interactives = Array.from(container.querySelectorAll(interactiveSelector));
      expect(interactives.length).toBeGreaterThan(0);
      for (const el of interactives) {
        expect(el.querySelector(interactiveSelector)).toBeNull();
      }

      // Zero duplicate DOM IDs
      const ids = Array.from(container.querySelectorAll("[id]")).map((el) => el.id);
      expect(new Set(ids).size).toBe(ids.length);
    };

    // Check Analysts tab (including Test on ticker link)
    const testOnTickerLink = screen.getByRole("link", { name: /Test on ticker/i });
    expect(testOnTickerLink).toHaveAttribute("href", "/tickers");
    expect(testOnTickerLink.querySelector("button")).toBeNull();
    assertDomHygiene();

    const analystsTab = screen.getByTestId("agents-tab-analysts");
    const analystsPanel = screen.getByTestId("agents-tabpanel-analysts");
    expect(analystsTab).toHaveAttribute("aria-controls", analystsPanel.id);
    expect(analystsPanel).toHaveAttribute("aria-labelledby", analystsTab.id);

    // Switch to Conviction Sandbox tab and re-verify
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    await screen.findByTestId("desk-weighting-sandbox");
    assertDomHygiene();

    const sandboxTab = screen.getByTestId("agents-tab-sandbox");
    const sandboxPanel = screen.getByTestId("agents-tabpanel-sandbox");
    expect(sandboxTab).toHaveAttribute("aria-controls", sandboxPanel.id);
    expect(sandboxPanel).toHaveAttribute("aria-labelledby", sandboxTab.id);
  });

  it("20. enforces mobile 390x844 min-w-0 max-w-full flex-wrap overflow safety and solid surfaces across both tabs", async () => {
    mockDefaultUsApi({ agents: [...BUILTIN_AGENTS, CUSTOM_AGENT] });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 135 });

    const { container } = renderAgentGallery();

    const assertZeroGlassOrBlur = () => {
      const nodes = [container, ...Array.from(container.querySelectorAll("*"))];
      for (const node of nodes) {
        const cls = node.getAttribute("class") ?? "";
        expect(cls).not.toMatch(FORBIDDEN_GLASS_RE);
        expect(cls).not.toMatch(FORBIDDEN_BLUR_RE);
      }
    };

    const tablist = await screen.findByTestId("agents-workspace-tabs");
    const analystsTab = screen.getByTestId("agents-tab-analysts");
    const sandboxTab = screen.getByTestId("agents-tab-sandbox");
    const analystsPanel = screen.getByTestId("agents-tabpanel-analysts");

    expect(tablist).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(analystsTab).toHaveClass("min-w-0", "max-w-full", "shrink-0");
    expect(sandboxTab).toHaveClass("min-w-0", "max-w-full", "shrink-0");
    expect(analystsPanel).toHaveClass("min-w-0", "max-w-full");
    expect(await screen.findByTestId("agent-directory-controls")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("agent-maker-templates")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    assertZeroGlassOrBlur();

    // Switch to Conviction Sandbox tab and verify mobile stacking & wrapping safety
    fireEvent.click(sandboxTab);
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const sandboxPanel = screen.getByTestId("agents-tabpanel-sandbox");
    expect(sandboxPanel).toHaveClass("min-w-0", "max-w-full");
    expect(sandbox).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");
    expect(within(sandbox).getByTestId("agent-sandbox-ticker-controls")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-col",
      "sm:flex-row",
      "sm:flex-wrap",
    );
    expect(within(sandbox).getByTestId("agents-preset-comparison")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    assertZeroGlassOrBlur();
  });
});
