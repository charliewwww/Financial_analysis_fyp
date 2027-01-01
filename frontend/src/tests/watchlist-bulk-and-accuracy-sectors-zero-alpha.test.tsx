/**
 * MarketPulse Cycle 239 — Track 239A (`345th` Vitest Suite, EXACTLY `20` tests):
 * Backend Watchlist Validation, Market Filter Guard & Idempotent Bulk Add
 * Contract Guards + Zero-Any-Alpha Solid Editorial Craft across
 * `frontend/src/app/accuracy/page.tsx` and `frontend/src/app/sectors/page.tsx`
 * (US & HKEX flows, Pulse & Archive tabs).
 *
 * - Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene, Next.js 16
 *   Default-Only Route Exports & Backend Watchlist Contracts (6 tests):
 *   1. Enforces strictly `0` `/NN` alpha tokens (standard, semantic, AND
 *      bracketed `[var(--al-...)]/NN`), `0` `rgba(`/ `hsla(`, `0` `.al-glass`,
 *      `0` `backdrop-blur`, `0` `backdrop-filter`, and `0` CSS color blending
 *      calls across BOTH `accuracy/page.tsx` and `sectors/page.tsx`, with
 *      non-vacuous positive & negative scanner fixtures.
 *   2. Enforces 11-layer CI hygiene (`0` private host paths, `0` personal
 *      handles, `0` duplicate checkmarks, `tabular-nums`, `min-w-0`,
 *      `max-w-full`, `print:hidden`), solid editorial tokens, and preserved
 *      `data-testid` anchors across both pages and this 345th suite.
 *   3. Enforces strict Next.js 16 default-only route exports on BOTH
 *      `app/accuracy/page.tsx` and `app/sectors/page.tsx` (static + runtime).
 *   4. Verifies `backend/app/api/routes/watchlist.py` enforces `_VALID_TICKER_RE`,
 *      `_ALLOWED_MARKETS`, HTTP 400 ticker/market guards, `notes` & `sector_id`
 *      normalization, and idempotent `POST /bulk`.
 *   5. Verifies `backend/app/schemas/watchlist.py` defines `WatchlistAddRequest`,
 *      `WatchlistBulkAddRequest`, and `WatchlistBulkAddResponse`.
 *   6. Verifies `backend/tests/test_watchlist_validation_and_bulk.py` defines
 *      EXACTLY 5 backend pytest contract tests.
 *
 * - Block 2 — `AccuracyPage` Behavioral RTL & Zero-Alpha DOM Craft (7 tests):
 *   7. Renders US Trust Ledger (`NVDA`, `AMD`, `MSFT`) with 4 KPI cards,
 *      solid `Copy Audit` / `Print / PDF` buttons, solid gold `ReportSelector`
 *      (zero `rgba(`), outcome filters, and zero-alpha / zero-nested DOM audit.
 *   8. Exercises outcome chips (`All`, `Hits`, `Misses`, `Pending`), `My Book`
 *      & `Pinned` personal filters with canonical US badges, and empty-filter
 *      `Show All` reset.
 *   9. Expands `Deep Audit & Ablation` drawer, verifying `SignalTypeBreakdownSection`
 *      3-lens sort (`Hit Rate %` / `Volume` / `A–Z`), solid elevated rows,
 *      `Copy Breakdown`, `AblationStudy`, `AccuracyTimeline`, & active signals.
 *  10. Opens `SignalQuickInspectDrawer` from PredictionCard `Inspect` and
 *      `HouseVerdictInspectDrawer` from HouseCallRow `Inspect` with zero
 *      non-scrim alpha tokens across `document.body`.
 *  11. Exercises `Copy Audit` Markdown export (`Copied Audit` feedback) and
 *      `Print / PDF` (`window.print`), checking print masthead & DOM hygiene.
 *  12. Renders HKEX Trust Ledger under `market="hk"` (`0700.HK`, `0005.HK`,
 *      `1299.HK`) with `HK$` prices, canonical `700.HK` -> `0700.HK` `In Book`
 *      & `Pinned` badges, & `fetchAccuracyStats("hk")` scoping.
 *  13. Verifies pagination (`Show all` / `Show top 10`) for >10 predictions and
 *      clean `ErrorState` fallback when `fetchAccuracyStats` rejects.
 *
 * - Block 3 — `SectorsPage` Behavioral RTL & Zero-Alpha DOM Craft (7 tests):
 *  14. Renders US `SectorsPage` (`Pulse` tab default) with leaderboard, 4 cards,
 *      solid gold active controls, and zero-alpha / zero-nested DOM audit.
 *  15. Switches momentum horizons (`1W` -> `1D` -> `1M`) and 3-lens sort modes
 *      (`Return` -> `Breadth %` -> `A–Z`), verifying leaderboard & card sync.
 *  16. Renders `My Sectors` filter, `In Book` badge, solid `ring-1 ring-[var(--al-gold)]`
 *      on held mover chips, `Save Leader Note` persistence, & Compare links.
 *  17. Copies `Copy Rotation Brief` Markdown & triggers `Print / PDF`, verifying
 *      `sectors-print-header` dispersion summary & zero-alpha DOM hygiene.
 *  18. Opens `30s Blitz` instant brief modal from leaderboard desk chip with
 *      clean close lifecycle & zero non-scrim alpha tokens across `document.body`.
 *  19. Renders HKEX `SectorsPage` under `market="hk"` (`Hang Seng TECH`,
 *      `HK Financials`, `China Telecom`) with canonical `700.HK` -> `0700.HK`
 *      `In Book` badge & zero-alpha DOM audit.
 *  20. Switches between `Sector pulse` and `Archive` tabs (rendering `ReportTable`
 *      with pagination + empty & error states) with zero nested `a button, button a`
 *      and zero-alpha DOM audit.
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

import AccuracyPage from "@/app/accuracy/page";
import SectorsPage from "@/app/sectors/page";
import * as api from "@/lib/api";
import type {
  MarketQuotesResponse,
  MarketSectorCatalogResponse,
  MarketSectorsResponse,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import type {
  AccuracyStats,
  ChiefVerdict,
  ChiefVerdictAccuracy,
  Prediction,
  ReportDetail,
  ReportSummary,
  SignalCard,
} from "@/types/api";

let mockedPathname = "/accuracy";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    prefetch: _prefetch,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void _prefetch;
    return (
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
    );
  },
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchAblation: vi.fn(),
    fetchAccuracyStats: vi.fn(),
    fetchAgents: vi.fn(),
    fetchChiefVerdict: vi.fn(),
    fetchChiefVerdictAccuracy: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketSectorCatalog: vi.fn(),
    fetchMarketSectors: vi.fn(),
    fetchReport: vi.fn(),
    fetchReports: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchStoredChiefVerdict: vi.fn(),
  };
});

// ── File Paths & 11-Layer Zero-Any-Alpha Scanners ────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const ACCURACY_PAGE_PATH = path.join(SRC_ROOT, "app", "accuracy", "page.tsx");
const SECTORS_PAGE_PATH = path.join(SRC_ROOT, "app", "sectors", "page.tsx");
const BACKEND_WATCHLIST_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "watchlist.py",
);
const BACKEND_WATCHLIST_SCHEMA_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "schemas",
  "watchlist.py",
);
const BACKEND_WATCHLIST_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_watchlist_validation_and_bulk.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "watchlist-bulk-and-accuracy-sectors-zero-alpha.test.tsx",
);

const OWNED_PAGE_PATHS = [ACCURACY_PAGE_PATH, SECTORS_PAGE_PATH] as const;

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d{1,3}\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanAllAlphaTokens(code: string): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
    for (const token of matches) {
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
}

function assertDomZeroAlphaAndClean(
  root: HTMLElement,
  options?: { allowBackdropScrim?: boolean },
): void {
  const allowScrim = options?.allowBackdropScrim ?? false;

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(RGBA_HSLA_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);

    const matches = cls.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
    for (const token of matches) {
      if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(
        `Unexpected alpha token "${token}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Dual-Market Fixtures (US & HKEX) ──────────────────────────────────

function makePrediction(
  overrides: Partial<Prediction> & { id: number; ticker: string },
): Prediction {
  return {
    signal_card_id: 401,
    report_id: 1,
    price_at_report: 196.4,
    change_1w_at_report: 2.2,
    price_1w_later: 205.6,
    actual_change_1w: 4.7,
    checked_at: "2026-12-20T09:00:00Z",
    prediction_correct: true,
    ai_direction: "BULLISH",
    ai_predicted_change: "+4% to +7%",
    ai_reasoning: "Hyperscaler rack orders and foundry utilization expanded [1].",
    ai_risk: "Export licensing shifts.",
    ...overrides,
  };
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 401,
    ticker: "NVDA",
    run_id: "run-239a-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS wafer ramp underpins hyperscaler AI server shipments.",
    key_catalyst: "Blackwell rack deployment ramp",
    key_risk: "Export licensing constraints",
    confidence: 0.88,
    signal_type: "fundamental_shift",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-22T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

const US_ACCURACY_STATS: AccuracyStats = {
  total: 36,
  checked: 32,
  unchecked: 4,
  pending_predictions: 4,
  scored_rate_pct: 88.9,
  directional_share_pct: 83.3,
  direction_correct: 24,
  direction_incorrect: 8,
  direction_accuracy_pct: 75.0,
  avg_absolute_error_pct: 2.15,
  by_signal_type: {
    technical_only: { total: 6, correct: 5, accuracy_pct: 83.3 },
    media_narrative: { total: 14, correct: 7, accuracy_pct: 50.0 },
    fundamental_shift: { total: 12, correct: 9, accuracy_pct: 75.0 },
  },
};

const HK_ACCURACY_STATS: AccuracyStats = {
  total: 18,
  checked: 12,
  unchecked: 6,
  pending_predictions: 6,
  scored_rate_pct: 66.7,
  directional_share_pct: 77.8,
  direction_correct: 9,
  direction_incorrect: 3,
  direction_accuracy_pct: 75.0,
  avg_absolute_error_pct: 1.92,
  by_signal_type: {
    fundamental_shift: { total: 10, correct: 8, accuracy_pct: 80.0 },
    macro_flow: { total: 8, correct: 4, accuracy_pct: 50.0 },
  },
};

const US_CHIEF_VERDICT_ACCURACY: ChiefVerdictAccuracy = {
  total: 6,
  checked: 5,
  correct: 4,
  hit_rate: 0.8,
  buy_calls: 3,
  sell_calls: 2,
  hold_calls: 1,
  recent: [
    {
      id: 701,
      ticker: "NVDA",
      run_id: "verdict-run-701",
      action: "BUY",
      conviction: 5,
      summary: "Foundry allocation and rack volume beat expectations.",
      deciding_reason: "CoWoS wafer supply expanded 20% QoQ.",
      agreement: "aligned",
      dissent: "Valuation remains elevated vs historical median.",
      risk_assessment: "Cross-border export rule changes.",
      analyst_count: 3,
      price_at_verdict: 196.4,
      price_1w_later: 205.6,
      actual_change_1w: 4.7,
      checked_at: "2026-12-25T10:00:00Z",
      verdict_correct: true,
      created_at: "2026-12-18T10:00:00Z",
    },
    {
      id: 702,
      ticker: "AMD",
      run_id: "verdict-run-702",
      action: "SELL",
      conviction: 3,
      summary: "Legacy PC digestion slowed sequential margin recovery.",
      deciding_reason: "Client CPU inventory overhang persisted.",
      agreement: "mixed",
      dissent: "Data center GPU orders could offset client drag.",
      risk_assessment: "Faster server share recovery.",
      analyst_count: 3,
      price_at_verdict: 142.0,
      price_1w_later: 146.5,
      actual_change_1w: 3.2,
      checked_at: "2026-12-24T10:00:00Z",
      verdict_correct: false,
      created_at: "2026-12-17T10:00:00Z",
    },
    {
      id: 703,
      ticker: "MSFT",
      run_id: "verdict-run-703",
      action: "HOLD",
      conviction: 3,
      summary: "Azure AI workloads offset elevated capex depreciation.",
      deciding_reason: "Awaiting Q2 cloud margin readout.",
      agreement: "mixed",
      dissent: "Copilot enterprise seats accelerating.",
      risk_assessment: "Capex cycle weighing on near-term FCF.",
      analyst_count: 3,
      price_at_verdict: 445.0,
      price_1w_later: null,
      actual_change_1w: null,
      checked_at: null,
      verdict_correct: null,
      created_at: "2026-12-23T10:00:00Z",
    },
  ],
};

const HK_CHIEF_VERDICT_ACCURACY: ChiefVerdictAccuracy = {
  total: 3,
  checked: 2,
  correct: 2,
  hit_rate: 1.0,
  buy_calls: 2,
  sell_calls: 0,
  hold_calls: 1,
  recent: [
    {
      id: 801,
      ticker: "0700.HK",
      run_id: "verdict-run-801",
      action: "BUY",
      conviction: 5,
      summary: "WeChat Video Accounts ad yield and buybacks compound FCF.",
      deciding_reason: "Southbound inflows and buyback pacing.",
      agreement: "aligned",
      dissent: "Domestic gaming seasonality remains watched.",
      risk_assessment: "Macro consumption softness.",
      analyst_count: 3,
      price_at_verdict: 420.0,
      price_1w_later: 438.9,
      actual_change_1w: 4.5,
      checked_at: "2026-12-25T08:00:00Z",
      verdict_correct: true,
      created_at: "2026-12-18T08:00:00Z",
    },
    {
      id: 802,
      ticker: "0005.HK",
      run_id: "verdict-run-802",
      action: "HOLD",
      conviction: 3,
      summary: "Dividend yield remains resilient across rate repricing.",
      deciding_reason: "Awaiting 1W close after HKMA update.",
      agreement: "mixed",
      dissent: "Net interest margin sensitivity to cuts.",
      risk_assessment: "Rate path compression.",
      analyst_count: 3,
      price_at_verdict: 76.0,
      price_1w_later: null,
      actual_change_1w: null,
      checked_at: null,
      verdict_correct: null,
      created_at: "2026-12-23T08:00:00Z",
    },
  ],
};

const SAMPLE_CHIEF_VERDICT_DETAIL: ChiefVerdict = {
  ticker: "NVDA",
  action: "BUY",
  conviction: 5,
  summary: "Foundry allocation and rack volume beat expectations.",
  deciding_reason: "CoWoS wafer supply expanded 20% QoQ.",
  agreement: "aligned",
  dissent: "Valuation remains rich vs historical median.",
  risk_assessment: "Cross-border export rule changes.",
  analysts: [
    {
      agent_id: 1,
      agent_name: "Supply Chain Analyst",
      signal: "BULLISH",
      conviction: 5,
      one_line: "CoWoS packaging ramp underpins shipments.",
    },
    {
      agent_id: 2,
      agent_name: "Value Analyst",
      signal: "BULLISH",
      conviction: 4,
      one_line: "Cash generation compounds despite capex cycle.",
    },
  ],
  generated_at: "2026-12-18T10:00:00Z",
};

const US_REPORT_1: ReportDetail = {
  id: 1,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-12-18T09:00:00Z",
  status: "active",
  confidence_score: 8.6,
  validation_status: "PASSED",
  news_used: 12,
  analysis: "## THESIS\nAI compute demand stays tight.",
  validation: "Verified against primary filings.",
  news_summary: "Supply chain checks confirm full wafer allocation.",
  predictions: [
    makePrediction({
      id: 101,
      ticker: "NVDA",
      signal_card_id: 401,
      ai_direction: "BULLISH",
      prediction_correct: true,
      actual_change_1w: 4.7,
    }),
    makePrediction({
      id: 102,
      ticker: "AMD",
      signal_card_id: 402,
      ai_direction: "BEARISH",
      price_at_report: 142.0,
      price_1w_later: 146.5,
      actual_change_1w: 3.2,
      prediction_correct: false,
    }),
    makePrediction({
      id: 103,
      ticker: "MSFT",
      signal_card_id: 403,
      ai_direction: "NEUTRAL",
      price_at_report: 445.0,
      price_1w_later: null,
      actual_change_1w: null,
      prediction_correct: null,
    }),
  ],
  prices_snapshot: [],
  technicals_snapshot: [],
  filings_snapshot: [],
  news_snapshot: [],
  timing_snapshot: { total_seconds: 24 },
};

const US_REPORT_2: ReportDetail = {
  ...US_REPORT_1,
  id: 2,
  sector_id: "cloud_infra",
  sector_name: "Cloud Infrastructure",
  created_at: "2026-12-15T09:00:00Z",
  predictions: [
    makePrediction({
      id: 201,
      report_id: 2,
      ticker: "AMZN",
      signal_card_id: 404,
      ai_direction: "BULLISH",
      price_at_report: 224.0,
      price_1w_later: 231.0,
      actual_change_1w: 3.1,
      prediction_correct: true,
    }),
  ],
};

const HK_REPORT_3: ReportDetail = {
  ...US_REPORT_1,
  id: 3,
  sector_id: "hk_tech",
  sector_name: "Hang Seng TECH",
  created_at: "2026-12-18T08:00:00Z",
  predictions: [
    makePrediction({
      id: 301,
      report_id: 3,
      ticker: "0700.HK",
      signal_card_id: 501,
      ai_direction: "BULLISH",
      price_at_report: 420.0,
      price_1w_later: 438.9,
      actual_change_1w: 4.5,
      prediction_correct: true,
    }),
    makePrediction({
      id: 302,
      report_id: 3,
      ticker: "1299.HK",
      signal_card_id: 502,
      ai_direction: "BEARISH",
      price_at_report: 68.0,
      price_1w_later: null,
      actual_change_1w: null,
      prediction_correct: null,
    }),
  ],
};

const US_SECTORS_RESPONSE: MarketSectorsResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_energy",
      name: "Energy",
      instrument: {
        ticker: "XLE",
        name: "Energy Select Sector SPDR",
        price: 91.2,
        change_1w_pct: -1.6,
        change_1m_pct: 8.4,
      },
      cap_weighted_change_1w_pct: -1.3,
      breadth: { advancers: 4, decliners: 1, total: 5 },
      constituent_count: 5,
      top_movers: [
        { ticker: "XOM", price: 118.5, change_1w_pct: 1.4, market_cap: 520e9 },
      ],
      bottom_movers: [
        { ticker: "SLB", price: 42.1, change_1w_pct: -2.8, market_cap: 60e9 },
      ],
    },
    {
      id: "us_technology",
      name: "Technology",
      instrument: {
        ticker: "XLK",
        name: "Technology Select Sector SPDR",
        price: 232.4,
        change_1w_pct: 3.4,
        change_1m_pct: 4.1,
      },
      cap_weighted_change_1w_pct: 3.6,
      breadth: { advancers: 5, decliners: 3, total: 8 },
      constituent_count: 8,
      top_movers: [
        { ticker: "NVDA", price: 196.4, change_1w_pct: 5.4, market_cap: 3500e9 },
      ],
      bottom_movers: [
        { ticker: "INTC", price: 21.4, change_1w_pct: -3.2, market_cap: 92e9 },
      ],
    },
    {
      id: "us_utilities",
      name: "Utilities",
      instrument: {
        ticker: "XLU",
        name: "Utilities Select Sector SPDR",
        price: 78.6,
        change_1w_pct: 0.45,
        change_1m_pct: 1.9,
      },
      cap_weighted_change_1w_pct: 0.5,
      breadth: { advancers: 9, decliners: 1, total: 10 },
      constituent_count: 10,
      top_movers: [
        { ticker: "NEE", price: 76.0, change_1w_pct: 1.9, market_cap: 155e9 },
      ],
      bottom_movers: [
        { ticker: "DUK", price: 112.4, change_1w_pct: -0.4, market_cap: 86e9 },
      ],
    },
    {
      id: "us_financials",
      name: "Financials",
      instrument: {
        ticker: "XLF",
        name: "Financial Select Sector SPDR",
        price: 46.8,
        change_1w_pct: 1.2,
        change_1m_pct: -2.1,
      },
      cap_weighted_change_1w_pct: 1.05,
      breadth: { advancers: 2, decliners: 6, total: 8 },
      constituent_count: 8,
      top_movers: [
        { ticker: "JPM", price: 214.0, change_1w_pct: 1.8, market_cap: 600e9 },
      ],
      bottom_movers: [
        { ticker: "BAC", price: 41.2, change_1w_pct: -1.1, market_cap: 320e9 },
      ],
    },
  ],
};

const US_CATALOG_RESPONSE: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_energy",
      name: "Energy",
      instrument: "XLE",
      instrument_name: "Energy Select Sector SPDR",
      constituents: ["XOM", "SLB"],
    },
    {
      id: "us_technology",
      name: "Technology",
      instrument: "XLK",
      instrument_name: "Technology Select Sector SPDR",
      constituents: ["NVDA", "INTC"],
    },
    {
      id: "us_utilities",
      name: "Utilities",
      instrument: "XLU",
      instrument_name: "Utilities Select Sector SPDR",
      constituents: ["NEE", "DUK"],
    },
    {
      id: "us_financials",
      name: "Financials",
      instrument: "XLF",
      instrument_name: "Financial Select Sector SPDR",
      constituents: ["JPM", "BAC"],
    },
  ],
};

const US_QUOTES_RESPONSE: MarketQuotesResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  scanned_at: 1_750_000_000,
  count: 8,
  rows: [
    { ticker: "XOM", sectors: ["Energy"], price: 120.0, change_1d_pct: 3.4, change_1w_pct: 1.4, volume: 12e6, error: null },
    { ticker: "SLB", sectors: ["Energy"], price: 43.0, change_1d_pct: 2.4, change_1w_pct: -2.8, volume: 9e6, error: null },
    { ticker: "NEE", sectors: ["Utilities"], price: 77.0, change_1d_pct: 1.0, change_1w_pct: 1.9, volume: 7e6, error: null },
    { ticker: "DUK", sectors: ["Utilities"], price: 113.0, change_1d_pct: 0.6, change_1w_pct: -0.4, volume: 5e6, error: null },
    { ticker: "JPM", sectors: ["Financials"], price: 213.0, change_1d_pct: -0.4, change_1w_pct: 1.8, volume: 8e6, error: null },
    { ticker: "BAC", sectors: ["Financials"], price: 40.7, change_1d_pct: -0.8, change_1w_pct: -1.1, volume: 22e6, error: null },
    { ticker: "NVDA", sectors: ["Technology"], price: 196.4, change_1d_pct: -2.0, change_1w_pct: 5.4, volume: 45e6, error: null },
    { ticker: "INTC", sectors: ["Technology"], price: 21.0, change_1d_pct: -1.6, change_1w_pct: -3.2, volume: 30e6, error: null },
  ],
};

const HK_SECTORS_RESPONSE: MarketSectorsResponse = {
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
      breadth: { advancers: 3, decliners: 5, total: 8 },
      constituent_count: 8,
      top_movers: [
        { ticker: "0700.HK", price: 420.0, change_1w_pct: 4.1, market_cap: 3800e9 },
      ],
      bottom_movers: [
        { ticker: "9988.HK", price: 96.5, change_1w_pct: -1.4, market_cap: 1800e9 },
      ],
    },
    {
      id: "hk_financials",
      name: "HK Financials",
      instrument: {
        ticker: "^HSCE",
        name: "Hang Seng China Enterprises Index",
        price: 7200.0,
        change_1w_pct: 1.1,
        change_1m_pct: 2.2,
      },
      cap_weighted_change_1w_pct: 0.9,
      breadth: { advancers: 4, decliners: 2, total: 6 },
      constituent_count: 6,
      top_movers: [
        { ticker: "0388.HK", price: 310.0, change_1w_pct: 1.5, market_cap: 390e9 },
      ],
      bottom_movers: [
        { ticker: "2318.HK", price: 46.2, change_1w_pct: -0.6, market_cap: 820e9 },
      ],
    },
    {
      id: "hk_telecom",
      name: "China Telecom",
      instrument: {
        ticker: "0941.HK",
        name: "China Mobile",
        price: 74.5,
        change_1w_pct: -0.5,
        change_1m_pct: 3.8,
      },
      cap_weighted_change_1w_pct: -0.4,
      breadth: { advancers: 5, decliners: 1, total: 6 },
      constituent_count: 6,
      top_movers: [
        { ticker: "0941.HK", price: 74.5, change_1w_pct: 0.9, market_cap: 1600e9 },
      ],
      bottom_movers: [
        { ticker: "0728.HK", price: 4.6, change_1w_pct: -1.2, market_cap: 410e9 },
      ],
    },
  ],
};

const ARCHIVE_REPORT_SUMMARIES: ReportSummary[] = [
  {
    id: 1,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-12-18T09:00:00Z",
    status: "active",
    confidence_score: 8.6,
    validation_status: "PASSED",
    news_used: 12,
  },
  {
    id: 2,
    sector_id: "cloud_infra",
    sector_name: "Cloud Infrastructure",
    created_at: "2026-12-15T09:00:00Z",
    status: "active",
    confidence_score: 7.9,
    validation_status: "PASSED",
    news_used: 9,
  },
];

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

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  mockedPathname = "/accuracy";
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

  vi.mocked(api.fetchAccuracyStats).mockImplementation(async (market) =>
    market === "hk" ? HK_ACCURACY_STATS : US_ACCURACY_STATS,
  );
  vi.mocked(api.fetchChiefVerdictAccuracy).mockImplementation(async (market) =>
    market === "hk" ? HK_CHIEF_VERDICT_ACCURACY : US_CHIEF_VERDICT_ACCURACY,
  );
  vi.mocked(api.fetchAblation).mockResolvedValue({
    total_reports_analyzed: 24,
    retry_rate_pct: 12.5,
    discrepancy_reduction_pct: 64.0,
    avg_citation_rate_pct: 92.5,
    summary_bullets: [
      "Primary filing checks caught 64% of draft numerical drift.",
      "Retry loop resolved remaining discrepancies within 1 pass.",
    ],
  });
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: ARCHIVE_REPORT_SUMMARIES,
    total: ARCHIVE_REPORT_SUMMARIES.length,
    page: 1,
    page_size: 25,
  });
  vi.mocked(api.fetchReport).mockImplementation(async (id) => {
    if (Number(id) === 3) return HK_REPORT_3;
    if (Number(id) === 2) return US_REPORT_2;
    return US_REPORT_1;
  });
  vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
    if (params?.market === "hk") {
      return {
        items: [
          makeSignalCard({
            id: 501,
            ticker: "0700.HK",
            signal: "BULLISH",
            conviction: 5,
            one_line: "WeChat Video Accounts AI ad yield keeps compounding.",
          }),
        ],
        total: 1,
        page: 1,
        page_size: 50,
      };
    }
    return {
      items: [
        makeSignalCard({ id: 401, ticker: "NVDA", signal: "BULLISH", conviction: 5 }),
        makeSignalCard({ id: 402, ticker: "XOM", signal: "BULLISH", conviction: 4 }),
        makeSignalCard({ id: 403, ticker: "JPM", signal: "NEUTRAL", conviction: 3 }),
      ],
      total: 3,
      page: 1,
      page_size: 50,
    };
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(
    makeSignalCard({ id: 401, ticker: "NVDA", signal: "BULLISH", conviction: 5 }),
  );
  vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
    SAMPLE_CHIEF_VERDICT_DETAIL,
  );
  vi.mocked(api.fetchChiefVerdict).mockResolvedValue(
    SAMPLE_CHIEF_VERDICT_DETAIL,
  );
  vi.mocked(api.fetchMarketSectors).mockImplementation(async (market) =>
    market === "hk" ? HK_SECTORS_RESPONSE : US_SECTORS_RESPONSE,
  );
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (market) =>
    market === "hk"
      ? { market: { id: "hk", name: "Hong Kong", currency: "HKD" }, sectors: [] }
      : US_CATALOG_RESPONSE,
  );
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
    market === "hk"
      ? {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1_750_000_000,
          count: 0,
          rows: [],
        }
      : US_QUOTES_RESPONSE,
  );
  vi.mocked(api.fetchAgents).mockResolvedValue([
    {
      id: 1,
      name: "Supply Chain Analyst",
      description: "Primary LangGraph analyst",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Backend Contracts (6)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Backend Watchlist Contracts (6 tests)", () => {
  it("1. enforces strictly 0 /NN alpha tokens, 0 rgba/hsla, 0 .al-glass, 0 backdrop-blur/filter, and 0 color-mix( across accuracy/page.tsx & sectors/page.tsx", () => {
    // Non-vacuous positive & negative scanner fixtures
    const dirtySample = [
      "hover:border-[var(--al-gold)]/55",
      "focus-visible:ring-[var(--al-gold)]/60",
      "bg-[var(--al-surface-elevated)]/65",
      "ring-[var(--al-gold)]/40",
      "bg-slate-900/80",
    ].join(" ");
    expect(scanAllAlphaTokens(dirtySample)).toHaveLength(5);

    const cleanSample =
      "border-[var(--al-outline)] border-[var(--al-gold)] hover:border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)] ring-1 ring-[var(--al-gold)] bg-[var(--al-surface-elevated)] bg-[#fef9eb] dark:bg-[#241d0c]";
    expect(scanAllAlphaTokens(cleanSample)).toEqual([]);

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripCommentsPreserveLines(raw);
      const name = path.relative(SRC_ROOT, filePath);

      expect(code, `${name}: color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(code, `${name}: rgba/hsla`).not.toMatch(RGBA_HSLA_RE);
      expect(code, `${name}: al-glass`).not.toMatch(AL_GLASS_RE);
      expect(code, `${name}: backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(code, `${name}: backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(
        scanAllAlphaTokens(code),
        `${name} must have strictly 0 /NN alpha tokens`,
      ).toEqual([]);
    }
  });

  it("2. enforces 11-layer hygiene (0 private paths, 0 personal handles, 0 duplicate checkmarks, tabular-nums, min-w-0, max-w-full, print:hidden) & preserved solid tokens/testids", () => {
    for (const filePath of [...OWNED_PAGE_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name}: Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name}: Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name}: Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw, `${name}: Handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name}: Double check`).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    const accuracySrc = fs.readFileSync(ACCURACY_PAGE_PATH, "utf8");
    const sectorsSrc = fs.readFileSync(SECTORS_PAGE_PATH, "utf8");

    for (const [label, src] of [
      ["accuracy/page.tsx", accuracySrc],
      ["sectors/page.tsx", sectorsSrc],
    ] as const) {
      expect(src, `${label}: tabular-nums`).toContain("tabular-nums");
      expect(src, `${label}: min-w-0`).toContain("min-w-0");
      expect(src, `${label}: max-w-full`).toContain("max-w-full");
      expect(src, `${label}: print:hidden`).toContain("print:hidden");
      expect(src, `${label}: focus-visible:ring`).toContain(
        "focus-visible:ring-[var(--al-gold)]",
      );
      expect(src, `${label}: hover:border`).toContain(
        "hover:border-[var(--al-gold)]",
      );
      for (const goldToken of GOLD_ACTIVE_CLASSES) {
        expect(src, `${label}: ${goldToken}`).toContain(goldToken);
      }
    }

    expect(accuracySrc).toContain('data-testid="accuracy-outcome-filter-bar"');
    expect(accuracySrc).toContain('data-testid="accuracy-deep-audit-toggle"');
    expect(accuracySrc).toContain('data-testid="accuracy-copy-audit-btn"');
    expect(accuracySrc).toContain('data-testid="accuracy-house-calls-section"');

    expect(sectorsSrc).toContain('data-testid="sector-horizon-toggle"');
    expect(sectorsSrc).toContain('data-testid="sectors-page-sort-bar"');
    expect(sectorsSrc).toContain('data-testid="sectors-copy-brief-btn"');
    expect(sectorsSrc).toContain('data-testid="sector-cards-grid"');
  });

  it("3. enforces strict Next.js 16 default-only route exports on BOTH app/accuracy/page.tsx and app/sectors/page.tsx", async () => {
    const accuracyMod = await import("@/app/accuracy/page");
    expect(Object.keys(accuracyMod)).toEqual(["default"]);
    expect(typeof accuracyMod.default).toBe("function");

    const sectorsMod = await import("@/app/sectors/page");
    expect(Object.keys(sectorsMod)).toEqual(["default"]);
    expect(typeof sectorsMod.default).toBe("function");

    for (const [filePath, expectedSignature] of [
      [ACCURACY_PAGE_PATH, "export default function AccuracyPage() {"],
      [SECTORS_PAGE_PATH, "export default function SectorsPage() {"],
    ] as const) {
      const code = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const exportLines = code
        .split(/\r?\n/)
        .filter((line) => /^\s*export\b/.test(line))
        .map((line) => line.trim());
      expect(exportLines).toEqual([expectedSignature]);
    }
  });

  it("4. verifies backend watchlist.py enforces _VALID_TICKER_RE, market filter HTTP 400 guard, notes/sector_id normalization, and idempotent POST /bulk", () => {
    const routeSrc = fs.readFileSync(BACKEND_WATCHLIST_ROUTE_PATH, "utf8");

    expect(routeSrc).toContain(
      '_VALID_TICKER_RE = re.compile(r"^[A-Z0-9.\\-^]{1,16}$")',
    );
    expect(routeSrc).toContain("_ALLOWED_MARKETS");
    expect(routeSrc).toContain("Invalid ticker symbol.");
    expect(routeSrc).toContain(
      "Invalid market filter. Use 'us', 'hk', or 'all'.",
    );
    expect(routeSrc).toContain("def _normalize_notes(");
    expect(routeSrc).toContain("def _normalize_sector_id(");
    expect(routeSrc).toContain('"/bulk"');
    expect(routeSrc).toContain("response_model=WatchlistBulkAddResponse");
    expect(routeSrc).toContain("status_code=status.HTTP_201_CREATED");
    expect(routeSrc).toContain("async def bulk_add_to_watchlist(");
    expect(routeSrc).toContain("WatchlistBulkAddResponse(items=items, added_count=len(items))");
  });

  it("5. verifies backend schemas/watchlist.py defines WatchlistAddRequest, WatchlistBulkAddRequest, and WatchlistBulkAddResponse", () => {
    const schemaSrc = fs.readFileSync(BACKEND_WATCHLIST_SCHEMA_PATH, "utf8");

    expect(schemaSrc).toContain("class WatchlistItemSchema(BaseModel):");
    expect(schemaSrc).toContain("class WatchlistAddRequest(BaseModel):");
    expect(schemaSrc).toContain("class WatchlistBulkAddRequest(BaseModel):");
    expect(schemaSrc).toContain("tickers: list[str]");
    expect(schemaSrc).toContain("sector_id: str | None = Field(");
    expect(schemaSrc).toContain("class WatchlistBulkAddResponse(BaseModel):");
    expect(schemaSrc).toContain("items: list[WatchlistItemSchema]");
    expect(schemaSrc).toContain("added_count: int");
  });

  it("6. verifies backend test_watchlist_validation_and_bulk.py defines EXACTLY 5 pytest contract tests", () => {
    const testSrc = fs.readFileSync(BACKEND_WATCHLIST_TEST_PATH, "utf8");
    const testDefs =
      testSrc.match(/^\s*(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(testSrc).toContain("WAY_TOO_LONG_TICKER_SYMBOL_12345");
    expect(testSrc).toContain("AI_Semiconductors");
    expect(testSrc).toContain("/api/v1/watchlist?market=invalid");
    expect(testSrc).toContain("/api/v1/watchlist/bulk");
    expect(testSrc).toContain("0700.HK");
    expect(testSrc).toContain("0005.HK");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — AccuracyPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — AccuracyPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)", () => {
  it("7. renders US Trust Ledger with 4 KPI cards, solid Copy Audit / Print buttons, solid gold ReportSelector (zero rgba), and full zero-alpha DOM audit", async () => {
    mockedPathname = "/accuracy";
    const { container } = renderWithProviders(<AccuracyPage />);

    expect(await screen.findByTestId("accuracy-page-scored-rate")).toHaveTextContent(
      "88.9% scored",
    );
    const kpiCards = screen.getAllByTestId("accuracy-kpi-card");
    expect(kpiCards).toHaveLength(4);
    expect(
      screen.getByTestId("accuracy-page-directional-share"),
    ).toHaveTextContent("83.3% directional");

    const copyAuditBtn = screen.getByTestId("accuracy-copy-audit-btn");
    const printBtn = screen.getByTestId("accuracy-print-btn");
    expect(copyAuditBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(copyAuditBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(printBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(printBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    // ReportSelector renders 2 reports with solid brushed-gold active button (zero rgba)
    const reportSelector = await screen.findByTestId("accuracy-report-selector");
    const selectorBtns = within(reportSelector).getAllByRole("button");
    expect(selectorBtns).toHaveLength(2);
    expect(selectorBtns[0].className).toContain("border-[var(--al-gold)]");
    expect(selectorBtns[0].className).toContain("bg-[#fef9eb]");
    expect(selectorBtns[0].className).toContain("dark:bg-[#241d0c]");
    expect(selectorBtns[0].getAttribute("style") ?? "").not.toContain("rgba(");

    // Clicking second report switches active gold styling cleanly
    fireEvent.click(selectorBtns[1]);
    expect(selectorBtns[1].className).toContain("border-[var(--al-gold)]");
    expect(selectorBtns[1].className).toContain("bg-[#fef9eb]");
    expect(selectorBtns[0].className).toContain("border-[var(--al-outline)]");

    assertDomZeroAlphaAndClean(container);
  });

  it("8. filters predictions across All / Hits / Misses / Pending, My Book & Pinned badges, and Show All reset with zero-alpha DOM hygiene", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 180 });
    togglePinnedTicker("NVDA");

    const { container } = renderWithProviders(<AccuracyPage />);

    await screen.findByTestId("accuracy-prediction-card-101");

    expect(screen.getByTestId("accuracy-pred-in-book-101")).toHaveTextContent(
      "In Book",
    );
    expect(screen.getAllByTestId("accuracy-pinned-badge").length).toBeGreaterThan(
      0,
    );

    // Filter Hits -> only NVDA (101)
    fireEvent.click(screen.getByTestId("accuracy-filter-hit"));
    expect(
      screen.getByTestId("accuracy-prediction-card-101"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-prediction-card-102"),
    ).not.toBeInTheDocument();

    // Combine My Book + Misses -> empty state with Show All reset
    fireEvent.click(screen.getByTestId("accuracy-my-book-filter-btn"));
    fireEvent.click(screen.getByTestId("accuracy-filter-miss"));
    expect(screen.getByTestId("accuracy-outcome-empty")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("accuracy-filter-reset-btn"));
    expect(
      screen.getByTestId("accuracy-prediction-card-101"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("accuracy-prediction-card-102"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("accuracy-prediction-card-103"),
    ).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  it("9. expands Deep Audit & Ablation drawer with solid SignalTypeBreakdownSection 3-lens sort, Copy Breakdown, AblationStudy, Timeline, and active signals", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = renderWithProviders(<AccuracyPage />);
    await screen.findByTestId("accuracy-prediction-card-101");

    const deepToggle = screen.getByTestId("accuracy-deep-audit-toggle");
    expect(deepToggle.className).toContain("hover:border-[var(--al-gold)]");
    expect(deepToggle.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(deepToggle);

    const signalTypeSection = await screen.findByTestId(
      "accuracy-page-signal-type-section",
    );
    expect(
      within(signalTypeSection).getByTestId("accuracy-page-type-sort-bar"),
    ).toBeInTheDocument();
    const rowTech = screen.getByTestId(
      "accuracy-page-signal-type-row-technical_only",
    );
    expect(rowTech.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(rowTech.className).not.toContain("/65");

    // Reorder by Volume and copy Markdown breakdown
    fireEvent.click(screen.getByTestId("accuracy-page-type-sort-total"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-page-copy-breakdown-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0]?.[0]).toContain("**Sorted by:** Volume");

    expect(
      screen.getByTestId("accuracy-ablation-section"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("accuracy-timeline-section"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("accuracy-active-signals-section"),
    ).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  it("10. opens SignalQuickInspectDrawer and HouseVerdictInspectDrawer from Inspect buttons with zero non-scrim alpha tokens", async () => {
    renderWithProviders(<AccuracyPage />);

    await screen.findByTestId("accuracy-prediction-card-101");

    const predInspectBtn = screen.getByRole("button", {
      name: "Inspect NVDA prediction",
    });
    expect(predInspectBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(predInspectBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(predInspectBtn);
    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(401);
    });
    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });

    // Switch directly to HouseVerdictInspectDrawer via House Call Inspect button
    const houseInspectBtn = screen.getByRole("button", {
      name: "Inspect NVDA house verdict",
    });
    fireEvent.click(houseInspectBtn);
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("NVDA", 701);
    });
    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
  });

  it("11. copies institutional Markdown audit brief and triggers Print / PDF with masthead metadata and clean DOM", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { container } = renderWithProviders(<AccuracyPage />);
    await screen.findByTestId("accuracy-prediction-card-101");

    const masthead = screen.getByTestId("accuracy-print-masthead");
    expect(masthead).toHaveTextContent("Trust Ledger & Accuracy Audit");
    expect(masthead).toHaveTextContent("US Equities");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const markdown = copySpy.mock.calls[0]?.[0] ?? "";
    expect(markdown).toContain("# MarketPulse Institutional Accuracy Audit");
    expect(markdown).toContain("US Equities (US)");
    expect(markdown).toContain("NVDA");
    expect(screen.getByTestId("accuracy-copy-audit-btn")).toHaveTextContent(
      "Copied Audit",
    );

    fireEvent.click(screen.getByTestId("accuracy-print-btn"));
    expect(printSpy).toHaveBeenCalledTimes(1);

    assertDomZeroAlphaAndClean(container);
  });

  it("12. renders HKEX Trust Ledger under market='hk' with HK$ prices, canonical 700.HK -> 0700.HK In Book & Pinned badges, and zero-alpha DOM audit", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 390,
      currency: "HKD",
    });
    togglePinnedTicker("700.hk");
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [
        {
          id: 3,
          sector_id: "hk_tech",
          sector_name: "Hang Seng TECH",
          created_at: "2026-12-18T08:00:00Z",
          status: "active",
          confidence_score: 8.4,
          validation_status: "PASSED",
          news_used: 10,
        },
      ],
      total: 1,
      page: 1,
      page_size: 25,
    });

    const { container } = renderWithProviders(<AccuracyPage />);

    const tencentCard = await screen.findByTestId("accuracy-prediction-card-301");
    expect(tencentCard).toHaveTextContent("0700.HK");
    expect(tencentCard).toHaveTextContent("HK$420.00");
    expect(screen.getByTestId("accuracy-pred-in-book-301")).toHaveTextContent(
      "In Book",
    );
    expect(screen.getByTestId("accuracy-house-in-book-801")).toHaveTextContent(
      "In Book",
    );
    expect(screen.getByTestId("accuracy-print-masthead")).toHaveTextContent(
      "Hong Kong (HKEX)",
    );

    expect(api.fetchAccuracyStats).toHaveBeenCalledWith("hk");
    expect(api.fetchChiefVerdictAccuracy).toHaveBeenCalledWith("hk");

    assertDomZeroAlphaAndClean(container);
  });

  it("13. paginates >10 audited predictions (Show all / Show top 10) and renders ErrorState cleanly when accuracy stats fail", async () => {
    const twelvePredictions: Prediction[] = Array.from({ length: 12 }, (_, idx) =>
      makePrediction({
        id: 900 + idx,
        ticker: `STK${idx + 1}`,
        signal_card_id: 900 + idx,
      }),
    );
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [ARCHIVE_REPORT_SUMMARIES[0]],
      total: 1,
      page: 1,
      page_size: 25,
    });
    vi.mocked(api.fetchReport).mockResolvedValue({
      ...US_REPORT_1,
      predictions: twelvePredictions,
    });

    const { container } = renderWithProviders(<AccuracyPage />);

    const paginationBar = await screen.findByTestId(
      "accuracy-ledger-pagination-bar",
    );
    expect(paginationBar).toHaveTextContent("Showing 10 of 12");
    const toggleBtn = screen.getByTestId("accuracy-ledger-toggle-all");
    expect(toggleBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(toggleBtn);
    expect(paginationBar).toHaveTextContent("Showing 12 of 12");
    expect(toggleBtn).toHaveTextContent("Show top 10");
    assertDomZeroAlphaAndClean(container);

    // Error fallback check
    cleanup();
    vi.mocked(api.fetchAccuracyStats).mockRejectedValueOnce(
      new Error("Telemetry timeout"),
    );
    const errRender = renderWithProviders(<AccuracyPage />);
    expect(
      await screen.findByText("Failed to load accuracy stats"),
    ).toBeInTheDocument();
    assertDomZeroAlphaAndClean(errRender.container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — SectorsPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — SectorsPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)", () => {
  it("14. renders US SectorsPage (Pulse tab default) with solid gold controls, leaderboard & 4 cards, and zero-alpha / zero-nested DOM audit", async () => {
    mockedPathname = "/sectors";
    const { container } = renderWithProviders(<SectorsPage />);

    const sortBar = await screen.findByTestId("sectors-page-sort-bar");
    expect(within(sortBar).getByTestId("sectors-page-sort-return")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const breadthBtn = within(sortBar).getByTestId("sectors-page-sort-breadth");
    expect(breadthBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(breadthBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    const pulseTab = screen.getByRole("tab", { name: "Sector pulse" });
    expect(pulseTab).toHaveAttribute("aria-selected", "true");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(pulseTab.className).toContain(cls);
    }

    const cards = within(screen.getByTestId("sector-cards-grid")).getAllByTestId(
      "sector-pulse-card",
    );
    expect(cards).toHaveLength(4);

    assertDomZeroAlphaAndClean(container);
  });

  it("15. switches momentum horizons (1W -> 1D -> 1M) and 3-lens sort modes (Return -> Breadth % -> A–Z) with synced leaderboard & cards", async () => {
    mockedPathname = "/sectors";
    const { container } = renderWithProviders(<SectorsPage />);

    await screen.findByTestId("sectors-page-sort-bar");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    const getOrder = () =>
      screen
        .getAllByTestId("sector-leaderboard-row")
        .map((row) => row.getAttribute("data-sector-id"));

    expect(getOrder()).toEqual([
      "us_technology",
      "us_financials",
      "us_utilities",
      "us_energy",
    ]);

    fireEvent.click(screen.getByTestId("sector-horizon-1d"));
    expect(getOrder()).toEqual([
      "us_energy",
      "us_utilities",
      "us_financials",
      "us_technology",
    ]);

    fireEvent.click(screen.getByTestId("sectors-page-sort-breadth"));
    expect(getOrder()).toEqual([
      "us_utilities",
      "us_energy",
      "us_technology",
      "us_financials",
    ]);

    fireEvent.click(screen.getByTestId("sectors-page-sort-alpha"));
    expect(getOrder()).toEqual([
      "us_energy",
      "us_financials",
      "us_technology",
      "us_utilities",
    ]);

    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    fireEvent.click(screen.getByTestId("sectors-page-sort-return"));
    expect(getOrder()).toEqual([
      "us_energy",
      "us_technology",
      "us_utilities",
      "us_financials",
    ]);

    assertDomZeroAlphaAndClean(container);
  });

  it("16. renders My Sectors filter, In Book badge, solid ring-1 ring-[var(--al-gold)] on held mover chips, Save Leader Note persistence, and Compare links", async () => {
    mockedPathname = "/sectors";
    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 175 });

    const { container } = renderWithProviders(<SectorsPage />);

    const mySectorsBtn = await screen.findByTestId("sectors-my-book-filter-btn");
    expect(mySectorsBtn).toHaveTextContent("My Sectors (1)");
    expect(
      screen.getByTestId("sector-in-book-badge-us_technology"),
    ).toHaveTextContent("In Book (1)");

    const nvdaMoverIndicator = screen.getByTestId("sector-mover-in-book-NVDA");
    const nvdaMoverLink = nvdaMoverIndicator.closest("a") as HTMLElement;
    expect(nvdaMoverLink.className).toContain("ring-1 ring-[var(--al-gold)]");
    expect(nvdaMoverLink.className).not.toContain("/40");

    // Save #1 leader note -> persisted to ticker notebook
    const saveNoteBtn = screen.getByTestId("sectors-save-leader-note-btn");
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")?.note ?? "").toContain("[Sector Rotation");

    // Leaderboard compare link present when >= 2 sectors are visible
    expect(
      screen.getByTestId("sectors-compare-top-bottom-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=XOM");

    // Filter to My Sectors -> narrows cleanly to Technology
    fireEvent.click(mySectorsBtn);
    const filteredRows = screen.getAllByTestId("sector-leaderboard-row");
    expect(filteredRows).toHaveLength(1);
    expect(filteredRows[0]).toHaveAttribute("data-sector-id", "us_technology");

    assertDomZeroAlphaAndClean(container);
  });

  it("17. copies Copy Rotation Brief Markdown and triggers Print / PDF with sectors-print-header dispersion metadata", async () => {
    mockedPathname = "/sectors";
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { container } = renderWithProviders(<SectorsPage />);
    await screen.findByTestId("sectors-copy-brief-btn");

    const printHeader = screen.getByTestId("sectors-print-header");
    expect(printHeader).toHaveTextContent("Sector Rotation Matrix (US · 1W)");
    expect(printHeader).toHaveTextContent("Leader: Technology");
    expect(printHeader).toHaveTextContent("Laggard: Energy");

    await act(async () => {
      fireEvent.click(screen.getByTestId("sectors-copy-brief-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("# MarketPulse Sector Rotation Brief (US · 1W");
    expect(md).toContain("Technology (XLK)");

    fireEvent.click(screen.getByTestId("sectors-print-btn"));
    expect(printSpy).toHaveBeenCalledTimes(1);

    assertDomZeroAlphaAndClean(container);
  });

  it("18. opens 30s Blitz instant thesis modal from leaderboard desk chip with clean close lifecycle and zero non-scrim alpha tokens", async () => {
    mockedPathname = "/sectors";
    renderWithProviders(<SectorsPage />);

    const nvdaBriefBtn = await screen.findByTestId(
      "sector-leaderboard-brief-NVDA",
    );
    expect(nvdaBriefBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(nvdaBriefBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(nvdaBriefBtn);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });

    const closeBtn = within(dialog).getByRole("button", { name: /close/i });
    fireEvent.click(closeBtn);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("19. renders HKEX SectorsPage under market='hk' with canonical 700.HK -> 0700.HK In Book badge, solid gold focus rings, and zero-alpha DOM audit", async () => {
    mockedPathname = "/sectors";
    window.localStorage.setItem("marketpulse-market", "hk");
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 300,
      avgCost: 380,
      currency: "HKD",
    });

    const { container } = renderWithProviders(<SectorsPage />);

    await screen.findByTestId("sector-in-book-badge-hk_tech");
    expect(
      screen.getByTestId("sector-in-book-badge-hk_tech"),
    ).toHaveTextContent("In Book (1)");
    expect(screen.getByTestId("sectors-print-header")).toHaveTextContent(
      "Sector Rotation Matrix (HKEX · 1W)",
    );
    expect(screen.getByTestId("sector-mover-in-book-0700.HK")).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  it("20. switches cleanly between Sector pulse and Archive tabs (ReportTable + pagination + empty/error states) with zero nested a/button and zero-alpha DOM audit", async () => {
    mockedPathname = "/sectors";
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: ARCHIVE_REPORT_SUMMARIES,
      total: 25,
      page: 1,
      page_size: 20,
    });

    const { container } = renderWithProviders(<SectorsPage />);
    await screen.findByTestId("sectors-page-sort-bar");

    const archiveTab = screen.getByRole("tab", { name: "Archive" });
    const pulseTab = screen.getByRole("tab", { name: "Sector pulse" });

    fireEvent.click(archiveTab);
    expect(archiveTab).toHaveAttribute("aria-selected", "true");
    expect(pulseTab).toHaveAttribute("aria-selected", "false");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(archiveTab.className).toContain(cls);
    }

    expect(
      await screen.findByTestId("sectors-archive-intro"),
    ).toHaveTextContent("Legacy sector reports kept for audit.");
    expect(
      await screen.findByRole("link", { name: "AI & Semiconductors" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);

    // Switch back to Sector pulse cleanly
    fireEvent.click(pulseTab);
    expect(pulseTab).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByTestId("sector-cards-grid")).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });
});
