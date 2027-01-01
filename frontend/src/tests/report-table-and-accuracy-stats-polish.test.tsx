/**
 * Cycle 212 — Track 212C (Historic `270th` Vitest Suite, 20 focused tests):
 * `ReportTable` & `AccuracyStats` Museum-Editorial Copy, Solid Opaque Light/Dark
 * Surfaces, Brushed-Gold Active Contrast, Mobile `390×844` Safety & Zero-Nested
 * Interactive Hygiene:
 * - `ReportTable` Behavioral RTL Tests (8 tests):
 *   3-lens brushed-gold sort pills (`Newest / Confidence / News`), live sector
 *   search (`sector_name`, `sector_id`, status + clear), validation filter pills
 *   including amber `Warnings (N)` + solid opaque badges, `Copy Table (.md)`
 *   solid emerald feedback with single SVG & zero raw `✓`, concise empty-filter
 *   state & empty-list state, mobile `390×844` wrapping & `overflow-x-auto`
 *   table container, and zero nested interactive controls.
 * - `AccuracyStats` Behavioral RTL Tests (8 tests):
 *   Calibration Grade Pills (`A–D`) with solid opaque Light/Dark tokens,
 *   4 `.al-magnetic-card` KPI tiles, 3-lens signal-type sort brushed-gold pills
 *   (`Default / Accuracy % / Volume`), `Copy Stats (.md)` solid emerald feedback,
 *   early-sample (`0 < checked < 30`) & zero-checked (`checked === 0`) graceful
 *   states, mobile `390×844` wrapping + `overflow-x-auto` breakdown wrapper, and
 *   zero nested interactive controls.
 * - Combined Source Static Hygiene Guards on BOTH Components (4 tests):
 *   `0` `.al-glass`, `0` `backdrop-blur`, `0` `/10`/`/15`/`/20` Tailwind opacity
 *   modifiers, `0` `bg-slate-50/(70|80)` / `color-mix`, `0` `dark:bg-*-950/`,
 *   `0` synchronous `setState` in `useEffect`, `0` private host paths / handles,
 *   and `0` raw checkmark glyphs.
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
} from "@/components/AccuracyStats";
import {
  ReportTable,
  buildReportTableMarkdown,
  filterReportSummaries,
  sortReportSummaries,
} from "@/components/ReportTable";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type { AccuracyStats, ReportSummary } from "@/types/api";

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

const COMPONENT_FILES = [
  "../components/ReportTable.tsx",
  "../components/AccuracyStats.tsx",
] as const;

const GOLD_ACTIVE_PILL_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_CHIP = ["al", "chip", "btn"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";

function countWords(text: string | null | undefined): number {
  const cleaned = (text ?? "").replace(/[—–·→←↗]/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\buseEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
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

function assertGoldActiveClasses(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of GOLD_ACTIVE_PILL_CLASSES) {
    expect(cls).toContain(token);
  }
}

function assertZeroNestedInteractives(container: HTMLElement): void {
  expect(
    container.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertZeroGlassOrBlurInDom(container: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  for (const el of [container, ...Array.from(container.querySelectorAll("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
  }
}

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 1,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-06-15T12:00:00Z",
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
      sector_name: "AI & Semiconductors",
      created_at: "2026-06-15T12:00:00Z",
      confidence_score: 0.62,
      validation_status: "passed",
      news_used: 9,
    }),
    makeReport({
      id: 102,
      sector_id: "hk_china_tech",
      sector_name: "Hang Seng Tech",
      created_at: "2026-06-13T12:00:00Z",
      confidence_score: 0.91,
      validation_status: "passed_with_warnings",
      news_used: 24,
    }),
    makeReport({
      id: 103,
      sector_id: "us_energy",
      sector_name: "Energy & Power",
      created_at: "2026-06-14T12:00:00Z",
      confidence_score: 0.44,
      validation_status: "failed",
      news_used: 33,
    }),
    makeReport({
      id: 104,
      sector_id: "us_utilities",
      sector_name: "Utilities",
      created_at: "2026-06-12T12:00:00Z",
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

function makeStats(overrides: Partial<AccuracyStats> = {}): AccuracyStats {
  return {
    total: 42,
    checked: 34,
    unchecked: 8,
    direction_correct: 27,
    direction_incorrect: 7,
    direction_accuracy_pct: 79.4,
    avg_absolute_error_pct: 1.85,
    by_signal_type: {
      catalyst: { total: 4, correct: 0, accuracy_pct: null },
      macro: { total: 14, correct: 9, accuracy_pct: 64.3 },
      technical: { total: 6, correct: 5, accuracy_pct: 83.3 },
      earnings: { total: 10, correct: 8, accuracy_pct: 80.0 },
    },
    ...overrides,
  };
}

function getSignalTypeRowOrder(): string[] {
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
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. ReportTable Behavioral Polish Tests (8 tests) ─────────────────────────

describe("ReportTable — museum-editorial polish, solid surfaces & mobile safety", () => {
  it("1. renders solid brushed-gold active contrast across 3-lens sort pills (Newest / Confidence / News) with synchronized desktop & mobile ordering", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<ReportTable reports={makeMixedReports()} />);

    const newestBtn = screen.getByTestId("report-table-sort-newest");
    const confBtn = screen.getByTestId("report-table-sort-confidence");
    const newsBtn = screen.getByTestId("report-table-sort-news");

    assertGoldActiveClasses(newestBtn);
    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(confBtn.className).toContain("bg-white");
    expect(confBtn.className).toContain("dark:bg-[#161e2e]");
    expect(getDesktopRowIds()).toEqual([
      "report-row-101",
      "report-row-103",
      "report-row-102",
      "report-row-104",
    ]);

    // Confidence lens: 0.91 -> 0.62 -> 0.44 -> null last
    fireEvent.click(confBtn);
    assertGoldActiveClasses(confBtn);
    expect(confBtn).toHaveAttribute("aria-pressed", "true");
    expect(newestBtn).toHaveAttribute("aria-pressed", "false");
    expect(newestBtn.className).not.toContain("bg-[#fef9eb]");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getDesktopRowIds()).toEqual([
      "report-row-102",
      "report-row-101",
      "report-row-103",
      "report-row-104",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-102",
      "report-card-101",
      "report-card-103",
      "report-card-104",
    ]);

    // News lens: 33 -> 24 -> 9 -> 6
    fireEvent.click(newsBtn);
    assertGoldActiveClasses(newsBtn);
    expect(newsBtn).toHaveAttribute("aria-pressed", "true");
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(getDesktopRowIds()).toEqual([
      "report-row-103",
      "report-row-102",
      "report-row-101",
      "report-row-104",
    ]);
  });

  it("2. filters desktop rows and mobile cards live via sector search across name, HKEX sector_id, and status with 1-click clear recovery", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<ReportTable reports={makeMixedReports()} />);

    const input = screen.getByTestId("report-table-search-input");
    const count = screen.getByTestId("report-table-count");
    expect(count).toHaveTextContent("4 reports");
    expect(screen.queryByTestId("report-table-search-clear")).toBeNull();

    // Multi-token search matching HKEX sector_id + warning validation_status
    fireEvent.change(input, { target: { value: "hk_china warn" } });
    expect(count).toHaveTextContent("Showing 1 of 4");
    expect(getDesktopRowIds()).toEqual(["report-row-102"]);
    expect(getMobileCardIds()).toEqual(["report-card-102"]);

    const clearBtn = screen.getByTestId("report-table-search-clear");
    fireEvent.click(clearBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("");
    expect(count).toHaveTextContent("4 reports");
    expect(getDesktopRowIds()).toHaveLength(4);
    expect(getMobileCardIds()).toHaveLength(4);
  });

  it("3. renders solid opaque Light/Dark validation badges and filters cleanly via Warnings (N), Verified (N), and Flagged (N) brushed-gold pills", () => {
    render(<ReportTable reports={makeMixedReports()} />);

    // Solid opaque badge surface audit across desktop & mobile
    for (const prefix of ["report-validation-", "report-validation-mobile-"]) {
      const emerald = screen.getByTestId(`${prefix}101`);
      expect(emerald).toHaveAttribute("data-validation-tone", "emerald");
      expect(emerald.className).toContain("bg-emerald-50");
      expect(emerald.className).toContain("dark:bg-[#0d241b]");

      const amber = screen.getByTestId(`${prefix}102`);
      expect(amber).toHaveAttribute("data-validation-tone", "amber");
      expect(amber.className).toContain("bg-amber-50");
      expect(amber.className).toContain("dark:bg-[#2a1f0b]");

      const rose = screen.getByTestId(`${prefix}103`);
      expect(rose).toHaveAttribute("data-validation-tone", "rose");
      expect(rose.className).toContain("bg-rose-50");
      expect(rose.className).toContain("dark:bg-[#2a1219]");

      const slate = screen.getByTestId(`${prefix}104`);
      expect(slate).toHaveAttribute("data-validation-tone", "slate");
      expect(slate.className).toContain("bg-slate-100");
      expect(slate.className).toContain("dark:bg-[#1e293b]");
    }

    const warningsBtn = screen.getByTestId("report-table-filter-warnings");
    const verifiedBtn = screen.getByTestId("report-table-filter-verified");
    const flaggedBtn = screen.getByTestId("report-table-filter-flagged");
    expect(warningsBtn).toHaveTextContent("Warnings (1)");
    expect(verifiedBtn).toHaveTextContent("Verified (1)");
    expect(flaggedBtn).toHaveTextContent("Flagged (1)");

    fireEvent.click(warningsBtn);
    assertGoldActiveClasses(warningsBtn);
    expect(warningsBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 1 of 4",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-102"]);
    expect(getMobileCardIds()).toEqual(["report-card-102"]);

    fireEvent.click(flaggedBtn);
    assertGoldActiveClasses(flaggedBtn);
    expect(getDesktopRowIds()).toEqual(["report-row-103"]);
  });

  it("4. flips Copy Table (.md) to solid emerald Copied with single SVG, zero raw ✓, filtered+sorted Markdown payload, and 2000ms reset", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const reports = makeMixedReports();
    render(<ReportTable reports={reports} />);

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    fireEvent.click(screen.getByTestId("report-table-sort-confidence"));
    soundSpy.mockClear();

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    expect(copyBtn).toHaveAttribute("title", "Copy Table (.md)");
    expect(copyBtn).toHaveTextContent("Copy Table");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const expectedMd = buildReportTableMarkdown(
      sortReportSummaries(
        filterReportSummaries(reports, { validation: "warnings" }),
        "confidence",
      ),
    );
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(expectedMd);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain(RAW_CHECKMARK);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(copyBtn.className).toContain("text-white");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Table");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
  });

  it("5. renders concise solid opaque empty-filter state with brushed-gold Reset filters CTA and disables Copy Table on 0 matches", () => {
    render(<ReportTable reports={makeMixedReports()} />);

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "nonexistent_sector" },
    });

    const emptyBox = screen.getByTestId("report-table-empty-filter");
    expect(emptyBox.className).toContain("bg-white");
    expect(emptyBox.className).toContain("dark:bg-[#161e2e]");
    expect(emptyBox.className).toContain("min-w-0");
    expect(emptyBox.className).toContain("max-w-full");
    expect(emptyBox).toHaveTextContent(
      'No sector reports match "nonexistent_sector".',
    );

    const helperLine = "Clear search or reset status.";
    expect(emptyBox).toHaveTextContent(helperLine);
    expect(countWords(helperLine)).toBeGreaterThanOrEqual(4);
    expect(countWords(helperLine)).toBeLessThanOrEqual(8);

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    expect(copyBtn).toBeDisabled();

    const resetBtn = screen.getByTestId("report-table-reset-filter-btn");
    assertGoldActiveClasses(resetBtn);
    expect(resetBtn.className).toContain("al-print-hide");
    expect(resetBtn.className).toContain("print:hidden");

    fireEvent.click(resetBtn);
    expect(screen.queryByTestId("report-table-empty-filter")).toBeNull();
    expect(copyBtn).not.toBeDisabled();
    expect(getDesktopRowIds()).toHaveLength(4);
  });

  it("6. renders solid opaque empty-reports state preserving 'No reports found.' and omitting toolbar controls", () => {
    render(<ReportTable reports={[]} />);

    const empty = screen.getByTestId("report-table-empty");
    expect(empty).toHaveTextContent("No reports found.");
    expect(empty.className).toContain("bg-white");
    expect(empty.className).toContain("dark:bg-[#161e2e]");
    expect(empty.className).toContain("min-w-0");
    expect(empty.className).toContain("max-w-full");
    expect(screen.queryByTestId("report-table-toolbar")).toBeNull();
    expect(screen.queryByTestId("report-table-copy-btn")).toBeNull();
  });

  it("7. enforces 390×844 mobile wrap/clamp safety, overflow-x-auto desktop table wrapper, and print-hidden toolbar controls", () => {
    render(<ReportTable reports={makeMixedReports()} />);

    const root = screen.getByTestId("report-table");
    const toolbar = screen.getByTestId("report-table-toolbar");
    const mobileList = screen.getByTestId("report-table-mobile");
    const desktopWrap = screen.getByTestId("report-table-desktop");
    const copyBtn = screen.getByTestId("report-table-copy-btn");

    for (const el of [root, toolbar, mobileList, desktopWrap]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    expect(toolbar.className).toContain("flex-wrap");
    expect(toolbar.className).toContain("bg-slate-50");
    expect(toolbar.className).toContain("dark:bg-[#0f172a]");
    expect(toolbar.className).toContain("al-print-hide");
    expect(toolbar.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");

    // Long underscore validation status truncates safely inside 390px 3-col mobile card
    const mobileWarnBadge = screen.getByTestId("report-validation-mobile-102");
    expect(mobileWarnBadge.className).toContain("max-w-full");
    expect(
      mobileWarnBadge.querySelector("span.truncate"),
    ).toHaveTextContent("passed_with_warnings");

    // Desktop <Table> mounts overflow-x-auto table container
    const tableScroller = desktopWrap.querySelector(
      '[data-slot="table-container"]',
    );
    expect(tableScroller).not.toBeNull();
    expect(tableScroller?.getAttribute("class") ?? "").toContain(
      "overflow-x-auto",
    );
  });

  it("8. enforces zero nested interactive controls and zero glass/blur across populated, filtered, copied, and empty-filter DOM states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(<ReportTable reports={makeMixedReports()} />);

    assertZeroNestedInteractives(container);
    assertZeroGlassOrBlurInDom(container);

    await act(async () => {
      fireEvent.click(screen.getByTestId("report-table-copy-btn"));
      await Promise.resolve();
    });
    assertZeroNestedInteractives(container);
    expect(container.textContent).not.toContain(RAW_CHECKMARK);

    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "zero-match-xyz" },
    });
    expect(screen.getByTestId("report-table-empty-filter")).toBeInTheDocument();
    assertZeroNestedInteractives(container);
    assertZeroGlassOrBlurInDom(container);
  });
});

// ── 2. AccuracyStats Behavioral Polish Tests (8 tests) ───────────────────────

describe("AccuracyStats — calibration pills, solid surfaces, sort lenses & mobile safety", () => {
  it("9. renders solid opaque Light/Dark Calibration Grade Pills across Grades A, B, C, and D with zero translucent borders", () => {
    const { rerender } = render(
      <AccuracyStatsDisplay
        stats={makeStats({ direction_accuracy_pct: 80.0, checked: 35 })}
      />,
    );

    const pill = screen.getByTestId("accuracy-stats-grade-pill");
    expect(pill).toHaveAttribute("data-grade", "A");
    expect(pill).toHaveTextContent("Grade A · Institutional Edge");
    expect(pill.className).toContain("bg-emerald-50");
    expect(pill.className).toContain("dark:bg-[#0d241b]");
    expect(pill.className).toContain("dark:border-emerald-800");
    expect(pill.className).not.toMatch(/\/(?:10|15|20|70|80)\b/);

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({ direction_accuracy_pct: 66.7, checked: 35 })}
      />,
    );
    expect(pill).toHaveAttribute("data-grade", "B");
    expect(pill).toHaveTextContent("Grade B · Constructive Edge");
    assertGoldActiveClasses(pill);

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({ direction_accuracy_pct: 54.0, checked: 35 })}
      />,
    );
    expect(pill).toHaveAttribute("data-grade", "C");
    expect(pill).toHaveTextContent("Grade C · Balanced Calibration");
    expect(pill.className).toContain("bg-amber-50");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:border-amber-800");
    expect(pill.className).not.toMatch(/\/(?:10|15|20|70|80)\b/);

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({ direction_accuracy_pct: 41.2, checked: 35 })}
      />,
    );
    expect(pill).toHaveAttribute("data-grade", "D");
    expect(pill).toHaveTextContent("Grade D · Below Baseline");
    expect(pill.className).toContain("bg-rose-50");
    expect(pill.className).toContain("dark:bg-[#2a1219]");
    expect(pill.className).toContain("dark:border-rose-800");
    expect(pill.className).not.toMatch(/\/(?:10|15|20|70|80)\b/);
  });

  it("10. renders 4 solid opaque .al-magnetic-card KPI tiles with mobile clamping and AnimatedNumber readouts", () => {
    const { container } = render(<AccuracyStatsDisplay stats={makeStats()} />);

    const tiles = Array.from(container.querySelectorAll(".al-magnetic-card"));
    expect(tiles).toHaveLength(4);
    for (const tile of tiles) {
      expect(tile.className).toContain("bg-slate-50");
      expect(tile.className).toContain("dark:bg-[#0f172a]");
      expect(tile.className).toContain("min-w-0");
      expect(tile.className).toContain("max-w-full");
    }

    expect(screen.getByTestId("accuracy-kpi-total")).toHaveTextContent("42");
    expect(screen.getByTestId("accuracy-kpi-direction")).toHaveTextContent(
      "79.4%",
    );
    expect(screen.getByTestId("accuracy-kpi-error")).toHaveTextContent("1.85%");
    expect(screen.getByTestId("accuracy-kpi-unchecked")).toHaveTextContent("8");
    expect(screen.getByText("27/34 checked")).toBeInTheDocument();
  });

  it("11. renders 3-lens signal-type sort pills (Default / Accuracy % / Volume) with brushed-gold active contrast and live reordering", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<AccuracyStatsDisplay stats={makeStats()} />);

    const defaultBtn = screen.getByTestId("accuracy-type-sort-default");
    const accBtn = screen.getByTestId("accuracy-type-sort-accuracy");
    const volBtn = screen.getByTestId("accuracy-type-sort-total");

    assertGoldActiveClasses(defaultBtn);
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(accBtn.className).toContain("bg-slate-50");
    expect(accBtn.className).toContain("dark:bg-[#0f172a]");
    expect(getSignalTypeRowOrder()).toEqual([
      "catalyst",
      "macro",
      "technical",
      "earnings",
    ]);

    fireEvent.click(accBtn);
    assertGoldActiveClasses(accBtn);
    expect(accBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "false");
    expect(defaultBtn.className).not.toContain("bg-[#fef9eb]");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getSignalTypeRowOrder()).toEqual([
      "technical",
      "earnings",
      "macro",
      "catalyst",
    ]);

    fireEvent.click(volBtn);
    assertGoldActiveClasses(volBtn);
    expect(volBtn).toHaveAttribute("aria-pressed", "true");
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(getSignalTypeRowOrder()).toEqual([
      "macro",
      "earnings",
      "technical",
      "catalyst",
    ]);
  });

  it("12. flips Copy Stats (.md) to solid emerald Copied with single SVG, zero raw ✓, active sort Markdown sync, and clean reset", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const stats = makeStats();
    render(<AccuracyStatsDisplay stats={stats} />);

    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    soundSpy.mockClear();

    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");
    expect(copyBtn).toHaveAttribute("title", "Copy Stats (.md)");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      buildAccuracyStatsMarkdown(stats, { sortBy: "accuracy" }),
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain(RAW_CHECKMARK);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(copyBtn.className).toContain("text-white");

    // Switching sort lens resets Copied immediately
    fireEvent.click(screen.getByTestId("accuracy-type-sort-total"));
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.textContent?.trim()).toBe("Copy Stats");

    // Copying again auto-resets at 2000ms
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
  });

  it("13. renders concise solid amber early-sample pill for 0 < checked < 30 and hides it cleanly at checked >= 30", () => {
    const { rerender } = render(
      <AccuracyStatsDisplay
        stats={makeStats({ checked: 12, direction_correct: 9 })}
      />,
    );

    const earlyPill = screen.getByTestId("accuracy-stats-early-sample-pill");
    expect(earlyPill).toHaveTextContent("Early sample · 12 checked");
    expect(countWords(earlyPill.textContent)).toBeLessThanOrEqual(6);
    expect(earlyPill.className).toContain("bg-amber-50");
    expect(earlyPill.className).toContain("dark:bg-[#241d0c]");
    expect(earlyPill.className).toContain("text-amber-900");
    expect(earlyPill.className).toContain("dark:text-amber-300");

    // Boundary: checked === 29 still shows early-sample pill
    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({ checked: 29, direction_correct: 22 })}
      />,
    );
    expect(
      screen.getByTestId("accuracy-stats-early-sample-pill"),
    ).toHaveTextContent("Early sample · 29 checked");

    // Boundary: checked === 30 hides early-sample pill cleanly
    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({ checked: 30, direction_correct: 24 })}
      />,
    );
    expect(screen.queryByTestId("accuracy-stats-early-sample-pill")).toBeNull();
  });

  it("14. handles zero-checked (checked === 0) and empty by_signal_type gracefully with solid Pending pill and em-dash fallbacks", () => {
    render(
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

    const pill = screen.getByTestId("accuracy-stats-grade-pill");
    expect(pill).toHaveAttribute("data-grade", "Pending");
    expect(pill).toHaveAttribute("data-tone", "pending");
    expect(pill).toHaveTextContent("Grade Pending · Awaiting Outcomes");
    expect(pill.className).toContain("bg-slate-100");
    expect(pill.className).toContain("dark:bg-[#1e293b]");

    expect(screen.queryByTestId("accuracy-stats-early-sample-pill")).toBeNull();
    expect(screen.getByTestId("accuracy-kpi-direction")).toHaveTextContent("—");
    expect(screen.getByTestId("accuracy-kpi-error")).toHaveTextContent("—");
    expect(screen.getByText("0/0 checked")).toBeInTheDocument();
    expect(screen.getByText("awaiting price data")).toBeInTheDocument();
    expect(screen.queryByTestId("accuracy-stats-by-type-card")).toBeNull();
  });

  it("15. enforces 390×844 mobile wrap/clamp safety, solid opaque overflow-x-auto signal-type table wrapper, and print-hidden controls", () => {
    render(
      <AccuracyStatsDisplay
        stats={makeStats({ checked: 14, direction_correct: 10 })}
      />,
    );

    const root = screen.getByTestId("accuracy-stats-display");
    const overallCard = screen.getByTestId("accuracy-stats-overall-card");
    const byTypeCard = screen.getByTestId("accuracy-stats-by-type-card");
    const tableWrap = screen.getByTestId("accuracy-stats-by-type-table-wrap");
    const sortBar = screen.getByTestId("accuracy-type-sort-bar");
    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");

    for (const el of [root, overallCard, byTypeCard, tableWrap, sortBar]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    expect(tableWrap.className).toContain("overflow-x-auto");
    expect(tableWrap.className).toContain("bg-white");
    expect(tableWrap.className).toContain("dark:bg-[#161e2e]");

    const thead = tableWrap.querySelector("thead");
    expect(thead?.getAttribute("class") ?? "").toContain("bg-slate-50");
    expect(thead?.getAttribute("class") ?? "").toContain("dark:bg-[#0f172a]");

    const bodyRows = Array.from(tableWrap.querySelectorAll("tbody tr"));
    expect(bodyRows.length).toBeGreaterThan(0);
    for (const row of bodyRows) {
      const cls = row.getAttribute("class") ?? "";
      expect(cls).toContain("bg-white");
      expect(cls).toContain("dark:bg-[#161e2e]");
    }

    expect(sortBar.className).toContain("flex-wrap");
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");
  });

  it("16. enforces zero nested interactive controls, zero glass/blur, and zero raw ✓ across active AccuracyStats states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <AccuracyStatsDisplay
        stats={makeStats({ checked: 14, direction_correct: 10 })}
      />,
    );

    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-stats-copy-btn"));
      await Promise.resolve();
    });

    assertZeroNestedInteractives(container);
    assertZeroGlassOrBlurInDom(container);
    expect(container.textContent).not.toContain(RAW_CHECKMARK);
  });
});

// ── 3. Combined Source Static Hygiene Guards on BOTH Components (4 tests) ────

describe("Combined ReportTable + AccuracyStats source static hygiene guards", () => {
  it("17. enforces 0 occurrences of .al-glass, backdrop-blur, and .al-chip-btn across both component source files", () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
    const chipRe = new RegExp(`\\b${FORBIDDEN_CHIP}\\b`);

    for (const relPath of COMPONENT_FILES) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(code).not.toMatch(glassRe);
      expect(code).not.toMatch(blurRe);
      expect(code).not.toMatch(chipRe);
    }
  });

  it("18. enforces 0 translucent /10, /15, /20 Tailwind opacity classes, 0 bg-slate-50/(70|80), 0 color-mix transparent, and 0 dark:bg-*-950/ across both source files", () => {
    const lowOpacityClassRe =
      /(?:^|[\s"'`])(?:[a-z-]+:)*(?:bg|border|text|ring|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
    const translucentSlateRe = /\bbg-slate-50\/(?:70|80)\b/;
    const colorMixTransparentRe = /color-mix\([^)]*transparent/i;
    const dark950TranslucentRe =
      /\bdark:bg-(?:emerald|rose|red|amber|green)-950\//;

    for (const relPath of COMPONENT_FILES) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(code).not.toMatch(lowOpacityClassRe);
      expect(code).not.toMatch(translucentSlateRe);
      expect(code).not.toMatch(colorMixTransparentRe);
      expect(code).not.toMatch(dark950TranslucentRe);
    }
  });

  it("19. enforces 0 synchronous setState calls inside useEffect across both ReportTable.tsx and AccuracyStats.tsx", () => {
    for (const relPath of COMPONENT_FILES) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      const bodies = extractUseEffectBodies(code);
      expect(bodies.length).toBeGreaterThanOrEqual(1);
      for (const body of bodies) {
        expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }
  });

  it("20. enforces 0 private host paths, 0 personal handles, and 0 raw checkmark glyphs across both component source files", () => {
    for (const relPath of COMPONENT_FILES) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(RAW_CHECKMARK);
    }
  });
});
