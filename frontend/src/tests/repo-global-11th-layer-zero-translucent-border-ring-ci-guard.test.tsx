/**
 * Historic Milestone Cycle 235 — Track 235B (`334th` Vitest Suite, EXACTLY `20` tests):
 * PERMANENT 11th REPO-WIDE CI HYGIENE LAYER Across ALL `120+` Frontend TSX/TS Files
 * (`>= 29` `src/app/` + `>= 91` `src/components/`, `>= 122` Total incl. `*.css`) —
 * 100.0% ZERO Translucent Border/Ring/Divide Opacity Utilities
 * (`/(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/`) Across the ENTIRE Frontend
 * + Complete 11-Layer Repo-Wide CI Hygiene Fortress + Cycle 233 Live QA Micro-P2 Fixes
 * & Behavioral RTL Verification across `error.tsx`, `performance/page.tsx`, `reports/page.tsx`,
 * `signals/page.tsx`, `signals/[id]/page.tsx`, and `SignalQuickInspectDrawer.tsx`.
 *
 * - Block 1 — PERMANENT 11th REPO-WIDE CI HYGIENE LAYER & 11-Layer Fortress (6 tests):
 *   1. PERMANENT 11th REPO-WIDE CI GUARD: recursively scans ALL `>= 120` `.ts`/`.tsx` files
 *      (`>= 29` `src/app/` + `>= 91` `src/components/`) and enforces 100.0% ZERO matches for
 *      `/(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/` (comment-stripped & raw) with
 *      non-vacuous positive & negative fixtures.
 *   2. Complete 11-Layer Repo-Wide CI Hygiene Fortress (`>= 122` files incl. `*.css`) enforcing
 *      Layers 1–11 with non-vacuous positive & negative fixtures.
 *   3. Track 235B 6 Owned Source Files solid-replacement & Cycle 233 Live QA micro-P2 static
 *      audit (`performance`, `reports`, `signals/[id]`, `signals`, `error`, `SignalQuickInspectDrawer`).
 *   4. Strict Next.js 16 default-only route exports (runtime + static) across all 5 owned
 *      `src/app/` routes (`performance`, `reports`, `signals/[id]`, `signals`, `error`).
 *   5. Preserved `data-testid` contracts and intentional `bg-black/45 dark:bg-black/65` drawer
 *      backdrop scrim preservation across all owned surfaces.
 *   6. Privacy, personal-handle, & duplicate-checkmark hygiene guard across all 6 owned source
 *      files and this 334th suite.
 *
 * - Block 2 — `error.tsx` Behavioral RTL & 11-Layer DOM Audit (2 tests):
 *   7. Medallion solid `border-rose-300 dark:border-rose-800` (zero `border-rose-500/30`),
 *      503 recovery hint + Settings link, retry action, & 11-layer DOM audit.
 *   8. `Copy Diagnostics` solid emerald `border-emerald-300 hover:border-emerald-300
 *      dark:border-emerald-700` (zero `border-emerald-600/50`), 2000ms reset, & 11-layer DOM audit.
 *
 * - Block 3 — `performance/page.tsx` Behavioral RTL & Cycle 233 Micro-P2 (3 tests):
 *   9. `market-snapshot-stats` 2x2 grid & `resolution-progress` crisp solid
 *      `bg-[var(--al-surface-elevated)]` (zero `/75`) + benchmark proof tiles & 11-layer DOM audit.
 *  10. `perf-attribution-copy-btn` solid emerald (`border-emerald-300 dark:border-emerald-700`)
 *      and solid rose error (`border-rose-300 dark:border-rose-800`) states & 11-layer DOM audit.
 *  11. HKEX (`0700.HK`) parity on `/performance` with `^HSI` solid `market-snapshot-stats`
 *      (zero `/75`) & solid emerald attribution copy feedback.
 *
 * - Block 4 — `reports/page.tsx` Behavioral RTL & Solid In-Book Badge (2 tests):
 *  12. US (`NVDA`) `report-in-book-NVDA` solid `border-emerald-300 dark:border-emerald-700`
 *      (zero `border-emerald-500/40`), Note badge, & 11-layer DOM audit.
 *  13. HKEX (`0700.HK`) parity `report-in-book-0700.HK` solid `border-emerald-300
 *      dark:border-emerald-700` & zero nested interactives.
 *
 * - Block 5 — `signals/page.tsx` Inline Drawer & Cycle 233 Citation Micro-P2 (2 tests):
 *  14. US (`NVDA`) inline Quick-Inspect drawer preserves `bg-black/45 dark:bg-black/65` scrim,
 *      renders solid `signals-drawer-citation-page` (`border-[var(--al-gold)] bg-[var(--al-gold-container)]`,
 *      zero `/35` & `/65`), and flips `signals-drawer-reviewed-btn` to solid emerald.
 *  15. HKEX (`0700.HK`) inline Quick-Inspect drawer solid HKEX citation page pill (`p. 8`),
 *      canonical `700.HK` -> `0700.HK` solid emerald Reviewed toggle, & 11-layer DOM audit.
 *
 * - Block 6 — `signals/[id]/page.tsx` Behavioral RTL & Solid Source Footer (2 tests):
 *  16. US (`NVDA`) source card footer solid `border-[var(--al-outline)]` (zero `border-border/60`)
 *      and `signal-detail-reviewed-btn` solid emerald toggle with 11-layer DOM audit.
 *  17. HKEX (`0700.HK`) source card footer solid `border-[var(--al-outline)]` & solid emerald
 *      Reviewed toggle with zero nested interactives.
 *
 * - Block 7 — `SignalQuickInspectDrawer` Component Behavioral RTL & Scrim Preservation (3 tests):
 *  18. US (`NVDA`) `SignalQuickInspectDrawer` citation page pill `quick-inspect-citation-page`
 *      zero `/35` & `/65` + solid `border-[var(--al-gold)]`, preserved `bg-black/45 dark:bg-black/65`
 *      scrim, and 11-layer DOM audit.
 *  19. HKEX (`0700.HK`) `SignalQuickInspectDrawer` citation pill (`p. 8`, zero `/35` & `/65`),
 *      canonical `700.HK` -> `0700.HK` solid emerald Reviewed toggle, & Copy Brief.
 *  20. `SignalQuickInspectDrawer` backdrop & `Escape` close lifecycle + error alert fallback
 *      maintaining preserved scrim, zero non-scrim translucent classes, & zero nested interactives.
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

import RouteError from "@/app/error";
import PerformancePage from "@/app/performance/page";
import ReportsPage from "@/app/reports/page";
import SignalsPage from "@/app/signals/page";
import SignalDetailPage from "@/app/signals/[id]/page";
import { SignalQuickInspectDrawer } from "@/components/SignalQuickInspectDrawer";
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
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type { AgentSummary, ReportSummary, SignalCard } from "@/types/api";

// ── Navigation, Link & API Mocks ─────────────────────────────────────────────

let mockedPathname = "/performance";
let mockedParams: { id: string } = { id: "2351" };

vi.mock("next/navigation", () => ({
  useParams: () => mockedParams,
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
    askSignalEvidence: vi.fn(),
    fetchAgents: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchMarketFx: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    fetchMarketSectorCatalog: vi.fn(),
    fetchPerformance: vi.fn(),
    fetchReports: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignalPredictions: vi.fn(),
    fetchSignals: vi.fn(),
    fetchWatchlist: vi.fn(),
    resolveOutcomes: vi.fn(),
  };
});

// ── 11-Layer Repo-Wide CI Hygiene Fortress Constants & Scanners ──────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const PERFORMANCE_PAGE_PATH = path.join(APP_ROOT, "performance", "page.tsx");
const REPORTS_PAGE_PATH = path.join(APP_ROOT, "reports", "page.tsx");
const SIGNAL_DETAIL_PAGE_PATH = path.join(
  APP_ROOT,
  "signals",
  "[id]",
  "page.tsx",
);
const SIGNALS_PAGE_PATH = path.join(APP_ROOT, "signals", "page.tsx");
const ERROR_PAGE_PATH = path.join(APP_ROOT, "error.tsx");
const QUICK_DRAWER_PATH = path.join(
  COMPONENTS_ROOT,
  "SignalQuickInspectDrawer.tsx",
);

const OWNED_APP_ROUTE_PATHS = [
  PERFORMANCE_PAGE_PATH,
  REPORTS_PAGE_PATH,
  SIGNAL_DETAIL_PAGE_PATH,
  SIGNALS_PAGE_PATH,
  ERROR_PAGE_PATH,
] as const;

const OWNED_SOURCE_FILES = [
  ...OWNED_APP_ROUTE_PATHS,
  QUICK_DRAWER_PATH,
] as const;

const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "repo-global-11th-layer-zero-translucent-border-ring-ci-guard.test.tsx",
);

// Layer 11 (PERMANENT 11th REPO-WIDE CI HYGIENE LAYER across ALL app/ + components/ TSX/TS):
const LAYER_11_REPO_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/;

// Prior 10 Permanent Repo-Wide CI Hygiene Fortress Layers
const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const DRAWER_ANY_BG_ALPHA_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*bg-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2})\b/g;
const DRAWER_ANY_NON_BG_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:border|ring|divide|text|shadow|from|via|to|outline)-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function collectFilesRecursive(dir: string, extPattern: RegExp): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, extPattern));
    } else if (entry.isFile() && extPattern.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean; baseDir?: string },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;
  const baseDir = options?.baseDir ?? SRC_ROOT;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(baseDir, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

function scanRepoForNonScrimBgAlpha(
  files: readonly string[],
  options?: { stripComments?: boolean },
): { violations: string[]; scrimCount: number; scrimFiles: Set<string> } {
  const violations: string[] = [];
  const scrimFiles = new Set<string>();
  let scrimCount = 0;
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      for (const match of line.matchAll(LAYER_10_BG_ALPHA_RE)) {
        const token = match[0];
        if (ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
          scrimCount += 1;
          scrimFiles.add(relPath);
        } else {
          violations.push(`${relPath}:${i + 1}: [${token}] ${line.trim()}`);
        }
      }
    }
  }
  return { violations, scrimCount, scrimFiles };
}

function assertDomElevenLayerClean(
  root: HTMLElement,
  options?: { allowBackdropScrim?: boolean; strictDrawerZeroAlpha?: boolean },
): void {
  const allowScrim = options?.allowBackdropScrim ?? false;
  const strictDrawer = options?.strictDrawerZeroAlpha ?? false;

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(LAYER_11_REPO_BORDER_RING_DIVIDE_RE);

    for (const match of cls.matchAll(LAYER_10_BG_ALPHA_RE)) {
      const token = match[0];
      if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(`Unexpected translucent bg token "${token}" in "${cls}"`);
    }

    if (strictDrawer) {
      expect(cls).not.toMatch(DRAWER_ANY_NON_BG_ALPHA_RE);
      for (const match of cls.matchAll(DRAWER_ANY_BG_ALPHA_RE)) {
        const token = match[1] ?? "";
        if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
          continue;
        }
        throw new Error(
          `Unexpected drawer translucent bg token "${token}" in "${cls}"`,
        );
      }
    }
  }
}

// ── Shared Fixtures & Render Helpers ─────────────────────────────────────────

const MOCK_AGENTS: AgentSummary[] = [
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
    name: "Momentum Analyst",
    description: "Price trend & technicals",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 518.0 : 196.4;
  return {
    id: isHk ? 2352 : 2351,
    ticker,
    run_id: isHk ? "run-235b-hk" : "run-235b-us",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: isHk
      ? "Tencent WeChat Video Accounts AI ad conversion lifts gross margin [1]."
      : "NVIDIA Blackwell rack shipments accelerate hyperscaler datacenter growth [1].",
    key_catalyst: isHk
      ? "Mini-shop GMV expanded 24% YoY across domestic channels [1]."
      : "Hyperscaler AI capex guidance raised 18% YoY [1].",
    key_risk: isHk
      ? "Daily close below HK$478.00 breaks 50d trend support [2]."
      : "Daily close below $180.00 invalidates near-term breakout [2].",
    confidence: 0.91,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    horizons: {
      short: { stance: "BUY", conviction: 4, why: "Trend holds above 20d SMA." },
      medium: {
        stance: "BUY",
        conviction: 5,
        why: "Operating leverage expands cleanly.",
      },
    },
    price_snapshot: [
      {
        ticker,
        currency: isHk ? "HKD" : "USD",
        price: spot,
        change_1d_pct: 1.8,
        change_1w_pct: 3.6,
        volume: 38_000_000,
      },
    ],
    technical_snapshot: [
      {
        ticker,
        current_price: spot,
        trend: "bullish",
        rsi_14: 56.1,
        macd_signal: "bullish",
        sma_20: Number((spot * 0.98).toFixed(2)),
        sma_50: Number((spot * 0.94).toFixed(2)),
        support_level: Number((spot * 0.92).toFixed(2)),
        resistance_level: Number((spot * 1.12).toFixed(2)),
      },
    ],
    sources: [
      {
        id: isHk ? "hk-src-1" : "us-src-1",
        url: isHk
          ? "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf"
          : "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: isHk ? "0700.HK HKEX Interim Filing" : "NVIDIA Q1 FY2027 Form 10-Q",
        domain: isHk ? "hkexnews.hk" : "sec.gov",
        source_type: isHk ? "hkex_filing" : "sec_filing",
        section_path: isHk ? "Interim Results > Gross Margin" : "Part I > Item 2",
        page_number: isHk ? 8 : 14,
        quote: isHk
          ? "Value-added services and online advertising gross margin expanded."
          : "Data Center revenue increased 42% year-over-year.",
        retrieval_method: "page_index",
        published: "2026-06-02",
        verified: true,
      },
    ],
    numerical_claims: [],
    analysis_text: [
      "## THESIS",
      isHk
        ? "Tencent WeChat Video Accounts AI ad conversion lifts gross margin [1]."
        : "NVIDIA Blackwell rack shipments accelerate hyperscaler datacenter growth [1].",
      "",
      "## EVIDENCE",
      isHk
        ? "HKEX interim filing confirms advertising gross margin expansion [1]."
        : "Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
    ].join("\n"),
    sector_context: isHk ? "HK Internet" : "AI Semiconductors",
    created_at: "2026-12-20T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

function makePerfCall(
  overrides: Partial<PerformanceCall> = {},
): PerformanceCall {
  return {
    id: 2351,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 5,
    change_pct: 6.16,
    excess_return_pct: 4.76,
    correct: true,
    created_at: "2026-12-10",
    signal_card_id: 2351,
    market: "us",
    ...overrides,
  };
}

function makePerformanceReport(
  calls: PerformanceCall[],
  market: "us" | "hk" = "us",
): PerformanceReport {
  const scored = calls.filter((c) => c.correct != null);
  const correct = calls.filter((c) => c.correct === true);
  const hitRate = scored.length > 0 ? correct.length / scored.length : null;
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: calls.length + 1,
      scored: scored.length,
      pending: 1,
      correct: correct.length,
      directional_scored: scored.length,
      directional_correct: correct.length,
    },
    hit_rate: hitRate,
    directional_hit_rate: hitRate,
    wilson_low: 0.42,
    wilson_high: 0.91,
    p_value_vs_coin: 0.21,
    significant: false,
    avg_followed_return_pct: 3.45,
    median_followed_return_pct: 3.1,
    avg_excess_followed_pct: 2.15,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 1.3,
    },
    brier_score: 0.17,
    information_coefficient: 0.34,
    calibration: [],
    by_agent: [
      {
        key: "Supply Chain Analyst",
        n: scored.length,
        correct: correct.length,
        hit_rate: hitRate,
      },
    ],
    by_source: [
      {
        key: "analyst",
        n: scored.length,
        correct: correct.length,
        hit_rate: hitRate,
      },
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
      { date: "2026-12-17", equity: 1.06 },
    ],
    max_drawdown_pct: 1.2,
    sharpe: 1.82,
    turnover: scored.length,
    cost_per_correct_usd: 0.012,
    estimated_cost_usd: 0.05,
    alerts: [],
    latest: {},
    calls,
  };
}

function makeReportSummary(
  overrides: Partial<ReportSummary> = {},
): ReportSummary {
  return {
    id: 401,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-12-20T08:00:00Z",
    confidence_score: 8.5,
    validation_status: "PASSED",
    news_used: 12,
    status: "active",
    ...overrides,
  };
}

const US_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "ai_semiconductors",
      name: "AI & Semiconductors",
      instrument: "SMH",
      instrument_name: "Semiconductor ETF",
      constituents: ["NVDA", "TSM"],
    },
  ],
};

const HK_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    {
      id: "hk_internet",
      name: "HK Internet",
      instrument: "3067.HK",
      instrument_name: "Hang Seng TECH ETF",
      constituents: ["0700.HK", "9988.HK"],
    },
  ],
};

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let activeClients: QueryClient[] = [];

function createTestClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return qc;
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = createTestClient();
  const wrap = (node: React.ReactElement) => (
    <QueryClientProvider client={qc}>
      <MarketProvider>{node}</MarketProvider>
    </QueryClientProvider>
  );
  const view = render(wrap(ui));
  return {
    ...view,
    rerender: (nextUi: React.ReactElement) => view.rerender(wrap(nextUi)),
  };
}

beforeEach(() => {
  vi.useRealTimers();
  mockedPathname = "/performance";
  mockedParams = { id: "2351" };
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  window.history.replaceState({}, "", "/performance");
  document.body.style.overflow = "";
  vi.clearAllMocks();

  vi.mocked(api.fetchAgents).mockResolvedValue(MOCK_AGENTS);
  vi.mocked(api.fetchSignalPredictions).mockResolvedValue([]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T10:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(
    async (market?: string) => (market === "hk" ? HK_CATALOG : US_CATALOG),
  );
  vi.mocked(api.fetchPerformance).mockResolvedValue(
    makePerformanceReport(
      [
        makePerfCall({ id: 2351, ticker: "NVDA", change_pct: 6.16 }),
        makePerfCall({
          id: 2353,
          ticker: "MSFT",
          change_pct: 1.8,
          excess_return_pct: 0.4,
        }),
      ],
      "us",
    ),
  );
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: [makeReportSummary()],
    total: 1,
    page: 1,
    page_size: 25,
  });
  const defaultUsCard = makeSignalCard({ id: 2351, ticker: "NVDA" });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(defaultUsCard);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [defaultUsCard],
    total: 1,
    page: 1,
    page_size: 50,
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PERMANENT 11th REPO-WIDE CI HYGIENE LAYER & FORTRESS (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — PERMANENT 11th REPO-WIDE CI HYGIENE LAYER & 11-Layer Fortress (6 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...componentFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  // 1
  it("1. PERMANENT 11th REPO-WIDE CI HYGIENE LAYER: enforces 100.0% ZERO translucent border/ring/divide opacity utilities across ALL >= 120 TSX/TS files (src/app >= 29 + src/components >= 91)", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    // Non-vacuous positive (disallowed) fixtures
    const disallowed = [
      "border-emerald-500/60",
      "border-rose-500/50",
      "border-emerald-500/40",
      "dark:border-emerald-500/40",
      "border-border/60",
      "border-emerald-500/45",
      "hover:border-emerald-600/65",
      "focus-visible:ring-emerald-500/55",
      "dark:border-emerald-400/45",
      "dark:hover:border-emerald-400/70",
      "border-rose-500/30",
      "border-emerald-600/50",
      "dark:border-amber-500/25",
      "divide-slate-200/60",
      "ring-ring/50",
    ];
    for (const sample of disallowed) {
      expect(
        LAYER_11_REPO_BORDER_RING_DIVIDE_RE.test(sample),
        `Expected Layer 11 regex to flag ${sample}`,
      ).toBe(true);
    }

    // Non-vacuous negative (allowed solid) fixtures
    const allowed = [
      "border-emerald-300 dark:border-emerald-700",
      "border-rose-300 dark:border-rose-800",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)] bg-[var(--al-gold-container)]",
      "hover:border-emerald-500 focus-visible:ring-emerald-500",
      "divide-y divide-slate-200 dark:divide-slate-700",
      "bg-black/45 dark:bg-black/65",
    ];
    for (const sample of allowed) {
      expect(
        LAYER_11_REPO_BORDER_RING_DIVIDE_RE.test(sample),
        `Expected Layer 11 regex to allow ${sample}`,
      ).toBe(false);
    }

    // PERMANENT 11th REPO-WIDE SCAN across ALL >= 120 TSX/TS files
    const strippedViolations = scanFilesLineByLine(
      allTsFiles,
      LAYER_11_REPO_BORDER_RING_DIVIDE_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(
      allTsFiles,
      LAYER_11_REPO_BORDER_RING_DIVIDE_RE,
      { stripComments: false },
    );

    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 2
  it("2. enforces the complete 11-Layer Repo-Wide CI Hygiene Fortress across ALL >= 122 frontend files (src/app + src/components + *.css) with non-vacuous negative & positive proof", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuous positive & negative fixtures for Layers 1–11
    const cmFn = ["color", "mix"].join("-");
    expect(
      COLOR_MIX_RE.test(`background: ${cmFn}(in srgb, white 50%, transparent)`),
    ).toBe(true);
    expect(COLOR_MIX_RE.test("background: #ffffff;")).toBe(false);

    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(AL_GLASS_RE.test("al-card-interactive")).toBe(false);

    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(BACKDROP_BLUR_RE.test("bg-white dark:bg-[#161e2e]")).toBe(false);

    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`),
    ).toBe(true);
    expect(BACKDROP_FILTER_RE.test("background: var(--al-surface);")).toBe(
      false,
    );

    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-50")).toBe(false);

    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-[#2a1219]")).toBe(false);

    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white")).toBe(false);

    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-[var(--al-gold)]")).toBe(false);

    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-slate-50")).toBe(false);

    expect(LAYER_11_REPO_BORDER_RING_DIVIDE_RE.test("border-border/60")).toBe(
      true,
    );
    expect(
      LAYER_11_REPO_BORDER_RING_DIVIDE_RE.test("border-[var(--al-outline)]"),
    ).toBe(false);

    // Execute ALL 11 Permanent Layers repo-wide
    expect(
      scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, AL_GLASS_RE, { stripComments: false }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, BACKDROP_BLUR_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(cssFiles, BACKDROP_FILTER_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, TRANSLUCENT_10_15_20_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, NON_SCRIM_TRANSLUCENT_BG_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, RING_FOREGROUND_ALPHA_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, SEMANTIC_TRANSLUCENT_BG_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    const layer10 = scanRepoForNonScrimBgAlpha(allTsFiles, {
      stripComments: true,
    });
    expect(layer10.violations).toEqual([]);
    expect(layer10.scrimCount).toBeGreaterThanOrEqual(10);
    expect(
      layer10.scrimFiles.has("components/SignalQuickInspectDrawer.tsx"),
    ).toBe(true);
    expect(layer10.scrimFiles.has("app/signals/page.tsx")).toBe(true);

    expect(
      scanFilesLineByLine(allTsFiles, LAYER_11_REPO_BORDER_RING_DIVIDE_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
  });

  // 3
  it("3. verifies solid editorial replacements & BOTH Cycle 233 Live QA micro-P2 fixes across all 6 Track 235B owned source files", () => {
    expect(
      scanFilesLineByLine(
        OWNED_SOURCE_FILES,
        LAYER_11_REPO_BORDER_RING_DIVIDE_RE,
        { stripComments: false },
      ),
    ).toEqual([]);

    const perfSrc = fs.readFileSync(PERFORMANCE_PAGE_PATH, "utf8");
    const reportsSrc = fs.readFileSync(REPORTS_PAGE_PATH, "utf8");
    const sigDetailSrc = fs.readFileSync(SIGNAL_DETAIL_PAGE_PATH, "utf8");
    const signalsSrc = fs.readFileSync(SIGNALS_PAGE_PATH, "utf8");
    const errorSrc = fs.readFileSync(ERROR_PAGE_PATH, "utf8");
    const drawerSrc = fs.readFileSync(QUICK_DRAWER_PATH, "utf8");

    // performance/page.tsx (solid copy states + Cycle 233 market-snapshot-stats zero /75)
    expect(perfSrc).not.toContain("border-emerald-500/60");
    expect(perfSrc).not.toContain("border-rose-500/50");
    expect(perfSrc).not.toContain("bg-[var(--al-surface-elevated)]/75");
    expect(perfSrc).toContain(
      "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300",
    );
    expect(perfSrc).toContain(
      "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300",
    );

    // reports/page.tsx
    expect(reportsSrc).not.toContain("border-emerald-500/40");
    expect(reportsSrc).toContain("border-emerald-300 bg-emerald-50");
    expect(reportsSrc).toContain("dark:border-emerald-700 dark:bg-[#10261f]");

    // signals/[id]/page.tsx
    expect(sigDetailSrc).not.toContain("border-border/60");
    expect(sigDetailSrc).not.toContain("border-emerald-500/45");
    expect(sigDetailSrc).not.toContain("focus-visible:ring-emerald-500/55");
    expect(sigDetailSrc).toContain("border-t border-[var(--al-outline)]");
    expect(sigDetailSrc).toContain(
      "border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-500 hover:bg-emerald-100 focus-visible:ring-emerald-500 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-500 dark:hover:bg-[#14352c]",
    );

    // signals/page.tsx (solid reviewed button + Cycle 233 citation page pill zero /35 & /65)
    expect(signalsSrc).not.toContain("border-[var(--al-gold)]/35");
    expect(signalsSrc).not.toContain("bg-[var(--al-gold-container)]/65");
    expect(signalsSrc).not.toContain("border-emerald-500/45");
    expect(signalsSrc).toContain(
      "border-[var(--al-gold)] bg-[var(--al-gold-container)]",
    );
    expect(signalsSrc).toContain(
      "border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-500 hover:bg-emerald-100 focus-visible:ring-emerald-500 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-500 dark:hover:bg-[#14352c]",
    );

    // error.tsx
    expect(errorSrc).not.toContain("border-rose-500/30");
    expect(errorSrc).not.toContain("border-emerald-600/50");
    expect(errorSrc).toContain("border-rose-300 bg-rose-50 text-rose-600");
    expect(errorSrc).toContain(
      "border-emerald-300 bg-emerald-50 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300",
    );

    // SignalQuickInspectDrawer.tsx: zero /35, zero /65, zero non-scrim /NN across whole file
    expect(drawerSrc).not.toContain("border-[var(--al-gold)]/35");
    expect(drawerSrc).not.toContain("bg-[var(--al-gold-container)]/65");
    expect(
      scanFilesLineByLine([QUICK_DRAWER_PATH], DRAWER_ANY_NON_BG_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      Array.from(drawerSrc.matchAll(DRAWER_ANY_BG_ALPHA_RE)).map((m) => m[1]),
    ).toEqual(["bg-black/45", "dark:bg-black/65"]);
  });

  // 4
  it("4. enforces Next.js 16 strict default-only exports (runtime + static) across ALL 5 owned src/app/ route files", async () => {
    const [perfMod, reportsMod, sigDetailMod, signalsMod, errorMod] =
      await Promise.all([
        import("@/app/performance/page"),
        import("@/app/reports/page"),
        import("@/app/signals/[id]/page"),
        import("@/app/signals/page"),
        import("@/app/error"),
      ]);

    for (const mod of [
      perfMod,
      reportsMod,
      sigDetailMod,
      signalsMod,
      errorMod,
    ]) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }

    const namedExportRe =
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m;
    for (const filePath of OWNED_APP_ROUTE_PATHS) {
      const source = fs.readFileSync(filePath, "utf8");
      expect(
        source,
        `${path.basename(filePath)} must stay default-only`,
      ).not.toMatch(namedExportRe);
    }
  });

  // 5
  it("5. preserves critical data-testid contracts and intentional bg-black/45 dark:bg-black/65 drawer backdrop scrims across owned files", () => {
    const perfSrc = fs.readFileSync(PERFORMANCE_PAGE_PATH, "utf8");
    const reportsSrc = fs.readFileSync(REPORTS_PAGE_PATH, "utf8");
    const sigDetailSrc = fs.readFileSync(SIGNAL_DETAIL_PAGE_PATH, "utf8");
    const signalsSrc = fs.readFileSync(SIGNALS_PAGE_PATH, "utf8");
    const errorSrc = fs.readFileSync(ERROR_PAGE_PATH, "utf8");
    const drawerSrc = fs.readFileSync(QUICK_DRAWER_PATH, "utf8");

    expect(perfSrc).toContain('data-testid="market-snapshot-stats"');
    expect(perfSrc).toContain('data-testid="resolution-progress"');
    expect(perfSrc).toContain('data-testid="perf-attribution-copy-btn"');
    expect(reportsSrc).toContain("report-in-book-");
    expect(sigDetailSrc).toContain('data-testid="signal-detail-reviewed-btn"');
    expect(signalsSrc).toContain('data-testid="signals-drawer-citation-page"');
    expect(signalsSrc).toContain('data-testid="signals-drawer-reviewed-btn"');
    expect(signalsSrc).toContain("bg-black/45 dark:bg-black/65");
    expect(errorSrc).toContain('data-testid="route-error-medallion"');
    expect(errorSrc).toContain('data-testid="route-error-copy-btn"');
    expect(drawerSrc).toContain('data-testid="signal-quick-inspect-backdrop"');
    expect(drawerSrc).toContain('data-testid="quick-inspect-citation-page"');
    expect(drawerSrc).toContain("bg-black/45 dark:bg-black/65");
  });

  // 6
  it("6. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across all 6 owned source files and this 334th suite", () => {
    expect(`sample ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`sample ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...OWNED_SOURCE_FILES, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — error.tsx BEHAVIORAL RTL & 11-LAYER DOM AUDIT (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — error.tsx Solid Editorial Behavioral RTL (2 tests)", () => {
  // 7
  it("7. renders RouteError medallion with solid border-rose-300 dark:border-rose-800 (zero border-rose-500/30), classified 503 hint, retry action, and passes 11-layer DOM audit", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const reset = vi.fn();
    const err = Object.assign(new Error("503 engine offline on port 11434"), {
      digest: "REF-235B",
    });

    const { container } = render(<RouteError error={err} reset={reset} />);

    const medallion = screen.getByTestId("route-error-medallion");
    expect(medallion.className).toContain("border-rose-300");
    expect(medallion.className).toContain("dark:border-rose-800");
    expect(medallion.className).not.toContain("border-rose-500/30");

    expect(screen.getByTestId("route-error-classified-hint")).toHaveTextContent(
      /Analysis engine appears offline/i,
    );
    expect(screen.getByTestId("route-error-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );

    fireEvent.click(screen.getByTestId("route-error-retry-btn"));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(consoleSpy).toHaveBeenCalledTimes(1);

    assertDomElevenLayerClean(container);
  });

  // 8
  it("8. flips Copy Diagnostics to solid emerald border-emerald-300 hover:border-emerald-300 dark:border-emerald-700 (zero border-emerald-600/50), resets at 2000ms, and passes 11-layer DOM audit", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = render(
      <RouteError error={new Error("Transient API fault")} reset={vi.fn()} />,
    );

    const copyBtn = screen.getByTestId("route-error-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("hover:border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");
    expect(copyBtn.className).not.toContain("border-emerald-600/50");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    assertDomElevenLayerClean(container);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Diagnostics");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — performance/page.tsx BEHAVIORAL RTL & CYCLE 233 MICRO-P2 (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — performance/page.tsx Solid Editorial & Cycle 233 Micro-P2 RTL (3 tests)", () => {
  // 9
  it("9. renders market-snapshot-stats 2x2 grid and resolution-progress with solid bg-[var(--al-surface-elevated)] (zero /75) and passes 11-layer DOM audit", async () => {
    mockedPathname = "/performance";
    const { container } = renderWithProviders(<PerformancePage />);

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const statsGrid = await screen.findByTestId("market-snapshot-stats");
    const resolution = screen.getByTestId("resolution-progress");

    const statCards = Array.from(statsGrid.children);
    expect(statCards).toHaveLength(4);
    for (const card of statCards) {
      expect(card.className).toContain("bg-[var(--al-surface-elevated)]");
      expect(card.className).not.toContain(
        "bg-[var(--al-surface-elevated)]/75",
      );
    }
    expect(within(statsGrid).getByText("SPY")).toBeInTheDocument();
    expect(resolution.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(resolution.className).not.toContain(
      "bg-[var(--al-surface-elevated)]/75",
    );

    assertDomElevenLayerClean(container);
  });

  // 10
  it("10. transitions perf-attribution-copy-btn through solid emerald copied (border-emerald-300 dark:border-emerald-700) and solid rose error (border-rose-300 dark:border-rose-800) with 11-layer DOM audit", async () => {
    mockedPathname = "/performance";
    vi.spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error("Clipboard blocked"));

    const { container } = renderWithProviders(<PerformancePage />);

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const copyBtn = await screen.findByTestId("perf-attribution-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copy-state", "copied");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");
    expect(copyBtn.className).not.toContain("border-emerald-500/60");
    assertDomElevenLayerClean(container);

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copy-state", "error");
    expect(copyBtn.className).toContain("border-rose-300");
    expect(copyBtn.className).toContain("dark:border-rose-800");
    expect(copyBtn.className).not.toContain("border-rose-500/50");
    assertDomElevenLayerClean(container);
  });

  // 11
  it("11. maintains HKEX (0700.HK / ^HSI) parity on /performance with zero /75 on market-snapshot-stats and solid emerald attribution copy feedback", async () => {
    mockedPathname = "/performance";
    window.localStorage.setItem("marketpulse-market", "hk");
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport(
        [
          makePerfCall({
            id: 2352,
            signal_card_id: 2352,
            ticker: "0700.HK",
            market: "hk",
            change_pct: 4.5,
            excess_return_pct: 2.8,
          }),
        ],
        "hk",
      ),
    );
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<PerformancePage />);

    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const statsGrid = await screen.findByTestId("market-snapshot-stats");
    expect(within(statsGrid).getByText("^HSI")).toBeInTheDocument();
    expect(statsGrid.innerHTML).not.toContain(
      "bg-[var(--al-surface-elevated)]/75",
    );

    const copyBtn = screen.getByTestId("perf-attribution-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");

    assertDomElevenLayerClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — reports/page.tsx BEHAVIORAL RTL & SOLID IN-BOOK BADGE (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — reports/page.tsx Solid In-Book Badge RTL (2 tests)", () => {
  // 12
  it("12. renders US (NVDA) report-in-book badge with solid border-emerald-300 dark:border-emerald-700 (zero border-emerald-500/40) and passes 11-layer DOM audit", async () => {
    mockedPathname = "/reports";
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 45,
      avgCost: 162.5,
    });
    saveTickerNote("NVDA", "Accumulate above $185 support.");

    const { container } = renderWithProviders(<ReportsPage />);

    const inBook = await screen.findByTestId("report-in-book-NVDA");
    expect(inBook).toHaveTextContent("In Book · 45 sh");
    expect(inBook.className).toContain("border-emerald-300");
    expect(inBook.className).toContain("dark:border-emerald-700");
    expect(inBook.className).not.toContain("border-emerald-500/40");
    expect(screen.getByTestId("report-note-badge-NVDA")).toBeInTheDocument();

    assertDomElevenLayerClean(container);
  });

  // 13
  it("13. renders HKEX (0700.HK) report-in-book badge with solid border-emerald-300 dark:border-emerald-700 and passes 11-layer DOM audit", async () => {
    mockedPathname = "/reports";
    window.localStorage.setItem("marketpulse-market", "hk");
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 488.0,
    });
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [
        makeReportSummary({
          id: 402,
          sector_id: "hk_internet",
          sector_name: "HK Internet",
        }),
      ],
      total: 1,
      page: 1,
      page_size: 25,
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 2352, ticker: "0700.HK" })],
      total: 1,
      page: 1,
      page_size: 50,
    });

    const { container } = renderWithProviders(<ReportsPage />);

    const inBook = await screen.findByTestId("report-in-book-0700.HK");
    expect(inBook).toHaveTextContent("In Book · 200 sh");
    expect(inBook.className).toContain("border-emerald-300");
    expect(inBook.className).toContain("dark:border-emerald-700");
    expect(inBook.className).not.toContain("border-emerald-500/40");

    assertDomElevenLayerClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 5 — signals/page.tsx INLINE DRAWER & CITATION MICRO-P2 RTL (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 5 — signals/page.tsx Inline Quick-Inspect Drawer & Cycle 233 Citation Micro-P2 RTL (2 tests)", () => {
  // 14
  it("14. opens US (NVDA) Quick-Inspect drawer over preserved bg-black/45 dark:bg-black/65 scrim, renders solid citation pill (zero /35 & /65), and flips Reviewed to solid emerald", async () => {
    mockedPathname = "/signals";
    renderWithProviders(<SignalsPage />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #2351",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const backdrop = dialog.parentElement as HTMLElement;
    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");

    const pagePill = within(dialog).getByTestId("signals-drawer-citation-page");
    expect(pagePill).toHaveTextContent("p. 14");
    expect(pagePill.className).toContain("border-[var(--al-gold)]");
    expect(pagePill.className).toContain("bg-[var(--al-gold-container)]");
    expect(pagePill.className).not.toContain("border-[var(--al-gold)]/35");
    expect(pagePill.className).not.toContain(
      "bg-[var(--al-gold-container)]/65",
    );

    const reviewedBtn = within(dialog).getByTestId(
      "signals-drawer-reviewed-btn",
    );
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("hover:border-emerald-500");
    expect(reviewedBtn.className).toContain("focus-visible:ring-emerald-500");
    expect(reviewedBtn.className).toContain("dark:border-emerald-700");
    expect(reviewedBtn.className).toContain("dark:hover:border-emerald-500");
    expect(reviewedBtn.className).not.toContain("border-emerald-500/45");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    assertDomElevenLayerClean(backdrop, { allowBackdropScrim: true });
  });

  // 15
  it("15. opens HKEX (700.HK -> 0700.HK) Quick-Inspect drawer with solid HKEX citation page pill (p. 8) and canonical solid emerald Reviewed toggle", async () => {
    mockedPathname = "/signals";
    const hkCard = makeSignalCard({ id: 2352, ticker: "700.HK" });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkCard],
      total: 1,
      page: 1,
      page_size: 50,
    });

    renderWithProviders(<SignalsPage />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect 700.HK signal #2352",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const backdrop = dialog.parentElement as HTMLElement;

    const pagePill = within(dialog).getByTestId("signals-drawer-citation-page");
    expect(pagePill).toHaveTextContent("p. 8");
    expect(pagePill.className).toContain("border-[var(--al-gold)]");
    expect(pagePill.className).toContain("bg-[var(--al-gold-container)]");
    expect(pagePill.className).not.toContain("border-[var(--al-gold)]/35");
    expect(pagePill.className).not.toContain(
      "bg-[var(--al-gold-container)]/65",
    );

    const reviewedBtn = within(dialog).getByTestId(
      "signals-drawer-reviewed-btn",
    );
    fireEvent.click(reviewedBtn);
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("dark:border-emerald-700");

    assertDomElevenLayerClean(backdrop, { allowBackdropScrim: true });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 6 — signals/[id]/page.tsx BEHAVIORAL RTL & SOLID SOURCE FOOTER (2)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 6 — signals/[id]/page.tsx Solid Source Footer & Reviewed Button RTL (2 tests)", () => {
  // 16
  it("16. renders US (NVDA) source card footer with solid border-[var(--al-outline)] (zero border-border/60) and solid emerald Reviewed toggle", async () => {
    mockedPathname = "/signals/2351";
    mockedParams = { id: "2351" };
    const usCard = makeSignalCard({ id: 2351, ticker: "NVDA" });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(usCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [usCard],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const { container } = renderWithProviders(<SignalDetailPage />);

    const reviewedBtn = await screen.findByTestId("signal-detail-reviewed-btn");
    const inspectLabel = await screen.findByText("Inspect →");
    const footerEl = inspectLabel.parentElement as HTMLElement;
    expect(footerEl.className).toContain("border-[var(--al-outline)]");
    expect(footerEl.className).not.toContain("border-border/60");

    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("hover:border-emerald-500");
    expect(reviewedBtn.className).toContain("focus-visible:ring-emerald-500");
    expect(reviewedBtn.className).toContain("dark:border-emerald-700");
    expect(reviewedBtn.className).toContain("dark:hover:border-emerald-500");
    expect(reviewedBtn.className).not.toContain("border-emerald-500/45");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    assertDomElevenLayerClean(container);
  });

  // 17
  it("17. renders HKEX (0700.HK) source card footer with solid border-[var(--al-outline)] and solid emerald Reviewed toggle with 11-layer DOM audit", async () => {
    mockedPathname = "/signals/2352";
    mockedParams = { id: "2352" };
    const hkCard = makeSignalCard({ id: 2352, ticker: "0700.HK" });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(hkCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkCard],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const { container } = renderWithProviders(<SignalDetailPage />);

    const reviewedBtn = await screen.findByTestId("signal-detail-reviewed-btn");
    const inspectLabel = await screen.findByText("Inspect →");
    const footerEl = inspectLabel.parentElement as HTMLElement;
    expect(footerEl.className).toContain("border-[var(--al-outline)]");
    expect(footerEl.className).not.toContain("border-border/60");

    fireEvent.click(reviewedBtn);
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("dark:border-emerald-700");

    assertDomElevenLayerClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 7 — SignalQuickInspectDrawer COMPONENT RTL & SCRIM PRESERVATION (3)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 7 — SignalQuickInspectDrawer Component Citation Solid Craft & Scrim Preservation RTL (3 tests)", () => {
  // 18
  it("18. renders US (NVDA) SignalQuickInspectDrawer citation page pill with zero /35 & /65, solid border-[var(--al-gold)], and preserved bg-black/45 dark:bg-black/65 scrim", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 2351, ticker: "NVDA" }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={2351} onClose={vi.fn()} />,
    );

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");

    const pagePill = await within(backdrop).findByTestId(
      "quick-inspect-citation-page",
    );
    expect(pagePill).toHaveTextContent("p. 14");
    expect(pagePill.className).toContain("border-[var(--al-gold)]");
    expect(pagePill.className).not.toContain("border-[var(--al-gold)]/35");
    expect(pagePill.className).not.toContain(
      "bg-[var(--al-gold-container)]/65",
    );

    assertDomElevenLayerClean(backdrop, {
      allowBackdropScrim: true,
      strictDrawerZeroAlpha: true,
    });
  });

  // 19
  it("19. renders HKEX (700.HK -> 0700.HK) SignalQuickInspectDrawer citation pill (p. 8), solid emerald Reviewed toggle, and Copy Brief under strict zero-alpha audit", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 2352, ticker: "700.HK" }),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={2352} onClose={vi.fn()} />,
    );

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    const pagePill = await within(backdrop).findByTestId(
      "quick-inspect-citation-page",
    );
    expect(pagePill).toHaveTextContent("p. 8");
    expect(pagePill.className).toContain("border-[var(--al-gold)]");
    expect(pagePill.className).not.toContain("/35");
    expect(pagePill.className).not.toContain("/65");

    const reviewedBtn = within(backdrop).getByTestId(
      "signal-inspect-reviewed-btn",
    );
    fireEvent.click(reviewedBtn);
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("dark:border-emerald-700");

    const copyBtn = within(backdrop).getByTestId("signal-inspect-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");

    assertDomElevenLayerClean(backdrop, {
      allowBackdropScrim: true,
      strictDrawerZeroAlpha: true,
    });
  });

  // 20
  it("20. handles SignalQuickInspectDrawer backdrop & Escape close lifecycle and solid error alert fallback over preserved scrim with 0 nested interactives", async () => {
    vi.mocked(api.fetchSignalCard).mockRejectedValueOnce(
      new Error("Signal #9999 not found"),
    );
    const onClose = vi.fn();

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={9999} onClose={onClose} />,
    );

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    const errBox = await within(backdrop).findByTestId("quick-inspect-error");
    expect(errBox).toHaveAttribute("role", "alert");
    expect(errBox).toHaveTextContent("Signal #9999 not found");

    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");
    assertDomElevenLayerClean(backdrop, {
      allowBackdropScrim: true,
      strictDrawerZeroAlpha: true,
    });

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
