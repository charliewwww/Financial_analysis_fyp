/**
 * Cycle 237 — Track 237A (`339th` Vitest Suite, EXACTLY `20` tests):
 * Observability CSV Formula-Injection / Allowlist / `error_breakdown` Backend
 * Contract & Zero-Any-Alpha Solid Editorial Craft across `SectorPulse`,
 * `AccuracyStats`, `PipelineTrustBar`, and `WatchlistRiskGuard`
 * (`NVDA`, `MSFT`, `0700.HK`, `1299.HK`, `0005.HK`).
 *
 * - Block 1 — Source-Level Zero-Any-Alpha Fortress & Backend `observability.py` Contracts (5 tests):
 *   1. Enforces strictly `0` `/NN` alpha tokens (standard, semantic, OR bracketed
 *      `[var(--al-...)]/NN`), `0` `color-mix(`, `0` `rgba(`/ `hsla(`, `0` `.al-glass`,
 *      `0` `backdrop-blur`, and `0` `backdrop-filter` across ALL 4 owned components,
 *      with non-vacuous positive & negative scanner fixtures.
 *   2. Verifies crisp solid editorial replacement tokens (`border-[var(--al-outline)]`,
 *      `border-[var(--al-gold)]`, `hover:border-[var(--al-gold)]`,
 *      `focus-visible:ring-[var(--al-gold)]`, `ring-[var(--al-gold)]`, `bg-[#fef9eb]`,
 *      `dark:bg-[#241d0c]`) and preserved `data-testid` anchors across all 4 files.
 *   3. Enforces 11-layer CI hygiene (`0` private host paths, `0` personal handles,
 *      `0` duplicate checkmarks, `tabular-nums`, `min-w-0`, `max-w-full`, `print:hidden`).
 *   4. Asserts `backend/app/api/routes/observability.py` enforces `_ALLOWED_CSV_TABLES`,
 *      `_sanitize_csv_cell`, `Cache-Control: no-store`, and `error_breakdown` on `/summary`.
 *   5. Verifies `backend/tests/test_observability_csv_and_errors.py` covers all 5 required
 *      backend observability CSV & `error_breakdown` tests.
 *
 * - Block 2 — `SectorPulse` & `SectorPulseCard` Behavioral RTL & Solid Craft (4 tests):
 *   6. Renders US (`NVDA`, `AVGO`, `INTC`) sectors, verifies solid sort pills (`Default`,
 *      `1W Perf`, `Breadth %`), mover links (`hover:border-[var(--al-gold)]`), & Compare pill.
 *   7. Renders HKEX (`0700.HK`, `1299.HK`, `0005.HK`) sectors with canonical `In Book` badge,
 *      `★` pinned badge, `My Book` scope filter, & 1W/Breadth sort reordering.
 *   8. Copies sector rotation Markdown brief via `Copy Pulse` with solid focus-visible ring,
 *      `Copied Pulse` feedback, & zero `$` / balance leaks.
 *   9. Verifies `SectorPulseCard` emerald/gold/crimson breadth tones & zero-constituent
 *      fallback with full DOM zero-alpha & zero-nested audit.
 *
 * - Block 3 — `AccuracyStatsDisplay` Behavioral RTL & Solid Craft (3 tests):
 *  10. Renders calibration grade badges (`A`/`B`/`C`/`D`/`Pending`), `Early sample`,
 *      `scored_rate_pct`, & `directional_share_pct` pills with zero-alpha DOM hygiene.
 *  11. Switches 3-lens signal-type sort (`Default` / `Accuracy %` / `Volume`) verifying solid
 *      Light/Dark brushed-gold active pills & `hover:border-[var(--al-gold)]` inactive pills.
 *  12. Copies sorted Markdown accuracy brief via `Copy Stats` & transitions to `Copied`.
 *
 * - Block 4 — `PipelineTrustBar` Behavioral RTL & Solid Craft (4 tests):
 *  13. Renders healthy US & HKEX (`market="hk"`) `PipelineTrustBar` with solid `Telemetry →`
 *      link (`hover:border-[var(--al-gold)]`, zero `/55`), excess alpha badge, & DOM audit.
 *  14. Expands multi-error breakdown drawer (`0700.HK`, `NVDA`), verifies `Settings →` &
 *      `Telemetry →` links, and triggers `Retry Failed` with `Retried` feedback.
 *  15. Classifies retry failures (`Engine offline` with `Settings →`, `429 Rate limit`) and
 *      executes 1-click engine health refresh with zero-alpha DOM hygiene.
 *  16. Renders `Engine Offline` banner & `compact` mode (`showTelemetryLink` default & override)
 *      passing zero-alpha & zero-nested DOM audit.
 *
 * - Block 5 — `WatchlistRiskGuard` Behavioral RTL & Solid Craft (4 tests):
 *  17. Renders dual-market US (`NVDA`, `MSFT`) & HKEX (`0700.HK`, `1299.HK`) watchlist rows,
 *      toggles `In Book` scope with solid `ring-1 ring-[var(--al-gold)]` (zero `/70`), & audits DOM.
 *  18. Opens 4-pillar `Health Score` breakdown drawer, adjusts risk/trade & heat ceiling pills,
 *      and clicks `Cut to 0.5%/trade` when overnight heat exceeds ceiling.
 *  19. Renders live defensive `Risk-Off` macro regime pill with `Sectors →` link, `Set 0.5%`
 *      button, interactive sector filter chip, & `Compare` link.
 *  20. Verifies privacy-safe `Copy Risk Brief`, `Save Note` notebook persistence, & `Ask Chat
 *      on Risk` Evidence Chat dispatch with zero `$` / `HK$` leaks and full DOM audit.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccuracyStatsDisplay } from "@/components/AccuracyStats";
import {
  PipelineTrustBar,
  type PipelineTrustBarProps,
} from "@/components/PipelineTrustBar";
import { SectorPulse, SectorPulseCard } from "@/components/SectorPulse";
import {
  clearGuardRegimeCache,
  WatchlistRiskGuard,
  type WatchlistRiskRow,
} from "@/components/WatchlistRiskGuard";
import * as api from "@/lib/api";
import type { MarketSectorsResponse, SectorRead } from "@/lib/api";
import * as chatEvents from "@/lib/chat-events";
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
  PipelineHealthResponse,
  PipelineTrustSummary,
} from "@/types/api";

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
    fetchMarketSectors: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchMarketRegime: vi.fn(),
  };
});

// ── File Paths & 11-Layer Zero-Any-Alpha Scanners ────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const SECTOR_PULSE_PATH = path.join(SRC_ROOT, "components", "SectorPulse.tsx");
const ACCURACY_STATS_PATH = path.join(
  SRC_ROOT,
  "components",
  "AccuracyStats.tsx",
);
const PIPELINE_TRUST_PATH = path.join(
  SRC_ROOT,
  "components",
  "PipelineTrustBar.tsx",
);
const WATCHLIST_GUARD_PATH = path.join(
  SRC_ROOT,
  "components",
  "WatchlistRiskGuard.tsx",
);
const BACKEND_OBS_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "observability.py",
);
const BACKEND_OBS_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_observability_csv_and_errors.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "observability-csv-and-sector-trust-zero-alpha.test.tsx",
);

const ALL_FOUR_COMPONENT_PATHS = [
  SECTOR_PULSE_PATH,
  ACCURACY_STATS_PATH,
  PIPELINE_TRUST_PATH,
  WATCHLIST_GUARD_PATH,
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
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

function assertZeroAlphaDomHygiene(root: HTMLElement): void {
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
    if (matches.length > 0) {
      throw new Error(
        `Unexpected alpha token(s) ${matches.join(", ")} on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Dual-Market Fixtures ──────────────────────────────────────────────

function makeSector(overrides: Partial<SectorRead> = {}): SectorRead {
  return {
    id: "ai-semis",
    name: "AI & Semiconductors",
    instrument: {
      ticker: "SMH",
      name: "VanEck Semiconductor ETF",
      price: 254.8,
      change_1w_pct: 3.45,
      change_1m_pct: 8.12,
    },
    cap_weighted_change_1w_pct: 4.18,
    breadth: { advancers: 8, decliners: 2, total: 10 },
    constituent_count: 10,
    top_movers: [
      { ticker: "NVDA", price: 196.4, change_1w_pct: 6.25, market_cap: 3_200e9 },
      { ticker: "AVGO", price: 221.1, change_1w_pct: 4.1, market_cap: 1_040e9 },
    ],
    bottom_movers: [
      { ticker: "INTC", price: 21.5, change_1w_pct: -4.8, market_cap: 92e9 },
    ],
    ...overrides,
  };
}

function makeUsSectorsResponse(): MarketSectorsResponse {
  return {
    market: { id: "us", name: "United States", currency: "USD" },
    sectors: [
      makeSector({
        id: "energy",
        name: "Energy",
        instrument: {
          ticker: "XLE",
          name: "Energy Select SPDR",
          price: 92.4,
          change_1w_pct: -1.15,
          change_1m_pct: -2.4,
        },
        cap_weighted_change_1w_pct: -1.25,
        breadth: { advancers: 3, decliners: 7, total: 10 },
        top_movers: [
          { ticker: "XOM", price: 118.2, change_1w_pct: 0.9, market_cap: 510e9 },
        ],
        bottom_movers: [
          { ticker: "SLB", price: 42.1, change_1w_pct: -3.6, market_cap: 61e9 },
        ],
      }),
      makeSector(),
    ],
  };
}

function makeHkSectorsResponse(): MarketSectorsResponse {
  return {
    market: { id: "hk", name: "Hong Kong", currency: "HKD" },
    sectors: [
      makeSector({
        id: "hk-tech",
        name: "HK Internet & Tech",
        instrument: {
          ticker: "3033.HK",
          name: "CSOP Hang Seng Tech ETF",
          price: 4.82,
          change_1w_pct: 2.8,
          change_1m_pct: 6.1,
        },
        cap_weighted_change_1w_pct: 3.1,
        breadth: { advancers: 7, decliners: 3, total: 10 },
        top_movers: [
          {
            ticker: "0700.HK",
            price: 420.0,
            change_1w_pct: 4.5,
            market_cap: 3_900e9,
          },
        ],
        bottom_movers: [
          {
            ticker: "9988.HK",
            price: 88.2,
            change_1w_pct: -1.8,
            market_cap: 1_700e9,
          },
        ],
      }),
      makeSector({
        id: "hk-financials",
        name: "HK Financials & Insurance",
        instrument: {
          ticker: "2800.HK",
          name: "Tracker Fund of Hong Kong",
          price: 21.4,
          change_1w_pct: 1.1,
          change_1m_pct: 2.9,
        },
        cap_weighted_change_1w_pct: 1.4,
        breadth: { advancers: 5, decliners: 5, total: 10 },
        top_movers: [
          {
            ticker: "0005.HK",
            price: 76.0,
            change_1w_pct: 2.2,
            market_cap: 1_400e9,
          },
        ],
        bottom_movers: [
          {
            ticker: "1299.HK",
            price: 68.0,
            change_1w_pct: -2.1,
            market_cap: 760e9,
          },
        ],
      }),
    ],
  };
}

function makeAccuracyStats(
  overrides: Partial<AccuracyStats> = {},
): AccuracyStats {
  return {
    total: 40,
    checked: 32,
    unchecked: 8,
    direction_correct: 24,
    direction_incorrect: 8,
    direction_accuracy_pct: 75.0,
    avg_absolute_error_pct: 1.84,
    scored_rate_pct: 80.0,
    directional_share_pct: 85.0,
    by_signal_type: {
      macro: { total: 16, correct: 10, accuracy_pct: 62.5 },
      technical: { total: 6, correct: 5, accuracy_pct: 83.3 },
      earnings: { total: 10, correct: 9, accuracy_pct: 90.0 },
    },
    ...overrides,
  };
}

function makeTrustSummary(
  overrides: Partial<PipelineTrustSummary> = {},
): PipelineTrustSummary {
  return {
    judgement_rate_pct: 95,
    judged_runs: 19,
    completed_runs: 20,
    directional_rate_pct: 80,
    directional_cards: 16,
    total_cards: 20,
    reliability_pct: 100,
    terminal_runs: 20,
    failed_runs: 0,
    active_runs: 0,
    accuracy_pct: 75.5,
    accuracy_correct: 9,
    accuracy_scored: 12,
    accuracy_pending: 4,
    avg_excess_return_pct: 2.4,
    top_failures: [],
    recent_failed_run_ids: [],
    recent_failed_tickers: [],
    provider_name: "ollama",
    provider_model: "qwen3.5:9b",
    ...overrides,
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 18,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

const DUAL_MARKET_GUARD_ROWS: WatchlistRiskRow[] = [
  {
    ticker: "NVDA",
    sector: "Technology",
    signal: "BULLISH",
    evidencePct: 92,
    conviction: 5,
  },
  {
    ticker: "MSFT",
    sector: "Technology",
    signal: "BULLISH",
    evidencePct: 86,
    conviction: 4,
  },
  {
    ticker: "0700.HK",
    sector: "Communication Services",
    signal: "BULLISH",
    evidencePct: 84,
    conviction: 4,
  },
  {
    ticker: "1299.HK",
    sector: "Financials",
    signal: "BEARISH",
    evidencePct: 78,
    conviction: 3,
  },
  {
    ticker: "0005.HK",
    sector: "Financials",
    signal: "BULLISH",
    evidencePct: 80,
    conviction: 4,
  },
  {
    ticker: "LLY",
    sector: "Healthcare",
    signal: "BULLISH",
    evidencePct: 88,
    conviction: 5,
  },
];

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
    ),
  };
}

function renderTrustBar(props: PipelineTrustBarProps = {}) {
  return renderWithQueryClient(<PipelineTrustBar {...props} />);
}

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearGuardRegimeCache();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();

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
  vi.mocked(api.fetchMarketSectors).mockResolvedValue(makeUsSectorsResponse());
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 2,
    skipped_count: 0,
    runs: [
      { run_id: "run-err-1", ticker: "0700.HK", agent_id: 1, agent_name: "Desk" },
      { run_id: "run-err-2", ticker: "NVDA", agent_id: 1, agent_name: "Desk" },
    ],
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    as_of: "2026-12-25T19:00:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    regime_note: "Calm volatility backdrop.",
    vix_level: 14.2,
    indices: [],
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearGuardRegimeCache();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Any-Alpha Fortress & Backend Contracts (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Any-Alpha Fortress & Backend Contracts (5 tests)", () => {
  it("1. enforces strictly 0 /NN alpha tokens (standard, semantic, & bracketed CSS-var), 0 rgba/hsla, 0 .al-glass, 0 backdrop-blur, and 0 color-mix( across all 4 owned components", () => {
    // Non-vacuous positive & negative scanner fixtures
    const dirtySample = [
      "focus-visible:ring-[var(--al-gold)]/60",
      "hover:border-[var(--al-gold)]/60",
      "hover:border-[var(--al-gold)]/55",
      "ring-[var(--al-gold)]/70",
      "border-emerald-500/35",
      "bg-slate-900/80",
    ].join(" ");
    expect(scanAllAlphaTokens(dirtySample)).toHaveLength(6);

    const cleanSample =
      "border-[var(--al-outline)] border-[var(--al-gold)] hover:border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)] ring-1 ring-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]";
    expect(scanAllAlphaTokens(cleanSample)).toEqual([]);

    for (const filePath of ALL_FOUR_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripCommentsPreserveLines(raw);
      const name = path.basename(filePath);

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

  it("2. verifies crisp solid editorial tokens and preserved core data-testid hooks across all 4 owned components", () => {
    const sectorPulse = fs.readFileSync(SECTOR_PULSE_PATH, "utf8");
    const accuracyStats = fs.readFileSync(ACCURACY_STATS_PATH, "utf8");
    const trustBar = fs.readFileSync(PIPELINE_TRUST_PATH, "utf8");
    const riskGuard = fs.readFileSync(WATCHLIST_GUARD_PATH, "utf8");

    expect(sectorPulse).toContain("hover:border-[var(--al-gold)]");
    expect(sectorPulse).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(sectorPulse).toContain('data-testid="sector-pulse-toolbar"');
    expect(sectorPulse).toContain('data-testid="sector-pulse-copy-btn"');

    expect(accuracyStats).toContain("hover:border-[var(--al-gold)]");
    expect(accuracyStats).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(accuracyStats).toContain('data-testid="accuracy-type-sort-bar"');
    expect(accuracyStats).toContain('data-testid="accuracy-stats-copy-btn"');

    expect(trustBar).toContain("hover:border-[var(--al-gold)]");
    expect(trustBar).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(trustBar).toContain('data-testid="pipeline-trust-bar"');
    expect(trustBar).toContain('data-testid="pipeline-trust-telemetry-link"');

    expect(riskGuard).toContain('ring-1 ring-[var(--al-gold)]"');
    expect(riskGuard).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(riskGuard).toContain('data-testid="watchlist-risk-guard"');
    expect(riskGuard).toContain('data-testid="risk-guard-in-book-pill"');
  });

  it("3. enforces 0 private host paths, 0 personal handles, 0 double checkmarks, tabular-nums, mobile wrap safety, and print:hidden", () => {
    for (const filePath of [...ALL_FOUR_COMPONENT_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name}: Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name}: Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name}: Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw, `${name}: Handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name}: Double check`).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    for (const filePath of ALL_FOUR_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name}: tabular-nums`).toContain("tabular-nums");
      expect(raw, `${name}: min-w-0`).toContain("min-w-0");
      expect(raw, `${name}: max-w-full`).toContain("max-w-full");
      expect(raw, `${name}: print:hidden`).toContain("print:hidden");
      for (const goldToken of GOLD_ACTIVE_CLASSES) {
        expect(raw, `${name}: ${goldToken}`).toContain(goldToken);
      }
    }
  });

  it("4. verifies backend observability.py enforces _ALLOWED_CSV_TABLES, _sanitize_csv_cell, Cache-Control: no-store, and error_breakdown", () => {
    const backendSrc = fs.readFileSync(BACKEND_OBS_ROUTE_PATH, "utf8");

    expect(backendSrc).toContain("_ALLOWED_CSV_TABLES");
    expect(backendSrc).toContain('"run_stage_metrics"');
    expect(backendSrc).toContain('"run_stats"');
    expect(backendSrc).toContain("if table not in _ALLOWED_CSV_TABLES:");
    expect(backendSrc).toContain("raise ValueError");

    expect(backendSrc).toContain("def _sanitize_csv_cell(");
    expect(backendSrc).toContain('("=", "+", "-", "@", "\\t", "\\r")');
    expect(backendSrc).toContain("isinstance(value, str)");
    expect(backendSrc).toContain("_sanitize_csv_cell(row[key])");

    expect(backendSrc).toContain('"Cache-Control": "no-store"');
    expect(backendSrc).toContain('"Content-Disposition"');

    expect(backendSrc).toContain('"error_breakdown": error_breakdown');
    expect(backendSrc).toContain(
      "WHERE COALESCE(error_class, '') != '' OR outcome = 'error'",
    );
    expect(backendSrc).toContain("ORDER BY count DESC, error_class ASC");
  });

  it("5. verifies backend pytest suite test_observability_csv_and_errors.py defines exactly 5 contract tests covering CSV sanitization, allowlist, headers, and error_breakdown", () => {
    const testSrc = fs.readFileSync(BACKEND_OBS_TEST_PATH, "utf8");
    const testDefs = testSrc.match(/^\s*(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(testSrc).toContain("_sanitize_csv_cell");
    expect(testSrc).toContain("/api/v1/observability/stage-metrics.csv");
    expect(testSrc).toContain("/api/v1/observability/run-stats.csv");
    expect(testSrc).toContain("_ALLOWED_CSV_TABLES");
    expect(testSrc).toContain("error_breakdown");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — SectorPulse & SectorPulseCard Behavioral RTL & Solid Craft (4)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SectorPulse & SectorPulseCard Behavioral RTL & Solid Craft (4 tests)", () => {
  it("6. renders US (NVDA, AVGO, INTC) sectors with solid sort pills, mover hover gold borders, Compare link, and zero-alpha DOM audit", async () => {
    const { container } = renderWithQueryClient(
      <MarketProvider>
        <SectorPulse />
      </MarketProvider>,
    );

    await screen.findByTestId("sector-pulse-grid");

    const defaultBtn = screen.getByTestId("sector-pulse-sort-default");
    const perfBtn = screen.getByTestId("sector-pulse-sort-perf_1w");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(defaultBtn.className).toContain(cls);
    }
    expect(perfBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(perfBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(perfBtn.className).not.toContain("/60");

    const nvdaMover = screen.getByTestId("sector-pulse-mover-NVDA");
    expect(nvdaMover).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaMover.className).toContain("hover:border-[var(--al-gold)]");
    expect(nvdaMover.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const compareLink = screen.getByTestId("sector-pulse-compare-ai-semis");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=INTC",
    );
    expect(compareLink.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertZeroAlphaDomHygiene(container);
  });

  it("7. renders HKEX (0700.HK, 1299.HK, 0005.HK) flow with canonical In Book & pinned badges, My Book filter, and 1W Perf sort", async () => {
    window.localStorage.setItem("marketpulse.market", "hk");
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 390,
      currency: "HKD",
    });
    togglePinnedTicker("0700.HK");
    vi.mocked(api.fetchMarketSectors).mockResolvedValue(makeHkSectorsResponse());

    const { container } = renderWithQueryClient(
      <MarketProvider>
        <SectorPulse />
      </MarketProvider>,
    );

    await screen.findByTestId("sector-pulse-card-hk-tech");

    expect(screen.getByTestId("sector-pulse-in-book-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("sector-pulse-pinned-0700.HK")).toBeInTheDocument();

    const bookFilterBtn = screen.getByTestId("sector-pulse-book-filter");
    expect(bookFilterBtn).toHaveTextContent("My Book (1)");
    fireEvent.click(bookFilterBtn);
    expect(bookFilterBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("sector-pulse-count")).toHaveTextContent(
      "Showing 1 of 2 sectors",
    );
    expect(
      screen.queryByTestId("sector-pulse-card-hk-financials"),
    ).not.toBeInTheDocument();

    // Unfilter and verify Breadth % sort
    fireEvent.click(bookFilterBtn);
    fireEvent.click(screen.getByTestId("sector-pulse-sort-breadth"));
    const cards = within(screen.getByTestId("sector-pulse-grid")).getAllByRole(
      "article",
    );
    expect(cards[0]).toHaveAttribute("data-testid", "sector-pulse-card-hk-tech");

    assertZeroAlphaDomHygiene(container);
  });

  it("8. copies sector rotation Markdown brief via Copy Pulse with solid hover/ring tokens and zero $ currency leaks", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = renderWithQueryClient(
      <MarketProvider>
        <SectorPulse />
      </MarketProvider>,
    );

    const copyBtn = await screen.findByTestId("sector-pulse-copy-btn");
    expect(copyBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(copyBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(copyBtn.className).not.toContain("/60");

    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn).toHaveTextContent("Copied Pulse");
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("# MarketPulse Sector Rotation Brief");
    expect(md).toContain("AI & Semiconductors");
    expect(md).not.toMatch(/(?:HK|US)?\$\s*\d/);

    assertZeroAlphaDomHygiene(container);
  });

  it("9. renders SectorPulseCard emerald, gold, crimson breadth tones and zero-constituent fallback with zero-alpha DOM hygiene", () => {
    const { container } = render(
      <div>
        <SectorPulseCard
          sector={makeSector({
            id: "s-em",
            breadth: { advancers: 8, decliners: 2, total: 10 },
          })}
        />
        <SectorPulseCard
          sector={makeSector({
            id: "s-au",
            breadth: { advancers: 5, decliners: 5, total: 10 },
          })}
        />
        <SectorPulseCard
          sector={makeSector({
            id: "s-cr",
            breadth: { advancers: 2, decliners: 8, total: 10 },
          })}
        />
        <SectorPulseCard
          sector={makeSector({
            id: "s-zero",
            breadth: { advancers: 0, decliners: 0, total: 0 },
            top_movers: [],
            bottom_movers: [],
          })}
        />
      </div>,
    );

    expect(screen.getByTestId("sector-pulse-breadth-bar-s-em")).toHaveAttribute(
      "data-breadth-tone",
      "emerald",
    );
    expect(screen.getByTestId("sector-pulse-breadth-bar-s-au")).toHaveAttribute(
      "data-breadth-tone",
      "gold",
    );
    expect(screen.getByTestId("sector-pulse-breadth-bar-s-cr")).toHaveAttribute(
      "data-breadth-tone",
      "crimson",
    );
    expect(
      screen.queryByTestId("sector-pulse-breadth-bar-s-zero"),
    ).not.toBeInTheDocument();

    assertZeroAlphaDomHygiene(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — AccuracyStatsDisplay Behavioral RTL & Solid Craft (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — AccuracyStatsDisplay Behavioral RTL & Solid Craft (3 tests)", () => {
  it("10. renders Grade A/B/C/D/Pending pills, Early sample, scored_rate_pct, and directional_share_pct badges with zero-alpha DOM hygiene", () => {
    const cases: Array<{
      stats: AccuracyStats;
      grade: string;
      early: boolean;
    }> = [
      {
        stats: makeAccuracyStats({ checked: 32, direction_accuracy_pct: 78.0 }),
        grade: "A",
        early: false,
      },
      {
        stats: makeAccuracyStats({ checked: 14, direction_accuracy_pct: 64.0 }),
        grade: "B",
        early: true,
      },
      {
        stats: makeAccuracyStats({ checked: 30, direction_accuracy_pct: 52.0 }),
        grade: "C",
        early: false,
      },
      {
        stats: makeAccuracyStats({ checked: 30, direction_accuracy_pct: 41.0 }),
        grade: "D",
        early: false,
      },
      {
        stats: makeAccuracyStats({ checked: 0, direction_accuracy_pct: null }),
        grade: "Pending",
        early: false,
      },
    ];

    for (const c of cases) {
      const { container, unmount } = render(
        <AccuracyStatsDisplay stats={c.stats} />,
      );
      expect(screen.getByTestId("accuracy-stats-grade-pill")).toHaveAttribute(
        "data-grade",
        c.grade,
      );
      expect(
        screen.queryByTestId("accuracy-stats-early-sample-pill") !== null,
      ).toBe(c.early);
      expect(screen.getByTestId("accuracy-scored-rate-pill")).toHaveTextContent(
        "80.0% scored",
      );
      expect(
        screen.getByTestId("accuracy-directional-share-pill"),
      ).toHaveTextContent("85.0% directional");
      assertZeroAlphaDomHygiene(container);
      unmount();
    }
  });

  it("11. switches 3-lens signal-type sort with solid Light/Dark active brushed-gold pills and solid inactive hover:border-[var(--al-gold)]", () => {
    const { container } = render(
      <AccuracyStatsDisplay stats={makeAccuracyStats()} />,
    );

    const defaultBtn = screen.getByTestId("accuracy-type-sort-default");
    const accBtn = screen.getByTestId("accuracy-type-sort-accuracy");
    const totalBtn = screen.getByTestId("accuracy-type-sort-total");

    expect(accBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(accBtn.className).not.toContain("/60");

    const getOrder = () =>
      within(screen.getByTestId("accuracy-stats-by-type-card"))
        .getAllByRole("row")
        .slice(1)
        .map((r) => r.querySelector("td")?.textContent?.trim() ?? "");

    expect(getOrder()).toEqual(["macro", "technical", "earnings"]);

    fireEvent.click(accBtn);
    expect(getOrder()).toEqual(["earnings", "technical", "macro"]);
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(accBtn.className).toContain(cls);
    }
    expect(defaultBtn.className).toContain("hover:border-[var(--al-gold)]");

    fireEvent.click(totalBtn);
    expect(getOrder()).toEqual(["macro", "earnings", "technical"]);

    assertZeroAlphaDomHygiene(container);
  });

  it("12. copies sorted accuracy Markdown summary via Copy Stats button and transitions to Copied state", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = render(
      <AccuracyStatsDisplay stats={makeAccuracyStats()} />,
    );

    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn).toHaveTextContent("Copied");
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("# MarketPulse Prediction Accuracy Summary");
    const earningsIdx = md.indexOf("| earnings |");
    const technicalIdx = md.indexOf("| technical |");
    const macroIdx = md.indexOf("| macro |");
    expect(earningsIdx).toBeGreaterThan(-1);
    expect(earningsIdx).toBeLessThan(technicalIdx);
    expect(technicalIdx).toBeLessThan(macroIdx);

    assertZeroAlphaDomHygiene(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — PipelineTrustBar Behavioral RTL & Solid Craft (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — PipelineTrustBar Behavioral RTL & Solid Craft (4 tests)", () => {
  it("13. renders healthy HKEX PipelineTrustBar with solid Telemetry link (hover:border-[var(--al-gold)], zero /55), excess alpha badge, and DOM audit", async () => {
    const { container } = renderTrustBar({ market: "hk" });

    const bar = await screen.findByTestId("pipeline-trust-bar");
    expect(api.fetchPipelineTrust).toHaveBeenCalledWith("hk");
    expect(screen.getByTestId("pipeline-engine-status")).toHaveTextContent(
      "Engine Ready",
    );
    expect(screen.getByTestId("pipeline-engine-provider")).toHaveTextContent(
      "· Ollama",
    );
    expect(screen.getByTestId("trust-kpi-accuracy-excess")).toHaveTextContent(
      "+2.4% α",
    );

    const telemetryLink = screen.getByTestId("pipeline-trust-telemetry-link");
    expect(telemetryLink).toHaveAttribute("href", "/observability");
    expect(telemetryLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(telemetryLink.className).not.toContain("/55");
    expect(bar).toBeInTheDocument();

    assertZeroAlphaDomHygiene(container);
  });

  it("14. expands multi-error breakdown drawer for US & HKEX failed tickers (0700.HK, NVDA) and triggers Retry Failed", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        reliability_pct: 80,
        recent_failed_run_ids: ["run-err-1", "run-err-2"],
        recent_failed_tickers: ["0700.HK", "NVDA"],
        top_failures: [
          {
            category: "timeout",
            label: "Provider Timeout",
            count: 2,
            hint: "Switch to a faster model in Settings.",
          },
          {
            category: "rate_limit",
            label: "Upstream 429",
            count: 1,
            hint: "Wait 30s before retrying.",
          },
        ],
      }),
    );

    const { container } = renderTrustBar();

    const toggleBtn = await screen.findByTestId(
      "pipeline-trust-error-breakdown-toggle",
    );
    expect(toggleBtn).toHaveTextContent("+1 more");
    fireEvent.click(toggleBtn);

    const list = screen.getByTestId("pipeline-trust-error-breakdown-list");
    expect(list).toHaveTextContent("Provider Timeout");
    expect(list).toHaveTextContent("Upstream 429");
    expect(screen.getByTestId("pipeline-trust-failed-tickers")).toHaveTextContent(
      "0700.HK, NVDA",
    );
    expect(
      screen.getByTestId("pipeline-trust-breakdown-settings-link"),
    ).toHaveAttribute("href", "/settings");
    expect(
      screen.getByTestId("pipeline-trust-breakdown-telemetry-link"),
    ).toHaveAttribute("href", "/observability");

    const retryBtn = screen.getByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 2");
    });

    assertZeroAlphaDomHygiene(container);
  });

  it("15. classifies retry failure errors (Engine offline -> Settings link) and refreshes engine health cleanly", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 1,
        recent_failed_run_ids: ["run-fail-9"],
      }),
    );
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("503 Service Unavailable: Ollama ECONNREFUSED"),
    );

    const { container } = renderTrustBar();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);

    const alertEl = await screen.findByTestId("pipeline-trust-retry-error");
    expect(alertEl).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );
    expect(
      screen.getByTestId("pipeline-trust-retry-settings-link"),
    ).toHaveAttribute("href", "/settings");

    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ provider: "openrouter", model: "deepseek-r1" }),
    );
    fireEvent.click(screen.getByTestId("pipeline-health-refresh-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("pipeline-engine-provider")).toHaveTextContent(
        "· OpenRouter",
      );
    });

    assertZeroAlphaDomHygiene(container);
  });

  it("16. renders Engine Offline status banner and respects compact showTelemetryLink default & explicit override", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        hint: "Start Ollama daemon on port 11434",
      }),
    );

    const { container, unmount } = renderTrustBar({ compact: true });

    const offlineStatus = await screen.findByTestId("pipeline-engine-status");
    expect(offlineStatus).toHaveAttribute("data-engine-ok", "false");
    expect(offlineStatus).toHaveTextContent("Engine Offline");
    expect(
      screen.queryByTestId("pipeline-trust-telemetry-link"),
    ).not.toBeInTheDocument();
    assertZeroAlphaDomHygiene(container);
    unmount();

    const second = renderTrustBar({ compact: true, showTelemetryLink: true });
    await screen.findByTestId("pipeline-trust-bar");
    expect(
      screen.getByTestId("pipeline-trust-telemetry-link"),
    ).toHaveAttribute("href", "/observability");
    assertZeroAlphaDomHygiene(second.container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 5 — WatchlistRiskGuard Behavioral RTL & Solid Craft (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 5 — WatchlistRiskGuard Behavioral RTL & Solid Craft (4 tests)", () => {
  it("17. toggles In Book scope with canonical HKEX matching (700.HK <-> 0700.HK) and solid ring-1 ring-[var(--al-gold)] (zero /70)", async () => {
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 390,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "1299.HK",
      shares: 400,
      avgCost: 70,
      currency: "HKD",
    });

    const { container } = render(
      <WatchlistRiskGuard
        rows={DUAL_MARKET_GUARD_ROWS}
        scopeLabel="Global Watchlist"
      />,
    );

    await screen.findByTestId("risk-guard-regime-pill");

    const inBookPill = screen.getByTestId("risk-guard-in-book-pill");
    expect(inBookPill).toHaveTextContent("In Book 2/6");
    expect(inBookPill).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(inBookPill);

    expect(inBookPill).toHaveAttribute("aria-pressed", "true");
    expect(inBookPill).toHaveAttribute("data-scoped", "in-book");
    expect(inBookPill.className).toContain("ring-1");
    expect(inBookPill.className).toContain("ring-[var(--al-gold)]");
    expect(inBookPill.className).not.toContain("/70");
    expect(screen.getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 2 names (Global Watchlist · In Book)",
    );

    assertZeroAlphaDomHygiene(container);
  });

  it("18. opens 4-pillar Health Score breakdown drawer, adjusts risk/trade & ceiling controls, and recovers via Cut to 0.5%/trade", async () => {
    const { container } = render(
      <WatchlistRiskGuard
        rows={DUAL_MARKET_GUARD_ROWS}
        scopeLabel="US + HKEX Book"
      />,
    );

    await screen.findByTestId("risk-guard-regime-pill");

    // 6 active directional setups * 1% = 6% > 5% ceiling -> elevated
    expect(screen.getByTestId("watchlist-heat-budget")).toHaveAttribute(
      "data-heat-status",
      "elevated",
    );

    const scorePill = screen.getByTestId("risk-guard-score-pill");
    fireEvent.click(scorePill);
    const drawer = screen.getByTestId("risk-guard-health-drawer");
    expect(within(drawer).getByTestId("risk-guard-pillar-sector")).toBeInTheDocument();
    expect(within(drawer).getByTestId("risk-guard-pillar-crowding")).toBeInTheDocument();
    expect(within(drawer).getByTestId("risk-guard-pillar-evidence")).toBeInTheDocument();
    expect(within(drawer).getByTestId("risk-guard-pillar-heat")).toHaveAttribute(
      "data-status",
      "risk",
    );

    // 1-click recovery cuts risk/trade to 0.5% -> 6 * 0.5% = 3% <= 5% safe
    fireEvent.click(screen.getByTestId("risk-guard-fit-ceiling-btn"));
    expect(screen.getByTestId("watchlist-heat-budget")).toHaveAttribute(
      "data-heat-status",
      "safe",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "6 × 0.5% = 3% total risk",
    );

    // Tune ceiling to 8%
    fireEvent.click(screen.getByTestId("heat-ceiling-pct-8"));
    expect(screen.getByTestId("heat-ceiling-pct-8")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    assertZeroAlphaDomHygiene(container);
  });

  it("19. renders defensive Risk-Off macro regime pill with Sectors link, Set 0.5% action, sector filter callback, and Compare link", async () => {
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-25T19:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "Elevated volatility regime.",
      vix_level: 29.4,
      indices: [],
    });

    const onSelectSector = vi.fn();
    const { container } = render(
      <WatchlistRiskGuard
        rows={DUAL_MARKET_GUARD_ROWS}
        activeSector="Technology"
        onSelectSector={onSelectSector}
        scopeLabel="Dual Market"
      />,
    );

    const regimePill = await screen.findByTestId("risk-guard-regime-pill");
    expect(regimePill).toHaveAttribute("data-regime", "risk_off");
    expect(regimePill).toHaveTextContent(
      "Risk-Off · VIX 29.4 — consider 0.5% risk/trade",
    );
    expect(
      screen.getByTestId("risk-guard-regime-sectors-link"),
    ).toHaveAttribute("href", "/sectors");

    const defensiveBtn = screen.getByTestId("risk-guard-defensive-btn");
    fireEvent.click(defensiveBtn);
    expect(screen.getByTestId("heat-risk-pct-0.5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: /Technology/i }));
    expect(onSelectSector).toHaveBeenCalledWith("Technology");

    expect(screen.getByTestId("risk-guard-compare-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=1299.HK",
    );

    assertZeroAlphaDomHygiene(container);
  });

  it("20. dispatches privacy-safe Copy Risk Brief, Save Note persistence, and Ask Chat on Risk with zero $ / HK$ leaks", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const chatSpy = vi
      .spyOn(chatEvents, "openEvidenceChat")
      .mockImplementation(() => {});

    const { container } = render(
      <WatchlistRiskGuard
        rows={DUAL_MARKET_GUARD_ROWS}
        scopeLabel="Desk Watchlist"
      />,
    );

    await screen.findByTestId("risk-guard-regime-pill");

    // 1. Copy Risk Brief
    const copyBtn = screen.getByTestId("risk-guard-copy-brief-btn");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied brief");
    });
    const briefMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(briefMd).toContain("# Watchlist Portfolio Guard Brief (Desk Watchlist)");
    expect(briefMd).not.toMatch(/(?:HK|US)?\$\s*\d/);

    // 2. Save Note to primary compare ticker (NVDA)
    const saveNoteBtn = screen.getByTestId("risk-guard-save-note-btn");
    expect(saveNoteBtn).toHaveAttribute("data-target-ticker", "NVDA");
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
    const savedText = getTickerNote("NVDA")?.note ?? "";
    expect(savedText).toContain("Guard Health");
    expect(savedText).not.toMatch(/(?:HK|US)?\$/);

    // 3. Ask Chat on Risk
    fireEvent.click(screen.getByTestId("risk-guard-ask-chat-btn"));
    expect(chatSpy).toHaveBeenCalledTimes(1);
    const chatDetail = chatSpy.mock.calls[0]?.[0] as {
      ticker: string;
      prompt: string;
    };
    expect(chatDetail.ticker).toBe("NVDA");
    expect(chatDetail.prompt).toContain("Audit my Desk Watchlist portfolio risk");
    expect(chatDetail.prompt).not.toMatch(/(?:HK|US)?\$/);

    assertZeroAlphaDomHygiene(container);
  });
});
