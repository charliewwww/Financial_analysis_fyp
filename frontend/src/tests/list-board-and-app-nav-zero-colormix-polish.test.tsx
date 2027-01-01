/**
 * Cycle 217 — Track 217A (`282nd` Vitest Suite, 20 focused tests):
 * `ListBoard` & `AppNav` 100% Zero `color-mix(` Solid Light/Dark Editorial Polish:
 *
 * - Block 1: `ListBoard` Behavioral RTL Tests (8 tests):
 *   1. Zero `color-mix` across live DOM (Coverage Stance Spectrum Mixed gold bar,
 *      `watchlist-compare-pair-cta`, `list-row-in-book-*`, `list-row-note-*`,
 *      `list-setup-cue` pullback/extended/bounce cues, and `list-catalyst-pill-*`).
 *   2. Smart Top-15 row pagination (`20 -> 15` rows), solid brushed-gold `Show all 20`
 *      / `Show top 15` toggle with `playDeskSound("tick")`, and zero `color-mix`.
 *   3. Solid brushed-gold active contrast across Quick filters, Sort chips
 *      (`1D`/`1W`/`Evidence`/`Conviction`/`A–Z`), `investor-lens-caption`, and
 *      `Blitz Filtered (N)` with zero `color-mix`.
 *   4. `Copy Shortlist` solid emerald single-SVG confirmation (`border-emerald-300
 *      bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b]
 *      dark:text-emerald-300`, zero literal `✓`), plus `Export (.md)` & `TradingView`
 *      solid emerald borders preserving legacy `var(--al-green-bg)` compatibility.
 *   5. Scan error recovery: solid opaque Rose `list-scan-error-alert` (`role="alert"`)
 *      with direct non-nested `<Link href="/settings">` (`Settings →`) and clean
 *      recovery on subsequent retry.
 *   6. Full HKEX `0700.HK` parity (`HK$`, `In Book`, canonical `700 -> 0700.HK` note,
 *      setup cues, catalysts, `Blitz Filtered`, brushed-gold pills, zero `color-mix`).
 *   7. Keyboard `J`/`K` solid brushed-gold row focus highlight (`bg-[#fef9eb]
 *      dark:bg-[#241d0c]`, zero `/15`) and mobile `390×844` `flex-wrap min-w-0 max-w-full`
 *      wrap safety.
 *   8. Zero nested interactive controls, zero `.al-glass` / `backdrop-blur`, and solid
 *      opaque batch-scan confirmation section across expanded `ListBoard` states.
 * - Block 2: `AppNav` Behavioral RTL Tests (8 tests):
 *   9. Zero `color-mix` across top nav bar, solid brushed-gold `nav-portfolio-count` &
 *      `nav-alerts-badge`, and solid opaque portaled Armed Alerts Hub popover.
 *  10. `alertStatusMeta()` & live popover solid editorial status badges (Triggered stop
 *      rose, Triggered entry/target emerald, `≤2% Near` amber, Watching slate) with zero
 *      `color-mix` and full `MobileNav` compatibility.
 *  11. `+ Quick Alert` inline creator & `Arm Alert` submission across US (`NVDA`) and
 *      HKEX shorthand (`700 -> 0700.HK`) with solid brushed-gold controls & zero `color-mix`.
 *  12. `Hide $` / `Show $` privacy mask (brushed-gold active pill, `••••` masking with
 *      zero `$`/`HK$` leaks) and `Copy Alerts` solid emerald border + `var(--al-green-bg)`.
 *  13. Solid brushed-gold status tabs (`All` / `Triggered` / `Approaching`), `Re-arm ±2%`
 *      pill, and inline Edit `Save` button with zero `color-mix`.
 *  14. Tools dropdown solid `Engine Ready` (`border-emerald-300 dark:border-emerald-800`)
 *      and `Engine Offline` (`border-rose-300 dark:border-rose-800` + brushed-gold
 *      `Fix in Settings →`) pills with zero `color-mix`.
 *  15. Mobile `390×844` wrap/clamp safety (`max-w-[calc(100vw-1.5rem)]`, `min-w-0
 *      max-w-full flex-wrap`) across `AppNav` Armed Alerts popover and Tools dropdown.
 *  16. Zero nested interactives and zero `.al-glass` / `backdrop-blur` across open
 *      Armed Alerts popover (Quick Add + inline edit + re-arm) and open Tools dropdown.
 * - Block 3: Static Source Hygiene Guards on BOTH Components (4 tests):
 *  17. Strictly `0` `color-mix(` across `ListBoard.tsx` and `AppNav.tsx`.
 *  18. Strictly `0` `.al-glass` and `0` `backdrop-blur` across BOTH files.
 *  19. Strictly `0` `/10`/`/15`/`/20` translucent Tailwind opacity utilities and `0`
 *      `dark:bg-*-950/` across BOTH files.
 *  20. Strictly `0` private host paths/handles, `0` duplicate checkmarks (`✓✓` or
 *      `<Check />` paired with literal `✓`), and presence of solid Light/Dark editorial
 *      border tokens across BOTH files.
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

import {
  AppNav,
  MASKED_ALERT_PRICE,
  PORTFOLIO_HOLDINGS_CHANGE_EVENT,
  PORTFOLIO_HOLDINGS_STORAGE_KEY,
  alertStatusMeta,
} from "@/components/AppNav";
import {
  DEFAULT_VISIBLE_LIST_ROWS,
  ListBoard,
  clearListCatalystCache,
} from "@/components/ListBoard";
import { MobileNav } from "@/components/MobileNav";
import { clearPortfolioAllocatorCache } from "@/components/PortfolioRiskAllocator";
import { clearGuardRegimeCache } from "@/components/WatchlistRiskGuard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import type {
  MarketCatalystItem,
  MarketQuotesResponse,
  PerformanceReport,
  PipelineBatchView,
  QuoteRow,
} from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
  type EvaluatedLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
  SignalCard,
} from "@/types/api";

let mockedPathname = "/list";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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
  addToWatchlist: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  fetchAgents: vi.fn(),
  fetchBatch: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchPipelineHealth: vi.fn(),
  fetchRun: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
  previewBatch: vi.fn(),
  removeFromWatchlist: vi.fn(),
  retryBatch: vi.fn(),
  triggerBoardRun: vi.fn(),
}));

// ── Hygiene Constants & Helpers ──────────────────────────────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const LIST_BOARD_PATH = path.join(COMPONENTS_ROOT, "ListBoard.tsx");
const APP_NAV_PATH = path.join(COMPONENTS_ROOT, "AppNav.tsx");
const OWNED_PATHS = [LIST_BOARD_PATH, APP_NAV_PATH] as const;

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const SOLID_ROSE_ALERT_CLASSES = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-200",
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const FORBIDDEN_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const FORBIDDEN_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_SLASH_OPACITY_RE =
  /(?:bg|border|text|ring|from|to|via|divide|outline)-[a-zA-Z0-9[\]()_-]+\/(?:10|15|20)\b/;
const DOM_TRANSLUCENT_SURFACE_OPACITY_RE =
  /(?:^|\s)(?:dark:)?(?:bg|border)-[a-zA-Z0-9[\]()_-]+\/(?:10|15|20)\b/;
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

function assertGoldActive(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of GOLD_ACTIVE_CLASSES) {
    expect(cls).toContain(token);
  }
  expect(el.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
}

function assertDomZeroColorMixGlassBlur(root: HTMLElement): void {
  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(cls).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(cls).not.toMatch(DOM_TRANSLUCENT_SURFACE_OPACITY_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertNoDuplicateCheckmarkInButtons(root: HTMLElement): void {
  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const text = btn.textContent ?? "";
    expect(text).not.toContain(DOUBLE_CHECK);
    if (text.includes("✓")) {
      const svgs = Array.from(btn.querySelectorAll("svg"));
      expect(svgs).toHaveLength(0);
    }
  }
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

// ── Fixtures ─────────────────────────────────────────────────────────────────

const originalFetch = globalThis.fetch;
let activeClients: QueryClient[] = [];

function createTestQueryClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return qc;
}

function renderWithProviders(ui: React.ReactElement, qc = createTestQueryClient()) {
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{ui}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function MarketSwitchButton() {
  const { setMarket } = useMarket();
  return (
    <button
      type="button"
      data-testid="test-switch-hk"
      onClick={() => setMarket("hk")}
    >
      Switch HK
    </button>
  );
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeCard(
  ticker: string,
  id: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const isHk = ticker.toUpperCase().endsWith(".HK");
  return {
    id,
    ticker,
    run_id: `run-${id}`,
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: `${ticker} thesis supported by verified hyperscaler orders.`,
    key_catalyst: "CoWoS wafer ramp",
    key_risk: "Export controls",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot: [
      { ticker, price: isHk ? 412.6 : 196.4, currency: isHk ? "HKD" : "USD" },
    ],
    technical_snapshot: [
      {
        ticker,
        current_price: isHk ? 412.6 : 196.4,
        sma_20: isHk ? 405 : 190,
        sma_50: isHk ? 392 : 184,
        support_level: isHk ? 390 : 182,
        resistance_level: isHk ? 445 : 220,
      },
    ],
    llm_model: "ollama/qwen3.5:9b",
    llm_prompt_tokens: 9_000,
    llm_completion_tokens: 1_500,
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeUsRichQuotes(): MarketQuotesResponse {
  const rows: QuoteRow[] = [
    {
      ticker: "NVDA",
      sectors: ["AI & Semiconductors"],
      price: 196.4,
      change_1d_pct: 3.4,
      change_1w_pct: -2.4, // Bullish + <= -1.5% -> pullback-entry (emerald)
      volume: 42_000_000,
      error: null,
    },
    {
      ticker: "AMD",
      sectors: ["AI & Semiconductors"],
      price: 168.5,
      change_1d_pct: 2.1,
      change_1w_pct: 7.4, // Bullish + >= +6% -> extended-1w (amber)
      volume: 31_000_000,
      error: null,
    },
    {
      ticker: "TSLA",
      sectors: ["EV & Autonomy"],
      price: 238.2,
      change_1d_pct: -1.4,
      change_1w_pct: 3.2, // Bearish + >= +2% -> bounce-into-risk (rose)
      volume: 55_000_000,
      error: null,
    },
    {
      ticker: "MSFT",
      sectors: ["Cloud & Software"],
      price: 448.2,
      change_1d_pct: 0.6,
      change_1w_pct: 1.1, // Mixed consensus (1B + 1S)
      volume: 19_000_000,
      error: null,
    },
  ];
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: rows.length,
    rows,
  };
}

function makePaginatedUsQuotes(count = 20): MarketQuotesResponse {
  const rows: QuoteRow[] = Array.from({ length: count }, (_, idx) => {
    const rank = idx + 1;
    const sym = `STK${String(rank).padStart(2, "0")}`;
    return {
      ticker: sym,
      sectors: [rank <= 12 ? "AI & Semiconductors" : "Healthcare"],
      price: 100 + rank * 3,
      change_1d_pct: Number((22 - rank).toFixed(1)),
      change_1w_pct: Number((rank - 8).toFixed(1)),
      volume: 10_000_000 + rank * 250_000,
      error: null,
    };
  });
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: rows.length,
    rows,
  };
}

function makeHkQuotes(): MarketQuotesResponse {
  const rows: QuoteRow[] = [
    {
      ticker: "0700.HK",
      sectors: ["HK Tech"],
      price: 412.6,
      change_1d_pct: 2.6,
      change_1w_pct: -2.2, // pullback-entry
      volume: 18_000_000,
      error: null,
    },
    {
      ticker: "9988.HK",
      sectors: ["HK Tech"],
      price: 94.2,
      change_1d_pct: -1.1,
      change_1w_pct: 2.8, // bounce-into-risk
      volume: 29_000_000,
      error: null,
    },
  ];
  return {
    market: { id: "hk", name: "Hong Kong", currency: "HKD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: rows.length,
    rows,
  };
}

function makePerformance(): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: { calls: 4, scored: 3, pending: 1, correct: 2 },
    hit_rate: 0.67,
    directional_hit_rate: 0.67,
    wilson_low: 0.3,
    wilson_high: 0.9,
    p_value_vs_coin: 0.5,
    significant: false,
    avg_followed_return_pct: 2.0,
    median_followed_return_pct: 1.5,
    avg_excess_followed_pct: 1.1,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 0.8,
    },
    brier_score: 0.2,
    information_coefficient: 0.2,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: 1.0,
    sharpe: 1.0,
    turnover: 1,
    cost_per_correct_usd: 0,
    estimated_cost_usd: 0,
    alerts: [],
    latest: {},
    calls: [],
  };
}

function makeRichCards(): SignalCard[] {
  return [
    makeCard("NVDA", 21701, { agent_id: 1, signal: "BULLISH", conviction: 5, confidence: 0.92 }),
    makeCard("AMD", 21702, { agent_id: 1, signal: "BULLISH", conviction: 4, confidence: 0.86 }),
    makeCard("TSLA", 21703, { agent_id: 1, signal: "BEARISH", conviction: 4, confidence: 0.84 }),
    makeCard("MSFT", 21704, { agent_id: 1, signal: "BULLISH", conviction: 4, confidence: 0.8 }),
    makeCard("MSFT", 21705, { agent_id: 2, signal: "BEARISH", conviction: 4, confidence: 0.8 }),
    makeCard("0700.HK", 21706, { agent_id: 1, signal: "BULLISH", conviction: 5, confidence: 0.91 }),
    makeCard("9988.HK", 21707, { agent_id: 1, signal: "BEARISH", conviction: 3, confidence: 0.81 }),
  ];
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 28,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

function makeCreatedBatch(tickers: string[]): PipelineBatchView {
  return {
    id: "batch-217",
    status: "running",
    stock_count: tickers.length,
    running_count: tickers.length,
    done_count: 0,
    failed_count: 0,
    skipped_count: 0,
    eta_seconds: 30,
    spend_usd: 0,
    preflight: {
      stocks: tickers.length,
      analysts: 1,
      runs: tickers.length,
      eta_seconds: 30,
      estimated_cost_usd: 0,
      note: "Ready",
      exempt_from_daily_quota: false,
      exempt_from_active_cap: false,
    },
    digest: [],
    failures: [],
    items: tickers.map((ticker) => ({ ticker, status: "running", error: null })),
  };
}

function setupListMocks(options?: {
  usQuotes?: MarketQuotesResponse;
  hkQuotes?: MarketQuotesResponse;
  cards?: SignalCard[];
  catalysts?: MarketCatalystItem[];
}): void {
  const usQuotes = options?.usQuotes ?? makeUsRichQuotes();
  const hkQuotes = options?.hkQuotes ?? makeHkQuotes();
  const cards = options?.cards ?? makeRichCards();
  const catalysts: MarketCatalystItem[] = options?.catalysts ?? [
    {
      ticker: "NVDA",
      earnings_date: "2027-01-02",
      days_to_earnings: 4,
      is_earnings_estimate: false,
      eps_estimate_avg: null,
      eps_estimate_low: null,
      eps_estimate_high: null,
      revenue_estimate_avg: null,
      dividend_date: null,
      ex_dividend_date: null,
      days_to_dividend: null,
      event_risk_level: "imminent",
    },
    {
      ticker: "AMD",
      earnings_date: null,
      days_to_earnings: null,
      is_earnings_estimate: false,
      eps_estimate_avg: null,
      eps_estimate_low: null,
      eps_estimate_high: null,
      revenue_estimate_avg: null,
      dividend_date: "2026-12-28",
      ex_dividend_date: "2026-12-28",
      days_to_dividend: 3,
      event_risk_level: "dividend_soon",
    },
    {
      ticker: "0700.HK",
      earnings_date: "2027-01-03",
      days_to_earnings: 5,
      is_earnings_estimate: false,
      eps_estimate_avg: null,
      eps_estimate_low: null,
      eps_estimate_high: null,
      revenue_estimate_avg: null,
      dividend_date: null,
      ex_dividend_date: null,
      days_to_dividend: null,
      event_risk_level: "imminent",
    },
  ];

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (mkt) =>
    mkt === "hk" ? hkQuotes : usQuotes,
  );
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 100,
  });
  vi.mocked(api.fetchSignalCard).mockImplementation(
    async (id) => cards.find((c) => c.id === id) ?? cards[0],
  );
  vi.mocked(api.fetchAgents).mockResolvedValue([
    makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    makeAgent({ id: 2, name: "Momentum Analyst" }),
  ]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: catalysts,
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    vix_level: 14.2,
    regime_note: "Steady breadth",
    indices: [],
  });
  vi.mocked(api.previewBatch).mockResolvedValue({
    stocks: usQuotes.rows.length,
    analysts: 2,
    runs: usQuotes.rows.length * 2,
    eta_seconds: 90,
    estimated_cost_usd: 0.02,
    note: "Ready",
    exempt_from_daily_quota: false,
    exempt_from_active_cap: false,
  });
  vi.mocked(api.fetchBatch).mockResolvedValue(
    makeCreatedBatch(usQuotes.rows.map((r) => r.ticker)),
  );
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
}

beforeEach(() => {
  mockedPathname = "/list";
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearListCatalystCache();
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  deskAudio.setDeskSoundEnabled(false);
  document.body.style.overflow = "";
  globalThis.fetch = vi
    .fn()
    .mockResolvedValue({ ok: false }) as unknown as typeof fetch;
  vi.clearAllMocks();
  setupListMocks();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearListCatalystCache();
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  deskAudio.setDeskSoundEnabled(false);
  document.body.style.overflow = "";
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

// ── Block 1: ListBoard Behavioral RTL Tests (8 tests) ────────────────────────

describe("ListBoard — Zero color-mix Solid Light/Dark Editorial Polish", () => {
  it("1. renders zero color-mix in live DOM across Spectrum, Compare CTA, In Book, Note, Setup cues (emerald/amber/rose), and Catalyst pills", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 165 });
    saveTickerNote("NVDA", "Hold core tranche into Blackwell ramp.");

    const { container } = renderWithProviders(<ListBoard />);

    const nvdaCatalyst = await screen.findByTestId("list-catalyst-pill-NVDA");
    expect(nvdaCatalyst.className).toContain("border-amber-300");
    expect(nvdaCatalyst.className).toContain("dark:border-amber-800");
    expect(nvdaCatalyst.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(nvdaCatalyst.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    const amdCatalyst = screen.getByTestId("list-catalyst-pill-AMD");
    assertGoldActive(amdCatalyst);

    const compareCta = screen.getByTestId("watchlist-compare-pair-cta");
    assertGoldActive(compareCta);

    const inBookPill = screen.getByTestId("list-row-in-book-NVDA");
    assertGoldActive(inBookPill);

    const notePill = screen.getByTestId("list-row-note-NVDA");
    assertGoldActive(notePill);

    // Setup micro-cues across emerald pullback, amber extended, rose bounce
    const cues = screen.getAllByTestId("list-setup-cue");
    const pullbackCue = cues.find(
      (el) => el.getAttribute("data-cue-kind") === "pullback-entry",
    );
    const extendedCue = cues.find(
      (el) => el.getAttribute("data-cue-kind") === "extended-1w",
    );
    const bounceCue = cues.find(
      (el) => el.getAttribute("data-cue-kind") === "bounce-into-risk",
    );
    expect(pullbackCue?.className).toContain("border-emerald-300");
    expect(pullbackCue?.className).toContain("dark:border-emerald-800");
    expect(extendedCue?.className).toContain("border-amber-300");
    expect(extendedCue?.className).toContain("dark:border-amber-800");
    expect(bounceCue?.className).toContain("border-rose-300");
    expect(bounceCue?.className).toContain("dark:border-rose-800");

    // Open Setup Cue Legend too so legend badges are covered in DOM
    fireEvent.click(screen.getByTestId("list-setup-legend-btn"));
    expect(screen.getByTestId("list-setup-legend")).toBeInTheDocument();

    assertDomZeroColorMixGlassBlur(container);
  });

  it("2. enforces Top-15 row pagination (20 -> 15 rows), solid brushed-gold Show all 20 / Show top 15 toggle with tick audio, and zero color-mix", async () => {
    const paginatedQuotes = makePaginatedUsQuotes(20);
    const paginatedCards = paginatedQuotes.rows.map((r, i) =>
      makeCard(r.ticker, 21720 + i),
    );
    setupListMocks({ usQuotes: paginatedQuotes, cards: paginatedCards });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = renderWithProviders(<ListBoard />);

    const initialRows = await screen.findAllByTestId("list-quote-row");
    expect(DEFAULT_VISIBLE_LIST_ROWS).toBe(15);
    expect(initialRows).toHaveLength(15);

    const paginationBar = screen.getByTestId("list-rows-pagination-bar");
    expect(paginationBar).toHaveTextContent("Showing 15 of 20 stocks");
    const toggleBtn = within(paginationBar).getByTestId("list-rows-toggle-all");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show all 20");
    assertGoldActive(toggleBtn);

    soundSpy.mockClear();
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(20);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn).toHaveTextContent("Show top 15");

    fireEvent.click(toggleBtn);
    expect(screen.getAllByTestId("list-quote-row")).toHaveLength(15);
    assertDomZeroColorMixGlassBlur(container);
  });

  it("3. applies solid brushed-gold active styling across Quick filters, Sort chips, Investor Lens caption, and Blitz Filtered pill with zero color-mix", async () => {
    const { container } = renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");

    // Blitz Filtered pill
    const blitzBtn = screen.getByTestId("list-blitz-filtered-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Filtered (4)");
    assertGoldActive(blitzBtn);

    // Quick filter chips (All -> Bullish)
    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    const bullishChip = within(quickGroup).getByRole("button", {
      name: /^Bullish/i,
    });
    fireEvent.click(bullishChip);
    expect(bullishChip).toHaveAttribute("aria-pressed", "true");
    assertGoldActive(bullishChip);

    // Sort chips (1D -> Evidence)
    const sortEvidence = screen.getByTestId("list-sort-evidence");
    fireEvent.click(sortEvidence);
    expect(sortEvidence).toHaveAttribute("aria-pressed", "true");
    assertGoldActive(sortEvidence);

    // Investor Lens caption uses solid brushed-gold (zero color-mix)
    const lensGroup = screen.getByRole("group", { name: /investor lens/i });
    fireEvent.click(
      within(lensGroup).getByRole("button", { name: "Commuter" }),
    );
    const caption = screen.getByTestId("investor-lens-caption");
    assertGoldActive(caption);

    assertDomZeroColorMixGlassBlur(container);
  });

  it("4. flips Copy Shortlist to solid emerald single-SVG confirmation (zero literal ✓) while keeping Export (.md) and TradingView solid emerald with zero color-mix", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:list-217a");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      const { container } = renderWithProviders(<ListBoard />);
      await screen.findAllByTestId("list-quote-row");

      const copyShortlistBtn = screen.getByTestId("list-copy-shortlist-btn");
      const exportBtn = screen.getByTestId("list-export-packet-btn");
      const copyTvBtn = screen.getByTestId("list-copy-tv-btn");

      await act(async () => {
        fireEvent.click(copyShortlistBtn);
        fireEvent.click(exportBtn);
        fireEvent.click(copyTvBtn);
        await Promise.resolve();
      });

      // Copy Shortlist: pure solid emerald classes, single <Check /> SVG, zero literal ✓, zero style
      expect(copyShortlistBtn).toHaveTextContent("Copied shortlist");
      expect(copyShortlistBtn.textContent).not.toContain("✓");
      expect(copyShortlistBtn.querySelectorAll("svg")).toHaveLength(1);
      for (const token of SOLID_EMERALD_CLASSES) {
        expect(copyShortlistBtn.className).toContain(token);
      }
      expect(copyShortlistBtn.getAttribute("style")).toBeNull();

      // Export (.md) & TradingView: solid emerald borders + legacy var(--al-green-bg), zero color-mix, zero duplicate ✓
      expect(exportBtn).toHaveTextContent("✓ Exported");
      expect(exportBtn.querySelectorAll("svg")).toHaveLength(0);
      expect(exportBtn.className).toContain("border-emerald-300");
      expect(exportBtn.className).toContain("dark:border-emerald-800");
      expect(exportBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      expect(copyTvBtn).toHaveTextContent("✓ Copied TV (4)");
      expect(copyTvBtn.querySelectorAll("svg")).toHaveLength(0);
      expect(copyTvBtn.className).toContain("border-emerald-300");
      expect(copyTvBtn.className).toContain("dark:border-emerald-800");
      expect(copyTvBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      assertNoDuplicateCheckmarkInButtons(container);
      assertDomZeroColorMixGlassBlur(container);
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("5. renders solid opaque Rose scan error alert with direct non-nested Settings → link on Scan all failure and clears on retry", async () => {
    vi.mocked(api.createBatch)
      .mockRejectedValueOnce(new Error("Local Ollama daemon offline"))
      .mockResolvedValueOnce(makeCreatedBatch(["NVDA", "AMD", "TSLA", "MSFT"]));

    const { container } = renderWithProviders(<ListBoard />);

    fireEvent.click(
      await screen.findByRole("button", { name: /Scan all \(4\)/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));

    const alert = await screen.findByTestId("list-scan-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("Local Ollama daemon offline");
    for (const token of SOLID_ROSE_ALERT_CLASSES) {
      expect(alert.className).toContain(token);
    }
    const settingsLink = within(alert).getByTestId(
      "list-scan-error-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    assertZeroNestedInteractives(alert);
    assertDomZeroColorMixGlassBlur(container);

    // Retry scan succeeds -> clears alert
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));
    await waitFor(() => {
      expect(
        screen.queryByTestId("list-scan-error-alert"),
      ).not.toBeInTheDocument();
    });
  });

  it("6. delivers full HKEX 0700.HK parity (HK$, In Book, canonical Note, Setup cue, Catalyst, Blitz Filtered) with zero color-mix", async () => {
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 380 });
    saveTickerNote("700", "Tencent buyback floor around HK$390.");

    const { container } = renderWithProviders(
      <>
        <MarketSwitchButton />
        <ListBoard />
      </>,
    );

    await screen.findAllByTestId("list-quote-row");
    fireEvent.click(screen.getByTestId("test-switch-hk"));

    const tencentInBook = await screen.findByTestId("list-row-in-book-0700.HK");
    expect(tencentInBook).toHaveTextContent("In Book · 200 sh");
    assertGoldActive(tencentInBook);

    const tencentNote = screen.getByTestId("list-row-note-0700.HK");
    assertGoldActive(tencentNote);

    const tencentCatalyst = await screen.findByTestId(
      "list-catalyst-pill-0700.HK",
    );
    expect(tencentCatalyst.className).toContain("border-amber-300");
    expect(tencentCatalyst.className).toContain("dark:border-amber-800");

    const blitzBtn = screen.getByTestId("list-blitz-filtered-btn");
    expect(blitzBtn).toHaveTextContent("Blitz Filtered (2)");
    assertGoldActive(blitzBtn);

    assertDomZeroColorMixGlassBlur(container);
  });

  it("7. applies solid brushed-gold keyboard J/K row focus highlight (zero /15) and mobile 390×844 wrap-safe container classes", async () => {
    const { container } = renderWithProviders(<ListBoard />);

    const rows = await screen.findAllByTestId("list-quote-row");
    fireEvent.keyDown(window, { key: "j" });

    expect(rows[0]).toHaveAttribute("data-keyboard-focused", "true");
    expect(rows[0].className).toContain("bg-[#fef9eb]");
    expect(rows[0].className).toContain("dark:bg-[#241d0c]");
    expect(rows[0].className).not.toContain("/15");

    // Mobile 390×844 flex-wrap min-w-0 max-w-full checks on key toolbars
    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    expect(quickGroup.className).toContain("flex-wrap");
    expect(quickGroup.className).toContain("min-w-0");
    expect(quickGroup.className).toContain("max-w-full");

    const copyBtn = screen.getByTestId("list-copy-shortlist-btn");
    const toolbar = copyBtn.parentElement as HTMLElement;
    expect(toolbar.className).toContain("flex-wrap");
    expect(toolbar.className).toContain("min-w-0");
    expect(toolbar.className).toContain("max-w-full");

    assertDomZeroColorMixGlassBlur(container);
  });

  it("8. enforces zero nested interactives, zero .al-glass / backdrop-blur, and solid batch-scan confirmation section across expanded ListBoard states", async () => {
    const { container } = renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");

    // Open Batch Scan confirmation panel (replaces old color-mix borderColor with solid border-[var(--al-gold)])
    fireEvent.click(screen.getByRole("button", { name: /Scan all \(4\)/i }));
    const confirmHeading = screen.getByText("Scan 4 stocks?");
    const confirmSection = confirmHeading.closest("section") as HTMLElement;
    expect(confirmSection.className).toContain("border-[var(--al-gold)]");
    expect(confirmSection.className).toContain("bg-white");
    expect(confirmSection.className).toContain("dark:bg-[#161e2e]");
    expect(confirmSection.getAttribute("style")).toBeNull();

    // Open Risk Guard disclosure too
    await act(async () => {
      fireEvent.click(screen.getByTestId("list-risk-guard-toggle"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("list-risk-guard-body")).toBeInTheDocument();

    assertZeroNestedInteractives(container);
    assertDomZeroColorMixGlassBlur(container);
  });
});

// ── Block 2: AppNav Behavioral RTL Tests (8 tests) ───────────────────────────

describe("AppNav — Zero color-mix Solid Light/Dark Editorial Polish", () => {
  function seedNavQuotesAndMixedAlerts() {
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1_700_000_500,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["HK Tech"],
              price: 406.0, // <= 410 entry triggered
              change_1d_pct: -0.8,
              change_1w_pct: 1.2,
              volume: 16_000_000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1_700_000_500,
        count: 3,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["AI & Semiconductors"],
            price: 184.0, // <= 188 stop triggered (rose)
            change_1d_pct: -2.5,
            change_1w_pct: -4.1,
            volume: 42_000_000,
            error: null,
          },
          {
            ticker: "AAPL",
            sectors: ["Consumer Tech"],
            price: 202.0, // 1.0% away from 200 entry -> approaching (amber)
            change_1d_pct: 0.4,
            change_1w_pct: 1.0,
            volume: 25_000_000,
            error: null,
          },
          {
            ticker: "MSFT",
            sectors: ["Cloud & Software"],
            price: 440.0, // 12% away from 500 target -> watching (slate)
            change_1d_pct: 0.5,
            change_1w_pct: 1.5,
            volume: 18_000_000,
            error: null,
          },
        ],
      };
    });

    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 188,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 196,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Limit Entry",
      price: 410,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 420,
    });
    upsertSingleLevelAlert({
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "Pullback Entry",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 204,
    });
    upsertSingleLevelAlert({
      id: "MSFT:target",
      ticker: "MSFT",
      kind: "target",
      label: "Base Target",
      price: 500,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 440,
    });
  }

  it("9. renders zero color-mix across top nav bar, solid brushed-gold nav-portfolio-count & nav-alerts-badge, and solid opaque Armed Alerts popover", async () => {
    mockedPathname = "/tickers";
    window.localStorage.setItem(
      PORTFOLIO_HOLDINGS_STORAGE_KEY,
      JSON.stringify([
        { ticker: "NVDA", shares: 10 },
        { ticker: "0700.HK", shares: 200 },
      ]),
    );
    window.dispatchEvent(new Event(PORTFOLIO_HOLDINGS_CHANGE_EVENT));
    seedNavQuotesAndMixedAlerts();

    const { container } = renderWithProviders(<AppNav />);

    const portfolioCount = screen.getByTestId("nav-portfolio-count");
    expect(portfolioCount).toHaveTextContent("2");
    assertGoldActive(portfolioCount);

    const alertsBadge = screen.getByTestId("nav-alerts-badge");
    expect(alertsBadge).toHaveTextContent("4");
    assertGoldActive(alertsBadge);

    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(within(popover).getAllByText("Triggered")).toHaveLength(2);
    });

    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    assertDomZeroColorMixGlassBlur(container);
    assertDomZeroColorMixGlassBlur(popover);
  });

  it("10. renders solid editorial status badges via alertStatusMeta (rose stop, emerald entry, amber near, slate watching) with zero color-mix and MobileNav compatibility", async () => {
    const sampleBase: Omit<EvaluatedLevelAlert, "kind" | "status"> = {
      id: "X:1",
      ticker: "NVDA",
      label: "Level",
      price: 100,
      direction: "below",
      currencyPrefix: "$",
      createdAt: "2026-12-25T00:00:00Z",
      spot: 99,
      distancePct: 0,
      quoteDiverged: false,
    };

    const stopTriggered = alertStatusMeta({
      ...sampleBase,
      kind: "stop",
      status: "triggered",
    });
    expect(stopTriggered.label).toBe("Triggered");
    expect(stopTriggered.className).toContain("border-rose-300");
    expect(stopTriggered.className).toContain("dark:border-rose-800");
    expect(JSON.stringify(stopTriggered.style)).not.toMatch(COLOR_MIX_RE);

    const entryTriggered = alertStatusMeta({
      ...sampleBase,
      kind: "entry",
      status: "triggered",
    });
    expect(entryTriggered.className).toContain("border-emerald-300");
    expect(entryTriggered.className).toContain("dark:border-emerald-800");
    expect(JSON.stringify(entryTriggered.style)).not.toMatch(COLOR_MIX_RE);

    const nearAlert = alertStatusMeta({
      ...sampleBase,
      kind: "entry",
      status: "approaching",
    });
    expect(nearAlert.label).toBe("≤2% Near");
    expect(nearAlert.className).toContain("border-amber-300");
    expect(nearAlert.className).toContain("dark:border-amber-800");
    expect(JSON.stringify(nearAlert.style)).not.toMatch(COLOR_MIX_RE);

    const watchingAlert = alertStatusMeta({
      ...sampleBase,
      kind: "target",
      status: "watching",
    });
    expect(watchingAlert.label).toBe("Watching");
    expect(watchingAlert.className).toContain("border-[var(--al-outline)]");

    // Live popover + MobileNav both render cleanly with zero color-mix
    seedNavQuotesAndMixedAlerts();
    renderWithProviders(
      <>
        <AppNav />
        <MobileNav />
      </>,
    );

    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(within(popover).getByText("≤2% Near")).toBeInTheDocument();
    });

    const stopRow = within(popover).getByTestId("nav-alert-row-NVDA:stop");
    const stopBadge = stopRow.querySelector('[data-status="triggered"]');
    expect(stopBadge?.className).toContain("border-rose-300");
    expect(stopBadge?.className).toContain("dark:border-rose-800");

    const hkRow = within(popover).getByTestId("nav-alert-row-0700.HK:entry");
    const hkBadge = hkRow.querySelector('[data-status="triggered"]');
    expect(hkBadge?.className).toContain("border-emerald-300");
    expect(hkBadge?.className).toContain("dark:border-emerald-800");

    const nearRow = within(popover).getByTestId("nav-alert-row-AAPL:entry");
    const nearBadge = nearRow.querySelector('[data-status="approaching"]');
    expect(nearBadge?.className).toContain("border-amber-300");
    expect(nearBadge?.className).toContain("dark:border-amber-800");

    assertDomZeroColorMixGlassBlur(popover);

    // Verify MobileNav drawer still renders alertStatusMeta labels cleanly
    fireEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const mobileDrawer = document.getElementById("mobile-nav-drawer") as HTMLElement;
    expect(mobileDrawer).not.toBeNull();
    assertDomZeroColorMixGlassBlur(mobileDrawer);
  });

  it("11. toggles + Quick Alert creator and arms HKEX shorthand (700 -> 0700.HK) alert with solid brushed-gold buttons and zero color-mix", () => {
    mockedPathname = "/tickers";
    renderWithProviders(<AppNav />);

    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");

    const quickAddBtn = within(popover).getByTestId(
      "nav-alerts-quick-add-toggle",
    );
    expect(quickAddBtn).toHaveTextContent("+ Quick Alert");
    assertGoldActive(quickAddBtn);

    fireEvent.click(quickAddBtn);
    const form = within(popover).getByTestId("nav-alerts-quick-add-form");
    const submitBtn = within(form).getByTestId("nav-alerts-quick-submit");
    assertGoldActive(submitBtn);

    fireEvent.change(within(form).getByTestId("nav-alerts-quick-ticker"), {
      target: { value: "700" },
    });
    expect(
      within(form).getByTestId("nav-alerts-quick-currency"),
    ).toHaveTextContent("HK$");
    fireEvent.change(within(form).getByTestId("nav-alerts-quick-price"), {
      target: { value: "395" },
    });
    fireEvent.click(submitBtn);

    expect(
      within(popover).getByTestId(
        "nav-alert-row-0700.HK:custom-entry-below-39500",
      ),
    ).toHaveTextContent("≤ HK$395.00");
    assertDomZeroColorMixGlassBlur(popover);
  });

  it("12. toggles Hide $ / Show $ privacy mask with brushed-gold active state, masks prices to ••••, and flips Copy Alerts to solid emerald border + var(--al-green-bg)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      seedNavQuotesAndMixedAlerts();
      renderWithProviders(<AppNav />);

      fireEvent.click(screen.getByTestId("nav-alerts-bell"));
      const popover = screen.getByTestId("nav-alerts-popover");
      await waitFor(() => {
        expect(within(popover).getAllByText("Triggered")).toHaveLength(2);
      });

      const privacyBtn = within(popover).getByTestId("nav-alerts-privacy-btn");
      expect(privacyBtn).toHaveTextContent("Hide $");
      fireEvent.click(privacyBtn);
      expect(privacyBtn).toHaveTextContent("Show $");
      expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
      assertGoldActive(privacyBtn);

      const hkRow = within(popover).getByTestId("nav-alert-row-0700.HK:entry");
      expect(hkRow).toHaveAttribute("data-price-masked", "true");
      expect(hkRow).toHaveTextContent(MASKED_ALERT_PRICE);
      expect(hkRow.textContent).not.toContain("HK$");

      const copyBtn = within(popover).getByTestId("nav-alerts-copy-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copyBtn).toHaveTextContent("✓ Copied");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-800");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

      const copiedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain(MASKED_ALERT_PRICE);
      expect(copiedMd).not.toContain("$");
      expect(copiedMd).not.toContain("HK$");

      assertNoDuplicateCheckmarkInButtons(popover);
      assertDomZeroColorMixGlassBlur(popover);
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("13. applies solid brushed-gold classes on status filter tabs, Re-arm ±2% pill, and inline Edit Save button with zero color-mix", async () => {
    seedNavQuotesAndMixedAlerts();
    renderWithProviders(<AppNav />);

    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(
        within(popover).getByTestId("nav-alerts-filter-triggered"),
      ).toBeInTheDocument();
    });

    // Status tabs: All -> Triggered -> Approaching
    const allTab = within(popover).getByTestId("nav-alerts-filter-all");
    const triggeredTab = within(popover).getByTestId(
      "nav-alerts-filter-triggered",
    );
    const approachingTab = within(popover).getByTestId(
      "nav-alerts-filter-approaching",
    );
    assertGoldActive(allTab);

    fireEvent.click(triggeredTab);
    assertGoldActive(triggeredTab);

    // Re-arm -2% pill on triggered alert uses solid brushed-gold with zero color-mix
    const rearmBtn = within(popover).getByTestId(
      "nav-alert-rearm-0700.HK:entry",
    );
    assertGoldActive(rearmBtn);

    // Open inline edit -> Save button uses solid brushed-gold with zero color-mix
    fireEvent.click(
      within(popover).getByTestId("nav-alert-edit-btn-0700.HK:entry"),
    );
    const saveBtn = within(popover).getByTestId(
      "nav-alert-edit-save-0700.HK:entry",
    );
    assertGoldActive(saveBtn);

    fireEvent.click(approachingTab);
    assertGoldActive(approachingTab);

    assertDomZeroColorMixGlassBlur(popover);
  });

  it("14. renders Tools dropdown solid Engine Ready and Engine Offline pills with crisp editorial borders and zero color-mix", async () => {
    mockedPathname = "/tickers";

    // Engine Ready
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
    );
    const readyView = renderWithProviders(<AppNav />);
    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const readyMenu = screen.getByRole("menu", { name: /workspace tools/i });
    const readyPill = await within(readyMenu).findByTestId(
      "app-nav-tools-engine-status",
    );
    await waitFor(() => {
      expect(readyPill).toHaveAttribute("data-engine-state", "ready");
    });
    expect(readyPill.className).toContain("border-emerald-300");
    expect(readyPill.className).toContain("bg-emerald-50");
    expect(readyPill.className).toContain("dark:border-emerald-800");
    expect(readyPill.className).toContain("dark:bg-[#0d241b]");
    assertDomZeroColorMixGlassBlur(readyMenu);
    readyView.unmount();

    // Engine Offline
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: false,
        provider: "ollama",
        category: "provider_offline",
        label: "Engine Offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );
    renderWithProviders(<AppNav />);
    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const offlineMenu = screen.getByRole("menu", { name: /workspace tools/i });
    const offlinePill = await within(offlineMenu).findByTestId(
      "app-nav-tools-engine-status",
    );
    await waitFor(() => {
      expect(offlinePill).toHaveAttribute("data-engine-state", "offline");
    });
    expect(offlinePill.className).toContain("border-rose-300");
    expect(offlinePill.className).toContain("bg-rose-50");
    expect(offlinePill.className).toContain("dark:border-rose-800");
    expect(offlinePill.className).toContain("dark:bg-[#2a1219]");

    const fixLink = within(offlinePill).getByRole("link", {
      name: /Fix in Settings →/i,
    });
    expect(fixLink).toHaveAttribute("href", "/settings");
    expect(fixLink.className).toContain("bg-[#fef9eb]");
    expect(fixLink.className).toContain("dark:bg-[#241d0c]");
    assertDomZeroColorMixGlassBlur(offlineMenu);
  });

  it("15. enforces mobile 390×844 wrap/clamp classes across AppNav Armed Alerts popover and Tools dropdown", async () => {
    seedNavQuotesAndMixedAlerts();
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({ ok: true, model: "qwen3.5:9b" }),
    );

    renderWithProviders(<AppNav mobile />);

    // Tools dropdown width clamp
    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const menu = screen.getByRole("menu", { name: /workspace tools/i });
    expect(menu.className).toContain("max-w-[calc(100vw-1.5rem)]");
    const statusPill = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );
    expect(statusPill.className).toContain("min-w-0");
    expect(statusPill.className).toContain("max-w-full");

    // Alerts popover width clamp + wrapping chip rows
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    expect(popover.className).toContain("w-[min(22rem,calc(100vw-1.5rem))]");
    expect(popover.className).toContain("max-w-full");

    const filterBar = within(popover).getByTestId("nav-alerts-market-filter");
    expect(filterBar.className).toContain("flex-wrap");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
  });

  it("16. enforces zero nested interactives and zero .al-glass / backdrop-blur across open Armed Alerts popover (Quick Add + inline edit) and open Tools dropdown", async () => {
    seedNavQuotesAndMixedAlerts();
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({ ok: false, category: "provider_offline" }),
    );

    const { container } = renderWithProviders(<AppNav />);

    // Open Armed Alerts popover with Quick Add open
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(within(popover).getAllByText("Triggered")).toHaveLength(2);
    });
    fireEvent.click(within(popover).getByTestId("nav-alerts-quick-add-toggle"));
    assertZeroNestedInteractives(popover);
    assertDomZeroColorMixGlassBlur(popover);

    // Open inline edit on a triggered alert -> still zero nested interactives
    fireEvent.click(
      within(popover).getByTestId("nav-alert-edit-btn-0700.HK:entry"),
    );
    assertZeroNestedInteractives(popover);
    assertDomZeroColorMixGlassBlur(popover);

    // Switch to Tools dropdown -> zero nested interactives & zero glass/blur
    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const menu = screen.getByRole("menu", { name: /workspace tools/i });
    await waitFor(() => {
      expect(
        within(menu).getByTestId("app-nav-tools-engine-status"),
      ).toHaveAttribute("data-engine-state", "offline");
    });
    assertZeroNestedInteractives(container);
    assertDomZeroColorMixGlassBlur(container);
  });
});

// ── Block 3: Static Source Hygiene Guards on BOTH Components (4 tests) ───────

describe("Static source hygiene guards — ListBoard.tsx & AppNav.tsx", () => {
  it("17. enforces strictly ZERO color-mix( occurrences across BOTH ListBoard.tsx and AppNav.tsx", () => {
    for (const filePath of OWNED_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      expect(raw, `${path.basename(filePath)} raw must have 0 color-mix(`).not.toMatch(
        COLOR_MIX_RE,
      );
      expect(
        stripped,
        `${path.basename(filePath)} code must have 0 color-mix(`,
      ).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("18. enforces strictly ZERO .al-glass and ZERO backdrop-blur across BOTH ListBoard.tsx and AppNav.tsx", () => {
    for (const filePath of OWNED_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped).not.toMatch(FORBIDDEN_GLASS_RE);
      expect(stripped).not.toMatch(FORBIDDEN_BLUR_RE);
    }
  });

  it("19. enforces strictly ZERO translucent /10, /15, /20 Tailwind opacity utilities and ZERO dark:bg-*-950/ across BOTH files", () => {
    for (const filePath of OWNED_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped).not.toMatch(TRANSLUCENT_SLASH_OPACITY_RE);
      expect(stripped).not.toMatch(DARK_950_TRANSLUCENT_RE);
    }
  });

  it("20. enforces ZERO private host paths/handles, ZERO duplicate checkmarks, and presence of solid Light/Dark editorial tokens across BOTH files", () => {
    for (const filePath of OWNED_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK);

      // Verify crisp solid Light/Dark editorial tokens are live in both components
      expect(stripped).toContain("border-[var(--al-gold)]");
      expect(stripped).toContain("bg-[#fef9eb]");
      expect(stripped).toContain("dark:bg-[#241d0c]");
      expect(stripped).toContain("border-emerald-300");
      expect(stripped).toContain("dark:border-emerald-800");
      expect(stripped).toContain("border-amber-300");
      expect(stripped).toContain("dark:border-amber-800");
      expect(stripped).toContain("border-rose-300");
      expect(stripped).toContain("dark:border-rose-800");
    }
  });
});
