/**
 * Cycle 252 — Track 252B (`385th` Vitest Suite, EXACTLY `20` tests):
 * Backend Chief Verdicts Repository Hardening (`backend/app/db/repositories/chief_verdicts.py`)
 * Static Contracts + `formatAccuracyCoverageLabel` Pure Helper + `<AccuracyStatsDisplay />`
 * Solid Editorial `accuracy-resolved-coverage-pill`, Signal-Type Sort & Breakdown Coexistence,
 * Mobile Safety, and Full 14-Layer CI Fortress Static + Rendered Live-DOM Audits.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AccuracyStatsDisplay,
  buildAccuracyStatsMarkdown,
  formatAccuracyCoverageLabel,
} from "@/components/AccuracyStats";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type { AccuracyStats } from "@/types/api";

// ── File Paths & 14-Layer CI Fortress Patterns ───────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const CHIEF_VERDICTS_REPO_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "chief_verdicts.py",
);
const CHIEF_VERDICTS_HARDENING_PYTEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_chief_verdicts_repo_hardening.py",
);
const ACCURACY_STATS_PATH = path.join(
  SRC_ROOT,
  "components",
  "AccuracyStats.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "chief-verdicts-repo-hardening-and-accuracy-coverage-pill.test.tsx",
);

const ALL_TRACK_DELIVERABLES = [
  CHIEF_VERDICTS_REPO_PATH,
  CHIEF_VERDICTS_HARDENING_PYTEST_PATH,
  ACCURACY_STATS_PATH,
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

function findAlphaTokens(code: string): string[] {
  const found: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(code)) !== null) {
    const token = match[1] ?? "";
    if (token) found.push(token);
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
    expect(findAlphaTokens(` ${cls} `)).toEqual([]);
  }
}

function makeStats(overrides: Partial<AccuracyStats> = {}): AccuracyStats {
  return {
    total: 30,
    checked: 24,
    unchecked: 6,
    direction_correct: 19,
    direction_incorrect: 5,
    direction_accuracy_pct: 79.2,
    avg_absolute_error_pct: 1.94,
    by_signal_type: {
      catalyst: { total: 4, correct: 0, accuracy_pct: null },
      macro: { total: 10, correct: 6, accuracy_pct: 60.0 },
      earnings: { total: 10, correct: 8, accuracy_pct: 80.0 },
      technical: { total: 6, correct: 5, accuracy_pct: 83.3 },
    },
    ...overrides,
  };
}

function getRenderedSignalTypeOrder(): string[] {
  const card = screen.getByTestId("accuracy-stats-by-type-card");
  return within(card)
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelector("td")?.textContent?.trim() ?? "");
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend chief_verdicts.py Hardening & Pytest Static Contracts (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend chief_verdicts.py Hardening & Pytest Static Contracts (5 tests)", () => {
  const repoRaw = fs.readFileSync(CHIEF_VERDICTS_REPO_PATH, "utf8");
  const repoCode = stripPythonComments(repoRaw);

  // 1
  it("1. verifies math & _canonicalize_ticker imports plus all internal sanitization helpers in chief_verdicts.py", () => {
    expect(repoRaw).toContain("import math");
    expect(repoRaw).toContain(
      "from app.services.prediction_resolver import _canonicalize_ticker",
    );
    expect(repoRaw).toContain("def _normalize_email(email: str | None) -> str:");
    expect(repoRaw).toContain('return (email or "").strip().lower()');
    expect(repoRaw).toContain(
      "def _legacy_hkex_alias(symbol: str) -> str | None:",
    );
    expect(repoRaw).toContain(
      "def _ticker_candidates(ticker: str) -> tuple[str, list[str]]:",
    );
    expect(repoRaw).toContain(
      "def _clamp_limit(limit: Any, *, default: int = 20, max_limit: int = 200) -> int:",
    );
    expect(repoRaw).toContain(
      "def _positive_float(value: Any) -> float | None:",
    );
    expect(repoRaw).toContain(
      "def _probability_float(value: Any) -> float | None:",
    );
    expect(repoRaw).toContain(
      "def _positive_int(value: Any, *, default: int = 5) -> int:",
    );

    const optFloatFn = extractPythonFunction(repoCode, "_optional_float");
    expect(optFloatFn).toContain("math.isfinite(number)");
  });

  // 2
  it("2. verifies _user_scope, _market_scope, _row_to_verdict_response, and _row_to_record normalize email, market, tickers, and numerics", () => {
    const userScopeFn = extractPythonFunction(repoCode, "_user_scope");
    expect(userScopeFn).toContain("_normalize_email(user_email)");
    expect(userScopeFn).toContain(
      "func.lower(func.trim(chief_verdicts.c.user_email)) == norm_email",
    );
    expect(userScopeFn).toContain("chief_verdicts.c.user_email.is_(None)");

    const marketScopeFn = extractPythonFunction(repoCode, "_market_scope");
    expect(marketScopeFn).toContain(
      'func.upper(func.trim(chief_verdicts.c.ticker)).like("%.HK")',
    );
    expect(marketScopeFn).toContain(
      'func.upper(func.trim(chief_verdicts.c.ticker)).notlike("%.HK")',
    );

    const rowRespFn = extractPythonFunction(repoCode, "_row_to_verdict_response");
    expect(rowRespFn).toContain("_canonicalize_ticker(");
    expect(rowRespFn).toContain("_positive_int(");
    expect(rowRespFn).toContain("_probability_float(");
    expect(rowRespFn).toContain("_positive_float(");

    const rowRecFn = extractPythonFunction(repoCode, "_row_to_record");
    expect(rowRecFn).toContain("_canonicalize_ticker(");
    expect(rowRecFn).toContain("_positive_float(");
    expect(rowRecFn).toContain("_optional_float(");
  });

  // 3
  it("3. verifies create validates/canonicalizes payloads and latest_* lookups match canonical + legacy HKEX candidates", () => {
    const createFn = extractPythonFunction(repoCode, "create");
    expect(createFn).toContain('_canonicalize_ticker(payload.get("ticker"))');
    expect(createFn).toContain('raise ValueError("Verdict ticker must not be blank.")');
    expect(createFn).toContain("_normalize_email(");
    expect(createFn).toContain("_normalize_action(");
    expect(createFn).toContain("_clamp_conviction(");
    expect(createFn).toContain("_positive_float(");
    expect(createFn).toContain("_probability_float(");
    expect(createFn).toContain("_optional_float(");
    expect(createFn).toContain("_positive_int(");

    for (const fnName of ["latest_for_ticker", "latest_response_for_ticker"]) {
      const fnCode = extractPythonFunction(repoCode, fnName);
      expect(fnCode, fnName).toContain("_ticker_candidates(ticker)");
      expect(fnCode, fnName).toContain("if not canonical:");
      expect(fnCode, fnName).toContain(
        "func.upper(func.trim(chief_verdicts.c.ticker)).in_(candidates)",
      );
    }
  });

  // 4
  it("4. verifies update_actual_price rejects invalid actual_price and guards extras, and list_recent/get_accuracy clamp limits", () => {
    const updateFn = extractPythonFunction(repoCode, "update_actual_price");
    expect(updateFn).toContain("clean_actual = _positive_float(actual_price)");
    expect(updateFn).toContain(
      'raise ValueError("actual_price must be a positive finite number.")',
    );
    expect(updateFn).toContain('_positive_float(row["price_at_verdict"])');
    expect(updateFn).toContain('_positive_float(extra.get("realized_vol_5d"))');
    expect(updateFn).toContain('_optional_float(extra.get("benchmark_return_5d"))');
    expect(updateFn).toContain('_optional_float(extra.get("excess_return_5d"))');
    expect(updateFn).toContain("_positive_int(");

    const listRecentFn = extractPythonFunction(repoCode, "list_recent");
    expect(listRecentFn).toContain("_clamp_limit(limit");

    const getAccFn = extractPythonFunction(repoCode, "get_accuracy");
    expect(getAccFn).toContain("_clamp_limit(recent_limit");
    expect(getAccFn).toContain("_market_scope(market)");
  });

  // 5
  it("5. verifies backend/tests/test_chief_verdicts_repo_hardening.py defines strictly 5 pytest tests covering all contracts", () => {
    const pytestSrc = fs.readFileSync(
      CHIEF_VERDICTS_HARDENING_PYTEST_PATH,
      "utf8",
    );
    const testDefs =
      pytestSrc.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    expect(pytestSrc).toContain("700.hk");
    expect(pytestSrc).toContain("0700.HK");
    expect(pytestSrc).toContain("actual_price must be a positive finite number");
    expect(pytestSrc).toContain("NO_EDGE");
    expect(pytestSrc).toContain("get_accuracy");
    expect(pytestSrc).toContain("list_recent");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — AccuracyStats.tsx Static 14-Layer CI Fortress & Privacy (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — AccuracyStats.tsx Static 14-Layer CI Fortress & Privacy Hygiene (4 tests)", () => {
  // 6
  it("6. verifies AccuracyStats.tsx exports formatAccuracyCoverageLabel, renders solid accuracy-resolved-coverage-pill, and avoids setState in useEffect", () => {
    const raw = fs.readFileSync(ACCURACY_STATS_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    expect(raw).toContain("export function formatAccuracyCoverageLabel(");
    expect(raw).toContain('data-testid="accuracy-resolved-coverage-pill"');
    expect(raw).toContain("border-[var(--al-outline)]");
    expect(raw).toContain("bg-slate-100");
    expect(raw).toContain("font-mono");
    expect(raw).toContain("text-[11px]");
    expect(raw).toContain("tabular-nums");
    expect(raw).toContain("dark:bg-[#1e293b]");
    expect(raw).toContain("dark:text-slate-200");

    const effectBodies = extractUseEffectBodies(stripped);
    expect(effectBodies.length).toBeGreaterThan(0);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  // 7
  it("7. passes Layers 1–12 static scan on AccuracyStats.tsx with non-vacuous positive & negative proofs", () => {
    expect(
      findAlphaTokens(" bg-slate-100/80 border-[var(--al-gold)]/40 "),
    ).toEqual(["bg-slate-100/80", "border-[var(--al-gold)]/40"]);
    expect(
      findAlphaTokens(
        " bg-slate-100 border-[var(--al-outline)] dark:bg-[#1e293b] ",
      ),
    ).toEqual([]);

    const raw = fs.readFileSync(ACCURACY_STATS_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(findAlphaTokens(content)).toEqual([]);
    }
  });

  // 8
  it("8. passes Layers 13–14 static scan on AccuracyStats.tsx with non-vacuous positive & negative proofs", () => {
    expect(
      LAYER_13A_RGBA_HSLA_RE.test(`${["rg", "ba"].join("")}(15,23,42,0.5)`),
    ).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#1e293b80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="javascript:alert(1)"'),
    ).toBe(true);
    expect(LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="/accuracy"')).toBe(
      false,
    );

    const raw = fs.readFileSync(ACCURACY_STATS_PATH, "utf8");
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
  it("9. enforces privacy & copy hygiene (0 host paths, 0 personal handles, 0 duplicate checkmarks) across all 4 Track 252B deliverables", () => {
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
// BLOCK 3 — Pure Unit Tests for formatAccuracyCoverageLabel (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — formatAccuracyCoverageLabel Pure Unit Tests (5 tests)", () => {
  // 10
  it("10. returns empty string when total is 0, negative, or non-finite (NaN / +/-Infinity)", () => {
    expect(formatAccuracyCoverageLabel(0, 0)).toBe("");
    expect(formatAccuracyCoverageLabel(5, 0)).toBe("");
    expect(formatAccuracyCoverageLabel(4, -10)).toBe("");
    expect(formatAccuracyCoverageLabel(5, Number.NaN)).toBe("");
    expect(formatAccuracyCoverageLabel(5, Number.POSITIVE_INFINITY)).toBe("");
    expect(formatAccuracyCoverageLabel(5, Number.NEGATIVE_INFINITY)).toBe("");
  });

  // 11
  it("11. returns '0/{total} pending' when total > 0 and checked is 0", () => {
    expect(formatAccuracyCoverageLabel(0, 8)).toBe("0/8 pending");
    expect(formatAccuracyCoverageLabel(0, 6)).toBe("0/6 pending");
    expect(formatAccuracyCoverageLabel(0, 1)).toBe("0/1 pending");
  });

  // 12
  it("12. formats partial scored ratios with rounded percentages cleanly", () => {
    expect(formatAccuracyCoverageLabel(12, 30)).toBe("12/30 scored (40%)");
    expect(formatAccuracyCoverageLabel(24, 30)).toBe("24/30 scored (80%)");
    expect(formatAccuracyCoverageLabel(1, 3)).toBe("1/3 scored (33%)");
    expect(formatAccuracyCoverageLabel(2, 3)).toBe("2/3 scored (67%)");
  });

  // 13
  it("13. formats 100% full coverage and clamps checked > total strictly to total", () => {
    expect(formatAccuracyCoverageLabel(30, 30)).toBe("30/30 scored (100%)");
    expect(formatAccuracyCoverageLabel(10, 10)).toBe("10/10 scored (100%)");
    expect(formatAccuracyCoverageLabel(45, 30)).toBe("30/30 scored (100%)");
  });

  // 14
  it("14. clamps negative, non-finite, and fractional checked/total inputs deterministically", () => {
    expect(formatAccuracyCoverageLabel(-5, 10)).toBe("0/10 pending");
    expect(formatAccuracyCoverageLabel(Number.NaN, 10)).toBe("0/10 pending");
    expect(formatAccuracyCoverageLabel(Number.POSITIVE_INFINITY, 10)).toBe(
      "0/10 pending",
    );
    expect(formatAccuracyCoverageLabel(Number.NEGATIVE_INFINITY, 10)).toBe(
      "0/10 pending",
    );
    expect(formatAccuracyCoverageLabel(12.9, 30.8)).toBe("12/30 scored (40%)");
    expect(formatAccuracyCoverageLabel(0.9, 5)).toBe("0/5 pending");
    expect(formatAccuracyCoverageLabel(0, 0.9)).toBe("");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — Rendered <AccuracyStatsDisplay /> Coverage Pill & Live Audits (6)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — Rendered <AccuracyStatsDisplay /> accuracy-resolved-coverage-pill & Live Audits (6 tests)", () => {
  // 15
  it("15. renders non-interactive solid pill '24/30 scored (80%)' with exact 14-Layer editorial classes for partial coverage", () => {
    render(<AccuracyStatsDisplay stats={makeStats({ checked: 24, total: 30 })} />);

    const pill = screen.getByTestId("accuracy-resolved-coverage-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("24/30 scored (80%)");
    expect(pill.getAttribute("role")).toBeNull();
    expect(pill.closest("a, button")).toBeNull();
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
      "px-2.5",
      "py-0.5",
      "font-mono",
      "text-[11px]",
      "font-semibold",
      "tabular-nums",
      "text-slate-700",
      "dark:bg-[#1e293b]",
      "dark:text-slate-200",
    );
  });

  // 16
  it("16. renders '0/6 pending' for all-pending calls and '10/10 scored (100%)' for fully scored calls", () => {
    const { rerender } = render(
      <AccuracyStatsDisplay
        stats={makeStats({
          total: 6,
          checked: 0,
          unchecked: 6,
          direction_correct: 0,
          direction_incorrect: 0,
          direction_accuracy_pct: null,
          avg_absolute_error_pct: null,
          by_signal_type: {},
        })}
      />,
    );

    const pill = screen.getByTestId("accuracy-resolved-coverage-pill");
    expect(pill).toHaveTextContent("0/6 pending");
    expect(screen.getByTestId("accuracy-stats-grade-pill")).toHaveTextContent(
      "Grade Pending · Awaiting Outcomes",
    );

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({
          total: 10,
          checked: 10,
          unchecked: 0,
          direction_correct: 8,
          direction_incorrect: 2,
          direction_accuracy_pct: 80.0,
        })}
      />,
    );
    expect(
      screen.getByTestId("accuracy-resolved-coverage-pill"),
    ).toHaveTextContent("10/10 scored (100%)");
  });

  // 17
  it("17. hides accuracy-resolved-coverage-pill completely when total === 0 and clamps checked > total safely", () => {
    const { rerender } = render(
      <AccuracyStatsDisplay
        stats={makeStats({
          total: 0,
          checked: 0,
          unchecked: 0,
          direction_correct: 0,
          direction_incorrect: 0,
          direction_accuracy_pct: null,
          avg_absolute_error_pct: null,
          by_signal_type: {},
        })}
      />,
    );

    expect(screen.queryByTestId("accuracy-resolved-coverage-pill")).toBeNull();

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({
          total: 12,
          checked: 18,
          unchecked: 0,
          direction_correct: 9,
          direction_incorrect: 3,
          direction_accuracy_pct: 75.0,
        })}
      />,
    );
    expect(
      screen.getByTestId("accuracy-resolved-coverage-pill"),
    ).toHaveTextContent("12/12 scored (100%)");
  });

  // 18
  it("18. coexists cleanly with Calibration Grade, Early Sample, optional scored/directional pills, and Copy Stats (.md)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const stats = makeStats({
      total: 30,
      checked: 24,
      unchecked: 6,
      scored_rate_pct: 80.0,
      directional_share_pct: 87.5,
    });
    render(<AccuracyStatsDisplay stats={stats} />);

    expect(
      screen.getByTestId("accuracy-resolved-coverage-pill"),
    ).toHaveTextContent("24/30 scored (80%)");
    expect(screen.getByTestId("accuracy-stats-grade-pill")).toHaveTextContent(
      "Grade A · Institutional Edge",
    );
    expect(
      screen.getByTestId("accuracy-stats-early-sample-pill"),
    ).toHaveTextContent("Early sample · 24 checked");
    expect(screen.getByTestId("accuracy-scored-rate-pill")).toHaveTextContent(
      "80.0% scored",
    );
    expect(
      screen.getByTestId("accuracy-directional-share-pill"),
    ).toHaveTextContent("87.5% directional");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-stats-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(buildAccuracyStatsMarkdown(stats));
    expect(screen.getByTestId("accuracy-stats-copy-btn")).toHaveAttribute(
      "data-copied",
      "true",
    );
  });

  // 19
  it("19. coexists seamlessly with 3-lens signal-type sort controls and per-signal-type breakdown cards", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<AccuracyStatsDisplay stats={makeStats()} />);

    expect(
      screen.getByTestId("accuracy-resolved-coverage-pill"),
    ).toHaveTextContent("24/30 scored (80%)");
    expect(getRenderedSignalTypeOrder()).toEqual([
      "catalyst",
      "macro",
      "earnings",
      "technical",
    ]);

    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    expect(getRenderedSignalTypeOrder()).toEqual([
      "technical",
      "earnings",
      "macro",
      "catalyst",
    ]);
    expect(
      screen.getByTestId("accuracy-resolved-coverage-pill"),
    ).toHaveTextContent("24/30 scored (80%)");

    fireEvent.click(screen.getByTestId("accuracy-type-sort-total"));
    expect(getRenderedSignalTypeOrder()).toEqual([
      "earnings",
      "macro",
      "technical",
      "catalyst",
    ]);
    expect(screen.getByTestId("accuracy-type-bar-technical")).toHaveAttribute(
      "data-tone",
      "emerald",
    );
  });

  // 20
  it("20. enforces mobile-safe classes and passes full 14-Layer live-DOM audit across partial, pending, 100%, and empty states", () => {
    const scenarios: AccuracyStats[] = [
      makeStats({ total: 30, checked: 24, unchecked: 6 }),
      makeStats({
        total: 6,
        checked: 0,
        unchecked: 6,
        direction_correct: 0,
        direction_incorrect: 0,
        direction_accuracy_pct: null,
        avg_absolute_error_pct: null,
        by_signal_type: {},
      }),
      makeStats({
        total: 10,
        checked: 10,
        unchecked: 0,
        direction_correct: 8,
        direction_incorrect: 2,
        direction_accuracy_pct: 80.0,
      }),
      makeStats({
        total: 0,
        checked: 0,
        unchecked: 0,
        direction_correct: 0,
        direction_incorrect: 0,
        direction_accuracy_pct: null,
        avg_absolute_error_pct: null,
        by_signal_type: {},
      }),
    ];

    for (const scenario of scenarios) {
      const { container, unmount } = render(
        <AccuracyStatsDisplay stats={scenario} />,
      );

      const overallCard = screen.getByTestId("accuracy-stats-overall-card");
      expect(overallCard).toHaveClass("min-w-0", "max-w-full");

      const coveragePill = screen.queryByTestId(
        "accuracy-resolved-coverage-pill",
      );
      if (scenario.total > 0) {
        expect(coveragePill).not.toBeNull();
        expect(coveragePill).toHaveClass("min-w-0", "max-w-full", "shrink-0");
      } else {
        expect(coveragePill).toBeNull();
      }

      assertDomFourteenLayerClean(container);
      unmount();
    }
  });
});
