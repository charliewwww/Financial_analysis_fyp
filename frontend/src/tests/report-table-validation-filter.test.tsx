/**
 * Track 172B (158th Vitest Suite) — Unit & component tests for `ReportTable`
 * Live Sector Search & Conditional Validation Status Filter:
 * - Pure deterministic helper `filterReportSummaries` (`all`, `verified`, `flagged`,
 *   case-insensitive multi-token query across `sector_name`, `sector_id`, `validation_status`,
 *   combined filtering, non-mutation, and composition before `sortReportSummaries`)
 * - Conditional toolbar search (`report-table-search-input` + `report-table-search-clear`)
 *   and validation status pills (`report-table-validation-filter`, `All`, `Verified`, `Flagged`)
 * - High-contrast brushed-gold active pill styling, synchronized desktop (`report-row-*`)
 *   & mobile (`report-card-*`) filtering, `playDeskSound("tick")`, `Copied` feedback reset
 * - Synchronized `report-table-count` (`Showing X of Y` vs `N report(s)`), filtered+sorted
 *   `Copy Table` Markdown export + disabled state on 0 matches
 * - Crisp solid-surface `report-table-empty-filter` + 1-click `report-table-reset-filter-btn`
 * - Derived `effectiveValidationFilter` auto-fallback (zero `setState` in `useEffect`)
 * - Static source + rendered DOM craft guard (zero `.al-glass`, zero `backdrop-blur`)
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
  type FilterReportSummariesOptions,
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
    id: 100,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-05-01T12:00:00Z",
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

describe("Track 172B — filterReportSummaries pure helper", () => {
  it("returns a non-mutating shallow copy of all reports when options are omitted or validation is all with blank query", () => {
    const input: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "passed" }),
      makeReport({ id: 2, validation_status: "failed" }),
      makeReport({ id: 3, validation_status: null }),
    ];
    const snapshotIds = input.map((r) => r.id);

    const unfilteredDefault = filterReportSummaries(input);
    const unfilteredExplicit = filterReportSummaries(input, {
      validation: "all",
      query: "   \t  ",
    });

    expect(unfilteredDefault.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(unfilteredDefault).not.toBe(input);
    expect(unfilteredExplicit.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(unfilteredExplicit).not.toBe(input);
    expect(input.map((r) => r.id)).toEqual(snapshotIds);
  });

  it("filters verified strictly to emerald validation tones (passed/verified) and excludes failed, pending, unverified, and null", () => {
    const reports: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "passed" }),
      makeReport({ id: 2, validation_status: "verified" }),
      makeReport({ id: 3, validation_status: "PASSED (strict)" }),
      makeReport({ id: 4, validation_status: "pass" }),
      makeReport({ id: 5, validation_status: "failed" }),
      makeReport({ id: 6, validation_status: "pending" }),
      makeReport({ id: 7, validation_status: "unverified" }),
      makeReport({ id: 8, validation_status: null }),
    ];

    const opts: FilterReportSummariesOptions = { validation: "verified" };
    const result = filterReportSummaries(reports, opts);

    expect(result.map((r) => r.id)).toEqual([1, 2, 3, 4]);
  });

  it("filters flagged strictly to rose validation tones (failed/fail) and excludes passed, verified, pending, and null", () => {
    const reports: ReportSummary[] = [
      makeReport({ id: 1, validation_status: "failed" }),
      makeReport({ id: 2, validation_status: "fail" }),
      makeReport({ id: 3, validation_status: "FAILED audit" }),
      makeReport({ id: 4, validation_status: "passed" }),
      makeReport({ id: 5, validation_status: "verified" }),
      makeReport({ id: 6, validation_status: "pending" }),
      makeReport({ id: 7, validation_status: null }),
    ];

    const filter: ReportValidationFilter = "flagged";
    const result = filterReportSummaries(reports, { validation: filter });

    expect(result.map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it("matches single-term query case-insensitively across sector_name, sector_id, and validation_status", () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_id: "ai_semiconductors",
        sector_name: "AI & Semiconductors",
        validation_status: "passed",
      }),
      makeReport({
        id: 2,
        sector_id: "hk_china_tech",
        sector_name: "Hang Seng Tech",
        validation_status: "failed",
      }),
      makeReport({
        id: 3,
        sector_id: "us_energy",
        sector_name: "Energy & Utilities",
        validation_status: "pending",
      }),
      makeReport({
        id: 4,
        sector_id: "biotech",
        sector_name: "Healthcare & Biotech",
        validation_status: null,
      }),
    ];

    // Match by sector_name
    expect(
      filterReportSummaries(reports, { query: "SEMICON" }).map((r) => r.id),
    ).toEqual([1]);
    // Match by sector_id
    expect(
      filterReportSummaries(reports, { query: "hk_china" }).map((r) => r.id),
    ).toEqual([2]);
    // Match by validation_status
    expect(
      filterReportSummaries(reports, { query: "PENDING" }).map((r) => r.id),
    ).toEqual([3]);
    // Safely handles null validation_status
    expect(
      filterReportSummaries(reports, { query: "biotech" }).map((r) => r.id),
    ).toEqual([4]);
  });

  it("requires all whitespace-separated query tokens to match across sector_name, sector_id, and validation_status", () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_id: "ai_semiconductors",
        sector_name: "AI & Semiconductors",
        validation_status: "passed",
      }),
      makeReport({
        id: 2,
        sector_id: "hk_china_tech",
        sector_name: "HK China Tech",
        validation_status: "failed",
      }),
      makeReport({
        id: 3,
        sector_id: "us_cloud_tech",
        sector_name: "US Cloud Tech",
        validation_status: "passed",
      }),
    ];

    // Cross-field multi-token query: sector_name + validation_status
    expect(
      filterReportSummaries(reports, { query: "  tech   PASSED " }).map(
        (r) => r.id,
      ),
    ).toEqual([3]);

    // sector_id + validation_status
    expect(
      filterReportSummaries(reports, { query: "hk_china failed" }).map(
        (r) => r.id,
      ),
    ).toEqual([2]);

    // Conflicting tokens return empty array
    expect(
      filterReportSummaries(reports, { query: "semiconductors failed" }),
    ).toEqual([]);
  });

  it("combines validation filter and multi-token query deterministically without mutating input", () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_id: "us_tech_ai",
        sector_name: "US AI Tech",
        validation_status: "passed",
      }),
      makeReport({
        id: 2,
        sector_id: "hk_tech_ai",
        sector_name: "HK AI Tech",
        validation_status: "failed",
      }),
      makeReport({
        id: 3,
        sector_id: "eu_tech_cloud",
        sector_name: "EU Cloud Tech",
        validation_status: "verified",
      }),
      makeReport({
        id: 4,
        sector_id: "us_energy",
        sector_name: "US Energy",
        validation_status: "failed",
      }),
    ];
    const originalIds = reports.map((r) => r.id);

    const verifiedAi = filterReportSummaries(reports, {
      validation: "verified",
      query: "ai tech",
    });
    const flaggedTech = filterReportSummaries(reports, {
      validation: "flagged",
      query: "hk tech",
    });

    expect(verifiedAi.map((r) => r.id)).toEqual([1]);
    expect(flaggedTech.map((r) => r.id)).toEqual([2]);
    expect(reports.map((r) => r.id)).toEqual(originalIds);
  });

  it("composes cleanly before sortReportSummaries across newest, confidence, and news modes", () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_name: "US Tech Core",
        created_at: "2026-05-03T10:00:00Z",
        confidence_score: 0.65,
        validation_status: "passed",
        news_used: 9,
      }),
      makeReport({
        id: 2,
        sector_name: "HK Tech Leaders",
        created_at: "2026-05-01T10:00:00Z",
        confidence_score: 0.92,
        validation_status: "verified",
        news_used: 28,
      }),
      makeReport({
        id: 3,
        sector_name: "Flagged Tech",
        created_at: "2026-05-04T10:00:00Z",
        confidence_score: 0.99,
        validation_status: "failed",
        news_used: 50,
      }),
    ];

    const filtered = filterReportSummaries(reports, {
      validation: "verified",
      query: "tech",
    });

    expect(sortReportSummaries(filtered, "newest").map((r) => r.id)).toEqual([
      1, 2,
    ]);
    expect(
      sortReportSummaries(filtered, "confidence").map((r) => r.id),
    ).toEqual([2, 1]);
    expect(sortReportSummaries(filtered, "news").map((r) => r.id)).toEqual([
      2, 1,
    ]);
  });
});

describe("Track 172B — ReportTable live search & conditional validation filter UI", () => {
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

  it("hides search input and validation pills on a 1-row table while preserving singular count badge", () => {
    const { rerender } = render(
      <ReportTable
        reports={[makeReport({ id: 1, validation_status: "passed" })]}
      />,
    );

    expect(screen.queryByTestId("report-table-search-input")).toBeNull();
    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "1 report",
    );

    // Even a single flagged row hides both search and validation filter pills
    rerender(
      <ReportTable
        reports={[makeReport({ id: 2, validation_status: "failed" })]}
      />,
    );
    expect(screen.queryByTestId("report-table-search-input")).toBeNull();
    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "1 report",
    );
  });

  it("shows search input but hides validation filter pills when all rows share verified or non-flagged neutral status", () => {
    const { rerender } = render(
      <ReportTable
        reports={[
          makeReport({ id: 1, sector_name: "AI", validation_status: "passed" }),
          makeReport({
            id: 2,
            sector_name: "Energy",
            validation_status: "verified",
          }),
          makeReport({
            id: 3,
            sector_name: "Banks",
            validation_status: "passed",
          }),
        ]}
      />,
    );

    const searchInput = screen.getByTestId("report-table-search-input");
    expect(searchInput).toHaveAttribute("aria-label", "Filter sector reports");
    expect(searchInput).toHaveAttribute(
      "placeholder",
      "Filter sector or status…",
    );
    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "3 reports",
    );

    // All neutral / non-flagged rows (verifiedCount = 0, flaggedCount = 0)
    rerender(
      <ReportTable
        reports={[
          makeReport({
            id: 4,
            sector_name: "Utilities",
            validation_status: "pending",
          }),
          makeReport({
            id: 5,
            sector_name: "Materials",
            validation_status: null,
          }),
        ]}
      />,
    );

    expect(screen.getByTestId("report-table-search-input")).toBeInTheDocument();
    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "2 reports",
    );
  });

  it("renders validation filter pills with exact counts, brushed-gold active styling, and omits zero-count buckets", () => {
    const { rerender } = render(
      <ReportTable
        reports={[
          makeReport({ id: 1, validation_status: "passed" }),
          makeReport({ id: 2, validation_status: "verified" }),
          makeReport({ id: 3, validation_status: "failed" }),
          makeReport({ id: 4, validation_status: "pending" }),
        ]}
      />,
    );

    const group = screen.getByTestId("report-table-validation-filter");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute(
      "aria-label",
      "Filter reports by validation status",
    );

    const allBtn = screen.getByTestId("report-table-filter-all");
    const verifiedBtn = screen.getByTestId("report-table-filter-verified");
    const flaggedBtn = screen.getByTestId("report-table-filter-flagged");

    expect(allBtn).toHaveTextContent("All (4)");
    expect(verifiedBtn).toHaveTextContent("Verified (2)");
    expect(flaggedBtn).toHaveTextContent("Flagged (1)");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "false");
    expect(flaggedBtn).toHaveAttribute("aria-pressed", "false");

    // Brushed-gold active styling on All by default
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");
    expect(verifiedBtn.className).not.toContain("bg-[#fef9eb]");

    // Mixed verified + pending (flaggedCount = 0) omits Flagged pill
    rerender(
      <ReportTable
        reports={[
          makeReport({ id: 10, validation_status: "passed" }),
          makeReport({ id: 11, validation_status: "pending" }),
        ]}
      />,
    );
    expect(screen.getByTestId("report-table-filter-all")).toHaveTextContent(
      "All (2)",
    );
    expect(
      screen.getByTestId("report-table-filter-verified"),
    ).toHaveTextContent("Verified (1)");
    expect(screen.queryByTestId("report-table-filter-flagged")).toBeNull();

    // Flagged-only rows (verifiedCount = 0, flaggedCount = 2) renders All + Flagged, omits Verified
    rerender(
      <ReportTable
        reports={[
          makeReport({ id: 20, validation_status: "failed" }),
          makeReport({ id: 21, validation_status: "fail" }),
        ]}
      />,
    );
    expect(screen.getByTestId("report-table-filter-all")).toHaveTextContent(
      "All (2)",
    );
    expect(screen.queryByTestId("report-table-filter-verified")).toBeNull();
    expect(screen.getByTestId("report-table-filter-flagged")).toHaveTextContent(
      "Flagged (2)",
    );
  });

  it("clicking Verified, Flagged, and All filters both desktop table rows and mobile cards, updates count readout, and plays tick audio", () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 1,
            sector_name: "AI Chips",
            created_at: "2026-05-04T00:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 2,
            sector_name: "HK Tech",
            created_at: "2026-05-03T00:00:00Z",
            validation_status: "verified",
          }),
          makeReport({
            id: 3,
            sector_name: "Legacy Oil",
            created_at: "2026-05-02T00:00:00Z",
            validation_status: "failed",
          }),
          makeReport({
            id: 4,
            sector_name: "Utilities",
            created_at: "2026-05-01T00:00:00Z",
            validation_status: "pending",
          }),
        ]}
      />,
    );

    const allBtn = screen.getByTestId("report-table-filter-all");
    const verifiedBtn = screen.getByTestId("report-table-filter-verified");
    const flaggedBtn = screen.getByTestId("report-table-filter-flagged");
    const count = screen.getByTestId("report-table-count");

    expect(count).toHaveTextContent("4 reports");
    expect(getDesktopRowIds()).toEqual([
      "report-row-1",
      "report-row-2",
      "report-row-3",
      "report-row-4",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-1",
      "report-card-2",
      "report-card-3",
      "report-card-4",
    ]);

    // Click Verified -> keeps ids 1, 2
    fireEvent.click(verifiedBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "true");
    expect(verifiedBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(count).toHaveTextContent("Showing 2 of 4");
    expect(getDesktopRowIds()).toEqual(["report-row-1", "report-row-2"]);
    expect(getMobileCardIds()).toEqual(["report-card-1", "report-card-2"]);

    // Click Flagged -> keeps id 3
    fireEvent.click(flaggedBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(2);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");
    expect(flaggedBtn).toHaveAttribute("aria-pressed", "true");
    expect(flaggedBtn.className).toContain("border-[var(--al-gold)]");
    expect(flaggedBtn.className).toContain("bg-[#fef9eb]");
    expect(flaggedBtn.className).toContain("text-[#7c5a00]");
    expect(count).toHaveTextContent("Showing 1 of 4");
    expect(getDesktopRowIds()).toEqual(["report-row-3"]);
    expect(getMobileCardIds()).toEqual(["report-card-3"]);

    // Click All -> restores all 4
    fireEvent.click(allBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(3);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(count).toHaveTextContent("4 reports");
    expect(getDesktopRowIds()).toEqual([
      "report-row-1",
      "report-row-2",
      "report-row-3",
      "report-row-4",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-1",
      "report-card-2",
      "report-card-3",
      "report-card-4",
    ]);
  });

  it("clicking a validation filter pill clears active Copied feedback and cancels pending reset timer", async () => {
    render(
      <ReportTable
        reports={[
          makeReport({ id: 1, validation_status: "passed" }),
          makeReport({ id: 2, validation_status: "failed" }),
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

    clearTimeoutSpy.mockClear();
    fireEvent.click(screen.getByTestId("report-table-filter-verified"));

    expect(copyBtn).toHaveTextContent("Copy Table");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // Advancing timer past 2000ms stays cleanly on Copy Table with no error
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(copyBtn).toHaveTextContent("Copy Table");
    clearTimeoutSpy.mockRestore();
  });

  it("typing in report-table-search-input filters desktop and mobile rows live, updates count to Showing X of Y, and reveals 1-click clear button", () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 1,
            sector_id: "ai_semiconductors",
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-03T00:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 2,
            sector_id: "hk_china_tech",
            sector_name: "Hang Seng Tech",
            created_at: "2026-05-02T00:00:00Z",
            validation_status: "failed",
          }),
          makeReport({
            id: 3,
            sector_id: "us_energy",
            sector_name: "Energy & Oil",
            created_at: "2026-05-01T00:00:00Z",
            validation_status: "passed",
          }),
        ]}
      />,
    );

    const searchInput = screen.getByTestId("report-table-search-input");
    const count = screen.getByTestId("report-table-count");

    expect(screen.queryByTestId("report-table-search-clear")).toBeNull();
    expect(count).toHaveTextContent("3 reports");

    // Multi-token search across sector_id and validation_status
    fireEvent.change(searchInput, { target: { value: "hk_china fail" } });

    expect(screen.getByTestId("report-table-search-clear")).toBeInTheDocument();
    expect(count).toHaveTextContent("Showing 1 of 3");
    expect(getDesktopRowIds()).toEqual(["report-row-2"]);
    expect(getMobileCardIds()).toEqual(["report-card-2"]);

    // Clear button restores full list and hides itself
    fireEvent.click(screen.getByTestId("report-table-search-clear"));

    expect(searchInput).toHaveValue("");
    expect(screen.queryByTestId("report-table-search-clear")).toBeNull();
    expect(count).toHaveTextContent("3 reports");
    expect(getDesktopRowIds()).toEqual([
      "report-row-1",
      "report-row-2",
      "report-row-3",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-1",
      "report-card-2",
      "report-card-3",
    ]);
  });

  it("syncs Copy Table Markdown export strictly to active validation filter, search query, and active sort order", async () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_id: "us_tech_low",
        sector_name: "US Tech Core",
        created_at: "2026-05-04T00:00:00Z",
        confidence_score: 0.61,
        validation_status: "passed",
        news_used: 7,
      }),
      makeReport({
        id: 2,
        sector_id: "hk_tech_high",
        sector_name: "HK Tech Leaders",
        created_at: "2026-05-01T00:00:00Z",
        confidence_score: 0.93,
        validation_status: "verified",
        news_used: 24,
      }),
      makeReport({
        id: 3,
        sector_id: "flagged_tech",
        sector_name: "Flagged Tech",
        created_at: "2026-05-05T00:00:00Z",
        confidence_score: 0.99,
        validation_status: "failed",
        news_used: 40,
      }),
      makeReport({
        id: 4,
        sector_id: "us_energy",
        sector_name: "US Energy",
        created_at: "2026-05-03T00:00:00Z",
        confidence_score: 0.88,
        validation_status: "passed",
        news_used: 15,
      }),
    ];

    render(<ReportTable reports={reports} />);

    // Filter to Verified + search "tech" + sort by Confidence
    fireEvent.click(screen.getByTestId("report-table-filter-verified"));
    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "tech" },
    });
    fireEvent.click(screen.getByTestId("report-table-sort-confidence"));

    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-2", "report-row-1"]);

    await act(async () => {
      fireEvent.click(screen.getByTestId("report-table-copy-btn"));
      await Promise.resolve();
    });

    const expectedMd = buildReportTableMarkdown(
      sortReportSummaries(
        filterReportSummaries(reports, {
          validation: "verified",
          query: "tech",
        }),
        "confidence",
      ),
    );
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(expectedMd);
    expect(expectedMd).toContain("HK Tech Leaders");
    expect(expectedMd).toContain("US Tech Core");
    expect(expectedMd).not.toContain("Flagged Tech");
    expect(expectedMd).not.toContain("US Energy");
  });

  it("renders crisp solid-surface empty-filter state and disables Copy Table on 0 matches, and Reset filters restores all rows", async () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 1,
            sector_name: "AI & Semiconductors",
            created_at: "2026-05-03T00:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 2,
            sector_name: "HK China Tech",
            created_at: "2026-05-02T00:00:00Z",
            validation_status: "failed",
          }),
          makeReport({
            id: 3,
            sector_name: "US Energy",
            created_at: "2026-05-01T00:00:00Z",
            validation_status: "pending",
          }),
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("report-table-filter-flagged"));
    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "quantum_unicorn" },
    });

    const emptyBox = screen.getByTestId("report-table-empty-filter");
    expect(emptyBox).toBeInTheDocument();
    expect(emptyBox.className).toContain("bg-white");
    expect(emptyBox.className).toContain("dark:bg-[#161e2e]");
    expect(emptyBox.className).not.toContain("al-glass");
    expect(emptyBox.className).not.toContain("backdrop-blur");

    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 0 of 3",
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

    // Clicking Reset filters restores validation filter, search query, rows, and Copy Table
    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(screen.getByTestId("report-table-reset-filter-btn"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("report-table-empty-filter")).toBeNull();
    expect(screen.getByTestId("report-table-search-input")).toHaveValue("");
    expect(screen.getByTestId("report-table-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "3 reports",
    );
    expect(copyBtn).not.toBeDisabled();
    expect(getDesktopRowIds()).toEqual([
      "report-row-1",
      "report-row-2",
      "report-row-3",
    ]);
    expect(getMobileCardIds()).toEqual([
      "report-card-1",
      "report-card-2",
      "report-card-3",
    ]);
  });

  it("auto-falls back to all when reports prop drops flagged rows (both with remaining mixed statuses and all-verified)", () => {
    const { rerender } = render(
      <ReportTable
        reports={[
          makeReport({
            id: 1,
            sector_name: "AI",
            created_at: "2026-05-03T00:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 2,
            sector_name: "Energy",
            created_at: "2026-05-02T00:00:00Z",
            validation_status: "failed",
          }),
          makeReport({
            id: 3,
            sector_name: "Banks",
            created_at: "2026-05-01T00:00:00Z",
            validation_status: "pending",
          }),
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("report-table-filter-flagged"));
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 1 of 3",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-2"]);

    // Case 1: Flagged row disappears while passed + pending remain (pills still visible)
    rerender(
      <ReportTable
        reports={[
          makeReport({
            id: 1,
            sector_name: "AI",
            created_at: "2026-05-03T00:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 3,
            sector_name: "Banks",
            created_at: "2026-05-01T00:00:00Z",
            validation_status: "pending",
          }),
        ]}
      />,
    );

    expect(screen.queryByTestId("report-table-filter-flagged")).toBeNull();
    expect(screen.getByTestId("report-table-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "2 reports",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-1", "report-row-3"]);
    expect(getMobileCardIds()).toEqual(["report-card-1", "report-card-3"]);

    // Case 2: All remaining rows become verified (validation filter group hides cleanly)
    rerender(
      <ReportTable
        reports={[
          makeReport({
            id: 1,
            sector_name: "AI",
            created_at: "2026-05-03T00:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 4,
            sector_name: "Cloud",
            created_at: "2026-05-02T00:00:00Z",
            validation_status: "verified",
          }),
        ]}
      />,
    );

    expect(screen.queryByTestId("report-table-validation-filter")).toBeNull();
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "2 reports",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-1", "report-row-4"]);
  });

  it("auto-falls back to all when reports prop drops verified rows while flagged rows remain", () => {
    const { rerender } = render(
      <ReportTable
        reports={[
          makeReport({
            id: 1,
            sector_name: "AI",
            created_at: "2026-05-02T00:00:00Z",
            validation_status: "passed",
          }),
          makeReport({
            id: 2,
            sector_name: "Energy",
            created_at: "2026-05-01T00:00:00Z",
            validation_status: "failed",
          }),
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("report-table-filter-verified"));
    expect(getDesktopRowIds()).toEqual(["report-row-1"]);
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 1 of 2",
    );

    // Rerender without any verified reports
    rerender(
      <ReportTable
        reports={[
          makeReport({
            id: 2,
            sector_name: "Energy",
            created_at: "2026-05-02T00:00:00Z",
            validation_status: "failed",
          }),
          makeReport({
            id: 3,
            sector_name: "Utilities",
            created_at: "2026-05-01T00:00:00Z",
            validation_status: "pending",
          }),
        ]}
      />,
    );

    expect(screen.queryByTestId("report-table-filter-verified")).toBeNull();
    expect(screen.getByTestId("report-table-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "2 reports",
    );
    expect(getDesktopRowIds()).toEqual(["report-row-2", "report-row-3"]);
    expect(getMobileCardIds()).toEqual(["report-card-2", "report-card-3"]);
  });

  it("static source and rendered DOM guard confirms zero .al-glass, zero backdrop-blur, zero .al-chip-btn, zero duplicate checkmarks, and zero setState in useEffect", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/ReportTable.tsx"),
      "utf8",
    );

    expect(source).not.toContain("al-glass");
    expect(source).not.toContain("backdrop-blur");
    expect(source).not.toContain("al-chip-btn");
    expect(source).not.toMatch(/C:\\Users\\/i);

    // Verify useEffect contains zero React state setter invocations
    const effectMatches = source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectMatches) {
      expect(block).not.toMatch(
        /\bset(ValidationFilter|SearchQuery|SortBy|CopiedTable)\s*\(/,
      );
    }

    const { container } = render(
      <ReportTable
        reports={[
          makeReport({ id: 1, sector_name: "AI", validation_status: "passed" }),
          makeReport({
            id: 2,
            sector_name: "Energy",
            validation_status: "failed",
          }),
        ]}
      />,
    );

    const toolbar = screen.getByTestId("report-table-toolbar");
    expect(toolbar.className).toContain("min-w-0");
    expect(toolbar.className).toContain("max-w-full");
    expect(toolbar.className).toContain("flex-wrap");

    // Check both populated filter UI and empty-filter state in rendered DOM
    fireEvent.change(screen.getByTestId("report-table-search-input"), {
      target: { value: "no-match-sector" },
    });
    expect(screen.getByTestId("report-table-empty-filter")).toBeInTheDocument();

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-chip-btn")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.innerHTML).not.toContain("al-chip-btn");
    expect(container.textContent).not.toContain("✓✓");
  });
});
