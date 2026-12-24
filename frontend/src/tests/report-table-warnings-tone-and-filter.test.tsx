/**
 * Track 174C (165th Vitest Suite) — Unit & component tests for `ReportTable`
 * Amber `Warnings` Validation Tone & Conditional `Warnings (N)` Filter Pill:
 * - Pure deterministic helper `filterReportSummaries` with `"warnings"` matching
 *   `passed_with_warnings`, `pass_with_warnings`, `warning`, `warnings`,
 *   `passed with warnings`, `needs_review`, `needs review`, and `caution`
 *   (strictly disjoint from `"verified"` and `"flagged"`), preserving
 *   `passed`/`verified` -> `"verified"`, `failed`/`fail` -> `"flagged"`, and
 *   `pending`/`unknown`/`null` -> slate (neither)
 * - Solid opaque Light & Dark amber badges (`data-validation-tone="amber"`) on
 *   BOTH desktop table rows and mobile stacked cards
 * - Realistic live `/sectors` Archive scenario (`3 passed + 1 passed_with_warnings`)
 *   mounting `All (4)`, `Verified (3)`, `Warnings (1)`, plus `Flagged (N)` when mixed
 * - Interactive `Warnings (N)` filtering across desktop rows, mobile cards,
 *   `report-table-count`, `playDeskSound("tick")`, brushed-gold active pill styling,
 *   `Copied` feedback cancellation, and `Copy Table` Markdown sync
 * - Combined `Warnings` + sector search filtering, solid empty-filter state + `Reset filters`
 * - Derived `effectiveValidationFilter` auto-fallback when warning rows disappear
 *   (zero `setState` in `useEffect`)
 * - Static source + rendered DOM craft guard (zero `.al-glass`, zero `backdrop-blur`,
 *   zero `.al-chip-btn`, zero duplicate checkmarks, mobile-safe `min-w-0 max-w-full flex-wrap`)
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ReportTable,
  buildReportTableMarkdown,
  filterReportSummaries,
  sortReportSummaries,
  type ReportValidationFilter,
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

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/tear-sheet")>("@/lib/tear-sheet");
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 200,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-05-10T12:00:00Z",
    status: "completed",
    confidence_score: 0.84,
    validation_status: "passed",
    news_used: 18,
    ...overrides,
  };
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

describe("Track 174C — filterReportSummaries warnings classification & pure helper behavior", () => {
  it("matches passed_with_warnings, pass_with_warnings, warning, warnings, passed with warnings, needs_review, needs review, and caution under warnings", () => {
    const reports: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "passed_with_warnings" }),
      makeReport({ id: 2, validation_status: "pass_with_warnings" }),
      makeReport({ id: 3, validation_status: "warning" }),
      makeReport({ id: 4, validation_status: "warnings" }),
      makeReport({ id: 5, validation_status: "passed with warnings" }),
      makeReport({ id: 6, validation_status: "PASSED_WITH_WARNINGS" }),
      makeReport({ id: 7, validation_status: "needs_review" }),
      makeReport({ id: 8, validation_status: "needs review" }),
      makeReport({ id: 9, validation_status: "caution" }),
      makeReport({ id: 10, validation_status: "warn" }),
    ];
    const snapshotIds = reports.map((r) => r.id);

    const filter: ReportValidationFilter = "warnings";
    const matched = filterReportSummaries(reports, { validation: filter });

    expect(matched.map((r) => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(matched).not.toBe(reports);
    expect(reports.map((r) => r.id)).toEqual(snapshotIds);
  });

  it("keeps warning/review statuses strictly disjoint from verified and flagged while preserving passed, failed, and slate buckets", () => {
    const reports: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "passed" }),
      makeReport({ id: 2, validation_status: "verified" }),
      makeReport({ id: 3, validation_status: "pass" }),
      makeReport({ id: 4, validation_status: "passed_with_warnings" }),
      makeReport({ id: 5, validation_status: "passed with warnings" }),
      makeReport({ id: 6, validation_status: "warning" }),
      makeReport({ id: 7, validation_status: "warnings" }),
      makeReport({ id: 8, validation_status: "needs_review" }),
      makeReport({ id: 9, validation_status: "caution" }),
      makeReport({ id: 10, validation_status: "failed" }),
      makeReport({ id: 11, validation_status: "fail" }),
      makeReport({ id: 12, validation_status: "pending" }),
      makeReport({ id: 13, validation_status: "unknown" }),
      makeReport({ id: 14, validation_status: "" }),
      makeReport({ id: 15, validation_status: null }),
    ];

    expect(
      filterReportSummaries(reports, { validation: "verified" }).map((r) => r.id),
    ).toEqual([1, 2, 3]);
    expect(
      filterReportSummaries(reports, { validation: "warnings" }).map((r) => r.id),
    ).toEqual([4, 5, 6, 7, 8, 9]);
    expect(
      filterReportSummaries(reports, { validation: "flagged" }).map((r) => r.id),
    ).toEqual([10, 11]);
  });

  it("combines warnings validation filter with multi-token sector and status queries deterministically", () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_id: "hk_china_tech",
        sector_name: "HK China Tech",
        validation_status: "passed_with_warnings",
      }),
      makeReport({
        id: 2,
        sector_id: "us_energy",
        sector_name: "US Energy & Oil",
        validation_status: "caution",
      }),
      makeReport({
        id: 3,
        sector_id: "hk_china_banks",
        sector_name: "HK China Banks",
        validation_status: "passed",
      }),
      makeReport({
        id: 4,
        sector_id: "us_biotech",
        sector_name: "US Biotech",
        validation_status: "failed",
      }),
    ];
    const originalIds = reports.map((r) => r.id);

    expect(
      filterReportSummaries(reports, {
        validation: "warnings",
        query: "hk_china warn",
      }).map((r) => r.id),
    ).toEqual([1]);

    expect(
      filterReportSummaries(reports, {
        validation: "warnings",
        query: "energy CAUTION",
      }).map((r) => r.id),
    ).toEqual([2]);

    expect(
      filterReportSummaries(reports, {
        validation: "warnings",
        query: "banks",
      }),
    ).toEqual([]);

    expect(reports.map((r) => r.id)).toEqual(originalIds);
  });

  it("composes warnings filter cleanly before sortReportSummaries across newest, confidence, and news modes", () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_name: "Clean Energy",
        created_at: "2026-05-12T10:00:00Z",
        confidence_score: 0.61,
        validation_status: "passed_with_warnings",
        news_used: 8,
      }),
      makeReport({
        id: 2,
        sector_name: "Biotech",
        created_at: "2026-05-10T10:00:00Z",
        confidence_score: 0.89,
        validation_status: "needs_review",
        news_used: 26,
      }),
      makeReport({
        id: 3,
        sector_name: "AI & Semiconductors",
        created_at: "2026-05-14T10:00:00Z",
        confidence_score: 0.98,
        validation_status: "passed",
        news_used: 44,
      }),
      makeReport({
        id: 4,
        sector_name: "Industrial Metals",
        created_at: "2026-05-11T10:00:00Z",
        confidence_score: 0.74,
        validation_status: "warning",
        news_used: 31,
      }),
    ];

    const warningsOnly = filterReportSummaries(reports, {
      validation: "warnings",
    });

    expect(sortReportSummaries(warningsOnly, "newest").map((r) => r.id)).toEqual([
      1, 4, 2,
    ]);
    expect(
      sortReportSummaries(warningsOnly, "confidence").map((r) => r.id),
    ).toEqual([2, 4, 1]);
    expect(sortReportSummaries(warningsOnly, "news").map((r) => r.id)).toEqual([
      4, 2, 1,
    ]);
  });

  it("keeps all filter inclusive of verified, warnings, flagged, and slate reports without mutating input", () => {
    const reports: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "passed" }),
      makeReport({ id: 2, validation_status: "passed_with_warnings" }),
      makeReport({ id: 3, validation_status: "failed" }),
      makeReport({ id: 4, validation_status: "pending" }),
    ];

    const result = filterReportSummaries(reports, { validation: "all" });
    expect(result.map((r) => r.id)).toEqual([1, 2, 3, 4]);
    expect(result).not.toBe(reports);
  });
});

describe("Track 174C — ReportTable amber warning badges, Warnings (N) filter pill, interactions & craft guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders solid opaque Light & Dark amber badges (data-validation-tone='amber') on BOTH desktop rows and mobile cards for warning statuses", () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 11,
            sector_name: "AI & Semiconductors",
            validation_status: "passed_with_warnings",
          }),
          makeReport({
            id: 12,
            sector_name: "Healthcare",
            validation_status: "warning",
          }),
          makeReport({
            id: 13,
            sector_name: "Utilities",
            validation_status: "needs_review",
          }),
          makeReport({
            id: 14,
            sector_name: "Commodities",
            validation_status: "caution",
          }),
        ]}
      />,
    );

    const expected: Array<[number, string]> = [
      [11, "passed_with_warnings"],
      [12, "warning"],
      [13, "needs_review"],
      [14, "caution"],
    ];

    for (const [id, statusText] of expected) {
      const desktopBadge = screen.getByTestId(`report-validation-${id}`);
      const mobileBadge = screen.getByTestId(`report-validation-mobile-${id}`);

      for (const badge of [desktopBadge, mobileBadge]) {
        expect(badge).toHaveAttribute("data-validation-tone", "amber");
        expect(badge).toHaveTextContent(statusText);
        expect(badge.className).toContain("border-amber-300");
        expect(badge.className).toContain("bg-amber-50");
        expect(badge.className).toContain("text-amber-900");
        expect(badge.className).toContain("dark:border-amber-700/80");
        expect(badge.className).toContain("dark:bg-[#2a1f0b]");
        expect(badge.className).toContain("dark:text-amber-300");
      }
    }
  });

  it("preserves emerald, rose, and slate tones alongside amber badges on desktop and mobile", () => {
    render(
      <ReportTable
        reports={[
          makeReport({ id: 21, validation_status: "passed" }),
          makeReport({ id: 22, validation_status: "passed_with_warnings" }),
          makeReport({ id: 23, validation_status: "failed" }),
          makeReport({ id: 24, validation_status: "pending" }),
          makeReport({ id: 25, validation_status: "unknown" }),
          makeReport({ id: 26, validation_status: null }),
        ]}
      />,
    );

    expect(screen.getByTestId("report-validation-21")).toHaveAttribute(
      "data-validation-tone",
      "emerald",
    );
    expect(screen.getByTestId("report-validation-mobile-21")).toHaveAttribute(
      "data-validation-tone",
      "emerald",
    );

    expect(screen.getByTestId("report-validation-22")).toHaveAttribute(
      "data-validation-tone",
      "amber",
    );
    expect(screen.getByTestId("report-validation-mobile-22")).toHaveAttribute(
      "data-validation-tone",
      "amber",
    );

    expect(screen.getByTestId("report-validation-23")).toHaveAttribute(
      "data-validation-tone",
      "rose",
    );
    expect(screen.getByTestId("report-validation-mobile-23")).toHaveAttribute(
      "data-validation-tone",
      "rose",
    );

    expect(screen.getByTestId("report-validation-24")).toHaveAttribute(
      "data-validation-tone",
      "slate",
    );
    expect(screen.getByTestId("report-validation-25")).toHaveAttribute(
      "data-validation-tone",
      "slate",
    );
    expect(screen.queryByTestId("report-validation-26")).toBeNull();
    expect(screen.queryByTestId("report-validation-mobile-26")).toBeNull();
  });

  it("mounts All (4), Verified (3), and Warnings (1) on realistic live Archive dataset (3 passed + 1 passed_with_warnings) and omits Flagged", () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 31,
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-14T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 32,
            sector_name: "US Cloud Software",
            created_at: "2026-05-13T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 33,
            sector_name: "HK China Tech",
            created_at: "2026-05-12T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 34,
            sector_name: "Energy & Utilities",
            created_at: "2026-05-11T10:00:00Z",
            validation_status: "passed_with_warnings",
          }),
        ]}
      />,
    );

    const group = screen.getByTestId("report-table-validation-filter");
    const buttons = Array.from(group.querySelectorAll("button"));
    expect(buttons.map((btn) => btn.getAttribute("data-testid"))).toEqual([
      "report-table-filter-all",
      "report-table-filter-verified",
      "report-table-filter-warnings",
    ]);

    const allBtn = screen.getByTestId("report-table-filter-all");
    const verifiedBtn = screen.getByTestId("report-table-filter-verified");
    const warningsBtn = screen.getByTestId("report-table-filter-warnings");

    expect(allBtn).toHaveTextContent("All (4)");
    expect(verifiedBtn).toHaveTextContent("Verified (3)");
    expect(warningsBtn).toHaveTextContent("Warnings (1)");
    expect(screen.queryByTestId("report-table-filter-flagged")).toBeNull();

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "false");
    expect(warningsBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("mounts All, Verified, Warnings, and Flagged in deterministic order when all validation tones are present", () => {
    render(
      <ReportTable
        reports={[
          makeReport({ id: 41, validation_status: "passed" }),
          makeReport({ id: 42, validation_status: "verified" }),
          makeReport({ id: 43, validation_status: "passed_with_warnings" }),
          makeReport({ id: 44, validation_status: "needs_review" }),
          makeReport({ id: 45, validation_status: "failed" }),
          makeReport({ id: 46, validation_status: "pending" }),
        ]}
      />,
    );

    const group = screen.getByTestId("report-table-validation-filter");
    const buttons = Array.from(group.querySelectorAll("button"));
    expect(buttons.map((btn) => btn.getAttribute("data-testid"))).toEqual([
      "report-table-filter-all",
      "report-table-filter-verified",
      "report-table-filter-warnings",
      "report-table-filter-flagged",
    ]);

    expect(screen.getByTestId("report-table-filter-all")).toHaveTextContent(
      "All (6)",
    );
    expect(screen.getByTestId("report-table-filter-verified")).toHaveTextContent(
      "Verified (2)",
    );
    expect(screen.getByTestId("report-table-filter-warnings")).toHaveTextContent(
      "Warnings (2)",
    );
    expect(screen.getByTestId("report-table-filter-flagged")).toHaveTextContent(
      "Flagged (1)",
    );
  });

  it("shows All and Warnings when all multi-row reports are warnings, and hides filter on single row, all-passed, or all-pending datasets", () => {
    const { rerender } = render(
      <ReportTable
        reports={[
          makeReport({ id: 51, validation_status: "passed_with_warnings" }),
          makeReport({ id: 52, validation_status: "warning" }),
        ]}
      />,
    );

    expect(screen.getByTestId("report-table-filter-all")).toHaveTextContent(
      "All (2)",
    );
    expect(screen.getByTestId("report-table-filter-warnings")).toHaveTextContent(
      "Warnings (2)",
    );
    expect(screen.queryByTestId("report-table-filter-verified")).toBeNull();
    expect(screen.queryByTestId("report-table-filter-flagged")).toBeNull();

    // Single warning row hides filter and search
    rerender(
      <ReportTable
        reports={[
          makeReport({ id: 53, validation_status: "passed_with_warnings" }),
        ]}
      />,
    );
    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();
    expect(screen.queryByTestId("report-table-search-input")).toBeNull();

    // All passed rows hide validation filter
    rerender(
      <ReportTable
        reports={[
          makeReport({ id: 54, validation_status: "passed" }),
          makeReport({ id: 55, validation_status: "verified" }),
        ]}
      />,
    );
    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();

    // All pending/slate rows hide validation filter
    rerender(
      <ReportTable
        reports={[
          makeReport({ id: 56, validation_status: "pending" }),
          makeReport({ id: 57, validation_status: "unknown" }),
        ]}
      />,
    );
    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();
  });

  it("clicking Warnings (1) filters BOTH desktop rows and mobile cards strictly to warnings, updates count, plays tick, and sets brushed-gold active classes", () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 61,
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-14T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 62,
            sector_name: "US Cloud",
            created_at: "2026-05-13T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 63,
            sector_name: "HK China Tech",
            created_at: "2026-05-12T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 64,
            sector_name: "Energy & Utilities",
            created_at: "2026-05-11T10:00:00Z",
            validation_status: "passed_with_warnings",
          }),
        ]}
      />,
    );

    const allBtn = screen.getByTestId("report-table-filter-all");
    const verifiedBtn = screen.getByTestId("report-table-filter-verified");
    const warningsBtn = screen.getByTestId("report-table-filter-warnings");
    const count = screen.getByTestId("report-table-count");

    expect(count).toHaveTextContent("4 reports");
    expect(getDesktopRowIds()).toEqual([
      "report-row-61",
      "report-row-62",
      "report-row-63",
      "report-row-64",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-61",
      "report-card-62",
      "report-card-63",
      "report-card-64",
    ]);

    // Click Warnings (1)
    fireEvent.click(warningsBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");
    expect(warningsBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "false");

    // Exact brushed-gold active pill classes
    expect(warningsBtn.className).toContain("border-[var(--al-gold)]");
    expect(warningsBtn.className).toContain("bg-[#fef9eb]");
    expect(warningsBtn.className).toContain("text-[#7c5a00]");
    expect(warningsBtn.className).toContain("dark:bg-[#241d0c]");
    expect(warningsBtn.className).toContain("dark:text-[#f5d57a]");
    expect(allBtn.className).not.toContain("bg-[#fef9eb]");

    expect(count).toHaveTextContent("Showing 1 of 4");
    expect(getDesktopRowIds()).toEqual(["report-row-64"]);
    expect(getMobileCardIds()).toEqual(["report-card-64"]);

    // Click Verified (3) -> strictly excludes passed_with_warnings
    fireEvent.click(verifiedBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(2);
    expect(count).toHaveTextContent("Showing 3 of 4");
    expect(getDesktopRowIds()).toEqual([
      "report-row-61",
      "report-row-62",
      "report-row-63",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-61",
      "report-card-62",
      "report-card-63",
    ]);

    // Click All (4) -> restores full list
    fireEvent.click(allBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(3);
    expect(count).toHaveTextContent("4 reports");
    expect(getDesktopRowIds()).toHaveLength(4);
    expect(getMobileCardIds()).toHaveLength(4);
  });

  it("clicking Warnings clears active Copied feedback and cancels pending reset timer", async () => {
    render(
      <ReportTable
        reports={[
          makeReport({ id: 71, validation_status: "passed" }),
          makeReport({ id: 72, validation_status: "passed_with_warnings" }),
        ]}
      />,
    );

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.className).toContain("bg-emerald-600");

    clearTimeoutSpy.mockClear();
    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));

    expect(copyBtn).toHaveTextContent("Copy Table");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
    expect(clearTimeoutSpy).toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(copyBtn).toHaveTextContent("Copy Table");
    clearTimeoutSpy.mockRestore();
  });

  it("syncs Copy Table Markdown strictly to warning rows in the active sort order", async () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 81,
        sector_name: "AI & Semiconductors",
        created_at: "2026-05-15T10:00:00Z",
        confidence_score: 0.96,
        validation_status: "passed",
        news_used: 35,
      }),
      makeReport({
        id: 82,
        sector_name: "Energy & Utilities",
        created_at: "2026-05-14T10:00:00Z",
        confidence_score: 0.64,
        validation_status: "passed_with_warnings",
        news_used: 12,
      }),
      makeReport({
        id: 83,
        sector_name: "Healthcare & Biotech",
        created_at: "2026-05-12T10:00:00Z",
        confidence_score: 0.87,
        validation_status: "warning",
        news_used: 27,
      }),
      makeReport({
        id: 84,
        sector_name: "Legacy Coal",
        created_at: "2026-05-13T10:00:00Z",
        confidence_score: 0.41,
        validation_status: "failed",
        news_used: 5,
      }),
    ];

    render(<ReportTable reports={reports} />);

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    fireEvent.click(screen.getByTestId("report-table-sort-confidence"));

    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-83", "report-row-82"]);

    await act(async () => {
      fireEvent.click(screen.getByTestId("report-table-copy-btn"));
      await Promise.resolve();
    });

    const expectedMd = buildReportTableMarkdown(
      sortReportSummaries(
        filterReportSummaries(reports, { validation: "warnings" }),
        "confidence",
      ),
    );
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(expectedMd);
    expect(expectedMd).toContain("Healthcare & Biotech");
    expect(expectedMd).toContain("Energy & Utilities");
    expect(expectedMd).not.toContain("AI & Semiconductors");
    expect(expectedMd).not.toContain("Legacy Coal");
  });

  it("combines Warnings filter with sector search input and preserves active Warnings pill when clearing search", () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 91,
            sector_id: "ai_semiconductors",
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-14T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 92,
            sector_id: "hk_china_tech",
            sector_name: "HK China Tech",
            created_at: "2026-05-13T10:00:00Z",
            validation_status: "passed_with_warnings",
          }),
          makeReport({
            id: 93,
            sector_id: "us_energy",
            sector_name: "US Energy",
            created_at: "2026-05-12T10:00:00Z",
            validation_status: "needs_review",
          }),
          makeReport({
            id: 94,
            sector_id: "hk_china_banks",
            sector_name: "HK China Banks",
            created_at: "2026-05-11T10:00:00Z",
            validation_status: "passed",
          }),
        ]}
      />,
    );

    const warningsBtn = screen.getByTestId("report-table-filter-warnings");
    const searchInput = screen.getByTestId("report-table-search-input");
    const count = screen.getByTestId("report-table-count");

    fireEvent.click(warningsBtn);
    expect(count).toHaveTextContent("Showing 2 of 4");
    expect(getDesktopRowIds()).toEqual(["report-row-92", "report-row-93"]);

    // Narrow warnings with sector search "hk_china"
    fireEvent.change(searchInput, { target: { value: "hk_china" } });
    expect(count).toHaveTextContent("Showing 1 of 4");
    expect(getDesktopRowIds()).toEqual(["report-row-92"]);
    expect(getMobileCardIds()).toEqual(["report-card-92"]);

    // Clearing search keeps Warnings (2) active
    fireEvent.click(screen.getByTestId("report-table-search-clear"));
    expect(searchInput).toHaveValue("");
    expect(warningsBtn).toHaveAttribute("aria-pressed", "true");
    expect(count).toHaveTextContent("Showing 2 of 4");
    expect(getDesktopRowIds()).toEqual(["report-row-92", "report-row-93"]);
    expect(getMobileCardIds()).toEqual(["report-card-92", "report-card-93"]);
  });

  it("renders empty-filter state and disables Copy Table when Warnings + search yield 0 matches, and Reset filters restores full table", async () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 101,
            sector_id: "ai_semiconductors",
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-14T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 102,
            sector_id: "us_energy",
            sector_name: "US Energy",
            created_at: "2026-05-13T10:00:00Z",
            validation_status: "passed_with_warnings",
          }),
          makeReport({
            id: 103,
            sector_id: "hk_china_tech",
            sector_name: "HK China Tech",
            created_at: "2026-05-12T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 104,
            sector_id: "us_healthcare",
            sector_name: "Healthcare",
            created_at: "2026-05-11T10:00:00Z",
            validation_status: "failed",
          }),
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "semiconductors" },
    });

    const emptyBox = screen.getByTestId("report-table-empty-filter");
    expect(emptyBox).toBeInTheDocument();
    expect(emptyBox.className).toContain("bg-white");
    expect(emptyBox.className).toContain("dark:bg-[#161e2e]");
    expect(emptyBox).toHaveTextContent(
      'No sector reports match "semiconductors".',
    );
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 0 of 4",
    );
    expect(getDesktopRowIds()).toEqual([]);
    expect(getMobileCardIds()).toEqual([]);

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    expect(copyBtn).toBeDisabled();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(tearSheet.copyTextToClipboard).not.toHaveBeenCalled();

    // Reset filters restores All (4), clears search, re-enables Copy Table, and plays tick
    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(screen.getByTestId("report-table-reset-filter-btn"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("report-table-empty-filter")).toBeNull();
    expect(screen.getByTestId("report-table-search-input")).toHaveValue("");
    expect(screen.getByTestId("report-table-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("report-table-filter-warnings")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "4 reports",
    );
    expect(copyBtn).not.toBeDisabled();
    expect(getDesktopRowIds()).toEqual([
      "report-row-101",
      "report-row-102",
      "report-row-103",
      "report-row-104",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-101",
      "report-card-102",
      "report-card-103",
      "report-card-104",
    ]);
  });

  it("auto-falls back to All when reports prop removes warning rows while other mixed statuses remain", () => {
    const { rerender } = render(
      <ReportTable
        reports={[
          makeReport({
            id: 111,
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-14T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 112,
            sector_name: "Energy",
            created_at: "2026-05-13T10:00:00Z",
            validation_status: "passed_with_warnings",
          }),
          makeReport({
            id: 113,
            sector_name: "Banks",
            created_at: "2026-05-12T10:00:00Z",
            validation_status: "failed",
          }),
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 1 of 3",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-112"]);

    // Warning row drops out while passed + failed remain
    rerender(
      <ReportTable
        reports={[
          makeReport({
            id: 111,
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-14T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 113,
            sector_name: "Banks",
            created_at: "2026-05-12T10:00:00Z",
            validation_status: "failed",
          }),
        ]}
      />,
    );

    expect(screen.queryByTestId("report-table-filter-warnings")).toBeNull();
    expect(screen.getByTestId("report-table-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByTestId("report-table-empty-filter")).toBeNull();
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "2 reports",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-111", "report-row-113"]);
    expect(getMobileCardIds()).toEqual(["report-card-111", "report-card-113"]);
  });

  it("auto-falls back to All and hides validation filter cleanly when reports prop becomes all-verified", () => {
    const { rerender } = render(
      <ReportTable
        reports={[
          makeReport({
            id: 121,
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-14T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 122,
            sector_name: "Energy",
            created_at: "2026-05-13T10:00:00Z",
            validation_status: "passed_with_warnings",
          }),
          makeReport({
            id: 123,
            sector_name: "Cloud",
            created_at: "2026-05-12T10:00:00Z",
            validation_status: "verified",
          }),
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    expect(getDesktopRowIds()).toEqual(["report-row-122"]);

    // Warning report is re-validated to passed -> all rows now verified
    rerender(
      <ReportTable
        reports={[
          makeReport({
            id: 121,
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-14T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 122,
            sector_name: "Energy",
            created_at: "2026-05-13T10:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 123,
            sector_name: "Cloud",
            created_at: "2026-05-12T10:00:00Z",
            validation_status: "verified",
          }),
        ]}
      />,
    );

    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();
    expect(screen.queryByTestId("report-table-empty-filter")).toBeNull();
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "3 reports",
    );
    expect(getDesktopRowIds()).toEqual([
      "report-row-121",
      "report-row-122",
      "report-row-123",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-121",
      "report-card-122",
      "report-card-123",
    ]);
  });

  it("enforces static source and DOM guards for zero .al-glass, zero backdrop-blur, zero .al-chip-btn, zero duplicate checkmarks, mobile-safe flex-wrap, and zero setState in useEffect", async () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/ReportTable.tsx"),
      "utf8",
    );

    expect(source).not.toContain("al-glass");
    expect(source).not.toContain("backdrop-blur");
    expect(source).not.toContain("al-chip-btn");
    expect(source).not.toMatch(/[A-Z]:\\Users\\/i);

    const effectMatches =
      source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectMatches) {
      expect(block).not.toMatch(
        /\bset(ValidationFilter|SearchQuery|SortBy|CopiedTable)\s*\(/,
      );
    }

    const { container } = render(
      <ReportTable
        reports={[
          makeReport({ id: 131, validation_status: "passed" }),
          makeReport({ id: 132, validation_status: "passed_with_warnings" }),
          makeReport({ id: 133, validation_status: "failed" }),
        ]}
      />,
    );

    const toolbar = screen.getByTestId("report-table-toolbar");
    expect(toolbar.className).toContain("min-w-0");
    expect(toolbar.className).toContain("max-w-full");
    expect(toolbar.className).toContain("flex-wrap");

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("report-table-copy-btn"));
      await Promise.resolve();
    });

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-chip-btn")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.innerHTML).not.toContain("al-chip-btn");
    expect(container.textContent).not.toContain("✓✓");
  });
});
