/**
 * MarketPulse Cycle 254 — Track 254B (`391st` Vitest Suite, EXACTLY `20` tests):
 * Backend Auth & Users Routes Hardening (`routes/auth.py` + `routes/users.py`)
 * Static Contracts + `<ProfilePage />` Solid Editorial Account Posture Pill
 * (`profile-account-posture-pill`), Strict Next.js 16 Default-Only Export,
 * Coexistence Across Tabs / Display Name / Backup-Restore / Privacy Mask,
 * and Complete 15-Layer CI Fortress Static + Rendered DOM Audits.
 *
 * - Block 1 — Backend Static Hardening & Pytest Suite Contracts (5 tests):
 *   1. Verifies `routes/auth.py` imports `ensure_google_registered` &
 *      `MAX_SESSION_TOKEN_LEN` and calls `ensure_google_registered()` in both
 *      `auth_login` and `auth_callback`.
 *   2. Verifies `auth_callback` enforces strict boolean `email_verified`
 *      (`is not True`) and checks pre-existing `suspended` accounts BEFORE
 *      calling `user_repo.record_login`.
 *   3. Verifies `auth_logout` guards `auth_repo.delete_session` with
 *      `len(token) <= MAX_SESSION_TOKEN_LEN` while always emitting
 *      `NO_STORE_HEADERS` and clearing cookies cleanly.
 *   4. Verifies `routes/users.py` sets `Cache-Control: no-store` in `get_me` &
 *      `update_me`, normalizes `norm_user`, requires `profile.status == "active"`
 *      for bootstrap-admin promotion, and sanitizes `username` + `saved_sectors`.
 *   5. Verifies `backend/tests/test_auth_and_users_routes_hardening.py` defines
 *      EXACTLY 5 `def test_` pytest tests covering all Track 254B backend guards.
 *
 * - Block 2 — `app/profile/page.tsx` Next.js 16 Export, 15-Layer Fortress & Hygiene (4 tests):
 *   6. Enforces strict Next.js 16 default-only export (runtime + static) and
 *      internal non-exported `buildAccountPosture` on `app/profile/page.tsx`.
 *   7. Passes full 15-Layer CI Fortress static audit on `app/profile/page.tsx`
 *      with non-vacuous positive & negative scanner self-checks.
 *   8. Verifies `profile-account-posture-pill` exact solid Light/Dark classes
 *      and zero `setState` inside `useEffect` in `app/profile/page.tsx`.
 *   9. Enforces privacy & copy hygiene (`0` local host paths, `0` personal
 *      handles, `0` duplicate checkmarks) across all 5 Track 254B deliverables.
 *
 * - Block 3 — Rendered `<ProfilePage />` Account Posture Pill & Coexistence (11 tests):
 *  10. Renders `profile-account-posture-pill` (`Active · Admin · 2 sectors`)
 *      as non-interactive `<span>` with exact solid Light/Dark editorial classes.
 *  11. Renders singular `Active · Member · 1 sector` for an active regular user
 *      while keeping the existing `Researcher` `<Pill>` intact.
 *  12. Renders `Active · Member` cleanly when `saved_sectors` is empty (`0`).
 *  13. Renders `Suspended · Member` and `Suspended · Admin · 1 sector` (with
 *      duplicate/blank sector deduplication) when `profile.status === "suspended"`.
 *  14. Omits `profile-account-posture-pill` during loading and error states,
 *      revealing it cleanly once profile data resolves.
 *  15. Updates `profile-account-posture-pill` live when saved sectors change
 *      and the `["me"]` query cache updates/refetches (`0 -> 1 -> 3 -> 0`).
 *  16. Coexists cleanly with inline display-name edit & save (`updateMe`) and
 *      refreshes cleanly after `["me"]` invalidation.
 *  17. Keeps `profile-account-posture-pill` visible and stable across all 3
 *      workspace tabs (`Defaults & Risk`, `Journal & Streaks`, `Notes & Backup`).
 *  18. Coexists cleanly with `WorkspaceBackupCard` export & instant restore
 *      inside `Notes & Backup` tab.
 *  19. Coexists cleanly with `Hide $` privacy mask & `Copy Profile` Markdown
 *      export with zero `$` leakage and zero nested interactives.
 *  20. Runs exhaustive rendered 15-Layer CI Fortress DOM audit across Active
 *      Admin, Active Member, Suspended, and all 3 workspace tabs.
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

import * as ProfilePageModule from "@/app/profile/page";
import ProfilePage from "@/app/profile/page";
import * as api from "@/lib/api";
import type { PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import { createWorkspaceBackupSnapshot } from "@/lib/workspace-backup";
import type {
  AgentSummary,
  SignalCard,
  UserDetail,
  WatchlistItem,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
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
    fetchAgents: vi.fn(),
    fetchAuthConfig: vi.fn(),
    fetchMarketFx: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMe: vi.fn(),
    fetchPerformance: vi.fn(),
    fetchSignals: vi.fn(),
    fetchWatchlist: vi.fn(),
    updateMe: vi.fn(),
  };
});

// ── File Paths & Permanent 15-Layer CI Fortress Scanners ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const AUTH_ROUTE_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "auth.py",
);
const USERS_ROUTE_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "users.py",
);
const BACKEND_TEST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_auth_and_users_routes_hardening.py",
);
const PROFILE_PAGE_PATH = path.join(SRC_ROOT, "app", "profile", "page.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "auth-users-routes-hardening-and-profile-posture.test.tsx",
);

const ALL_TRACK_DELIVERABLES = [
  AUTH_ROUTE_PY_PATH,
  USERS_ROUTE_PY_PATH,
  BACKEND_TEST_PY_PATH,
  PROFILE_PAGE_PATH,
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
const RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const UNSAFE_SCHEME_PATTERN = "(?:javascript|data|vbscript|file)";
const LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*${UNSAFE_SCHEME_PATTERN}:|\\{\\s*["'\`]\\s*${UNSAFE_SCHEME_PATTERN}:)`,
  "i",
);
const UNSAFE_DOM_HREF_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;
const LAYER_15A_DYNAMIC_EXEC_RE =
  /\beval\s*\(|\bnew\s+Function\s*\(|\bsetTimeout\s*\(\s*["'`]|\bsetInterval\s*\(\s*["'`]/;
const LAYER_15B_DOM_HTML_SINK_RE =
  /\.innerHTML\s*=|\.outerHTML\s*=|\bdocument\.write(?:ln)?\s*\(|\.insertAdjacentHTML\s*\(/;
const LAYER_15E_DOCUMENT_COOKIE_RE = /\bdocument\.cookie\s*=/;
const LAYER_15H_DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
const NAMED_EXPORT_RE =
  /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{|\*)/m;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK = [CHECK_GLYPH, CHECK_GLYPH].join("");

const EXPECTED_POSTURE_PILL_CLASSES = [
  "inline-flex",
  "min-w-0",
  "max-w-full",
  "shrink-0",
  "items-center",
  "rounded-full",
  "border",
  "border-[var(--al-outline)]",
  "bg-slate-100",
  "px-2.5",
  "py-0.5",
  "font-mono",
  "text-[11px]",
  "font-semibold",
  "tabular-nums",
  "text-slate-700",
  "dark:bg-[#1e293b]",
  "dark:text-slate-200",
] as const;

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractPythonFunctionBlock(source: string, fnName: string): string {
  const defRe = new RegExp(`(?:async\\s+)?def\\s+${fnName}\\s*\\(`);
  const match = defRe.exec(source);
  if (!match) return "";
  const rest = source.slice(match.index);
  const nextMatch = /\n(?:@router\.|(?:async\s+)?def\s+)/.exec(rest.slice(1));
  return nextMatch ? rest.slice(0, nextMatch.index + 1) : rest;
}

function scanNonScrimAlphaTokens(source: string): string[] {
  const hits: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  for (const match of ` ${source} `.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
    const token = match[1] ?? "";
    if (!ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
      hits.push(token);
    }
  }
  return hits;
}

function assertDomFifteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);

  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  for (const anchor of Array.from(root.querySelectorAll<HTMLAnchorElement>("a"))) {
    const hrefAttr = anchor.getAttribute("href") ?? "";
    expect(UNSAFE_DOM_HREF_RE.test(hrefAttr)).toBe(false);
    if (anchor.getAttribute("target") === "_blank") {
      expect(anchor.getAttribute("rel")).toContain("noopener");
      expect(anchor.getAttribute("rel")).toContain("noreferrer");
    }
  }

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    for (const value of [cls, styleAttr]) {
      expect(value).not.toMatch(RGBA_HSLA_RE);
      expect(value).not.toMatch(HEX_ALPHA_RE);
      expect(value).not.toMatch(SLASH_ALPHA_RE);
      expect(value).not.toMatch(COLOR_MIX_RE);
      expect(value).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(scanNonScrimAlphaTokens(cls)).toEqual([]);
  }
}

// ── Realistic Fixtures & Render Helpers ──────────────────────────────────────

function makeProfile(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 1,
    email: "desk.lead@marketpulse.io",
    username: "Elena Lin",
    saved_sectors: ["ai_semiconductors", "hk_tech"],
    preferences: {},
    role: "admin",
    status: "active",
    picture: null,
    last_login_at: "2026-12-26T00:10:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-12-26T00:10:00Z",
    ...overrides,
  };
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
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
    run_id: "run-254b",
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
    created_at: "2026-12-26T00:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makePerformance(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 12,
      scored: 8,
      pending: 4,
      correct: 6,
      directional_scored: 8,
      directional_correct: 6,
      neutral_scored: 0,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 0.75,
    directional_hit_rate: 0.75,
    wilson_low: 0.41,
    wilson_high: 0.93,
    p_value_vs_coin: 0.14,
    significant: false,
    avg_followed_return_pct: 2.1,
    median_followed_return_pct: 1.8,
    avg_excess_followed_pct: 1.2,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.52,
      momentum: 0.54,
      benchmark_avg_pct: 0.8,
    },
    brier_score: 0.2,
    information_coefficient: 0.14,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: -2.6,
    sharpe: 1.25,
    turnover: 8,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function seedProfileMocks(options?: {
  profile?: Partial<UserDetail>;
  watchlist?: WatchlistItem[];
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
        sector_id: "ai_semiconductors",
        added_at: "2026-12-20T00:00:00Z",
      },
      {
        id: 2,
        ticker: "0700.HK",
        notes: null,
        sector_id: "hk_tech",
        added_at: "2026-12-21T00:00:00Z",
      },
    ],
  );
  vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeSignalCard({ id: 1, ticker: "NVDA", signal: "BULLISH", conviction: 4 }),
      makeSignalCard({ id: 2, ticker: "0700.HK", signal: "NEUTRAL", conviction: 3 }),
    ],
    total: 2,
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
    as_of: "2026-12-26T00:00:00Z",
    source: "yfinance",
    cached: true,
  });
  vi.mocked(api.updateMe).mockResolvedValue(
    makeProfile({ ...options?.profile, username: "Elena L." }),
  );
}

const activeClients: QueryClient[] = [];

function renderProfilePage() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <ProfilePage />
        </MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/profile");
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
  vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  while (activeClients.length > 0) {
    activeClients.pop()?.clear();
  }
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
// BLOCK 1 — Backend Static Hardening & Pytest Suite Contracts (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend routes/auth.py & routes/users.py Static Hardening Contracts (5 tests)", () => {
  const authRouteSrc = fs.readFileSync(AUTH_ROUTE_PY_PATH, "utf8");
  const usersRouteSrc = fs.readFileSync(USERS_ROUTE_PY_PATH, "utf8");
  const backendTestSrc = fs.readFileSync(BACKEND_TEST_PY_PATH, "utf8");

  it("1. verifies routes/auth.py imports ensure_google_registered & MAX_SESSION_TOKEN_LEN and calls ensure_google_registered() in auth_login & auth_callback", () => {
    expect(authRouteSrc).toContain(
      "from app.core.auth import MAX_SESSION_TOKEN_LEN, SIGNED_OUT_COOKIE, hash_token",
    );
    expect(authRouteSrc).toContain(
      "from app.core.oauth import ensure_google_registered, google_configured, oauth",
    );

    const loginBlock = extractPythonFunctionBlock(authRouteSrc, "auth_login");
    expect(loginBlock).toContain("if not google_configured():");
    expect(loginBlock).toContain("ensure_google_registered()");
    expect(loginBlock.indexOf("ensure_google_registered()")).toBeGreaterThan(
      loginBlock.indexOf("if not google_configured():"),
    );

    const callbackBlock = extractPythonFunctionBlock(
      authRouteSrc,
      "auth_callback",
    );
    expect(callbackBlock).toContain("if not google_configured():");
    expect(callbackBlock).toContain("ensure_google_registered()");
    expect(callbackBlock.indexOf("ensure_google_registered()")).toBeGreaterThan(
      callbackBlock.indexOf("if not google_configured():"),
    );
  });

  it("2. verifies auth_callback enforces strict boolean email_verified and blocks pre-existing suspended accounts BEFORE record_login", () => {
    const callbackBlock = extractPythonFunctionBlock(
      authRouteSrc,
      "auth_callback",
    );

    expect(callbackBlock).toContain('userinfo.get("email_verified") is not True');
    expect(callbackBlock).not.toContain('not userinfo.get("email_verified"');

    const preCheckIdx = callbackBlock.indexOf(
      "existing = await user_repo.get_by_email(db, email)",
    );
    const suspendedReturnIdx = callbackBlock.indexOf(
      'if existing and existing.status == "suspended":',
    );
    const recordLoginIdx = callbackBlock.indexOf(
      "await user_repo.record_login(",
    );

    expect(preCheckIdx).toBeGreaterThan(-1);
    expect(suspendedReturnIdx).toBeGreaterThan(preCheckIdx);
    expect(recordLoginIdx).toBeGreaterThan(suspendedReturnIdx);
  });

  it("3. verifies auth_logout guards delete_session with MAX_SESSION_TOKEN_LEN and always sets NO_STORE_HEADERS and cookie clears", () => {
    const logoutBlock = extractPythonFunctionBlock(authRouteSrc, "auth_logout");

    expect(logoutBlock).toContain("len(token) <= MAX_SESSION_TOKEN_LEN");
    expect(logoutBlock).toContain(
      "await auth_repo.delete_session(db, hash_token(token))",
    );
    expect(logoutBlock).toContain("headers=NO_STORE_HEADERS");
    expect(logoutBlock).toContain("response.delete_cookie(");
    expect(logoutBlock).toContain("key=SIGNED_OUT_COOKIE");
  });

  it("4. verifies routes/users.py sets Cache-Control: no-store, guards active-only bootstrap promotion, and sanitizes PATCH fields", () => {
    expect(usersRouteSrc).toMatch(
      /from fastapi import [^\n]*\bResponse\b/,
    );

    const getMeBlock = extractPythonFunctionBlock(usersRouteSrc, "get_me");
    expect(getMeBlock).toContain('response.headers["Cache-Control"] = "no-store"');
    expect(getMeBlock).toContain('norm_user = (user or "").strip().lower()');
    expect(getMeBlock).toContain("norm_user in settings.bootstrap_admin_emails");
    expect(getMeBlock).toContain('profile.status == "active"');
    expect(getMeBlock).toContain('profile.role != "admin"');

    const updateMeBlock = extractPythonFunctionBlock(
      usersRouteSrc,
      "update_me",
    );
    expect(updateMeBlock).toContain(
      'response.headers["Cache-Control"] = "no-store"',
    );
    expect(updateMeBlock).toContain('norm_user = (user or "").strip().lower()');
    expect(updateMeBlock).toContain("clean_username.strip()");
    expect(updateMeBlock).toContain(
      "list(dict.fromkeys(s.strip() for s in body.saved_sectors if s and s.strip()))",
    );
  });

  it("5. verifies backend/tests/test_auth_and_users_routes_hardening.py defines EXACTLY 5 pytest tests covering all backend hardening paths", () => {
    const testDefs =
      backendTestSrc.match(/^\s*(?:async\s+)?def\s+test_[a-zA-Z0-9_]+\s*\(/gm) ??
      [];
    expect(testDefs).toHaveLength(5);
    expect(backendTestSrc).toContain("email_unverified");
    expect(backendTestSrc).toContain("error=suspended");
    expect(backendTestSrc).toContain("MAX_SESSION_TOKEN_LEN");
    expect(backendTestSrc).toContain("no-store");
    expect(backendTestSrc).toContain("saved_sectors");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — `app/profile/page.tsx` Next.js 16, 15-Layer Fortress & Hygiene (4)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — app/profile/page.tsx Next.js 16 Default-Only Export, 15-Layer Fortress & Hygiene (4 tests)", () => {
  const profileRaw = fs.readFileSync(PROFILE_PAGE_PATH, "utf8");
  const profileStripped = stripTsxComments(profileRaw);

  it("6. enforces strict Next.js 16 default-only export (runtime + static) and internal non-exported buildAccountPosture on app/profile/page.tsx", () => {
    expect(Object.keys(ProfilePageModule)).toEqual(["default"]);
    expect(typeof ProfilePageModule.default).toBe("function");

    expect(profileStripped).not.toMatch(NAMED_EXPORT_RE);
    expect(profileStripped).toMatch(
      /^\s*export\s+default\s+function\s+ProfilePage\b/m,
    );
    expect(profileStripped).toContain("function buildAccountPosture(");
    expect(profileStripped).not.toMatch(
      /export\s+function\s+buildAccountPosture/,
    );
  });

  it("7. passes complete 15-Layer CI Fortress static audit on app/profile/page.tsx with non-vacuous positive & negative proofs", () => {
    // Non-vacuous positive scanner checks
    expect(scanNonScrimAlphaTokens("bg-slate-100/80 border-[var(--al-gold)]/50")).toHaveLength(2);
    expect(`${["rg", "ba"].join("")}(15, 23, 42, 0.5)`).toMatch(RGBA_HSLA_RE);
    expect(["#1e293b", "80"].join("")).toMatch(HEX_ALPHA_RE);
    expect("oklch(1 0 0 / 10%)").toMatch(SLASH_ALPHA_RE);
    expect('eval("1+1")').toMatch(LAYER_15A_DYNAMIC_EXEC_RE);
    expect("el.innerHTML = x").toMatch(LAYER_15B_DOM_HTML_SINK_RE);
    expect('document.cookie = "a=1"').toMatch(LAYER_15E_DOCUMENT_COOKIE_RE);

    // Non-vacuous negative check on our exact posture pill classes
    expect(
      scanNonScrimAlphaTokens(EXPECTED_POSTURE_PILL_CLASSES.join(" ")),
    ).toEqual([]);

    for (const content of [profileRaw, profileStripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(RGBA_HSLA_RE);
      expect(content).not.toMatch(HEX_ALPHA_RE);
      expect(content).not.toMatch(SLASH_ALPHA_RE);
      expect(content).not.toMatch(LITERAL_UNSAFE_HREF_RE);
      expect(content).not.toMatch(LAYER_15A_DYNAMIC_EXEC_RE);
      expect(content).not.toMatch(LAYER_15B_DOM_HTML_SINK_RE);
      expect(content).not.toMatch(LAYER_15E_DOCUMENT_COOKIE_RE);
      expect(content).not.toMatch(LAYER_15H_DANGEROUS_HTML_RE);
      expect(scanNonScrimAlphaTokens(content)).toEqual([]);
    }
  });

  it("8. verifies profile-account-posture-pill solid Light/Dark classes and zero setState inside useEffect in app/profile/page.tsx", () => {
    expect(profileStripped).toContain(
      'data-testid="profile-account-posture-pill"',
    );
    for (const cls of EXPECTED_POSTURE_PILL_CLASSES) {
      expect(profileStripped, `missing posture pill class "${cls}"`).toContain(
        cls,
      );
    }

    const effectBlocks =
      profileStripped.match(
        /useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g,
      ) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("9. enforces zero local host paths, zero personal handles, and zero duplicate checkmarks across all 5 Track 254B deliverables", () => {
    for (const filePath of ALL_TRACK_DELIVERABLES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.basename(filePath);
      expect(raw, `${label}: Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label}: Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label}: Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label}: Handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label}: Double check`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered `<ProfilePage />` Posture Pill & Coexistence (11 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <ProfilePage /> Account Posture Pill, Live Updates & 15-Layer DOM Audit (11 tests)", () => {
  it("10. renders non-interactive solid editorial profile-account-posture-pill ('Active · Admin · 2 sectors') for an Active Admin with 2 sectors", async () => {
    seedProfileMocks({
      profile: {
        status: "active",
        role: "admin",
        saved_sectors: ["ai_semiconductors", "hk_tech"],
      },
    });

    renderProfilePage();

    const pill = await screen.findByTestId("profile-account-posture-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("Active · Admin · 2 sectors");
    expect(pill).toHaveAttribute("data-status", "active");
    expect(pill).toHaveAttribute("data-role", "admin");
    expect(pill).toHaveAttribute("data-sector-count", "2");
    expect(pill).not.toHaveAttribute("role", "button");
    expect(pill).not.toHaveAttribute("tabindex");
    for (const cls of EXPECTED_POSTURE_PILL_CLASSES) {
      expect(pill).toHaveClass(cls);
    }
  });

  it("11. renders singular 'Active · Member · 1 sector' for an Active regular user while keeping existing Researcher pill intact", async () => {
    seedProfileMocks({
      profile: {
        status: "active",
        role: "user",
        saved_sectors: ["ai_semiconductors"],
      },
    });

    renderProfilePage();

    const pill = await screen.findByTestId("profile-account-posture-pill");
    expect(pill).toHaveTextContent("Active · Member · 1 sector");
    expect(pill).toHaveAttribute("data-status", "active");
    expect(pill).toHaveAttribute("data-role", "user");
    expect(pill).toHaveAttribute("data-sector-count", "1");
    expect(screen.getByText("Researcher")).toBeInTheDocument();
  });

  it("12. renders 'Active · Member' cleanly with no sector suffix when saved_sectors is empty", async () => {
    seedProfileMocks({
      profile: {
        status: "active",
        role: "user",
        saved_sectors: [],
      },
    });

    renderProfilePage();

    const pill = await screen.findByTestId("profile-account-posture-pill");
    expect(pill.textContent?.trim()).toBe("Active · Member");
    expect(pill).toHaveAttribute("data-sector-count", "0");
    expect(pill.textContent).not.toContain("sector");
  });

  it("13. renders Suspended posture cleanly across Member (0 sectors) and Admin (deduplicated sectors) accounts", async () => {
    seedProfileMocks({
      profile: {
        status: "suspended",
        role: "user",
        saved_sectors: [],
      },
    });

    const first = renderProfilePage();
    const memberPill = await screen.findByTestId("profile-account-posture-pill");
    expect(memberPill.textContent?.trim()).toBe("Suspended · Member");
    expect(memberPill).toHaveAttribute("data-status", "suspended");
    expect(memberPill).toHaveAttribute("data-role", "user");
    expect(memberPill).toHaveAttribute("data-sector-count", "0");
    first.unmount();

    seedProfileMocks({
      profile: {
        status: "suspended",
        role: "admin",
        saved_sectors: [" ai_semiconductors ", "ai_semiconductors", "  ", ""],
      },
    });

    const second = renderProfilePage();
    const adminPill = await screen.findByTestId("profile-account-posture-pill");
    expect(adminPill.textContent?.trim()).toBe("Suspended · Admin · 1 sector");
    expect(adminPill).toHaveAttribute("data-status", "suspended");
    expect(adminPill).toHaveAttribute("data-role", "admin");
    expect(adminPill).toHaveAttribute("data-sector-count", "1");
    second.unmount();
  });

  it("14. omits profile-account-posture-pill while profile is loading or errored and reveals it once loaded", async () => {
    seedProfileMocks();
    const deferred = createDeferred<UserDetail>();
    vi.mocked(api.fetchMe).mockReturnValueOnce(deferred.promise);

    const loadingView = renderProfilePage();
    expect(
      screen.queryByTestId("profile-account-posture-pill"),
    ).not.toBeInTheDocument();

    await act(async () => {
      deferred.resolve(
        makeProfile({
          status: "active",
          role: "admin",
          saved_sectors: ["ai_semiconductors", "ev_battery"],
        }),
      );
      await Promise.resolve();
    });

    const pill = await screen.findByTestId("profile-account-posture-pill");
    expect(pill).toHaveTextContent("Active · Admin · 2 sectors");
    loadingView.unmount();

    // Error state must also omit posture pill cleanly
    vi.mocked(api.fetchMe).mockRejectedValueOnce(new Error("401 Unauthorized"));
    const errorView = renderProfilePage();
    expect(
      await screen.findByText(
        "Failed to load profile. Make sure you are authenticated.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("profile-account-posture-pill"),
    ).not.toBeInTheDocument();
    errorView.unmount();
  });

  it("15. updates profile-account-posture-pill live when saved sectors are toggled/saved and the profile query refreshes", async () => {
    seedProfileMocks({
      profile: {
        status: "active",
        role: "user",
        saved_sectors: [],
      },
    });

    const { queryClient } = renderProfilePage();

    const pill = await screen.findByTestId("profile-account-posture-pill");
    expect(pill.textContent?.trim()).toBe("Active · Member");

    // Simulate toggling 1 sector on and persisting via /users/me refetch
    vi.mocked(api.fetchMe).mockResolvedValueOnce(
      makeProfile({
        status: "active",
        role: "user",
        saved_sectors: ["ai_semiconductors"],
      }),
    );
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    });
    await waitFor(() => {
      expect(
        screen.getByTestId("profile-account-posture-pill").textContent?.trim(),
      ).toBe("Active · Member · 1 sector");
    });

    // Simulate adding 2 more sectors (total 3)
    vi.mocked(api.fetchMe).mockResolvedValueOnce(
      makeProfile({
        status: "active",
        role: "user",
        saved_sectors: ["ai_semiconductors", "hk_tech", "ev_battery"],
      }),
    );
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    });
    await waitFor(() => {
      expect(
        screen.getByTestId("profile-account-posture-pill").textContent?.trim(),
      ).toBe("Active · Member · 3 sectors");
    });

    // Simulate clearing all saved sectors back to 0
    vi.mocked(api.fetchMe).mockResolvedValueOnce(
      makeProfile({
        status: "active",
        role: "user",
        saved_sectors: [],
      }),
    );
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    });
    await waitFor(() => {
      expect(
        screen.getByTestId("profile-account-posture-pill").textContent?.trim(),
      ).toBe("Active · Member");
    });
  });

  it("16. coexists cleanly with inline display-name edit & save and reflects updated profile after invalidation", async () => {
    seedProfileMocks({
      profile: {
        username: "Elena Lin",
        status: "active",
        role: "admin",
        saved_sectors: ["ai_semiconductors", "hk_tech"],
      },
    });
    vi.mocked(api.updateMe).mockResolvedValueOnce(
      makeProfile({
        username: "Elena L.",
        status: "active",
        role: "admin",
        saved_sectors: ["ai_semiconductors", "hk_tech"],
      }),
    );
    vi.mocked(api.fetchMe)
      .mockResolvedValueOnce(
        makeProfile({
          username: "Elena Lin",
          status: "active",
          role: "admin",
          saved_sectors: ["ai_semiconductors", "hk_tech"],
        }),
      )
      .mockResolvedValueOnce(
        makeProfile({
          username: "Elena L.",
          status: "active",
          role: "admin",
          saved_sectors: ["ai_semiconductors", "hk_tech"],
        }),
      );

    renderProfilePage();

    expect(await screen.findByText("Elena Lin")).toBeInTheDocument();
    expect(screen.getByTestId("profile-account-posture-pill")).toHaveTextContent(
      "Active · Admin · 2 sectors",
    );

    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Elena L." },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(api.updateMe).toHaveBeenCalledWith({ username: "Elena L." });
    });
    expect(await screen.findByText("Elena L.")).toBeInTheDocument();
    expect(screen.getByTestId("profile-account-posture-pill")).toHaveTextContent(
      "Active · Admin · 2 sectors",
    );
  });

  it("17. keeps profile-account-posture-pill persistent across all 3 Profile workspace tabs with zero duplicate DOM IDs", async () => {
    seedProfileMocks({
      profile: {
        status: "active",
        role: "admin",
        saved_sectors: ["ai_semiconductors", "hk_tech"],
      },
    });

    const { container } = renderProfilePage();
    await screen.findByTestId("profile-workspace-tabs");

    for (const tabTestId of [
      "profile-tab-defaults",
      "profile-tab-journal",
      "profile-tab-notes",
    ] as const) {
      fireEvent.click(screen.getByTestId(tabTestId));
      const pill = screen.getByTestId("profile-account-posture-pill");
      expect(pill).toHaveTextContent("Active · Admin · 2 sectors");

      const ids = Array.from(container.querySelectorAll("[id]")).map(
        (el) => el.id,
      );
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("18. coexists cleanly with WorkspaceBackupCard backup & instant restore in Notes & Backup tab", async () => {
    seedProfileMocks({
      profile: {
        status: "active",
        role: "admin",
        saved_sectors: ["ai_semiconductors"],
      },
    });

    const { snapshot } = createWorkspaceBackupSnapshot(
      new Date("2026-12-26T00:15:00Z"),
    );
    snapshot.stores.portfolio.holdings = [
      {
        id: "h-254b-nvda",
        ticker: "NVDA",
        shares: 20,
        avgCost: 140,
        currency: "USD",
        addedAt: "2026-12-26T00:15:00.000Z",
      },
    ];

    renderProfilePage();
    await screen.findByTestId("profile-account-posture-pill");

    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    expect(screen.getByTestId("workspace-backup-card")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: JSON.stringify(snapshot) },
    });
    expect(
      screen.getByTestId("workspace-paste-diff-preview"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("workspace-paste-submit-btn"));
    expect(screen.getByTestId("workspace-backup-status")).toBeInTheDocument();
    expect(screen.getByTestId("profile-account-posture-pill")).toHaveTextContent(
      "Active · Admin · 1 sector",
    );
  });

  it("19. coexists cleanly with Hide $ privacy mask and Copy Profile Markdown export without leaking dollars or nesting interactives", async () => {
    seedProfileMocks({
      profile: {
        status: "active",
        role: "admin",
        saved_sectors: ["ai_semiconductors", "hk_tech"],
      },
    });

    const { container } = renderProfilePage();
    const pill = await screen.findByTestId("profile-account-posture-pill");

    fireEvent.click(screen.getByTestId("profile-defaults-privacy-btn"));
    expect(screen.getByTestId("profile-us-account-readout")).toHaveTextContent(
      "••••",
    );
    expect(pill).toHaveTextContent("Active · Admin · 2 sectors");

    await act(async () => {
      fireEvent.click(screen.getByTestId("profile-copy-summary-btn"));
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const md = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );
    expect(md).toContain("| Account Sizing Budget | •••• (US) · •••• (HKEX) |");
    expect(md).not.toContain("$");
    expect(md).not.toContain("HK$");
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });

  it("20. passes exhaustive rendered 15-Layer CI Fortress DOM audit across Active Admin, Active Member, Suspended, and all 3 tabs", async () => {
    const profileStates: Array<Partial<UserDetail>> = [
      {
        status: "active",
        role: "admin",
        saved_sectors: ["ai_semiconductors", "hk_tech"],
      },
      {
        status: "active",
        role: "user",
        saved_sectors: [],
      },
      {
        status: "suspended",
        role: "user",
        saved_sectors: ["ai_semiconductors"],
      },
    ];

    for (const profileOverride of profileStates) {
      seedProfileMocks({ profile: profileOverride });
      const view = renderProfilePage();
      await screen.findByTestId("profile-account-posture-pill");

      for (const tabTestId of [
        "profile-tab-defaults",
        "profile-tab-journal",
        "profile-tab-notes",
      ] as const) {
        fireEvent.click(screen.getByTestId(tabTestId));
        assertDomFifteenLayerClean(view.container);
      }

      view.unmount();
    }
  });
});
