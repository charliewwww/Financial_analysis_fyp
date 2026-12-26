/**
 * Cycle 235 — Track 235A (333rd Vitest Suite, EXACTLY 20 tests):
 * Backend Auth Config Transparency & `Cache-Control: no-store` Headers Contract +
 * Zero-Translucent Border/Ring/Divide Solid Craft Sweep across 5 `src/app/` Pages:
 * `accuracy/page.tsx`, `admin/access/page.tsx`, `admin/system/page.tsx`,
 * `login/page.tsx`, and `observability/page.tsx`.
 *
 * - Block 1 — Static Zero-Translucent Border/Ring/Divide & Next.js 16 Hygiene across 5 `src/app/` Pages (5 tests):
 *   1. Enforces 0 matches for `/(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/`,
 *      0 non-scrim `bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b`, 0 `.al-glass`, 0 `backdrop-blur`,
 *      0 `backdrop-filter`, and 0 color mixing across all 5 owned pages.
 *   2. Verifies crisp solid Light/Dark editorial border & focus-ring tokens across all 5 pages.
 *   3. Enforces Next.js 16 strict default-only exports across all 5 client route pages.
 *   4. Verifies preservation of all core `data-testid` anchors across all 5 pages.
 *   5. Enforces zero private host paths, zero personal handles, and zero duplicate checkmarks
 *      across all owned backend & frontend source and test files.
 *
 * - Block 2 — Backend `auth.py` Config Transparency & `Cache-Control: no-store` Contract (5 tests):
 *   6. Verifies `auth_config` exposes `google_configured`, `dev_login_available`,
 *      `auth_bypass_active`, `session_ttl_days`, and `NO_STORE_HEADERS` with zero secrets.
 *   7. Verifies `auth_signup` normalizes `body.email.strip().lower()`, returns `ok`,
 *      `status: "open"`, `email`, `google_configured`, and `NO_STORE_HEADERS`.
 *   8. Verifies `auth_logout` sets `NO_STORE_HEADERS`, clears session cookie, and sets
 *      `SIGNED_OUT_COOKIE`.
 *   9. Verifies `auth_login`, `auth_callback`, and `auth_dev_login` all enforce
 *      `Cache-Control: no-store` on redirect responses.
 *  10. Verifies `backend/tests/test_auth_config_and_headers.py` defines exactly 5 pytest tests.
 *
 * - Block 3 — Behavioral RTL & Solid Craft Verification across all 5 `src/app/` Pages (10 tests):
 *  11. `AccuracyPage`: renders awaiting-maturation amber notice with solid `dark:border-amber-700`.
 *  12. `AccuracyPage`: renders early-sample amber notice under HKEX (`0700.HK`) parity with solid `dark:border-amber-700`.
 *  13. `AdminAccessPage`: renders solid rose `Suspend` (`border-rose-300 dark:border-rose-800`) and user filter tabs.
 *  14. `AdminAccessPage`: surfaces `ApiError` in solid rose alert & dismiss button (`border-rose-300 dark:border-rose-800 focus-visible:ring-rose-500`).
 *  15. `SystemHealthPage`: renders solid emerald badges (`border-emerald-300 dark:border-emerald-700`) and solid emerald `Copied` confirmation.
 *  16. `SystemHealthPage`: renders solid rose badges (`border-rose-300 dark:border-rose-800`) and offline LLM callout with `/settings` link.
 *  17. `LoginPage`: renders solid rose `login-error-alert` (`border-rose-300 dark:border-rose-800`) for `not_configured` and `suspended`.
 *  18. `LoginPage`: renders brushed-gold dev-login CTA and solid unconfigured fallback cleanly.
 *  19. `ObservabilityPage`: opens Deep Telemetry drawer and renders solid `border-amber-300`, `border-amber-500`, and `border-white dark:border-slate-900` borders.
 *  20. Multi-page exhaustive live DOM audit across all 5 rendered `src/app/` pages verifying 0 translucent border/ring/divide classes, 0 non-scrim bg alpha, 0 glass/blur/color mixing, 0 nested interactives, and 0 duplicate checkmarks.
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

import type {
  AccessRequest,
  AllowlistEntry,
  AuthConfig,
  ObservabilitySummary,
  SystemHealth,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  AccuracyStats,
  ChiefVerdictAccuracy,
  PipelineHealthResponse,
  PipelineTrustSummary,
  Prediction,
  ReportDetail,
  UserDetail,
} from "@/types/api";

const navMocks = vi.hoisted(() => ({
  pathname: "/accuracy",
  searchParams: new URLSearchParams(),
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navMocks.pathname,
  useRouter: () => ({
    push: navMocks.push,
    replace: navMocks.replace,
  }),
  useSearchParams: () => navMocks.searchParams,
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
    resolveOutcomes: vi.fn(),
    fetchAccessRequests: vi.fn(),
    fetchAllowlist: vi.fn(),
    fetchUsers: vi.fn(),
    approveAccessRequest: vi.fn(),
    denyAccessRequest: vi.fn(),
    addAllowlist: vi.fn(),
    removeAllowlist: vi.fn(),
    suspendUser: vi.fn(),
    reactivateUser: vi.fn(),
    setUserRole: vi.fn(),
    fetchSystemHealth: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchAuthConfig: vi.fn(),
    googleLoginUrl: vi.fn(() => "/api/v1/auth/login"),
    devLoginUrl: vi.fn(() => "/api/v1/auth/dev-login"),
    fetchObservability: vi.fn(),
    downloadObservabilityCsv: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import AccuracyPage from "@/app/accuracy/page";
import AdminAccessPage from "@/app/admin/access/page";
import SystemHealthPage from "@/app/admin/system/page";
import LoginPage from "@/app/login/page";
import ObservabilityPage from "@/app/observability/page";

// ── File Paths & CI Hygiene Scanners ─────────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");

const ACCURACY_PAGE_PATH = path.join(APP_ROOT, "accuracy", "page.tsx");
const ADMIN_ACCESS_PAGE_PATH = path.join(APP_ROOT, "admin", "access", "page.tsx");
const ADMIN_SYSTEM_PAGE_PATH = path.join(APP_ROOT, "admin", "system", "page.tsx");
const LOGIN_PAGE_PATH = path.join(APP_ROOT, "login", "page.tsx");
const OBSERVABILITY_PAGE_PATH = path.join(APP_ROOT, "observability", "page.tsx");

const OWNED_PAGE_PATHS = [
  ACCURACY_PAGE_PATH,
  ADMIN_ACCESS_PAGE_PATH,
  ADMIN_SYSTEM_PAGE_PATH,
  LOGIN_PAGE_PATH,
  OBSERVABILITY_PAGE_PATH,
] as const;

const BACKEND_AUTH_ROUTE_PATH = path.resolve(
  __dirname,
  "../../../backend/app/api/routes/auth.py",
);
const BACKEND_AUTH_PYTEST_PATH = path.resolve(
  __dirname,
  "../../../backend/tests/test_auth_config_and_headers.py",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "auth-headers-and-app-pages-solid-craft.test.tsx",
);

const BORDER_RING_DIVIDE_ALPHA_RE =
  /(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/;
const NON_SCRIM_BG_ALPHA_RE =
  /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const NAMED_EXPORT_RE =
  /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECKMARK = ["\u2713", "\u2713"].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractPythonFunctionBlock(source: string, fnName: string): string {
  const defRe = new RegExp(`(?:async\\s+)?def\\s+${fnName}\\s*\\(`);
  const match = defRe.exec(source);
  if (!match) return "";
  const rest = source.slice(match.index);
  const nextMatch = /\n(?:@router\.|(?:async\s+)?def\s+|class\s+)/.exec(
    rest.slice(1),
  );
  return nextMatch ? rest.slice(0, nextMatch.index + 1) : rest;
}

function assertDomSolidCraftHygiene(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECKMARK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(BORDER_RING_DIVIDE_ALPHA_RE);

    for (const match of cls.matchAll(NON_SCRIM_BG_ALPHA_RE)) {
      const token = match[0];
      expect(
        ALLOWED_SCRIM_RE.test(token),
        `Unexpected translucent bg token "${token}" in "${cls}"`,
      ).toBe(true);
    }
  }
}

// ── Shared Fixtures & Helpers ────────────────────────────────────────────────

const activeQueryClients: QueryClient[] = [];

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeQueryClients.push(qc);
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>,
    ),
  };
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

function setupAdminAccessMocks(): void {
  const requests: AccessRequest[] = [
    {
      email: "alice@desk.io",
      name: "Alice Chan",
      status: "pending",
      requested_at: "2026-12-20T09:00:00Z",
      decided_at: null,
      decided_by: null,
    },
  ];
  const allowlist: AllowlistEntry[] = [
    {
      email: "lead@desk.io",
      role: "admin",
      note: "Desk Lead",
      invited_by: "bootstrap",
      created_at: "2026-12-01T00:00:00Z",
    },
  ];
  const users: UserDetail[] = [
    {
      id: 1,
      email: "lead@desk.io",
      username: "Desk Lead",
      saved_sectors: ["ai"],
      preferences: {},
      role: "admin",
      status: "active",
      picture: null,
      last_login_at: "2026-12-25T08:00:00Z",
      created_at: "2026-01-10T00:00:00Z",
      updated_at: "2026-12-25T08:00:00Z",
    },
    {
      id: 2,
      email: "researcher@desk.io",
      username: "Equity Researcher",
      saved_sectors: ["ai"],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: "2026-12-24T12:00:00Z",
      created_at: "2026-02-10T00:00:00Z",
      updated_at: "2026-12-24T12:00:00Z",
    },
    {
      id: 3,
      email: "paused@desk.io",
      username: "Paused Account",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "suspended",
      picture: null,
      last_login_at: "2026-12-10T12:00:00Z",
      created_at: "2026-03-10T00:00:00Z",
      updated_at: "2026-12-10T12:00:00Z",
    },
  ];
  vi.mocked(api.fetchAccessRequests).mockResolvedValue(requests);
  vi.mocked(api.fetchAllowlist).mockResolvedValue(allowlist);
  vi.mocked(api.fetchUsers).mockResolvedValue(users);
  vi.mocked(api.approveAccessRequest).mockResolvedValue(allowlist[0]);
  vi.mocked(api.denyAccessRequest).mockResolvedValue({ ok: true });
  vi.mocked(api.addAllowlist).mockResolvedValue(allowlist[0]);
  vi.mocked(api.removeAllowlist).mockResolvedValue(undefined);
  vi.mocked(api.suspendUser).mockResolvedValue({
    ...users[1],
    status: "suspended",
  });
  vi.mocked(api.reactivateUser).mockResolvedValue({
    ...users[2],
    status: "active",
  });
  vi.mocked(api.setUserRole).mockResolvedValue({ ...users[1], role: "admin" });
}

function makeSystemHealth(
  overrides: Partial<SystemHealth> = {},
): SystemHealth {
  return {
    llm_provider: "ollama",
    llm_model: "qwen3.5:9b",
    llm_ready: true,
    llm_latency_ms: 42,
    llm_hint: "",
    langgraph_ok: true,
    chromadb_docs: 14820,
    fred_key_set: true,
    sec_edgar_configured: true,
    ...overrides,
  };
}

function makeTrust(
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
    accuracy_pct: 74.0,
    accuracy_correct: 29,
    accuracy_scored: 39,
    accuracy_pending: 4,
    avg_excess_return_pct: 1.9,
    top_failures: [],
    recent_failed_run_ids: [],
    provider_name: "ollama",
    provider_model: "qwen3.5:9b",
    ...overrides,
  };
}

function makePipelineHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 38,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

function makeObservabilitySummary(): ObservabilitySummary {
  return {
    stages: [
      {
        node_name: "validate_reasoning",
        n: 18,
        avg_seconds: 43.1,
        avg_slot_wait_ms: 18500,
        prompt_tokens: 42000,
        completion_tokens: 8400,
        failures: 0,
      },
      {
        node_name: "synthesize_thesis",
        n: 18,
        avg_seconds: 24.4,
        avg_slot_wait_ms: 3200,
        prompt_tokens: 31000,
        completion_tokens: 6100,
        failures: 0,
      },
      {
        node_name: "fetch_news",
        n: 18,
        avg_seconds: 10.9,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
    ],
    runs: 18,
    refetch_count: 2,
    refetch_rate: 0.11,
    articles_per_card: 6.4,
    avg_retrieval_hits: 9.2,
    avg_same_ticker_share: 0.86,
    accuracy: [
      { horizon_days: 7, direction: "BULLISH", n: 10, correct: 8 },
    ],
    empty: false,
    total_stage_runs: 54,
    total_stage_failures: 0,
    stage_reliability_pct: 100,
    top_failing_stage: null,
  };
}

beforeEach(() => {
  navMocks.pathname = "/accuracy";
  navMocks.searchParams = new URLSearchParams();
  navMocks.push.mockReset();
  navMocks.replace.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  vi.clearAllMocks();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrust());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makePipelineHealth());
  vi.mocked(api.fetchSystemHealth).mockResolvedValue(makeSystemHealth());
  vi.mocked(api.fetchAuthConfig).mockResolvedValue({
    google_configured: true,
    dev_login_available: false,
  } as AuthConfig);
  vi.mocked(api.fetchObservability).mockResolvedValue(
    makeObservabilitySummary(),
  );
  setupAccuracyMocks();
  setupAdminAccessMocks();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  while (activeQueryClients.length > 0) {
    activeQueryClients.pop()?.clear();
  }
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Zero-Translucent Border/Ring/Divide & Next.js 16 Hygiene (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Zero-Translucent Border/Ring/Divide & Next.js 16 Hygiene across 5 src/app/ Pages (5 tests)", () => {
  it("1. enforces 0 translucent border/ring/divide matches, 0 non-scrim bg-*/NN, 0 .al-glass, 0 backdrop-blur, and 0 color mixing across all 5 owned pages", () => {
    // Non-vacuous positive & negative fixtures
    for (const disallowed of [
      "dark:border-amber-500/25",
      "border-rose-500/40",
      "border-rose-500/35",
      "focus-visible:ring-rose-500/50",
      "border-emerald-600/40",
      "border-rose-600/40",
      "border-emerald-600/50",
      "border-amber-300/90",
      "border-amber-500/60",
      "border-white/25",
      "dark:border-slate-900/40",
    ]) {
      expect(
        BORDER_RING_DIVIDE_ALPHA_RE.test(disallowed),
        `Expected regex to flag ${disallowed}`,
      ).toBe(true);
    }

    for (const allowed of [
      "dark:border-amber-700",
      "border-rose-300 dark:border-rose-800",
      "focus-visible:ring-rose-500",
      "border-emerald-300 dark:border-emerald-700",
      "border-amber-300",
      "border-amber-500",
      "border-white dark:border-slate-900",
    ]) {
      expect(
        BORDER_RING_DIVIDE_ALPHA_RE.test(allowed),
        `Expected regex to permit ${allowed}`,
      ).toBe(false);
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxComments(raw);
      const label = path.relative(APP_ROOT, filePath).replace(/\\/g, "/");

      expect(stripped, label).not.toMatch(BORDER_RING_DIVIDE_ALPHA_RE);
      expect(raw, label).not.toMatch(BORDER_RING_DIVIDE_ALPHA_RE);
      expect(stripped, label).not.toMatch(COLOR_MIX_RE);
      expect(raw, label).not.toMatch(AL_GLASS_RE);
      expect(stripped, label).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, label).not.toMatch(BACKDROP_FILTER_RE);

      const nonScrimBg = Array.from(
        stripped.matchAll(NON_SCRIM_BG_ALPHA_RE),
      )
        .map((m) => m[0])
        .filter((token) => !ALLOWED_SCRIM_RE.test(token));
      expect(nonScrimBg, `${label} non-scrim bg-*/NN`).toEqual([]);
    }
  });

  it("2. verifies solid Light/Dark editorial border and focus-ring replacement tokens across all 5 owned pages", () => {
    const accuracySrc = stripTsxComments(
      fs.readFileSync(ACCURACY_PAGE_PATH, "utf8"),
    );
    const accessSrc = stripTsxComments(
      fs.readFileSync(ADMIN_ACCESS_PAGE_PATH, "utf8"),
    );
    const systemSrc = stripTsxComments(
      fs.readFileSync(ADMIN_SYSTEM_PAGE_PATH, "utf8"),
    );
    const loginSrc = stripTsxComments(fs.readFileSync(LOGIN_PAGE_PATH, "utf8"));
    const obsSrc = stripTsxComments(
      fs.readFileSync(OBSERVABILITY_PAGE_PATH, "utf8"),
    );

    expect(accuracySrc).toContain("border-amber-200");
    expect(accuracySrc).toContain("dark:border-amber-700");

    expect(accessSrc).toContain("border-rose-300");
    expect(accessSrc).toContain("dark:border-rose-800");
    expect(accessSrc).toContain("focus-visible:ring-rose-500");

    expect(systemSrc).toContain("border-emerald-300");
    expect(systemSrc).toContain("dark:border-emerald-700");
    expect(systemSrc).toContain("border-rose-300");
    expect(systemSrc).toContain("dark:border-rose-800");

    expect(loginSrc).toContain("border-rose-300");
    expect(loginSrc).toContain("dark:border-rose-800");

    expect(obsSrc).toContain("border-r border-amber-300");
    expect(obsSrc).toContain("border border-amber-500");
    expect(obsSrc).toContain("border-r border-white");
    expect(obsSrc).toContain("dark:border-slate-900");
  });

  it("3. enforces strict Next.js 16 default-only exports across all 5 owned src/app/ client pages", async () => {
    const modules = await Promise.all([
      import("@/app/accuracy/page"),
      import("@/app/admin/access/page"),
      import("@/app/admin/system/page"),
      import("@/app/login/page"),
      import("@/app/observability/page"),
    ]);

    for (const mod of modules) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const source = fs.readFileSync(filePath, "utf8");
      const label = path.relative(APP_ROOT, filePath).replace(/\\/g, "/");
      expect(source, label).not.toMatch(NAMED_EXPORT_RE);
    }
  });

  it("4. preserves all core data-testid anchors across all 5 owned src/app/ pages", () => {
    const accuracySrc = fs.readFileSync(ACCURACY_PAGE_PATH, "utf8");
    const accessSrc = fs.readFileSync(ADMIN_ACCESS_PAGE_PATH, "utf8");
    const systemSrc = fs.readFileSync(ADMIN_SYSTEM_PAGE_PATH, "utf8");
    const loginSrc = fs.readFileSync(LOGIN_PAGE_PATH, "utf8");
    const obsSrc = fs.readFileSync(OBSERVABILITY_PAGE_PATH, "utf8");

    for (const id of [
      "accuracy-header-subtitle",
      "accuracy-predictions-section",
      "accuracy-page-scored-rate",
      "accuracy-page-directional-share",
    ]) {
      expect(accuracySrc).toContain(id);
    }

    for (const id of [
      "admin-access-summary",
      "admin-access-error",
      "admin-access-error-dismiss",
      "admin-access-user-filters",
    ]) {
      expect(accessSrc).toContain(id);
    }

    for (const id of [
      "system-health-overall-badge",
      "system-health-actions",
      "system-health-refresh-btn",
      "system-health-copy-btn",
      "admin-system-llm-status",
      "admin-system-llm-offline-callout",
      "system-health-langgraph-badge",
    ]) {
      expect(systemSrc).toContain(id);
    }

    for (const id of [
      "login-auth-card",
      "auth-proof-strip",
      "login-error-alert",
      "login-google-link",
      "login-dev-login-link",
      "login-unconfigured-notice",
      "auth-plans-link",
    ]) {
      expect(loginSrc).toContain(id);
    }

    for (const id of [
      "obs-deep-telemetry-section",
      "obs-deep-telemetry-toggle",
      "obs-primary-stages-list",
    ]) {
      expect(obsSrc).toContain(id);
    }
  });

  it("5. enforces zero private host paths, zero personal handles, and zero duplicate checkmarks across all owned files", () => {
    for (const filePath of [
      ...OWNED_PAGE_PATHS,
      BACKEND_AUTH_ROUTE_PATH,
      BACKEND_AUTH_PYTEST_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.basename(filePath);
      expect(raw, label).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, label).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, label).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), label).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, label).not.toContain(DOUBLE_CHECKMARK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Backend auth.py Transparency & Cache-Control: no-store Contract (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Backend auth.py Config Transparency & Cache-Control: no-store Contract (5 tests)", () => {
  it("6. verifies auth_config returns google_configured, dev_login_available, auth_bypass_active, session_ttl_days, and NO_STORE_HEADERS with zero secrets", () => {
    const source = fs.readFileSync(BACKEND_AUTH_ROUTE_PATH, "utf8");
    const block = extractPythonFunctionBlock(source, "auth_config");

    expect(source).toContain('NO_STORE_HEADERS = {"Cache-Control": "no-store"}');
    expect(block).toContain('"google_configured": google_configured()');
    expect(block).toContain('"dev_login_available": _dev_login_available()');
    expect(block).toContain(
      '"auth_bypass_active": bool(settings.auth_bypass_email)',
    );
    expect(block).toContain('"session_ttl_days": settings.session_ttl_days');
    expect(block).toContain("headers=NO_STORE_HEADERS");
    expect(block).not.toContain("session_secret_key");
    expect(block).not.toContain("google_client_secret");
  });

  it("7. verifies auth_signup normalizes body.email.strip().lower() and returns ok, status, email, google_configured, and NO_STORE_HEADERS", () => {
    const source = fs.readFileSync(BACKEND_AUTH_ROUTE_PATH, "utf8");
    const block = extractPythonFunctionBlock(source, "auth_signup");

    expect(block).toContain("normalized_email = body.email.strip().lower()");
    expect(block).toContain('"ok": True');
    expect(block).toContain('"status": "open"');
    expect(block).toContain('"email": normalized_email');
    expect(block).toContain('"google_configured": google_configured()');
    expect(block).toContain("headers=NO_STORE_HEADERS");
  });

  it("8. verifies auth_logout attaches NO_STORE_HEADERS, deletes session cookie, and sets SIGNED_OUT_COOKIE", () => {
    const source = fs.readFileSync(BACKEND_AUTH_ROUTE_PATH, "utf8");
    const block = extractPythonFunctionBlock(source, "auth_logout");

    expect(block).toContain('JSONResponse({"ok": True}, headers=NO_STORE_HEADERS)');
    expect(block).toContain("response.delete_cookie(");
    expect(block).toContain("key=settings.session_cookie_name");
    expect(block).toContain("key=SIGNED_OUT_COOKIE");
  });

  it("9. verifies auth_login, auth_callback, and auth_dev_login enforce Cache-Control: no-store across all redirect responses", () => {
    const source = fs.readFileSync(BACKEND_AUTH_ROUTE_PATH, "utf8");
    const helperBlock = extractPythonFunctionBlock(source, "_no_store_redirect");
    const loginBlock = extractPythonFunctionBlock(source, "auth_login");
    const callbackBlock = extractPythonFunctionBlock(source, "auth_callback");
    const devLoginBlock = extractPythonFunctionBlock(source, "auth_dev_login");

    expect(helperBlock).toContain(
      "return RedirectResponse(url, headers=NO_STORE_HEADERS)",
    );
    expect(loginBlock).toContain(
      '_no_store_redirect(_frontend("/login", error="not_configured"))',
    );
    expect(loginBlock).toContain('response.headers["Cache-Control"] = "no-store"');

    expect(callbackBlock).not.toContain("RedirectResponse(");
    expect(callbackBlock).toContain('_no_store_redirect(_frontend("/login", error="not_configured"))');
    expect(callbackBlock).toContain('_no_store_redirect(_frontend("/login", error="oauth_failed"))');
    expect(callbackBlock).toContain('_no_store_redirect(_frontend("/login", error="email_unverified"))');
    expect(callbackBlock).toContain('_no_store_redirect(_frontend("/login", error="suspended"))');
    expect(callbackBlock).toContain('_no_store_redirect(_frontend("/"))');

    expect(devLoginBlock).not.toContain("RedirectResponse(");
    expect(devLoginBlock).toContain('_no_store_redirect(_frontend("/login", error="not_configured"))');
    expect(devLoginBlock).toContain('_no_store_redirect(_frontend("/"))');
  });

  it("10. verifies backend pytest suite test_auth_config_and_headers.py defines exactly 5 tests covering all auth endpoints and no-store headers", () => {
    const pytestSource = fs.readFileSync(BACKEND_AUTH_PYTEST_PATH, "utf8");
    const testDefs = pytestSource.match(/^(?:async\s+)?def\s+test_\w+/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(pytestSource).toContain("/api/v1/auth/config");
    expect(pytestSource).toContain("/api/v1/auth/signup");
    expect(pytestSource).toContain("/api/v1/auth/logout");
    expect(pytestSource).toContain("/api/v1/auth/dev-login");
    expect(pytestSource).toContain("/api/v1/auth/login");
    expect(pytestSource).toContain("  Trader@Example.COM  ");
    expect(pytestSource).toContain('"no-store"');
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL & Solid Craft Verification across 5 Pages (10)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Behavioral RTL & Solid Craft Verification across 5 src/app/ Pages (10 tests)", () => {
  it("11. AccuracyPage: renders awaiting-maturation amber notice with solid dark:border-amber-700 and zero dark:border-amber-500/25", async () => {
    navMocks.pathname = "/accuracy";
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

    const { container } = renderWithProviders(<AccuracyPage />);

    const notice = await screen.findByText(
      "Outcomes score once 7-day checks mature.",
    );
    expect(notice.className).toContain("border-amber-200");
    expect(notice.className).toContain("dark:border-amber-700");
    expect(notice.className).not.toContain("dark:border-amber-500/25");
    assertDomSolidCraftHygiene(container);
  });

  it("12. AccuracyPage: renders early-sample amber notice under HKEX (0700.HK) parity with solid dark:border-amber-700", async () => {
    navMocks.pathname = "/accuracy";
    window.localStorage.setItem("marketpulse-market", "hk");
    setupAccuracyMocks({
      stats: makeAccuracyStats({
        total: 15,
        checked: 7,
        unchecked: 8,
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

    const { container } = renderWithProviders(<AccuracyPage />);

    const notice = await screen.findByText(/Early sample/i);
    expect(notice).toHaveTextContent("7/30 matured checks");
    expect(notice.className).toContain("border-amber-200");
    expect(notice.className).toContain("dark:border-amber-700");
    expect(notice.className).not.toContain("dark:border-amber-500/25");
    expect(await screen.findByText("0700.HK")).toBeInTheDocument();
    assertDomSolidCraftHygiene(container);
  });

  it("13. AdminAccessPage: renders solid rose Suspend button (border-rose-300 dark:border-rose-800) and filters users cleanly", async () => {
    navMocks.pathname = "/admin/access";
    const { container } = renderWithProviders(<AdminAccessPage />);

    await screen.findByText("Equity Researcher");

    const suspendButtons = screen.getAllByRole("button", { name: "Suspend" });
    expect(suspendButtons.length).toBeGreaterThanOrEqual(2);
    for (const btn of suspendButtons) {
      expect(btn.className).toContain("border-rose-300");
      expect(btn.className).toContain("dark:border-rose-800");
      expect(btn.className).not.toContain("border-rose-500/40");
    }

    fireEvent.click(screen.getByTestId("admin-access-filter-suspended"));
    expect(screen.getByText("Paused Account")).toBeInTheDocument();
    expect(screen.queryByText("Equity Researcher")).not.toBeInTheDocument();

    assertDomSolidCraftHygiene(container);
  });

  it("14. AdminAccessPage: renders solid rose ApiError banner & dismiss button (focus-visible:ring-rose-500) and dismisses cleanly", async () => {
    navMocks.pathname = "/admin/access";
    vi.mocked(api.approveAccessRequest).mockRejectedValueOnce(
      new ApiError(409, "Invite already exists."),
    );

    const { container } = renderWithProviders(<AdminAccessPage />);

    await screen.findByText("Alice Chan");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    const alert = await screen.findByTestId("admin-access-error");
    expect(alert.className).toContain("border-rose-300");
    expect(alert.className).toContain("dark:border-rose-800");
    expect(alert.className).not.toContain("border-rose-500/35");

    const dismissBtn = screen.getByTestId("admin-access-error-dismiss");
    expect(dismissBtn.className).toContain("border-rose-300");
    expect(dismissBtn.className).toContain("dark:border-rose-800");
    expect(dismissBtn.className).toContain("focus-visible:ring-rose-500");
    expect(dismissBtn.className).not.toContain("focus-visible:ring-rose-500/50");
    expect(dismissBtn.className).not.toContain("border-rose-500/35");

    assertDomSolidCraftHygiene(container);

    fireEvent.click(dismissBtn);
    expect(screen.queryByTestId("admin-access-error")).not.toBeInTheDocument();
  });

  it("15. SystemHealthPage: renders solid emerald status badges and solid emerald Copied confirmation (zero border-emerald-600/40 or /50)", async () => {
    navMocks.pathname = "/admin/system";
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<SystemHealthPage />);

    const overallBadge = await screen.findByTestId("system-health-overall-badge");
    const llmBadge = screen.getByTestId("admin-system-llm-status");
    const langgraphBadge = screen.getByTestId("system-health-langgraph-badge");

    for (const badge of [overallBadge, llmBadge, langgraphBadge]) {
      expect(badge.className).toContain("border-emerald-300");
      expect(badge.className).toContain("dark:border-emerald-700");
      expect(badge.className).not.toContain("border-emerald-600/40");
    }

    const copyBtn = screen.getByTestId("system-health-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied");
    });
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");
    expect(copyBtn.className).not.toContain("border-emerald-600/50");
    assertDomSolidCraftHygiene(container);
  });

  it("16. SystemHealthPage: renders solid rose degraded badges (border-rose-300 dark:border-rose-800) and offline LLM callout with /settings link", async () => {
    navMocks.pathname = "/admin/system";
    vi.mocked(api.fetchSystemHealth).mockResolvedValue(
      makeSystemHealth({
        llm_ready: false,
        llm_hint: "Start Ollama on port 11434.",
        langgraph_ok: false,
        fred_key_set: false,
        sec_edgar_configured: false,
      }),
    );

    const { container } = renderWithProviders(<SystemHealthPage />);

    const overallBadge = await screen.findByTestId("system-health-overall-badge");
    const llmBadge = screen.getByTestId("admin-system-llm-status");
    const langgraphBadge = screen.getByTestId("system-health-langgraph-badge");

    for (const badge of [overallBadge, llmBadge, langgraphBadge]) {
      expect(badge.className).toContain("border-rose-300");
      expect(badge.className).toContain("dark:border-rose-800");
      expect(badge.className).not.toContain("border-rose-600/40");
    }

    const callout = screen.getByTestId("admin-system-llm-offline-callout");
    expect(callout).toHaveTextContent("Start Ollama on port 11434.");
    expect(
      screen.getByTestId("admin-system-llm-settings-link"),
    ).toHaveAttribute("href", "/settings");
    assertDomSolidCraftHygiene(container);
  });

  it("17. LoginPage: renders solid rose login-error-alert (border-rose-300 dark:border-rose-800, zero border-rose-500/35) for OAuth error codes", async () => {
    navMocks.pathname = "/login";
    navMocks.searchParams = new URLSearchParams("error=not_configured");

    const { container, unmount } = renderWithProviders(<LoginPage />);

    const alert = await screen.findByTestId("login-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert.className).toContain("border-rose-300");
    expect(alert.className).toContain("dark:border-rose-800");
    expect(alert.className).not.toContain("border-rose-500/35");
    expect(alert).toHaveTextContent(
      "Sign-in isn't available yet. Please contact the administrator.",
    );
    assertDomSolidCraftHygiene(container);
    unmount();

    navMocks.searchParams = new URLSearchParams("error=suspended");
    const second = renderWithProviders(<LoginPage />);
    const suspendedAlert = await screen.findByTestId("login-error-alert");
    expect(suspendedAlert.className).toContain("border-rose-300");
    expect(suspendedAlert.className).toContain("dark:border-rose-800");
    expect(suspendedAlert).toHaveTextContent(
      "Your access has been suspended. Contact the administrator.",
    );
    assertDomSolidCraftHygiene(second.container);
  });

  it("18. LoginPage: renders brushed-gold dev-login CTA when !google_configured && dev_login_available and solid unconfigured fallback otherwise", async () => {
    navMocks.pathname = "/login";
    vi.mocked(api.fetchAuthConfig).mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    } as AuthConfig);

    const first = renderWithProviders(<LoginPage />);
    const devLink = await screen.findByTestId("login-dev-login-link");
    expect(devLink).toHaveAttribute("href", "/api/v1/auth/dev-login");
    expect(devLink).toHaveClass("al-gold-gradient");
    assertDomSolidCraftHygiene(first.container);
    first.unmount();

    vi.mocked(api.fetchAuthConfig).mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: false,
    } as AuthConfig);
    const second = renderWithProviders(<LoginPage />);
    const notice = await screen.findByTestId("login-unconfigured-notice");
    expect(notice).toHaveTextContent(
      "Sign-in isn't configured yet. Please contact the administrator.",
    );
    assertDomSolidCraftHygiene(second.container);
  });

  it("19. ObservabilityPage: expands Deep Telemetry drawer and renders solid border-amber-300, border-amber-500, and border-white dark:border-slate-900", async () => {
    navMocks.pathname = "/observability";
    const { container } = renderWithProviders(<ObservabilityPage />);

    const toggle = await screen.findByTestId("obs-deep-telemetry-toggle");
    fireEvent.click(toggle);

    const primaryList = await screen.findByTestId("obs-primary-stages-list");
    expect(primaryList).toBeInTheDocument();

    const slotWaitOverlay = container.querySelector<HTMLElement>(
      '[aria-label^="Slot wait "]',
    );
    expect(slotWaitOverlay).not.toBeNull();
    expect(slotWaitOverlay?.className).toContain("border-amber-300");
    expect(slotWaitOverlay?.className).not.toContain("border-amber-300/90");

    const tokenSegments = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        'button[aria-label$="% token share"]',
      ),
    );
    expect(tokenSegments.length).toBeGreaterThanOrEqual(2);
    for (const seg of tokenSegments) {
      expect(seg.className).toContain("border-white");
      expect(seg.className).toContain("dark:border-slate-900");
      expect(seg.className).not.toContain("border-white/25");
      expect(seg.className).not.toContain("dark:border-slate-900/40");
    }

    assertDomSolidCraftHygiene(container);
  });

  it("20. executes an exhaustive multi-page live DOM audit across all 5 owned src/app/ routes with zero translucent borders, zero glass/blur, and zero nested interactives", async () => {
    navMocks.searchParams = new URLSearchParams("error=oauth_failed");

    const routes: Array<{
      name: string;
      pathname: string;
      element: React.ReactElement;
      readyCheck: () => Promise<unknown>;
    }> = [
      {
        name: "accuracy",
        pathname: "/accuracy",
        element: <AccuracyPage />,
        readyCheck: () => screen.findByText(/Early sample/i),
      },
      {
        name: "admin/access",
        pathname: "/admin/access",
        element: <AdminAccessPage />,
        readyCheck: () => screen.findByTestId("admin-access-summary"),
      },
      {
        name: "admin/system",
        pathname: "/admin/system",
        element: <SystemHealthPage />,
        readyCheck: () => screen.findByTestId("system-health-overall-badge"),
      },
      {
        name: "login",
        pathname: "/login",
        element: <LoginPage />,
        readyCheck: () => screen.findByTestId("login-error-alert"),
      },
      {
        name: "observability",
        pathname: "/observability",
        element: <ObservabilityPage />,
        readyCheck: () => screen.findByTestId("obs-deep-telemetry-toggle"),
      },
    ];

    for (const route of routes) {
      navMocks.pathname = route.pathname;
      const view = renderWithProviders(route.element);
      await route.readyCheck();

      if (route.name === "observability") {
        fireEvent.click(screen.getByTestId("obs-deep-telemetry-toggle"));
        await screen.findByTestId("obs-primary-stages-list");
      }

      assertDomSolidCraftHygiene(view.container);
      view.unmount();
    }
  });
});
