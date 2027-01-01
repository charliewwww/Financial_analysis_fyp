/**
 * Cycle 251 — Track 251A (`381st` Vitest Suite, EXACTLY `20` tests):
 * Backend Agents Repository Hardening (`backend/app/db/repositories/agents.py`)
 * Static Contracts + `formatAgentRosterSummary` Pure Helper + `<AgentGallery />`
 * Solid Editorial `agents-roster-summary-pill`, Live Creation/Deletion Sync,
 * Directory Filter/Sort & 2-Tab Coexistence, Mobile Safety, and Full 14-Layer
 * CI Fortress Static + Rendered Live-DOM Audits.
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

import type { PerformanceReport } from "@/lib/api";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/agents",
}));

vi.mock("@/lib/api", () => ({
  createAgentSkill: vi.fn(),
  deleteAgent: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  AGENT_MAKER_STARTER_TEMPLATES,
  AgentGallery,
  formatAgentRosterSummary,
} from "@/components/AgentGallery";

// ── File Paths & 14-Layer CI Fortress Patterns ───────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const AGENTS_REPO_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "agents.py",
);
const AGENTS_HARDENING_PYTEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_agents_repo_hardening.py",
);
const AGENT_GALLERY_PATH = path.join(SRC_ROOT, "components", "AgentGallery.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "agents-repo-hardening-and-roster-posture-pill.test.tsx",
);

const ALL_TRACK_DELIVERABLES = [
  AGENTS_REPO_PATH,
  AGENTS_HARDENING_PYTEST_PATH,
  AGENT_GALLERY_PATH,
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
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder:text|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9#-]+|\[[^\]]+\])\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const UNSAFE_SCHEME_PATTERN = "(?:javascript|data|vbscript|file)";
const LAYER_14A_LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*${UNSAFE_SCHEME_PATTERN}:|\\{\\s*["'\`]\\s*${UNSAFE_SCHEME_PATTERN}:)`,
  "i",
);
const LAYER_14A_DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
const UNSAFE_DOM_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function stripPythonComments(source: string): string {
  return source.replace(/#.*$/gm, "");
}

function extractPythonFunction(source: string, fnName: string): string {
  const re = new RegExp(`^(?:async\\s+)?def\\s+${fnName}\\s*\\(`, "m");
  const match = re.exec(source);
  if (!match) return "";
  const rest = source.slice(match.index);
  const next = /\n(?:async\s+)?def\s+|\nclass\s+/.exec(rest.slice(1));
  return next ? rest.slice(0, next.index + 1) : rest;
}

function findAlphaTokens(code: string, allowScrim = false): string[] {
  const found: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(code)) !== null) {
    const token = match[1] ?? "";
    if (!token) continue;
    if (allowScrim && ALLOWED_SCRIM_RE.test(token)) continue;
    found.push(token);
  }
  return found;
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const effectRegex = /(?:React\.)?useEffect\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = effectRegex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let body = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx] ?? "";
      if (ch === "(") depth += 1;
      else if (ch === ")") depth -= 1;
      if (depth > 0) body += ch;
      idx += 1;
    }
    bodies.push(body);
  }
  return bodies;
}

function assertDomFourteenLayerClean(root: HTMLElement): void {
  const interactiveSelector = "a, button, input, select, textarea";
  for (const el of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(el.querySelector(interactiveSelector)).toBeNull();
  }

  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  for (const anchor of Array.from(
    root.querySelectorAll<HTMLAnchorElement>("a"),
  )) {
    const href = anchor.getAttribute("href") ?? "";
    expect(UNSAFE_DOM_SCHEME_RE.test(href)).toBe(false);
    if (anchor.getAttribute("target") === "_blank") {
      expect(anchor.getAttribute("rel")).toContain("noopener");
      expect(anchor.getAttribute("rel")).toContain("noreferrer");
    }
  }

  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";
    const fill = el.getAttribute("fill") ?? "";
    const stroke = el.getAttribute("stroke") ?? "";

    for (const val of [cls, style, fill, stroke]) {
      expect(val).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(val).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(val).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(val).not.toMatch(COLOR_MIX_RE);
      expect(val).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(findAlphaTokens(` ${cls} `, false)).toEqual([]);
  }
}

// ── Shared AgentGallery Fixtures ─────────────────────────────────────────────

const BUILTIN_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Maps upstream bottlenecks and capex ripple effects.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Tracks trend structure and breakout follow-through.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Evaluates cash flow durability and valuation multiples.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Stress-tests downside asymmetry and invalidation triggers.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
];

const CUSTOM_AGENT_A: AgentSummary = {
  id: 2511,
  name: "HKEX Southbound Flow Analyst",
  description: "Tracks Stock Connect inflows and short-interest shifts.",
  is_builtin: false,
  created_at: "2026-12-20T09:00:00Z",
  updated_at: null,
};

const CUSTOM_AGENT_B: AgentSummary = {
  id: 2512,
  name: "Options Volatility Analyst",
  description: "Monitors IV rank, skew shifts, and dealer gamma.",
  is_builtin: false,
  created_at: "2026-12-21T09:00:00Z",
  updated_at: null,
};

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-251a",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler demand supports rack shipments.",
    key_catalyst: "CoWoS allocation expansion",
    key_risk: "Export license tightening",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-24T12:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makePerformanceReport(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 12,
      scored: 10,
      pending: 2,
      correct: 7,
      directional_scored: 9,
      directional_correct: 7,
      neutral_scored: 1,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 0.7,
    directional_hit_rate: 7 / 9,
    directional_wilson_low: 0.45,
    directional_wilson_high: 0.94,
    coverage_rate: 0.9,
    wilson_low: 0.4,
    wilson_high: 0.9,
    p_value_vs_coin: 0.34,
    significant: false,
    avg_followed_return_pct: 1.92,
    median_followed_return_pct: 2.1,
    avg_excess_followed_pct: 0.71,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.65,
      momentum: 0.55,
      benchmark_avg_pct: 1.21,
    },
    brier_score: 0.18,
    information_coefficient: 0.31,
    calibration: [],
    by_agent: [
      { key: "Supply Chain Analyst", n: 10, correct: 9, hit_rate: 0.9 },
      { key: "Momentum Analyst", n: 8, correct: 6, hit_rate: 0.75 },
      { key: "Value Analyst", n: 6, correct: 3, hit_rate: 0.5 },
      { key: "Risk Analyst", n: 4, correct: 1, hit_rate: 0.25 },
    ],
    by_source: [{ key: "analyst", n: 10, correct: 7, hit_rate: 0.7 }],
    by_market: [{ key: "us", n: 10, correct: 7, hit_rate: 0.7 }],
    equity_curve: [],
    max_drawdown_pct: 1.2,
    sharpe: 1.74,
    turnover: 10,
    cost_per_correct_usd: 0.016,
    estimated_cost_usd: 0.11,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

function makeDefaultSignals(): SignalCard[] {
  return [
    makeSignalCard({
      id: 25101,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-24T12:00:00Z",
    }),
    makeSignalCard({
      id: 25102,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 3,
      created_at: "2026-12-24T12:01:00Z",
    }),
    makeSignalCard({
      id: 25103,
      ticker: "NVDA",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: "2026-12-24T12:02:00Z",
    }),
    makeSignalCard({
      id: 25104,
      ticker: "NVDA",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-24T12:03:00Z",
    }),
    makeSignalCard({
      id: 25105,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-12-24T11:50:00Z",
    }),
  ];
}

function mockGalleryApi(options?: {
  agents?: AgentSummary[];
  signals?: SignalCard[];
}) {
  vi.mocked(api.fetchAgents).mockResolvedValue(options?.agents ?? BUILTIN_AGENTS);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
  const signals = options?.signals ?? makeDefaultSignals();
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: signals,
    total: signals.length,
    page: 1,
    page_size: 40,
  });
}

function renderAgentGallery() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <AgentGallery />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend agents.py Hardening & Pytest Static Contracts (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend agents.py Repository Hardening Static Contracts (5 tests)", () => {
  const repoRaw = fs.readFileSync(AGENTS_REPO_PATH, "utf8");
  const repoCode = stripPythonComments(repoRaw);

  // 1
  it("1. verifies func import, _normalize_email, and _email_match predicate in backend/app/db/repositories/agents.py", () => {
    expect(repoRaw).toContain(
      "from sqlalchemy import delete, func, insert, or_, select, update",
    );
    expect(repoRaw).toContain("def _normalize_email(email: str | None) -> str:");
    expect(repoRaw).toContain('return (email or "").strip().lower()');
    expect(repoRaw).toContain("def _email_match(norm_email: str)");
    expect(repoRaw).toContain(
      "func.lower(func.trim(agents.c.user_email)) == norm_email",
    );
  });

  // 2
  it("2. verifies list_agents, get_agent, and has_visible_agent_name use normalized _email_match with built-in-only blank-email scoping", () => {
    for (const fnName of [
      "list_agents",
      "get_agent",
      "has_visible_agent_name",
    ]) {
      const fnCode = extractPythonFunction(repoCode, fnName);
      expect(fnCode, fnName).toContain("_normalize_email(user_email)");
      expect(fnCode, fnName).toContain("agents.c.is_builtin.is_(True)");
      expect(fnCode, fnName).toContain("_email_match(norm_email)");
      // Executable code uses normalized _email_match rather than raw equality
      expect(fnCode, fnName).not.toContain("agents.c.user_email == user_email");
    }

    const hasNameFn = extractPythonFunction(repoCode, "has_visible_agent_name");
    expect(hasNameFn).toContain('target = (name or "").strip().lower()');
    expect(hasNameFn).toContain("if not target:");
    expect(hasNameFn).toContain("return False");
  });

  // 3
  it("3. verifies create_agent_with_skill validates blank fields with ValueError, normalizes fields, and guards collisions before insert", () => {
    const fnCode = extractPythonFunction(repoCode, "create_agent_with_skill");
    expect(fnCode).toContain("owner_email = _normalize_email(user_email)");
    expect(fnCode).toContain('raise ValueError("User email must not be blank.")');
    expect(fnCode).toContain('raise ValueError("Agent name must not be blank.")');
    expect(fnCode).toContain(
      'raise ValueError("Skill content must not be blank.")',
    );
    expect(fnCode).toContain(
      "description.strip() or None if isinstance(description, str) else None",
    );
    expect(fnCode).toContain(
      'cleaned_skill_name = (skill_name or "").strip() or f"{cleaned_name} Skill"',
    );
    expect(fnCode).toContain(
      'cleaned_skill_type = (skill_type or "").strip().lower() or "domain"',
    );
    expect(fnCode).toContain("user_email=owner_email");

    const collisionIdx = fnCode.indexOf("has_visible_agent_name");
    const insertIdx = fnCode.indexOf("insert(agents)");
    expect(collisionIdx).toBeGreaterThan(-1);
    expect(insertIdx).toBeGreaterThan(collisionIdx);
  });

  // 4
  it("4. verifies delete_agent normalizes owner email, rejects blank emails, checks normalized owner equality, and cascades skills", () => {
    const fnCode = extractPythonFunction(repoCode, "delete_agent");
    expect(fnCode).toContain("owner_email = _normalize_email(user_email)");
    expect(fnCode).toContain("if not owner_email:");
    expect(fnCode).toContain("return False");
    expect(fnCode).toContain('_normalize_email(row["user_email"]) != owner_email');
    expect(fnCode).not.toContain('row["user_email"] != user_email');
    expect(fnCode).toContain("delete(skills).where(skills.c.agent_id == agent_id)");
    expect(fnCode).toContain("delete(agents).where(agents.c.id == agent_id)");
  });

  // 5
  it("5. verifies backend/tests/test_agents_repo_hardening.py defines strictly 5 pytest tests covering all hardening contracts", () => {
    const pytestSrc = fs.readFileSync(AGENTS_HARDENING_PYTEST_PATH, "utf8");
    const testDefs =
      pytestSrc.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    expect(pytestSrc).toContain("  Dev@Local ");
    expect(pytestSrc).toContain("AgentNameConflictError");
    expect(pytestSrc).toContain("other@local");
    expect(pytestSrc).toContain("pytest.raises(ValueError");
    expect(pytestSrc).toContain("delete_agent");
    expect(pytestSrc).toContain("get_agent_for_run");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — AgentGallery.tsx Static 14-Layer CI Fortress & Privacy (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — AgentGallery.tsx Static 14-Layer CI Fortress & Privacy Hygiene (4 tests)", () => {
  // 6
  it("6. verifies AgentGallery.tsx exports formatAgentRosterSummary, renders solid agents-roster-summary-pill span, and avoids setState in useEffect", () => {
    const raw = fs.readFileSync(AGENT_GALLERY_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    expect(raw).toContain("export function formatAgentRosterSummary(");
    expect(raw).toContain('data-testid="agents-roster-summary-pill"');
    expect(raw).toContain("border-[var(--al-outline)]");
    expect(raw).toContain("bg-slate-100");
    expect(raw).toContain("dark:bg-[#1e293b]");
    expect(raw).toContain("dark:text-slate-200");

    const effectBodies = extractUseEffectBodies(stripped);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  // 7
  it("7. passes Layers 1–12 static scan on AgentGallery.tsx with non-vacuous positive & negative proofs", () => {
    expect(
      findAlphaTokens(" bg-slate-100/80 border-[var(--al-gold)]/40 "),
    ).toEqual(["bg-slate-100/80", "border-[var(--al-gold)]/40"]);
    expect(
      findAlphaTokens(" bg-slate-100 border-[var(--al-outline)] dark:bg-[#1e293b] "),
    ).toEqual([]);

    const raw = fs.readFileSync(AGENT_GALLERY_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(findAlphaTokens(content, false)).toEqual([]);
    }
  });

  // 8
  it("8. passes Layers 13–14 static scan on AgentGallery.tsx with non-vacuous positive & negative proofs", () => {
    expect(
      LAYER_13A_RGBA_HSLA_RE.test(`${["rg", "ba"].join("")}(15,23,42,0.5)`),
    ).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#1e293b80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="javascript:alert(1)"'),
    ).toBe(true);
    expect(LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="/tickers"')).toBe(false);

    const raw = fs.readFileSync(AGENT_GALLERY_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(content).not.toMatch(LAYER_14A_LITERAL_UNSAFE_HREF_RE);
      expect(content).not.toMatch(LAYER_14A_DANGEROUS_HTML_RE);
    }
  });

  // 9
  it("9. enforces privacy & copy hygiene (0 host paths, 0 personal handles, 0 duplicate checkmarks) across all 4 Track 251A deliverables", () => {
    expect(`bad ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`bad ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`bad ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of ALL_TRACK_DELIVERABLES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.relative(REPO_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Pure Unit Tests for formatAgentRosterSummary (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — formatAgentRosterSummary Pure Unit Tests (5 tests)", () => {
  // 10
  it("10. returns empty string for 0/0, negative counts, and non-finite inputs (NaN / Infinity)", () => {
    expect(formatAgentRosterSummary(0, 0)).toBe("");
    expect(formatAgentRosterSummary(-4, -2)).toBe("");
    expect(formatAgentRosterSummary(Number.NaN, Number.NaN)).toBe("");
    expect(
      formatAgentRosterSummary(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
    ).toBe("");
  });

  // 11
  it("11. returns singular '1 built-in desk' for (1, 0) and plural '4 built-in desks' for (4, 0)", () => {
    expect(formatAgentRosterSummary(1, 0)).toBe("1 built-in desk");
    expect(formatAgentRosterSummary(4, 0)).toBe("4 built-in desks");
    expect(formatAgentRosterSummary(2, 0)).toBe("2 built-in desks");
  });

  // 12
  it("12. returns '{b} built-in · {c} custom' whenever customCount > 0", () => {
    expect(formatAgentRosterSummary(4, 2)).toBe("4 built-in · 2 custom");
    expect(formatAgentRosterSummary(4, 1)).toBe("4 built-in · 1 custom");
    expect(formatAgentRosterSummary(1, 3)).toBe("1 built-in · 3 custom");
  });

  // 13
  it("13. clamps mixed negative/non-finite inputs independently to 0", () => {
    expect(formatAgentRosterSummary(4, -3)).toBe("4 built-in desks");
    expect(formatAgentRosterSummary(1, Number.NaN)).toBe("1 built-in desk");
    expect(formatAgentRosterSummary(-2, 2)).toBe("0 built-in · 2 custom");
    expect(formatAgentRosterSummary(Number.NaN, 1)).toBe("0 built-in · 1 custom");
  });

  // 14
  it("14. floors fractional positive inputs deterministically", () => {
    expect(formatAgentRosterSummary(4.9, 0)).toBe("4 built-in desks");
    expect(formatAgentRosterSummary(1.7, 0.9)).toBe("1 built-in desk");
    expect(formatAgentRosterSummary(4.7, 2.9)).toBe("4 built-in · 2 custom");
    expect(formatAgentRosterSummary(0.9, 0.4)).toBe("");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — Rendered <AgentGallery /> Roster Pill & Coexistence Tests (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — Rendered <AgentGallery /> agents-roster-summary-pill & Live DOM Audits (6 tests)", () => {
  // 15
  it("15. renders non-interactive solid pill for 4 built-in desks, singular 1 built-in desk, and hides pill when roster is empty", async () => {
    mockGalleryApi({ agents: BUILTIN_AGENTS });
    const firstView = renderAgentGallery();

    const pill = await screen.findByTestId("agents-roster-summary-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("4 built-in desks");
    expect(pill.getAttribute("role")).toBeNull();
    expect(pill.closest("a, button")).toBeNull();
    firstView.unmount();

    mockGalleryApi({ agents: [BUILTIN_AGENTS[0]] });
    const singleView = renderAgentGallery();
    expect(
      await screen.findByTestId("agents-roster-summary-pill"),
    ).toHaveTextContent("1 built-in desk");
    singleView.unmount();

    mockGalleryApi({ agents: [] });
    renderAgentGallery();
    await screen.findByText("No analysts yet.");
    expect(screen.queryByTestId("agents-roster-summary-pill")).toBeNull();
  });

  // 16
  it("16. renders '4 built-in · 2 custom' with crisp solid Light/Dark editorial classes when built-in and custom desks coexist", async () => {
    mockGalleryApi({
      agents: [...BUILTIN_AGENTS, CUSTOM_AGENT_A, CUSTOM_AGENT_B],
    });

    renderAgentGallery();

    const pill = await screen.findByTestId("agents-roster-summary-pill");
    expect(pill).toHaveTextContent("4 built-in · 2 custom");
    expect(pill).toHaveClass(
      "inline-flex",
      "min-w-0",
      "max-w-full",
      "shrink-0",
      "items-center",
      "rounded-full",
      "border",
      "border-[var(--al-outline)]",
      "bg-slate-100",
      "font-mono",
      "tabular-nums",
      "text-slate-700",
      "dark:bg-[#1e293b]",
      "dark:text-slate-200",
    );
  });

  // 17
  it("17. updates agents-roster-summary-pill live on custom agent creation and deletion", async () => {
    let roster: AgentSummary[] = [...BUILTIN_AGENTS];
    vi.mocked(api.fetchAgents).mockImplementation(async () => roster);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeDefaultSignals(),
      total: 5,
      page: 1,
      page_size: 40,
    });
    const starter = AGENT_MAKER_STARTER_TEMPLATES[0];
    vi.mocked(api.createAgentSkill).mockImplementation(async () => {
      roster = [...BUILTIN_AGENTS, CUSTOM_AGENT_A];
      return CUSTOM_AGENT_A;
    });
    vi.mocked(api.deleteAgent).mockImplementation(async () => {
      roster = [...BUILTIN_AGENTS];
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    renderAgentGallery();

    expect(
      await screen.findByTestId("agents-roster-summary-pill"),
    ).toHaveTextContent("4 built-in desks");

    // Apply starter template and submit -> updates pill live to 4 built-in · 1 custom
    fireEvent.click(screen.getByTestId(`agent-template-${starter.id}`));
    fireEvent.click(screen.getByRole("button", { name: /create agent/i }));

    await waitFor(() => {
      expect(screen.getByTestId("agents-roster-summary-pill")).toHaveTextContent(
        "4 built-in · 1 custom",
      );
    });

    // Delete custom agent -> reverts pill live back to 4 built-in desks
    fireEvent.click(
      screen.getByRole("button", { name: `Delete ${CUSTOM_AGENT_A.name}` }),
    );

    await waitFor(() => {
      expect(screen.getByTestId("agents-roster-summary-pill")).toHaveTextContent(
        "4 built-in desks",
      );
    });
  });

  // 18
  it("18. coexists cleanly with Specialist Directory All/Built-in/Custom filters and 3-lens sort controls", async () => {
    mockGalleryApi({
      agents: [...BUILTIN_AGENTS, CUSTOM_AGENT_A, CUSTOM_AGENT_B],
    });

    renderAgentGallery();

    const pill = await screen.findByTestId("agents-roster-summary-pill");
    expect(pill).toHaveTextContent("4 built-in · 2 custom");

    // Filter to Custom only -> cards filter to 2, roster summary pill stays accurate
    fireEvent.click(screen.getByTestId("agent-filter-custom"));
    const grid = screen.getByTestId("agent-cards-grid");
    expect(
      within(grid).getAllByTestId(/^agent-card-\d+$/),
    ).toHaveLength(2);
    expect(screen.getByTestId("agents-roster-summary-pill")).toHaveTextContent(
      "4 built-in · 2 custom",
    );

    // Switch back to All and sort by Top Hit Rate & Most Calls
    fireEvent.click(screen.getByTestId("agent-filter-all"));
    fireEvent.click(screen.getByTestId("agent-sort-hit_rate"));
    expect(screen.getByTestId("agent-sort-hit_rate")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByTestId("agent-sort-calls"));
    expect(screen.getByTestId("agent-sort-calls")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("agents-roster-summary-pill")).toHaveTextContent(
      "4 built-in · 2 custom",
    );
  });

  // 19
  it("19. stays visible across Analysts <-> Conviction Sandbox tab switches with mobile-safe wrapping and zero duplicate DOM IDs", async () => {
    mockGalleryApi({
      agents: [...BUILTIN_AGENTS, CUSTOM_AGENT_A],
    });

    const { container } = renderAgentGallery();

    const pill = await screen.findByTestId("agents-roster-summary-pill");
    expect(pill).toHaveTextContent("4 built-in · 1 custom");
    expect(pill.parentElement).toHaveClass(
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    // Switch to Conviction Sandbox tab -> pill remains anchored in header
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    await screen.findByTestId("desk-weighting-sandbox");
    expect(screen.getByTestId("agents-roster-summary-pill")).toHaveTextContent(
      "4 built-in · 1 custom",
    );

    // Zero duplicate DOM IDs
    const ids = Array.from(container.querySelectorAll("[id]")).map((el) =>
      el.getAttribute("id"),
    );
    expect(new Set(ids).size).toBe(ids.length);

    // Switch back to Analysts tab
    fireEvent.click(screen.getByTestId("agents-tab-analysts"));
    await screen.findByTestId("agent-cards-grid");
    expect(screen.getByTestId("agents-roster-summary-pill")).toHaveTextContent(
      "4 built-in · 1 custom",
    );
  });

  // 20
  it("20. passes full rendered live-DOM 14-Layer CI Fortress audit on both Analysts and Conviction Sandbox tabs", async () => {
    mockGalleryApi({
      agents: [...BUILTIN_AGENTS, CUSTOM_AGENT_A, CUSTOM_AGENT_B],
    });

    const { container } = renderAgentGallery();

    await screen.findByTestId("agents-roster-summary-pill");
    await screen.findByTestId("agent-card-2512");
    assertDomFourteenLayerClean(container);

    // Toggle dark mode and switch to Conviction Sandbox tab -> audit live DOM again
    document.documentElement.classList.add("dark");
    fireEvent.click(screen.getByTestId("agents-tab-sandbox"));
    await screen.findByTestId("desk-weighting-sandbox");
    assertDomFourteenLayerClean(container);
  });
});
