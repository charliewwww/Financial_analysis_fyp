/**
 * Cycle 216 — Track 216C (`281st` Vitest Suite, EXACTLY 20 tests):
 * WhatIfPriceSimulator & AgentGallery 100% Zero `color-mix` Solid Opaque
 * Light/Dark Editorial Polish:
 *
 * - Block 1: Static Source Hygiene Guards on BOTH Components (4 tests):
 *   1. Zero `color-mix(` (single-line or multiline, background, border, or gradient)
 *      in both `WhatIfPriceSimulator.tsx` and `AgentGallery.tsx`.
 *   2. Zero `.al-glass` and zero `backdrop-blur` in both components.
 *   3. Zero translucent `/10`, `/15`, `/20` Tailwind opacity utilities and zero
 *      `dark:bg-*-950/` in both components.
 *   4. Zero private host paths, zero duplicate checkmarks, and verified crisp solid
 *      Light/Dark editorial border & surface tokens in both components.
 * - Block 2: `WhatIfPriceSimulator` Behavioral RTL Tests (8 tests):
 *   5. Zero `color-mix` in live DOM across all 4 semantic zones (`Profit Zone`,
 *      `Breakeven`, `Risk Band`, `Gap Slippage`), zone pill, P&L tile, and solid track.
 *   6. Brushed-gold presets (`Gap -5%`..`+3R`), conditional `Net BE` jump pill, and
 *      solid `Reset` button with zero `.al-chip-btn` override clash.
 *   7. Scenario A Pin & live A vs B comparison strip (`Pin A` -> `Pinned A` ->
 *      `Re-Pin A`, `Jump to A`, `Copy A vs B` solid emerald single-SVG `<Check />`,
 *      `Clear Pin`).
 *   8. `Hide $` privacy mask toggles to brushed-gold `Show $`, masks DOM P&L/fees/deltas
 *      to `••••`, and redacts clipboard & saved notes to `[Hidden]`.
 *   9. HKEX `0700.HK` (`HK$` board lots) Rule 501 `-1 / +1` tick stepper (`HK$100.00 ->
 *      HK$99.95` & `HK$380.00 -> HK$380.20`) and direct exact price input.
 *  10. `Arm Alert`, `Copy What-If`, and `Save to Note` solid emerald borders
 *      (`border-emerald-300 dark:border-emerald-800`) with single-SVG `<Check />` and
 *      zero literal duplicate checkmarks.
 *  11. SHORT setup (`TSLA`) mirrored solid zone track, brushed-gold presets, and `Net BE`
 *      below entry with zero `color-mix`.
 *  12. Mobile `390×844` wrap safety (`min-w-0`, `max-w-full`, `flex-wrap`), `print:hidden`,
 *      zero nested interactives, and full live DOM hygiene.
 * - Block 3: `AgentGallery` Behavioral RTL Tests (8 tests):
 *  13. Analysts tab zero `color-mix` across unique `Top Performing Desk`, partial-tie
 *      `Tied #1`, and expandable `Playbook` drawer solid brushed-gold badges.
 *  14. Solid brushed-gold 2-tab workspace navigation (`Analysts | Conviction Sandbox`)
 *      with WAI-ARIA keyboard switching (`ArrowRight` / `ArrowLeft`).
 *  15. Specialist directory `All / Built-in / Custom` filter, 3-lens sort pills, and
 *      solid rose custom-agent delete error alert (zero `/10`).
 *  16. Agent Maker 3 starter template pills (`HKEX Southbound Flow`, `Earnings &
 *      Guidance Tone`, `Options & Volatility Flow`) highlight in solid brushed-gold.
 *  17. Conviction Sandbox zero `color-mix` across selected ticker count pill (zero
 *      `bg-black/15`), `Verdict shift` brushed-gold badge, `Save Weights`, and
 *      `Copy Desk Weights` solid emerald borders.
 *  18. 4-Regime Sensitivity Matrix solid brushed-gold active/custom rows, `Pin` filled
 *      star toggle, and `Save to Note` solid emerald single-SVG `<Check />`.
 *  19. HKEX `0700.HK` & `9988.HK` parity (`700` shorthand search, `In Book (1)` filter
 *      with canonical `700.HK` sync, HKEX regime note & pin, zero `color-mix`).
 *  20. Mobile `390×844` wrapping across both tabs, zero nested interactive controls,
 *      zero duplicate DOM IDs, and full live DOM hygiene.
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

import * as api from "@/lib/api";
import type { PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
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
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";
import {
  AGENT_MAKER_STARTER_TEMPLATES,
  AgentGallery,
} from "@/components/AgentGallery";
import { WhatIfPriceSimulator } from "@/components/WhatIfPriceSimulator";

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

// ── Static Source Hygiene Constants & Helpers ────────────────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const WHAT_IF_PATH = path.join(COMPONENTS_ROOT, "WhatIfPriceSimulator.tsx");
const AGENT_GALLERY_PATH = path.join(COMPONENTS_ROOT, "AgentGallery.tsx");
const TARGET_PATHS = [WHAT_IF_PATH, AGENT_GALLERY_PATH] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_SLASH_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanLines(filePath: string, pattern: RegExp): string[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const stripped = stripTsxCommentsPreserveLines(raw);
  const lines = stripped.split(/\r?\n/);
  const base = path.basename(filePath);
  const hits: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (pattern.test(line)) {
      hits.push(`${base}:${i + 1}: ${line.trim()}`);
    }
  }
  return hits;
}

const TRANSLUCENT_SURFACE_DOM_RE =
  /(?:bg|border|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;

function assertLiveDomClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SURFACE_DOM_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }

  const interactiveSelector = "a, button, input, select, textarea";
  const interactives = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactives) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

// ── Shared AgentGallery Fixtures ─────────────────────────────────────────────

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
    run_id: "run-216c",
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

function makeUsSignals(): SignalCard[] {
  return [
    makeSignalCard({
      id: 21601,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.86,
      created_at: "2026-12-20T12:00:00Z",
    }),
    makeSignalCard({
      id: 21602,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 3,
      confidence: 0.8,
      created_at: "2026-12-20T12:01:00Z",
    }),
    makeSignalCard({
      id: 21603,
      ticker: "NVDA",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      confidence: 0.74,
      created_at: "2026-12-20T12:02:00Z",
    }),
    makeSignalCard({
      id: 21604,
      ticker: "NVDA",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      confidence: 0.78,
      created_at: "2026-12-20T12:03:00Z",
    }),
    makeSignalCard({
      id: 21605,
      ticker: "MSFT",
      agent_id: 3,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-20T11:45:00Z",
    }),
    makeSignalCard({
      id: 21606,
      ticker: "LLY",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-12-20T11:30:00Z",
    }),
    makeSignalCard({
      id: 21607,
      ticker: "AVGO",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-20T11:15:00Z",
    }),
  ];
}

function makeHkSignals(): SignalCard[] {
  return [
    makeSignalCard({
      id: 21651,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-20T12:00:00Z",
    }),
    makeSignalCard({
      id: 21652,
      ticker: "0700.HK",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 3,
      created_at: "2026-12-20T12:01:00Z",
    }),
    makeSignalCard({
      id: 21653,
      ticker: "0700.HK",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: "2026-12-20T12:02:00Z",
    }),
    makeSignalCard({
      id: 21654,
      ticker: "0700.HK",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-20T12:03:00Z",
    }),
    makeSignalCard({
      id: 21655,
      ticker: "9988.HK",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-20T11:50:00Z",
    }),
    makeSignalCard({
      id: 21656,
      ticker: "1299.HK",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: "2026-12-20T11:40:00Z",
    }),
    makeSignalCard({
      id: 21657,
      ticker: "0005.HK",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-12-20T11:30:00Z",
    }),
  ];
}

function mockAgentGalleryApi(options?: {
  agents?: AgentSummary[];
  signals?: SignalCard[];
  performance?: PerformanceReport;
}) {
  vi.mocked(api.fetchAgents).mockResolvedValue(
    options?.agents ?? BUILTIN_AGENTS,
  );
  vi.mocked(api.fetchPerformance).mockResolvedValue(
    options?.performance ?? makePerformanceReport(),
  );
  const items = options?.signals ?? makeUsSignals();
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

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPortfolioState();
  clearPinnedTickers();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPortfolioState();
  clearPinnedTickers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Block 1: Static Source Hygiene Guards on BOTH Components (4 tests) ───────

describe("Static Source Hygiene Guards — WhatIfPriceSimulator & AgentGallery", () => {
  it("1. enforces ZERO color-mix( anywhere in WhatIfPriceSimulator.tsx and AgentGallery.tsx", () => {
    for (const filePath of TARGET_PATHS) {
      expect(scanLines(filePath, COLOR_MIX_RE)).toEqual([]);
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${path.basename(filePath)} must contain 0 color-mix(`).not.toMatch(
        COLOR_MIX_RE,
      );
    }
  });

  it("2. enforces ZERO .al-glass and ZERO backdrop-blur in WhatIfPriceSimulator.tsx and AgentGallery.tsx", () => {
    for (const filePath of TARGET_PATHS) {
      expect(scanLines(filePath, AL_GLASS_RE)).toEqual([]);
      expect(scanLines(filePath, BACKDROP_BLUR_RE)).toEqual([]);
    }
  });

  it("3. enforces ZERO /10, /15, /20 Tailwind opacity classes and ZERO dark:bg-*-950/ in both components", () => {
    for (const filePath of TARGET_PATHS) {
      expect(scanLines(filePath, TRANSLUCENT_SLASH_RE)).toEqual([]);
      expect(scanLines(filePath, DARK_950_TRANSLUCENT_RE)).toEqual([]);
    }
  });

  it("4. enforces ZERO private host paths, ZERO double checkmarks, and verified solid Light/Dark editorial tokens in both components", () => {
    const requiredTokens = [
      "border-emerald-300",
      "dark:border-emerald-800",
      "border-rose-300",
      "dark:border-rose-800",
      "border-amber-300",
      "dark:border-amber-800",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    ] as const;

    for (const filePath of TARGET_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} must not leak Windows user path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${name} must not leak macOS user path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} must not leak Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${name} must not leak private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} must not contain double checkmarks`).not.toContain(
        DOUBLE_CHECK,
      );
      for (const token of requiredTokens) {
        expect(raw, `${name} must contain solid token ${token}`).toContain(
          token,
        );
      }
    }
  });
});

// ── Block 2: WhatIfPriceSimulator Behavioral RTL Tests (8 tests) ─────────────

describe("WhatIfPriceSimulator — Zero color-mix & Solid Editorial Polish", () => {
  it("5. renders zero color-mix in live DOM across Profit Zone, Breakeven, Risk Band, and Gap Slippage with solid zone pill, P&L tile, and track", () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const zonePill = within(simulator).getByTestId("what-if-zone-pill");
    const pnlTile = within(simulator).getByTestId("what-if-pnl-tile");
    const track = within(simulator).getByTestId("what-if-zone-track");

    // 1. Default Profit Zone -> crisp solid emerald pill & solid active fill
    expect(zonePill).toHaveTextContent("Profit Zone");
    expect(zonePill).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(track.getAttribute("style")).toBeNull();
    expect(within(track).getByTestId("what-if-active-fill")).toHaveClass(
      "bg-emerald-500",
    );
    assertLiveDomClean(simulator);

    // 2. Breakeven (Entry 0R) -> solid neutral slate pill
    fireEvent.click(within(simulator).getByTestId("what-if-preset-entry"));
    expect(zonePill).toHaveTextContent("Breakeven");
    expect(zonePill).toHaveClass("border-[var(--al-outline)]", "bg-slate-100");
    assertLiveDomClean(simulator);

    // 3. Risk Band (Stop -1R) -> crisp solid amber pill & amber active fill
    fireEvent.click(within(simulator).getByTestId("what-if-preset-stop"));
    expect(zonePill).toHaveTextContent("Risk Band");
    expect(zonePill).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );
    expect(within(track).getByTestId("what-if-active-fill")).toHaveClass(
      "bg-amber-500",
    );
    assertLiveDomClean(simulator);

    // 4. Gap Slippage (Gap -5%) -> crisp solid rose pill, rose P&L tile, and rose active fill
    fireEvent.click(within(simulator).getByTestId("what-if-preset-gap5"));
    expect(zonePill).toHaveTextContent("Gap Slippage");
    expect(zonePill).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    expect(pnlTile).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    expect(within(track).getByTestId("what-if-active-fill")).toHaveClass(
      "bg-rose-500",
    );
    assertLiveDomClean(simulator);
  });

  it("6. renders solid brushed-gold presets, conditional Net BE jump pill, and solid Reset button without .al-chip-btn clash", () => {
    savePersonalRiskProfile({ preferredBroker: "IBKR" });

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const r1Btn = within(simulator).getByTestId("what-if-preset-r1");
    const r2Btn = within(simulator).getByTestId("what-if-preset-r2");

    // Active +1R preset uses explicit brushed-gold classes and zero .al-chip-btn
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(r1Btn).toHaveClass(cls);
      expect(r2Btn).not.toHaveClass(cls);
    }
    expect(r1Btn.className).not.toContain("al-chip-btn");
    expect(r2Btn.className).not.toContain("al-chip-btn");

    // Enable Est. Fees -> Net BE pill snaps to $200.08 in brushed gold & shows solid Reset
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    const netBeBtn = within(simulator).getByTestId("what-if-preset-net_be");
    fireEvent.click(netBeBtn);

    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$200.08 (0.0%)",
    );
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(netBeBtn).toHaveClass(cls);
    }

    const resetBtn = within(simulator).getByTestId("what-if-reset-btn");
    expect(resetBtn.className).not.toContain("al-chip-btn");
    expect(resetBtn).toHaveClass("al-print-hide", "print:hidden");
    assertLiveDomClean(simulator);
  });

  it("7. renders Scenario A Pin & live A vs B comparison strip with brushed-gold Pinned A and solid emerald Copy A vs B single-SVG <Check />", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const pinBtn = within(simulator).getByTestId("what-if-pin-btn");

    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveTextContent("Pinned A");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(pinBtn).toHaveClass(cls);
    }

    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));
    expect(pinBtn).toHaveTextContent("Re-Pin A");

    const compareStrip = within(simulator).getByTestId("what-if-compare-strip");
    expect(
      within(compareStrip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("+$10.00 (+4.8%)");
    expect(
      within(compareStrip).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("+1.00R");

    const copyCompareBtn = within(compareStrip).getByTestId(
      "what-if-copy-compare-btn",
    );
    await act(async () => {
      fireEvent.click(copyCompareBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyCompareBtn).toHaveTextContent("Copied A/B");
    expect(copyCompareBtn).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-emerald-950",
    );
    expect(copyCompareBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyCompareBtn.textContent ?? "").not.toMatch(/[✓✔☑]/);

    // Jump to A returns to $210.00 cleanly
    fireEvent.click(within(compareStrip).getByTestId("what-if-jump-pin-btn"));
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$210.00 (+5.0%)",
    );
    assertLiveDomClean(simulator);
  });

  it("8. masks P&L, fees, and A vs B deltas via Hide $ brushed-gold privacy toggle and redacts exports to [Hidden]", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        shares={100}
        direction="LONG"
        accountSize={250_000}
        boardLotSize={100}
        boardLots={1}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));

    const privacyBtn = within(simulator).getByTestId("what-if-privacy-btn");
    fireEvent.click(privacyBtn);

    expect(privacyBtn).toHaveTextContent("Show $");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(privacyBtn).toHaveClass(cls);
    }
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent("••••");
    expect(within(simulator).getByTestId("whatif-net-pnl")).toHaveTextContent("••••");
    expect(
      within(simulator).getByTestId("what-if-compare-delta-pnl"),
    ).toHaveTextContent("••••");

    await act(async () => {
      fireEvent.click(within(simulator).getByTestId("what-if-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(expect.stringContaining("[Hidden]"));
    expect(copySpy.mock.calls[0]?.[0]).not.toContain("5,000");

    fireEvent.click(within(simulator).getByTestId("what-if-save-note-btn"));
    const note = getTickerNote("0700.HK");
    expect(note?.note).toContain("[Hidden]");
    expect(note?.note).not.toContain("5,000");
    assertLiveDomClean(simulator);
  });

  it("9. steps HKEX 0700.HK Rule 501 spread ticks accurately across band boundaries and commits snapped direct price input", () => {
    const view100 = render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={95}
        stopPrice={90}
        shares={100}
        direction="LONG"
        accountSize={250_000}
        boardLotSize={100}
        boardLots={1}
      />,
    );

    // HK$100.00 - 1 Rule 501 tick -> HK$99.95
    const sim100 = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(sim100).getByTestId("what-if-step-down"));
    expect(within(sim100).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$99.95 (+5.2%)",
    );
    expect(isValidHkexTick(99.95)).toBe(true);
    assertLiveDomClean(sim100);
    view100.unmount();

    // HK$380.00 + 1 Rule 501 tick -> HK$380.20; direct input "382.13" snaps to HK$382.20
    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={360}
        stopPrice={340}
        shares={100}
        direction="LONG"
        accountSize={250_000}
        boardLotSize={100}
        boardLots={1}
      />,
    );

    const sim380 = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(sim380).getByTestId("what-if-step-up"));
    expect(within(sim380).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$380.20 (+5.6%)",
    );
    expect(isValidHkexTick(380.2)).toBe(true);

    const directInput = within(sim380).getByTestId("what-if-direct-price-input");
    fireEvent.change(directInput, { target: { value: "HK$382.13" } });
    fireEvent.keyDown(directInput, { key: "Enter" });
    expect(within(sim380).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$382.20 (+6.2%)",
    );
    expect(isValidHkexTick(382.2)).toBe(true);
    assertLiveDomClean(sim380);
  });

  it("10. renders Arm Alert, Copy What-If, and Save to Note in solid emerald borders with single-SVG <Check /> and zero duplicate checkmarks", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const armBtn = within(simulator).getByTestId("what-if-arm-alert-btn");
    const copyBtn = within(simulator).getByTestId("what-if-copy-btn");
    const saveBtn = within(simulator).getByTestId("what-if-save-note-btn");

    fireEvent.click(armBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    fireEvent.click(saveBtn);

    expect(armBtn).toHaveTextContent("Alert Armed");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(saveBtn).toHaveTextContent("Saved to Note");

    for (const btn of [armBtn, copyBtn, saveBtn]) {
      expect(btn).toHaveClass(
        "border-emerald-300",
        "bg-emerald-50",
        "dark:border-emerald-800",
      );
      expect(btn.querySelectorAll("svg")).toHaveLength(1);
      expect(btn.textContent ?? "").not.toMatch(/[✓✔☑]/);
    }
    expect(armBtn).toHaveClass("dark:bg-[#0d241b]");
    expect(copyBtn).toHaveClass("dark:bg-[#0d241b]");
    expect(saveBtn).toHaveClass("dark:bg-emerald-950");
    assertLiveDomClean(simulator);
  });

  it("11. supports SHORT setups (TSLA) with mirrored solid zone track, brushed-gold presets, and Net BE below entry", () => {
    render(
      <WhatIfPriceSimulator
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        shares={25}
        direction="SHORT"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    expect(simulator).toHaveAttribute("data-direction", "SHORT");
    expect(within(simulator).getByTestId("what-if-zone-pill")).toHaveTextContent(
      "Profit Zone",
    );

    // Gap -5% on SHORT jumps above stop -> solid rose Gap Slippage
    fireEvent.click(within(simulator).getByTestId("what-if-preset-gap5"));
    expect(within(simulator).getByTestId("what-if-zone-pill")).toHaveTextContent(
      "Gap Slippage",
    );
    expect(within(simulator).getByTestId("what-if-pnl-tile")).toHaveClass(
      "border-rose-300",
      "dark:border-rose-800",
    );

    // Est. Fees ON -> Net BE snaps below $200 entry to $199.84
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-net_be"));
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$199.84 (-0.1%)",
    );
    assertLiveDomClean(simulator);
  });

  it("12. enforces mobile 390x844 wrapping, print:hidden, zero nested interactives, and clean DOM across all active panels", () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    fireEvent.click(within(simulator).getByTestId("what-if-pin-btn"));
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r2"));

    expect(simulator).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(within(simulator).getByTestId("what-if-action-bar")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(within(simulator).getByTestId("what-if-compare-strip")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    expect(within(simulator).getByTestId("whatif-fee-breakdown")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    assertLiveDomClean(simulator);
  });
});

// ── Block 3: AgentGallery Behavioral RTL Tests (8 tests) ─────────────────────

describe("AgentGallery — Zero color-mix & Solid Editorial Polish", () => {
  it("13. renders Analysts tab with zero color-mix across unique Top Performing Desk, partial-tie Tied #1, and expanded Playbook drawer", async () => {
    // 1. Unique leader + expanded Playbook drawer
    mockAgentGalleryApi();
    const first = renderAgentGallery();

    const topBadge = await screen.findByTestId("top-performing-desk-badge");
    expect(topBadge).toHaveTextContent("Top Performing Desk");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(topBadge).toHaveClass(cls);
    }

    fireEvent.click(
      screen.getByRole("button", { name: /View Supply Chain Analyst playbook/i }),
    );
    const playbook = screen.getByTestId("agent-playbook-1");
    const primaryBadge = within(playbook).getByText("PageIndex Filings");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(primaryBadge).toHaveClass(cls);
    }
    assertLiveDomClean(first.container);
    first.unmount();

    // 2. Partial tie (2 of 4 scored desks) -> solid amber border + brushed-gold Tied #1
    mockAgentGalleryApi({
      performance: makePerformanceReport({
        by_agent: [
          { key: "Supply Chain Analyst", n: 4, correct: 3, hit_rate: 0.75 },
          { key: "Momentum Analyst", n: 4, correct: 3, hit_rate: 0.75 },
          { key: "Value Analyst", n: 4, correct: 2, hit_rate: 0.5 },
          { key: "Risk Analyst", n: 4, correct: 1, hit_rate: 0.25 },
        ],
      }),
    });
    const second = renderAgentGallery();
    const tiedBadges = await screen.findAllByTestId("top-performing-desk-badge");
    expect(tiedBadges).toHaveLength(2);
    for (const badge of tiedBadges) {
      expect(badge).toHaveTextContent("Tied #1");
      expect(badge).toHaveClass(
        "border-amber-300",
        "bg-[#fef9eb]",
        "dark:border-amber-800",
        "dark:bg-[#241d0c]",
      );
    }
    assertLiveDomClean(second.container);
  });

  it("14. renders solid brushed-gold Analysts | Conviction Sandbox tabs with WAI-ARIA ArrowRight/ArrowLeft switching", async () => {
    mockAgentGalleryApi();
    const { container } = renderAgentGallery();

    const tablist = await screen.findByTestId("agents-workspace-tabs");
    const analystsTab = screen.getByTestId("agents-tab-analysts");
    const sandboxTab = screen.getByTestId("agents-tab-sandbox");

    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(analystsTab).toHaveClass(cls);
      expect(sandboxTab).not.toHaveClass(cls);
    }

    analystsTab.focus();
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(sandboxTab).toHaveAttribute("aria-selected", "true");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(sandboxTab).toHaveClass(cls);
    }
    expect(await screen.findByTestId("desk-weighting-sandbox")).toBeInTheDocument();
    assertLiveDomClean(container);

    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    expect(analystsTab).toHaveAttribute("aria-selected", "true");
    assertLiveDomClean(container);
  });

  it("15. renders brushed-gold directory filter & sort pills and solid rose delete error alert with zero /10 opacity", async () => {
    mockAgentGalleryApi({ agents: [...BUILTIN_AGENTS, CUSTOM_AGENT] });
    vi.mocked(api.deleteAgent).mockRejectedValue(
      new Error("Custom analyst delete failed"),
    );
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const { container } = renderAgentGallery();

    const customFilter = await screen.findByTestId("agent-filter-custom");
    const hitRateSort = screen.getByTestId("agent-sort-hit_rate");

    fireEvent.click(customFilter);
    fireEvent.click(hitRateSort);

    for (const btn of [customFilter, hitRateSort]) {
      expect(btn).toHaveAttribute("aria-pressed", "true");
      for (const cls of BRUSHED_GOLD_CLASSES) {
        expect(btn).toHaveClass(cls);
      }
    }

    // Trigger delete error -> renders solid rose editorial alert with zero /10
    fireEvent.click(
      screen.getByRole("button", { name: `Delete ${CUSTOM_AGENT.name}` }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Custom analyst delete failed");
    expect(alert).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    assertLiveDomClean(container);
  });

  it("16. renders all 3 Agent Maker starter template pills with solid brushed-gold active fill and opaque form inputs", async () => {
    mockAgentGalleryApi();
    const { container } = renderAgentGallery();

    const strip = await screen.findByTestId("agent-maker-templates");
    expect(within(strip).getAllByRole("button")).toHaveLength(3);

    for (const tpl of AGENT_MAKER_STARTER_TEMPLATES) {
      const btn = within(strip).getByTestId(`agent-template-${tpl.id}`);
      fireEvent.click(btn);
      expect(btn).toHaveAttribute("aria-pressed", "true");
      for (const cls of BRUSHED_GOLD_CLASSES) {
        expect(btn).toHaveClass(cls);
      }
      expect(screen.getByLabelText("Agent name")).toHaveValue(tpl.name);
      expect(screen.getByLabelText("Agent instructions")).toHaveValue(
        tpl.skillContent,
      );
    }

    assertLiveDomClean(container);
  });

  it("17. renders Conviction Sandbox with zero color-mix across selected ticker count pill, Verdict shift badge, Save Weights, and Copy Desk Weights", async () => {
    mockAgentGalleryApi();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderAgentGallery();
    fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");

    // Selected NVDA chip count badge uses solid warm gold (zero bg-black/15)
    const nvdaChip = within(
      within(sandbox).getByRole("group", { name: /Covered tickers/i }),
    ).getByRole("button", { name: /NVDA/i });
    expect(nvdaChip.innerHTML).not.toContain("bg-black/15");
    expect(nvdaChip.innerHTML).toContain("bg-[#f5e7be]");

    // Risk-First surfaces solid brushed-gold Verdict shift badge
    fireEvent.click(within(sandbox).getByRole("button", { name: "Risk-First" }));
    const shiftBadge = within(sandbox).getByTestId("sandbox-verdict-shift-badge");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(shiftBadge).toHaveClass(cls);
    }

    // Save Weights & Copy Desk Weights flip to solid emerald borders with zero color-mix
    const saveWeightsBtn = within(sandbox).getByTestId("agents-save-weights-btn");
    const copyBtn = within(sandbox).getByTestId("agents-copy-sandbox-btn");

    fireEvent.click(saveWeightsBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(saveWeightsBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(saveWeightsBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveWeightsBtn.textContent ?? "").not.toMatch(/[✓✔☑]/);

    expect(copyBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(copyBtn).toHaveTextContent("✓ Copied weights");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(0);

    assertLiveDomClean(container);
  });

  it("18. renders 4-Regime Sensitivity Matrix with brushed-gold rows, Pin star toggle, and Save to Note solid emerald single-SVG <Check />", async () => {
    mockAgentGalleryApi();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = renderAgentGallery();
    fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const matrix = within(sandbox).getByTestId("agents-preset-comparison");

    // Click Risk-First regime row -> moves brushed-gold highlight
    const riskRow = within(matrix).getByTestId("agents-regime-row-risk_first");
    fireEvent.click(riskRow);
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(riskRow).toHaveClass(cls);
    }

    // Toggle Pin -> brushed gold filled star + persists in pinned-tickers-store
    const pinBtn = within(matrix).getByTestId("agents-pin-ticker-btn");
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(readPinnedTickers()).toEqual(["NVDA"]);
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(pinBtn).toHaveClass(cls);
    }

    // Click Save to Note -> solid emerald border, single-SVG <Check />, zero literal ✓
    soundSpy.mockClear();
    const saveNoteBtn = within(matrix).getByTestId("agents-save-regime-note-btn");
    fireEvent.click(saveNoteBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveNoteBtn).toHaveTextContent("Saved");
    expect(saveNoteBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(saveNoteBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveNoteBtn.textContent ?? "").not.toMatch(/[✓✔☑]/);
    expect(getTickerNote("NVDA")?.note).toContain("NVDA · MIXED (-6)");

    assertLiveDomClean(container);
  });

  it("19. verifies HKEX 0700.HK parity in Conviction Sandbox (700 shorthand search, In Book filter, canonical pin & note, zero color-mix)", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    upsertPortfolioHolding({ ticker: "700.HK", shares: 200, avgCost: 360 });
    togglePinnedTicker("700.HK");
    mockAgentGalleryApi({
      signals: makeHkSignals(),
      performance: makePerformanceReport({
        by_market: [{ key: "hk", n: 4, correct: 3, hit_rate: 0.75 }],
      }),
    });

    const { container } = renderAgentGallery();
    fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");

    const inBookBtn = within(sandbox).getByTestId("agent-sandbox-inbook-filter");
    expect(inBookBtn).toHaveTextContent("In Book (1)");
    fireEvent.click(inBookBtn);
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(inBookBtn).toHaveClass(cls);
    }

    const searchInput = within(sandbox).getByTestId("agent-sandbox-search-input");
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(
      within(sandbox).getByTestId("agents-ticker-in-book-0700.HK"),
    ).toHaveTextContent("In Book");
    expect(
      within(sandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    const pinBtn = within(sandbox).getByTestId("agents-pin-ticker-btn");
    expect(pinBtn).toHaveTextContent("Pinned");

    fireEvent.click(within(sandbox).getByTestId("agents-save-regime-note-btn"));
    await waitFor(() => {
      expect(getTickerNote("0700.HK")?.note).toContain("0700.HK");
    });

    assertLiveDomClean(container);
  });

  it("20. enforces mobile 390x844 wrapping, zero nested interactive controls, zero duplicate DOM IDs, and clean DOM across both tabs", async () => {
    mockAgentGalleryApi({ agents: [...BUILTIN_AGENTS, CUSTOM_AGENT] });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 135 });

    const { container } = renderAgentGallery();
    await screen.findByTestId("agent-cards-grid");

    const assertUniqueIds = () => {
      const ids = Array.from(container.querySelectorAll("[id]")).map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
    };

    // Analysts tab layout & hygiene
    expect(screen.getByTestId("agents-workspace-tabs")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("agent-directory-controls")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("agent-maker-templates")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    assertUniqueIds();
    assertLiveDomClean(container);

    // Switch to Conviction Sandbox tab & verify mobile stacking + hygiene
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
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
    assertUniqueIds();
    assertLiveDomClean(container);
  });
});
