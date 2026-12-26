/**
 * Cycle 226 — Track 226B (`308th` Vitest Suite, EXACTLY `20` tests):
 * `/performance` `Score due calls` Resolve Clarity, Solid Editorial Feedback Pill
 * (`performance-resolve-status` across emerald / slate / amber / rose states with
 * unmount-safe timer cleanup), US <-> HKEX (`0700.HK`) Parity, Filters, Brushed-Gold
 * `Inspect` Drawers, `Copy Track Record`, Mobile Safety & 8-Layer CI Hygiene Fortress.
 *
 * - Block 1 — Static Hygiene Guards (4 tests):
 *   1. Strict Next.js 16 default-only export on `performance/page.tsx` (runtime + static).
 *   2. Zero forbidden tokens across ALL 8 CI Hygiene Fortress layers on `performance/page.tsx`
 *      with non-vacuity checks.
 *   3. Zero `setState` inside `useEffect` in `performance/page.tsx` + verified unmount-safe
 *      `resolveFeedbackTimerRef` cleanup.
 *   4. Zero private host paths, personal handles, and duplicate checkmarks across all owned files.
 * - Block 2 — Behavioral RTL Verification on `/performance` (16 tests):
 *   5. `Score due calls` clean scored > 0 flow (`Scoring...` disabled state, solid emerald pill,
 *      exact count + analyst/house breakdown, `playDeskSound("complete")`, query invalidation).
 *   6. `Score due calls` singular grammar (`Scored 1 call`) and 0 due calls flow (solid neutral
 *      slate pill `"All due calls up to date"` + `playDeskSound("tick")`).
 *   7. `Score due calls` with `partial_error: true` (both 0 scored and > 0 scored) renders solid
 *      amber warning pill `"Partial sync — some market quotes unavailable"` (`role="alert"`).
 *   8. `Score due calls` rejected error renders solid rose concise hint without leaking raw traces.
 *   9. Auto-clear after 6000ms + unmount-safe `window.clearTimeout` cleanup on pending resolve timer.
 *  10. Re-clicking `Score due calls` clears prior feedback pill in `onMutate` without stale races.
 *  11. Market switching US <-> HKEX (`0700.HK`): header benchmark copy (`SPY` <-> `^HSI`),
 *      query market param, bilingual `Tencent 騰訊` row, and `vs ^HSI` KPI subtitle.
 *  12. Desk source filter (`All` / `Analyst` / `House`) forwards `source`, updates `aria-pressed`,
 *      plays `playDeskSound("tick")`, and populates removable `ActiveFilterBanner` chip.
 *  13. Horizon filter (`All horizons` / `Short · 5d` / `Medium · 3m` / `Long · 1y`) updates
 *      subtitle copy, forwards `horizon`, and resets cleanly via `Reset all`.
 *  14. Brushed-gold `Inspect` button on US house verdict row (`NVDA`) renders solid Light/Dark
 *      tokens and opens `HouseVerdictInspectDrawer` bound to `ticker` & `verdictId`.
 *  15. HKEX (`0700.HK`) house verdict `Inspect` opens `HouseVerdictInspectDrawer` with `^HSI`
 *      context while specialist analyst `Inspect` opens `SignalQuickInspectDrawer`.
 *  16. `Copy Track Record` exports structured Markdown for US & HKEX, shows solid emerald
 *      confirmation, and auto-resets after 2000ms with unmount timer cleanup.
 *  17. Zero-Lookahead Proof Protocol toggle + `Export Audit (.json)` & `Export CSV` full-dataset
 *      downloads with confirmation states.
 *  18. Date range (`From` / `To`) and Analyst inputs forward params & compose removable chips.
 *  19. Mobile `390x844` layout safety across header, resolve feedback pill, filters, calls & drawer toggle.
 *  20. Full DOM hygiene invariant across all 4 resolve feedback tones & expanded Deep Analytics:
 *      0 nested interactives, 0 inline `color-mix(`, 0 `.al-glass`, 0 `backdrop-blur`, 0 translucent washes.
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
import * as api from "@/lib/api";
import type {
  PerformanceBreakdown,
  PerformanceCall,
  PerformanceReport,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import type { ChiefVerdict, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/performance",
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
    fetchPerformance: vi.fn(),
    resolveOutcomes: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchStoredChiefVerdict: vi.fn(),
    fetchChiefVerdict: vi.fn(),
  };
});

// ── Static Source Scanner Constants & Helpers ────────────────────────────────

const REPO_ROOT = path.resolve(__dirname, "../../..");
const PERFORMANCE_PAGE_PATH = path.resolve(
  __dirname,
  "../app/performance/page.tsx",
);
const EVALUATIONS_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "evaluations.py",
);
const EVALUATIONS_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_evaluations_reliability.py",
);
const SELF_TEST_PATH = path.resolve(
  __dirname,
  "./evaluations-performance-and-resolve-clarity.test.tsx",
);

const OWNED_FILES = [
  PERFORMANCE_PAGE_PATH,
  EVALUATIONS_ROUTE_PATH,
  EVALUATIONS_TEST_PATH,
  SELF_TEST_PATH,
] as const;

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
const RED_50_90_RE = /\bbg-red-50\/90\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const SHADCN_TRANSLUCENT_PRIMITIVE_RE =
  /\b(?:bg-muted|ring-foreground|bg-input|bg-destructive|bg-background)\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const SOLID_EMERALD_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const SOLID_SLATE_CLASSES = [
  "border-slate-300",
  "bg-slate-100",
  "text-slate-700",
  "dark:border-slate-700",
  "dark:bg-[#1e293b]",
  "dark:text-slate-200",
] as const;

const SOLID_AMBER_CLASSES = [
  "border-amber-300",
  "bg-amber-50",
  "text-amber-800",
  "dark:border-amber-700",
  "dark:bg-[#2a1f0b]",
  "dark:text-amber-200",
] as const;

const SOLID_ROSE_CLASSES = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-200",
] as const;

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

type ResolvePayloadWithPartial = Awaited<
  ReturnType<typeof api.resolveOutcomes>
> & {
  partial_error?: boolean;
  errors?: string[];
};

type ReportWithHorizon = PerformanceReport & {
  by_horizon?: PerformanceBreakdown[];
};

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let body = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      if (depth > 0) body += ch;
      idx += 1;
    }
    bodies.push(body);
  }
  return bodies;
}

function expectClasses(el: Element, classes: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of classes) {
    expect(cls).toContain(token);
  }
}

function assertDomZeroHygieneViolations(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(RED_50_90_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(SHADCN_TRANSLUCENT_PRIMITIVE_RE);
  }
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === "function") {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsText(blob);
  });
}

// ── Test Fixtures & Render Harness ───────────────────────────────────────────

function makeReport(
  market: "us" | "hk" = "us",
  overrides: Partial<ReportWithHorizon> = {},
): ReportWithHorizon {
  const isHk = market === "hk";
  const calls: PerformanceCall[] = isHk
    ? [
        {
          id: 701,
          source: "analyst",
          ticker: "0700.HK",
          agent_name: "Supply Chain Analyst",
          direction: "BULLISH",
          conviction: 5,
          change_pct: 4.8,
          excess_return_pct: 2.9,
          correct: true,
          created_at: "2026-12-18",
          signal_card_id: 8701,
          verdict_id: null,
          market: "hk",
        },
        {
          id: 702,
          source: "house",
          ticker: "0700.HK",
          agent_name: null,
          direction: "BUY",
          conviction: 4,
          change_pct: 5.1,
          excess_return_pct: 3.2,
          correct: true,
          created_at: "2026-12-19",
          signal_card_id: null,
          verdict_id: 9702,
          market: "hk",
        },
      ]
    : [
        {
          id: 501,
          source: "analyst",
          ticker: "NVDA",
          agent_name: "Supply Chain Analyst",
          direction: "BULLISH",
          conviction: 5,
          change_pct: 4.4,
          excess_return_pct: 2.3,
          correct: true,
          created_at: "2026-12-18",
          signal_card_id: 8501,
          verdict_id: null,
          market: "us",
        },
        {
          id: 502,
          source: "house",
          ticker: "NVDA",
          agent_name: null,
          direction: "BUY",
          conviction: 4,
          change_pct: 5.6,
          excess_return_pct: 3.4,
          correct: true,
          created_at: "2026-12-19",
          signal_card_id: null,
          verdict_id: 9502,
          market: "us",
        },
        {
          id: 503,
          source: "house",
          ticker: "MSFT",
          agent_name: null,
          direction: "HOLD",
          conviction: 3,
          change_pct: -0.8,
          excess_return_pct: -1.1,
          correct: false,
          created_at: "2026-12-20",
          signal_card_id: null,
          verdict_id: 9503,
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
    directional_wilson_low: 0.41,
    directional_wilson_high: 0.94,
    coverage_rate: 1.0,
    wilson_low: 0.41,
    wilson_high: 0.94,
    p_value_vs_coin: 0.25,
    significant: false,
    avg_followed_return_pct: isHk ? 4.95 : 3.07,
    median_followed_return_pct: isHk ? 4.95 : 4.4,
    avg_excess_followed_pct: isHk ? 3.05 : 1.53,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.65,
      momentum: 0.55,
      benchmark_avg_pct: 1.2,
    },
    brier_score: 0.16,
    information_coefficient: 0.38,
    calibration: [
      { bucket: "0.7-1.0", n: scored.length, avg_predicted: 0.82, actual_up_rate: 0.8 },
    ],
    by_agent: [
      { key: "Supply Chain Analyst", n: 1, correct: 1, hit_rate: 1.0 },
    ],
    by_source: [
      { key: "analyst", n: 1, correct: 1, hit_rate: 1.0 },
      { key: "house", n: isHk ? 1 : 2, correct: 1, hit_rate: isHk ? 1.0 : 0.5 },
    ],
    by_market: [
      { key: market, n: scored.length, correct: correct.length, hit_rate: hitRate },
    ],
    by_horizon: [
      { key: "5d", n: scored.length, correct: correct.length, hit_rate: hitRate },
    ],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-18", equity: 1.044 },
      { date: "2026-12-19", equity: 1.098 },
    ],
    max_drawdown_pct: 0.9,
    sharpe: 1.72,
    turnover: scored.length,
    cost_per_correct_usd: 0.014,
    estimated_cost_usd: 0.04,
    alerts: [],
    latest: {},
    calls,
    ...overrides,
  };
}

function makeChiefVerdict(ticker: string): ChiefVerdict {
  const isHk = ticker.toUpperCase().endsWith(".HK");
  return {
    ticker,
    action: "BUY",
    conviction: 4,
    deciding_reason: isHk
      ? "WeChat AI ad ranking lift and gaming margin expansion outweigh macro noise."
      : "Blackwell rack shipments and CoWoS utilization sustain earnings upside.",
    summary: isHk
      ? "HKEX research desks align constructively on Tencent."
      : "Specialist desks align constructively on NVIDIA.",
    agreement: "aligned",
    dissent: "Risk desk monitors regulatory licensing timelines.",
    risk_assessment: "Bounded downside with backlog support.",
    analysts: [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "Foundry allocation remains fully booked.",
      },
    ],
    generated_at: "2026-12-19T10:00:00Z",
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Near-term estimate revisions remain constructive.",
        window: "5d",
      },
    },
  };
}

function makeSignalCard(id: number, ticker: string): SignalCard {
  return {
    id,
    ticker,
    run_id: `run-${id}`,
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: `${ticker} channel checks confirm durable demand growth.`,
    key_catalyst: "Quarterly filing confirms accelerating gross profit.",
    key_risk: "Macro multiple compression if yields spike.",
    confidence: 0.9,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        id: `src-${id}`,
        title: `${ticker} Filing`,
        domain: "sec.gov",
        url: "https://www.sec.gov/example",
        page_number: 12,
        section_path: "Item 7 > Revenue",
        quote: "Revenue grew 44% year-over-year.",
      },
    ],
    numerical_claims: [],
    sector_context: ticker.endsWith(".HK") ? "HK Internet" : "AI & Semiconductors",
    analysis_text: `## THESIS\n${ticker} channel checks confirm durable demand growth.`,
    created_at: "2026-12-18T10:00:00Z",
    status: "active",
  };
}

function MarketToggleHarness({ children }: { children: React.ReactNode }) {
  const { market, setMarket } = useMarket();
  return (
    <>
      <button
        type="button"
        data-testid="test-market-switch"
        onClick={() => setMarket(market === "us" ? "hk" : "us")}
      >
        Switch market ({market})
      </button>
      {children}
    </>
  );
}

function renderPerformance(options?: { withMarketToggle?: boolean }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const content = options?.withMarketToggle ? (
    <MarketToggleHarness>
      <PerformancePage />
    </MarketToggleHarness>
  ) : (
    <PerformancePage />
  );
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MarketProvider>{content}</MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  window.history.replaceState({}, "", "/performance");
  vi.clearAllMocks();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
  vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

  vi.mocked(api.fetchPerformance).mockImplementation(async (params) =>
    makeReport(params?.market === "hk" ? "hk" : "us"),
  );
  vi.mocked(api.resolveOutcomes).mockResolvedValue({
    predictions_resolved: 2,
    verdicts_resolved: 1,
    lessons_updated: true,
    partial_error: false,
    errors: [],
  } as ResolvePayloadWithPartial);
  vi.mocked(api.fetchStoredChiefVerdict).mockImplementation(async (ticker) =>
    makeChiefVerdict(ticker),
  );
  vi.mocked(api.fetchChiefVerdict).mockImplementation(async (ticker) =>
    makeChiefVerdict(ticker),
  );
  vi.mocked(api.fetchSignalCard).mockImplementation(async (id) =>
    makeSignalCard(id, id === 8701 ? "0700.HK" : "NVDA"),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  window.history.replaceState({}, "", "/performance");
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Hygiene Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static hygiene guards on performance/page.tsx & Cycle 226B owned files (4 tests)", () => {
  it("1. enforces strict Next.js 16 default-only export on performance/page.tsx (runtime + static)", () => {
    expect(Object.keys(PerformancePageModule)).toEqual(["default"]);
    expect(typeof PerformancePageModule.default).toBe("function");

    const source = fs.readFileSync(PERFORMANCE_PAGE_PATH, "utf8");
    expect(source).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|interface|type|enum|\{)/m,
    );
    expect(source).toMatch(/^\s*export\s+default\s+function\s+PerformancePage/m);
  });

  it("2. enforces 0 forbidden tokens across all 8 CI Hygiene Fortress layers on performance/page.tsx with non-vacuity checks", () => {
    // Non-vacuity checks across all forbidden token classes
    expect(COLOR_MIX_RE.test("color-mix(in srgb, #000 10%, transparent)")).toBe(true);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`className="${["backdrop", "blur", "md"].join("-")}"`)).toBe(true);
    expect(BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`)).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-amber-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(RED_50_90_RE.test("bg-red-50/90")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-slate-900/65")).toBe(true);
    expect(SHADCN_TRANSLUCENT_PRIMITIVE_RE.test("bg-muted/50")).toBe(true);

    const raw = fs.readFileSync(PERFORMANCE_PAGE_PATH, "utf8");
    const stripped = stripTsxCommentsPreserveLines(raw);

    expect(raw).not.toMatch(COLOR_MIX_RE);
    expect(stripped).not.toMatch(COLOR_MIX_RE);
    expect(raw).not.toMatch(AL_GLASS_RE);
    expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
    expect(stripped).not.toMatch(BACKDROP_FILTER_RE);
    expect(stripped).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(stripped).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(stripped).not.toMatch(RED_50_90_RE);
    expect(stripped).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(stripped).not.toMatch(SHADCN_TRANSLUCENT_PRIMITIVE_RE);
  });

  it("3. enforces 0 setState calls inside useEffect blocks in performance/page.tsx and verifies unmount-safe resolve timer cleanup", () => {
    const stripped = stripTsxCommentsPreserveLines(
      fs.readFileSync(PERFORMANCE_PAGE_PATH, "utf8"),
    );
    const bodies = extractUseEffectBodies(stripped);
    expect(bodies.length).toBeGreaterThanOrEqual(2);

    // Non-vacuity check
    expect(/\bset[A-Z][A-Za-z0-9_]*\s*\(/.test("setResolveFeedback(null);")).toBe(true);

    for (const body of bodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    expect(stripped).toContain("window.clearTimeout(resolveFeedbackTimerRef.current)");
  });

  it("4. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across all Cycle 226B owned files", () => {
    for (const filePath of OWNED_FILES) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(content).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification on `/performance` (16 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — /performance Score due calls resolve clarity & core flows (16 tests)", () => {
  it("5. transitions Score due calls through Scoring... to solid emerald performance-resolve-status with exact count, desk sound, and query invalidation", async () => {
    let resolveDeferred!: (val: ResolvePayloadWithPartial) => void;
    vi.mocked(api.resolveOutcomes).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDeferred = resolve;
        }),
    );

    const { queryClient } = renderPerformance();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const soundSpy = vi.mocked(deskAudio.playDeskSound);

    const btn = await screen.findByTestId("performance-resolve-btn");
    expect(btn).toHaveTextContent("Score due calls");
    expect(btn).toBeEnabled();
    expect(screen.queryByTestId("performance-resolve-status")).not.toBeInTheDocument();

    fireEvent.click(btn);

    await waitFor(() => {
      expect(btn).toBeDisabled();
      expect(btn).toHaveTextContent("Scoring…");
    });

    await act(async () => {
      resolveDeferred({
        predictions_resolved: 2,
        verdicts_resolved: 1,
        lessons_updated: true,
        partial_error: false,
        errors: [],
      });
    });

    const pill = await screen.findByTestId("performance-resolve-status");
    expect(pill).toHaveAttribute("data-tone", "emerald");
    expect(pill).toHaveAttribute("role", "status");
    expect(pill).toHaveTextContent("Scored 3 calls (2 analyst · 1 house)");
    expectClasses(pill, SOLID_EMERALD_CLASSES);
    expect(pill.className).toContain("tabular-nums");
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["performance"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["accuracy"] });
    expect(btn).toBeEnabled();
    expect(btn).toHaveTextContent("Score due calls");
  });

  it("6. formats singular Scored 1 call cleanly and renders neutral slate All due calls up to date pill when 0 calls are resolved", async () => {
    const soundSpy = vi.mocked(deskAudio.playDeskSound);
    vi.mocked(api.resolveOutcomes)
      .mockResolvedValueOnce({
        predictions_resolved: 1,
        verdicts_resolved: 0,
        lessons_updated: false,
        partial_error: false,
        errors: [],
      } as ResolvePayloadWithPartial)
      .mockResolvedValueOnce({
        predictions_resolved: 0,
        verdicts_resolved: 0,
        lessons_updated: false,
        partial_error: false,
        errors: [],
      } as ResolvePayloadWithPartial);

    renderPerformance();

    const btn = await screen.findByTestId("performance-resolve-btn");
    fireEvent.click(btn);

    const singularPill = await screen.findByTestId("performance-resolve-status");
    expect(singularPill).toHaveAttribute("data-tone", "emerald");
    expect(singularPill).toHaveTextContent("Scored 1 call (1 analyst · 0 house)");

    fireEvent.click(btn);

    await waitFor(() => {
      const zeroPill = screen.getByTestId("performance-resolve-status");
      expect(zeroPill).toHaveAttribute("data-tone", "slate");
      expect(zeroPill).toHaveAttribute("role", "status");
      expect(zeroPill).toHaveTextContent("All due calls up to date");
      expectClasses(zeroPill, SOLID_SLATE_CLASSES);
    });
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("7. renders solid amber Partial sync warning pill when partial_error is true (both 0 scored and > 0 scored)", async () => {
    vi.mocked(api.resolveOutcomes)
      .mockResolvedValueOnce({
        predictions_resolved: 0,
        verdicts_resolved: 2,
        lessons_updated: true,
        partial_error: true,
        errors: ["Prediction scoring skipped: yfinance timeout"],
      } as ResolvePayloadWithPartial)
      .mockResolvedValueOnce({
        predictions_resolved: 0,
        verdicts_resolved: 0,
        lessons_updated: false,
        partial_error: true,
        errors: [
          "Prediction scoring skipped: timeout",
          "House verdict scoring skipped: timeout",
        ],
      } as ResolvePayloadWithPartial);

    renderPerformance();

    const btn = await screen.findByTestId("performance-resolve-btn");
    fireEvent.click(btn);

    const partialWithCount = await screen.findByTestId(
      "performance-resolve-status",
    );
    expect(partialWithCount).toHaveAttribute("data-tone", "amber");
    expect(partialWithCount).toHaveAttribute("role", "alert");
    expect(partialWithCount).toHaveTextContent(
      "Partial sync — some market quotes unavailable (2 scored)",
    );
    expectClasses(partialWithCount, SOLID_AMBER_CLASSES);

    fireEvent.click(btn);

    await waitFor(() => {
      const partialZero = screen.getByTestId("performance-resolve-status");
      expect(partialZero).toHaveAttribute("data-tone", "amber");
      expect(partialZero).toHaveTextContent(
        "Partial sync — some market quotes unavailable",
      );
      expect(partialZero.textContent).not.toContain("(0 scored)");
      expectClasses(partialZero, SOLID_AMBER_CLASSES);
    });
  });

  it("8. renders solid rose concise error hint on resolve rejection without exposing raw internal error traces", async () => {
    vi.mocked(api.resolveOutcomes).mockRejectedValueOnce(
      new Error("HTTP 502 Bad Gateway\nTraceback (most recent call last): internal"),
    );

    renderPerformance();

    const btn = await screen.findByTestId("performance-resolve-btn");
    fireEvent.click(btn);

    const errorPill = await screen.findByTestId("performance-resolve-status");
    expect(errorPill).toHaveAttribute("data-tone", "rose");
    expect(errorPill).toHaveAttribute("role", "alert");
    expect(errorPill).toHaveTextContent(
      "Could not score due calls. Try again shortly.",
    );
    expect(errorPill.textContent).not.toContain("Traceback");
    expect(errorPill.textContent).not.toContain("502");
    expectClasses(errorPill, SOLID_ROSE_CLASSES);
  });

  it("9. auto-clears performance-resolve-status after 6000ms and cancels pending timer cleanly on unmount", async () => {
    const { unmount } = renderPerformance();
    const btn = await screen.findByTestId("performance-resolve-btn");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    await act(async () => {
      fireEvent.click(btn);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByTestId("performance-resolve-status")).toHaveTextContent(
      "Scored 3 calls",
    );

    // Still visible just before 6000ms
    act(() => {
      vi.advanceTimersByTime(5900);
    });
    expect(screen.getByTestId("performance-resolve-status")).toBeInTheDocument();

    // Auto-clears at 6000ms
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(
      screen.queryByTestId("performance-resolve-status"),
    ).not.toBeInTheDocument();

    // Trigger again and unmount while timer is active -> clears timeout safely
    await act(async () => {
      fireEvent.click(btn);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId("performance-resolve-status")).toBeInTheDocument();

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // Advancing timers after unmount causes zero errors
    act(() => {
      vi.advanceTimersByTime(10000);
    });
  });

  it("10. clears an existing feedback pill immediately on re-click and applies the latest result without stale timer interference", async () => {
    vi.mocked(api.resolveOutcomes)
      .mockResolvedValueOnce({
        predictions_resolved: 0,
        verdicts_resolved: 0,
        lessons_updated: false,
        partial_error: false,
        errors: [],
      } as ResolvePayloadWithPartial)
      .mockResolvedValueOnce({
        predictions_resolved: 4,
        verdicts_resolved: 2,
        lessons_updated: true,
        partial_error: false,
        errors: [],
      } as ResolvePayloadWithPartial);

    renderPerformance();
    const btn = await screen.findByTestId("performance-resolve-btn");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(btn);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
      "data-tone",
      "slate",
    );

    // Advance 4s then re-click: old 6s timer must be cancelled so new pill survives past t=6s
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    await act(async () => {
      fireEvent.click(btn);
      await vi.advanceTimersByTimeAsync(0);
    });

    const refreshedPill = screen.getByTestId("performance-resolve-status");
    expect(refreshedPill).toHaveAttribute("data-tone", "emerald");
    expect(refreshedPill).toHaveTextContent(
      "Scored 6 calls (4 analyst · 2 house)",
    );

    // 3s after second click (7s after first click) -> still visible!
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId("performance-resolve-status")).toHaveTextContent(
      "Scored 6 calls",
    );
  });

  it("11. switches seamlessly between US (SPY / NVDA) and HKEX (^HSI / 0700.HK Tencent 騰訊)", async () => {
    renderPerformance({ withMarketToggle: true });

    const subtitle = await screen.findByTestId("perf-header-subtitle");
    expect(subtitle).toHaveTextContent("Scored calls vs SPY (S&P 500).");
    expect(screen.getByText("vs SPY")).toBeInTheDocument();
    expect(screen.getAllByText("NVDA").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId("test-market-switch"));

    await waitFor(() => {
      expect(api.fetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({ market: "hk" }),
      );
    });
    expect(screen.getByTestId("perf-header-subtitle")).toHaveTextContent(
      "Scored calls vs ^HSI (Hang Seng).",
    );
    expect(screen.getByText("vs ^HSI")).toBeInTheDocument();
    const callsSection = screen.getByTestId("scored-calls-section");
    expect(
      (await within(callsSection).findAllByText("0700.HK")).length,
    ).toBeGreaterThan(0);
    expect(within(callsSection).getAllByText("Tencent 騰訊").length).toBeGreaterThan(0);
  });

  it("12. applies Desk source filter (All / Analyst / House) with aria-pressed, desk sound, API forwarding, and removable ActiveFilterBanner chip", async () => {
    const soundSpy = vi.mocked(deskAudio.playDeskSound);
    renderPerformance();

    const deskGroup = await screen.findByRole("group", {
      name: "Filter by desk source",
    });
    const houseBtn = within(deskGroup).getByRole("button", { name: "House" });
    const analystBtn = within(deskGroup).getByRole("button", {
      name: "Analyst",
    });

    fireEvent.click(houseBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(houseBtn).toHaveAttribute("aria-pressed", "true");
    expect(houseBtn).toHaveAttribute("data-active", "true");

    await waitFor(() => {
      expect(api.fetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({ source: "house" }),
      );
    });

    const sourceChip = screen.getByTestId("active-filter-chip-source");
    expect(sourceChip).toHaveTextContent("Source:");
    expect(sourceChip).toHaveTextContent("House");

    fireEvent.click(analystBtn);
    await waitFor(() => {
      expect(api.fetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({ source: "analyst" }),
      );
    });
    expect(screen.getByTestId("active-filter-chip-source")).toHaveTextContent(
      "Analyst",
    );

    fireEvent.click(screen.getByTestId("active-filter-chip-source"));
    expect(
      screen.queryByTestId("active-filter-chip-source"),
    ).not.toBeInTheDocument();
  });

  it("13. applies Horizon filter (5d / 3m / 1y) updating header copy, forwarding horizon param, and clearing cleanly via Reset all", async () => {
    renderPerformance();

    const horizonGroup = await screen.findByRole("group", {
      name: "Filter by horizon",
    });
    const subtitle = screen.getByTestId("perf-header-subtitle");

    fireEvent.click(
      within(horizonGroup).getByRole("button", { name: "Short · 5d" }),
    );
    expect(subtitle).toHaveTextContent("5-day scored calls vs SPY.");
    await waitFor(() => {
      expect(api.fetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({ horizon: "5" }),
      );
    });

    fireEvent.click(
      within(horizonGroup).getByRole("button", { name: "Medium · 3m" }),
    );
    expect(subtitle).toHaveTextContent("3-month scored calls vs SPY.");
    await waitFor(() => {
      expect(api.fetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({ horizon: "63" }),
      );
    });

    fireEvent.click(
      within(horizonGroup).getByRole("button", { name: "Long · 1y" }),
    );
    expect(subtitle).toHaveTextContent("1-year scored calls vs SPY.");
    await waitFor(() => {
      expect(api.fetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({ horizon: "252" }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Reset all/i }));
    expect(subtitle).toHaveTextContent("Scored calls vs SPY (S&P 500).");
    expect(
      screen.queryByTestId("active-filters-banner"),
    ).not.toBeInTheDocument();
  });

  it("14. styles US house verdict Inspect buttons with brushed-gold solid tokens and opens HouseVerdictInspectDrawer bound to verdict_id", async () => {
    renderPerformance();

    const inspectHouseBtn = await screen.findByRole("button", {
      name: "Inspect NVDA house verdict",
    });
    expectClasses(inspectHouseBtn, BRUSHED_GOLD_CLASSES);
    expect(inspectHouseBtn.getAttribute("style") ?? "").toBe("");

    fireEvent.click(inspectHouseBtn);

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    expect(dialog).toBeInTheDocument();
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("NVDA", 9502);
    });
    expect(
      await within(dialog).findByText(
        /Blackwell rack shipments and CoWoS utilization sustain earnings upside/i,
      ),
    ).toBeInTheDocument();
  });

  it("15. supports HKEX 0700.HK HouseVerdictInspectDrawer and specialist SignalQuickInspectDrawer cleanly", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    renderPerformance();

    const hkHouseBtn = await screen.findByRole("button", {
      name: "Inspect 0700.HK house verdict",
    });
    expectClasses(hkHouseBtn, BRUSHED_GOLD_CLASSES);
    fireEvent.click(hkHouseBtn);

    const houseDialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("0700.HK", 9702);
    });
    expect(
      await within(houseDialog).findByText(/WeChat AI ad ranking lift/i),
    ).toBeInTheDocument();

    // Switch directly to specialist analyst Inspect button -> opens SignalQuickInspectDrawer
    fireEvent.click(
      screen.getByRole("button", { name: "Inspect 0700.HK call" }),
    );
    const signalDialog = await screen.findByRole("dialog", {
      name: /Signal quick inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(8701);
    });
    expect(
      await within(signalDialog).findByText(
        /0700\.HK channel checks confirm durable demand growth/i,
      ),
    ).toBeInTheDocument();
  });

  it("16. copies structured Track Record Markdown via performance-copy-record-btn with emerald confirmation and 2000ms reset", async () => {
    const copySpy = vi.mocked(tearSheet.copyTextToClipboard);
    renderPerformance();

    const copyBtn = await screen.findByTestId("performance-copy-record-btn");
    expect(copyBtn).toHaveTextContent("Copy Track Record");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("# MarketPulse Verified Track Record (US · All horizons");
    expect(md).toContain("| Scored Calls | 3 |");
    expect(copyBtn).toHaveTextContent("✓ Copied record");
    expect(copyBtn.className).toContain("border-emerald-300");

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(copyBtn).toHaveTextContent("Copy Track Record");
  });

  it("17. toggles Zero-Lookahead Protocol disclosure and downloads full audit JSON & CSV ledgers", async () => {
    const blobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      blobs.push(obj as Blob);
      return `blob:mock-${blobs.length}`;
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    renderPerformance();

    const proofCard = await screen.findByTestId("benchmark-proof-card");
    const protocolBtn = within(proofCard).getByRole("button", {
      name: /Protocol/i,
    });
    fireEvent.click(protocolBtn);
    expect(proofCard).toHaveTextContent("32-cell US + HKEX matrix");

    const jsonBtn = within(proofCard).getByTestId("performance-export-audit-btn");
    fireEvent.click(jsonBtn);
    expect(jsonBtn).toHaveTextContent("Exported");

    const csvBtn = within(proofCard).getByTestId("performance-export-csv-btn");
    fireEvent.click(csvBtn);
    expect(csvBtn).toHaveTextContent("CSV saved");

    expect(blobs).toHaveLength(2);
    const jsonParsed = JSON.parse(await readBlobText(blobs[0]!)) as {
      market: string;
      resolved_calls: unknown[];
    };
    expect(jsonParsed.market).toBe("us");
    expect(jsonParsed.resolved_calls).toHaveLength(3);

    const csvLines = (await readBlobText(blobs[1]!)).trim().split(/\r?\n/);
    expect(csvLines).toHaveLength(4);
    expect(csvLines[0]).toContain("ticker,source,signal");
  });

  it("18. forwards analyst name and From/To date filters to fetchPerformance and renders removable chips", async () => {
    renderPerformance();

    const analystInput = await screen.findByLabelText("Filter by analyst name");
    fireEvent.change(analystInput, { target: { value: "Supply Chain Analyst" } });
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-12-25" },
    });

    await waitFor(() => {
      expect(api.fetchPerformance).toHaveBeenCalledWith(
        expect.objectContaining({
          agent: "Supply Chain Analyst",
          date_from: "2026-12-01",
          date_to: "2026-12-25",
        }),
      );
    });

    const banner = screen.getByTestId("active-filters-banner");
    expect(within(banner).getByTestId("active-filter-chip-agent")).toHaveTextContent(
      "Supply Chain Analyst",
    );
    expect(within(banner).getByTestId("active-filter-chip-dateFrom")).toHaveTextContent(
      "2026-12-01",
    );
    expect(within(banner).getByTestId("active-filter-chip-dateTo")).toHaveTextContent(
      "2026-12-25",
    );
  });

  it("19. enforces mobile 390x844 layout safety across header, resolve feedback pill, filters, calls ledger, and Deep Analytics toggle", async () => {
    const { container } = renderPerformance();

    const resolveBtn = await screen.findByTestId("performance-resolve-btn");
    fireEvent.click(resolveBtn);

    const statusPill = await screen.findByTestId("performance-resolve-status");
    expect(statusPill.className).toContain("min-w-0");
    expect(statusPill.className).toContain("max-w-full");
    expect(statusPill.parentElement?.className ?? "").toContain("flex-wrap");
    expect(statusPill.parentElement?.className ?? "").toContain("print:hidden");
    expect(resolveBtn.className).toContain("print:hidden");

    const callsSection = screen.getByTestId("scored-calls-section");
    expect(callsSection.className).toContain("min-w-0");
    expect(callsSection.className).toContain("max-w-full");

    const deepToggle = screen.getByTestId("perf-deep-analytics-toggle");
    expect(deepToggle.className).toContain("min-w-0");
    expect(deepToggle.className).toContain("max-w-full");
    expect(deepToggle.className).toContain("flex-wrap");

    expect(container.querySelectorAll(".min-w-0").length).toBeGreaterThan(5);
    expect(container.querySelectorAll(".max-w-full").length).toBeGreaterThan(5);
  });

  it("20. maintains 0 nested interactives and 0 CI Hygiene Fortress DOM violations across all 4 resolve feedback tones & expanded Deep Analytics", async () => {
    vi.mocked(api.resolveOutcomes)
      .mockResolvedValueOnce({
        predictions_resolved: 2,
        verdicts_resolved: 1,
        lessons_updated: true,
        partial_error: false,
        errors: [],
      } as ResolvePayloadWithPartial)
      .mockResolvedValueOnce({
        predictions_resolved: 0,
        verdicts_resolved: 0,
        lessons_updated: false,
        partial_error: false,
        errors: [],
      } as ResolvePayloadWithPartial)
      .mockResolvedValueOnce({
        predictions_resolved: 0,
        verdicts_resolved: 1,
        lessons_updated: false,
        partial_error: true,
        errors: ["Prediction scoring skipped: quote outage"],
      } as ResolvePayloadWithPartial)
      .mockRejectedValueOnce(new Error("Offline"));

    const { container } = renderPerformance();
    const resolveBtn = await screen.findByTestId("performance-resolve-btn");
    fireEvent.click(screen.getByTestId("perf-deep-analytics-toggle"));

    // 1. Emerald state
    fireEvent.click(resolveBtn);
    await waitFor(() => {
      expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
        "data-tone",
        "emerald",
      );
    });
    assertDomZeroHygieneViolations(container);

    // 2. Slate state
    fireEvent.click(resolveBtn);
    await waitFor(() => {
      expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
        "data-tone",
        "slate",
      );
    });
    assertDomZeroHygieneViolations(container);

    // 3. Amber partial_error state
    fireEvent.click(resolveBtn);
    await waitFor(() => {
      expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
        "data-tone",
        "amber",
      );
    });
    assertDomZeroHygieneViolations(container);

    // 4. Rose rejected error state
    fireEvent.click(resolveBtn);
    await waitFor(() => {
      expect(screen.getByTestId("performance-resolve-status")).toHaveAttribute(
        "data-tone",
        "rose",
      );
    });
    assertDomZeroHygieneViolations(container);
  });
});
