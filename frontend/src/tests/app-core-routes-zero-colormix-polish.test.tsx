/**
 * Historic Milestone Cycle 220 — Track 220A (`291st` Vitest Suite, EXACTLY 20 focused tests):
 * 100% Zero `color-mix(` Complete Sweep & Solid Museum-Editorial Light/Dark Polish
 * Across the 3 Core High-Traffic App Router Pages (`/signals`, `/performance`, `/reports`),
 * Including Cycle 217's Live-QA P2 Visual Fix on `/performance` Row
 * `Inspect <TICKER> house verdict` Buttons.
 *
 * Structure (20 tests):
 * - Block 1 — Static Source Hygiene Guards Across All 3 Core Pages (4 tests):
 *   1. Strictly `0` `color-mix(` occurrences (raw & comment-stripped) across `signals/page.tsx`,
 *      `performance/page.tsx`, and `reports/page.tsx` (with non-vacuity check).
 *   2. Strictly `0` `.al-glass`, `0` `backdrop-blur`, `0` `/10`/`/15`/`/20` translucent Tailwind
 *      opacity utilities, `0` `bg-red-50/90`, and `0` `dark:bg-*-950/` across all 3 pages.
 *   3. Strict Next.js 16 default-only exports (static + runtime) on all 3 core `page.tsx` files.
 *   4. Strictly `0` private host paths/handles, `0` duplicate checkmarks, and verified presence
 *      of required solid Light/Dark editorial classes across all 3 pages.
 * - Block 2 — Behavioral RTL on `/signals` (6 tests):
 *   5. `SignalsScopeToggle` active brushed-gold pill, Live Signal Pulse dot solid ring, and
 *      brushed-gold `Filings` badge render with `0` `color-mix(` in DOM.
 *   6. Personal `In Book` / `Pinned` quick filters and Card View `In Book` / `Note` badges render
 *      solid brushed-gold Light/Dark tokens with `0` `color-mix(`.
 *   7. Compact View keyboard-focused `SignalRow` (`border-[var(--al-gold)]`) and inline `In Book`
 *      / `Note` row badges render solid brushed-gold with `0` `color-mix(`.
 *   8. `signals-copy-ledger-btn` (solid emerald border preserving legacy `--al-green-*`) and
 *      `signals-copy-digest-btn` (solid emerald Light/Dark + single Check SVG) with `0` `color-mix(`.
 *   9. Quick-Inspect Drawer `Copy Brief` flips to solid emerald Light/Dark with single Check SVG,
 *      zero literal checkmark, and `0` `color-mix(` in drawer DOM.
 *  10. HKEX (`0700.HK`) scope parity, mobile `390×844` wrap safety, `0` nested interactive controls,
 *      and `0` `color-mix(` / `.al-glass` / `backdrop-blur` across `/signals`.
 * - Block 3 — Behavioral RTL on `/performance` (5 tests):
 *  11. Upgraded solid brushed-gold `Inspect <TICKER> house verdict` row buttons (Cycle 217 P2 fix)
 *      render Light/Dark classes with `0` `color-mix(`, remain distinct from specialist buttons,
 *      and open `HouseVerdictInspectDrawer` bound to `verdict_id`.
 *  12. Deep Analytics `BreakdownTable` active row (`shadow-xs`), `Active` badge, and
 *      `ActiveFilterBanner` + chips render solid brushed-gold with `0` `color-mix(`.
 *  13. Per-Ticker Attribution selected row (`shadow-xs`), `ticker-attribution-active-badge`, and
 *      `calls-ticker-badge` render solid brushed-gold with `0` `color-mix(`.
 *  14. `performance-copy-record-btn` confirms with solid emerald border preserving legacy
 *      `--al-green-*` tokens, single literal checkmark (zero SVG), and `0` `color-mix(`.
 *  15. HKEX (`0700.HK`) house verdict row button & drawer parity, mobile wrap safety, `0` nested
 *      interactive controls, and `0` `color-mix(` / `.al-glass` / `backdrop-blur`.
 * - Block 4 — Behavioral RTL on `/reports` (5 tests):
 *  16. `ArchiveScopeToggle` (`All / US / HKEX`) active brushed-gold pill transitions cleanly across
 *      scopes with `0` `color-mix(` in DOM.
 *  17. Report row covered-tickers footer tray renders solid `bg-slate-50 dark:bg-[#0f172a]` and
 *      directional stance dots use solid Tailwind semantic rings with `0` `boxShadow` `color-mix(`.
 *  18. `reports-copy-digest-btn` confirms with solid emerald border preserving legacy
 *      `--al-green-*` tokens, single literal checkmark (zero SVG), and `0` `color-mix(`.
 *  19. Empty report archive state renders solid brushed-gold icon container with `0` `color-mix(`.
 *  20. HKEX (`0700.HK`) archive personal filters/badges, mobile wrap safety, `0` nested `a button` /
 *      `button a`, and `0` `color-mix(` / `.al-glass` / `backdrop-blur`.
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

import * as SignalsPageModule from "@/app/signals/page";
import SignalsPage from "@/app/signals/page";
import * as PerformancePageModule from "@/app/performance/page";
import PerformancePage from "@/app/performance/page";
import * as ReportsPageModule from "@/app/reports/page";
import ReportsPage from "@/app/reports/page";
import * as api from "@/lib/api";
import type {
  MarketSectorCatalogResponse,
  PerformanceCall,
  PerformanceReport,
} from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  ChiefVerdict,
  ReportSummary,
  Signal,
  SignalCard,
} from "@/types/api";

let mockedPathname = "/signals";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchSignals: vi.fn(),
    fetchAgents: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchPerformance: vi.fn(),
    resolveOutcomes: vi.fn(),
    fetchStoredChiefVerdict: vi.fn(),
    fetchChiefVerdict: vi.fn(),
    fetchReports: vi.fn(),
    fetchMarketSectorCatalog: vi.fn(),
    fetchWatchlist: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    fetchMarketFx: vi.fn(),
  };
});

// ── Static Hygiene Constants & Helpers ───────────────────────────────────────

const APP_ROOT = path.resolve(__dirname, "../app");
const SIGNALS_PAGE_PATH = path.join(APP_ROOT, "signals", "page.tsx");
const PERFORMANCE_PAGE_PATH = path.join(APP_ROOT, "performance", "page.tsx");
const REPORTS_PAGE_PATH = path.join(APP_ROOT, "reports", "page.tsx");

const OWNED_PAGE_PATHS = [
  SIGNALS_PAGE_PATH,
  PERFORMANCE_PAGE_PATH,
  REPORTS_PAGE_PATH,
] as const;

const GOLD_SOLID_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const EMERALD_SOLID_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const COLOR_MIX_TOKEN = ["color", "mix"].join("-");
const COLOR_MIX_RE = new RegExp(`${COLOR_MIX_TOKEN}\\s*\\(`, "i");
const FORBIDDEN_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const FORBIDDEN_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_SLASH_OPACITY_RE =
  /(?:bg|border|text|ring|from|to|via|divide|outline)-[a-zA-Z0-9[\]()_-]+\/(?:10|15|20)\b/;
const DOM_TRANSLUCENT_SURFACE_OPACITY_RE =
  /(?:^|\s)(?:dark:)?(?:bg|border)-[a-zA-Z0-9[\]()_-]+\/(?:10|15|20)\b/;
const RED_50_90_RE = /bg-red-50\/90\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertTokens(el: Element, tokens: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of tokens) {
    expect(cls).toContain(token);
  }
}

function assertGoldSolid(el: Element): void {
  assertTokens(el, GOLD_SOLID_CLASSES);
  expect(el.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
}

function assertDomZeroColorMixGlassBlur(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(cls).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(cls).not.toMatch(DOM_TRANSLUCENT_SURFACE_OPACITY_RE);
    expect(cls).not.toMatch(RED_50_90_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertZeroDuplicateCheckmarksInButtons(root: HTMLElement): void {
  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const text = btn.textContent ?? "";
    expect(text).not.toContain(DOUBLE_CHECK);
    if (text.includes("✓")) {
      expect(btn.querySelectorAll("svg")).toHaveLength(0);
    }
  }
}

function assertMobileWrapSafe(root: HTMLElement): void {
  expect(root.querySelectorAll(".min-w-0").length).toBeGreaterThan(0);
  expect(root.querySelectorAll(".flex-wrap").length).toBeGreaterThan(0);
  expect(root.querySelectorAll(".max-w-full").length).toBeGreaterThan(0);
}

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function MarketSwitchHarness({ children }: { children: React.ReactNode }) {
  const { market, setMarket } = useMarket();
  return (
    <>
      <button
        type="button"
        data-testid="track-220a-market-toggle"
        onClick={() => setMarket(market === "us" ? "hk" : "us")}
      >
        Market: {market}
      </button>
      {children}
    </>
  );
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

// ── Fixtures ─────────────────────────────────────────────────────────────────

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & foundry checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Valuation & margin durability",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Momentum Analyst",
    description: "Price trend & technicals",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside catalysts & tail risk",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  return {
    id: 22001,
    ticker,
    run_id: "run-220a",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: isHk
      ? "WeChat Video Accounts AI ad ranking lifts gross profit growth."
      : "Blackwell rack deliveries accelerate hyperscaler datacenter revenue.",
    key_catalyst: isHk
      ? "Mini-shop GMV expands 24% YoY across domestic channels."
      : "CoWoS wafer capacity ramp beats Q4 allocation targets.",
    key_risk: isHk
      ? "Daily close below HK$388 breaks 50d trend support."
      : "Daily close below $180 invalidates near-term breakout.",
    confidence: 0.91,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "Packaging capacity booked." },
    ],
    sources: [
      {
        id: "src-220a-1",
        url: "https://www.sec.gov/nvda-10k",
        title: `${ticker} Form 10-K`,
        domain: "sec.gov",
        verified: true,
        page_number: 18,
        section_path: "Item 7 > Revenue",
        retrieval_method: "page_index",
      },
    ],
    rag_metadata: {
      total_results: 1,
      page_index_hits: 1,
      hybrid_hits: 0,
      memory_hits: 0,
    },
    numerical_claims: [],
    sector_context: isHk ? "HK Internet" : "AI & Semiconductors",
    created_at: "2026-12-20T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

const US_SIGNAL_CARDS: SignalCard[] = [
  makeSignalCard({ id: 22001, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
  makeSignalCard({
    id: 22002,
    ticker: "MSFT",
    agent_id: 2,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.82,
    one_line: "Azure AI bookings remain steady against capex depreciation.",
    created_at: "2026-12-20T11:30:00Z",
  }),
  makeSignalCard({
    id: 22003,
    ticker: "INTC",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.84,
    one_line: "Foundry gross margin pressure persists into second half.",
    created_at: "2026-12-20T11:00:00Z",
  }),
];

const HK_SIGNAL_CARDS: SignalCard[] = [
  makeSignalCard({
    id: 22004,
    ticker: "0700.HK",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    confidence: 0.89,
    created_at: "2026-12-20T10:00:00Z",
  }),
];

function makeChiefVerdict(
  overrides: Partial<ChiefVerdict> = {},
): ChiefVerdict {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.endsWith(".HK");
  return {
    ticker,
    action: "BUY",
    conviction: 4,
    deciding_reason: isHk
      ? "WeChat ad load acceleration and gaming margin recovery outweigh macro drag."
      : "GB200 rack ramp and CoWoS expansion support durable earnings upside.",
    summary: isHk
      ? "Desks align constructively on Tencent margin expansion."
      : "Three of four desks align constructively on AI compute demand.",
    agreement: "mixed",
    dissent: "Risk Analyst flags licensing timing uncertainty.",
    risk_assessment: "Bounded downside backed by backlog visibility.",
    analysts: [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "Packaging utilization expands steadily.",
      },
      {
        agent_id: 4,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 2,
        one_line: "Regulatory review remains a watch item.",
      },
    ],
    generated_at: "2026-12-19T10:30:00Z",
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Near-term momentum remains constructive.",
        window: "5d",
      },
    },
    ...overrides,
  };
}

function makePerformanceReport(market: "us" | "hk" = "us"): PerformanceReport {
  const isHk = market === "hk";
  const calls: PerformanceCall[] = isHk
    ? [
        {
          id: 301,
          source: "analyst",
          ticker: "0700.HK",
          agent_name: "Supply Chain Analyst",
          direction: "BULLISH",
          conviction: 5,
          change_pct: 3.4,
          excess_return_pct: 1.8,
          correct: true,
          created_at: "2026-12-12",
          signal_card_id: 22004,
          market: "hk",
        },
        {
          id: 401,
          source: "house",
          ticker: "0700.HK",
          agent_name: null,
          direction: "BUY",
          conviction: 4,
          change_pct: 4.1,
          excess_return_pct: 2.3,
          correct: true,
          created_at: "2026-12-13",
          signal_card_id: null,
          verdict_id: 401,
          market: "hk",
        },
      ]
    : [
        {
          id: 101,
          source: "analyst",
          ticker: "NVDA",
          agent_name: "Supply Chain Analyst",
          direction: "BULLISH",
          conviction: 4,
          change_pct: 3.1,
          excess_return_pct: 1.4,
          correct: true,
          created_at: "2026-12-12",
          signal_card_id: 22001,
          market: "us",
        },
        {
          id: 201,
          source: "house",
          ticker: "NVDA",
          agent_name: null,
          direction: "BUY",
          conviction: 4,
          change_pct: 4.3,
          excess_return_pct: 2.15,
          correct: true,
          created_at: "2026-12-13",
          signal_card_id: null,
          verdict_id: 201,
          market: "us",
        },
        {
          id: 202,
          source: "house",
          ticker: "MSFT",
          agent_name: null,
          direction: "HOLD",
          conviction: 3,
          change_pct: -1.1,
          excess_return_pct: -0.6,
          correct: false,
          created_at: "2026-12-14",
          signal_card_id: null,
          verdict_id: 202,
          market: "us",
        },
      ];

  const scored = calls.filter((c) => c.correct != null);
  const correct = calls.filter((c) => c.correct === true);
  const hitRate = scored.length > 0 ? correct.length / scored.length : null;

  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: calls.length,
      scored: scored.length,
      pending: 0,
      correct: correct.length,
      directional_scored: scored.length,
      directional_correct: correct.length,
      neutral_scored: 0,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: hitRate,
    directional_hit_rate: hitRate,
    wilson_low: 0.38,
    wilson_high: 0.96,
    p_value_vs_coin: 0.31,
    significant: false,
    avg_followed_return_pct: 2.5,
    median_followed_return_pct: 3.1,
    avg_excess_followed_pct: 1.2,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.6,
      momentum: 0.55,
      benchmark_avg_pct: 1.1,
    },
    brier_score: 0.18,
    information_coefficient: 0.34,
    calibration: [],
    by_agent: [
      {
        key: "Supply Chain Analyst",
        n: 1,
        correct: 1,
        hit_rate: 1.0,
      },
      {
        key: "Risk Analyst",
        n: 1,
        correct: 0,
        hit_rate: 0.0,
      },
    ],
    by_source: [
      { key: "analyst", n: 1, correct: 1, hit_rate: 1.0 },
      { key: "house", n: isHk ? 1 : 2, correct: 1, hit_rate: isHk ? 1.0 : 0.5 },
    ],
    by_market: [
      {
        key: market,
        n: scored.length,
        correct: correct.length,
        hit_rate: hitRate,
      },
    ],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-12", equity: 1.031 },
      { date: "2026-12-13", equity: 1.075 },
    ],
    max_drawdown_pct: 1.1,
    sharpe: 1.52,
    turnover: scored.length,
    cost_per_correct_usd: 0.014,
    estimated_cost_usd: 0.04,
    alerts: [],
    latest: {},
    calls,
  };
}

const US_REPORTS: ReportSummary[] = [
  {
    id: 901,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-12-20T08:00:00Z",
    confidence_score: 9,
    validation_status: "PASSED",
    news_used: 14,
    status: "active",
  },
  {
    id: 902,
    sector_id: "cloud_software",
    sector_name: "Cloud & Software",
    created_at: "2026-12-19T08:00:00Z",
    confidence_score: 8,
    validation_status: "PASSED",
    news_used: 10,
    status: "active",
  },
];

const HK_REPORTS: ReportSummary[] = [
  {
    id: 903,
    sector_id: "hk_tech",
    sector_name: "HK Internet & Hang Seng TECH",
    created_at: "2026-12-20T07:30:00Z",
    confidence_score: 8,
    validation_status: "PASSED",
    news_used: 12,
    status: "active",
  },
];

const US_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_semiconductors",
      name: "Semiconductors",
      instrument: "SOXX",
      instrument_name: "iShares Semiconductor ETF",
      constituents: ["NVDA", "TSM", "INTC"],
    },
    {
      id: "us_technology",
      name: "Technology",
      instrument: "XLK",
      instrument_name: "Technology Select Sector SPDR",
      constituents: ["MSFT"],
    },
  ],
};

const HK_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    {
      id: "hk_tech",
      name: "Hang Seng TECH",
      instrument: "3033.HK",
      instrument_name: "CSOP Hang Seng TECH ETF",
      constituents: ["0700.HK"],
    },
  ],
};

function makeReportSignal(
  id: number,
  ticker: string,
  signal: Signal,
): SignalCard {
  return makeSignalCard({
    id,
    ticker,
    signal,
    agent_id: 1,
    conviction: 4,
    confidence: 0.88,
  });
}

const REPORT_SIGNALS: SignalCard[] = [
  makeReportSignal(22101, "NVDA", "BULLISH"),
  makeReportSignal(22102, "TSM", "NEUTRAL"),
  makeReportSignal(22103, "INTC", "BEARISH"),
  makeReportSignal(22104, "MSFT", "BULLISH"),
  makeReportSignal(22105, "0700.HK", "BULLISH"),
];

function setupDefaultMocks(): void {
  vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
  vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
    if (params?.market === "hk") {
      return {
        items: HK_SIGNAL_CARDS,
        total: HK_SIGNAL_CARDS.length,
        page: params.page ?? 1,
        page_size: params.page_size ?? 12,
      };
    }
    if (params?.market === undefined) {
      const combined = [...US_SIGNAL_CARDS, ...HK_SIGNAL_CARDS];
      return {
        items: combined,
        total: combined.length,
        page: params?.page ?? 1,
        page_size: params?.page_size ?? 12,
      };
    }
    return {
      items: US_SIGNAL_CARDS,
      total: US_SIGNAL_CARDS.length,
      page: params.page ?? 1,
      page_size: params.page_size ?? 12,
    };
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(US_SIGNAL_CARDS[0]);
  vi.mocked(api.fetchPerformance).mockImplementation(async (params) =>
    makePerformanceReport(params?.market === "hk" ? "hk" : "us"),
  );
  vi.mocked(api.fetchStoredChiefVerdict).mockImplementation(async (ticker) =>
    makeChiefVerdict({ ticker }),
  );
  vi.mocked(api.fetchChiefVerdict).mockImplementation(async (ticker) =>
    makeChiefVerdict({ ticker }),
  );
  vi.mocked(api.fetchReports).mockImplementation(async (params) => {
    if (params?.market === "hk") {
      return {
        items: HK_REPORTS,
        total: HK_REPORTS.length,
        page: params.page ?? 1,
        page_size: params.page_size ?? 15,
      };
    }
    if (params?.market === undefined) {
      const all = [...US_REPORTS, ...HK_REPORTS];
      return {
        items: all,
        total: all.length,
        page: params?.page ?? 1,
        page_size: params?.page_size ?? 15,
      };
    }
    return {
      items: US_REPORTS,
      total: US_REPORTS.length,
      page: params.page ?? 1,
      page_size: params.page_size ?? 15,
    };
  });
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (mkt) =>
    mkt === "hk" ? HK_CATALOG : US_CATALOG,
  );
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-20T12:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766232000,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    as_of: "2026-12-20T12:00:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    regime_note: "Constructive breadth and calm implied volatility.",
    vix_level: 14.8,
    indices: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-20T12:00:00Z",
    source: "yfinance",
    cached: true,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  mockedPathname = "/signals";
  setupDefaultMocks();
});

afterEach(() => {
  cleanup();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1: Static Source Hygiene Guards Across All 3 Core Pages (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Hygiene Guards (signals, performance, reports)", () => {
  // 1
  it("1. enforces strictly 0 color-mix( occurrences (raw & comment-stripped) across signals, performance, and reports pages (non-vacuous)", () => {
    const syntheticWash = `borderColor: "${COLOR_MIX_TOKEN}(in srgb, var(--al-gold) 45%, var(--al-outline))"`;
    expect(COLOR_MIX_RE.test(syntheticWash)).toBe(true);

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      expect(raw, `${path.basename(path.dirname(filePath))}/page.tsx raw`).not.toMatch(
        COLOR_MIX_RE,
      );
      expect(
        stripped,
        `${path.basename(path.dirname(filePath))}/page.tsx stripped`,
      ).not.toMatch(COLOR_MIX_RE);
    }
  });

  // 2
  it("2. enforces 0 .al-glass, 0 backdrop-blur, 0 /10 /15 /20 translucent opacity utilities, 0 bg-red-50/90, and 0 dark:bg-*-950/ across all 3 pages", () => {
    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      const label = `${path.basename(path.dirname(filePath))}/page.tsx`;

      expect(stripped, `${label} .al-glass`).not.toMatch(FORBIDDEN_GLASS_RE);
      expect(stripped, `${label} backdrop-blur`).not.toMatch(FORBIDDEN_BLUR_RE);
      expect(stripped, `${label} /10 /15 /20`).not.toMatch(
        TRANSLUCENT_SLASH_OPACITY_RE,
      );
      expect(stripped, `${label} bg-red-50/90`).not.toMatch(RED_50_90_RE);
      expect(stripped, `${label} dark:bg-*-950/`).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
    }
  });

  // 3
  it("3. enforces strict Next.js 16 default-only exports (static + runtime) on all 3 core App Router pages", () => {
    const namedExportRe =
      /^\s*export\s+(?:async\s+)?(?:function|const|let|var|type|interface|class|\{)/m;

    for (const filePath of OWNED_PAGE_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped).not.toMatch(namedExportRe);
      expect(stripped).toMatch(/export\s+default\s+function\s+/);
    }

    expect(Object.keys(SignalsPageModule)).toEqual(["default"]);
    expect(Object.keys(PerformancePageModule)).toEqual(["default"]);
    expect(Object.keys(ReportsPageModule)).toEqual(["default"]);
    expect(typeof SignalsPageModule.default).toBe("function");
    expect(typeof PerformancePageModule.default).toBe("function");
    expect(typeof ReportsPageModule.default).toBe("function");
  });

  // 4
  it("4. enforces 0 private host paths/handles, 0 duplicate checkmarks, and verifies solid Light/Dark editorial classes across all 3 pages", () => {
    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = `${path.basename(path.dirname(filePath))}/page.tsx`;

      expect(raw, `${label} win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw, `${label} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${label} double check`).not.toContain(DOUBLE_CHECK);

      for (const token of GOLD_SOLID_CLASSES) {
        expect(raw, `${label} missing ${token}`).toContain(token);
      }
      expect(raw, `${label} missing border-emerald-300`).toContain(
        "border-emerald-300",
      );
      expect(raw, `${label} missing dark:border-emerald-800`).toContain(
        "dark:border-emerald-800",
      );
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2: Behavioral RTL on `/signals` (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — /signals Zero color-mix & Solid Editorial Polish", () => {
  // 5
  it("5. renders solid brushed-gold SignalsScopeToggle, Live Signal Pulse dot ring, and Filings badge with 0 color-mix( in DOM", async () => {
    mockedPathname = "/signals";
    const { container } = renderWithProviders(<SignalsPage />);
    await screen.findAllByTestId("signal-card-desk-badge");

    const usScope = screen.getByTestId("signals-scope-us");
    expect(usScope).toHaveAttribute("aria-pressed", "true");
    assertGoldSolid(usScope);

    const pulseRegion = screen.getByRole("region", {
      name: /live signal pulse summary/i,
    });
    const pulseDot = pulseRegion.querySelector(".ring-2.ring-amber-200");
    expect(pulseDot).not.toBeNull();
    expect(pulseDot?.className).toContain("dark:ring-amber-800");
    expect(pulseDot?.getAttribute("style") ?? "").toBe("");

    const filingsBadge = pulseRegion.querySelector(
      '[title^="PageIndex verified filings"]',
    );
    expect(filingsBadge).not.toBeNull();
    assertGoldSolid(filingsBadge as Element);

    assertDomZeroColorMixGlassBlur(container);
  });

  // 6
  it("6. transitions personal In Book / Pinned filters and Card View In Book / Note badges with solid brushed-gold Light/Dark styling and 0 color-mix(", async () => {
    mockedPathname = "/signals";
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 140,
    });
    togglePinnedTicker("NVDA");
    saveTickerNote("NVDA", "Track Blackwell rack yield into Q4.");

    const { container } = renderWithProviders(<SignalsPage />);
    await screen.findAllByTestId("signal-card-desk-badge");

    const inBookFilter = screen.getByTestId("signals-filter-in-book");
    const pinnedFilter = screen.getByTestId("signals-filter-pinned");

    // Inactive personal filters use solid neutral surface (zero inline color-mix)
    expect(inBookFilter.getAttribute("style") ?? "").toBe("");
    expect(pinnedFilter.getAttribute("style") ?? "").toBe("");
    expect(inBookFilter.className).toContain("border-[var(--al-outline)]");

    // Card View In Book & Note badges use solid brushed-gold tokens
    const inBookBadge = screen.getByTestId("signals-in-book-badge-22001");
    const noteBadge = screen.getByTestId("signals-note-badge-22001");
    assertGoldSolid(inBookBadge);
    assertGoldSolid(noteBadge);

    // Activate In Book -> brushed gold
    fireEvent.click(inBookFilter);
    expect(inBookFilter).toHaveAttribute("aria-pressed", "true");
    assertGoldSolid(inBookFilter);

    // Activate Pinned -> brushed gold
    fireEvent.click(pinnedFilter);
    expect(pinnedFilter).toHaveAttribute("aria-pressed", "true");
    assertGoldSolid(pinnedFilter);

    assertDomZeroColorMixGlassBlur(container);
  });

  // 7
  it("7. highlights Compact View keyboard-focused SignalRow with border-[var(--al-gold)] and renders solid In Book / Note row badges with 0 color-mix(", async () => {
    mockedPathname = "/signals";
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
    });
    saveTickerNote("NVDA", "Watch CoWoS supply updates.");

    const { container } = renderWithProviders(<SignalsPage />);
    await screen.findAllByTestId("signal-card-desk-badge");

    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findAllByTestId("signal-row-desk-badge");

    const row = screen.getByTestId("signal-row-22001");
    expect(row.className).toContain("border-[var(--al-outline)]");

    // Keyboard J focuses first row with solid border-[var(--al-gold)]
    fireEvent.keyDown(document, { key: "j" });
    await waitFor(() => {
      expect(screen.getByTestId("signal-row-22001").className).toContain(
        "border-[var(--al-gold)]",
      );
    });

    assertGoldSolid(screen.getByTestId("signals-in-book-badge-22001"));
    assertGoldSolid(screen.getByTestId("signals-note-badge-22001"));
    assertDomZeroColorMixGlassBlur(container);
  });

  // 8
  it("8. confirms signals-copy-ledger-btn (legacy --al-green-* + solid emerald border) and signals-copy-digest-btn (solid emerald Light/Dark + single Check SVG) with 0 color-mix(", async () => {
    mockedPathname = "/signals";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { container } = renderWithProviders(<SignalsPage />);
    await screen.findAllByTestId("signal-card-desk-badge");

    const ledgerBtn = screen.getByTestId("signals-copy-ledger-btn");
    await act(async () => {
      fireEvent.click(ledgerBtn);
    });
    expect(ledgerBtn).toHaveTextContent("✓ Copied ledger");
    expect(ledgerBtn.className).toContain("border-emerald-300");
    expect(ledgerBtn.className).toContain("dark:border-emerald-800");
    expect(ledgerBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(ledgerBtn.style.color).toBe("var(--al-green-fg)");
    expect(ledgerBtn.querySelectorAll("svg")).toHaveLength(0);

    const digestBtn = screen.getByTestId("signals-copy-digest-btn");
    await act(async () => {
      fireEvent.click(digestBtn);
    });
    expect(digestBtn.textContent?.trim()).toBe("Copied digest");
    expect(digestBtn.textContent).not.toContain("✓");
    expect(digestBtn.querySelectorAll("svg")).toHaveLength(1);
    assertTokens(digestBtn, EMERALD_SOLID_CLASSES);
    expect(digestBtn.getAttribute("style") ?? "").toBe("");

    assertZeroDuplicateCheckmarksInButtons(container);
    assertDomZeroColorMixGlassBlur(container);
  });

  // 9
  it("9. confirms Quick-Inspect Drawer Copy Brief button with solid emerald Light/Dark classes, single Check SVG, zero literal checkmark, and 0 color-mix(", async () => {
    mockedPathname = "/signals";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderWithProviders(<SignalsPage />);
    const inspectBtn = await screen.findByRole("button", {
      name: "Quick inspect NVDA signal #22001",
    });
    fireEvent.click(inspectBtn);

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const copyBtn = within(dialog).getByRole("button", { name: /copy brief/i });
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    const copiedBtn = within(dialog).getByRole("button", {
      name: /copied brief/i,
    });
    expect(copiedBtn.textContent?.trim()).toBe("Copied brief");
    expect(copiedBtn.textContent).not.toContain("✓");
    expect(copiedBtn.querySelectorAll("svg")).toHaveLength(1);
    assertTokens(copiedBtn, EMERALD_SOLID_CLASSES);
    expect(copiedBtn.getAttribute("style") ?? "").toBe("");

    assertZeroDuplicateCheckmarksInButtons(dialog);
    assertDomZeroColorMixGlassBlur(dialog);
  });

  // 10
  it("10. preserves HKEX (0700.HK) scope parity, mobile 390x844 wrap safety, 0 nested interactive controls, and 0 color-mix( / glass / blur across /signals", async () => {
    mockedPathname = "/signals";
    const { container } = renderWithProviders(<SignalsPage />);
    await screen.findAllByTestId("signal-card-desk-badge");

    const hkScopeBtn = screen.getByTestId("signals-scope-hk");
    fireEvent.click(hkScopeBtn);
    await waitFor(() => {
      expect(screen.getByText("0700.HK")).toBeInTheDocument();
    });
    assertGoldSolid(hkScopeBtn);

    assertMobileWrapSafe(container);
    assertZeroNestedInteractives(container);
    assertZeroDuplicateCheckmarksInButtons(container);
    assertDomZeroColorMixGlassBlur(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3: Behavioral RTL on `/performance` (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — /performance Zero color-mix & House Verdict Row Button Polish", () => {
  // 11
  it("11. renders upgraded solid Light/Dark brushed-gold Inspect <TICKER> house verdict row button (Cycle 217 P2 fix) with 0 color-mix( and opens HouseVerdictInspectDrawer", async () => {
    mockedPathname = "/performance";
    const { container } = renderWithProviders(<PerformancePage />);

    const callsSection = await screen.findByTestId("scored-calls-section");
    const specialistBtn = within(callsSection).getByRole("button", {
      name: "Inspect NVDA call",
    });
    const houseBtn = within(callsSection).getByRole("button", {
      name: "Inspect NVDA house verdict",
    });

    // Upgraded Cycle 217 P2 house verdict row button: solid brushed-gold Light/Dark, zero inline color-mix
    assertGoldSolid(houseBtn);
    expect(houseBtn.getAttribute("style") ?? "").toBe("");
    expect(houseBtn.className).toContain("print:hidden");
    expect(houseBtn.closest("a")).toBeNull();

    // Specialist button stays neutral solid (distinct from brushed-gold house verdict)
    expect(specialistBtn.className).not.toContain("bg-[#fef9eb]");
    expect(specialistBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    // Click opens HouseVerdictInspectDrawer bound to verdict_id 201
    fireEvent.click(houseBtn);
    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("NVDA", 201);
    });
    expect(
      await within(dialog).findByTestId("house-verdict-action-pill"),
    ).toHaveTextContent("BUY");

    assertDomZeroColorMixGlassBlur(container);
    assertDomZeroColorMixGlassBlur(dialog);
  });

  // 12
  it("12. renders solid brushed-gold BreakdownTable active rows (shadow-xs), Active badge, and ActiveFilterBanner + chips with 0 color-mix(", async () => {
    mockedPathname = "/performance";
    const { container } = renderWithProviders(<PerformancePage />);

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const byAgent = await screen.findByTestId("breakdown-by-agent");
    const agentRowBtn = within(byAgent).getByRole("button", {
      name: /Supply Chain Analyst/i,
    });

    fireEvent.click(agentRowBtn);
    await waitFor(() => {
      expect(agentRowBtn).toHaveAttribute("aria-pressed", "true");
    });

    assertGoldSolid(agentRowBtn);
    expect(agentRowBtn.className).toContain("shadow-xs");
    expect(agentRowBtn.getAttribute("style") ?? "").toBe("");

    const activePill = within(byAgent).getByText("Active");
    assertGoldSolid(activePill);

    const banner = await screen.findByTestId("active-filters-banner");
    expect(banner.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
    const chip = within(banner).getByTestId("active-filter-chip-agent");
    assertGoldSolid(chip);
    expect(chip.getAttribute("style") ?? "").toBe("");

    assertDomZeroColorMixGlassBlur(container);
  });

  // 13
  it("13. renders solid brushed-gold Per-Ticker Attribution selected row (shadow-xs), ticker-attribution-active-badge, and calls-ticker-badge with 0 color-mix(", async () => {
    mockedPathname = "/performance";
    const { container } = renderWithProviders(<PerformancePage />);

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const attrSection = await screen.findByTestId("ticker-attribution-section");
    const nvdaRow = within(attrSection).getByTestId(
      "ticker-attribution-row-NVDA",
    );

    fireEvent.click(within(nvdaRow).getByRole("button"));
    await waitFor(() => {
      expect(nvdaRow).toHaveAttribute("data-active", "true");
    });

    expect(nvdaRow.className).toContain("border-[var(--al-gold)]");
    expect(nvdaRow.className).toContain("bg-[#fef9eb]");
    expect(nvdaRow.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaRow.className).toContain("shadow-xs");
    expect(nvdaRow.getAttribute("style") ?? "").toBe("");

    assertGoldSolid(screen.getByTestId("ticker-attribution-active-badge"));
    assertGoldSolid(screen.getByTestId("calls-ticker-badge"));
    assertDomZeroColorMixGlassBlur(container);
  });

  // 14
  it("14. confirms performance-copy-record-btn with solid emerald border preserving legacy --al-green-* tokens, single literal checkmark (zero SVG), and 0 color-mix(", async () => {
    mockedPathname = "/performance";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { container } = renderWithProviders(<PerformancePage />);
    const copyBtn = await screen.findByTestId("performance-copy-record-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copyBtn).toHaveTextContent("✓ Copied record");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-800");
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(0);

    assertZeroDuplicateCheckmarksInButtons(container);
    assertDomZeroColorMixGlassBlur(container);
  });

  // 15
  it("15. preserves HKEX (0700.HK) house verdict button & drawer parity, mobile wrap safety, 0 nested interactive controls, and 0 color-mix( / glass / blur", async () => {
    mockedPathname = "/performance";
    const { container } = renderWithProviders(
      <MarketSwitchHarness>
        <PerformancePage />
      </MarketSwitchHarness>,
    );

    await screen.findByTestId("scored-calls-section");
    fireEvent.click(screen.getByTestId("track-220a-market-toggle"));

    const hkHouseBtn = await screen.findByRole("button", {
      name: "Inspect 0700.HK house verdict",
    });
    assertGoldSolid(hkHouseBtn);
    expect(hkHouseBtn.getAttribute("style") ?? "").toBe("");

    fireEvent.click(hkHouseBtn);
    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("0700.HK", 401);
    });

    assertMobileWrapSafe(container);
    assertZeroNestedInteractives(container);
    assertZeroDuplicateCheckmarksInButtons(container);
    assertDomZeroColorMixGlassBlur(container);
    assertDomZeroColorMixGlassBlur(dialog);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4: Behavioral RTL on `/reports` (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — /reports Zero color-mix & Solid Editorial Polish", () => {
  beforeEach(() => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: REPORT_SIGNALS,
      total: REPORT_SIGNALS.length,
      page: 1,
      page_size: 100,
    });
  });

  // 16
  it("16. renders solid brushed-gold ArchiveScopeToggle across US -> All -> HKEX scope switches with 0 color-mix( in DOM", async () => {
    mockedPathname = "/reports";
    const { container } = renderWithProviders(<ReportsPage />);

    const usBtn = await screen.findByTestId("reports-scope-us");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    assertGoldSolid(usBtn);
    expect(usBtn.getAttribute("style") ?? "").toBe("");

    fireEvent.click(screen.getByTestId("reports-scope-all"));
    await waitFor(() => {
      expect(screen.getByTestId("reports-scope-all")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });
    assertGoldSolid(screen.getByTestId("reports-scope-all"));

    fireEvent.click(screen.getByTestId("reports-scope-hk"));
    await waitFor(() => {
      expect(screen.getByTestId("reports-scope-hk")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });
    assertGoldSolid(screen.getByTestId("reports-scope-hk"));

    assertDomZeroColorMixGlassBlur(container);
  });

  // 17
  it("17. renders solid neutral Light/Dark covered-tickers footer tray and solid semantic ring stance dots (BULLISH / NEUTRAL / BEARISH) with 0 boxShadow color-mix(", async () => {
    mockedPathname = "/reports";
    const { container } = renderWithProviders(<ReportsPage />);

    const nvdaBriefBtn = await screen.findByTestId("report-row-brief-901-NVDA");
    const tsmBriefBtn = screen.getByTestId("report-row-brief-901-TSM");
    const intcBriefBtn = screen.getByTestId("report-row-brief-901-INTC");

    // Footer tray is solid Light/Dark neutral surface with zero inline color-mix
    const footerTray = nvdaBriefBtn.closest(".border-t");
    expect(footerTray).not.toBeNull();
    expect(footerTray?.className).toContain("border-[var(--al-outline)]");
    expect(footerTray?.className).toContain("bg-slate-50");
    expect(footerTray?.className).toContain("dark:bg-[#0f172a]");
    expect(footerTray?.getAttribute("style") ?? "").toBe("");

    // Stance dots use solid semantic rings & zero inline boxShadow
    const bullDot = nvdaBriefBtn.querySelector('[data-stance-dot="BULLISH"]');
    const neutralDot = tsmBriefBtn.querySelector('[data-stance-dot="NEUTRAL"]');
    const bearDot = intcBriefBtn.querySelector('[data-stance-dot="BEARISH"]');

    expect(bullDot?.className).toContain("ring-2");
    expect(bullDot?.className).toContain("ring-emerald-200");
    expect(bullDot?.className).toContain("dark:ring-emerald-900");
    expect((bullDot as HTMLElement).style.boxShadow).toBe("");

    expect(neutralDot?.className).toContain("ring-2");
    expect(neutralDot?.className).toContain("ring-amber-200");
    expect(neutralDot?.className).toContain("dark:ring-amber-900");
    expect((neutralDot as HTMLElement).style.boxShadow).toBe("");

    expect(bearDot?.className).toContain("ring-2");
    expect(bearDot?.className).toContain("ring-rose-200");
    expect(bearDot?.className).toContain("dark:ring-rose-900");
    expect((bearDot as HTMLElement).style.boxShadow).toBe("");

    assertDomZeroColorMixGlassBlur(container);
  });

  // 18
  it("18. confirms reports-copy-digest-btn with solid emerald border preserving legacy --al-green-* tokens, single literal checkmark (zero SVG), and 0 color-mix(", async () => {
    mockedPathname = "/reports";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { container } = renderWithProviders(<ReportsPage />);
    await screen.findByTestId("report-row-brief-901-NVDA");

    const copyBtn = screen.getByTestId("reports-copy-digest-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copyBtn).toHaveTextContent("✓ Copied digest");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-800");
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(0);

    assertZeroDuplicateCheckmarksInButtons(container);
    assertDomZeroColorMixGlassBlur(container);
  });

  // 19
  it("19. renders Empty Report Archive state with solid brushed-gold icon container and 0 color-mix( in DOM", async () => {
    mockedPathname = "/reports";
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 15,
    });

    const { container } = renderWithProviders(<ReportsPage />);
    const emptyRegion = await screen.findByRole("status", {
      name: "Empty report archive",
    });

    const iconBox = emptyRegion.querySelector(".size-12");
    expect(iconBox).not.toBeNull();
    assertGoldSolid(iconBox as Element);
    expect(iconBox?.getAttribute("style") ?? "").toBe("");

    assertZeroNestedInteractives(container);
    assertDomZeroColorMixGlassBlur(container);
  });

  // 20
  it("20. preserves HKEX (0700.HK) archive personal filters/badges, mobile wrap safety, 0 nested interactive controls (a button, button a), and 0 color-mix( / glass / blur", async () => {
    mockedPathname = "/reports";
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 365,
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("0700.HK", "WeChat video ad monetization ramp.");

    const { container } = renderWithProviders(<ReportsPage />);
    await screen.findByTestId("reports-scope-hk");

    fireEvent.click(screen.getByTestId("reports-scope-hk"));
    await screen.findByTestId("report-row-brief-903-0700.HK");

    expect(screen.getByTestId("report-in-book-0700.HK")).toBeInTheDocument();
    assertGoldSolid(screen.getByTestId("report-note-badge-0700.HK"));

    const inBookBtn = screen.getByTestId("reports-filter-in-book");
    fireEvent.click(inBookBtn);
    assertGoldSolid(inBookBtn);

    assertMobileWrapSafe(container);
    assertZeroNestedInteractives(container);
    assertZeroDuplicateCheckmarksInButtons(container);
    assertDomZeroColorMixGlassBlur(container);
  });
});
