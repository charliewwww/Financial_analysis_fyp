/**
 * MarketPulse Cycle 243 — Track 243A (357th Vitest Suite — EXACTLY 20 tests):
 * - Block 1 (4 tests): Backend `accuracy_resolver.py` static hardening contracts
 *   (shared `prediction_resolver` helpers, `_verdict_age_days` ISO-Z safety,
 *   HKEX canonicalization before `price_cache` lookup, `_is_finite_real` finite
 *   non-bool numeric guard in `build_metrics_lessons`, and 5-test pytest guard).
 * - Block 2 (10 tests): Rendered `<AccuracyPage />` Sample Maturity Badge
 *   (`data-testid="accuracy-sample-maturity-pill"`) across all 3 tiers (`0/30`,
 *   `12/30` early sample, `35` statistically meaningful), boundary transitions
 *   (`29` -> `30`), loading & malformed count resilience, `Copy Audit (.md)`
 *   Sample Maturity synchronization, US <-> HKEX (`0700.HK`) market parity,
 *   and coexistence with existing ledger/header controls.
 * - Block 3 (6 tests): Strict Next.js 16 default-only export on
 *   `app/accuracy/page.tsx`, full 13-Layer CI Fortress static + rendered DOM
 *   audits, `390x844` mobile horizontal-overflow safety, zero nested
 *   interactives, and privacy/hygiene guards across all 4 owned Track 243A files.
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

vi.mock("@/lib/api", () => ({
  fetchAccuracyStats: vi.fn(),
  fetchChiefVerdictAccuracy: vi.fn(),
  fetchAblation: vi.fn(),
  fetchReports: vi.fn(),
  fetchReport: vi.fn(),
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignalPredictions: vi.fn(),
  fetchAgents: vi.fn(),
}));

// ── Paths & 13-Layer CI Fortress Regexes ─────────────────────────────────────

const FRONTEND_ROOT = process.cwd();
const REPO_ROOT = path.resolve(FRONTEND_ROOT, "..");
const ACCURACY_RESOLVER_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "accuracy_resolver.py",
);
const ACCURACY_RESOLVER_TEST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_accuracy_resolver_hardening.py",
);
const ACCURACY_PAGE_PATH = path.join(
  FRONTEND_ROOT,
  "src",
  "app",
  "accuracy",
  "page.tsx",
);
const SELF_SUITE_PATH = path.join(
  FRONTEND_ROOT,
  "src",
  "tests",
  "accuracy-resolver-and-sample-maturity.test.tsx",
);

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const LAYER_12B_NON_SCRIM_ALPHA_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rgba", "hsla"].join("|")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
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

function assertDomThirteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(RAW_CHECKMARK);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const html = root.innerHTML;
  expect(html).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  expect(html).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  expect(html).not.toMatch(COLOR_MIX_RE);
  expect(html).not.toMatch(AL_GLASS_RE);
  expect(html).not.toMatch(BACKDROP_BLUR_RE);
  expect(html).not.toMatch(BACKDROP_FILTER_RE);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";
    for (const val of [cls, style]) {
      expect(val).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(val).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(val).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(val).not.toMatch(COLOR_MIX_RE);
      expect(val).not.toMatch(BACKDROP_FILTER_RE);
    }
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
    for (const match of ` ${cls} `.matchAll(LAYER_12B_NON_SCRIM_ALPHA_GLOBAL_RE)) {
      if (!ALLOWED_SCRIM_RE.test(match[1])) {
        throw new Error(
          `Unexpected /NN opacity token "${match[1]}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
        );
      }
    }
  }
}

// ── Fixtures ─────────────────────────────────────────────────────────────────

function makeStats(overrides: Partial<AccuracyStats> = {}): AccuracyStats {
  const checked = overrides.checked ?? 12;
  const total = overrides.total ?? Math.max(checked + 8, 20);
  const unchecked = overrides.unchecked ?? Math.max(0, total - checked);
  const directionCorrect =
    overrides.direction_correct ?? Math.round(checked * 0.75);
  return {
    total,
    checked,
    unchecked,
    direction_correct: directionCorrect,
    direction_incorrect: Math.max(0, checked - directionCorrect),
    direction_accuracy_pct:
      checked > 0 ? Number(((directionCorrect / checked) * 100).toFixed(1)) : null,
    avg_absolute_error_pct: checked > 0 ? 1.92 : null,
    by_signal_type:
      checked > 0
        ? {
            FUNDAMENTAL_SHIFT: {
              total: checked,
              correct: directionCorrect,
              accuracy_pct: Number(((directionCorrect / checked) * 100).toFixed(1)),
            },
          }
        : {},
    scored_rate_pct:
      total > 0 ? Number(((checked / total) * 100).toFixed(1)) : 0,
    pending_predictions: unchecked,
    directional_share_pct: checked > 0 ? 75.0 : null,
    ...overrides,
  };
}

const US_REPORT: ReportDetail = {
  id: 2431,
  sector_id: "ai_semiconductors",
  sector_name: "US AI & Semiconductors",
  created_at: "2026-12-18T10:00:00Z",
  status: "completed",
  confidence_score: 8.7,
  validation_status: "PASSED",
  news_used: 12,
  analysis: "## THESIS\nDatacenter compute demand holds firm.",
  validation: "Claims verified.",
  news_summary: "Supply chain constructive.",
  predictions: [
    {
      id: 24301,
      signal_card_id: 84301,
      report_id: 2431,
      ticker: "NVDA",
      price_at_report: 196.4,
      change_1w_at_report: 1.8,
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
  id: 2432,
  sector_id: "hk_china_tech",
  sector_name: "HKEX China Tech",
  predictions: [
    {
      id: 24302,
      signal_card_id: 84302,
      report_id: 2432,
      ticker: "0700.HK",
      price_at_report: 388.4,
      change_1w_at_report: 1.4,
      price_1w_later: 418.0,
      actual_change_1w: 7.6,
      checked_at: "2026-12-25T10:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+4% to +6%",
      ai_reasoning: "WeChat AI ad conversion lifts gross margin.",
      ai_risk: "Macro retail softness.",
    },
  ],
};

function makeChiefVerdict(market = "us"): ChiefVerdictAccuracy {
  const isHk = market === "hk";
  return {
    total: 5,
    checked: 4,
    correct: 3,
    hit_rate: 0.75,
    buy_calls: 3,
    sell_calls: 1,
    hold_calls: 1,
    recent: [
      {
        id: isHk ? 9432 : 9431,
        ticker: isHk ? "0700.HK" : "NVDA",
        run_id: isHk ? "run-hk-243" : "run-us-243",
        action: "BUY",
        conviction: 4,
        deciding_reason: isHk
          ? "HKEX Tencent cloud & ad monetization accelerate"
          : "US datacenter rack demand stays ahead of supply",
        summary: "Desk consensus bullish",
        agreement: "aligned",
        dissent: "Valuation multiple",
        risk_assessment: "Bounded",
        analyst_count: 4,
        price_at_verdict: isHk ? 388.4 : 196.4,
        price_1w_later: isHk ? 418.0 : 208.2,
        actual_change_1w: isHk ? 7.6 : 6.0,
        checked_at: "2026-12-25T10:00:00Z",
        verdict_correct: true,
        created_at: "2026-12-18T10:00:00Z",
      },
    ],
  };
}

function setupMocks(overrides?: {
  usStats?: AccuracyStats;
  hkStats?: AccuracyStats;
  statsPromise?: Promise<AccuracyStats>;
}) {
  const usPayload = overrides?.usStats ?? makeStats({ checked: 12, total: 20 });
  const hkPayload = overrides?.hkStats ?? makeStats({ checked: 12, total: 18 });

  vi.mocked(api.fetchAccuracyStats).mockImplementation((market) => {
    if (overrides?.statsPromise) return overrides.statsPromise;
    return Promise.resolve(market === "hk" ? hkPayload : usPayload);
  });
  vi.mocked(api.fetchChiefVerdictAccuracy).mockImplementation((market) =>
    Promise.resolve(makeChiefVerdict(market ?? "us")),
  );
  vi.mocked(api.fetchAblation).mockResolvedValue({
    total_reports_analyzed: 16,
    reports_with_pipeline_state: 16,
    retry_rate_pct: 12.5,
    avg_discrepancies_before: 1.8,
    avg_discrepancies_after: 0.5,
    discrepancy_reduction_pct: 72.2,
    intervention_rate_pct: 18.8,
    avg_citation_rate_pct: 94.1,
    summary_bullets: ["Claim validator cut factual discrepancies by 72.2%."],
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
  vi.mocked(api.fetchReport).mockImplementation((id) =>
    Promise.resolve(id === HK_REPORT.id ? HK_REPORT : US_REPORT),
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
      <span data-testid="test-current-market">{market}</span>
      <button
        type="button"
        data-testid="test-to-hk"
        onClick={() => setMarket("hk")}
      >
        HK
      </button>
      <button
        type="button"
        data-testid="test-to-us"
        onClick={() => setMarket("us")}
      >
        US
      </button>
      <AccuracyPage />
    </div>
  );
}

let activeClients: QueryClient[] = [];

function renderAccuracyPage(withSwitcher = false) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClients.push(qc);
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
  vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
  setupMocks();
});

afterEach(() => {
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — BACKEND accuracy_resolver.py STATIC HARDENING CONTRACTS (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — accuracy_resolver.py static hardening contracts (4 tests)", () => {
  const resolverSrc = fs.readFileSync(ACCURACY_RESOLVER_PY_PATH, "utf8");
  const backendTestSrc = fs.readFileSync(
    ACCURACY_RESOLVER_TEST_PY_PATH,
    "utf8",
  );

  it("1. imports shared hardening helpers (_cache_key, _canonicalize_ticker, _is_valid_price, _parse_source_datetime) and math in accuracy_resolver.py", () => {
    expect(resolverSrc).toContain("import math");
    expect(resolverSrc).toContain("from app.services.prediction_resolver import (");
    for (const helper of [
      "_as_outcome",
      "_cache_key",
      "_canonicalize_ticker",
      "_invoke_fetcher",
      "_is_valid_price",
      "_parse_source_datetime",
    ]) {
      expect(resolverSrc).toContain(helper);
    }
  });

  it("2. delegates _verdict_age_days to _parse_source_datetime and canonicalizes tickers before price_cache lookup and _invoke_fetcher", () => {
    expect(resolverSrc).toMatch(
      /def _verdict_age_days[\s\S]*?_parse_source_datetime\(created_at\)/,
    );

    const cacheInitIdx = resolverSrc.indexOf(
      "price_cache: dict[str, dict[str, Any]] = {}",
    );
    const canonIdx = resolverSrc.indexOf(
      'ticker = _canonicalize_ticker(row.get("ticker"))',
    );
    const asOfIdx = resolverSrc.indexOf(
      "as_of = _parse_source_datetime(created)",
    );
    const keyIdx = resolverSrc.indexOf(
      "key = _cache_key(ticker, as_of, HORIZON_TRADING_DAYS)",
    );
    const invokeIdx = resolverSrc.indexOf(
      "_invoke_fetcher, fetch, ticker, as_of",
    );
    const validPriceIdx = resolverSrc.indexOf("if not _is_valid_price(price):");

    expect(cacheInitIdx).toBeGreaterThan(-1);
    expect(canonIdx).toBeGreaterThan(cacheInitIdx);
    expect(asOfIdx).toBeGreaterThan(canonIdx);
    expect(keyIdx).toBeGreaterThan(asOfIdx);
    expect(invokeIdx).toBeGreaterThan(keyIdx);
    expect(validPriceIdx).toBeGreaterThan(invokeIdx);
  });

  it("3. enforces _is_finite_real non-bool finite guard across build_metrics_lessons numeric fields", () => {
    expect(resolverSrc).toContain("def _is_finite_real(");
    expect(resolverSrc).toContain("not isinstance(value, bool)");
    expect(resolverSrc).toContain("math.isfinite(value)");

    // Definition + hit_rate, w_low, w_high, p_val, always_up, momentum, excess, rate, brier, by_market, refresh hit
    const usages = resolverSrc.match(/_is_finite_real\(/g) ?? [];
    expect(usages.length).toBeGreaterThanOrEqual(11);
  });

  it("4. verifies backend/tests/test_accuracy_resolver_hardening.py defines exactly 5 pytest tests with zero private paths", () => {
    const testDefs = backendTestSrc.match(/^(?:async )?def test_/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    for (const src of [resolverSrc, backendTestSrc]) {
      expect(src).not.toContain(FORBIDDEN_WIN_PATH);
      expect(src).not.toContain(FORBIDDEN_MAC_PATH);
      expect(src).not.toContain(FORBIDDEN_HOME_PATH);
      expect(src.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — RENDERED <AccuracyPage /> SAMPLE MATURITY BADGE & COPY AUDIT (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — <AccuracyPage /> Sample Maturity Badge & Copy Audit (.md) (10 tests)", () => {
  it("5. renders solid neutral slate pill 'Awaiting 5d settlement · 0/30' when scored === 0", async () => {
    setupMocks({
      usStats: makeStats({ checked: 0, total: 10, unchecked: 10 }),
    });

    renderAccuracyPage();

    const pill = await screen.findByTestId("accuracy-sample-maturity-pill");
    expect(pill).toHaveAttribute("data-maturity-tier", "pending");
    expect(pill).toHaveAttribute("data-scored", "0");
    expect(pill).toHaveTextContent("Awaiting 5d settlement · 0/30");
    expect(pill.className).toContain("border-slate-300");
    expect(pill.className).toContain("bg-slate-100");
    expect(pill.className).toContain("text-slate-700");
    expect(pill.className).toContain("dark:border-slate-700");
    expect(pill.className).toContain("dark:bg-[#1e293b]");
    expect(pill.className).toContain("dark:text-slate-200");
    expect(pill.className).toContain("tabular-nums");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    expect(pill.textContent).not.toContain(RAW_CHECKMARK);
  });

  it("6. renders solid brushed-gold pill 'Early sample · 12/30 scored' when 0 < scored < 30 without breaking unique findByText(/Early sample/i) banner lookup", async () => {
    setupMocks({
      usStats: makeStats({ checked: 12, total: 20 }),
    });

    renderAccuracyPage();

    const pill = await screen.findByTestId("accuracy-sample-maturity-pill");
    expect(pill).toHaveAttribute("data-maturity-tier", "early");
    expect(pill).toHaveAttribute("data-scored", "12");
    expect(pill).toHaveTextContent("Early sample · 12/30 scored");
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");
    expect(pill.className).toContain("tabular-nums");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);

    // Existing tests call screen.findByText(/Early sample/i) expecting the <section> notice uniquely
    const banner = await screen.findByText(/Early sample/i);
    expect(banner.tagName).toBe("SECTION");
    expect(banner).toHaveTextContent("12/30 matured checks");
  });

  it("7. renders solid emerald pill 'Statistically meaningful · 35 scored' with single SVG icon and zero checkmarks when scored >= 30", async () => {
    setupMocks({
      usStats: makeStats({ checked: 35, total: 42 }),
    });

    renderAccuracyPage();

    const pill = await screen.findByTestId("accuracy-sample-maturity-pill");
    expect(pill).toHaveAttribute("data-maturity-tier", "meaningful");
    expect(pill).toHaveAttribute("data-scored", "35");
    expect(pill).toHaveTextContent("Statistically meaningful · 35 scored");
    expect(pill.className).toContain("border-emerald-300");
    expect(pill.className).toContain("bg-emerald-50");
    expect(pill.className).toContain("text-emerald-800");
    expect(pill.className).toContain("dark:border-emerald-800");
    expect(pill.className).toContain("dark:bg-[#0d241b]");
    expect(pill.className).toContain("dark:text-emerald-300");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    expect(pill.textContent).not.toContain(RAW_CHECKMARK);
    expect(pill.textContent).not.toContain(DOUBLE_CHECK);
  });

  it("8. enforces exact maturity threshold boundary at 29 (early) vs 30 (meaningful)", async () => {
    setupMocks({ usStats: makeStats({ checked: 29, total: 34 }) });
    const view29 = renderAccuracyPage();
    const pill29 = await screen.findByTestId("accuracy-sample-maturity-pill");
    expect(pill29).toHaveAttribute("data-maturity-tier", "early");
    expect(pill29).toHaveTextContent("Early sample · 29/30 scored");
    view29.unmount();

    setupMocks({ usStats: makeStats({ checked: 30, total: 34 }) });
    renderAccuracyPage();
    const pill30 = await screen.findByTestId("accuracy-sample-maturity-pill");
    expect(pill30).toHaveAttribute("data-maturity-tier", "meaningful");
    expect(pill30).toHaveTextContent("Statistically meaningful · 30 scored");
  });

  it("9. omits Sample Maturity pill while stats are loading and safely clamps non-finite/negative checked values to 0/30", async () => {
    let resolveStats!: (value: AccuracyStats) => void;
    const pendingPromise = new Promise<AccuracyStats>((resolve) => {
      resolveStats = resolve;
    });
    setupMocks({ statsPromise: pendingPromise });

    const view = renderAccuracyPage();
    expect(
      screen.queryByTestId("accuracy-sample-maturity-pill"),
    ).not.toBeInTheDocument();

    await act(async () => {
      resolveStats(
        makeStats({
          checked: Number.NaN,
          total: 5,
          unchecked: 5,
          direction_correct: 0,
          direction_incorrect: 0,
        }),
      );
      await Promise.resolve();
    });

    const pillAfterLoad = await screen.findByTestId(
      "accuracy-sample-maturity-pill",
    );
    expect(pillAfterLoad).toHaveAttribute("data-maturity-tier", "pending");
    expect(pillAfterLoad).toHaveTextContent("Awaiting 5d settlement · 0/30");
    view.unmount();

    setupMocks({
      usStats: makeStats({
        checked: -4,
        total: 4,
        unchecked: 4,
        direction_correct: 0,
        direction_incorrect: 0,
      }),
    });
    renderAccuracyPage();
    const negPill = await screen.findByTestId("accuracy-sample-maturity-pill");
    expect(negPill).toHaveAttribute("data-maturity-tier", "pending");
    expect(negPill).toHaveTextContent("Awaiting 5d settlement · 0/30");
  });

  it("10. includes Sample Maturity line in Copy Audit (.md) for 0/30 pending tier", async () => {
    setupMocks({
      usStats: makeStats({ checked: 0, total: 8, unchecked: 8 }),
    });
    const copySpy = vi.mocked(tearSheet.copyTextToClipboard);

    renderAccuracyPage();
    await screen.findByTestId("accuracy-sample-maturity-pill");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("# MarketPulse Institutional Accuracy Audit");
    expect(md).toContain(
      "- **Sample Maturity:** Awaiting 5d settlement · 0/30",
    );
  });

  it("11. includes Sample Maturity line in Copy Audit (.md) for 12/30 early sample tier while preserving audit sections", async () => {
    setupMocks({
      usStats: makeStats({ checked: 12, total: 20 }),
    });
    const copySpy = vi.mocked(tearSheet.copyTextToClipboard);

    renderAccuracyPage();
    await screen.findByTestId("accuracy-sample-maturity-pill");
    await screen.findByTestId("accuracy-prediction-card-24301");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("- **Sample Maturity:** Early sample · 12/30 scored");
    expect(md).toContain("**Overall Accuracy:** 75.0%");
    expect(md).toContain("**Checked / Total Calls:** 12/20");
    expect(md).toContain("| NVDA | BULLISH |");
  });

  it("12. includes Sample Maturity line in Copy Audit (.md) for statistically meaningful tier (35 scored)", async () => {
    setupMocks({
      usStats: makeStats({ checked: 35, total: 42 }),
    });
    const copySpy = vi.mocked(tearSheet.copyTextToClipboard);

    renderAccuracyPage();
    await screen.findByTestId("accuracy-sample-maturity-pill");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain(
      "- **Sample Maturity:** Statistically meaningful · 35 scored",
    );
    expect(md).toContain("**Checked / Total Calls:** 35/42");
  });

  it("13. updates Sample Maturity pill and Copy Audit (.md) dynamically across US (35 meaningful) <-> HKEX (12/30 early sample with 0700.HK)", async () => {
    setupMocks({
      usStats: makeStats({ checked: 35, total: 42 }),
      hkStats: makeStats({ checked: 12, total: 18 }),
    });
    const copySpy = vi.mocked(tearSheet.copyTextToClipboard);

    renderAccuracyPage(true);

    const pillUs = await screen.findByTestId("accuracy-sample-maturity-pill");
    expect(pillUs).toHaveAttribute("data-maturity-tier", "meaningful");
    expect(pillUs).toHaveTextContent("Statistically meaningful · 35 scored");

    fireEvent.click(screen.getByTestId("test-to-hk"));

    await waitFor(() => {
      const pillHk = screen.getByTestId("accuracy-sample-maturity-pill");
      expect(pillHk).toHaveAttribute("data-maturity-tier", "early");
      expect(pillHk).toHaveTextContent("Early sample · 12/30 scored");
    });
    expect(
      await screen.findByTestId("accuracy-prediction-card-24302"),
    ).toHaveTextContent("0700.HK");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const hkMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(hkMd).toContain("**Market:** Hong Kong (HKEX)");
    expect(hkMd).toContain("- **Sample Maturity:** Early sample · 12/30 scored");
    expect(hkMd).toContain("| 0700.HK | BULLISH |");

    fireEvent.click(screen.getByTestId("test-to-us"));
    await waitFor(() => {
      const restored = screen.getByTestId("accuracy-sample-maturity-pill");
      expect(restored).toHaveAttribute("data-maturity-tier", "meaningful");
      expect(restored).toHaveTextContent("Statistically meaningful · 35 scored");
    });
  });

  it("14. coexists cleanly alongside header export controls, 4 KPI cards, Outcome Filter Bar, and House Call section", async () => {
    setupMocks({
      usStats: makeStats({ checked: 35, total: 42 }),
    });

    renderAccuracyPage();

    const strip = await screen.findByTestId("accuracy-sample-maturity-strip");
    const pill = within(strip).getByTestId("accuracy-sample-maturity-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill.closest("a, button")).toBeNull();

    const headerActions = screen.getByTestId("accuracy-header-actions");
    expect(within(headerActions).getByTestId("accuracy-copy-audit-btn")).toBeInTheDocument();
    expect(within(headerActions).getByTestId("accuracy-print-btn")).toBeInTheDocument();
    expect(screen.getAllByTestId("accuracy-kpi-card")).toHaveLength(4);
    expect(
      await screen.findByTestId("accuracy-outcome-filter-bar"),
    ).toBeInTheDocument();
    expect(
      await screen.findByTestId("accuracy-house-calls-section"),
    ).toBeInTheDocument();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — NEXT.JS 16 EXPORT, MOBILE 390x844 & 13-LAYER CI FORTRESS (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Strict Next.js 16 Export, Mobile 390x844 & 13-Layer CI Fortress (6 tests)", () => {
  it("15. enforces strict Next.js 16 default-only export on app/accuracy/page.tsx and 0 sync setState in useEffect", async () => {
    const mod = await import("@/app/accuracy/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const source = fs.readFileSync(ACCURACY_PAGE_PATH, "utf8");
    expect(source).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m,
    );
    expect(source).toMatch(/^\s*export\s+default\s+function\s+AccuracyPage/m);

    const stripped = stripTsxComments(source);
    const bodies = extractUseEffectBodies(stripped);
    expect(bodies.length).toBeGreaterThan(0);
    for (const body of bodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("16. passes full 13-Layer CI Fortress static audit on app/accuracy/page.tsx", () => {
    const raw = fs.readFileSync(ACCURACY_PAGE_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    for (const content of [stripped, raw]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }

    const nonScrimAlphas = Array.from(
      stripped.matchAll(LAYER_12B_NON_SCRIM_ALPHA_GLOBAL_RE),
    )
      .map((m) => m[1])
      .filter((tok) => !ALLOWED_SCRIM_RE.test(tok));
    expect(nonScrimAlphas).toEqual([]);
  });

  it("17. passes 13-Layer rendered DOM audit with 0 nested interactives across all 3 Sample Maturity tiers (0/30, 12/30, 35 scored)", async () => {
    for (const checked of [0, 12, 35]) {
      setupMocks({ usStats: makeStats({ checked, total: Math.max(checked + 6, 10) }) });
      const { container, unmount } = renderAccuracyPage();
      await screen.findByTestId("accuracy-sample-maturity-pill");
      assertDomThirteenLayerClean(container);
      unmount();
    }
  });

  it("18. passes 13-Layer rendered DOM audit across US & HKEX with Deep Audit expanded and Copied Audit active", async () => {
    setupMocks({
      usStats: makeStats({ checked: 35, total: 42 }),
      hkStats: makeStats({ checked: 12, total: 18 }),
    });

    const { container } = renderAccuracyPage(true);
    await screen.findByTestId("accuracy-sample-maturity-pill");

    fireEvent.click(screen.getByTestId("accuracy-deep-audit-toggle"));
    await screen.findByTestId("accuracy-ablation-section");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("accuracy-copy-audit-btn")).toHaveTextContent(
      "Copied Audit",
    );
    assertDomThirteenLayerClean(container);

    fireEvent.click(screen.getByTestId("test-to-hk"));
    await screen.findByTestId("accuracy-prediction-card-24302");
    assertDomThirteenLayerClean(container);
  });

  it("19. enforces 390x844 mobile wrap/clamp safety on the Sample Maturity strip, pill, header, and page root", async () => {
    setupMocks({ usStats: makeStats({ checked: 35, total: 42 }) });
    const { container } = renderAccuracyPage();

    const strip = await screen.findByTestId("accuracy-sample-maturity-strip");
    const pill = screen.getByTestId("accuracy-sample-maturity-pill");
    const pageRoot = container.firstElementChild as HTMLElement;

    expect(pageRoot.className).toContain("min-w-0");
    expect(pageRoot.className).toContain("max-w-full");
    expect(pageRoot.className).toContain("overflow-x-clip");

    expect(strip.className).toContain("flex-wrap");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");

    expect(pill.className).toContain("min-w-0");
    expect(pill.className).toContain("max-w-full");
    expect(pill.className).toContain("shrink-0");
    expect(pill.className).toContain("whitespace-nowrap");
    expect(pill.querySelector(".truncate")).not.toBeNull();
  });

  it("20. enforces privacy, hygiene, and non-vacuous Fortress regex proofs across all 4 owned Track 243A files", () => {
    // Non-vacuous positive & negative proofs for Fortress regexes
    expect(LAYER_13A_RGBA_HSLA_RE.test(["rgba", "(15,23,42,0.5)"].join(""))).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb80")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb")).toBe(false);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("rgb(15 23 42 / 0.5)")).toBe(true);
    expect(LAYER_12A_BRACKET_ALPHA_RE.test("bg-[var(--al-gold)]/20")).toBe(true);

    const ownedFiles = [
      ACCURACY_RESOLVER_PY_PATH,
      ACCURACY_RESOLVER_TEST_PY_PATH,
      ACCURACY_PAGE_PATH,
      SELF_SUITE_PATH,
    ];
    for (const filePath of ownedFiles) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} double check`).not.toContain(DOUBLE_CHECK);
      expect(raw, `${base} raw check`).not.toContain(RAW_CHECKMARK);
    }
  });
});
