/**
 * Historic Milestone Cycle 225 — Track 225B (`306th` Vitest Suite, EXACTLY `20` tests):
 * Solid Editorial Craft, Validation & Audit-Tone Precision, US (`NVDA`) + HKEX (`0700.HK`)
 * Search/Sort Composition, Mobile Safety & Zero-Nested Interactive Verification on `ReportTable.tsx`.
 *
 * - Block 1 — Static Hygiene Guards on `ReportTable.tsx` (4 tests):
 *   1. Zero forbidden tokens (`color-mix(`, `.al-glass`, `backdrop-blur`, `.al-chip-btn`,
 *      `/10|/15|/20`, `dark:bg-(color)-950/`, non-scrim translucent bg washes) in `ReportTable.tsx`
 *   2. Zero synchronous `setState` calls inside `useEffect` in `ReportTable.tsx`
 *   3. Zero private host paths, personal handles, and duplicate/raw checkmark glyphs
 *   4. Solid Light/Dark editorial borders, solid card/table surfaces, solid gold rings, and `tabular-nums`
 * - Block 2 — Behavioral RTL Tests on `ReportTable` (16 tests):
 *   5. Passed / Warnings / Failed / Pending validation badges with solid Light/Dark editorial classes
 *   6. US (`NVDA`) & HKEX (`0700.HK`) sector rows with formatted UTC dates, `tabular-nums`, and links
 *   7. Interactive `Verified (N)` / `Warnings (N)` / `Flagged (N)` / `All (N)` brushed-gold pills
 *   8. Live multi-token search across US/HKEX tickers, `sector_id`, and validation status + 1-click clear
 *   9. Combined validation filter + live search + 3-lens sort (`Newest`, `Confidence`, `News`)
 *  10. Audit warning variants (`passed_with_warnings`, `needs_review`, `caution`, `warning`) disjoint from verified/flagged
 *  11. 3px confidence micro-bars (`emerald`/`gold`/`rose`) across `0..1`, `0..10`, `0..100`, `0`, and `null`
 *  12. Desktop row & mobile card `<Link href="/reports/${id}">` detail routing with zero nested interactives
 *  13. Empty-list state (`No reports found.`) with solid surface and omitted toolbar
 *  14. Filtered-empty state (`report-table-empty-filter`), disabled Copy CTA, and 1-click `Reset filters` recovery
 *  15. Dynamic `reports` prop fallback (`effectiveValidationFilter`) without stale empty lockouts
 *  16. `Copy Table` Markdown export with pipe escaping, solid emerald single-SVG `Copied`, 2000ms reset & timer cleanup
 *  17. Active `Copied` reset on sort/filter/search changes and graceful handling of failed clipboard writes
 *  18. Strict `tabular-nums` alignment across count badge, dates, confidence scores, and news counts
 *  19. Mobile `390×844` layout safety (`min-w-0 max-w-full flex-wrap`, truncated mobile warning badge, `overflow-x-auto`, `print:hidden`)
 *  20. Zero translucent DOM washes, zero inline `color-mix(`, zero duplicate checkmarks, and zero nested interactives across all states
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
  ReportTable,
  buildReportTableMarkdown,
  filterReportSummaries,
  normalizeReportConfidencePct,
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

const REPORT_TABLE_PATH = path.resolve(
  __dirname,
  "../components/ReportTable.tsx",
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const AL_CHIP_RE = new RegExp(`\\b${["al", "chip", "btn"].join("-")}\\b`);
const SLASH_ALPHA_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate|zinc|amber|emerald|rose|red|green|muted)(?:-\d+)?\/[3-9][05]\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const BRUSHED_GOLD_ACTIVE = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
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

function assertDomHygiene(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);
  expect(root.textContent ?? "").not.toContain(RAW_CHECKMARK);

  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(AL_CHIP_RE);
    expect(cls).not.toMatch(SLASH_ALPHA_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
  }
}

function assertBrushedGoldActive(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of BRUSHED_GOLD_ACTIVE) {
    expect(cls).toContain(token);
  }
}

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 2251,
    sector_id: "us_ai_nvda",
    sector_name: "US AI & Semiconductors (NVDA)",
    created_at: "2026-12-25T10:00:00Z",
    status: "completed",
    confidence_score: 0.88,
    validation_status: "passed",
    news_used: 22,
    ...overrides,
  };
}

function makeCrossMarketReports(): ReportSummary[] {
  return [
    makeReport({
      id: 301,
      sector_id: "us_ai_nvda",
      sector_name: "US AI & Semiconductors (NVDA)",
      created_at: "2026-12-25T12:00:00Z",
      confidence_score: 0.92,
      validation_status: "passed",
      news_used: 19,
    }),
    makeReport({
      id: 302,
      sector_id: "hk_china_tech_0700",
      sector_name: "HKEX China Tech (0700.HK)",
      created_at: "2026-12-24T09:00:00Z",
      confidence_score: 7.4,
      validation_status: "passed_with_warnings",
      news_used: 31,
    }),
    makeReport({
      id: 303,
      sector_id: "us_energy_xom",
      sector_name: "US Energy & Infrastructure",
      created_at: "2026-12-23T14:00:00Z",
      confidence_score: 42,
      validation_status: "failed",
      news_used: 11,
    }),
    makeReport({
      id: 304,
      sector_id: "hk_financials_1299",
      sector_name: "HKEX Financials (1299.HK)",
      created_at: "2026-12-22T08:00:00Z",
      confidence_score: null,
      validation_status: "pending",
      news_used: 6,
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

function getMobileCardIds(): Array<string | null> {
  const mobile = screen.queryByTestId("report-table-mobile");
  if (!mobile) return [];
  return Array.from(mobile.children).map((li) => li.getAttribute("data-testid"));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
  vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── Block 1: Static Hygiene Guards on ReportTable.tsx (4 tests) ──────────────

describe("Block 1 — Static hygiene guards on ReportTable.tsx (4 tests)", () => {
  // 1
  it("1. enforces 0 forbidden tokens (color-mix, .al-glass, backdrop-blur, .al-chip-btn, /10|/15|/20, dark:bg-*-950/, non-scrim translucent bg washes) in ReportTable.tsx", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(REPORT_TABLE_PATH, "utf8"),
    );

    expect(stripped).not.toMatch(COLOR_MIX_RE);
    expect(stripped).not.toMatch(AL_GLASS_RE);
    expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
    expect(stripped).not.toMatch(AL_CHIP_RE);
    expect(stripped).not.toMatch(SLASH_ALPHA_10_15_20_RE);
    expect(stripped).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(stripped).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
  });

  // 2
  it("2. enforces 0 synchronous setState calls inside useEffect in ReportTable.tsx", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(REPORT_TABLE_PATH, "utf8"),
    );
    const bodies = extractUseEffectBodies(stripped);
    expect(bodies.length).toBeGreaterThanOrEqual(1);
    for (const body of bodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  // 3
  it("3. enforces 0 private host paths, 0 personal handles, and 0 raw or duplicate checkmarks in ReportTable.tsx", () => {
    const raw = fs.readFileSync(REPORT_TABLE_PATH, "utf8");
    expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
    expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
    expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
    expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    expect(raw).not.toContain(RAW_CHECKMARK);
    expect(raw).not.toContain(DOUBLE_CHECK);
  });

  // 4
  it("4. verifies solid Light/Dark editorial borders, solid surfaces, solid gold focus/hover accents, and tabular-nums in ReportTable.tsx", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(REPORT_TABLE_PATH, "utf8"),
    );

    expect(stripped).toContain("bg-white");
    expect(stripped).toContain("dark:bg-[#161e2e]");
    expect(stripped).toContain("bg-slate-50");
    expect(stripped).toContain("dark:bg-[#0f172a]");
    expect(stripped).toContain("border-emerald-300");
    expect(stripped).toContain("dark:border-emerald-800");
    expect(stripped).toContain("border-rose-300");
    expect(stripped).toContain("dark:border-rose-800");
    expect(stripped).toContain("border-amber-300");
    expect(stripped).toContain("tabular-nums");
    expect(stripped).not.toContain("hover:border-[var(--al-gold)]/");
    expect(stripped).not.toContain("ring-[var(--al-gold)]/");
  });
});

// ── Block 2: Behavioral RTL Tests on ReportTable (16 tests) ──────────────────

describe("Block 2 — ReportTable behavioral craft, US/HKEX composition & transparency (16 tests)", () => {
  // 5
  it("5. renders solid Light/Dark Passed, Warnings, Failed, and Pending validation badges on both desktop rows and mobile cards", () => {
    const { container } = render(
      <ReportTable reports={makeCrossMarketReports()} />,
    );

    for (const prefix of ["report-validation-", "report-validation-mobile-"]) {
      const passed = screen.getByTestId(`${prefix}301`);
      expect(passed).toHaveAttribute("data-validation-tone", "emerald");
      expect(passed.className).toContain("border-emerald-300");
      expect(passed.className).toContain("bg-emerald-50");
      expect(passed.className).toContain("dark:border-emerald-800");
      expect(passed.className).toContain("dark:bg-[#0d241b]");

      const warn = screen.getByTestId(`${prefix}302`);
      expect(warn).toHaveAttribute("data-validation-tone", "amber");
      expect(warn.className).toContain("border-amber-300");
      expect(warn.className).toContain("bg-amber-50");
      expect(warn.className).toContain("dark:bg-[#2a1f0b]");

      const failed = screen.getByTestId(`${prefix}303`);
      expect(failed).toHaveAttribute("data-validation-tone", "rose");
      expect(failed.className).toContain("border-rose-300");
      expect(failed.className).toContain("bg-rose-50");
      expect(failed.className).toContain("dark:border-rose-800");
      expect(failed.className).toContain("dark:bg-[#2a1219]");

      const pending = screen.getByTestId(`${prefix}304`);
      expect(pending).toHaveAttribute("data-validation-tone", "slate");
      expect(pending.className).toContain("border-slate-300");
      expect(pending.className).toContain("bg-slate-100");
      expect(pending.className).toContain("dark:border-slate-700");
      expect(pending.className).toContain("dark:bg-[#1e293b]");
    }

    assertDomHygiene(container);
  });

  // 6
  it("6. renders US (NVDA) and HKEX (0700.HK) sector rows with formatted UTC dates, scores, and news counts", () => {
    render(<ReportTable reports={makeCrossMarketReports()} />);

    const nvdaRow = screen.getByTestId("report-row-301");
    expect(nvdaRow).toHaveTextContent("US AI & Semiconductors (NVDA)");
    expect(nvdaRow).toHaveTextContent("Dec 25, 2026");
    expect(nvdaRow).toHaveTextContent("9.2/10");
    expect(nvdaRow).toHaveTextContent("19");

    const hkRow = screen.getByTestId("report-row-302");
    expect(hkRow).toHaveTextContent("HKEX China Tech (0700.HK)");
    expect(hkRow).toHaveTextContent("Dec 24, 2026");
    expect(hkRow).toHaveTextContent("7.4/10");
    expect(hkRow).toHaveTextContent("31");
  });

  // 7
  it("7. filters desktop rows and mobile cards via Verified, Warnings, Flagged, and All brushed-gold pills with tick audio", () => {
    render(<ReportTable reports={makeCrossMarketReports()} />);

    const verifiedBtn = screen.getByTestId("report-table-filter-verified");
    const warningsBtn = screen.getByTestId("report-table-filter-warnings");
    const flaggedBtn = screen.getByTestId("report-table-filter-flagged");
    const allBtn = screen.getByTestId("report-table-filter-all");
    const count = screen.getByTestId("report-table-count");

    expect(count).toHaveTextContent("4 reports");
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    assertBrushedGoldActive(allBtn);

    fireEvent.click(verifiedBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    assertBrushedGoldActive(verifiedBtn);
    expect(count).toHaveTextContent("Showing 1 of 4");
    expect(getDesktopRowIds()).toEqual(["report-row-301"]);
    expect(getMobileCardIds()).toEqual(["report-card-301"]);

    fireEvent.click(warningsBtn);
    assertBrushedGoldActive(warningsBtn);
    expect(getDesktopRowIds()).toEqual(["report-row-302"]);
    expect(getMobileCardIds()).toEqual(["report-card-302"]);

    fireEvent.click(flaggedBtn);
    assertBrushedGoldActive(flaggedBtn);
    expect(getDesktopRowIds()).toEqual(["report-row-303"]);
    expect(getMobileCardIds()).toEqual(["report-card-303"]);

    fireEvent.click(allBtn);
    expect(count).toHaveTextContent("4 reports");
    expect(getDesktopRowIds()).toHaveLength(4);
  });

  // 8
  it("8. composes live multi-token search across NVDA, 0700.HK, sector_id, and status with 1-click search clear recovery", () => {
    render(<ReportTable reports={makeCrossMarketReports()} />);

    const searchInput = screen.getByTestId("report-table-search-input");
    expect(screen.queryByTestId("report-table-search-clear")).toBeNull();

    // Multi-token search matching HKEX ticker + warning status
    fireEvent.change(searchInput, { target: { value: "0700.hk warn" } });
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 1 of 4",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-302"]);
    expect(getMobileCardIds()).toEqual(["report-card-302"]);

    // Search US ticker NVDA
    fireEvent.change(searchInput, { target: { value: "NVDA passed" } });
    expect(getDesktopRowIds()).toEqual(["report-row-301"]);

    // Clear restores full list and hides clear icon
    fireEvent.click(screen.getByTestId("report-table-search-clear"));
    expect(searchInput).toHaveValue("");
    expect(screen.queryByTestId("report-table-search-clear")).toBeNull();
    expect(getDesktopRowIds()).toHaveLength(4);
  });

  // 9
  it("9. composes active validation filter + search + 3-lens sort (Newest / Confidence / News) deterministically", () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 401,
        sector_id: "hk_ai_0700",
        sector_name: "HKEX AI Platform (0700.HK)",
        created_at: "2026-12-25T12:00:00Z",
        confidence_score: 0.68,
        validation_status: "passed",
        news_used: 12,
      }),
      makeReport({
        id: 402,
        sector_id: "us_ai_nvda",
        sector_name: "US AI Compute (NVDA)",
        created_at: "2026-12-23T12:00:00Z",
        confidence_score: 9.5,
        validation_status: "verified",
        news_used: 28,
      }),
      makeReport({
        id: 403,
        sector_id: "us_ai_amd",
        sector_name: "US AI Accelerators (AMD)",
        created_at: "2026-12-24T12:00:00Z",
        confidence_score: null,
        validation_status: "passed",
        news_used: 40,
      }),
      makeReport({
        id: 404,
        sector_id: "us_ai_flagged",
        sector_name: "US AI Speculative",
        created_at: "2026-12-26T12:00:00Z",
        confidence_score: 99,
        validation_status: "failed",
        news_used: 80,
      }),
    ];

    render(<ReportTable reports={reports} />);

    fireEvent.click(screen.getByTestId("report-table-filter-verified"));
    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "AI" },
    });

    // Default Newest: 401 (Dec 25) -> 403 (Dec 24) -> 402 (Dec 23)
    expect(getDesktopRowIds()).toEqual([
      "report-row-401",
      "report-row-403",
      "report-row-402",
    ]);

    // Confidence: 9.5 (402) -> 0.68 (401) -> null last (403)
    fireEvent.click(screen.getByTestId("report-table-sort-confidence"));
    expect(getDesktopRowIds()).toEqual([
      "report-row-402",
      "report-row-401",
      "report-row-403",
    ]);

    // News: 40 (403) -> 28 (402) -> 12 (401)
    fireEvent.click(screen.getByTestId("report-table-sort-news"));
    expect(getDesktopRowIds()).toEqual([
      "report-row-403",
      "report-row-402",
      "report-row-401",
    ]);
  });

  // 10
  it("10. classifies all audit warning variants (passed_with_warnings, needs_review, caution, warning) strictly disjoint from verified and flagged", () => {
    const reports: ReportSummary[] = [
      makeReport({ id: 501, validation_status: "passed_with_warnings" }),
      makeReport({ id: 502, validation_status: "needs_review" }),
      makeReport({ id: 503, validation_status: "caution" }),
      makeReport({ id: 504, validation_status: "warning" }),
      makeReport({ id: 505, validation_status: "passed" }),
      makeReport({ id: 506, validation_status: "failed" }),
    ];

    expect(
      filterReportSummaries(reports, { validation: "warnings" }).map((r) => r.id),
    ).toEqual([501, 502, 503, 504]);
    expect(
      filterReportSummaries(reports, { validation: "verified" }).map((r) => r.id),
    ).toEqual([505]);
    expect(
      filterReportSummaries(reports, { validation: "flagged" }).map((r) => r.id),
    ).toEqual([506]);

    render(<ReportTable reports={reports} />);
    expect(screen.getByTestId("report-table-filter-warnings")).toHaveTextContent(
      "Warnings (4)",
    );
    for (const id of [501, 502, 503, 504]) {
      expect(screen.getByTestId(`report-validation-${id}`)).toHaveAttribute(
        "data-validation-tone",
        "amber",
      );
    }
  });

  // 11
  it("11. renders 3px confidence micro-bars with emerald/gold/rose tones across 0..1, 0..10, 0..100, and 0 scales while omitting null", () => {
    expect(normalizeReportConfidencePct(0.84)).toBe(84);
    expect(normalizeReportConfidencePct(6.2)).toBe(62);
    expect(normalizeReportConfidencePct(38)).toBe(38);
    expect(normalizeReportConfidencePct(0)).toBe(0);
    expect(normalizeReportConfidencePct(null)).toBeNull();

    render(
      <ReportTable
        reports={[
          makeReport({ id: 601, confidence_score: 0.84 }),
          makeReport({ id: 602, confidence_score: 6.2 }),
          makeReport({ id: 603, confidence_score: 38 }),
          makeReport({ id: 604, confidence_score: 0 }),
          makeReport({ id: 605, confidence_score: null }),
        ]}
      />,
    );

    const highBar = screen.getByTestId("report-confidence-bar-601");
    expect(highBar).toHaveAttribute("role", "progressbar");
    expect(highBar).toHaveAttribute("aria-valuenow", "84");
    expect(highBar).toHaveAttribute("data-tone", "emerald");
    expect((highBar.firstElementChild as HTMLElement).style.width).toBe("84%");

    const midBar = screen.getByTestId("report-confidence-bar-602");
    expect(midBar).toHaveAttribute("aria-valuenow", "62");
    expect(midBar).toHaveAttribute("data-tone", "gold");

    const lowBar = screen.getByTestId("report-confidence-bar-603");
    expect(lowBar).toHaveAttribute("aria-valuenow", "38");
    expect(lowBar).toHaveAttribute("data-tone", "rose");

    const zeroBar = screen.getByTestId("report-confidence-bar-604");
    expect(zeroBar).toHaveAttribute("aria-valuenow", "0");
    expect(zeroBar).toHaveAttribute("data-tone", "rose");

    expect(screen.queryByTestId("report-confidence-bar-605")).toBeNull();
    expect(screen.queryByTestId("report-confidence-bar-mobile-605")).toBeNull();
  });

  // 12
  it("12. wires desktop row and mobile card report detail links cleanly to /reports/${id} with zero nested interactives", () => {
    const { container } = render(
      <ReportTable reports={makeCrossMarketReports()} />,
    );

    const nvdaDesktopLink = screen.getByRole("link", {
      name: "US AI & Semiconductors (NVDA)",
    });
    expect(nvdaDesktopLink).toHaveAttribute("href", "/reports/301");

    const hkDesktopLink = screen.getByRole("link", {
      name: "HKEX China Tech (0700.HK)",
    });
    expect(hkDesktopLink).toHaveAttribute("href", "/reports/302");

    const hkMobileCard = screen.getByTestId("report-card-302");
    const hkMobileLink = within(hkMobileCard).getByRole("link");
    expect(hkMobileLink).toHaveAttribute("href", "/reports/302");
    expect(hkMobileLink.querySelectorAll("button, a")).toHaveLength(0);

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });

  // 13
  it("13. renders solid opaque empty-list fallback when reports array is empty and omits toolbar", () => {
    const { container } = render(<ReportTable reports={[]} />);

    const empty = screen.getByTestId("report-table-empty");
    expect(empty).toHaveTextContent("No reports found.");
    expect(empty.className).toContain("bg-white");
    expect(empty.className).toContain("dark:bg-[#161e2e]");
    expect(empty.className).toContain("min-w-0");
    expect(empty.className).toContain("max-w-full");
    expect(screen.queryByTestId("report-table-toolbar")).toBeNull();
    assertDomHygiene(container);
  });

  // 14
  it("14. renders solid empty-filter state, disables Copy Table on 0 matches, and recovers cleanly via Reset filters", async () => {
    render(<ReportTable reports={makeCrossMarketReports()} />);

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "NVDA" },
    });

    const emptyBox = screen.getByTestId("report-table-empty-filter");
    expect(emptyBox).toHaveTextContent('No sector reports match "NVDA".');
    expect(emptyBox.className).toContain("bg-white");
    expect(emptyBox.className).toContain("dark:bg-[#161e2e]");
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 0 of 4",
    );

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    expect(copyBtn).toBeDisabled();

    const resetBtn = screen.getByTestId("report-table-reset-filter-btn");
    assertBrushedGoldActive(resetBtn);
    fireEvent.click(resetBtn);

    expect(screen.queryByTestId("report-table-empty-filter")).toBeNull();
    expect(screen.getByTestId("report-table-search-input")).toHaveValue("");
    expect(screen.getByTestId("report-table-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(copyBtn).not.toBeDisabled();
    expect(getDesktopRowIds()).toHaveLength(4);
  });

  // 15
  it("15. auto-falls back effectiveValidationFilter to all when dynamic reports prop drops the selected bucket", () => {
    const initial = makeCrossMarketReports();
    const { rerender } = render(<ReportTable reports={initial} />);

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    expect(getDesktopRowIds()).toEqual(["report-row-302"]);

    // Warning report resolves to passed; remaining list still has mixed statuses
    rerender(
      <ReportTable
        reports={[
          initial[0],
          { ...initial[1], validation_status: "passed" },
          initial[2],
        ]}
      />,
    );

    expect(screen.queryByTestId("report-table-filter-warnings")).toBeNull();
    expect(screen.queryByTestId("report-table-empty-filter")).toBeNull();
    expect(screen.getByTestId("report-table-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopRowIds()).toEqual([
      "report-row-301",
      "report-row-302",
      "report-row-303",
    ]);
  });

  // 16
  it("16. copies filtered+sorted Markdown brief with pipe escaping, flips to solid emerald single-SVG Copied for 2000ms, and cleans timer on unmount", async () => {
    const reports = [
      makeReport({
        id: 701,
        sector_name: "AI | Cloud (NVDA)",
        validation_status: "passed",
        confidence_score: 0.91,
        news_used: 20,
      }),
      makeReport({
        id: 702,
        sector_name: "HKEX Tech | Internet (0700.HK)",
        validation_status: "passed_with_warnings",
        confidence_score: 0.78,
        news_used: 34,
      }),
    ];

    const { unmount } = render(<ReportTable reports={reports} />);
    fireEvent.click(screen.getByTestId("report-table-sort-news"));

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const expectedMd = buildReportTableMarkdown(
      sortReportSummaries(reports, "news"),
    );
    expect(expectedMd).toContain("HKEX Tech \\| Internet (0700.HK)");
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(expectedMd);
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain(RAW_CHECKMARK);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Table");

    // Copy again then unmount immediately -> timer must be cleared
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();
  });

  // 17
  it("17. clears active Copied confirmation immediately on sort/filter/search changes and ignores failed clipboard writes", async () => {
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);
    render(<ReportTable reports={makeCrossMarketReports()} />);

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Table");

    // Next write succeeds -> flip to Copied, then search change resets immediately
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");

    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "HKEX" },
    });
    expect(copyBtn).toHaveTextContent("Copy Table");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
  });

  // 18
  it("18. applies tabular-nums consistently across count readout, dates, confidence scores, and news counts on desktop and mobile", () => {
    render(<ReportTable reports={makeCrossMarketReports()} />);

    expect(screen.getByTestId("report-table-count").className).toContain(
      "tabular-nums",
    );

    const desktopRow = screen.getByTestId("report-row-301");
    expect(within(desktopRow).getByText("Dec 25, 2026").className).toContain(
      "tabular-nums",
    );
    expect(within(desktopRow).getByText("9.2/10").className).toContain(
      "tabular-nums",
    );
    expect(within(desktopRow).getByText("19").className).toContain(
      "tabular-nums",
    );

    const mobileCard = screen.getByTestId("report-card-301");
    expect(within(mobileCard).getByText("Dec 25, 2026").className).toContain(
      "tabular-nums",
    );
    expect(within(mobileCard).getByText("9.2/10").className).toContain(
      "tabular-nums",
    );
    expect(within(mobileCard).getByText("19").className).toContain(
      "tabular-nums",
    );
  });

  // 19
  it("19. enforces 390×844 mobile-safe wrapping/clamping, truncated mobile warning pills, overflow-x-auto desktop scroller, and print:hidden chrome", () => {
    render(<ReportTable reports={makeCrossMarketReports()} />);

    const root = screen.getByTestId("report-table");
    const toolbar = screen.getByTestId("report-table-toolbar");
    const mobile = screen.getByTestId("report-table-mobile");
    const desktop = screen.getByTestId("report-table-desktop");
    const copyBtn = screen.getByTestId("report-table-copy-btn");

    for (const el of [root, toolbar, mobile, desktop, copyBtn]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    expect(toolbar.className).toContain("flex-wrap");
    expect(toolbar.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("print:hidden");

    const mobileWarn = screen.getByTestId("report-validation-mobile-302");
    expect(mobileWarn.className).toContain("max-w-full");
    expect(mobileWarn.querySelector("span.truncate")).toHaveTextContent(
      "passed_with_warnings",
    );

    const scroller = desktop.querySelector('[data-slot="table-container"]');
    expect(scroller?.getAttribute("class") ?? "").toContain("overflow-x-auto");
  });

  // 20
  it("20. enforces 0 translucent DOM washes, 0 inline color-mix, 0 duplicate checkmarks, and 0 nested interactives across populated, filtered, copied, and empty-filter states", async () => {
    const { container } = render(
      <ReportTable reports={makeCrossMarketReports()} />,
    );
    assertDomHygiene(container);

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    assertDomHygiene(container);

    await act(async () => {
      fireEvent.click(screen.getByTestId("report-table-copy-btn"));
      await Promise.resolve();
    });
    assertDomHygiene(container);

    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "no-such-sector-xyz" },
    });
    expect(screen.getByTestId("report-table-empty-filter")).toBeInTheDocument();
    assertDomHygiene(container);
  });
});
