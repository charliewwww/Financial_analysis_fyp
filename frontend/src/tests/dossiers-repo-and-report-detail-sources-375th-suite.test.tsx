/**
 * Cycle 249 — Track 249A (`375th` Vitest Suite Landmark, EXACTLY `20` tests):
 * Backend `dossiers.py` HKEX Canonicalization, Finite Clamping & Legacy Citation
 * URL Sanitization Contracts + `<ReportDetailPage />` Compact Non-Interactive
 * Cited Sources Pill (`report-detail-sources-pill`), `isSafeHttpCitationUrl`
 * External Link Guards (Source Pack & Markdown), Strict Next.js 16 Default-Only
 * Export, and Full 13-Layer CI Fortress Static + Rendered DOM Audits.
 *
 * - Block 1 — Backend `dossiers.py` Hardening Static Contracts & Pytest Verification (5 tests):
 *   1. Imports `_canonicalize_ticker` & `_safe_http_url` and canonicalizes tickers in
 *      `create_dossier`, `get_latest_dossier` (with blank early `None`), and `_row_to_dossier`.
 *   2. Defines `_safe_conviction` & `_safe_evidence_pct` rejecting booleans & non-finite
 *      values, clamping into `[0.0, 5.0]` & `[0, 100]`, wired into `_row_to_dossier`.
 *   3. Sanitizes persisted source URLs via `_safe_http_url(item.get("url"))` BEFORE
 *      `SignalSourceSchema.model_validate(...)` on read.
 *   4. Pairs with `backend/tests/test_dossiers_repo_hardening.py` defining strictly 5 pytest tests.
 *   5. Enforces repo privacy & copy hygiene (`0` local host paths, `0` personal handles,
 *      `0` duplicate checkmarks) across all 4 Track 249A deliverables.
 *
 * - Block 2 — `app/reports/[id]/page.tsx` Next.js 16 Export & Static 13-Layer Audits (5 tests):
 *   6. Enforces strict Next.js 16 default-only export (runtime + static) and verifies
 *      `isSafeHttpCitationUrl` import from `@/components/CitationDrawer` guarding external links.
 *   7. Passes static Layers 1–12 CI Fortress scan on `app/reports/[id]/page.tsx`
 *      (`0` glass/blur/color-mix/non-scrim `/NN` or bracketed alpha) with non-vacuous proofs.
 *   8. Passes static Layer 13 CI Fortress scan on `app/reports/[id]/page.tsx`
 *      (`0` functional rgba/hsla, `0` hex-alpha, `0` slash-alpha) in raw & stripped source.
 *   9. Enforces `0` sync `setState` in `useEffect` and verifies `report-detail-sources-pill`
 *      uses non-interactive `<span>`, `<FileText />`, `tabular-nums`, and solid neutral Light/Dark tokens.
 *  10. Verifies mobile `390×844` wrap-safe classes & preserved `data-testid` anchors.
 *
 * - Block 3 — Rendered `<ReportDetailPage />` Sources Pill, Safe Links & DOM Audits (10 tests):
 *  11. 0 sources: cleanly omits `report-detail-sources-pill` on US reports with empty snapshots.
 *  12. 1 source (US): renders singular `"1 source"` non-interactive `<span>` with `<FileText />` SVG,
 *      `tabular-nums`, and solid neutral Light/Dark tokens inside masthead header strip.
 *  13. 5 sources (US): renders plural `"5 sources"` matching `richSources.length` & KPI tile count.
 *  14. HKEX parity (1 & 5 sources): renders beside `HKEX · HKD` with `HK$` pricing preserved.
 *  15. Source Pack safe external links: renders trimmed `https://` & `http://` anchors with
 *      `target="_blank"` & `rel="noopener noreferrer"` for SEC & HKEX filings.
 *  16. Source Pack unsafe URL suppression: suppresses `<a>` links for `javascript:`, `data:`,
 *      `vbscript:`, `file:///`, and malformed `https://` while keeping cards clickable to inspect.
 *  17. MarkdownBlock link guards: allows safe `https://` & internal `#` links while neutralizing
 *      unsafe/malformed links to non-interactive `<span>` text and preserving `[1]` citation pills.
 *  18. Coexists seamlessly with Evidence Lens filtering, Full Prose toggle, and `In Your Book` pills.
 *  19. Mobile `390×844` wrap safety & `0` nested interactive controls across 0 / 1 / 5 sources & error states.
 *  20. Exhaustive rendered DOM 13-Layer CI Fortress audit across US 5-source, HKEX 1-source, and 0-source states.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ReportDetailPage from "@/app/reports/[id]/page";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { Prediction, ReportDetail } from "@/types/api";

const mockFetchReport = vi.fn();
const mockFetchSignals = vi.fn();

let mockedParamsId = "1";
let mockedPathname = "/reports/1";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: mockedParamsId }),
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  fetchReport: (...args: unknown[]) => mockFetchReport(...args),
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchSignalCard: vi.fn().mockResolvedValue(null),
}));

// ── File Paths & Permanent 13-Layer CI Fortress Scanners ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const BACKEND_DOSSIERS_REPO_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "dossiers.py",
);
const BACKEND_DOSSIERS_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_dossiers_repo_hardening.py",
);
const REPORT_DETAIL_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "reports",
  "[id]",
  "page.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "dossiers-repo-and-report-detail-sources-375th-suite.test.tsx",
);

const ALL_TRACK_DELIVERABLES = [
  BACKEND_DOSSIERS_REPO_PATH,
  BACKEND_DOSSIERS_TEST_PATH,
  REPORT_DETAIL_PAGE_PATH,
  SELF_SUITE_PATH,
] as const;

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
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectTopLevelBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let topLevel = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      else if (depth === 1) topLevel += ch;
      idx += 1;
    }
    bodies.push(topLevel);
  }
  return bodies;
}

function findNonScrimAlphaTokens(text: string): string[] {
  const matches: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text)) !== null) {
    const token = match[1] ?? "";
    if (token && !ALLOWED_SCRIM_RE.test(token)) {
      matches.push(token);
    }
  }
  return matches;
}

function assertDomThirteenLayerFortress(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(cls).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(cls).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    expect(findNonScrimAlphaTokens(cls)).toEqual([]);

    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(styleAttr).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(styleAttr).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  }
}

// ── Shared Dual-Market Report Fixtures ───────────────────────────────────────

function makePrediction(
  overrides: Partial<Prediction> & { id: number; ticker: string },
): Prediction {
  return {
    signal_card_id: 401,
    report_id: 1,
    price_at_report: 196.4,
    change_1w_at_report: 2.1,
    price_1w_later: 204.8,
    actual_change_1w: 4.3,
    checked_at: "2026-12-25T10:00:00Z",
    prediction_correct: true,
    ai_direction: "BULLISH",
    ai_predicted_change: "+4% to +7%",
    ai_reasoning: "Hyperscaler rack demand supports semiconductor margin expansion [1].",
    ai_risk: "Export licensing shifts.",
    ...overrides,
  };
}

const US_FIVE_FILINGS_AND_NEWS = {
  filings_snapshot: [
    {
      id: "filing-1",
      url: "  https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm  ",
      title: "NVIDIA Q3 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 > Data Center",
      page_number: 14,
      quote: "Data Center revenue expanded 42% YoY on Blackwell rack shipments.",
      retrieval_method: "page_index",
      published: "2026-11-28",
      verified: true,
    },
    {
      id: "filing-2",
      url: "https://www.sec.gov/Archives/edgar/data/1046179/tsm-6k.htm",
      title: "TSMC Monthly Capacity Form 6-K",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Operations > Packaging",
      page_number: 4,
      quote: "CoWoS-L packaging lines ran at full allocation across Q4.",
      retrieval_method: "page_index",
      published: "2026-12-10",
      verified: true,
    },
  ],
  news_snapshot: [
    {
      id: "news-1",
      url: "http://feeds.reuters.com/technology/nvda-cowos-2026",
      title: "Reuters: Hyperscaler AI Rack Orders Extend Backlog",
      domain: "reuters.com",
      source_type: "web_news",
      summary: "Cloud capex budgets prioritize liquid-cooled GPU clusters.",
      retrieval_method: "hybrid_rrf",
      published: "2026-12-19",
      verified: true,
    },
    {
      id: "news-2",
      url: "https://www.bloomberg.com/news/articles/2026-12-20/semis-capex",
      title: "Bloomberg: Foundry Utilization Holds Near Peak",
      domain: "bloomberg.com",
      source_type: "web_news",
      summary: "Leading-edge wafer starts stayed resilient into year-end.",
      retrieval_method: "hybrid_rrf",
      published: "2026-12-20",
      verified: true,
    },
    {
      id: "macro-1",
      url: "https://fred.stlouisfed.org/series/DGS10",
      title: "FRED 10-Year Treasury Yield Snapshot",
      domain: "fred.stlouisfed.org",
      source_type: "fred_macro",
      summary: "10-year Treasury yield stabilized near 4.25%.",
      retrieval_method: "live_snapshot",
      published: "2026-12-21",
      verified: true,
    },
  ],
};

const BASE_US_REPORT: ReportDetail = {
  id: 1,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-12-25T10:00:00Z",
  status: "active",
  confidence_score: 8.7,
  validation_status: "PASSED",
  news_used: 14,
  analysis: [
    "## THESIS",
    "Hyperscaler rack-scale deployments lift semiconductor earnings visibility [1] while foundry capacity stays tight [2].",
    "",
    "## KEY DEVELOPMENTS",
    "- Data center revenue rose 42% YoY on Blackwell shipments [1].",
    "- CoWoS advanced packaging lines remain fully booked through year-end [2].",
    "",
    "## RISK FACTORS",
    "- Cross-border export licensing changes remain a near-term headline overhang [3].",
  ].join("\n"),
  validation: "All quantitative checks verified against primary filings.",
  news_summary: "Supply-chain filings and market wires confirm tight AI packaging lead times [1].",
  predictions: [
    makePrediction({ id: 101, ticker: "NVDA", ai_direction: "BULLISH" }),
    makePrediction({
      id: 102,
      ticker: "INTC",
      signal_card_id: null,
      ai_direction: "BEARISH",
      price_at_report: 24.5,
      price_1w_later: null,
      actual_change_1w: null,
      prediction_correct: null,
      ai_predicted_change: "-4% to -2%",
      ai_reasoning: "Legacy foundry transition weighs on near-term gross margins [3].",
      ai_risk: "Faster server recovery.",
    }),
  ],
  prices_snapshot: [
    { ticker: "NVDA", price: 196.4, currency: "USD" },
    { ticker: "INTC", price: 24.5, currency: "USD" },
  ],
  technicals_snapshot: [
    { ticker: "NVDA", price: 196.4, rsi: 61.2, trend: "UPTREND" },
  ],
  filings_snapshot: US_FIVE_FILINGS_AND_NEWS.filings_snapshot,
  news_snapshot: US_FIVE_FILINGS_AND_NEWS.news_snapshot,
  timing_snapshot: { total_seconds: 34 },
};

const HK_REPORT_BASE: ReportDetail = {
  ...BASE_US_REPORT,
  id: 3,
  sector_id: "hk_china_tech",
  sector_name: "HK China Tech",
  analysis: [
    "## THESIS",
    "WeChat Video Accounts AI ad yield and disciplined HKEX buybacks anchor platform valuations [1].",
    "",
    "## KEY DEVELOPMENTS",
    "- Southbound net inflows strengthened into leading Hang Seng TECH leaders [1].",
  ].join("\n"),
  predictions: [
    makePrediction({
      id: 301,
      report_id: 3,
      ticker: "0700.HK",
      signal_card_id: 501,
      ai_direction: "BULLISH",
      price_at_report: 420.0,
      price_1w_later: 438.5,
      actual_change_1w: 4.4,
    }),
    makePrediction({
      id: 302,
      report_id: 3,
      ticker: "0005.HK",
      signal_card_id: 502,
      ai_direction: "NEUTRAL",
      price_at_report: 84.5,
      price_1w_later: null,
      actual_change_1w: null,
      prediction_correct: null,
    }),
  ],
  prices_snapshot: [
    { ticker: "0700.HK", price: 420.0, currency: "HKD" },
    { ticker: "0005.HK", price: 84.5, currency: "HKD" },
  ],
  technicals_snapshot: [
    { ticker: "0700.HK", price: 420.0, rsi: 58.4, trend: "UPTREND" },
  ],
  filings_snapshot: [
    {
      id: "hk-filing-1",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
      title: "Tencent Holdings (0700.HK) Interim Results",
      domain: "www1.hkexnews.hk",
      source_type: "hkex_filing",
      section_path: "MD&A > Online Advertising",
      page_number: 8,
      quote: "AI ad targeting lifted gross margin above 54%.",
      retrieval_method: "page_index",
      published: "2026-08-14",
      verified: true,
    },
  ],
  news_snapshot: [],
};

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <ReportDetailPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  mockedParamsId = "1";
  mockedPathname = "/reports/1";
  mockFetchReport.mockResolvedValue(BASE_US_REPORT);
  mockFetchSignals.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 40,
  });
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ── Block 1: Backend dossiers.py Hardening Static Contracts (5 tests) ────────

describe("Block 1 — Backend dossiers.py hardening contracts & privacy hygiene", () => {
  it("1. imports _canonicalize_ticker & _safe_http_url and canonicalizes tickers in create_dossier, get_latest_dossier, and _row_to_dossier", () => {
    const src = fs.readFileSync(BACKEND_DOSSIERS_REPO_PATH, "utf8");

    expect(src).toContain(
      "from app.services.prediction_resolver import _canonicalize_ticker",
    );
    expect(src).toContain(
      "from app.pipeline.signal_extractor import _safe_http_url",
    );

    const rowSlice = src.slice(
      src.indexOf("def _row_to_dossier("),
      src.indexOf("async def create_dossier("),
    );
    expect(rowSlice).toContain('ticker=_canonicalize_ticker(d.get("ticker"))');

    const createSlice = src.slice(
      src.indexOf("async def create_dossier("),
      src.indexOf("async def get_latest_dossier("),
    );
    expect(createSlice).toContain(
      'payload["ticker"] = _canonicalize_ticker(payload.get("ticker"))',
    );

    const latestSlice = src.slice(src.indexOf("async def get_latest_dossier("));
    expect(latestSlice).toContain("symbol = _canonicalize_ticker(ticker)");
    expect(latestSlice).toContain("if not symbol:\n        return None");
  });

  it("2. defines finite numeric helpers _safe_conviction & _safe_evidence_pct rejecting bool/NaN/Inf and wired into _row_to_dossier", () => {
    const src = fs.readFileSync(BACKEND_DOSSIERS_REPO_PATH, "utf8");

    const convSlice = src.slice(
      src.indexOf("def _safe_conviction("),
      src.indexOf("def _safe_evidence_pct("),
    );
    expect(convSlice).toContain("isinstance(value, bool)");
    expect(convSlice).toContain("math.isfinite(numeric)");
    expect(convSlice).toContain("max(0.0, min(5.0, numeric))");

    const evSlice = src.slice(
      src.indexOf("def _safe_evidence_pct("),
      src.indexOf("def _user_scope("),
    );
    expect(evSlice).toContain("isinstance(value, bool)");
    expect(evSlice).toContain("math.isfinite(numeric)");
    expect(evSlice).toContain("max(0, min(100,");

    const rowSlice = src.slice(
      src.indexOf("def _row_to_dossier("),
      src.indexOf("async def create_dossier("),
    );
    expect(rowSlice).toContain('conviction=_safe_conviction(d.get("conviction"))');
    expect(rowSlice).toContain(
      'evidence_score_pct=_safe_evidence_pct(d.get("evidence_score_pct"))',
    );
  });

  it("3. sanitizes persisted source dict URLs via _safe_http_url before SignalSourceSchema.model_validate in _row_to_dossier", () => {
    const src = fs.readFileSync(BACKEND_DOSSIERS_REPO_PATH, "utf8");
    const rowSlice = src.slice(
      src.indexOf("def _row_to_dossier("),
      src.indexOf("async def create_dossier("),
    );

    const sanitizeIdx = rowSlice.indexOf('_safe_http_url(item.get("url"))');
    const validateIdx = rowSlice.indexOf("SignalSourceSchema.model_validate(");
    expect(sanitizeIdx).toBeGreaterThan(-1);
    expect(validateIdx).toBeGreaterThan(sanitizeIdx);
  });

  it("4. pairs with backend/tests/test_dossiers_repo_hardening.py containing strictly 5 pytest tests", () => {
    const pyTestSrc = fs.readFileSync(BACKEND_DOSSIERS_TEST_PATH, "utf8");
    const testDefs =
      pyTestSrc.match(/^(?:async\s+)?def test_[a-zA-Z0-9_]+\(/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(pyTestSrc).toContain("create_dossier");
    expect(pyTestSrc).toContain("get_latest_dossier");
    expect(pyTestSrc).toContain("_row_to_dossier");
    expect(pyTestSrc).toContain("0700.HK");
    expect(pyTestSrc).toContain("0005.HK");
    expect(pyTestSrc).toContain("javascript:alert(1)");
    expect(pyTestSrc).toContain("data:text/html");
  });

  it("5. enforces privacy & copy hygiene (0 host paths, 0 personal handles, 0 duplicate checkmarks) across all 4 Track 249A deliverables", () => {
    for (const filePath of ALL_TRACK_DELIVERABLES) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content, filePath).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content, filePath).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content, filePath).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content, filePath).not.toContain(FORBIDDEN_HANDLE);
      expect(content, filePath).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ── Block 2: app/reports/[id]/page.tsx Static Export & 13-Layer Audits (5 tests)

describe("Block 2 — app/reports/[id]/page.tsx Next.js 16 export & 13-Layer static audits", () => {
  it("6. enforces strict Next.js 16 default-only export and wires isSafeHttpCitationUrl from @/components/CitationDrawer", async () => {
    const mod = await import("@/app/reports/[id]/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const source = fs.readFileSync(REPORT_DETAIL_PAGE_PATH, "utf8");
    expect(source).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|async\s+function|type|interface|class|enum)\s+/m,
    );
    expect(source).toMatch(/^\s*export\s+default\s+function\s+ReportDetailPage\b/m);
    expect(source).toContain("isSafeHttpCitationUrl");
    expect(source).toContain('from "@/components/CitationDrawer"');
  });

  it("7. passes static Layers 1–12 CI Fortress audit on app/reports/[id]/page.tsx with non-vacuous regex proofs", () => {
    const raw = fs.readFileSync(REPORT_DETAIL_PAGE_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    // Non-vacuous positive checks proving scanners catch forbidden tokens
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(["backdrop", "blur", "md"].join("-"))).toBe(true);
    expect(COLOR_MIX_RE.test(`${["color", "mix"].join("-")}(in srgb, red 50%, blue)`)).toBe(true);
    expect(findNonScrimAlphaTokens("bg-slate-900/20 border-[var(--al-gold)]/40")).toEqual([
      "bg-slate-900/20",
      "border-[var(--al-gold)]/40",
    ]);
    expect(findNonScrimAlphaTokens("bg-black/45 dark:bg-black/65 bg-slate-100")).toEqual([]);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(findNonScrimAlphaTokens(content)).toEqual([]);
    }
  });

  it("8. passes static Layer 13 CI Fortress audit (0 rgba/hsla/hex-alpha/slash-alpha) on app/reports/[id]/page.tsx with non-vacuous proofs", () => {
    const raw = fs.readFileSync(REPORT_DETAIL_PAGE_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    // Non-vacuous positive & negative checks
    expect(LAYER_13A_RGBA_HSLA_RE.test(`${["rg", "ba"].join("")}(0,0,0,0.5)`)).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test(`${["#1e293b", "80"].join("")}`)).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("rgb(15 23 42 / 0.5)")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#1e293b")).toBe(false);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }
  });

  it("9. enforces 0 sync setState in useEffect and solid neutral Light/Dark styling on report-detail-sources-pill", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(REPORT_DETAIL_PAGE_PATH, "utf8"),
    );

    const effectBodies = extractUseEffectTopLevelBodies(stripped);
    expect(effectBodies.length).toBeGreaterThanOrEqual(1);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    expect(stripped).toContain('data-testid="report-detail-sources-pill"');
    const pillIdx = stripped.indexOf('data-testid="report-detail-sources-pill"');
    const pillBlock = stripped.slice(pillIdx - 60, pillIdx + 420);
    expect(pillBlock).toContain("<span");
    expect(pillBlock).toContain("<FileText");
    expect(pillBlock).toContain("tabular-nums");
    expect(pillBlock).toContain("bg-slate-100");
    expect(pillBlock).toContain("text-slate-700");
    expect(pillBlock).toContain("dark:bg-[#1e293b]");
    expect(pillBlock).toContain("dark:text-slate-200");
  });

  it("10. verifies mobile 390×844 wrap-safe layout tokens & preserved report detail data-testid anchors", () => {
    const source = fs.readFileSync(REPORT_DETAIL_PAGE_PATH, "utf8");

    expect(source).toContain("min-w-0");
    expect(source).toContain("max-w-full");
    expect(source).toContain("overflow-x-clip");
    expect(source).toContain("flex-wrap");

    for (const testId of [
      "report-detail-sources-pill",
      "report-kpi-strip",
      "report-directional-calls",
      "report-analysis-breakdown",
    ]) {
      expect(source).toContain(`data-testid="${testId}"`);
    }
  });
});

// ── Block 3: Rendered <ReportDetailPage /> Sources Pill & Safe Links (10 tests)

describe("Block 3 — ReportDetailPage cited sources pill, safe links & 13-Layer DOM audits", () => {
  it("11. omits report-detail-sources-pill cleanly when a report has 0 cited/enriched sources", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      filings_snapshot: [],
      news_snapshot: [],
    });

    renderPage();

    const masthead = await screen.findByRole("region", {
      name: /sector report tear-sheet masthead/i,
    });
    expect(within(masthead).getByText("US · USD")).toBeInTheDocument();
    expect(
      within(masthead).queryByTestId("report-detail-sources-pill"),
    ).not.toBeInTheDocument();
  });

  it("12. renders singular '1 source' non-interactive span pill with FileText SVG, tabular-nums & solid neutral Light/Dark tokens for 1 US source", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      filings_snapshot: [US_FIVE_FILINGS_AND_NEWS.filings_snapshot[0]],
      news_snapshot: [],
    });

    renderPage();

    const masthead = await screen.findByRole("region", {
      name: /sector report tear-sheet masthead/i,
    });
    const pill = within(masthead).getByTestId("report-detail-sources-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("1 source");
    expect(pill.textContent).not.toContain("sources");
    expect(pill.querySelector("svg")).toBeTruthy();
    expect(pill.querySelector("button, a")).toBeNull();

    expect(pill.className).toContain("tabular-nums");
    expect(pill.className).toContain("border-[var(--al-outline)]");
    expect(pill.className).toContain("bg-slate-100");
    expect(pill.className).toContain("text-slate-700");
    expect(pill.className).toContain("dark:bg-[#1e293b]");
    expect(pill.className).toContain("dark:text-slate-200");
  });

  it("13. renders plural '5 sources' pill on a 5-source US report matching KPI validation grounded source count", async () => {
    renderPage();

    const masthead = await screen.findByRole("region", {
      name: /sector report tear-sheet masthead/i,
    });
    const pill = within(masthead).getByTestId("report-detail-sources-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("5 sources");
    expect(pill.querySelector("svg")).toBeTruthy();

    const validationKpi = screen.getByTestId("report-kpi-validation");
    expect(validationKpi).toHaveTextContent("5 grounded sources");
  });

  it("14. maintains HKEX parity across 1 source and 5 sources beside HKEX · HKD with HK$ pricing", async () => {
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue(HK_REPORT_BASE);

    renderPage();

    const masthead1 = await screen.findByRole("region", {
      name: /sector report tear-sheet masthead/i,
    });
    expect(within(masthead1).getByText("HKEX · HKD")).toBeInTheDocument();
    expect(
      within(masthead1).getByTestId("report-detail-sources-pill"),
    ).toHaveTextContent("1 source");
    expect(
      within(screen.getByTestId("report-directional-calls")).getByText(
        /HK\$420\.00 at report/,
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("report-technical-snapshot")).getByText(
        "HK$420.00",
      ),
    ).toBeInTheDocument();

    cleanup();
    mockFetchReport.mockResolvedValue({
      ...HK_REPORT_BASE,
      filings_snapshot: [
        ...HK_REPORT_BASE.filings_snapshot!,
        {
          id: "hk-filing-2",
          url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0815/0005.pdf",
          title: "HSBC Holdings (0005.HK) Interim Filing",
          domain: "www1.hkexnews.hk",
          source_type: "hkex_filing",
          quote: "Asia wealth fees rose 18% YoY.",
          retrieval_method: "page_index",
          verified: true,
        },
      ],
      news_snapshot: US_FIVE_FILINGS_AND_NEWS.news_snapshot,
    });

    renderPage();

    const masthead5 = await screen.findByRole("region", {
      name: /sector report tear-sheet masthead/i,
    });
    expect(within(masthead5).getByText("HKEX · HKD")).toBeInTheDocument();
    expect(
      within(masthead5).getByTestId("report-detail-sources-pill"),
    ).toHaveTextContent("5 sources");
  });

  it("15. renders trimmed safe https:// & http:// external links in Source Pack with target='_blank' and rel='noopener noreferrer'", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      filings_snapshot: [
        US_FIVE_FILINGS_AND_NEWS.filings_snapshot[0],
        HK_REPORT_BASE.filings_snapshot![0],
      ],
      news_snapshot: [US_FIVE_FILINGS_AND_NEWS.news_snapshot[0]],
    });

    renderPage();

    await screen.findByTestId("report-detail-sources-pill");
    const sourcePack = document.getElementById("source-pack") as HTMLElement;
    expect(sourcePack).toBeTruthy();

    const secLink = within(sourcePack).getByRole("link", {
      name: "Open NVIDIA Q3 FY2027 Form 10-Q",
    });
    expect(secLink).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(secLink).toHaveAttribute("target", "_blank");
    expect(secLink).toHaveAttribute("rel", "noopener noreferrer");

    const hkexLink = within(sourcePack).getByRole("link", {
      name: "Open Tencent Holdings (0700.HK) Interim Results",
    });
    expect(hkexLink).toHaveAttribute(
      "href",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
    );

    const httpLink = within(sourcePack).getByRole("link", {
      name: "Open Reuters: Hyperscaler AI Rack Orders Extend Backlog",
    });
    expect(httpLink).toHaveAttribute(
      "href",
      "http://feeds.reuters.com/technology/nvda-cowos-2026",
    );
  });

  it("16. suppresses external <a> links in Source Pack for javascript:/data:/vbscript:/file:/malformed URLs while keeping cards inspectable", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      filings_snapshot: [US_FIVE_FILINGS_AND_NEWS.filings_snapshot[0]],
      news_snapshot: [
        {
          id: "unsafe-js",
          url: "javascript:alert(1)",
          title: "Injected JS Source",
          domain: "bad.example",
          source_type: "web_news",
          summary: "Unsafe script scheme.",
        },
        {
          id: "unsafe-upper-js",
          url: "  JAVASCRIPT:void(0)  ",
          title: "Uppercase JS Source",
          domain: "bad.example",
          source_type: "web_news",
          summary: "Uppercase unsafe script scheme.",
        },
        {
          id: "unsafe-data",
          url: "data:text/html,<script>alert(1)</script>",
          title: "Injected Data URI Source",
          domain: "bad.example",
          source_type: "web_news",
          summary: "Unsafe data scheme.",
        },
        {
          id: "unsafe-vbs",
          url: "vbscript:msgbox(1)",
          title: "Injected VBScript Source",
          domain: "bad.example",
          source_type: "web_news",
          summary: "Unsafe vbscript scheme.",
        },
        {
          id: "unsafe-file",
          url: "file:///etc/passwd",
          title: "Injected File URI Source",
          domain: "bad.example",
          source_type: "web_news",
          summary: "Unsafe file scheme.",
        },
        {
          id: "unsafe-malformed",
          url: "https://",
          title: "Malformed Empty-Host Source",
          domain: "bad.example",
          source_type: "web_news",
          summary: "Malformed URL without host.",
        },
      ],
    });

    renderPage();

    expect(await screen.findByTestId("report-detail-sources-pill")).toHaveTextContent(
      "7 sources",
    );

    const sourcePack = document.getElementById("source-pack") as HTMLElement;
    const links = within(sourcePack).getAllByRole("link");
    // Only the 1 valid SEC filing renders an external <a> link
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );

    // Unsafe source cards still render cleanly and open CitationDrawer on click
    const jsCardHeading = within(sourcePack).getByRole("heading", {
      name: "Injected JS Source",
    });
    fireEvent.click(jsCardHeading.closest("article")!);
    const drawer = await screen.findByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    expect(within(drawer).getByTestId("citation-inspected-card")).toHaveTextContent(
      "Injected JS Source",
    );
    expect(within(drawer).queryAllByRole("link")).toHaveLength(0);
  });

  it("17. guards MarkdownBlock links via isSafeHttpCitationUrl (safe https:// & #anchors stay <a>; unsafe/malformed downgrade to <span>)", async () => {
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      analysis: [
        "## THESIS",
        "Review the [SEC 10-Q Filing](https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm) [1] or jump to [Source Pack](#source-pack).",
        "",
        "## KEY DEVELOPMENTS",
        "- Blocked payload [Unsafe Script Link](javascript:alert(1)) must stay inert.",
        "- Malformed link [Broken Host Link](https://) must stay inert.",
        "- Protocol-relative [Protocol Relative Link](//evil.example/payload) must stay inert.",
      ].join("\n"),
    });

    renderPage();

    const thesis = await screen.findByTestId("report-executive-thesis");
    const safeSecLink = within(thesis).getByRole("link", {
      name: "SEC 10-Q Filing",
    });
    expect(safeSecLink).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(safeSecLink).toHaveAttribute("target", "_blank");
    expect(safeSecLink).toHaveAttribute("rel", "noopener noreferrer");

    const anchorLink = within(thesis).getByRole("link", {
      name: "Source Pack",
    });
    expect(anchorLink).toHaveAttribute("href", "#source-pack");
    expect(anchorLink).not.toHaveAttribute("target");
    expect(within(thesis).getByRole("button", { name: /\[1\]/ })).toBeInTheDocument();

    const keyDev = screen.getByTestId("report-section-key-developments");
    for (const inertLabel of [
      "Unsafe Script Link",
      "Broken Host Link",
      "Protocol Relative Link",
    ]) {
      const inertEl = within(keyDev).getByText(inertLabel);
      expect(inertEl.tagName).toBe("SPAN");
      expect(inertEl.closest("a")).toBeNull();
    }
    expect(within(keyDev).queryAllByRole("link")).toHaveLength(0);
  });

  it("18. preserves report-detail-sources-pill total count alongside Evidence Lens filtering, Full Prose toggle, and In Your Book overlap", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 145 });

    renderPage();

    const sourcesPill = await screen.findByTestId("report-detail-sources-pill");
    expect(sourcesPill).toHaveTextContent("5 sources");
    expect(screen.getByTestId("report-detail-book-overlap")).toBeInTheDocument();

    // Activate Filings lens (2/5 sources) -> header pill still reflects total 5 report sources
    const lensBar = screen.getByRole("region", {
      name: /evidence provenance lens/i,
    });
    fireEvent.click(within(lensBar).getByRole("button", { name: /filings\s*\(2\)/i }));
    expect(screen.getByTestId("report-detail-sources-pill")).toHaveTextContent(
      "5 sources",
    );

    // Switch to Full Prose view -> header pill stays cleanly rendered
    fireEvent.click(screen.getByRole("button", { name: /full prose/i }));
    expect(screen.getByTestId("report-detail-sources-pill")).toHaveTextContent(
      "5 sources",
    );
  });

  it("19. enforces mobile 390×844 wrap safety and 0 nested interactive controls across 0, 1, and 5 sources plus error state", async () => {
    const scenarios: Array<{ label: string; report: ReportDetail | Error }> = [
      { label: "5-sources", report: BASE_US_REPORT },
      {
        label: "1-source",
        report: {
          ...BASE_US_REPORT,
          filings_snapshot: [US_FIVE_FILINGS_AND_NEWS.filings_snapshot[0]],
          news_snapshot: [],
        },
      },
      {
        label: "0-sources",
        report: {
          ...BASE_US_REPORT,
          filings_snapshot: [],
          news_snapshot: [],
        },
      },
      { label: "error", report: new Error("Not found") },
    ];

    for (const scenario of scenarios) {
      cleanup();
      if (scenario.report instanceof Error) {
        mockFetchReport.mockRejectedValue(scenario.report);
      } else {
        mockFetchReport.mockResolvedValue(scenario.report);
      }

      const { container } = renderPage();
      if (scenario.report instanceof Error) {
        await screen.findByText("Report not found.");
      } else {
        await screen.findByRole("heading", { name: "AI & Semiconductors" });
        const root = container.firstElementChild as HTMLElement;
        expect(root.className, scenario.label).toContain("min-w-0");
        expect(root.className, scenario.label).toContain("max-w-full");
        expect(root.className, scenario.label).toContain("overflow-x-clip");

        const pill = screen.queryByTestId("report-detail-sources-pill");
        if (pill) {
          expect(pill.className, scenario.label).toContain("min-w-0");
          expect(pill.className, scenario.label).toContain("max-w-full");
          expect(pill.className, scenario.label).toContain("shrink-0");
          expect(pill.parentElement?.className, scenario.label).toContain("flex-wrap");
          expect(pill.parentElement?.className, scenario.label).toContain("min-w-0");
          expect(pill.parentElement?.className, scenario.label).toContain("max-w-full");
        }
      }

      expect(
        container.querySelectorAll("a button, button a, a a, button button"),
        scenario.label,
      ).toHaveLength(0);
    }
  });

  it("20. passes full rendered DOM 13-Layer CI Fortress audit across US 5-source, HKEX 1-source, and 0-source states", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 140 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 360 });

    // State A: US 5-source report with mixed safe & unsafe URLs + In Your Book
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      news_snapshot: [
        ...US_FIVE_FILINGS_AND_NEWS.news_snapshot.slice(0, 2),
        {
          id: "unsafe-dom-audit",
          url: "javascript:alert(1)",
          title: "Sanitized Legacy Item",
          domain: "bad.example",
          source_type: "web_news",
          summary: "Rendered safely without href.",
        },
      ],
    });
    const renderUs = renderPage();
    await screen.findByTestId("report-detail-sources-pill");
    assertDomThirteenLayerFortress(renderUs.container);

    // State B: HKEX 1-source report
    cleanup();
    mockedParamsId = "3";
    mockedPathname = "/reports/3";
    mockFetchReport.mockResolvedValue(HK_REPORT_BASE);
    const renderHk = renderPage();
    await screen.findByTestId("report-detail-sources-pill");
    assertDomThirteenLayerFortress(renderHk.container);

    // State C: 0-source US report
    cleanup();
    mockedParamsId = "1";
    mockedPathname = "/reports/1";
    mockFetchReport.mockResolvedValue({
      ...BASE_US_REPORT,
      filings_snapshot: [],
      news_snapshot: [],
    });
    const renderZero = renderPage();
    await screen.findByRole("heading", { name: "AI & Semiconductors" });
    expect(screen.queryByTestId("report-detail-sources-pill")).toBeNull();
    assertDomThirteenLayerFortress(renderZero.container);
  });
});
