/**
 * Cycle 226 — Track 226A (`307th` Vitest Suite, EXACTLY `20` tests):
 * End-to-end Frontend Verification for Cycle 225 Backend `GET /api/v1/signals/accuracy`
 * Transparency Fields (`scored_rate_pct`, `pending_predictions`, `directional_share_pct`)
 * and `?market=us|hk` Market Scoping across `types/api.ts`, `lib/api.ts`,
 * `AccuracyStats.tsx`, and `app/accuracy/page.tsx`.
 *
 * - Block 1 — Static Hygiene Guards (4 tests):
 *   1. Zero forbidden tokens across `AccuracyStats.tsx` and `app/accuracy/page.tsx`
 *   2. Strict Next.js 16 default-only export on `app/accuracy/page.tsx` + 0 sync setState in `useEffect`
 *   3. Zero private host paths, personal handles, and raw/duplicate checkmarks across owned files
 *   4. Contract wiring verification across `types/api.ts`, `lib/api.ts`, `AccuracyStats.tsx`, and `app/accuracy/page.tsx`
 * - Block 2 — Unit Tests on `fetchAccuracyStats` Market Scoping (4 tests):
 *   5. `fetchAccuracyStats()` & `fetchAccuracyStats(undefined)` -> `/signals/accuracy`
 *   6. `fetchAccuracyStats("hk")` & `fetchAccuracyStats(" HK ")` -> `/signals/accuracy?market=hk`
 *   7. `fetchAccuracyStats("us")` & `fetchAccuracyStats(" US ")` -> `/signals/accuracy?market=us`
 *   8. `fetchAccuracyStats("all")`, `" ALL "`, whitespace omitted + URI encoding for custom tokens
 * - Block 3 — Behavioral RTL Tests on `<AccuracyStatsDisplay />` (6 tests):
 *   9. Renders both `accuracy-scored-rate-pill` & `accuracy-directional-share-pill`
 *  10. Independent rendering & `0.0%` numeric boundaries
 *  11. Graceful omission when undefined/null/NaN with zero extra paragraphs
 *  12. `tabular-nums`, solid Light/Dark editorial classes, and zero forbidden DOM tokens
 *  13. Coexistence with Calibration Grade, Early sample, KPI tiles, sort bar & Copy Stats (.md)
 *  14. Mobile `390×844` wrap/clamp safety & 0 nested interactive controls
 * - Block 4 — Behavioral RTL Tests on `/accuracy` Market Scoping & Transparency (6 tests):
 *  15. Initial US mount invokes `fetchAccuracyStats("us")` & renders transparency KPI sub-labels
 *  16. Dynamic US <-> HKEX (`0700.HK`) market switch re-scopes `fetchAccuracyStats` & ledger
 *  17. Direct HKEX boot (`marketpulse-market = "hk"`) with `HK$` currency & `0700.HK` telemetry
 *  18. `pending_predictions` / `scored_rate_pct` / `directional_share_pct` in KPIs & Copy Audit (.md) + legacy fallback
 *  19. Zero nested interactive controls & zero forbidden DOM tokens across US/HKEX collapsed & expanded states
 *  20. Mobile `390×844` wrap/clamp safety across US & HKEX `/accuracy` views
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
import {
  AccuracyStatsDisplay,
  buildAccuracyStatsMarkdown,
} from "@/components/AccuracyStats";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  AccuracyStats,
  ChiefVerdictAccuracy,
  ReportDetail,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/accuracy",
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
    fetchAccuracyStats: vi.fn(),
    fetchChiefVerdictAccuracy: vi.fn(),
    fetchAblation: vi.fn(),
    fetchReports: vi.fn(),
    fetchReport: vi.fn(),
    fetchSignals: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignalPredictions: vi.fn(),
    fetchAgents: vi.fn(),
  };
});

// ── Static Paths & CI Hygiene Fortress Matchers ──────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const TYPES_API_PATH = path.join(SRC_ROOT, "types", "api.ts");
const LIB_API_PATH = path.join(SRC_ROOT, "lib", "api.ts");
const ACCURACY_STATS_PATH = path.join(
  SRC_ROOT,
  "components",
  "AccuracyStats.tsx",
);
const ACCURACY_PAGE_PATH = path.join(SRC_ROOT, "app", "accuracy", "page.tsx");
const SELF_TEST_PATH = path.join(
  SRC_ROOT,
  "tests",
  "accuracy-market-scoping-and-transparency.test.tsx",
);

const API_BASE = "http://localhost:8000/api/v1";

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate|zinc|amber|emerald|rose|red|green|muted)(?:-\d+)?\/[3-9][05]\b/;
const SHADCN_TRANSLUCENT_RE =
  /\b(?:bg-muted|ring-foreground|bg-input|bg-destructive|bg-background)\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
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

function assertDomHygieneClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);
  expect(root.textContent ?? "").not.toContain(RAW_CHECKMARK);

  for (const el of [
    root,
    ...Array.from(root.querySelectorAll<HTMLElement>("*")),
  ]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(SHADCN_TRANSLUCENT_RE);
  }
}

// ── Test Fixtures ────────────────────────────────────────────────────────────

function makeAccuracyStats(
  overrides: Partial<AccuracyStats> = {},
): AccuracyStats {
  return {
    total: 80,
    checked: 27,
    unchecked: 53,
    direction_correct: 21,
    direction_incorrect: 6,
    direction_accuracy_pct: 77.8,
    avg_absolute_error_pct: 2.15,
    by_signal_type: {
      FUNDAMENTAL_SHIFT: { total: 16, correct: 13, accuracy_pct: 81.3 },
      TECHNICAL_ONLY: { total: 11, correct: 8, accuracy_pct: 72.7 },
    },
    scored_rate_pct: 33.8,
    pending_predictions: 53,
    directional_share_pct: 70.8,
    ...overrides,
  };
}

const US_STATS: AccuracyStats = makeAccuracyStats();

const HK_STATS: AccuracyStats = {
  total: 40,
  checked: 24,
  unchecked: 16,
  direction_correct: 19,
  direction_incorrect: 5,
  direction_accuracy_pct: 79.2,
  avg_absolute_error_pct: 1.84,
  by_signal_type: {
    FUNDAMENTAL_SHIFT: { total: 14, correct: 12, accuracy_pct: 85.7 },
    MEDIA_NARRATIVE: { total: 10, correct: 7, accuracy_pct: 70.0 },
  },
  scored_rate_pct: 60.0,
  pending_predictions: 16,
  directional_share_pct: 83.3,
};

const US_REPORT: ReportDetail = {
  id: 901,
  sector_id: "ai_semiconductors",
  sector_name: "US AI & Semiconductors",
  created_at: "2026-12-18T10:00:00Z",
  status: "completed",
  confidence_score: 8.8,
  validation_status: "PASSED",
  news_used: 14,
  analysis: "## THESIS\nAI compute infrastructure demand remains robust.",
  validation: "All claims checked.",
  news_summary: "Supply chain bookings healthy.",
  predictions: [
    {
      id: 9101,
      signal_card_id: 7101,
      report_id: 901,
      ticker: "NVDA",
      price_at_report: 196.4,
      change_1w_at_report: 2.0,
      price_1w_later: 208.2,
      actual_change_1w: 6.0,
      checked_at: "2026-12-25T10:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+4% to +7%",
      ai_reasoning: "Blackwell rack deliveries lift datacenter margin.",
      ai_risk: "Export licensing shifts.",
    },
  ],
  prices_snapshot: [],
  technicals_snapshot: [],
  news_snapshot: [],
  filings_snapshot: [],
  timing_snapshot: {},
};

const HK_REPORT: ReportDetail = {
  ...US_REPORT,
  id: 902,
  sector_id: "hk_china_tech",
  sector_name: "HKEX China Tech",
  predictions: [
    {
      id: 9201,
      signal_card_id: 7201,
      report_id: 902,
      ticker: "0700.HK",
      price_at_report: 520.0,
      change_1w_at_report: 1.6,
      price_1w_later: 548.6,
      actual_change_1w: 5.5,
      checked_at: "2026-12-25T10:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+4% to +6%",
      ai_reasoning: "WeChat Video Accounts AI ad conversion lifts margin.",
      ai_risk: "Macro retail softness.",
    },
  ],
};

function makeChiefVerdict(market: string): ChiefVerdictAccuracy {
  const isHk = market === "hk";
  return {
    total: 4,
    checked: 3,
    correct: 2,
    hit_rate: 0.667,
    buy_calls: 3,
    sell_calls: 1,
    hold_calls: 0,
    recent: [
      {
        id: isHk ? 8201 : 8101,
        ticker: isHk ? "0700.HK" : "NVDA",
        run_id: isHk ? "run-hk-1" : "run-us-1",
        action: "BUY",
        conviction: 4,
        deciding_reason: isHk
          ? "HKEX Tencent cloud and ad monetization accelerate"
          : "US hyperscaler rack capex remains elevated",
        summary: "Desk consensus bullish",
        agreement: "aligned",
        dissent: "Valuation multiple",
        risk_assessment: "Bounded",
        analyst_count: 4,
        price_at_verdict: isHk ? 520.0 : 196.4,
        price_1w_later: isHk ? 548.6 : 208.2,
        actual_change_1w: isHk ? 5.5 : 6.0,
        checked_at: "2026-12-25T10:00:00Z",
        verdict_correct: true,
        created_at: "2026-12-18T10:00:00Z",
      },
    ],
  };
}

function setupAccuracyPageMocks(overrides?: {
  usStats?: AccuracyStats;
  hkStats?: AccuracyStats;
}) {
  const usPayload = overrides?.usStats ?? US_STATS;
  const hkPayload = overrides?.hkStats ?? HK_STATS;

  vi.mocked(api.fetchAccuracyStats).mockImplementation(async (market) => {
    if (market === "hk") return hkPayload;
    return usPayload;
  });
  vi.mocked(api.fetchChiefVerdictAccuracy).mockImplementation(async (market) =>
    makeChiefVerdict(market ?? "us"),
  );
  vi.mocked(api.fetchAblation).mockResolvedValue({
    total_reports_analyzed: 14,
    reports_with_pipeline_state: 14,
    retry_rate_pct: 14.3,
    avg_discrepancies_before: 1.7,
    avg_discrepancies_after: 0.5,
    discrepancy_reduction_pct: 70.6,
    intervention_rate_pct: 21.4,
    avg_citation_rate_pct: 93.5,
    summary_bullets: ["Claim validator cut factual discrepancies by 70.6%."],
  });
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: [US_REPORT, HK_REPORT].map((r) => ({
      id: r.id,
      sector_id: r.sector_id,
      sector_name: r.sector_name,
      created_at: r.created_at,
      status: r.status,
      confidence_score: r.confidence_score,
      validation_status: r.validation_status,
      news_used: r.news_used,
    })),
    total: 2,
    page: 1,
    page_size: 25,
  });
  vi.mocked(api.fetchReport).mockImplementation(async (id) =>
    id === HK_REPORT.id ? HK_REPORT : US_REPORT,
  );
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 50,
  });
}

function MarketSwitchHarness() {
  const { market, setMarket } = useMarket();
  return (
    <div>
      <div data-testid="test-market-controls">
        <span data-testid="test-active-market">{market}</span>
        <button
          type="button"
          data-testid="test-switch-us"
          onClick={() => setMarket("us")}
        >
          Switch US
        </button>
        <button
          type="button"
          data-testid="test-switch-hk"
          onClick={() => setMarket("hk")}
        >
          Switch HK
        </button>
      </div>
      <AccuracyPage />
    </div>
  );
}

function renderAccuracyPage(withSwitcher = false) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        {withSwitcher ? <MarketSwitchHarness /> : <AccuracyPage />}
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  vi.clearAllMocks();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
  setupAccuracyPageMocks();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Hygiene Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static hygiene guards on owned Track 226A files (4 tests)", () => {
  // 1
  it("1. enforces 0 forbidden CI Fortress tokens across AccuracyStats.tsx and app/accuracy/page.tsx", () => {
    // Non-vacuity positive & negative fixtures
    expect(COLOR_MIX_RE.test("color-mix(in srgb, red 10%, white)")).toBe(true);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(
      true,
    );
    expect(
      BACKDROP_BLUR_RE.test(
        `className="${["backdrop", "blur", "md"].join("-")}"`,
      ),
    ).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-amber-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-emerald-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-slate-50/80")).toBe(true);
    expect(SHADCN_TRANSLUCENT_RE.test("ring-foreground/10")).toBe(true);
    expect(
      NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-slate-100 dark:bg-[#1e293b]"),
    ).toBe(false);

    for (const filePath of [ACCURACY_STATS_PATH, ACCURACY_PAGE_PATH]) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const base = path.basename(filePath);
      expect(stripped, `${base} 0 color-mix(`).not.toMatch(COLOR_MIX_RE);
      expect(stripped, `${base} 0 .al-glass`).not.toMatch(AL_GLASS_RE);
      expect(stripped, `${base} 0 backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, `${base} 0 /10|/15|/20`).not.toMatch(
        TRANSLUCENT_10_15_20_RE,
      );
      expect(stripped, `${base} 0 dark:bg-*-950/`).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
      expect(stripped, `${base} 0 non-scrim translucent bg`).not.toMatch(
        NON_SCRIM_TRANSLUCENT_BG_RE,
      );
      expect(stripped, `${base} 0 translucent shadcn tokens`).not.toMatch(
        SHADCN_TRANSLUCENT_RE,
      );
    }
  });

  // 2
  it("2. enforces strict Next.js 16 default-only export on app/accuracy/page.tsx and 0 sync setState in useEffect", async () => {
    const mod = await import("@/app/accuracy/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const pageSource = fs.readFileSync(ACCURACY_PAGE_PATH, "utf8");
    expect(pageSource).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m,
    );
    expect(pageSource).toMatch(/^\s*export\s+default\s+function\s+AccuracyPage/m);

    for (const filePath of [ACCURACY_STATS_PATH, ACCURACY_PAGE_PATH]) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const bodies = extractUseEffectBodies(stripped);
      expect(bodies.length).toBeGreaterThan(0);
      for (const body of bodies) {
        expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }
  });

  // 3
  it("3. enforces 0 private host paths, 0 personal handles, and 0 raw/duplicate checkmarks across all owned files", () => {
    const ownedFiles = [
      TYPES_API_PATH,
      LIB_API_PATH,
      ACCURACY_STATS_PATH,
      ACCURACY_PAGE_PATH,
      SELF_TEST_PATH,
    ];
    for (const filePath of ownedFiles) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows host path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${base} macOS host path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux host path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} duplicate checkmarks`).not.toContain(DOUBLE_CHECK);
      expect(raw, `${base} raw checkmark glyph`).not.toContain(RAW_CHECKMARK);
    }
  });

  // 4
  it("4. verifies Cycle 226 transparency contract wiring across types/api.ts, lib/api.ts, AccuracyStats.tsx, and app/accuracy/page.tsx", () => {
    const typesSrc = fs.readFileSync(TYPES_API_PATH, "utf8");
    expect(typesSrc).toContain("scored_rate_pct?: number | null;");
    expect(typesSrc).toContain("pending_predictions?: number;");
    expect(typesSrc).toContain("directional_share_pct?: number | null;");

    const libSrc = fs.readFileSync(LIB_API_PATH, "utf8");
    expect(libSrc).toContain(
      "export function fetchAccuracyStats(market?: string): Promise<AccuracyStats>",
    );
    expect(libSrc).toContain("`/signals/accuracy${qs}`");

    const statsSrc = fs.readFileSync(ACCURACY_STATS_PATH, "utf8");
    expect(statsSrc).toContain('data-testid="accuracy-scored-rate-pill"');
    expect(statsSrc).toContain('data-testid="accuracy-directional-share-pill"');
    expect(statsSrc).toContain("tabular-nums");

    const pageSrc = fs.readFileSync(ACCURACY_PAGE_PATH, "utf8");
    expect(pageSrc).toContain("fetchAccuracyStats(marketScope)");
    expect(pageSrc).toContain("scored_rate_pct");
    expect(pageSrc).toContain("pending_predictions");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Unit Tests on `fetchAccuracyStats` Market Scoping (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — fetchAccuracyStats market-scoping unit tests (4 tests)", () => {
  async function getRealFetchAccuracyStats() {
    const actual =
      await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
    return actual.fetchAccuracyStats;
  }

  function stubJsonFetch(payload: unknown) {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(payload),
    } as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  // 5
  it("5. calls GET /api/v1/signals/accuracy with zero query string when invoked with no args or undefined and parses transparency fields", async () => {
    const realFetchAccuracyStats = await getRealFetchAccuracyStats();
    const fetchMock = stubJsonFetch(US_STATS);

    const res0 = await realFetchAccuracyStats();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_BASE}/signals/accuracy`);
    expect(res0.scored_rate_pct).toBe(33.8);
    expect(res0.pending_predictions).toBe(53);
    expect(res0.directional_share_pct).toBe(70.8);

    await realFetchAccuracyStats(undefined);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(`${API_BASE}/signals/accuracy`);
  });

  // 6
  it('6. calls GET /api/v1/signals/accuracy?market=hk for "hk" and trims/lowercases " HK "', async () => {
    const realFetchAccuracyStats = await getRealFetchAccuracyStats();
    const fetchMock = stubJsonFetch(HK_STATS);

    const hkResult = await realFetchAccuracyStats("hk");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `${API_BASE}/signals/accuracy?market=hk`,
    );
    expect(hkResult.scored_rate_pct).toBe(60.0);
    expect(hkResult.pending_predictions).toBe(16);

    await realFetchAccuracyStats("  HK  ");
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      `${API_BASE}/signals/accuracy?market=hk`,
    );
  });

  // 7
  it('7. calls GET /api/v1/signals/accuracy?market=us for "us" and trims/lowercases " US "', async () => {
    const realFetchAccuracyStats = await getRealFetchAccuracyStats();
    const fetchMock = stubJsonFetch(US_STATS);

    await realFetchAccuracyStats("us");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `${API_BASE}/signals/accuracy?market=us`,
    );

    await realFetchAccuracyStats(" US ");
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      `${API_BASE}/signals/accuracy?market=us`,
    );
  });

  // 8
  it('8. omits ?market= cleanly for "all", " ALL ", and empty/whitespace inputs while URI-encoding non-empty markets', async () => {
    const realFetchAccuracyStats = await getRealFetchAccuracyStats();
    const fetchMock = stubJsonFetch(US_STATS);

    await realFetchAccuracyStats("all");
    await realFetchAccuracyStats(" ALL ");
    await realFetchAccuracyStats("");
    await realFetchAccuracyStats("   ");
    await realFetchAccuracyStats("hk/main");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${API_BASE}/signals/accuracy`);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(`${API_BASE}/signals/accuracy`);
    expect(fetchMock.mock.calls[2]?.[0]).toBe(`${API_BASE}/signals/accuracy`);
    expect(fetchMock.mock.calls[3]?.[0]).toBe(`${API_BASE}/signals/accuracy`);
    expect(fetchMock.mock.calls[4]?.[0]).toBe(
      `${API_BASE}/signals/accuracy?market=hk%2Fmain`,
    );
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Tests on <AccuracyStatsDisplay /> (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — <AccuracyStatsDisplay /> transparency pills & solid craft (6 tests)", () => {
  // 9
  it("9. renders accuracy-scored-rate-pill (33.8% scored) and accuracy-directional-share-pill (70.8% directional) inside the overall card header", () => {
    render(<AccuracyStatsDisplay stats={makeAccuracyStats()} />);

    const overallCard = screen.getByTestId("accuracy-stats-overall-card");
    const scoredPill = within(overallCard).getByTestId(
      "accuracy-scored-rate-pill",
    );
    const dirPill = within(overallCard).getByTestId(
      "accuracy-directional-share-pill",
    );

    expect(scoredPill.tagName).toBe("SPAN");
    expect(scoredPill).toHaveTextContent("33.8% scored");
    expect(dirPill.tagName).toBe("SPAN");
    expect(dirPill).toHaveTextContent("70.8% directional");
  });

  // 10
  it("10. renders each transparency pill independently when the other is null/undefined, including 0.0% boundary values", () => {
    const { rerender } = render(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({
          scored_rate_pct: 0,
          directional_share_pct: null,
        })}
      />,
    );

    expect(screen.getByTestId("accuracy-scored-rate-pill")).toHaveTextContent(
      "0.0% scored",
    );
    expect(
      screen.queryByTestId("accuracy-directional-share-pill"),
    ).not.toBeInTheDocument();

    rerender(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({
          scored_rate_pct: undefined,
          directional_share_pct: 100,
        })}
      />,
    );

    expect(
      screen.queryByTestId("accuracy-scored-rate-pill"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("accuracy-directional-share-pill"),
    ).toHaveTextContent("100.0% directional");
  });

  // 11
  it("11. omits both transparency pills cleanly when undefined, null, or NaN without adding extra paragraphs", () => {
    const legacyStats: AccuracyStats = {
      total: 24,
      checked: 18,
      unchecked: 6,
      direction_correct: 14,
      direction_incorrect: 4,
      direction_accuracy_pct: 77.8,
      avg_absolute_error_pct: 2.35,
      by_signal_type: {
        earnings: { total: 10, correct: 8, accuracy_pct: 80.0 },
      },
    };

    const { container, rerender } = render(
      <AccuracyStatsDisplay stats={legacyStats} />,
    );
    expect(
      screen.queryByTestId("accuracy-scored-rate-pill"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-directional-share-pill"),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll("p")).toHaveLength(0);

    rerender(
      <AccuracyStatsDisplay
        stats={{
          ...legacyStats,
          scored_rate_pct: null,
          directional_share_pct: Number.NaN,
        }}
      />,
    );
    expect(
      screen.queryByTestId("accuracy-scored-rate-pill"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-directional-share-pill"),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll("p")).toHaveLength(0);
  });

  // 12
  it("12. styles both transparency pills with tabular-nums, solid Light/Dark editorial surfaces, and zero forbidden DOM tokens", () => {
    const { container } = render(
      <AccuracyStatsDisplay stats={makeAccuracyStats()} />,
    );

    const scoredPill = screen.getByTestId("accuracy-scored-rate-pill");
    const dirPill = screen.getByTestId("accuracy-directional-share-pill");

    for (const pill of [scoredPill, dirPill]) {
      expect(pill.className).toContain("tabular-nums");
      expect(pill.className).toContain("border-slate-300");
      expect(pill.className).toContain("bg-slate-100");
      expect(pill.className).toContain("text-slate-700");
      expect(pill.className).toContain("dark:border-slate-700");
      expect(pill.className).toContain("dark:bg-[#1e293b]");
      expect(pill.className).toContain("dark:text-slate-200");
    }

    assertDomHygieneClean(container);
  });

  // 13
  it("13. coexists cleanly alongside Grade A pill, Early sample pill, 4 magnetic KPI tiles, signal-type sort bar, and Copy Stats (.md)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const stats = makeAccuracyStats();
    const { container } = render(<AccuracyStatsDisplay stats={stats} />);

    expect(screen.getByTestId("accuracy-stats-grade-pill")).toHaveTextContent(
      "Grade A · Institutional Edge",
    );
    expect(
      screen.getByTestId("accuracy-stats-early-sample-pill"),
    ).toHaveTextContent("Early sample · 27 checked");
    expect(screen.getByTestId("accuracy-scored-rate-pill")).toHaveTextContent(
      "33.8% scored",
    );
    expect(
      screen.getByTestId("accuracy-directional-share-pill"),
    ).toHaveTextContent("70.8% directional");
    expect(container.querySelectorAll(".al-magnetic-card")).toHaveLength(4);

    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-stats-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(
      buildAccuracyStatsMarkdown(stats, { sortBy: "accuracy" }),
    );
  });

  // 14
  it("14. enforces 390×844 mobile wrap/clamp safety and 0 nested interactive controls with transparency pills rendered", () => {
    const { container } = render(
      <AccuracyStatsDisplay stats={makeAccuracyStats()} />,
    );

    const root = screen.getByTestId("accuracy-stats-display");
    const overallCard = screen.getByTestId("accuracy-stats-overall-card");
    const scoredPill = screen.getByTestId("accuracy-scored-rate-pill");
    const dirPill = screen.getByTestId("accuracy-directional-share-pill");

    for (const el of [root, overallCard, scoredPill, dirPill]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }
    expect(scoredPill.parentElement?.className).toContain("flex-wrap");
    expect(scoredPill.querySelector("a, button")).toBeNull();
    expect(dirPill.querySelector("a, button")).toBeNull();

    assertDomHygieneClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — Behavioral RTL Tests on `/accuracy` Market Scoping & Transparency (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — /accuracy market scoping (US <-> HKEX 0700.HK) & transparency (6 tests)", () => {
  // 15
  it('15. invokes fetchAccuracyStats("us") on initial US mount and renders US scored-rate, pending_predictions, directional-share, and NVDA ledger', async () => {
    renderAccuracyPage();

    await waitFor(() => {
      expect(api.fetchAccuracyStats).toHaveBeenCalledWith("us");
    });

    const scoredSub = await screen.findByTestId("accuracy-page-scored-rate");
    expect(scoredSub).toHaveTextContent("33.8% scored · 53 pending");
    expect(scoredSub.className).toContain("tabular-nums");

    const dirSub = screen.getByTestId("accuracy-page-directional-share");
    expect(dirSub).toHaveTextContent("21 correct · 70.8% directional");
    expect(dirSub.className).toContain("tabular-nums");

    const kpiCards = screen.getAllByTestId("accuracy-kpi-card");
    expect(kpiCards).toHaveLength(4);
    expect(kpiCards[0]).toHaveTextContent("80");
    expect(kpiCards[1]).toHaveTextContent("27/80");
    expect(kpiCards[2]).toHaveTextContent("77.8%");

    const nvdaCard = await screen.findByTestId("accuracy-prediction-card-9101");
    expect(nvdaCard).toHaveTextContent("NVDA");
    expect(nvdaCard).toHaveTextContent("$196.40 at report -> $208.20");
  });

  // 16
  it('16. switches dynamically US <-> HKEX (0700.HK): re-fetches fetchAccuracyStats("hk"), updates KPIs & ledger to HK$, then restores US', async () => {
    renderAccuracyPage(true);

    await screen.findByTestId("accuracy-prediction-card-9101");
    expect(api.fetchAccuracyStats).toHaveBeenCalledWith("us");
    expect(screen.getByTestId("accuracy-page-scored-rate")).toHaveTextContent(
      "33.8% scored · 53 pending",
    );

    // Switch US -> HKEX
    fireEvent.click(screen.getByTestId("test-switch-hk"));

    await waitFor(() => {
      expect(api.fetchAccuracyStats).toHaveBeenCalledWith("hk");
      expect(screen.getByTestId("accuracy-page-scored-rate")).toHaveTextContent(
        "60.0% scored · 16 pending",
      );
      expect(
        screen.getByTestId("accuracy-page-directional-share"),
      ).toHaveTextContent("19 correct · 83.3% directional");
    });
    expect(
      await screen.findByTestId("accuracy-prediction-card-9201"),
    ).toHaveTextContent("0700.HK");
    expect(
      screen.getByTestId("accuracy-prediction-card-9201"),
    ).toHaveTextContent("HK$520.00 at report -> HK$548.60");

    // Switch HKEX -> US
    fireEvent.click(screen.getByTestId("test-switch-us"));
    await waitFor(() => {
      expect(
        screen.getByTestId("accuracy-prediction-card-9101"),
      ).toHaveTextContent("NVDA");
      expect(screen.getByTestId("accuracy-page-scored-rate")).toHaveTextContent(
        "33.8% scored · 53 pending",
      );
    });
  });

  // 17
  it('17. hydrates directly into HKEX market (localStorage "hk"), calling fetchAccuracyStats("hk") and rendering 0700.HK with HK$ currency', async () => {
    window.localStorage.setItem("marketpulse-market", "hk");

    renderAccuracyPage();

    await waitFor(() => {
      expect(api.fetchAccuracyStats).toHaveBeenCalledWith("hk");
      expect(api.fetchChiefVerdictAccuracy).toHaveBeenCalledWith("hk");
    });

    const hkCard = await screen.findByTestId("accuracy-prediction-card-9201");
    expect(hkCard).toHaveTextContent("0700.HK");
    expect(hkCard).toHaveTextContent("HK$520.00 at report -> HK$548.60");

    const kpiCards = screen.getAllByTestId("accuracy-kpi-card");
    expect(kpiCards[0]).toHaveTextContent("40");
    expect(kpiCards[1]).toHaveTextContent("24/40");
    expect(kpiCards[1]).toHaveTextContent("60.0% scored · 16 pending");
    expect(kpiCards[2]).toHaveTextContent("79.2%");
    expect(kpiCards[2]).toHaveTextContent("19 correct · 83.3% directional");
  });

  // 18
  it("18. reflects pending_predictions, scored_rate_pct, and directional_share_pct in Copy Audit (.md) and falls back cleanly on legacy payloads", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const first = renderAccuracyPage();
    await screen.findByTestId("accuracy-page-scored-rate");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const enrichedMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(enrichedMd).toContain(
      "**Overall Accuracy:** 77.8% (21 correct · 70.8% directional)",
    );
    expect(enrichedMd).toContain(
      "**Checked / Total Calls:** 27/80 (53 pending · 33.8% scored)",
    );
    first.unmount();

    // Legacy payload without additive optional fields stays clean & exact
    copySpy.mockClear();
    const legacyUs: AccuracyStats = {
      total: 12,
      checked: 8,
      unchecked: 4,
      direction_correct: 6,
      direction_incorrect: 2,
      direction_accuracy_pct: 75.0,
      avg_absolute_error_pct: 2.15,
      by_signal_type: {},
    };
    setupAccuracyPageMocks({ usStats: legacyUs });
    renderAccuracyPage();

    await screen.findByTestId("accuracy-prediction-card-9101");
    expect(
      screen.queryByTestId("accuracy-page-scored-rate"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-page-directional-share"),
    ).not.toBeInTheDocument();
    expect(screen.getAllByTestId("accuracy-kpi-card")[1]).toHaveTextContent(
      "4 pending",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });
    const legacyMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(legacyMd).toContain("**Overall Accuracy:** 75.0% (6 correct)");
    expect(legacyMd).toContain("**Checked / Total Calls:** 8/12 (4 pending)");
  });

  // 19
  it("19. enforces 0 nested interactive controls and 0 forbidden DOM tokens across US and HKEX /accuracy views (collapsed & expanded Deep Audit)", async () => {
    const { container } = renderAccuracyPage(true);

    await screen.findByTestId("accuracy-prediction-card-9101");
    assertDomHygieneClean(container);

    // Expand Deep Audit on US view
    fireEvent.click(screen.getByTestId("accuracy-deep-audit-toggle"));
    await screen.findByTestId("accuracy-ablation-section");
    assertDomHygieneClean(container);

    // Switch to HKEX and audit rendered DOM again
    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await screen.findByTestId("accuracy-prediction-card-9201");
    assertDomHygieneClean(container);
  });

  // 20
  it("20. enforces 390×844 mobile wrap/clamp safety across US and HKEX /accuracy views", async () => {
    const { container } = renderAccuracyPage(true);

    await screen.findByTestId("accuracy-prediction-card-9101");

    const pageRoot = container.querySelector<HTMLElement>(".overflow-x-clip");
    expect(pageRoot).not.toBeNull();
    expect(pageRoot?.className).toContain("min-w-0");
    expect(pageRoot?.className).toContain("max-w-full");

    const headerActions = screen.getByTestId("accuracy-header-actions");
    expect(headerActions.className).toContain("flex-wrap");
    expect(headerActions.className).toContain("min-w-0");
    expect(headerActions.className).toContain("max-w-full");

    const filterBar = screen.getByTestId("accuracy-outcome-filter-bar");
    expect(filterBar.className).toContain("flex-wrap");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");

    for (const card of screen.getAllByTestId("accuracy-kpi-card")) {
      expect(card.className).toContain("min-w-0");
      expect(card.className).toContain("max-w-full");
    }

    // Switch to HKEX and confirm mobile-safe clamping persists
    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await screen.findByTestId("accuracy-prediction-card-9201");
    for (const card of screen.getAllByTestId("accuracy-kpi-card")) {
      expect(card.className).toContain("min-w-0");
      expect(card.className).toContain("max-w-full");
    }
  });
});
