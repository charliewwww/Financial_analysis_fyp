/**
 * Cycle 253 — Track 253B (`388th` Vitest Suite, EXACTLY `20` tests):
 * Backend Reports Repository Hardening (`backend/app/db/repositories/reports.py`)
 * Static Contracts + `formatReportVerifiedRate` Pure Helper + `<ReportTable />`
 * Solid Editorial `report-table-verified-rate-pill`, Filter/Search/Sort/Copy
 * Coexistence, Mobile Safety, and Full 15-Layer CI Fortress Static + Live-DOM Audits.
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ReportTable,
  buildReportTableMarkdown,
  formatReportVerifiedRate,
  sortReportSummaries,
} from "@/components/ReportTable";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type { ReportSummary } from "@/types/api";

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

// ── File Paths & 15-Layer CI Fortress Patterns ───────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const REPORTS_REPO_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "reports.py",
);
const REPORTS_HARDENING_PYTEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_reports_repo_hardening.py",
);
const REPORT_TABLE_PATH = path.join(SRC_ROOT, "components", "ReportTable.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "reports-repo-hardening-and-verified-rate-pill.test.tsx",
);

const ALL_TRACK_DELIVERABLES = [
  REPORTS_REPO_PATH,
  REPORTS_HARDENING_PYTEST_PATH,
  REPORT_TABLE_PATH,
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
const LAYER_15A_DYNAMIC_EXEC_RE =
  /\beval\s*\(|\bnew\s+Function\s*\(|\bsetTimeout\s*\(\s*["'`]|\bsetInterval\s*\(\s*["'`]/;
const LAYER_15B_DOM_HTML_SINK_RE =
  /\.innerHTML\s*=|\.outerHTML\s*=|\bdocument\.write(?:ln)?\s*\(|\.insertAdjacentHTML\s*\(/;
const LAYER_15D_CLEARTEXT_HTTP_RE =
  /http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org|example\.)[a-z0-9.-]+/i;
const LAYER_15E_DOCUMENT_COOKIE_WRITE_RE = /\bdocument\.cookie\s*=/;
const LAYER_15H_DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
const LAYER_15H_SRCDOC_RE = /\bsrcdoc\s*=/i;
const UNSAFE_DOM_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;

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

function stripPythonComments(source: string): string {
  return source.replace(/#.*$/gm, "");
}

function extractPythonFunction(source: string, fnName: string): string {
  const re = new RegExp(`^(?:async\\s+)?def\\s+${fnName}\\s*\\(`, "m");
  const match = re.exec(source);
  if (!match) return "";
  const rest = source.slice(match.index);
  const next = /\n(?:async\\s+)?def\s+|\nclass\s+/.exec(rest.slice(1));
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

function assertDomFifteenLayerClean(root: HTMLElement): void {
  const interactiveSelector = "a, button, input, select, textarea";
  for (const el of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(el.querySelector(interactiveSelector)).toBeNull();
  }

  const text = root.textContent ?? "";
  expect(text).not.toContain(RAW_CHECKMARK);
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

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 1,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-12-25T12:00:00Z",
    status: "completed",
    confidence_score: 0.84,
    validation_status: "passed",
    news_used: 18,
    ...overrides,
  };
}

function makeMixedReports(): ReportSummary[] {
  return [
    makeReport({
      id: 101,
      sector_id: "ai_semiconductors",
      sector_name: "AI & Semiconductors (NVDA)",
      created_at: "2026-12-25T12:00:00Z",
      confidence_score: 0.91,
      validation_status: "passed",
      news_used: 22,
    }),
    makeReport({
      id: 102,
      sector_id: "hk_tech",
      sector_name: "Hang Seng TECH (0700.HK)",
      created_at: "2026-12-24T12:00:00Z",
      confidence_score: 0.78,
      validation_status: "verified",
      news_used: 31,
    }),
    makeReport({
      id: 103,
      sector_id: "us_energy",
      sector_name: "US Energy & Utilities",
      created_at: "2026-12-23T12:00:00Z",
      confidence_score: 0.65,
      validation_status: "passed_with_warnings",
      news_used: 14,
    }),
    makeReport({
      id: 104,
      sector_id: "hk_financials",
      sector_name: "HKEX Financials (0005.HK)",
      created_at: "2026-12-22T12:00:00Z",
      confidence_score: 0.42,
      validation_status: "failed",
      news_used: 9,
    }),
  ];
}

function getDesktopRowIds(): Array<string | null> {
  const desktop = screen.queryByTestId("report-table-desktop");
  if (!desktop) return [];
  return Array.from(desktop.querySelectorAll("tbody tr")).map((row) =>
    row.getAttribute("data-testid"),
  );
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
// BLOCK 1 — Backend reports.py Hardening & Pytest Static Contracts (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend reports.py Hardening & Pytest Static Contracts (5 tests)", () => {
  const repoRaw = fs.readFileSync(REPORTS_REPO_PATH, "utf8");
  const repoCode = stripPythonComments(repoRaw);

  // 1
  it("1. verifies math import, deferred _canonicalize_ticker & _safe_http_url wrappers, and internal hardening helpers in reports.py", () => {
    expect(repoRaw).toContain("import math");

    const canonFn = extractPythonFunction(repoCode, "_canonicalize_ticker");
    expect(canonFn).toContain("from app.services.prediction_resolver import");

    const safeUrlFn = extractPythonFunction(repoCode, "_safe_http_url");
    expect(safeUrlFn).toContain("from app.pipeline.signal_extractor import");

    expect(repoRaw).toContain("def _normalize_email(email: str | None) -> str:");
    expect(repoRaw).toContain("def _clamp_page(page: Any) -> int:");
    expect(repoRaw).toContain("def _clamp_page_size(");
    expect(repoRaw).toContain("def _finite_float(value: Any) -> float | None:");
    expect(repoRaw).toContain("def _positive_float(value: Any) -> float | None:");
    expect(repoRaw).toContain("def _sanitize_snapshot_urls(items: Any) -> list[Any]:");

    const finiteFn = extractPythonFunction(repoCode, "_finite_float");
    expect(finiteFn).toContain("isinstance(value, bool)");
    expect(finiteFn).toContain("math.isfinite(number)");

    const snapFn = extractPythonFunction(repoCode, "_sanitize_snapshot_urls");
    expect(snapFn).toContain('("link", "url")');
    expect(snapFn).toContain("_safe_http_url(");
  });

  // 2
  it("2. verifies list_reports normalizes user_email, sector_id, market (func.lower(func.trim)), and clamps page/page_size", () => {
    const listFn = extractPythonFunction(repoCode, "list_reports");
    expect(listFn).toContain("_clamp_page(page)");
    expect(listFn).toContain("_clamp_page_size(page_size");
    expect(listFn).toContain("_normalize_email(user_email)");
    expect(listFn).toContain(
      "func.lower(func.trim(reports.c.user_email)) == norm_email",
    );
    expect(listFn).toContain("reports.c.user_email.is_(None)");
    expect(listFn).toContain(
      "func.lower(func.trim(reports.c.sector_id)) == norm_sector",
    );
    expect(listFn).toContain(
      'func.lower(func.trim(reports.c.sector_id)).like("hk_%")',
    );
    expect(listFn).toContain(
      'func.lower(func.trim(reports.c.sector_id)).notlike("hk_%")',
    );
  });

  // 3
  it("3. verifies get_report enforces normalized user scoping, sanitizes snapshot URLs, canonicalizes predictions, and hardens _coerce_jsonb", () => {
    const getFn = extractPythonFunction(repoCode, "get_report");
    expect(getFn).toContain("_normalize_email(user_email)");
    expect(getFn).toContain(
      "func.lower(func.trim(reports.c.user_email)) == norm_email",
    );
    expect(getFn).toContain("reports.c.user_email.is_(None)");
    expect(getFn).toContain('_sanitize_snapshot_urls(data["news_snapshot"])');
    expect(getFn).toContain('_sanitize_snapshot_urls(data["filings_snapshot"])');
    expect(getFn).toContain("_canonicalize_ticker(");
    expect(getFn).toContain('pred_dict["checked_at"] = checked_at_str or None');

    const coerceFn = extractPythonFunction(repoCode, "_coerce_jsonb");
    expect(coerceFn).toContain("json.JSONDecodeError");
    expect(coerceFn).toContain("isinstance(default, list)");
    expect(coerceFn).toContain("isinstance(default, dict)");
  });

  // 4
  it("4. verifies create_report_from_state normalizes email/direction, sanitizes article & filing URLs, canonicalizes tickers, and guards numerics", () => {
    const createFn = extractPythonFunction(repoCode, "create_report_from_state");
    expect(createFn).toContain("norm_email = _normalize_email(user_email) or None");
    expect(createFn).toContain('_safe_http_url(getattr(a, "link", ""))');
    expect(createFn).toContain("_sanitize_snapshot_urls(");
    expect(createFn).toContain(
      '_finite_float(getattr(state, "confidence_score", None))',
    );
    expect(createFn).toContain("_canonicalize_ticker(");
    expect(createFn).toContain('_positive_float(p.get("price"))');
    expect(createFn).toContain('_finite_float(p.get("change_1w_pct"))');
    expect(createFn).toContain("raw_dir.strip().upper()");
  });

  // 5
  it("5. verifies backend/tests/test_reports_repo_hardening.py defines strictly 5 pytest tests covering all hardening contracts", () => {
    const pytestSrc = fs.readFileSync(REPORTS_HARDENING_PYTEST_PATH, "utf8");
    const testDefs =
      pytestSrc.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    expect(pytestSrc).toContain("HK_TECH");
    expect(pytestSrc).toContain("javascript:");
    expect(pytestSrc).toContain("data:");
    expect(pytestSrc).toContain("vbscript:");
    expect(pytestSrc).toContain("file:");
    expect(pytestSrc).toContain("700.hk");
    expect(pytestSrc).toContain("0700.HK");
    expect(pytestSrc).toContain("create_report_from_state");
    expect(pytestSrc).toContain("_coerce_jsonb");
    expect(pytestSrc).toContain("JSONDecodeError");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — ReportTable.tsx Static 15-Layer CI Fortress & Privacy (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — ReportTable.tsx Static 15-Layer CI Fortress & Privacy Hygiene (4 tests)", () => {
  // 6
  it("6. verifies ReportTable.tsx exports formatReportVerifiedRate, renders solid report-table-verified-rate-pill, and avoids setState in useEffect", () => {
    const raw = fs.readFileSync(REPORT_TABLE_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    expect(raw).toContain("export function formatReportVerifiedRate(");
    expect(raw).toContain('data-testid="report-table-verified-rate-pill"');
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
  it("7. passes Layers 1–12 static scan on ReportTable.tsx with non-vacuous positive & negative proofs", () => {
    expect(
      findAlphaTokens(" bg-slate-100/80 border-[var(--al-gold)]/40 "),
    ).toEqual(["bg-slate-100/80", "border-[var(--al-gold)]/40"]);
    expect(
      findAlphaTokens(
        " bg-slate-100 border-[var(--al-outline)] dark:bg-[#1e293b] ",
      ),
    ).toEqual([]);

    const raw = fs.readFileSync(REPORT_TABLE_PATH, "utf8");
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
  it("8. passes Layers 13–15 static scan on ReportTable.tsx with non-vacuous positive & negative proofs", () => {
    expect(
      LAYER_13A_RGBA_HSLA_RE.test(`${["rg", "ba"].join("")}(15,23,42,0.5)`),
    ).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#1e293b80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="javascript:alert(1)"'),
    ).toBe(true);
    expect(LAYER_15A_DYNAMIC_EXEC_RE.test('setTimeout("alert(1)", 10)')).toBe(
      true,
    );
    expect(LAYER_15B_DOM_HTML_SINK_RE.test("el.innerHTML = x")).toBe(true);
    expect(
      LAYER_15D_CLEARTEXT_HTTP_RE.test(`${["ht", "tp"].join("")}://cdn.test.invalid/a.js`),
    ).toBe(true);
    expect(LAYER_15E_DOCUMENT_COOKIE_WRITE_RE.test('document.cookie = "a=1"')).toBe(
      true,
    );
    expect(LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="/reports/1"')).toBe(
      false,
    );

    const raw = fs.readFileSync(REPORT_TABLE_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(content).not.toMatch(LAYER_14A_LITERAL_UNSAFE_HREF_RE);
      expect(content).not.toMatch(LAYER_15A_DYNAMIC_EXEC_RE);
      expect(content).not.toMatch(LAYER_15B_DOM_HTML_SINK_RE);
      expect(content).not.toMatch(LAYER_15D_CLEARTEXT_HTTP_RE);
      expect(content).not.toMatch(LAYER_15E_DOCUMENT_COOKIE_WRITE_RE);
      expect(content).not.toMatch(LAYER_15H_DANGEROUS_HTML_RE);
      expect(content).not.toMatch(LAYER_15H_SRCDOC_RE);
    }
  });

  // 9
  it("9. enforces privacy & copy hygiene (0 host paths, 0 personal handles, 0 duplicate checkmarks) across all 4 Track 253B deliverables", () => {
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
// BLOCK 3 — Pure Unit Tests for formatReportVerifiedRate (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — formatReportVerifiedRate Pure Unit Tests (5 tests)", () => {
  // 10
  it("10. returns empty string when reports list is empty", () => {
    expect(formatReportVerifiedRate([])).toBe("");
  });

  // 11
  it("11. returns '0/3 verified (0%)' when zero reports have emerald verified/passed status", () => {
    const reports: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "failed" }),
      makeReport({ id: 2, validation_status: "passed_with_warnings" }),
      makeReport({ id: 3, validation_status: null }),
    ];
    expect(formatReportVerifiedRate(reports)).toBe("0/3 verified (0%)");
  });

  // 12
  it("12. formats '2/4 verified (50%)' and rounded fractional percentages cleanly", () => {
    expect(formatReportVerifiedRate(makeMixedReports())).toBe(
      "2/4 verified (50%)",
    );
    expect(
      formatReportVerifiedRate([
        makeReport({ id: 1, validation_status: "passed" }),
        makeReport({ id: 2, validation_status: "failed" }),
        makeReport({ id: 3, validation_status: "pending" }),
      ]),
    ).toBe("1/3 verified (33%)");
    expect(
      formatReportVerifiedRate([
        makeReport({ id: 1, validation_status: "passed" }),
        makeReport({ id: 2, validation_status: "verified" }),
        makeReport({ id: 3, validation_status: "warning" }),
      ]),
    ).toBe("2/3 verified (67%)");
  });

  // 13
  it("13. returns '5/5 verified (100%)' when all reports match emerald passed/verified variants", () => {
    const allVerified: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "passed" }),
      makeReport({ id: 2, validation_status: "verified" }),
      makeReport({ id: 3, validation_status: "pass" }),
      makeReport({ id: 4, validation_status: "PASSED (strict)" }),
      makeReport({ id: 5, validation_status: "  Verified audit " }),
    ];
    expect(formatReportVerifiedRate(allVerified)).toBe("5/5 verified (100%)");
  });

  // 14
  it("14. strictly excludes warnings, failed, unverified, pending, and null statuses without mutating input", () => {
    const input: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "passed" }),
      makeReport({ id: 2, validation_status: "passed_with_warnings" }),
      makeReport({ id: 3, validation_status: "needs_review" }),
      makeReport({ id: 4, validation_status: "caution" }),
      makeReport({ id: 5, validation_status: "failed" }),
      makeReport({ id: 6, validation_status: "unverified" }),
      makeReport({ id: 7, validation_status: "pending" }),
      makeReport({ id: 8, validation_status: null }),
    ];
    const snapshot = input.map((r) => `${r.id}:${String(r.validation_status)}`);

    expect(formatReportVerifiedRate(input)).toBe("1/8 verified (13%)");
    expect(
      input.map((r) => `${r.id}:${String(r.validation_status)}`),
    ).toEqual(snapshot);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — Rendered <ReportTable /> Verified-Rate Pill & Live Audits (6)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — Rendered <ReportTable /> report-table-verified-rate-pill & Live Audits (6 tests)", () => {
  // 15
  it("15. renders non-interactive solid pill '2/4 verified (50%)' with exact 15-Layer editorial classes on mixed tables", () => {
    render(<ReportTable reports={makeMixedReports()} />);

    const pill = screen.getByTestId("report-table-verified-rate-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("2/4 verified (50%)");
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
  it("16. renders '3/3 verified (100%)' for all-verified, '0/3 verified (0%)' for zero-verified, and omits pill when empty", () => {
    const { rerender } = render(
      <ReportTable
        reports={[
          makeReport({ id: 1, validation_status: "passed" }),
          makeReport({ id: 2, validation_status: "verified" }),
          makeReport({ id: 3, validation_status: "pass" }),
        ]}
      />,
    );

    expect(
      screen.getByTestId("report-table-verified-rate-pill"),
    ).toHaveTextContent("3/3 verified (100%)");

    rerender(
      <ReportTable
        reports={[
          makeReport({ id: 11, validation_status: "passed_with_warnings" }),
          makeReport({ id: 12, validation_status: "failed" }),
          makeReport({ id: 13, validation_status: "pending" }),
        ]}
      />,
    );
    expect(
      screen.getByTestId("report-table-verified-rate-pill"),
    ).toHaveTextContent("0/3 verified (0%)");

    rerender(<ReportTable reports={[]} />);
    expect(screen.queryByTestId("report-table-verified-rate-pill")).toBeNull();
    expect(screen.getByTestId("report-table-empty")).toHaveTextContent(
      "No reports found.",
    );
  });

  // 17
  it("17. coexists cleanly with validation filter pills (All / Verified / Warnings / Flagged) while filtering rows", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<ReportTable reports={makeMixedReports()} />);

    const pill = screen.getByTestId("report-table-verified-rate-pill");
    expect(pill).toHaveTextContent("2/4 verified (50%)");

    fireEvent.click(screen.getByTestId("report-table-filter-verified"));
    expect(getDesktopRowIds()).toEqual(["report-row-101", "report-row-102"]);
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(pill).toHaveTextContent("2/4 verified (50%)");

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    expect(getDesktopRowIds()).toEqual(["report-row-103"]);
    expect(pill).toHaveTextContent("2/4 verified (50%)");

    fireEvent.click(screen.getByTestId("report-table-filter-flagged"));
    expect(getDesktopRowIds()).toEqual(["report-row-104"]);
    expect(pill).toHaveTextContent("2/4 verified (50%)");

    fireEvent.click(screen.getByTestId("report-table-filter-all"));
    expect(getDesktopRowIds()).toHaveLength(4);
  });

  // 18
  it("18. coexists cleanly with live sector search input, 1-click clear, and empty-filter reset recovery", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<ReportTable reports={makeMixedReports()} />);

    const searchInput = screen.getByTestId("report-table-search-input");
    fireEvent.change(searchInput, { target: { value: "0700.HK" } });
    expect(getDesktopRowIds()).toEqual(["report-row-102"]);
    expect(
      screen.getByTestId("report-table-verified-rate-pill"),
    ).toHaveTextContent("2/4 verified (50%)");

    // Zero-match state keeps toolbar & pill intact and recovers cleanly via Reset filters
    fireEvent.change(searchInput, { target: { value: "no_such_sector_xyz" } });
    expect(screen.getByTestId("report-table-empty-filter")).toBeInTheDocument();
    expect(
      screen.getByTestId("report-table-verified-rate-pill"),
    ).toHaveTextContent("2/4 verified (50%)");

    fireEvent.click(screen.getByTestId("report-table-reset-filter-btn"));
    expect(searchInput).toHaveValue("");
    expect(getDesktopRowIds()).toHaveLength(4);
  });

  // 19
  it("19. coexists seamlessly with 3-lens sort pills (Newest / Confidence / News) and Copy Table Markdown export", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const reports = makeMixedReports();
    render(<ReportTable reports={reports} />);

    fireEvent.click(screen.getByTestId("report-table-sort-news"));
    expect(getDesktopRowIds()).toEqual([
      "report-row-102",
      "report-row-101",
      "report-row-103",
      "report-row-104",
    ]);

    fireEvent.click(screen.getByTestId("report-table-sort-confidence"));
    expect(getDesktopRowIds()).toEqual([
      "report-row-101",
      "report-row-102",
      "report-row-103",
      "report-row-104",
    ]);

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildReportTableMarkdown(sortReportSummaries(reports, "confidence")),
    );
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(
      screen.getByTestId("report-table-verified-rate-pill"),
    ).toHaveTextContent("2/4 verified (50%)");
  });

  // 20
  it("20. enforces mobile-safe toolbar clamping and passes live 15-Layer DOM audit across mixed, all-verified, zero-verified, and empty states", () => {
    const scenarios: ReportSummary[][] = [
      makeMixedReports(),
      [
        makeReport({ id: 201, validation_status: "passed" }),
        makeReport({ id: 202, validation_status: "verified" }),
      ],
      [
        makeReport({ id: 301, validation_status: "failed" }),
        makeReport({ id: 302, validation_status: "passed_with_warnings" }),
      ],
      [],
    ];

    for (const scenario of scenarios) {
      const { container, unmount } = render(<ReportTable reports={scenario} />);

      const pill = screen.queryByTestId("report-table-verified-rate-pill");
      if (scenario.length > 0) {
        const toolbar = screen.getByTestId("report-table-toolbar");
        expect(toolbar).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
        expect(pill).not.toBeNull();
        expect(pill).toHaveClass("min-w-0", "max-w-full", "shrink-0");
      } else {
        expect(pill).toBeNull();
      }

      assertDomFifteenLayerClean(container);
      unmount();
    }
  });
});
