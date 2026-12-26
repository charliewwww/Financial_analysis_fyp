/**
 * Cycle 209 — Track 209A (`260th` Vitest Suite, 20 focused tests):
 * Final App-Route Solid Opaque Sweep (`/accuracy` & `/performance`) + Permanent
 * Recursive Global CI Hygiene Guards across 100% of `src/app/**` & `src/components/**`:
 * - Permanent Recursive Global CI Guards (7 tests):
 *   - Guard 1: 0 occurrences of `/bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/`
 *     across ALL `.ts`/`.tsx` files recursively in `src/app/` and `src/components/`.
 *   - Guard 2: 0 occurrences of `/bg-red-50\/90\b/` across ALL `.ts`/`.tsx` files in
 *     `src/app/` and `src/components/`.
 *   - Guard 3: 0 occurrences of `/\bal-glass\b/` across ALL `.ts`/`.tsx` files in
 *     `src/app/` and `src/components/`.
 *   - Guard 4: 0 occurrences of `/\bbackdrop-blur\b/` across ALL `.ts`/`.tsx` files in
 *     `src/app/` and `src/components/` (stripping JS/TS/JSX comments so explanatory
 *     zero-blur comments never false-positive).
 *   - Next.js 16 strict default-only exports on `accuracy/page.tsx` and
 *     `performance/page.tsx`, zero private host paths / duplicate checkmarks, and
 *     static source confirmation of solid opaque Light/Dark tokens.
 * - Behavioral RTL Tests for `frontend/src/app/accuracy/page.tsx` (6 tests):
 *   - Awaiting-maturation amber notice (`checked === 0 && total > 0`) renders solid
 *     `bg-amber-50` + `dark:bg-[#241d0c]` with zero `bg-amber-500/10`.
 *   - Early-sample amber notice (`0 < checked < 30`) renders solid `bg-amber-50` +
 *     `dark:bg-[#241d0c]` with zero `bg-amber-500/10`.
 *   - Exact threshold boundaries (`checked === 29` vs `checked === 30`), `total === 0`
 *     empty case, HKEX (`0700.HK`) market parity, and live DOM hygiene.
 * - Behavioral RTL Tests for `frontend/src/app/performance/page.tsx` (7 tests):
 *   - `perf-attribution-copy-btn` transitions to solid emerald (`border-emerald-300`,
 *     `bg-emerald-50`, `text-emerald-700`, `dark:border-emerald-700`, `dark:bg-[#0d241b]`,
 *     `dark:text-emerald-300`, zero `bg-emerald-500/15`) on successful clipboard copy.
 *   - `perf-attribution-copy-btn` transitions to solid rose (`border-rose-300`,
 *     `bg-rose-50`, `text-rose-700`, `dark:border-rose-800`, `dark:bg-[#2a1219]`,
 *     `dark:text-rose-300`, zero `bg-red-500/10`) on clipboard rejection and `false` return, resets cleanly
 *     after 2000ms or on sort-lens switch, recovers cleanly from error -> copied,
 *     maintains HKEX (`0700.HK`) parity, and upholds mobile/print/DOM hygiene.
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PerformanceCall, PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  AccuracyStats,
  ChiefVerdictAccuracy,
  Prediction,
  ReportDetail,
} from "@/types/api";

let mockPathname = "/accuracy";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchAccuracyStats: vi.fn(),
    fetchChiefVerdictAccuracy: vi.fn(),
    fetchAblation: vi.fn(),
    fetchReports: vi.fn(),
    fetchReport: vi.fn(),
    fetchSignals: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchPerformance: vi.fn(),
    resolveOutcomes: vi.fn(),
  };
});

import * as api from "@/lib/api";
import AccuracyPage from "@/app/accuracy/page";
import PerformancePage from "@/app/performance/page";

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const ACCURACY_PAGE_PATH = path.join(APP_ROOT, "accuracy", "page.tsx");
const PERFORMANCE_PAGE_PATH = path.join(APP_ROOT, "performance", "page.tsx");

const TRANSLUCENT_SEMANTIC_RE =
  /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
const RED_50_90_RE = /bg-red-50\/90\b/;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const SOLID_AMBER_NOTICE_TOKENS = [
  "border-amber-200",
  "bg-amber-50",
  "text-amber-900",
  "dark:border-amber-700",
  "dark:bg-[#241d0c]",
  "dark:text-amber-100",
] as const;

const SOLID_COPY_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-700",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const SOLID_COPY_ROSE_TOKENS = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-700",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-300",
] as const;

function collectTsFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFilesRecursive(fullPath));
    } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesForPattern(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripTsxCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${idx + 1}: ${line.trim()}`);
      }
    }
  }

  return violations;
}

function makeAccuracyStats(
  overrides: Partial<AccuracyStats> = {},
): AccuracyStats {
  return {
    total: 12,
    checked: 8,
    unchecked: 4,
    direction_correct: 6,
    direction_incorrect: 2,
    direction_accuracy_pct: 75.0,
    avg_absolute_error_pct: 2.1,
    by_signal_type: {
      fundamental_shift: { total: 8, correct: 6, accuracy_pct: 75.0 },
    },
    ...overrides,
  };
}

function makePrediction(overrides: Partial<Prediction> = {}): Prediction {
  return {
    id: 101,
    signal_card_id: 5001,
    report_id: 41,
    ticker: "NVDA",
    price_at_report: 192.5,
    change_1w_at_report: 2.4,
    price_1w_later: 201.8,
    actual_change_1w: 4.83,
    checked_at: "2026-12-20T10:00:00Z",
    prediction_correct: true,
    ai_direction: "BULLISH",
    ai_predicted_change: "+4% to +6%",
    ai_reasoning: "Hyperscaler rack demand supports margin expansion.",
    ai_risk: "Near-term export licensing volatility.",
    ...overrides,
  };
}

function makeReportDetail(
  id: number,
  sectorName: string,
  predictions: Prediction[],
): ReportDetail {
  return {
    id,
    sector_id: sectorName.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
    sector_name: sectorName,
    created_at: "2026-12-10T10:00:00Z",
    status: "completed",
    confidence_score: 8.5,
    validation_status: "PASSED",
    news_used: 10,
    analysis: "## THESIS\nConstructive order momentum.",
    validation: "All numerical claims verified.",
    news_summary: "Supply chain remains healthy.",
    predictions,
    prices_snapshot: [],
    technicals_snapshot: [],
    news_snapshot: [],
    filings_snapshot: [],
    timing_snapshot: {},
  };
}

function setupAccuracyMocks(options?: {
  stats?: AccuracyStats;
  reports?: ReportDetail[];
}): void {
  const reports = options?.reports ?? [
    makeReportDetail(41, "AI & Semiconductors", [
      makePrediction({ id: 101, ticker: "NVDA" }),
      makePrediction({ id: 102, ticker: "MSFT", price_at_report: 450 }),
    ]),
  ];
  const chiefAccuracy: ChiefVerdictAccuracy = {
    total: 0,
    checked: 0,
    correct: 0,
    hit_rate: null,
    buy_calls: 0,
    sell_calls: 0,
    hold_calls: 0,
    recent: [],
  };

  vi.mocked(api.fetchAccuracyStats).mockResolvedValue(
    options?.stats ?? makeAccuracyStats(),
  );
  vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(chiefAccuracy);
  vi.mocked(api.fetchAblation).mockResolvedValue({
    total_reports_analyzed: 12,
    reports_with_pipeline_state: 12,
    retry_rate_pct: 15.0,
    avg_discrepancies_before: 1.8,
    avg_discrepancies_after: 0.4,
    discrepancy_reduction_pct: 77.8,
    intervention_rate_pct: 20.0,
    avg_citation_rate_pct: 95.0,
    summary_bullets: ["Citation grounding held at 95.0%."],
  });
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: reports.map((r) => ({
      id: r.id,
      sector_id: r.sector_id,
      sector_name: r.sector_name,
      created_at: r.created_at,
      status: r.status,
      confidence_score: r.confidence_score,
      validation_status: r.validation_status,
      news_used: r.news_used,
    })),
    total: reports.length,
    page: 1,
    page_size: 25,
  });
  vi.mocked(api.fetchReport).mockImplementation(async (id) => {
    return reports.find((r) => r.id === id) ?? reports[0];
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 50,
  });
}

function makePerformanceCall(
  overrides: Partial<PerformanceCall> = {},
): PerformanceCall {
  return {
    id: 1,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 4,
    change_pct: 4.5,
    excess_return_pct: 2.3,
    correct: true,
    created_at: "2026-12-12",
    signal_card_id: 501,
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
      calls: calls.length,
      scored: scored.length,
      pending: calls.filter((c) => c.correct == null && c.change_pct == null)
        .length,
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
    avg_followed_return_pct: 3.1,
    median_followed_return_pct: 2.8,
    avg_excess_followed_pct: 1.5,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 1.1,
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
      { date: "2026-12-12", equity: 1.06 },
    ],
    max_drawdown_pct: 1.2,
    sharpe: 1.48,
    turnover: scored.length,
    cost_per_correct_usd: 0.012,
    estimated_cost_usd: 0.05,
    alerts: [],
    latest: {},
    calls,
  };
}

const DEFAULT_US_PERF_CALLS: PerformanceCall[] = [
  makePerformanceCall({
    id: 201,
    ticker: "NVDA",
    change_pct: 6.2,
    excess_return_pct: 4.1,
    correct: true,
    created_at: "2026-12-14",
  }),
  makePerformanceCall({
    id: 202,
    ticker: "NVDA",
    change_pct: 2.8,
    excess_return_pct: 1.3,
    correct: true,
    created_at: "2026-12-11",
  }),
  makePerformanceCall({
    id: 203,
    ticker: "MSFT",
    change_pct: -1.4,
    excess_return_pct: -2.2,
    correct: false,
    created_at: "2026-12-10",
  }),
  makePerformanceCall({
    id: 204,
    ticker: "LLY",
    change_pct: 5.1,
    excess_return_pct: 3.0,
    correct: true,
    created_at: "2026-12-13",
  }),
];

const DEFAULT_HK_PERF_CALLS: PerformanceCall[] = [
  makePerformanceCall({
    id: 701,
    ticker: "0700.HK",
    change_pct: 5.4,
    excess_return_pct: 3.2,
    correct: true,
    market: "hk",
    created_at: "2026-12-14",
  }),
  makePerformanceCall({
    id: 702,
    ticker: "9988.HK",
    change_pct: 2.1,
    excess_return_pct: 0.8,
    correct: true,
    market: "hk",
    created_at: "2026-12-12",
  }),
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

async function openPerformanceDeepAnalytics() {
  const toggle = await screen.findByTestId("perf-deep-analytics-toggle");
  fireEvent.click(toggle);
  return screen.findByTestId("perf-attribution-copy-btn");
}

function expectTokens(el: HTMLElement, tokens: readonly string[]): void {
  for (const token of tokens) {
    expect(el.className).toContain(token);
  }
}

beforeEach(() => {
  mockPathname = "/accuracy";
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  window.history.replaceState({}, "", "/accuracy");
  vi.clearAllMocks();
  setupAccuracyMocks();
  vi.mocked(api.fetchPerformance).mockResolvedValue(
    makePerformanceReport(DEFAULT_US_PERF_CALLS, "us"),
  );
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  vi.restoreAllMocks();
});

// ── 1. Permanent Recursive Global CI Hygiene Guards (7 tests) ────────────────

describe("Permanent Recursive Global CI Hygiene Guards (src/app/** + src/components/**)", () => {
  const appFiles = collectTsFilesRecursive(APP_ROOT);
  const componentFiles = collectTsFilesRecursive(COMPONENTS_ROOT);
  const allUiSourceFiles = [...appFiles, ...componentFiles];

  it("1. Global Guard 1: enforces 0 occurrences of bg-(red|rose|amber|emerald)-500/(10|15|20) across ALL .ts/.tsx files in src/app/ and src/components/", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(15);
    expect(componentFiles.length).toBeGreaterThanOrEqual(80);
    expect(allUiSourceFiles.length).toBeGreaterThanOrEqual(100);

    const violations = scanFilesForPattern(
      allUiSourceFiles,
      TRANSLUCENT_SEMANTIC_RE,
      { stripComments: true },
    );
    expect(violations).toEqual([]);
  });

  it("2. Global Guard 2: enforces 0 occurrences of bg-red-50/90 across ALL .ts/.tsx files in src/app/ and src/components/", () => {
    const violations = scanFilesForPattern(allUiSourceFiles, RED_50_90_RE, {
      stripComments: true,
    });
    expect(violations).toEqual([]);
  });

  it("3. Global Guard 3: enforces 0 occurrences of al-glass across ALL .ts/.tsx files in src/app/ and src/components/", () => {
    const codeViolations = scanFilesForPattern(allUiSourceFiles, AL_GLASS_RE, {
      stripComments: true,
    });
    const rawViolations = scanFilesForPattern(allUiSourceFiles, AL_GLASS_RE, {
      stripComments: false,
    });
    expect(codeViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  it("4. Global Guard 4: enforces 0 occurrences of backdrop-blur across ALL .ts/.tsx code in src/app/ and src/components/", () => {
    const violations = scanFilesForPattern(allUiSourceFiles, BACKDROP_BLUR_RE, {
      stripComments: true,
    });
    expect(violations).toEqual([]);
  });

  it("5. enforces Next.js 16 strict default-only exports on both app/accuracy/page.tsx and app/performance/page.tsx", async () => {
    const accuracyMod = await import("@/app/accuracy/page");
    const performanceMod = await import("@/app/performance/page");
    expect(Object.keys(accuracyMod)).toEqual(["default"]);
    expect(typeof accuracyMod.default).toBe("function");
    expect(Object.keys(performanceMod)).toEqual(["default"]);
    expect(typeof performanceMod.default).toBe("function");

    const namedExportRe =
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m;
    for (const routePath of [ACCURACY_PAGE_PATH, PERFORMANCE_PAGE_PATH]) {
      const source = fs.readFileSync(routePath, "utf8");
      expect(source).not.toMatch(namedExportRe);
    }
  });

  it("6. verifies solid opaque tokens in accuracy/page.tsx & performance/page.tsx with zero remaining translucent /10, /12, /15, or /20 semantic tokens", () => {
    const accuracyCode = stripTsxCommentsPreserveLines(
      fs.readFileSync(ACCURACY_PAGE_PATH, "utf8"),
    );
    const performanceCode = stripTsxCommentsPreserveLines(
      fs.readFileSync(PERFORMANCE_PAGE_PATH, "utf8"),
    );

    const anyTranslucentSemanticRe =
      /bg-(?:red|rose|amber|emerald)-500\/(?:10|12|15|20)\b/;
    expect(accuracyCode).not.toMatch(anyTranslucentSemanticRe);
    expect(accuracyCode).not.toMatch(RED_50_90_RE);
    expect(accuracyCode).toContain("bg-amber-50");
    expect(accuracyCode).toContain("dark:bg-[#241d0c]");

    expect(performanceCode).not.toMatch(anyTranslucentSemanticRe);
    expect(performanceCode).not.toMatch(RED_50_90_RE);
    expect(performanceCode).toContain("bg-emerald-50");
    expect(performanceCode).toContain("dark:bg-[#0d241b]");
    expect(performanceCode).toContain("bg-rose-50");
    expect(performanceCode).toContain("dark:bg-[#2a1219]");
  });

  it("7. enforces zero private host paths, personal handles, or duplicate checkmarks in accuracy/page.tsx and performance/page.tsx", () => {
    for (const routePath of [ACCURACY_PAGE_PATH, PERFORMANCE_PAGE_PATH]) {
      const raw = fs.readFileSync(routePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ── 2. Behavioral RTL Tests for /accuracy Amber Notices (6 tests) ────────────

describe("AccuracyPage — solid opaque Light/Dark amber maturation & early-sample notices", () => {
  it("8. renders awaiting-maturation amber notice (checked === 0 && total > 0) with solid bg-amber-50 + dark:bg-[#241d0c] and zero bg-amber-500/10", async () => {
    setupAccuracyMocks({
      stats: makeAccuracyStats({
        total: 10,
        checked: 0,
        unchecked: 10,
        direction_correct: 0,
        direction_incorrect: 0,
        direction_accuracy_pct: null,
        avg_absolute_error_pct: null,
      }),
    });

    renderWithProviders(<AccuracyPage />);

    const notice = await screen.findByText(
      "Outcomes score once 7-day checks mature.",
    );
    expect(notice.tagName).toBe("SECTION");
    expectTokens(notice, SOLID_AMBER_NOTICE_TOKENS);
    expect(notice.className).not.toContain("bg-amber-500/10");
    expect(notice.className).not.toContain("dark:bg-amber-500/10");
    expect(screen.queryByText(/Early sample/i)).not.toBeInTheDocument();
  });

  it("9. renders early-sample amber notice (0 < checked < 30) with solid bg-amber-50 + dark:bg-[#241d0c] and zero bg-amber-500/10", async () => {
    setupAccuracyMocks({
      stats: makeAccuracyStats({
        total: 14,
        checked: 8,
        unchecked: 6,
      }),
    });

    renderWithProviders(<AccuracyPage />);

    const notice = await screen.findByText(/Early sample/i);
    expect(notice.tagName).toBe("SECTION");
    expect(notice).toHaveTextContent(
      "Early sample (8/30 matured checks) — track record still forming.",
    );
    expectTokens(notice, SOLID_AMBER_NOTICE_TOKENS);
    expect(notice.className).not.toContain("bg-amber-500/10");
    expect(notice.className).not.toContain("dark:bg-amber-500/10");
    expect(
      screen.queryByText("Outcomes score once 7-day checks mature."),
    ).not.toBeInTheDocument();
  });

  it("10. shows solid opaque early-sample notice at checked === 29 and hides both amber notices at checked === 30", async () => {
    setupAccuracyMocks({
      stats: makeAccuracyStats({
        total: 34,
        checked: 29,
        unchecked: 5,
      }),
    });

    const first = renderWithProviders(<AccuracyPage />);
    const notice29 = await screen.findByText(/Early sample/i);
    expect(notice29).toHaveTextContent("29/30 matured checks");
    expectTokens(notice29, SOLID_AMBER_NOTICE_TOKENS);
    expect(notice29.className).not.toContain("bg-amber-500/10");
    first.unmount();

    setupAccuracyMocks({
      stats: makeAccuracyStats({
        total: 35,
        checked: 30,
        unchecked: 5,
      }),
    });
    renderWithProviders(<AccuracyPage />);
    await screen.findByTestId("accuracy-header-subtitle");
    await waitFor(() => {
      const kpiCards = screen.getAllByTestId("accuracy-kpi-card");
      expect(kpiCards[1]).toHaveTextContent("30/35");
    });
    expect(screen.queryByText(/Early sample/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText("Outcomes score once 7-day checks mature."),
    ).not.toBeInTheDocument();
  });

  it("11. hides both amber notices cleanly when total === 0 and checked === 0", async () => {
    setupAccuracyMocks({
      stats: makeAccuracyStats({
        total: 0,
        checked: 0,
        unchecked: 0,
        direction_correct: 0,
        direction_incorrect: 0,
        direction_accuracy_pct: null,
        avg_absolute_error_pct: null,
      }),
      reports: [],
    });

    renderWithProviders(<AccuracyPage />);
    await screen.findByTestId("accuracy-header-subtitle");
    await waitFor(() => {
      const kpiCards = screen.getAllByTestId("accuracy-kpi-card");
      expect(kpiCards[1]).toHaveTextContent("0/0");
    });
    expect(
      screen.queryByText("Outcomes score once 7-day checks mature."),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Early sample/i)).not.toBeInTheDocument();
  });

  it("12. preserves solid opaque amber early-sample surface under HKEX market parity with 0700.HK ledger data", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    setupAccuracyMocks({
      stats: makeAccuracyStats({
        total: 12,
        checked: 5,
        unchecked: 7,
      }),
      reports: [
        makeReportDetail(71, "HK China Tech", [
          makePrediction({
            id: 701,
            report_id: 71,
            ticker: "0700.HK",
            price_at_report: 388.4,
            price_1w_later: 406.0,
            actual_change_1w: 4.53,
          }),
        ]),
      ],
    });

    renderWithProviders(<AccuracyPage />);

    const notice = await screen.findByText(/Early sample/i);
    expect(notice).toHaveTextContent("5/30 matured checks");
    expectTokens(notice, SOLID_AMBER_NOTICE_TOKENS);
    expect(notice.className).not.toContain("bg-amber-500/10");
    expect(await screen.findByText("0700.HK")).toBeInTheDocument();
  });

  it("13. enforces live DOM hygiene across rendered AccuracyPage (zero translucent semantic classes, zero al-glass/backdrop-blur, zero nested interactives)", async () => {
    setupAccuracyMocks({
      stats: makeAccuracyStats({
        total: 12,
        checked: 6,
        unchecked: 6,
      }),
    });

    const { container } = renderWithProviders(<AccuracyPage />);
    await screen.findByText(/Early sample/i);

    expect(container.innerHTML).not.toMatch(TRANSLUCENT_SEMANTIC_RE);
    expect(container.innerHTML).not.toMatch(RED_50_90_RE);
    expect(container.innerHTML).not.toMatch(AL_GLASS_RE);
    expect(container.innerHTML).not.toMatch(BACKDROP_BLUR_RE);
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });
});

// ── 3. Behavioral RTL Tests for /performance Copy Matrix Button (7 tests) ────

describe("PerformancePage — solid opaque emerald & rose perf-attribution-copy-btn states", () => {
  beforeEach(() => {
    mockPathname = "/performance";
    window.history.replaceState({}, "", "/performance");
  });

  it("14. transitions perf-attribution-copy-btn to solid opaque emerald (bg-emerald-50 + dark:bg-[#0d241b], zero bg-emerald-500/15) on successful copy", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<PerformancePage />);
    const copyBtn = await openPerformanceDeepAnalytics();
    soundSpy.mockClear();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveAttribute("data-copy-state", "copied");
    expect(copyBtn).toHaveAttribute(
      "aria-label",
      "Copied per-ticker attribution matrix",
    );
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expectTokens(copyBtn, SOLID_COPY_EMERALD_TOKENS);
    expect(copyBtn.className).not.toContain("bg-emerald-500/15");
    expect(copyBtn.className).not.toContain("bg-red-500/10");
  });

  it("15. transitions perf-attribution-copy-btn to solid opaque rose (bg-rose-50 + dark:bg-[#2a1219], zero bg-red-500/10) when clipboard rejects", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockRejectedValueOnce(new Error("Clipboard permission denied"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<PerformancePage />);
    const copyBtn = await openPerformanceDeepAnalytics();
    soundSpy.mockClear();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveAttribute("data-copy-state", "error");
    expect(copyBtn).toHaveAttribute(
      "aria-label",
      "Copy per-ticker attribution matrix failed",
    );
    expect(copyBtn).toHaveTextContent("Copy failed");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expectTokens(copyBtn, SOLID_COPY_ROSE_TOKENS);
    expect(copyBtn.className).not.toContain("bg-red-500/10");
    expect(copyBtn.className).not.toContain("bg-emerald-500/15");
  });

  it("16. transitions perf-attribution-copy-btn to solid opaque rose when copyTextToClipboard resolves false and auto-resets after 2000ms", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValueOnce(false);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<PerformancePage />);
    const copyBtn = await openPerformanceDeepAnalytics();
    soundSpy.mockClear();
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copy-state", "error");
    expectTokens(copyBtn, SOLID_COPY_ROSE_TOKENS);
    expect(copyBtn.className).not.toContain("bg-red-500/10");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveAttribute("data-copy-state", "error");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveAttribute("data-copy-state", "idle");
    expect(copyBtn).toHaveTextContent("Copy Matrix");
    expect(copyBtn.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(copyBtn.className).not.toContain("bg-rose-50");
    expect(copyBtn.className).not.toContain("dark:bg-[#2a1219]");
  });

  it("17. resets solid emerald Copied state back to neutral idle tokens immediately on attribution sort-lens change", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<PerformancePage />);
    const copyBtn = await openPerformanceDeepAnalytics();
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectTokens(copyBtn, SOLID_COPY_EMERALD_TOKENS);

    fireEvent.click(screen.getByTestId("perf-attribution-sort-return"));
    expect(copyBtn).toHaveAttribute("data-copy-state", "idle");
    expect(copyBtn).toHaveTextContent("Copy Matrix");
    expect(copyBtn.className).not.toContain("bg-emerald-50");
    expect(copyBtn.className).not.toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("bg-[var(--al-surface-elevated)]");
  });

  it("18. transitions cleanly from solid rose error state directly to solid emerald copied state on retry success", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard")
      .mockRejectedValueOnce(new Error("Temporary clipboard lock"))
      .mockResolvedValueOnce(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<PerformancePage />);
    const copyBtn = await openPerformanceDeepAnalytics();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copy-state", "error");
    expectTokens(copyBtn, SOLID_COPY_ROSE_TOKENS);

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copy-state", "copied");
    expectTokens(copyBtn, SOLID_COPY_EMERALD_TOKENS);
    expect(copyBtn.className).not.toContain("bg-rose-50");
    expect(copyBtn.className).not.toContain("dark:bg-[#2a1219]");
    expect(copyBtn.className).not.toContain("bg-red-500/10");
    expect(copyBtn.className).not.toContain("bg-emerald-500/15");
  });

  it("19. maintains HKEX (0700.HK / 9988.HK) parity across both solid emerald copied and solid rose error states", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport(DEFAULT_HK_PERF_CALLS, "hk"),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<PerformancePage />);
    const copyBtn = await openPerformanceDeepAnalytics();
    expect(
      screen.getByTestId("ticker-attribution-row-0700.HK"),
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectTokens(copyBtn, SOLID_COPY_EMERALD_TOKENS);
    expect(String(copySpy.mock.calls[0]?.[0] ?? "")).toContain("0700.HK");
    expect(String(copySpy.mock.calls[0]?.[0] ?? "")).toContain("Tencent 騰訊");
    expect(String(copySpy.mock.calls[0]?.[0] ?? "")).toContain("^HSI");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectTokens(copyBtn, SOLID_COPY_ROSE_TOKENS);
    expect(copyBtn.className).not.toContain("bg-red-500/10");
  });

  it("20. enforces print/mobile classes and live DOM hygiene across idle, copied, and error states on PerformancePage", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(true)
      .mockRejectedValueOnce(new Error("denied"));
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = renderWithProviders(<PerformancePage />);
    const copyBtn = await openPerformanceDeepAnalytics();

    const checkDomHygiene = () => {
      expect(copyBtn.className).toContain("al-print-hide");
      expect(copyBtn.className).toContain("print:hidden");
      expect(copyBtn.className).toContain("min-w-0");
      expect(copyBtn.className).toContain("max-w-full");
      expect(copyBtn.className).toContain("shrink-0");
      expect(copyBtn.className).toContain("whitespace-nowrap");
      expect(container.innerHTML).not.toMatch(TRANSLUCENT_SEMANTIC_RE);
      expect(container.innerHTML).not.toMatch(RED_50_90_RE);
      expect(container.innerHTML).not.toMatch(AL_GLASS_RE);
      expect(container.innerHTML).not.toMatch(BACKDROP_BLUR_RE);
      expect(
        container.querySelectorAll("a button, button a, a a, button button"),
      ).toHaveLength(0);
    };

    // Idle
    checkDomHygiene();

    // Copied (solid emerald)
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectTokens(copyBtn, SOLID_COPY_EMERALD_TOKENS);
    checkDomHygiene();

    // Error (solid rose)
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectTokens(copyBtn, SOLID_COPY_ROSE_TOKENS);
    checkDomHygiene();
  });
});
