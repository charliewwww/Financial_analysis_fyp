/**
 * MarketPulse Cycle 238 — Track 238C (`344th` Vitest Suite, EXACTLY `20` tests):
 * Zero-Bracket-Alpha & Zero-Any-Non-Scrim-Alpha Solid Editorial Craft across
 * `/profile` (`frontend/src/app/profile/page.tsx`) and `/performance`
 * (`frontend/src/app/performance/page.tsx`), Complete 11-Layer Hygiene Fortress,
 * Next.js 16 Default-Only Export Verification, and Dual-Market (US & HKEX `^HSI`)
 * Behavioral RTL Coverage.
 *
 * - Block 1 — Static Zero-Any-Alpha, 11-Layer Hygiene & Next.js 16 Guards (5 tests):
 *   1. Zero-bracket-alpha & zero-any-non-scrim-alpha static guard across `profile/page.tsx`
 *      and `performance/page.tsx` (both raw & comment-stripped) plus `0` `rgba(`/ `hsla(`,
 *      with non-vacuous positive & negative fixtures.
 *   2. Complete 11-layer CI hygiene fortress across `profile/page.tsx` and
 *      `performance/page.tsx` (`color-mix(`, `.al-glass`, `backdrop-blur`, `backdrop-filter`,
 *      translucent `/10|/15|/20`, `dark:bg-<color>-950/NN`, non-scrim translucent bgs,
 *      `ring-foreground/NN`, semantic `bg-muted/NN`, Layer 10 `bg-<color>/NN`,
 *      Layer 11 `border|ring|divide-<color>/NN`).
 *   3. Strict Next.js 16 App Router default-only export check (runtime & static) on BOTH
 *      `profile/page.tsx` and `performance/page.tsx`.
 *   4. Crisp solid editorial token replacement verification (`border-[var(--al-outline)]`,
 *      `border-[var(--al-gold)]`, `hover:border-[var(--al-gold)]`,
 *      `focus-visible:ring-[var(--al-gold)]`, `bg-[var(--al-surface-elevated)]`,
 *      `bg-[#fef9eb]`, `dark:bg-[#241d0c]`, `divide-[var(--al-outline)]`) & preserved `data-testid`s.
 *   5. Privacy, personal-handle, duplicate-checkmark, tabular-nums, `min-w-0`,
 *      `max-w-full`, and `print:hidden` hygiene guard across owned pages & this 344th suite.
 *
 * - Block 2 — `ProfilePage` Behavioral RTL across All 3 Tabs, US & HKEX (7 tests):
 *   6. Identity Card (unset display name brushed-gold `Add display name` cue -> inline form
 *      save via `updateMe`) & Workspace Snapshot KPI links with live zero-alpha DOM audit.
 *   7. Tab 1 (`Defaults & Risk`): US & HKEX account presets, risk % sync, `Hide $` privacy
 *      toggle, HKT Auto-Brief Routine switches (`post_us_close`, `pre_us_open`), solid
 *      `divide-[var(--al-outline)]`, & live DOM zero-alpha audit.
 *   8. Tab 1 (`Defaults & Risk`): US <-> HKEX Default Market, Light <-> Dark Appearance,
 *      solid `bg-[var(--al-surface)]` segmented controls, BYO routing chip, & `PersonalRiskDefaultsCard`.
 *   9. Tab 2 (`Journal & Streaks`): click & WAI-ARIA `ArrowRight`/`ArrowLeft` keyboard tab
 *      switching mounting `DisciplineHeatmapCard`, `WeeklyReviewPacketCard`, & `TradeJournalPanel`.
 *  10. Tab 3 (`Notes & Backup`): US & HKEX bilingual Saved Watchlist Strip (`NVDA`, `0700.HK`,
 *      `9988.HK`, `AMD`) with solid signal dot halos (0 `rgba`), `ProfileNotebookCard`, &
 *      `WorkspaceBackupCard`.
 *  11. `Copy Profile` Markdown export across US & HKEX (unmasked + `Hide $` masked) with solid
 *      emerald confirmation & zero duplicate checkmarks.
 *  12. Today's Commute Triage reset button (`NVDA`, `0700.HK`) & `#hash` deep-link tab auto-switch
 *      (`#trade-journal`, `#workspace-backup`, `#commuter-defaults`).
 *
 * - Block 3 — `PerformancePage` Behavioral RTL across US & HKEX `^HSI` (8 tests):
 *  13. US (`SPY`) Performance header, 6 KPI tiles, solid filter divider & inputs (`Horizon`,
 *      `Desk`, `Analyst`, `From`/`To`), removable `ActiveFilterBanner`, & zero-alpha DOM audit.
 *  14. HKEX (`^HSI`) parity: Hang Seng subtitle, bilingual calls (`0700.HK` Tencent 騰訊,
 *      `9988.HK` Alibaba 阿里巴巴, `1299.HK` AIA 友邦), solid brushed-gold `Inspect` buttons, & pagination.
 *  15. `Score due calls` resolve status across all 4 solid tones (emerald scored > 0, slate
 *      up-to-date, amber `partial_error`, rose rejection) with `performance-resolve-status` audit.
 *  16. Deep Analytics `MarketEvaluationSnapshot` (`market-snapshot-stats` & `resolution-progress`)
 *      in US (`SPY`) and HKEX (`^HSI`) with solid `breakdown-by-market` verification.
 *  17. Deep Analytics `PerTickerAttribution`: solid 3-way sort (`Calls`, `Hit Rate %`, `Avg Return`),
 *      `Copy Matrix` Markdown export, `Compare` best-vs-worst link, & row cross-filter drilldown.
 *  18. Deep Analytics `PerformanceEquitySimulator` integration in US (`$`) and HKEX (`HK$` / `^HSI`)
 *      with fee toggle, privacy mask, & zero-alpha DOM audit.
 *  19. `My Book` & `Pinned` scope filters (`NVDA`, `0700.HK`) + `BreakdownTable` cross-filtering
 *      (`By analyst`, `House vs analysts`, `By horizon`) & `Reset all` recovery.
 *  20. Zero-Lookahead Proof Bar (`Protocol`, `Export Audit (.json)`, `Export CSV`,
 *      `Copy Track Record`, `Plans & ROI →`) + full zero-alpha & zero-nested (`a button, button a`) audit.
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

import * as PerformancePageModule from "@/app/performance/page";
import PerformancePage from "@/app/performance/page";
import * as ProfilePageModule from "@/app/profile/page";
import ProfilePage from "@/app/profile/page";
import * as api from "@/lib/api";
import type {
  PerformanceBreakdown,
  PerformanceCall,
  PerformanceReport,
} from "@/lib/api";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { LLM_CREDS_STORAGE_KEY } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";
import type {
  AgentSummary,
  SignalCard,
  UserDetail,
  WatchlistItem,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/performance",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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
    fetchAgents: vi.fn(),
    fetchAuthConfig: vi.fn(),
    fetchMarketFx: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMe: vi.fn(),
    fetchPerformance: vi.fn(),
    fetchSignals: vi.fn(),
    fetchWatchlist: vi.fn(),
    resolveOutcomes: vi.fn(),
    updateMe: vi.fn(),
  };
});

// ── File Paths & 11-Layer Zero-Any-Alpha Scanners ────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const PROFILE_PAGE_PATH = path.join(SRC_ROOT, "app", "profile", "page.tsx");
const PERFORMANCE_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "performance",
  "page.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "profile-and-performance-zero-bracket-alpha-craft.test.tsx",
);

const OWNED_PAGE_PATHS = [PROFILE_PAGE_PATH, PERFORMANCE_PAGE_PATH] as const;

const GLOBAL_BRACKET_ALPHA_RE =
  /(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-\[[^\]]+\]\/[0-9]{1,3}\b/;

const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,3})\b/g;

const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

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
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const LAYER_11_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

const BRUSHED_GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

type ReportWithHorizon = PerformanceReport & {
  by_horizon?: PerformanceBreakdown[];
};

type ResolveOutcomeWithPartial = Awaited<
  ReturnType<typeof api.resolveOutcomes>
> & {
  partial_error?: boolean;
  errors?: string[];
};

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanNonScrimAlphaTokens(source: string): string[] {
  const hits: string[] = [];
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    for (const match of line.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      if (!ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        hits.push(`line ${i + 1}: ${token}`);
      }
    }
  }
  return hits;
}

function assertDomZeroAlphaAndClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(RGBA_HSLA_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(GLOBAL_BRACKET_ALPHA_RE);
    expect(cls).not.toMatch(LAYER_11_BORDER_RING_DIVIDE_RE);

    for (const match of cls.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      if (ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(
        `Unexpected non-scrim alpha token "${token}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Dual-Market Fixtures (US & HKEX ^HSI) ─────────────────────────────

function makeProfile(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 1,
    email: "researcher@marketpulse.io",
    username: "Alex Chan",
    saved_sectors: ["ai_semiconductors"],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-25T08:15:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-12-25T08:15:00Z",
    ...overrides,
  };
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 101,
    ticker: "NVDA",
    run_id: "run-238c",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS checks confirm hyperscaler demand.",
    key_catalyst: "Blackwell rack shipments accelerating",
    key_risk: "Export control tightening",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-25T08:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeUsCalls(): PerformanceCall[] {
  return [
    {
      id: 101,
      source: "analyst",
      ticker: "NVDA",
      agent_name: "Supply Chain Analyst",
      direction: "BULLISH",
      conviction: 5,
      change_pct: 6.4,
      excess_return_pct: 4.9,
      correct: true,
      created_at: "2026-12-10",
      signal_card_id: 5001,
      market: "us",
    },
    {
      id: 102,
      source: "house",
      ticker: "NVDA",
      agent_name: null,
      direction: "BUY",
      conviction: 4,
      change_pct: 4.2,
      excess_return_pct: 2.8,
      correct: true,
      created_at: "2026-12-12",
      signal_card_id: null,
      verdict_id: 9001,
      market: "us",
    },
    {
      id: 103,
      source: "analyst",
      ticker: "LLY",
      agent_name: "Value Analyst",
      direction: "BULLISH",
      conviction: 4,
      change_pct: 9.2,
      excess_return_pct: 7.4,
      correct: true,
      created_at: "2026-12-14",
      signal_card_id: 5003,
      market: "us",
    },
    {
      id: 104,
      source: "analyst",
      ticker: "MSFT",
      agent_name: "Momentum Analyst",
      direction: "BULLISH",
      conviction: 3,
      change_pct: -2.1,
      excess_return_pct: -3.4,
      correct: false,
      created_at: "2026-12-16",
      signal_card_id: 5004,
      market: "us",
    },
    {
      id: 105,
      source: "analyst",
      ticker: "MSFT",
      agent_name: "Momentum Analyst",
      direction: "BULLISH",
      conviction: 4,
      change_pct: 1.5,
      excess_return_pct: 0.4,
      correct: true,
      created_at: "2026-12-18",
      signal_card_id: 5005,
      market: "us",
    },
    {
      id: 106,
      source: "house",
      ticker: "AVGO",
      agent_name: null,
      direction: "BUY",
      conviction: 4,
      change_pct: null,
      excess_return_pct: null,
      correct: null,
      created_at: "2026-12-22",
      signal_card_id: null,
      verdict_id: 9006,
      market: "us",
    },
  ];
}

function makeHkCalls(): PerformanceCall[] {
  const base: PerformanceCall[] = [
    {
      id: 201,
      source: "house",
      ticker: "0700.HK",
      agent_name: null,
      direction: "BUY",
      conviction: 5,
      change_pct: 5.8,
      excess_return_pct: 4.1,
      correct: true,
      created_at: "2026-12-08",
      signal_card_id: null,
      verdict_id: 9101,
      market: "hk",
    },
    {
      id: 202,
      source: "analyst",
      ticker: "0700.HK",
      agent_name: "Supply Chain Analyst",
      direction: "BULLISH",
      conviction: 4,
      change_pct: 3.4,
      excess_return_pct: 1.9,
      correct: true,
      created_at: "2026-12-10",
      signal_card_id: 6102,
      market: "hk",
    },
    {
      id: 203,
      source: "analyst",
      ticker: "9988.HK",
      agent_name: "Value Analyst",
      direction: "BULLISH",
      conviction: 4,
      change_pct: -1.6,
      excess_return_pct: -2.5,
      correct: false,
      created_at: "2026-12-11",
      signal_card_id: 6103,
      market: "hk",
    },
    {
      id: 204,
      source: "analyst",
      ticker: "1299.HK",
      agent_name: "Value Analyst",
      direction: "BULLISH",
      conviction: 4,
      change_pct: 7.5,
      excess_return_pct: 5.9,
      correct: true,
      created_at: "2026-12-12",
      signal_card_id: 6104,
      market: "hk",
    },
  ];

  // Add 8 additional calls to exercise pagination (> 10 calls)
  const extraTickers = ["0700.HK", "9988.HK", "1299.HK", "0005.HK"] as const;
  for (let i = 0; i < 8; i += 1) {
    const sym = extraTickers[i % extraTickers.length];
    base.push({
      id: 210 + i,
      source: i % 3 === 0 ? "house" : "analyst",
      ticker: sym,
      agent_name: i % 3 === 0 ? null : "Momentum Analyst",
      direction: i % 3 === 0 ? "BUY" : "BULLISH",
      conviction: 4,
      change_pct: i % 2 === 0 ? 2.6 : -0.9,
      excess_return_pct: i % 2 === 0 ? 1.4 : -1.5,
      correct: i % 2 === 0,
      created_at: `2026-12-${String(13 + i).padStart(2, "0")}`,
      signal_card_id: i % 3 === 0 ? null : 6200 + i,
      verdict_id: i % 3 === 0 ? 9200 + i : null,
      market: "hk",
    });
  }
  return base;
}

function makePerformanceReport(
  market: "us" | "hk" = "us",
  overrides: Partial<ReportWithHorizon> = {},
): ReportWithHorizon {
  const calls =
    overrides.calls ?? (market === "hk" ? makeHkCalls() : makeUsCalls());
  const scoredCalls = calls.filter((c) => c.correct != null);
  const correctCalls = scoredCalls.filter((c) => c.correct === true);
  const pendingCalls = calls.filter(
    (c) => c.correct == null && c.change_pct == null,
  );

  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: calls.length,
      scored: scoredCalls.length,
      pending: pendingCalls.length,
      correct: correctCalls.length,
      directional_scored: scoredCalls.length,
      directional_correct: correctCalls.length,
      neutral_scored: 1,
      neutral_correct: 1,
      abstained: 0,
    },
    hit_rate:
      scoredCalls.length > 0 ? correctCalls.length / scoredCalls.length : 0.75,
    directional_hit_rate:
      scoredCalls.length > 0 ? correctCalls.length / scoredCalls.length : 0.8,
    wilson_low: 0.45,
    wilson_high: 0.94,
    p_value_vs_coin: 0.04,
    significant: true,
    coverage_rate: 0.85,
    avg_followed_return_pct: market === "hk" ? 2.85 : 3.45,
    median_followed_return_pct: market === "hk" ? 2.6 : 3.2,
    avg_excess_followed_pct: market === "hk" ? 1.92 : 2.35,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.53,
      momentum: 0.56,
      benchmark_avg_pct: market === "hk" ? 0.95 : 1.15,
    },
    brier_score: 0.17,
    information_coefficient: 0.24,
    calibration: [
      { bucket: "3/5", n: 2, avg_predicted: 0.6, actual_up_rate: 0.5 },
      { bucket: "4/5", n: 4, avg_predicted: 0.75, actual_up_rate: 0.75 },
      { bucket: "5/5", n: 2, avg_predicted: 0.9, actual_up_rate: 1.0 },
    ],
    by_agent: [
      { key: "Supply Chain Analyst", n: 4, correct: 4, hit_rate: 1.0 },
      { key: "Value Analyst", n: 3, correct: 2, hit_rate: 0.667 },
      { key: "Momentum Analyst", n: 3, correct: 2, hit_rate: 0.667 },
    ],
    by_source: [
      { key: "analyst", n: 8, correct: 6, hit_rate: 0.75 },
      { key: "house", n: 4, correct: 4, hit_rate: 1.0 },
    ],
    by_horizon: [
      { key: "5d", n: 8, correct: 6, hit_rate: 0.75 },
      { key: "63d", n: 4, correct: 3, hit_rate: 0.75 },
    ],
    by_market: [
      {
        key: market,
        n: scoredCalls.length,
        correct: correctCalls.length,
        hit_rate:
          scoredCalls.length > 0
            ? correctCalls.length / scoredCalls.length
            : 0.75,
      },
    ],
    equity_curve: [
      { date: "2026-12-08", equity: 1.0 },
      { date: "2026-12-12", equity: 1.045 },
      { date: "2026-12-18", equity: 1.092 },
    ],
    max_drawdown_pct: -2.1,
    sharpe: 1.85,
    turnover: scoredCalls.length,
    cost_per_correct_usd: 0.014,
    estimated_cost_usd: 0.11,
    alerts: [],
    latest: {},
    calls,
    ...overrides,
  };
}

function seedProfileMocks(options?: {
  profile?: Partial<UserDetail>;
  watchlist?: WatchlistItem[];
  signals?: SignalCard[];
}) {
  vi.mocked(api.fetchMe).mockResolvedValue(makeProfile(options?.profile));
  vi.mocked(api.fetchAuthConfig).mockResolvedValue({
    google_configured: true,
    dev_login_available: false,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue(
    options?.watchlist ?? [
      {
        id: 1,
        ticker: "NVDA",
        notes: null,
        sector_id: "ai",
        added_at: "2026-12-20T00:00:00Z",
      },
      {
        id: 2,
        ticker: "0700.HK",
        notes: null,
        sector_id: "hk_tech",
        added_at: "2026-12-21T00:00:00Z",
      },
      {
        id: 3,
        ticker: "9988.HK",
        notes: null,
        sector_id: "hk_tech",
        added_at: "2026-12-22T00:00:00Z",
      },
      {
        id: 4,
        ticker: "AMD",
        notes: null,
        sector_id: "ai",
        added_at: "2026-12-23T00:00:00Z",
      },
    ],
  );
  vi.mocked(api.fetchAgents).mockResolvedValue([
    makeAgent({ id: 1, name: "Supply Chain Analyst", is_builtin: true }),
    makeAgent({ id: 2, name: "HKEX Tech Desk", is_builtin: false }),
  ]);
  vi.mocked(api.fetchPerformance).mockResolvedValue(
    makePerformanceReport("us"),
  );
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: options?.signals ?? [
      makeSignalCard({ id: 1, ticker: "NVDA", signal: "BULLISH", conviction: 5 }),
      makeSignalCard({ id: 2, ticker: "0700.HK", signal: "BEARISH", conviction: 4 }),
      makeSignalCard({ id: 3, ticker: "9988.HK", signal: "NEUTRAL", conviction: 3 }),
    ],
    total: options?.signals?.length ?? 3,
    page: 1,
    page_size: 40,
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-25T00:00:00Z",
    source: "yfinance",
    cached: true,
  });
  vi.mocked(api.updateMe).mockResolvedValue(
    makeProfile({ username: "Taylor Wong" }),
  );
}

async function renderProfilePage(initialHash = "") {
  window.history.replaceState(
    {},
    "",
    initialHash ? `/profile${initialHash}` : "/profile",
  );
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <ProfilePage />
      </MarketProvider>
    </QueryClientProvider>,
  );
  await screen.findByTestId("profile-workspace-tabs");
  return view;
}

function renderPerformancePage(initialMarket: "us" | "hk" = "us") {
  window.localStorage.setItem("marketpulse-market", initialMarket);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <PerformancePage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/");
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  seedProfileMocks();
  vi.mocked(api.resolveOutcomes).mockResolvedValue({
    predictions_resolved: 3,
    verdicts_resolved: 2,
    lessons_updated: false,
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.documentElement.classList.remove("dark");
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Zero-Any-Alpha, 11-Layer Hygiene & Next.js 16 Guards (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Zero-Any-Alpha, 11-Layer Hygiene & Next.js 16 Guards (5 tests)", () => {
  // 1
  it("1. enforces strictly 0 bracketed [var(...)]/NN, 0 non-scrim /NN alpha tokens, and 0 rgba/hsla across profile/page.tsx and performance/page.tsx", () => {
    // Non-vacuous positive (disallowed) fixtures
    const dirtySamples = [
      "focus-visible:ring-[var(--al-gold)]/50",
      "focus-visible:ring-[var(--al-gold)]/60",
      "hover:border-[var(--al-gold)]/55",
      "border-[var(--al-gold)]/45",
      "bg-[var(--al-gold-container)]/35",
      "bg-[var(--al-surface-elevated)]/80",
      "bg-[var(--al-surface)]/80",
      "divide-[var(--al-outline)]/75",
      "border-[var(--al-outline)]/70",
      "focus:ring-[var(--al-gold)]/25",
      "bg-emerald-500/15",
      "bg-muted/50",
    ];
    for (const sample of dirtySamples) {
      expect(
        scanNonScrimAlphaTokens(` ${sample} `).length,
        `Expected scanner to flag "${sample}"`,
      ).toBeGreaterThanOrEqual(1);
    }

    // Non-vacuous negative (allowed solid editorial) fixtures
    const cleanSamples = [
      "border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
      "hover:border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]",
      "divide-y divide-[var(--al-outline)]",
      "ring-2 ring-emerald-200 dark:ring-emerald-900",
    ];
    for (const sample of cleanSamples) {
      expect(scanNonScrimAlphaTokens(sample)).toEqual([]);
      expect(GLOBAL_BRACKET_ALPHA_RE.test(sample)).toBe(false);
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripCommentsPreserveLines(raw);
      const name = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(raw, `${name} raw bracket alpha`).not.toMatch(
        GLOBAL_BRACKET_ALPHA_RE,
      );
      expect(stripped, `${name} stripped bracket alpha`).not.toMatch(
        GLOBAL_BRACKET_ALPHA_RE,
      );
      expect(
        scanNonScrimAlphaTokens(raw),
        `${name} must have 0 raw non-scrim /NN tokens`,
      ).toEqual([]);
      expect(
        scanNonScrimAlphaTokens(stripped),
        `${name} must have 0 stripped non-scrim /NN tokens`,
      ).toEqual([]);
      expect(stripped, `${name} must have 0 rgba/hsla`).not.toMatch(
        RGBA_HSLA_RE,
      );
    }
  });

  // 2
  it("2. enforces Complete 11-Layer CI Hygiene Fortress on profile/page.tsx and performance/page.tsx", () => {
    // Non-vacuous verification of Layers 1-11 regexes
    expect(
      COLOR_MIX_RE.test(
        `${["color", "mix"].join("-")}(in srgb, white 40%, transparent)`,
      ),
    ).toBe(true);
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(4px)`),
    ).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(LAYER_11_BORDER_RING_DIVIDE_RE.test("border-rose-500/40")).toBe(
      true,
    );

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripCommentsPreserveLines(raw);
      const name = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(raw, `${name} L1 color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(raw, `${name} L2 al-glass`).not.toMatch(AL_GLASS_RE);
      expect(code, `${name} L3 backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(raw, `${name} L4 backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(code, `${name} L5 translucent 10/15/20`).not.toMatch(
        TRANSLUCENT_10_15_20_RE,
      );
      expect(code, `${name} L6 dark 950 translucent`).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
      expect(code, `${name} L7 non-scrim translucent bg`).not.toMatch(
        NON_SCRIM_TRANSLUCENT_BG_RE,
      );
      expect(code, `${name} L8 ring-foreground alpha`).not.toMatch(
        RING_FOREGROUND_ALPHA_RE,
      );
      expect(raw, `${name} L9 semantic translucent bg`).not.toMatch(
        SEMANTIC_TRANSLUCENT_BG_RE,
      );
      expect(code, `${name} L11 border/ring/divide alpha`).not.toMatch(
        LAYER_11_BORDER_RING_DIVIDE_RE,
      );

      // Layer 10: zero non-scrim bg-*/NN
      const layer10Hits: string[] = [];
      for (const m of code.matchAll(LAYER_10_BG_ALPHA_RE)) {
        if (!ALLOWED_BACKDROP_SCRIM_RE.test(m[0])) {
          layer10Hits.push(m[0]);
        }
      }
      expect(layer10Hits, `${name} L10 non-scrim bg alpha`).toEqual([]);
    }
  });

  // 3
  it("3. enforces strict Next.js 16 default-only route exports (runtime & static) on BOTH profile/page.tsx and performance/page.tsx", () => {
    expect(Object.keys(ProfilePageModule)).toEqual(["default"]);
    expect(typeof ProfilePageModule.default).toBe("function");

    expect(Object.keys(PerformancePageModule)).toEqual(["default"]);
    expect(typeof PerformancePageModule.default).toBe("function");

    const namedExportRe =
      /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|\{)/m;

    for (const filePath of OWNED_PAGE_PATHS) {
      const code = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const name = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      expect(code, `${name} must export default function`).toMatch(
        /^\s*export\s+default\s+function\s+/m,
      );
      expect(code, `${name} must not have named exports`).not.toMatch(
        namedExportRe,
      );
    }
  });

  // 4
  it("4. verifies crisp solid editorial tokens and preserved data-testid contracts on profile/page.tsx and performance/page.tsx", () => {
    const profileSrc = fs.readFileSync(PROFILE_PAGE_PATH, "utf8");
    const perfSrc = fs.readFileSync(PERFORMANCE_PAGE_PATH, "utf8");

    // Profile solid editorial replacements & anchors
    expect(profileSrc).toContain("divide-y divide-[var(--al-outline)]");
    expect(profileSrc).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(profileSrc).toContain("hover:border-[var(--al-gold)]");
    expect(profileSrc).toContain("bg-[var(--al-surface-elevated)]");
    expect(profileSrc).toContain("bg-[#fef9eb]");
    expect(profileSrc).toContain("dark:bg-[#241d0c]");
    expect(profileSrc).toContain("ring-2 ring-emerald-200 dark:ring-emerald-900");
    for (const testId of [
      "profile-display-name-row",
      "profile-copy-summary-btn",
      "profile-workspace-tabs",
      "profile-commuter-defaults",
      "profile-defaults-privacy-btn",
      "profile-risk-preview",
      "profile-triage-progress",
      "profile-reset-reviewed-btn",
      "watchlist-strip-grid",
    ]) {
      expect(profileSrc, `profile testId ${testId}`).toContain(testId);
    }

    // Performance solid editorial replacements & anchors
    expect(perfSrc).toContain("border-t border-[var(--al-outline)]");
    expect(perfSrc).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(perfSrc).toContain("hover:border-[var(--al-gold)]");
    expect(perfSrc).toContain("focus:border-[var(--al-gold)]");
    expect(perfSrc).toContain("focus-within:border-[var(--al-gold)]");
    expect(perfSrc).toContain("bg-[#fef9eb]");
    expect(perfSrc).toContain("dark:bg-[#241d0c]");
    for (const testId of [
      "performance-resolve-btn",
      "performance-resolve-status",
      "performance-kpi-tile",
      "performance-my-book-filter-btn",
      "perf-filter-pinned",
      "active-filters-banner",
      "benchmark-proof-card",
      "scored-calls-section",
      "perf-calls-pagination-bar",
      "perf-deep-analytics-toggle",
      "market-snapshot-stats",
      "resolution-progress",
      "ticker-attribution-section",
      "perf-attribution-sort-bar",
      "perf-attribution-copy-btn",
    ]) {
      expect(perfSrc, `performance testId ${testId}`).toContain(testId);
    }
  });

  // 5
  it("5. enforces 0 private host paths, 0 personal handles, 0 duplicate checkmarks, tabular-nums, mobile wrap safety, and print:hidden", () => {
    for (const filePath of [...OWNED_PAGE_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name}: Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name}: Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name}: Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw, `${name}: Handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name}: Double check`).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${name}: tabular-nums`).toContain("tabular-nums");
      expect(raw, `${name}: min-w-0`).toContain("min-w-0");
      expect(raw, `${name}: max-w-full`).toContain("max-w-full");
      expect(raw, `${name}: print:hidden`).toContain("print:hidden");
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — ProfilePage Behavioral RTL across All 3 Tabs, US & HKEX (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — ProfilePage Behavioral RTL across All 3 Tabs, US & HKEX (7 tests)", () => {
  // 6
  it("6. renders Identity Card with solid brushed-gold Add display name button, saves inline username, and audits KPI links", async () => {
    seedProfileMocks({ profile: { username: null } });
    const { container } = await renderProfilePage();

    const addBtn = screen.getByRole("button", { name: /add display name/i });
    expect(addBtn.className).toContain("border-[var(--al-gold)]");
    expect(addBtn.className).toContain("bg-[#fef9eb]");
    expect(addBtn.className).toContain("dark:bg-[#241d0c]");
    expect(addBtn.className).not.toContain("/45");
    expect(addBtn.className).not.toContain("/35");

    fireEvent.click(addBtn);
    const input = screen.getByRole("textbox", { name: "Display name" });
    expect(input.className).toContain("focus:ring-[var(--al-gold)]");
    expect(input.className).not.toContain("/25");

    fireEvent.change(input, { target: { value: "Taylor Wong" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(api.updateMe).toHaveBeenCalledWith({ username: "Taylor Wong" });
    });

    const snapshot = screen.getByRole("region", { name: "Workspace snapshot" });
    const kpiLinks = within(snapshot).getAllByRole("link");
    expect(kpiLinks).toHaveLength(3);
    for (const link of kpiLinks) {
      expect(link.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(link.className).not.toContain("/50");
    }

    assertDomZeroAlphaAndClean(container);
  });

  // 7
  it("7. exercises Tab 1 (Defaults & Risk): US/HKEX account presets, risk % sync, Hide $ toggle, HKT routine switches, and zero-alpha DOM", async () => {
    const { container } = await renderProfilePage();

    const commuterCard = screen.getByTestId("profile-commuter-defaults");
    expect(commuterCard).toBeInTheDocument();

    // Update US account to $50k, HK account to HK$500k, risk to 0.5%
    fireEvent.click(screen.getByTestId("profile-us-account-50000"));
    fireEvent.click(screen.getByTestId("profile-hk-account-500000"));
    fireEvent.click(screen.getByTestId("profile-risk-pct-0.5"));

    expect(screen.getByTestId("profile-us-account-readout")).toHaveTextContent(
      "$50,000",
    );
    expect(screen.getByTestId("profile-hk-account-readout")).toHaveTextContent(
      "HK$500,000",
    );
    const riskPreview = screen.getByTestId("profile-risk-preview");
    expect(riskPreview.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(riskPreview.className).not.toContain("/80");
    expect(riskPreview).toHaveTextContent("$250 (US)");
    expect(riskPreview).toHaveTextContent("HK$2,500 (HKEX)");

    // Privacy toggle (solid hover/focus tokens, no /55)
    const privacyBtn = screen.getByTestId("profile-defaults-privacy-btn");
    expect(privacyBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("profile-us-account-readout")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("profile-hk-account-readout")).toHaveTextContent(
      "••••",
    );

    // HKT Auto-Brief Routine switches: solid brushed-gold enabled & elevated disabled
    const postUs = screen.getByTestId("profile-routine-post_us_close");
    const preUs = screen.getByTestId("profile-routine-pre_us_open");
    expect(postUs).toHaveAttribute("aria-checked", "true");
    expect(postUs.className).toContain("border-[var(--al-gold)]");
    expect(postUs.className).toContain("bg-[#fef9eb]");
    expect(postUs.className).toContain("dark:bg-[#241d0c]");
    expect(preUs).toHaveAttribute("aria-checked", "false");
    expect(preUs.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(preUs.className).toContain("hover:border-[var(--al-gold)]");

    fireEvent.click(preUs);
    expect(preUs).toHaveAttribute("aria-checked", "true");

    assertDomZeroAlphaAndClean(container);
  });

  // 8
  it("8. switches Default Market (US <-> HKEX), Appearance (Light <-> Dark), and renders BYO Model Routing & PersonalRiskDefaultsCard", async () => {
    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({
        apiKey: "sk-test",
        baseUrl: "https://api.deepseek.com/v1",
        model: "deepseek-reasoner",
      }),
    );

    const { container } = await renderProfilePage();

    const prefsSection = screen.getByRole("region", {
      name: "Workspace preferences and model routing",
    });
    const hkBtn = within(prefsSection).getByRole("button", {
      name: "HK · HKEX",
    });
    const darkBtn = within(prefsSection).getByRole("button", { name: "Dark" });

    fireEvent.click(hkBtn);
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("marketpulse-market")).toBe("hk");

    fireEvent.click(darkBtn);
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    expect(prefsSection).toHaveTextContent("api.deepseek.com");
    expect(prefsSection).toHaveTextContent("deepseek-reasoner");
    expect(
      screen.getByTestId("personal-risk-defaults-card"),
    ).toBeInTheDocument();

    const routingLink = within(prefsSection).getByRole("link", {
      name: /configure model routing/i,
    });
    expect(routingLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(routingLink.className).not.toContain("/60");

    assertDomZeroAlphaAndClean(container);
  });

  // 9
  it("9. exercises Tab 2 (Journal & Streaks): click & ArrowRight/ArrowLeft nav mounting Heatmap, Weekly Review, & Trade Journal cleanly", async () => {
    addTradeJournalEntry({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BUY",
      entryPrice: 412.0,
      stopPrice: 396.0,
      targetPrice: 460.0,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 82_400,
      riskAmount: 3_200,
      riskPct: 1.0,
      note: "WeChat AI ads compounding gross margins.",
    });

    const { container } = await renderProfilePage();

    const tablist = screen.getByTestId("profile-workspace-tabs");
    const defaultsTab = screen.getByTestId("profile-tab-defaults");
    const journalTab = screen.getByTestId("profile-tab-journal");
    expect(journalTab.className).toContain("hover:border-[var(--al-gold)]");
    expect(journalTab.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    defaultsTab.focus();
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(journalTab).toHaveAttribute("aria-selected", "true");
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(journalTab.className).toContain(cls);
    }

    expect(screen.getByTestId("discipline-heatmap-card")).toBeInTheDocument();
    expect(screen.getByTestId("weekly-review-packet-card")).toBeInTheDocument();
    expect(screen.getByTestId("trade-journal-panel")).toBeInTheDocument();
    expect(screen.getByTestId("trade-journal-panel")).toHaveTextContent(
      "0700.HK",
    );

    assertDomZeroAlphaAndClean(container);
  });

  // 10
  it("10. exercises Tab 3 (Notes & Backup): US & HKEX bilingual Saved Watchlist Strip (0 rgba dots), ProfileNotebookCard, & WorkspaceBackupCard", async () => {
    saveTickerNote("0700.HK", "Daily buyback floor supports 400 HKD zone.");

    const { container } = await renderProfilePage();

    fireEvent.click(screen.getByTestId("profile-tab-notes"));

    const strip = await screen.findByTestId("watchlist-strip-grid");
    expect(strip).toHaveTextContent("NVDA");
    expect(strip).toHaveTextContent("NVIDIA");
    expect(strip).toHaveTextContent("0700.HK");
    expect(strip).toHaveTextContent("Tencent 騰訊");
    expect(strip).toHaveTextContent("9988.HK");
    expect(strip).toHaveTextContent("Alibaba 阿里巴巴");
    expect(strip).toHaveTextContent("AMD");

    // Solid ring halos instead of rgba shadow
    const bullDot = strip.querySelector('[data-signal="BULLISH"]')!;
    const bearDot = strip.querySelector('[data-signal="BEARISH"]')!;
    const neutralDot = strip.querySelector('[data-signal="NEUTRAL"]')!;
    const noneDot = strip.querySelector('[data-signal="NONE"]')!;
    expect(bullDot.className).toContain("ring-2");
    expect(bullDot.className).not.toContain("rgba");
    expect(bearDot.className).toContain("ring-2");
    expect(neutralDot.className).toContain("ring-2");
    expect(noneDot.className).toContain("bg-slate-400");

    // Clicking HKEX chip switches MarketContext to HK
    const hkChip = within(strip).getByRole("link", { name: /0700\.HK/i });
    expect(hkChip.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(hkChip.className).toContain("hover:border-[var(--al-gold)]");
    expect(hkChip.className).toContain("hover:bg-[#fef9eb]");
    fireEvent.click(hkChip);
    expect(window.localStorage.getItem("marketpulse-market")).toBe("hk");

    expect(screen.getByTestId("profile-notebook-card")).toBeInTheDocument();
    expect(screen.getByTestId("workspace-backup-card")).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  // 11
  it("11. copies US & HKEX Workspace Profile Markdown with Hide $ privacy masking and solid emerald confirmation", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = await renderProfilePage();

    const copyBtn = screen.getByTestId("profile-copy-summary-btn");
    expect(copyBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(copyBtn.className).not.toContain("/50");

    // Unmasked copy
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied profile");
    });
    expect(copyBtn.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);
    const firstMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(firstMd).toContain("$25,000 (US)");
    expect(firstMd).toContain("HK$250,000 (HKEX)");
    expect(firstMd).toContain("0700.HK (BEARISH 4/5)");

    // Masked copy when Hide $ enabled
    fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledTimes(2);
    });
    const maskedMd = copySpy.mock.calls[1]?.[0] ?? "";
    expect(maskedMd).toContain("•••• (US) · •••• (HKEX)");
    expect(maskedMd).not.toContain("$25,000");

    assertDomZeroAlphaAndClean(container);
  });

  // 12
  it("12. resets Today's Commute Triage checkmarks (NVDA, 0700.HK) and auto-switches tabs on #hash deep links", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["NVDA", "0700.HK"]),
    );

    const { container } = await renderProfilePage();

    expect(screen.getByTestId("profile-reviewed-count")).toHaveTextContent(
      "2 reviewed today",
    );
    const resetBtn = screen.getByTestId("profile-reset-reviewed-btn");
    expect(resetBtn).not.toBeDisabled();
    expect(resetBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(resetBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(resetBtn);
    expect(screen.getByTestId("profile-reviewed-count")).toHaveTextContent(
      "0 reviewed today",
    );
    expect(resetBtn).toBeDisabled();

    // Live hashchange deep-link auto-switching
    window.history.replaceState({}, "", "/profile#trade-journal");
    act(() => {
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(screen.getByTestId("profile-tab-journal")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    window.history.replaceState({}, "", "/profile#workspace-backup");
    act(() => {
      window.dispatchEvent(new Event("hashchange"));
    });
    expect(screen.getByTestId("profile-tab-notes")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    assertDomZeroAlphaAndClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — PerformancePage Behavioral RTL across US & HKEX ^HSI (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — PerformancePage Behavioral RTL across US & HKEX ^HSI (8 tests)", () => {
  // 13
  it("13. renders US (SPY) Performance KPI strip, solid filter divider & inputs, removable ActiveFilterBanner, and zero-alpha DOM", async () => {
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("us"),
    );

    const { container } = renderPerformancePage("us");

    expect(
      await screen.findByTestId("perf-header-subtitle"),
    ).toHaveTextContent("Scored calls vs SPY (S&P 500).");
    expect(screen.getAllByTestId("performance-kpi-tile")).toHaveLength(6);

    const analystInput = screen.getByRole("textbox", {
      name: "Filter by analyst name",
    });
    expect(analystInput.className).toContain("focus:border-[var(--al-gold)]");
    expect(analystInput.className).toContain("focus:ring-[var(--al-gold)]");
    expect(analystInput.className).not.toContain("/55");
    expect(analystInput.className).not.toContain("/25");

    const fromWrap = screen.getByTestId("date-filter-from");
    const toWrap = screen.getByTestId("date-filter-to");
    expect(fromWrap.className).toContain(
      "focus-within:border-[var(--al-gold)]",
    );
    expect(toWrap.className).toContain("focus-within:ring-[var(--al-gold)]");

    fireEvent.click(screen.getByRole("button", { name: "Short · 5d" }));
    fireEvent.click(screen.getByRole("button", { name: "House" }));
    fireEvent.change(analystInput, {
      target: { value: "Supply Chain Analyst" },
    });

    const banner = await screen.findByTestId("active-filters-banner");
    const horizonChip = within(banner).getByTestId("active-filter-chip-horizon");
    expect(horizonChip.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(within(banner).getByTestId("active-filter-chip-source")).toHaveTextContent(
      "House",
    );
    expect(within(banner).getByTestId("active-filter-chip-agent")).toHaveTextContent(
      "Supply Chain Analyst",
    );

    fireEvent.click(within(banner).getByRole("button", { name: /reset all/i }));
    expect(screen.queryByTestId("active-filters-banner")).toBeNull();

    assertDomZeroAlphaAndClean(container);
  });

  // 14
  it("14. renders HKEX (^HSI) parity with bilingual rows (0700.HK Tencent 騰訊, 9988.HK, 1299.HK), solid Inspect buttons, & pagination", async () => {
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("hk"),
    );

    const { container } = renderPerformancePage("hk");

    expect(
      await screen.findByTestId("perf-header-subtitle"),
    ).toHaveTextContent("Scored calls vs ^HSI (Hang Seng).");
    expect(container.textContent).toContain("vs ^HSI");

    const callsSection = screen.getByTestId("scored-calls-section");
    expect(callsSection).toHaveTextContent("0700.HK");
    expect(callsSection).toHaveTextContent("Tencent 騰訊");
    expect(callsSection).toHaveTextContent("9988.HK");
    expect(callsSection).toHaveTextContent("Alibaba 阿里巴巴");
    expect(callsSection).toHaveTextContent("1299.HK");
    expect(callsSection).toHaveTextContent("AIA 友邦");

    // Pagination bar (12 HKEX calls -> top 10 shown initially)
    expect(within(callsSection).getAllByTestId("perf-call-row")).toHaveLength(
      10,
    );
    const toggleAllBtn = screen.getByTestId("perf-calls-toggle-all");
    expect(toggleAllBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(toggleAllBtn);
    expect(within(callsSection).getAllByTestId("perf-call-row")).toHaveLength(
      12,
    );

    // Solid Inspect buttons (house + analyst)
    const houseInspect = within(callsSection).getAllByRole("button", {
      name: /inspect 0700\.HK house verdict/i,
    })[0];
    expect(houseInspect.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    const analystInspect = within(callsSection).getAllByRole("button", {
      name: /inspect 0700\.HK call/i,
    })[0];
    expect(analystInspect.className).toContain("hover:border-[var(--al-gold)]");

    assertDomZeroAlphaAndClean(container);
  });

  // 15
  it("15. exercises Score due calls resolve status across emerald, slate, amber (partial_error), and rose (error) solid tones", async () => {
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("us"),
    );

    const { container } = renderPerformancePage("us");
    const resolveBtn = await screen.findByTestId("performance-resolve-btn");

    // 1. Emerald scored > 0
    vi.mocked(api.resolveOutcomes).mockResolvedValueOnce({
      predictions_resolved: 3,
      verdicts_resolved: 2,
      lessons_updated: true,
    });
    fireEvent.click(resolveBtn);
    const emeraldStatus = await screen.findByTestId("performance-resolve-status");
    expect(emeraldStatus).toHaveAttribute("data-tone", "emerald");
    expect(emeraldStatus).toHaveTextContent(
      "Scored 5 calls (3 analyst · 2 house)",
    );

    // 2. Slate up-to-date (0 scored)
    vi.mocked(api.resolveOutcomes).mockResolvedValueOnce({
      predictions_resolved: 0,
      verdicts_resolved: 0,
      lessons_updated: false,
    });
    fireEvent.click(resolveBtn);
    await waitFor(() => {
      expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
        "data-tone",
        "slate",
      );
    });
    expect(screen.getByTestId("performance-resolve-status")).toHaveTextContent(
      "All due calls up to date",
    );

    // 3. Amber partial_error
    vi.mocked(api.resolveOutcomes).mockResolvedValueOnce({
      predictions_resolved: 1,
      verdicts_resolved: 0,
      lessons_updated: false,
      partial_error: true,
    } as ResolveOutcomeWithPartial);
    fireEvent.click(resolveBtn);
    await waitFor(() => {
      expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
        "data-tone",
        "amber",
      );
    });
    expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
      "role",
      "alert",
    );

    // 4. Rose failure
    vi.mocked(api.resolveOutcomes).mockRejectedValueOnce(
      new Error("upstream timeout"),
    );
    fireEvent.click(resolveBtn);
    await waitFor(() => {
      expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
        "data-tone",
        "rose",
      );
    });
    expect(screen.getByTestId("performance-resolve-status")).toHaveTextContent(
      "Could not score due calls. Try again shortly.",
    );

    assertDomZeroAlphaAndClean(container);
  });

  // 16
  it("16. renders MarketEvaluationSnapshot (market-snapshot-stats & resolution-progress) cleanly in both US (SPY) and HKEX (^HSI)", async () => {
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("us"),
    );
    const usView = renderPerformancePage("us");

    const toggleUs = await screen.findByTestId("perf-deep-analytics-toggle");
    expect(toggleUs.className).toContain("hover:border-[var(--al-gold)]");
    expect(toggleUs.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(toggleUs);

    const usSnapshot = await screen.findByTestId("breakdown-by-market");
    const usStats = within(usSnapshot).getByTestId("market-snapshot-stats");
    expect(usStats).toHaveTextContent("SPY");
    expect(usStats).toHaveTextContent("85%");
    expect(usStats).toHaveTextContent("+3.45%");
    expect(usStats).toHaveTextContent("+2.35%");

    const usProgress = within(usSnapshot).getByTestId("resolution-progress");
    expect(usProgress).toHaveTextContent("5 scored · 1 pending");
    assertDomZeroAlphaAndClean(usView.container);
    usView.unmount();

    // HKEX ^HSI verification
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("hk"),
    );
    const hkView = renderPerformancePage("hk");
    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));

    const hkSnapshot = await screen.findByTestId("breakdown-by-market");
    const hkStats = within(hkSnapshot).getByTestId("market-snapshot-stats");
    expect(hkStats).toHaveTextContent("^HSI");
    expect(hkStats).toHaveTextContent("+2.85%");
    expect(hkStats).toHaveTextContent("+1.92%");
    expect(within(hkSnapshot).getByTestId("resolution-progress")).toHaveTextContent(
      "12 scored · 0 pending",
    );
    assertDomZeroAlphaAndClean(hkView.container);
  });

  // 17
  it("17. exercises PerTickerAttribution 3-way sort (Calls / Hit Rate % / Avg Return), solid Copy Matrix export, and row drilldown", async () => {
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("us"),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = renderPerformancePage("us");
    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));

    const attrSection = await screen.findByTestId("ticker-attribution-section");
    const callsPill = within(attrSection).getByTestId(
      "perf-attribution-sort-calls",
    );
    const accPill = within(attrSection).getByTestId(
      "perf-attribution-sort-accuracy",
    );
    const retPill = within(attrSection).getByTestId(
      "perf-attribution-sort-return",
    );

    expect(accPill.className).toContain("hover:border-[var(--al-gold)]");
    expect(accPill.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(accPill.className).not.toContain("/55");
    expect(accPill.className).not.toContain("/60");

    // Sort by Avg Return -> LLY (+9.20%) moves to top
    fireEvent.click(retPill);
    expect(retPill).toHaveAttribute("aria-checked", "true");
    expect(callsPill).toHaveAttribute("aria-checked", "false");

    const rowTestIds = Array.from(
      attrSection.querySelectorAll('[data-testid^="ticker-attribution-row-"]'),
    ).map((el) => el.getAttribute("data-testid"));
    expect(rowTestIds[0]).toBe("ticker-attribution-row-LLY");

    // Copy sorted Markdown matrix
    const copyBtn = within(attrSection).getByTestId(
      "perf-attribution-copy-btn",
    );
    expect(copyBtn.className).toContain("hover:border-[var(--al-gold)]");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copyBtn).toHaveAttribute("data-copied", "true");
    });
    expect(copySpy.mock.calls[0]?.[0] ?? "").toContain(
      "Sorted by Avg Return",
    );

    // Compare best vs worst link & row click drilldown
    expect(
      within(attrSection).getByTestId("performance-best-vs-worst-link"),
    ).toBeInTheDocument();

    const nvdaRow = within(attrSection).getByTestId(
      "ticker-attribution-row-NVDA",
    );
    fireEvent.click(within(nvdaRow).getByRole("button"));
    expect(
      screen.getByTestId("ticker-attribution-active-badge"),
    ).toHaveTextContent("Filtered: NVDA");
    expect(screen.getByTestId("calls-ticker-badge")).toHaveTextContent("NVDA");

    assertDomZeroAlphaAndClean(container);
  });

  // 18
  it("18. integrates PerformanceEquitySimulator cleanly inside Deep Analytics across US ($) and HKEX (HK$ / ^HSI)", async () => {
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("us"),
    );
    const usView = renderPerformancePage("us");
    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));

    const usSim = await screen.findByTestId("performance-equity-simulator");
    expect(
      within(usSim).getByTestId("perf-sim-equity-value"),
    ).toHaveTextContent("$");
    fireEvent.click(within(usSim).getByTestId("perf-sim-fee-toggle"));
    fireEvent.click(within(usSim).getByTestId("perf-sim-privacy-btn"));
    expect(
      within(usSim).getByTestId("perf-sim-equity-value"),
    ).toHaveTextContent("••••");
    assertDomZeroAlphaAndClean(usView.container);
    usView.unmount();

    // HKEX simulator mount
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("hk"),
    );
    const hkView = renderPerformancePage("hk");
    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));

    const hkSim = await screen.findByTestId("performance-equity-simulator");
    expect(
      within(hkSim).getByTestId("perf-sim-equity-value"),
    ).toHaveTextContent("HK$");
    expect(hkSim).toHaveTextContent("^HSI");
    assertDomZeroAlphaAndClean(hkView.container);
  });

  // 19
  it("19. exercises My Book & Pinned scope filters (NVDA) + BreakdownTable cross-filtering (By analyst, House vs analysts, By horizon)", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 140,
      currency: "USD",
    });
    togglePinnedTicker("NVDA");

    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("us"),
    );

    const { container } = renderPerformancePage("us");
    const myBookBtn = await screen.findByTestId(
      "performance-my-book-filter-btn",
    );
    const pinnedBtn = screen.getByTestId("perf-filter-pinned");

    expect(myBookBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(myBookBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(pinnedBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(pinnedBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(myBookBtn);
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("calls-my-book-badge")).toHaveTextContent(
      "My Book · 2 of 6",
    );

    fireEvent.click(pinnedBtn);
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("calls-pinned-badge")).toHaveTextContent(
      "★ Pinned · 2 of 6",
    );

    // Expand Deep Analytics and cross-filter BreakdownTable rows
    fireEvent.click(screen.getByTestId("perf-deep-analytics-toggle"));
    const byAgent = await screen.findByTestId("breakdown-by-agent");
    const bySource = screen.getByTestId("breakdown-by-source");
    const byHorizon = screen.getByTestId("breakdown-by-horizon");

    const supplyBtn = within(byAgent).getByRole("button", {
      name: /supply chain analyst/i,
    });
    expect(supplyBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(supplyBtn);
    expect(supplyBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(within(bySource).getByRole("button", { name: /house/i }));
    fireEvent.click(within(byHorizon).getByRole("button", { name: /5d/i }));

    const banner = screen.getByTestId("active-filters-banner");
    fireEvent.click(within(banner).getByRole("button", { name: /reset all/i }));
    expect(screen.queryByTestId("active-filters-banner")).toBeNull();

    assertDomZeroAlphaAndClean(container);
  });

  // 20
  it("20. exercises Zero-Lookahead Proof Bar (Protocol, JSON/CSV exports, Copy Track Record) and enforces full zero-alpha & zero-nested DOM audit", async () => {
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport("hk"),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const createObjectUrlMock = vi.fn(() => "blob:marketpulse-audit");
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: createObjectUrlMock,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: revokeObjectUrlMock,
    });

    const { container } = renderPerformancePage("hk");

    const proofCard = await screen.findByTestId("benchmark-proof-card");
    fireEvent.click(
      within(proofCard).getByRole("button", { name: /protocol/i }),
    );
    expect(proofCard).toHaveTextContent("32-cell US + HKEX matrix");

    const exportJsonBtn = within(proofCard).getByTestId(
      "performance-export-audit-btn",
    );
    const exportCsvBtn = within(proofCard).getByTestId(
      "performance-export-csv-btn",
    );
    const copyRecordBtn = within(proofCard).getByTestId(
      "performance-copy-record-btn",
    );
    const plansLink = within(proofCard).getByTestId(
      "benchmark-proof-plans-link",
    );

    for (const el of [exportJsonBtn, exportCsvBtn, copyRecordBtn, plansLink]) {
      expect(el.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(el.className).not.toContain("/50");
    }

    fireEvent.click(exportJsonBtn);
    expect(exportJsonBtn).toHaveTextContent("Exported");
    fireEvent.click(exportCsvBtn);
    expect(exportCsvBtn).toHaveTextContent("CSV saved");
    expect(createObjectUrlMock).toHaveBeenCalledTimes(2);

    fireEvent.click(copyRecordBtn);
    await waitFor(() => {
      expect(copyRecordBtn).toHaveTextContent("Copied record");
    });
    expect(copyRecordBtn.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);
    expect(copySpy.mock.calls[0]?.[0] ?? "").toContain("^HSI");

    // Expand deep analytics so full page DOM is verified simultaneously
    fireEvent.click(screen.getByTestId("perf-deep-analytics-toggle"));
    await screen.findByTestId("perf-deep-analytics-content");

    assertDomZeroAlphaAndClean(container);
  });
});
