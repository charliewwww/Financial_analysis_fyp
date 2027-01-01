/**
 * Unit tests for Cycle 11B:
 * - CommandPalette: Instant Head-to-Head Pair Compare parsing & navigation
 *   (NVDA vs MSFT, 0700.HK vs 9988.HK, compare NVDA LLY, NVDA / AMD), live
 *   directional signal pills for both legs, single-ticker compare shortcuts,
 *   idle featured compare quick action, and market sync on Enter/click.
 * - AgentGallery: Cycle 10 P1 & P2 defect fixes —
 *   P1: non-zero weighted average conviction inside SignalCompassGauge on MIXED
 *       verdict (never Conv 0/5), with needle driven by weighted score posture.
 *   P2: items-start on the 2-column specialist cards grid to prevent sibling
 *       whitespace stretching on Playbook expand + transition-shadow on chips.
 */

import { readFileSync } from "node:fs";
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
import {
  isGuidedDemoActive,
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
} from "@/lib/demo-workspace-seed";
import { getDisciplineHistory } from "@/lib/discipline-streak-store";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import { readTradeJournal } from "@/lib/trade-journal-store";
import type { AgentSummary, SignalCard } from "@/types/api";
import type { PerformanceReport } from "@/lib/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/agents",
}));

vi.mock("@/lib/api", () => ({
  createAgentSkill: vi.fn(),
  deleteAgent: vi.fn(),
  fetchAgents: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchReports: vi.fn(),
  fetchSignals: vi.fn(),
  resolveOutcomes: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  CommandPalette,
  defaultComparePeer,
  parsePairCompareQuery,
  resolveBilingualTickerAlias,
} from "@/components/CommandPalette";
import { KeyboardShortcutsModal } from "@/components/KeyboardShortcutsModal";
import { AgentGallery } from "@/components/AgentGallery";

function MarketObserver() {
  const { market } = useMarket();
  return <span data-testid="active-market">{market}</span>;
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <MarketObserver />
        {ui}
      </MarketProvider>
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
    confidence: 0.85,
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

function makePerformanceReport(): PerformanceReport {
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
      { key: "Supply Chain Analyst", n: 10, correct: 9, hit_rate: 0.9 },
      { key: "Momentum Analyst", n: 8, correct: 6, hit_rate: 0.75 },
      { key: "Value Analyst", n: 6, correct: 3, hit_rate: 0.5 },
      { key: "Risk Analyst", n: 4, correct: 1, hit_rate: 0.25 },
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
  };
}

beforeEach(() => {
  localStorage.clear();
  resetGuidedDemoWorkspace();
});

afterEach(() => {
  cleanup();
  resetGuidedDemoWorkspace();
  vi.clearAllMocks();
});

// ── Pure Pair Compare Helpers ────────────────────────────────────────────────

describe("parsePairCompareQuery & defaultComparePeer", () => {
  it("recognizes natural US, HKEX, slash, and compare-prefixed pair queries", () => {
    expect(parsePairCompareQuery("NVDA vs MSFT")).toEqual({ left: "NVDA", right: "MSFT" });
    expect(parsePairCompareQuery("nvda vs. msft")).toEqual({ left: "NVDA", right: "MSFT" });
    expect(parsePairCompareQuery("NVDA v MSFT")).toEqual({ left: "NVDA", right: "MSFT" });
    expect(parsePairCompareQuery("NVDA vs 0700.HK")).toEqual({ left: "NVDA", right: "0700.HK" });
    expect(parsePairCompareQuery("0700.HK vs 9988.HK")).toEqual({
      left: "0700.HK",
      right: "9988.HK",
    });
    expect(parsePairCompareQuery("NVDA / AMD")).toEqual({ left: "NVDA", right: "AMD" });
    expect(parsePairCompareQuery("NVDA/MSFT")).toEqual({ left: "NVDA", right: "MSFT" });
    expect(parsePairCompareQuery("compare NVDA LLY")).toEqual({ left: "NVDA", right: "LLY" });
    expect(parsePairCompareQuery("compare NVDA vs MSFT")).toEqual({
      left: "NVDA",
      right: "MSFT",
    });
  });

  it("rejects identical tickers, invalid patterns, incomplete phrases, and normal commands", () => {
    expect(parsePairCompareQuery("NVDA vs NVDA")).toBeNull();
    expect(parsePairCompareQuery("NVDA vs TOOLONGTICKER")).toBeNull();
    expect(parsePairCompareQuery("NVDA vs 0700.HKEX")).toBeNull();
    expect(parsePairCompareQuery("compare NVDA vs")).toBeNull();
    expect(parsePairCompareQuery("switch theme")).toBeNull();
    expect(parsePairCompareQuery("open watchlist")).toBeNull();
  });

  it("picks smart market-aware default peers", () => {
    expect(defaultComparePeer("NVDA")).toBe("MSFT");
    expect(defaultComparePeer("LLY")).toBe("NVDA");
    expect(defaultComparePeer("AVGO")).toBe("NVDA");
    expect(defaultComparePeer("0700.HK")).toBe("9988.HK");
    expect(defaultComparePeer("1299.HK")).toBe("0700.HK");
  });
});

// ── CommandPalette Pair Compare Integration ──────────────────────────────────

describe("CommandPalette instant head-to-head pair compare", () => {
  it("parses pair queries, renders live signal pills for both legs, updates market on Enter, and offers single-ticker compare shortcuts", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 101, ticker: "NVDA", signal: "BULLISH", conviction: 4, confidence: 0.88 }),
        makeSignalCard({ id: 102, ticker: "MSFT", signal: "BEARISH", conviction: 3, confidence: 0.76 }),
        makeSignalCard({ id: 103, ticker: "0700.HK", signal: "BULLISH", conviction: 4, confidence: 0.82 }),
        makeSignalCard({ id: 104, ticker: "9988.HK", signal: "NEUTRAL", conviction: 3, confidence: 0.71 }),
        makeSignalCard({ id: 105, ticker: "LLY", signal: "BULLISH", conviction: 5, confidence: 0.9 }),
      ],
      total: 5,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Updated placeholder & featured idle Quick Action
    expect(input).toHaveAttribute(
      "placeholder",
      "Jump to workspace, ticker (NVDA, 0700.HK), or pair (NVDA vs MSFT)…",
    );
    const featuredCompare = within(dialog).getByRole("option", {
      name: /Head-to-Head Compare \(NVDA vs 0700\.HK\)/i,
    });
    expect(featuredCompare).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=0700.HK");

    // Wait for live signal snapshots to hydrate
    await waitFor(() => {
      expect(within(featuredCompare).getByTestId("cmd-pair-signal-NVDA")).toHaveTextContent(
        /NVDA BULLISH/i,
      );
      expect(within(featuredCompare).getByTestId("cmd-pair-signal-0700.HK")).toHaveTextContent(
        /0700\.HK BULLISH/i,
      );
    });

    // 1. "NVDA vs MSFT" -> highlighted top-priority pair link with BOTH live directional pills
    fireEvent.change(input, { target: { value: "NVDA vs MSFT" } });
    const nvdaMsft = within(dialog).getByRole("option", {
      name: /Compare NVDA vs MSFT on Decision Desk →/i,
    });
    expect(nvdaMsft).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");
    expect(nvdaMsft).toHaveAttribute("aria-selected", "true");
    expect(nvdaMsft).toHaveTextContent("Side-by-side 4-desk consensus, compass & catalysts");
    expect(within(nvdaMsft).getByText("Compare")).toBeInTheDocument();
    expect(within(nvdaMsft).getByTestId("cmd-pair-signal-NVDA")).toHaveTextContent(
      "NVDA BULLISH",
    );
    expect(within(nvdaMsft).getByTestId("cmd-pair-signal-MSFT")).toHaveTextContent(
      "MSFT BEARISH",
    );

    // 2. "compare NVDA LLY"
    fireEvent.change(input, { target: { value: "compare NVDA LLY" } });
    const nvdaLly = within(dialog).getByRole("option", {
      name: /Compare NVDA vs LLY on Decision Desk →/i,
    });
    expect(nvdaLly).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=LLY");

    // 3. "NVDA / AMD"
    fireEvent.change(input, { target: { value: "NVDA / AMD" } });
    const nvdaAmd = within(dialog).getByRole("option", {
      name: /Compare NVDA vs AMD on Decision Desk →/i,
    });
    expect(nvdaAmd).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=AMD");

    // 4. Single-ticker shortcut when typing "LLY" -> Compare LLY vs NVDA → directly below LLY
    fireEvent.change(input, { target: { value: "LLY" } });
    const llyOptions = within(dialog).getAllByRole("option");
    expect(llyOptions[0]).toHaveAttribute("href", "/tickers?ticker=LLY");
    expect(llyOptions[1]).toHaveTextContent("Compare LLY vs NVDA →");
    expect(llyOptions[1]).toHaveAttribute("href", "/tickers?ticker=LLY&compare=NVDA");

    // 5. "0700.HK vs 9988.HK" -> exact href + pressing Enter syncs market to HK
    fireEvent.change(input, { target: { value: "0700.HK vs 9988.HK" } });
    const hkPair = within(dialog).getByRole("option", {
      name: /Compare 0700\.HK vs 9988\.HK on Decision Desk →/i,
    });
    expect(hkPair).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=9988.HK");
    expect(within(hkPair).getByTestId("cmd-pair-signal-0700.HK")).toHaveTextContent(
      "0700.HK BULLISH",
    );
    expect(within(hkPair).getByTestId("cmd-pair-signal-9988.HK")).toHaveTextContent(
      "9988.HK NEUTRAL",
    );

    expect(screen.getByTestId("active-market")).toHaveTextContent("us");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("active-market")).toHaveTextContent("hk");
    expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();
  });

  it("matches bilingual HKEX/US company aliases (騰訊, tencent, 阿里, hsbc, 滙豐, smic, nvidia, broadcom), switches market to hk, and surfaces Plans & Proof + Local Ollama & Model Settings", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 301, ticker: "NVDA", signal: "BULLISH", conviction: 4, confidence: 0.88 }),
        makeSignalCard({ id: 302, ticker: "0700.HK", signal: "BULLISH", conviction: 4, confidence: 0.85 }),
        makeSignalCard({ id: 303, ticker: "9988.HK", signal: "NEUTRAL", conviction: 3, confidence: 0.74 }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    // Bilingual helper resolves Chinese & English aliases + bilingual pair queries
    expect(resolveBilingualTickerAlias("騰訊")?.symbol).toBe("0700.HK");
    expect(resolveBilingualTickerAlias("tencent")?.symbol).toBe("0700.HK");
    expect(resolveBilingualTickerAlias("阿里")?.symbol).toBe("9988.HK");
    expect(resolveBilingualTickerAlias("滙豐")?.symbol).toBe("0005.HK");
    expect(resolveBilingualTickerAlias("smic")?.symbol).toBe("0981.HK");
    expect(resolveBilingualTickerAlias("broadcom")?.symbol).toBe("AVGO");
    expect(parsePairCompareQuery("騰訊 vs 阿里")).toEqual({
      left: "0700.HK",
      right: "9988.HK",
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Solid-surface opaque panel rule (no backdrop-blur or al-glass on dialog itself)
    expect(dialog.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(dialog.className).not.toContain("backdrop-blur");
    expect(dialog.className).not.toContain("al-glass");

    // 1. Typing "騰訊" matches 0700.HK (Tencent 騰訊) with live signal pill and /tickers?ticker=0700.HK
    fireEvent.change(input, { target: { value: "騰訊" } });
    const tencentByZh = within(dialog).getAllByRole("option")[0];
    expect(tencentByZh).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(tencentByZh).toHaveTextContent("0700.HK");
    expect(tencentByZh).toHaveTextContent("Tencent 騰訊");
    await waitFor(() => {
      expect(within(tencentByZh).getByTestId("cmd-ticker-signal-0700.HK")).toHaveTextContent(
        /BULLISH/i,
      );
    });

    // 2. Typing "阿里" surfaces 9988.HK · Alibaba 阿里巴巴
    fireEvent.change(input, { target: { value: "阿里" } });
    const aliOpt = within(dialog).getAllByRole("option")[0];
    expect(aliOpt).toHaveAttribute("href", "/tickers?ticker=9988.HK");
    expect(aliOpt).toHaveTextContent("Alibaba 阿里巴巴");

    // 3. Typing "hsbc" / "滙豐" / "smic" / "中芯" / "港交所" / "小米" / "比亞迪" / "中移動" / "nvidia" / "broadcom"
    const bilingualChecks: Array<[string, string, string]> = [
      ["hsbc", "/tickers?ticker=0005.HK", "HSBC 滙豐"],
      ["滙豐", "/tickers?ticker=0005.HK", "HSBC 滙豐"],
      ["smic", "/tickers?ticker=0981.HK", "SMIC 中芯國際"],
      ["中芯", "/tickers?ticker=0981.HK", "SMIC 中芯國際"],
      ["港交所", "/tickers?ticker=0388.HK", "HKEX 港交所"],
      ["小米", "/tickers?ticker=1810.HK", "Xiaomi 小米"],
      ["比亞迪", "/tickers?ticker=1211.HK", "BYD 比亞迪"],
      ["中移動", "/tickers?ticker=0941.HK", "China Mobile 中移動"],
      ["nvidia", "/tickers?ticker=NVDA", "NVIDIA"],
      ["broadcom", "/tickers?ticker=AVGO", "Broadcom"],
    ];
    for (const [term, expectedHref, expectedName] of bilingualChecks) {
      fireEvent.change(input, { target: { value: term } });
      const topOpt = within(dialog).getAllByRole("option")[0];
      expect(topOpt).toHaveAttribute("href", expectedHref);
      expect(topOpt).toHaveTextContent(expectedName);
    }

    // 4. Typing "plans" surfaces Plans & Proof (/plans) as top selected option
    fireEvent.change(input, { target: { value: "plans" } });
    const plansOpt = within(dialog).getByRole("option", { name: /Plans & Proof/i });
    expect(plansOpt).toHaveAttribute("href", "/plans");
    expect(plansOpt).toHaveAttribute("aria-selected", "true");
    expect(within(dialog).queryByText(/Analyze PLANS/i)).not.toBeInTheDocument();

    // 5. Typing "ollama" surfaces Local Ollama & Model Settings (/settings) cleanly
    fireEvent.change(input, { target: { value: "ollama" } });
    const ollamaOpt = within(dialog).getByRole("option", {
      name: /Local Ollama & Model Settings/i,
    });
    expect(ollamaOpt).toHaveAttribute("href", "/settings");
    expect(within(dialog).getAllByRole("option")[0]).toBe(ollamaOpt);
    expect(within(dialog).queryByText(/Analyze OLLAMA/i)).not.toBeInTheDocument();

    // 6. Typing "tencent" selects 0700.HK and pressing Enter switches market to hk
    fireEvent.change(input, { target: { value: "tencent" } });
    const tencentByEn = within(dialog).getAllByRole("option")[0];
    expect(tencentByEn).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(tencentByEn).toHaveTextContent("Tencent 騰訊");
    expect(screen.getByTestId("active-market")).toHaveTextContent("us");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("active-market")).toHaveTextContent("hk");
    expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();
  });

  it("matches bilingual English & Traditional Chinese power-user workflow shortcuts without cluttering the empty query", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Empty-query state stays uncluttered (Workflows group appears on keyword match)
    expect(within(dialog).queryByRole("group", { name: "Workflows" })).not.toBeInTheDocument();

    const workflowQueries: Array<[string, string, string]> = [
      // Trade Journal · 交易日記 -> /profile#trade-journal
      ["journal", "Trade Journal · 交易日記", "/profile#trade-journal"],
      ["trade journal", "Trade Journal · 交易日記", "/profile#trade-journal"],
      ["pnl", "Trade Journal · 交易日記", "/profile#trade-journal"],
      ["p&l", "Trade Journal · 交易日記", "/profile#trade-journal"],
      ["lessons", "Trade Journal · 交易日記", "/profile#trade-journal"],
      ["日記", "Trade Journal · 交易日記", "/profile#trade-journal"],
      ["交易日記", "Trade Journal · 交易日記", "/profile#trade-journal"],
      ["交易紀錄", "Trade Journal · 交易日記", "/profile#trade-journal"],
      ["持倉", "Portfolio Co-Pilot · 持倉行動處方", "/portfolio"],
      // Portfolio Ticket Allocator · 倉位計算 -> /list
      ["allocator", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      ["position size", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      ["board lot", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      ["heat", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      ["gap shock", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      ["stress test", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      ["倉位", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      ["一手", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      ["風險", "Portfolio Ticket Allocator · 倉位計算", "/list"],
      // Upcoming Catalysts & Commute Brief · 業績日曆 -> /#commute-brief
      ["earnings", "Upcoming Catalysts & Commute Brief · 業績日曆", "/#commute-brief"],
      ["dividend", "Upcoming Catalysts & Commute Brief · 業績日曆", "/#commute-brief"],
      ["catalyst", "Upcoming Catalysts & Commute Brief · 業績日曆", "/#commute-brief"],
      ["commute", "Upcoming Catalysts & Commute Brief · 業績日曆", "/#commute-brief"],
      ["morning brief", "Upcoming Catalysts & Commute Brief · 業績日曆", "/#commute-brief"],
      ["業績", "Upcoming Catalysts & Commute Brief · 業績日曆", "/#commute-brief"],
      ["派息", "Upcoming Catalysts & Commute Brief · 業績日曆", "/#commute-brief"],
      ["日曆", "Upcoming Catalysts & Commute Brief · 業績日曆", "/#commute-brief"],
      // Sector Rotation · 板塊輪動 -> /sectors
      ["sector", "Sector Rotation · 板塊輪動", "/sectors"],
      ["rotation", "Sector Rotation · 板塊輪動", "/sectors"],
      ["leader", "Sector Rotation · 板塊輪動", "/sectors"],
      ["laggard", "Sector Rotation · 板塊輪動", "/sectors"],
      ["板塊", "Sector Rotation · 板塊輪動", "/sectors"],
      ["輪動", "Sector Rotation · 板塊輪動", "/sectors"],
      // Supply-Chain Shocks · 供應鏈衝擊 -> /supply-chain
      ["supply chain", "Supply-Chain Shocks · 供應鏈衝擊", "/supply-chain"],
      ["shock", "Supply-Chain Shocks · 供應鏈衝擊", "/supply-chain"],
      ["bottleneck", "Supply-Chain Shocks · 供應鏈衝擊", "/supply-chain"],
      ["tariff", "Supply-Chain Shocks · 供應鏈衝擊", "/supply-chain"],
      ["供應鏈", "Supply-Chain Shocks · 供應鏈衝擊", "/supply-chain"],
      ["衝擊", "Supply-Chain Shocks · 供應鏈衝擊", "/supply-chain"],
    ];

    for (const [term, expectedLabel, expectedHref] of workflowQueries) {
      fireEvent.change(input, { target: { value: term } });
      const topOpt = within(dialog).getAllByRole("option")[0];
      expect(topOpt).toHaveTextContent(expectedLabel);
      expect(topOpt).toHaveAttribute("href", expectedHref);
      expect(topOpt).toHaveAttribute("aria-selected", "true");
    }

    // Short English keywords (pnl, heat, sector, shock, tariff) never generate bogus "Analyze <WORD>" ticker options
    for (const shortTerm of ["pnl", "heat", "sector", "shock", "tariff"]) {
      fireEvent.change(input, { target: { value: shortTerm } });
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${shortTerm.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    // Pressing Enter on "交易日記" activates the /profile#trade-journal link and closes the palette cleanly
    fireEvent.change(input, { target: { value: "交易日記" } });
    const journalLink = within(dialog).getByRole("option", { name: /Trade Journal · 交易日記/i });
    expect(journalLink).toHaveAttribute("href", "/profile#trade-journal");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();
  });

  it("matches bilingual Overnight Macro Regime & Sectors (vix, 宏觀, 恆指) and Plans & Verified Proof (方案, pricing, roi) with zero duplicate /sectors or /plans rows", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Idle state stays uncluttered without Workflows group
    expect(within(dialog).queryByRole("group", { name: "Workflows" })).not.toBeInTheDocument();

    // 1. Overnight Macro Regime & Sectors · 宏觀風險 -> /sectors (zero duplicate /sectors rows)
    const macroRegimeTerms = [
      "regime",
      "vix",
      "macro",
      "s&p",
      "sp500",
      "nasdaq",
      "hang seng",
      "hsi",
      "宏觀",
      "大市",
      "恐慌指數",
      "恆指",
    ];
    for (const term of macroRegimeTerms) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const topOpt = options[0];
      expect(topOpt).toHaveTextContent("Overnight Macro Regime & Sectors · 宏觀風險");
      expect(topOpt).toHaveAttribute("href", "/sectors");
      expect(topOpt).toHaveAttribute("aria-selected", "true");
      const sectorsRows = options.filter((opt) => opt.getAttribute("href") === "/sectors");
      expect(sectorsRows).toHaveLength(1);
    }

    // Searching "sector" also deduplicates cleanly to a single /sectors row (Sector Rotation · 板塊輪動)
    fireEvent.change(input, { target: { value: "sector" } });
    const sectorSearchOptions = within(dialog).getAllByRole("option");
    expect(sectorSearchOptions[0]).toHaveTextContent("Sector Rotation · 板塊輪動");
    expect(
      sectorSearchOptions.filter((opt) => opt.getAttribute("href") === "/sectors"),
    ).toHaveLength(1);

    // 2. Plans & Verified Proof · 方案與實績 -> /plans (zero duplicate /plans rows)
    const plansProofTerms = [
      "pricing",
      "plans",
      "proof",
      "roi",
      "billing",
      "upgrade",
      "方案",
      "收費",
      "實績",
    ];
    for (const term of plansProofTerms) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const topOpt = options[0];
      expect(topOpt).toHaveTextContent("Plans & Verified Proof · 方案與實績");
      expect(topOpt).toHaveAttribute("href", "/plans");
      expect(topOpt).toHaveAttribute("aria-selected", "true");
      const plansRows = options.filter((opt) => opt.getAttribute("href") === "/plans");
      expect(plansRows).toHaveLength(1);
    }

    // Short English macro/plans tokens never generate bogus "Analyze <WORD>" ticker options
    for (const shortTerm of ["vix", "macro", "hsi", "sp500", "roi", "proof"]) {
      fireEvent.change(input, { target: { value: shortTerm } });
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${shortTerm.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }
  });

  it("matches bilingual fx/匯率/usdhkd, flight check/起飛檢查/ticket/落盤, and print sheet/列印/晨間簡報 without empty-state clutter or duplicate routes", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Solid opaque surface in light & dark mode (zero backdrop-blur / al-glass on dialog)
    expect(dialog.className).toContain("bg-white");
    expect(dialog.className).toContain("dark:bg-[#161e2e]");
    expect(dialog.className).not.toContain("backdrop-blur");
    expect(dialog.className).not.toContain("al-glass");

    // Empty query remains uncluttered (no Workflows group rendered)
    expect(within(dialog).queryByRole("group", { name: "Workflows" })).not.toBeInTheDocument();

    // 1. fx / 匯率 / usdhkd -> finds both Trade Journal (/profile#trade-journal) & Portfolio Allocator (/list)
    for (const term of ["fx", "匯率", "usdhkd"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options.map((opt) => opt.getAttribute("href"));
      expect(hrefs).toContain("/profile#trade-journal");
      expect(hrefs).toContain("/list");
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    // 2. flight check / 起飛檢查 / 落盤 -> Decision Desk & Trade Plan (/tickers) as top selected hit
    for (const term of ["flight check", "起飛檢查", "落盤"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      expect(options[0]).toHaveTextContent("Stocks & Decision Desk");
      expect(options[0]).toHaveAttribute("href", "/tickers");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(options.filter((opt) => opt.getAttribute("href") === "/tickers")).toHaveLength(1);
    }

    // "ticket" matches Decision Desk (/tickers) & Portfolio Ticket Allocator (/list) with zero duplicates or bogus ticker
    fireEvent.change(input, { target: { value: "ticket" } });
    const ticketOptions = within(dialog).getAllByRole("option");
    const ticketHrefs = ticketOptions.map((opt) => opt.getAttribute("href"));
    expect(ticketHrefs).toContain("/tickers");
    expect(ticketHrefs).toContain("/list");
    expect(new Set(ticketHrefs).size).toBe(ticketHrefs.length);
    expect(within(dialog).queryByText(/Analyze TICKET/i)).not.toBeInTheDocument();

    // 3. print sheet / 列印 / 晨間簡報 -> 60-Second Commute Brief (/#commute-brief), zero duplicate routes
    for (const term of ["print sheet", "列印", "晨間簡報"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      expect(options[0]).toHaveTextContent("Upcoming Catalysts & Commute Brief · 業績日曆");
      expect(options[0]).toHaveAttribute("href", "/#commute-brief");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(
        options.filter((opt) => opt.getAttribute("href") === "/#commute-brief"),
      ).toHaveLength(1);
      expect(options.filter((opt) => opt.getAttribute("href") === "/")).toHaveLength(0);
    }

    // Short "print" token never generates bogus "Analyze PRINT" ticker option
    fireEvent.change(input, { target: { value: "print" } });
    expect(within(dialog).queryByText(/Analyze PRINT/i)).not.toBeInTheDocument();
  });

  it("matches bilingual flagship execution shortcuts (交易日誌/expectancy, 跳空/readiness, 板塊/rotation, 本地模型/ollama) without cluttering empty query or duplicating routes", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Empty query remains uncluttered (no Workflows group rendered, zero duplicate link routes)
    expect(within(dialog).queryByRole("group", { name: "Workflows" })).not.toBeInTheDocument();
    const idleHrefs = within(dialog)
      .getAllByRole("option")
      .map((opt) => opt.getAttribute("href"))
      .filter((href): href is string => Boolean(href));
    expect(new Set(idleHrefs).size).toBe(idleHrefs.length);

    // 1. Trade Journal & Expectancy (/profile#trade-journal)
    for (const term of [
      "journal",
      "trade journal",
      "pnl",
      "expectancy",
      "r-multiple",
      "日誌",
      "交易日誌",
      "盈虧",
      "期望值",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveAttribute("href", "/profile#trade-journal");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(options.filter((opt) => opt.getAttribute("href") === "/profile#trade-journal")).toHaveLength(1);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }

    // 2. Morning Readiness & Overnight Gaps (/)
    for (const term of [
      "readiness",
      "gaps",
      "brief",
      "晨報",
      "跳空",
      "開市前",
      "準備度",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveTextContent("Morning Readiness & Overnight Gaps · 開市前準備");
      expect(options[0]).toHaveAttribute("href", "/");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(options.filter((opt) => opt.getAttribute("href") === "/")).toHaveLength(1);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }

    // "commute" surfaces both Commute Brief (/#commute-brief) and Morning Readiness (/) with zero duplicate routes
    fireEvent.change(input, { target: { value: "commute" } });
    const commuteHrefs = within(dialog)
      .getAllByRole("option")
      .map((opt) => opt.getAttribute("href"))
      .filter((href): href is string => Boolean(href));
    expect(commuteHrefs).toContain("/#commute-brief");
    expect(commuteHrefs).toContain("/");
    expect(new Set(commuteHrefs).size).toBe(commuteHrefs.length);

    // 3. Sector Rotation (/sectors)
    for (const term of ["sectors", "rotation", "breadth", "板塊", "輪動", "寬度"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveTextContent("Sector Rotation · 板塊輪動");
      expect(options[0]).toHaveAttribute("href", "/sectors");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(options.filter((opt) => opt.getAttribute("href") === "/sectors")).toHaveLength(1);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }

    // 4. Local $0.00 Ollama & .env Setup (/settings)
    for (const term of ["ollama", "local", "env", "zero key", "本地模型", "免費"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveTextContent("Local Ollama & Model Settings · 本地模型");
      expect(options[0]).toHaveAttribute("href", "/settings");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(options.filter((opt) => opt.getAttribute("href") === "/settings")).toHaveLength(1);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }

    // Short English keywords (gaps, brief, env, local, ollama) never spawn bogus "Analyze <WORD>" options
    for (const shortTerm of ["gaps", "brief", "env", "local", "ollama"]) {
      fireEvent.change(input, { target: { value: shortTerm } });
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${shortTerm.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }
  });

  it("matches bilingual Portfolio Co-Pilot (/portfolio) and Anti-FOMO Buy Reality Check (/tickers) without empty-query clutter, route duplicates, or bogus ticker rows", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Empty query remains uncluttered (no Workflows group rendered, zero duplicate link routes)
    expect(within(dialog).queryByRole("group", { name: "Workflows" })).not.toBeInTheDocument();
    const idleHrefs = within(dialog)
      .getAllByRole("option")
      .map((opt) => opt.getAttribute("href"))
      .filter((href): href is string => Boolean(href));
    expect(new Set(idleHrefs).size).toBe(idleHrefs.length);

    // 1. Personal Portfolio Co-Pilot (/portfolio)
    const portfolioTerms = [
      "portfolio",
      "holdings",
      "positions",
      "cash",
      "trim",
      "rebalance",
      "hold",
      "持倉",
      "投資組合",
      "現金",
      "部署",
      "減倉",
      "止蝕",
    ];
    for (const term of portfolioTerms) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveTextContent("Portfolio Co-Pilot · 持倉行動處方");
      expect(options[0]).toHaveTextContent("PORTFOLIO");
      expect(options[0]).toHaveAttribute("href", "/portfolio");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(options.filter((opt) => opt.getAttribute("href") === "/portfolio")).toHaveLength(1);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }

    // "持倉" surfaces Portfolio Co-Pilot (/portfolio) first and still keeps Trade Journal (/profile#trade-journal) reachable
    fireEvent.change(input, { target: { value: "持倉" } });
    const holdingsHrefs = within(dialog)
      .getAllByRole("option")
      .map((opt) => opt.getAttribute("href"));
    expect(holdingsHrefs[0]).toBe("/portfolio");
    expect(holdingsHrefs).toContain("/profile#trade-journal");

    // 2. Anti-FOMO Buy Reality Check (/tickers) — deduplicates cleanly against /tickers workspace hub
    const antiFomoTerms = [
      "should i buy",
      "fomo",
      "chase",
      "pullback",
      "買唔買",
      "應唔應該買",
      "追高",
      "回調",
    ];
    for (const term of antiFomoTerms) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveTextContent("Should I Buy Now? · 防追高體檢");
      expect(options[0]).toHaveAttribute("href", "/tickers");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(options.filter((opt) => opt.getAttribute("href") === "/tickers")).toHaveLength(1);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }

    // 3. Guard against bogus "Analyze <WORD>" ticker rows for cash, trim, fomo, chase, hold (any case)
    for (const shortTerm of ["cash", "trim", "fomo", "chase", "hold", "CASH", "TRIM", "FOMO", "CHASE", "HOLD"]) {
      fireEvent.change(input, { target: { value: shortTerm } });
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${shortTerm.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }
  });

  it("surfaces YOUR PORTFOLIO (N) group in Cmd+K with up to 4 held tickers + /portfolio jump when holdings exist, stays hidden when empty, and fires opt-in tick on selection", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 401, ticker: "0700.HK", signal: "BULLISH", conviction: 4, confidence: 0.88 }),
        makeSignalCard({ id: 402, ticker: "NVDA", signal: "BULLISH", conviction: 5, confidence: 0.91 }),
      ],
      total: 2,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { unmount } = renderWithProviders(<CommandPalette />);

      // 1. Empty portfolio -> ZERO extra rows, cmdk-portfolio-group completely absent
      fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
      let dialog = screen.getByRole("dialog", { name: /command palette/i });
      expect(within(dialog).queryByTestId("cmdk-portfolio-group")).not.toBeInTheDocument();
      expect(within(dialog).queryByText(/YOUR PORTFOLIO/i)).not.toBeInTheDocument();
      fireEvent.keyDown(document, { key: "Escape" });

      // 2. Populate 5 holdings in marketpulse-portfolio-holdings-v1 -> caps at 4 tickers + /portfolio jump
      window.localStorage.setItem(
        "marketpulse-portfolio-holdings-v1",
        JSON.stringify({
          holdings: [
            { id: "h1", ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD", addedAt: "2026-01-15T00:00:00Z" },
            { id: "h2", ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD", addedAt: "2026-01-16T00:00:00Z" },
            { id: "h3", ticker: "MSFT", shares: 10, avgCost: 438, currency: "USD", addedAt: "2026-01-17T00:00:00Z" },
            { id: "h4", ticker: "1299.HK", shares: 1000, avgCost: 68.5, currency: "HKD", addedAt: "2026-01-18T00:00:00Z" },
            { id: "h5", ticker: "AAPL", shares: 25, avgCost: 220, currency: "USD", addedAt: "2026-01-19T00:00:00Z" },
          ],
          idleCashUsd: 10000,
          idleCashHkd: 80000,
        }),
      );
      fireEvent(window, new Event("mp-portfolio-change"));

      fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
      dialog = screen.getByRole("dialog", { name: /command palette/i });

      const portfolioGroup = within(dialog).getByTestId("cmdk-portfolio-group");
      expect(portfolioGroup).toHaveTextContent("YOUR PORTFOLIO (5)");

      const portfolioOptions = within(portfolioGroup).getAllByRole("option");
      // 4 held tickers + 1 quick jump to /portfolio = 5 rows
      expect(portfolioOptions).toHaveLength(5);
      expect(portfolioOptions[0]).toHaveTextContent("0700.HK · 200 sh → Decision Desk");
      expect(portfolioOptions[0]).toHaveAttribute("href", "/tickers?ticker=0700.HK");
      expect(portfolioOptions[1]).toHaveTextContent("NVDA · 15 sh → Decision Desk");
      expect(portfolioOptions[1]).toHaveAttribute("href", "/tickers?ticker=NVDA");
      expect(portfolioOptions[2]).toHaveTextContent("MSFT · 10 sh → Decision Desk");
      expect(portfolioOptions[3]).toHaveTextContent("1299.HK · 1,000 sh → Decision Desk");
      expect(portfolioOptions[4]).toHaveTextContent("Open Portfolio Co-Pilot →");
      expect(portfolioOptions[4]).toHaveAttribute("href", "/portfolio");

      // 5th holding (AAPL) is omitted from the capped 4-row portfolio section
      expect(within(portfolioGroup).queryByText(/AAPL · 25 sh/i)).not.toBeInTheDocument();

      // Zero duplicate hrefs across empty-query options (held tickers deduped from Quick Tickers)
      const allIdleHrefs = within(dialog)
        .getAllByRole("option")
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(new Set(allIdleHrefs).size).toBe(allIdleHrefs.length);

      // Live signal pills hydrate inside YOUR PORTFOLIO group
      await waitFor(() => {
        expect(
          within(portfolioOptions[0]).getByTestId("cmd-ticker-signal-0700.HK"),
        ).toHaveTextContent(/BULLISH/i);
      });

      // Selecting a held ticker fires opt-in tick sound, syncs market to hk, and closes palette
      soundSpy.mockClear();
      expect(screen.getByTestId("active-market")).toHaveTextContent("us");
      fireEvent.click(portfolioOptions[0]);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("active-market")).toHaveTextContent("hk");
      expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();

      unmount();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("matches bilingual stress/shock/壓力測試/csv/匯入/futu/ibkr -> /portfolio and streak/heatmap/打卡/紀律/autopsy/復盤 -> /profile anchors with zero duplicate routes", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Empty query stays completely free of Workflows clutter
    expect(within(dialog).queryByRole("group", { name: "Workflows" })).not.toBeInTheDocument();

    // 1. Portfolio Co-Pilot expanded aliases (stress, 壓力測試, csv, 匯入, futu, ibkr) -> single /portfolio route
    for (const term of ["stress", "壓力測試", "csv", "匯入", "futu", "ibkr"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveTextContent("Portfolio Co-Pilot · 持倉行動處方");
      expect(options[0]).toHaveAttribute("href", "/portfolio");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(options.filter((opt) => opt.getAttribute("href") === "/portfolio")).toHaveLength(1);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    // "shock" matches both Supply-Chain Shocks (/supply-chain) and Portfolio Co-Pilot (/portfolio) with zero duplicate routes
    fireEvent.change(input, { target: { value: "shock" } });
    const shockHrefs = within(dialog)
      .getAllByRole("option")
      .map((opt) => opt.getAttribute("href"))
      .filter((href): href is string => Boolean(href));
    expect(shockHrefs).toContain("/supply-chain");
    expect(shockHrefs).toContain("/portfolio");
    expect(new Set(shockHrefs).size).toBe(shockHrefs.length);

    // 2. Discipline Streak & Heatmap aliases (streak, heatmap, 打卡, 紀律) -> /profile#discipline-heatmap
    for (const term of ["streak", "heatmap", "打卡", "紀律"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveTextContent("Discipline Streak & Heatmap · 紀律打卡");
      expect(options[0]).toHaveAttribute("href", "/profile#discipline-heatmap");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    // 3. Mistake Autopsy aliases (autopsy, 復盤) -> /profile#trade-journal (zero duplicate /profile#trade-journal rows)
    for (const term of ["autopsy", "復盤"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(options[0]).toHaveTextContent("Trade Journal · 交易日記");
      expect(options[0]).toHaveAttribute("href", "/profile#trade-journal");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(
        options.filter((opt) => opt.getAttribute("href") === "/profile#trade-journal"),
      ).toHaveLength(1);
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }
  });

  it("enforces strictly default-only Next.js 16 page exports and calm-luxury specular/stagger craft on /reports and /performance", async () => {
    const reportsModule = await import("@/app/reports/page");
    const performanceModule = await import("@/app/performance/page");

    expect(Object.keys(reportsModule)).toEqual(["default"]);
    expect(Object.keys(performanceModule)).toEqual(["default"]);
    expect(typeof reportsModule.default).toBe("function");
    expect(typeof performanceModule.default).toBe("function");

    const ReportsPage = reportsModule.default;
    const PerformancePage = performanceModule.default;

    vi.mocked(api.fetchReports).mockResolvedValue({
      items: Array.from({ length: 10 }, (_, idx) => ({
        id: 500 + idx,
        sector_id: idx % 2 === 0 ? "ai_semiconductors" : "cloud_software",
        sector_name: `Sector Memo ${idx + 1}`,
        created_at: "2026-06-18T08:00:00Z",
        confidence_score: 8,
        validation_status: idx % 2 === 0 ? "PASSED" : "PASSED (1 warning)",
        news_used: 10,
        status: "active",
      })),
      total: 10,
      page: 1,
      page_size: 15,
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      sectors: [],
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());

    let reduceMotion = false;
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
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

    try {
      // 1. /reports: .al-magnetic-card + .al-stagger-in (--stagger-idx capped at 8) + zero al-glass + tick sound on scope/filter switch
      const reportsView = renderWithProviders(<ReportsPage />);
      const initialReportRows = await screen.findAllByTestId("report-archive-row");
      expect(initialReportRows).toHaveLength(6);
      fireEvent.click(screen.getByTestId("reports-toggle-all-cards"));
      soundSpy.mockClear();
      const reportRows = screen.getAllByTestId("report-archive-row");
      expect(reportRows).toHaveLength(10);
      reportRows.forEach((row, idx) => {
        expect(row).toHaveClass("al-magnetic-card", "al-stagger-in", "al-print-block");
        expect(row).not.toHaveClass("al-glass");
        expect(row.style.getPropertyValue("--stagger-idx")).toBe(String(Math.min(idx, 8)));
      });
      expect(reportRows[9].style.getPropertyValue("--stagger-idx")).toBe("8");

      // Specular pointer tracking writes --mx/--my and respects prefers-reduced-motion
      vi.spyOn(reportRows[0], "getBoundingClientRect").mockReturnValue({
        left: 10,
        top: 20,
        right: 310,
        bottom: 120,
        width: 300,
        height: 100,
        x: 10,
        y: 20,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(reportRows[0], { clientX: 85, clientY: 60 });
      expect(reportRows[0].style.getPropertyValue("--mx")).toBe("75px");
      expect(reportRows[0].style.getPropertyValue("--my")).toBe("40px");

      reduceMotion = true;
      fireEvent.mouseMove(reportRows[0], { clientX: 150, clientY: 90 });
      expect(reportRows[0].style.getPropertyValue("--mx")).toBe("75px");
      expect(reportRows[0].style.getPropertyValue("--my")).toBe("40px");
      reduceMotion = false;

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("reports-scope-all"));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const validationGroup = await screen.findByRole("group", {
        name: /filter reports by validation status/i,
      });
      soundSpy.mockClear();
      fireEvent.click(within(validationGroup).getByRole("button", { name: /warnings/i }));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      reportsView.unmount();

      // 2. /performance: .al-magnetic-card on all 6 top KPI hero stat tiles + pointer tracking + tick sound on horizon filter toggle
      const perfView = renderWithProviders(<PerformancePage />);
      const kpiTiles = await screen.findAllByTestId("performance-kpi-tile");
      expect(kpiTiles).toHaveLength(6);
      for (const tile of kpiTiles) {
        expect(tile).toHaveClass("al-magnetic-card");
      }

      vi.spyOn(kpiTiles[0], "getBoundingClientRect").mockReturnValue({
        left: 15,
        top: 25,
        right: 215,
        bottom: 115,
        width: 200,
        height: 90,
        x: 15,
        y: 25,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(kpiTiles[0], { clientX: 95, clientY: 75 });
      expect(kpiTiles[0].style.getPropertyValue("--mx")).toBe("80px");
      expect(kpiTiles[0].style.getPropertyValue("--my")).toBe("50px");

      soundSpy.mockClear();
      const filterGroup = screen.getByRole("group", { name: /filter by horizon/i });
      fireEvent.click(within(filterGroup).getByRole("button", { name: "Short · 5d" }));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      perfView.unmount();
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });

  it("surfaces 1-click Try Guided HK/US Demo on bilingual demo/guided/sample/示範/試玩 queries without empty-query clutter or bogus Analyze DEMO rows, seeds workspace, plays 'complete', and closes", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<CommandPalette />);

      fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
      const dialog = screen.getByRole("dialog", { name: /command palette/i });
      const input = within(dialog).getByLabelText(/search commands and tickers/i);

      // Empty query stays completely uncluttered (no demo action rows)
      expect(within(dialog).queryByTestId("cmdk-action-start-demo")).not.toBeInTheDocument();
      expect(within(dialog).queryByTestId("cmdk-action-reset-demo")).not.toBeInTheDocument();
      expect(isGuidedDemoActive()).toBe(false);

      // Bilingual demo queries surface Try Guided HK/US Demo · 一鍵體驗示範 as #1 selected option
      for (const term of ["demo", "DEMO", "guided", "sample", "示範", "試玩"]) {
        fireEvent.change(input, { target: { value: term } });
        const startOpt = within(dialog).getByTestId("cmdk-action-start-demo");
        expect(startOpt).toHaveTextContent("Try Guided HK/US Demo · 一鍵體驗示範");
        expect(startOpt).toHaveAttribute("aria-selected", "true");
        expect(within(dialog).queryByTestId("cmdk-action-reset-demo")).not.toBeInTheDocument();
        expect(
          within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
        ).not.toBeInTheDocument();
      }

      // Short real ticker symbols never falsely match demo action
      for (const tickerTerm of ["MO", "DE", "SAM"]) {
        fireEvent.change(input, { target: { value: tickerTerm } });
        expect(within(dialog).queryByTestId("cmdk-action-start-demo")).not.toBeInTheDocument();
      }

      // Trigger activation via Traditional Chinese query "示範"
      fireEvent.change(input, { target: { value: "示範" } });
      soundSpy.mockClear();
      fireEvent.click(within(dialog).getByTestId("cmdk-action-start-demo"));

      expect(isGuidedDemoActive()).toBe(true);
      expect(getPortfolioState().holdings).toHaveLength(4);
      expect(readTradeJournal()).toHaveLength(4);
      expect(Object.keys(getDisciplineHistory())).toHaveLength(5);
      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("surfaces Reset Guided Demo · 重置示範資料 when demo is active on bilingual reset demo/重置示範/demo/示範 queries, wipes all stores cleanly, plays 'tick', and closes without empty-query clutter", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    seedGuidedHkUsDemoWorkspace();
    expect(isGuidedDemoActive()).toBe(true);
    expect(getPortfolioState().holdings).toHaveLength(4);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<CommandPalette />);

      fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
      let dialog = screen.getByRole("dialog", { name: /command palette/i });
      let input = within(dialog).getByLabelText(/search commands and tickers/i);

      // Even while demo is active, empty query stays free of demo action clutter
      expect(within(dialog).queryByTestId("cmdk-action-start-demo")).not.toBeInTheDocument();
      expect(within(dialog).queryByTestId("cmdk-action-reset-demo")).not.toBeInTheDocument();

      // Bilingual reset & demo queries surface Reset Guided Demo · 重置示範資料 with zero bogus ticker rows
      for (const term of ["reset demo", "重置示範", "demo", "guided", "sample", "示範", "試玩"]) {
        fireEvent.change(input, { target: { value: term } });
        const resetOpt = within(dialog).getByTestId("cmdk-action-reset-demo");
        expect(resetOpt).toHaveTextContent("Reset Guided Demo · 重置示範資料");
        expect(resetOpt).toHaveAttribute("aria-selected", "true");
        expect(within(dialog).queryByTestId("cmdk-action-start-demo")).not.toBeInTheDocument();
        expect(
          within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
        ).not.toBeInTheDocument();
      }

      // Execute reset via keyboard Enter on "重置示範"
      fireEvent.change(input, { target: { value: "重置示範" } });
      soundSpy.mockClear();
      fireEvent.keyDown(input, { key: "Enter" });

      expect(isGuidedDemoActive()).toBe(false);
      expect(getPortfolioState().holdings).toHaveLength(0);
      expect(readTradeJournal()).toHaveLength(0);
      expect(Object.keys(getDisciplineHistory())).toHaveLength(0);
      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();

      // Re-opening and typing "demo" cleanly flips back to Try Guided HK/US Demo
      fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
      dialog = screen.getByRole("dialog", { name: /command palette/i });
      input = within(dialog).getByLabelText(/search commands and tickers/i);
      fireEvent.change(input, { target: { value: "demo" } });
      expect(within(dialog).getByTestId("cmdk-action-start-demo")).toBeInTheDocument();
      expect(within(dialog).queryByTestId("cmdk-action-reset-demo")).not.toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });
});

// ── KeyboardShortcutsModal Solid Opaque Cheat-Sheet ──────────────────────────

describe("KeyboardShortcutsModal solid opaque cheat-sheet", () => {
  it("renders all 7 current power-user shortcuts on a solid dark-mode-safe modal and closes on Escape", () => {
    render(<KeyboardShortcutsModal />);
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "?", shiftKey: true });

    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    expect(modal).toBeInTheDocument();
    expect(modal.className).toContain("bg-white");
    expect(modal.className).toContain("dark:bg-[#161e2e]");
    expect(modal.className).toContain("max-w-[calc(100vw-1.5rem)]");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.className).not.toContain("al-glass");

    const list = within(modal).getByRole("list", { name: /available keyboard shortcuts/i });
    expect(within(list).getAllByRole("listitem")).toHaveLength(10);
    expect(within(list).getByText(/NVDA vs 0700\.HK/i)).toBeInTheDocument();
    expect(within(list).getByText(/plus Commute Brief \(\/\)/i)).toBeInTheDocument();
    expect(within(list).getByText(/Blitz mode/i)).toBeInTheDocument();
    expect(within(list).getByText(/HKT daily sync/i)).toBeInTheDocument();
    expect(within(list).getByText(/Jump to Next Unreviewed Stock/i)).toBeInTheDocument();
    expect(within(list).getByText(/Step Previous \/ Next Covered Stock/i)).toBeInTheDocument();
    expect(within(list).getByText(/Keyboard Shortcuts Cheat-Sheet/i)).toBeInTheDocument();
    expect(within(list).getByText(/Close Active Drawer, Modal, or Popover/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();
  });
});

// ── AgentGallery Cycle 10 P1 & P2 Defect Fixes ───────────────────────────────

describe("AgentGallery Cycle 10 P1 & P2 defect fixes", () => {
  it("shows non-zero weighted conviction (never Conv 0/5) when Risk-First shifts NVDA to MIXED and applies items-start on the specialist grid", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // 4 desks for NVDA:
        // Supply Chain BULLISH conv 4, Momentum BULLISH conv 3, Value NEUTRAL conv 3, Risk BEARISH conv 3
        // Equal Weight: score = (+4 + 3 + 0 - 3) / 13 = +31 (BULLISH), weightedAvgConviction = 13/4 = 3.3
        // Risk-First (Risk 2.0x): score = (+4 + 3 + 0 - 6) / 16 = +6 (MIXED), weightedAvgConviction = 16/5 = 3.2
        makeSignalCard({
          id: 201,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.86,
          created_at: "2026-12-15T12:00:00Z",
        }),
        makeSignalCard({
          id: 202,
          ticker: "NVDA",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 3,
          confidence: 0.84,
          created_at: "2026-12-15T12:01:00Z",
        }),
        makeSignalCard({
          id: 203,
          ticker: "NVDA",
          agent_id: 3,
          signal: "NEUTRAL",
          conviction: 3,
          confidence: 0.8,
          created_at: "2026-12-15T12:02:00Z",
        }),
        makeSignalCard({
          id: 204,
          ticker: "NVDA",
          agent_id: 4,
          signal: "BEARISH",
          conviction: 3,
          confidence: 0.85,
          created_at: "2026-12-15T12:03:00Z",
        }),
      ],
      total: 4,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);

    // P2: 2-column specialist cards grid includes items-start so expanding Playbook won't stretch sibling card
    const cardsGrid = await screen.findByTestId("agent-cards-grid");
    expect(cardsGrid).toHaveClass("grid-cols-1", "items-start", "md:grid-cols-2");

    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");

    // Equal Weight baseline: BULLISH, Conv 3.3/5, needle pointing bullish (> 0)
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent("BULLISH");
    expect(within(sandbox).getByText(/Conv 3\.3\/5/i)).toBeInTheDocument();
    expect(
      Number(within(sandbox).getByTestId("signal-compass-needle").getAttribute("data-angle")),
    ).toBeGreaterThan(0);

    // Preset buttons and ticker chips use transition-shadow (never transition-all flash over gold gradient)
    const riskFirstBtn = within(sandbox).getByRole("button", { name: "Risk-First" });
    expect(riskFirstBtn).toHaveClass("al-chip-btn", "transition-shadow");
    expect(riskFirstBtn.className).not.toContain("transition-all");

    const equalWeightBtn = within(sandbox).getByRole("button", { name: "Equal Weight" });
    expect(equalWeightBtn).toHaveClass("al-chip-btn", "transition-shadow");

    const nvdaChip = within(
      within(sandbox).getByRole("group", { name: /Covered tickers/i }),
    ).getByRole("button", { name: /NVDA/i });
    expect(nvdaChip).toHaveClass("al-chip-btn", "transition-shadow");

    // P1: Click Risk-First -> switches NVDA to MIXED AND keeps non-zero weighted avg conviction (Conv 3.2/5)
    fireEvent.click(riskFirstBtn);

    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toHaveTextContent("MIXED");
    expect(within(sandbox).getByText("Mixed Consensus")).toBeInTheDocument();
    expect(within(sandbox).getByText(/Conv 3\.2\/5/i)).toBeInTheDocument();
    expect(within(sandbox).getByText(/84% ev\./i)).toBeInTheDocument();
    expect(within(sandbox).queryByText(/Conv 0\/5/i)).toBeNull();
    // Needle centers at 0 deg on MIXED consensus
    expect(
      within(sandbox).getByTestId("signal-compass-needle").getAttribute("data-angle"),
    ).toBe("0");
  });
});

// ── Cycle 139 Track 139B: Zero-Blur Scrim, ★ Pinned Chip & Empty-Workspace Demo Chip ──

describe("Cycle 139B: CommandPalette zero-blur scrim, ★ Pinned quick-filter chip & empty-workspace Guided Demo chip", () => {
  beforeEach(() => {
    window.localStorage.clear();
    deskAudio.setDeskSoundEnabled(false);
    resetGuidedDemoWorkspace();
    clearPortfolioState();
    clearPinnedTickers();
    clearAllLevelAlerts();
    clearTickerNotes();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });
  });

  afterEach(() => {
    cleanup();
    deskAudio.setDeskSoundEnabled(false);
    resetGuidedDemoWorkspace();
    clearPortfolioState();
    clearPinnedTickers();
    clearAllLevelAlerts();
    clearTickerNotes();
    window.localStorage.clear();
    document.body.style.overflow = "";
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("hides cmdk-chip-pinned when 0 tickers are pinned (even when alerts show cmdk-quick-chips) and reveals it reactively once pinned", () => {
    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });

    expect(within(dialog).queryByTestId("cmdk-chip-pinned")).not.toBeInTheDocument();

    // Arm an alert -> cmdk-quick-chips appears, but cmdk-chip-pinned remains hidden with 0 pins
    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:stop",
        ticker: "NVDA",
        kind: "stop",
        label: "Hard Stop",
        price: 175.0,
        direction: "below",
        currencyPrefix: "$",
      });
    });

    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
    expect(within(chipsBar).getByTestId("cmdk-chip-alerts")).toBeInTheDocument();
    expect(within(chipsBar).queryByTestId("cmdk-chip-pinned")).not.toBeInTheDocument();

    // Pin a ticker reactively -> cmdk-chip-pinned appears beside Alerts with accurate count
    act(() => {
      togglePinnedTicker("0700.HK");
    });

    const pinnedChip = within(chipsBar).getByTestId("cmdk-chip-pinned");
    expect(pinnedChip).toHaveTextContent("Pinned (1)");
    expect(pinnedChip).toHaveAttribute("aria-pressed", "false");
  });

  it("renders Pinned (N) when pins exist, clicks to filter cleanly to PINNED IDEAS with zero bogus Analyze pinned row, focuses input, and plays tick", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
    const pinnedChip = within(chipsBar).getByTestId("cmdk-chip-pinned");
    expect(pinnedChip).toHaveTextContent("Pinned (2)");
    expect(pinnedChip).toHaveAttribute("aria-pressed", "false");
    expect(pinnedChip).toHaveClass("border-slate-200", "bg-white");
    expect(pinnedChip).not.toHaveClass("bg-[#fef9eb]", "border-[var(--al-gold)]");

    const starSvg = pinnedChip.querySelector("svg");
    expect(starSvg).not.toBeNull();
    expect(starSvg?.getAttribute("class") ?? "").not.toContain("fill-current");

    soundSpy.mockClear();
    fireEvent.click(pinnedChip);

    expect(input).toHaveValue("pinned");
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const pinnedGroup = within(dialog).getByTestId("cmdk-pinned-group");
    expect(pinnedGroup).toHaveTextContent("PINNED IDEAS (2)");
    const rows = within(pinnedGroup).getAllByRole("option");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("★ 0700.HK");
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
    expect(rows[1]).toHaveTextContent("★ NVDA");
    expect(within(dialog).queryByText(/Analyze PINNED/i)).not.toBeInTheDocument();
  });

  it("applies brushed-gold active styling + filled Star while filtering pinned and toggles cleanly back to empty query on second click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    const pinnedChip = within(dialog).getByTestId("cmdk-chip-pinned");

    // 1st click -> activates brushed-gold filter
    soundSpy.mockClear();
    fireEvent.click(pinnedChip);

    expect(pinnedChip).toHaveAttribute("aria-pressed", "true");
    expect(pinnedChip).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(pinnedChip.querySelector("svg")?.getAttribute("class") ?? "").toContain(
      "fill-current",
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      within(dialog).queryByRole("group", { name: "Workspaces" }),
    ).not.toBeInTheDocument();

    // 2nd click -> toggles query back to "", restores slate inactive style & default sections
    soundSpy.mockClear();
    fireEvent.click(pinnedChip);

    expect(input).toHaveValue("");
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pinnedChip).toHaveAttribute("aria-pressed", "false");
    expect(pinnedChip).toHaveClass("border-slate-200", "bg-white");
    expect(pinnedChip).not.toHaveClass("bg-[#fef9eb]", "border-[var(--al-gold)]");
    expect(pinnedChip.querySelector("svg")?.getAttribute("class") ?? "").not.toContain(
      "fill-current",
    );
    expect(
      within(dialog).getByRole("group", { name: "Workspaces" }),
    ).toBeInTheDocument();
  });

  it("syncs cmdk-chip-pinned reactively with bilingual pinned queries (書籤), live count updates, and clearing pins", () => {
    togglePinnedTicker("NVDA");

    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    expect(within(dialog).getByTestId("cmdk-chip-pinned")).toHaveTextContent(
      "Pinned (1)",
    );

    // Bilingual query "書籤" activates the Pinned chip in brushed gold
    fireEvent.change(input, { target: { value: "書籤" } });
    const activeChip = within(dialog).getByTestId("cmdk-chip-pinned");
    expect(activeChip).toHaveAttribute("aria-pressed", "true");
    expect(activeChip).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    // Live pin addition updates chip count immediately while open
    act(() => {
      togglePinnedTicker("LLY");
    });
    expect(activeChip).toHaveTextContent("Pinned (2)");

    // Clicking Clear inside PINNED IDEAS wipes pins, clears query, and removes chip cleanly
    const clearBtn = within(dialog).getByTestId("cmdk-pinned-clear-btn");
    fireEvent.click(clearBtn);

    expect(readPinnedTickers()).toEqual([]);
    expect(input).toHaveValue("");
    expect(within(dialog).queryByTestId("cmdk-chip-pinned")).not.toBeInTheDocument();
  });

  it("renders 1-click cmdk-chip-demo on a completely empty workspace, seeds HK/US demo with 'complete' audio, closes palette, and hides on reopen", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<CommandPalette />);
    const openTrigger = screen.getByRole("button", { name: /open command palette/i });
    fireEvent.click(openTrigger);

    let dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Clean empty workspace -> cmdk-chip-demo visible, cmdk-quick-chips stays absent
    expect(within(dialog).queryByTestId("cmdk-quick-chips")).not.toBeInTheDocument();
    const demoStrip = within(dialog).getByTestId("cmdk-empty-demo-strip");
    expect(demoStrip).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const demoChip = within(demoStrip).getByTestId("cmdk-chip-demo");
    expect(demoChip).toHaveTextContent("Try Guided Demo");
    expect(demoChip.className).toContain("border-[var(--al-gold)]");
    expect(demoChip.className).toContain("bg-[#fef9eb]");
    expect(demoChip.className).toContain("text-[#7c5a00]");
    expect(demoChip.className).toContain("dark:bg-[#241d0c]");
    expect(demoChip.className).toContain("dark:text-[#f5d57a]");
    expect(demoChip.className).toContain("min-w-0");
    expect(demoChip.className).toContain("max-w-full");

    // Typing a query hides the empty-workspace demo strip; clearing restores it
    fireEvent.change(input, { target: { value: "NVDA" } });
    expect(within(dialog).queryByTestId("cmdk-chip-demo")).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: "" } });
    expect(within(dialog).getByTestId("cmdk-chip-demo")).toBeInTheDocument();

    // Clicking cmdk-chip-demo seeds Guided Demo workspace, plays 'complete', and closes palette
    soundSpy.mockClear();
    fireEvent.click(within(dialog).getByTestId("cmdk-chip-demo"));

    expect(isGuidedDemoActive()).toBe(true);
    expect(getPortfolioState().holdings).toHaveLength(4);
    expect(readPinnedTickers()).toHaveLength(2);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();

    // Reopening shows personal quick chips (Alerts / Notes / Pinned) and hides cmdk-chip-demo
    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    expect(within(dialog).queryByTestId("cmdk-chip-demo")).not.toBeInTheDocument();
    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
    expect(within(chipsBar).getByTestId("cmdk-chip-alerts")).toHaveTextContent(
      "Alerts (2)",
    );
    expect(within(chipsBar).getByTestId("cmdk-chip-notes")).toHaveTextContent(
      "Notes (3)",
    );
    expect(within(chipsBar).getByTestId("cmdk-chip-pinned")).toHaveTextContent(
      "Pinned (2)",
    );
  });

  it("hides cmdk-chip-demo immediately whenever portfolio holdings, pinned tickers, private notes, or armed alerts exist", () => {
    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });

    expect(within(dialog).getByTestId("cmdk-chip-demo")).toBeInTheDocument();

    // 1. Portfolio holding hides cmdk-chip-demo
    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 10,
        avgCost: 140,
        currency: "USD",
      });
    });
    expect(within(dialog).queryByTestId("cmdk-chip-demo")).not.toBeInTheDocument();
    act(() => {
      clearPortfolioState();
    });
    expect(within(dialog).getByTestId("cmdk-chip-demo")).toBeInTheDocument();

    // 2. Pinned ticker hides cmdk-chip-demo and surfaces cmdk-chip-pinned
    act(() => {
      togglePinnedTicker("0700.HK");
    });
    expect(within(dialog).queryByTestId("cmdk-chip-demo")).not.toBeInTheDocument();
    expect(within(dialog).getByTestId("cmdk-chip-pinned")).toHaveTextContent(
      "Pinned (1)",
    );
    act(() => {
      clearPinnedTickers();
    });
    expect(within(dialog).getByTestId("cmdk-chip-demo")).toBeInTheDocument();

    // 3. Private note hides cmdk-chip-demo
    act(() => {
      saveTickerNote("NVDA", "Wait for 20d SMA pullback");
    });
    expect(within(dialog).queryByTestId("cmdk-chip-demo")).not.toBeInTheDocument();
    act(() => {
      clearTickerNotes();
    });
    expect(within(dialog).getByTestId("cmdk-chip-demo")).toBeInTheDocument();

    // 4. Armed alert hides cmdk-chip-demo
    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:stop",
        ticker: "NVDA",
        kind: "stop",
        label: "Hard Stop",
        price: 170.0,
        direction: "below",
        currencyPrefix: "$",
      });
    });
    expect(within(dialog).queryByTestId("cmdk-chip-demo")).not.toBeInTheDocument();
  });

  it("matches expanded bilingual Guided Demo terms (demo, guided, 示範, 範例, 示范, 范例) in both start and reset states without bogus Analyze rows", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<CommandPalette />);
    const openTrigger = screen.getByRole("button", { name: /open command palette/i });
    fireEvent.click(openTrigger);

    let dialog = screen.getByRole("dialog", { name: /command palette/i });
    let input = within(dialog).getByLabelText(/search commands and tickers/i);

    for (const term of ["demo", "guided", "示範", "範例", "示范", "范例"]) {
      fireEvent.change(input, { target: { value: term } });
      const startOpt = within(dialog).getByTestId("cmdk-action-start-demo");
      expect(startOpt).toHaveAttribute("aria-selected", "true");
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }

    // Activate via Traditional Chinese "範例"
    fireEvent.change(input, { target: { value: "範例" } });
    soundSpy.mockClear();
    fireEvent.click(within(dialog).getByTestId("cmdk-action-start-demo"));

    expect(isGuidedDemoActive()).toBe(true);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    // Reopen while active -> "範例" & "示範" cleanly surface Reset Guided Demo
    fireEvent.click(openTrigger);
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);

    for (const term of ["範例", "示範", "范例", "demo", "guided"]) {
      fireEvent.change(input, { target: { value: term } });
      const resetOpt = within(dialog).getByTestId("cmdk-action-reset-demo");
      expect(resetOpt).toHaveAttribute("aria-selected", "true");
      expect(within(dialog).queryByTestId("cmdk-action-start-demo")).not.toBeInTheDocument();
    }
  });

  it("enforces crisp bg-black/45 dark:bg-black/65 scrim, zero backdrop-blur, zero .al-glass, and zero duplicate checkmarks across the entire CommandPalette portal", () => {
    renderWithProviders(<CommandPalette />);
    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));

    const assertPortalClean = () => {
      const backdrop = screen.getByTestId("cmdk-backdrop");
      expect(backdrop.className).toContain("bg-black/45");
      expect(backdrop.className).toContain("dark:bg-black/65");
      expect(backdrop.className).not.toContain("backdrop-blur");
      expect(backdrop.className).not.toContain("al-glass");
      expect(backdrop.querySelector(".al-glass")).toBeNull();

      const allNodes = [backdrop, ...Array.from(backdrop.querySelectorAll("*"))];
      for (const node of allNodes) {
        const cls = node.getAttribute("class") ?? "";
        expect(cls).not.toContain("backdrop-blur");
        expect(cls).not.toContain("al-glass");
      }

      for (const btn of within(backdrop).getAllByRole("button")) {
        expect(btn.textContent ?? "").not.toContain("✓");
      }
    };

    // 1. Empty workspace portal state (with cmdk-empty-demo-strip + cmdk-chip-demo)
    assertPortalClean();

    // 2. Populated workspace state (Alerts + Notes + Pinned + Audio chips)
    act(() => {
      upsertSingleLevelAlert({
        id: "0700.HK:stop",
        ticker: "0700.HK",
        kind: "stop",
        label: "Hard Stop",
        price: 318.0,
        direction: "below",
        currencyPrefix: "HK$",
      });
      saveTickerNote("NVDA", "Hold core position");
      togglePinnedTicker("LLY");
    });
    assertPortalClean();

    // 3. Active brushed-gold Pinned chip state
    fireEvent.click(screen.getByTestId("cmdk-chip-pinned"));
    assertPortalClean();
  });

  it("audits CommandPalette.tsx source directly for strict zero backdrop-blur and zero al-glass tokens", () => {
    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/CommandPalette.tsx",
    );
    const source = readFileSync(sourcePath, "utf8");

    expect(source).not.toContain("backdrop-blur");
    expect(source).not.toContain("al-glass");
  });
});
