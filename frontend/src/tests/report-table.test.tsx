/**
 * Track 148B — Unit & component tests for `ReportTable`:
 * - Pure helpers: `normalizeReportConfidencePct`, `sortReportSummaries`, `buildReportTableMarkdown`
 * - Calm-luxury solid opaque desktop table & mobile card stack (`bg-white dark:bg-[#161e2e]`)
 * - Editorial toolbar (`report-table-toolbar`, `print:hidden`, `min-w-0 max-w-full flex-wrap`)
 * - Interactive sort pills (`newest`, `confidence`, `news`) with `aria-pressed`, high-contrast
 *   brushed-gold active pill styling (zero `.al-chip-btn`), `playDeskSound("tick")`, and row order checks
 * - 1-click `Copy Table` (`report-table-copy-btn`, `print:hidden`) copying the currently sorted
 *   Markdown order, playing `tick`, flipping to solid emerald single-SVG `Copied` (zero duplicate `✓`)
 *   for 2000ms, and cleaning up timers on unmount
 * - Sleek 3px confidence micro-bars (`report-confidence-bar-${id}`) & solid validation status pills
 *   (emerald for `passed`/`verified`, rose for `failed`, neutral slate otherwise)
 * - Strict zero `.al-glass`, zero `backdrop-blur`, and zero `.al-chip-btn` DOM + source guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ReportTable,
  buildReportTableMarkdown,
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
    id: 10,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-04-30T12:00:00Z",
    status: "completed",
    confidence_score: 0.84,
    validation_status: "passed",
    news_used: 18,
    ...overrides,
  };
}

describe("Track 148B — ReportTable pure helpers", () => {
  it("normalizeReportConfidencePct normalizes 0..1, 0..10, and 0..100 scales cleanly to integer 0..100", () => {
    expect(normalizeReportConfidencePct(0.84)).toBe(84);
    expect(normalizeReportConfidencePct(8.4)).toBe(84);
    expect(normalizeReportConfidencePct(84)).toBe(84);

    // Exact scale boundaries
    expect(normalizeReportConfidencePct(0)).toBe(0);
    expect(normalizeReportConfidencePct(1)).toBe(100);
    expect(normalizeReportConfidencePct(10)).toBe(100);
    expect(normalizeReportConfidencePct(100)).toBe(100);
    expect(normalizeReportConfidencePct(0.625)).toBe(63);
    expect(normalizeReportConfidencePct(6.25)).toBe(63);
    expect(normalizeReportConfidencePct(62.4)).toBe(62);
  });

  it("normalizeReportConfidencePct returns null for null/undefined/NaN/non-finite and clamps out-of-range inputs", () => {
    expect(normalizeReportConfidencePct(null)).toBeNull();
    expect(normalizeReportConfidencePct(undefined)).toBeNull();
    expect(normalizeReportConfidencePct(Number.NaN)).toBeNull();
    expect(normalizeReportConfidencePct(Number.POSITIVE_INFINITY)).toBeNull();
    expect(normalizeReportConfidencePct(Number.NEGATIVE_INFINITY)).toBeNull();

    // Clamping
    expect(normalizeReportConfidencePct(-0.5)).toBe(0);
    expect(normalizeReportConfidencePct(-25)).toBe(0);
    expect(normalizeReportConfidencePct(125)).toBe(100);
    expect(normalizeReportConfidencePct(999)).toBe(100);
  });

  it("sortReportSummaries sorts by newest (created_at desc, then id desc) without mutating input", () => {
    const input: ReportSummary[] = [
      makeReport({ id: 1, sector_name: "Older", created_at: "2026-04-20T08:00:00Z" }),
      makeReport({ id: 3, sector_name: "Tie Low Id", created_at: "2026-04-30T08:00:00Z" }),
      makeReport({ id: 7, sector_name: "Tie High Id", created_at: "2026-04-30T08:00:00Z" }),
      makeReport({ id: 2, sector_name: "Middle", created_at: "2026-04-25T08:00:00Z" }),
    ];
    const originalIds = input.map((r) => r.id);

    const sorted = sortReportSummaries(input, "newest");

    expect(sorted.map((r) => r.id)).toEqual([7, 3, 2, 1]);
    expect(sorted).not.toBe(input);
    expect(input.map((r) => r.id)).toEqual(originalIds);
  });

  it("sortReportSummaries sorts by confidence desc across mixed scales with 0 before null and nulls strictly last", () => {
    const input: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_name: "Null Older",
        confidence_score: null,
        created_at: "2026-04-20T00:00:00Z",
      }),
      makeReport({
        id: 2,
        sector_name: "Mid Ten Scale",
        confidence_score: 7.5,
        created_at: "2026-04-25T00:00:00Z",
      }),
      makeReport({
        id: 3,
        sector_name: "Zero Score",
        confidence_score: 0,
        created_at: "2026-04-29T00:00:00Z",
      }),
      makeReport({
        id: 4,
        sector_name: "High Unit Scale",
        confidence_score: 0.92,
        created_at: "2026-04-21T00:00:00Z",
      }),
      makeReport({
        id: 5,
        sector_name: "Null Newer",
        confidence_score: null,
        created_at: "2026-04-30T00:00:00Z",
      }),
      makeReport({
        id: 6,
        sector_name: "High Pct Scale",
        confidence_score: 84,
        created_at: "2026-04-22T00:00:00Z",
      }),
    ];
    const originalIds = input.map((r) => r.id);

    const sorted = sortReportSummaries(input, "confidence");

    expect(sorted.map((r) => r.id)).toEqual([4, 6, 2, 3, 5, 1]);
    expect(input.map((r) => r.id)).toEqual(originalIds);
  });

  it("sortReportSummaries sorts by news_used desc with deterministic newest tie-break and zero mutation", () => {
    const input: ReportSummary[] = [
      makeReport({ id: 1, news_used: 8, created_at: "2026-04-29T00:00:00Z" }),
      makeReport({ id: 2, news_used: 24, created_at: "2026-04-21T00:00:00Z" }),
      makeReport({ id: 3, news_used: 24, created_at: "2026-04-28T00:00:00Z" }),
      makeReport({ id: 4, news_used: 0, created_at: "2026-04-30T00:00:00Z" }),
    ];
    const originalIds = input.map((r) => r.id);

    const sorted = sortReportSummaries(input, "news");

    expect(sorted.map((r) => r.id)).toEqual([3, 2, 1, 4]);
    expect(input.map((r) => r.id)).toEqual(originalIds);
  });

  it("buildReportTableMarkdown returns empty string for empty input and escapes pipes in multi-row institutional Markdown", () => {
    expect(buildReportTableMarkdown([])).toBe("");

    const md = buildReportTableMarkdown([
      makeReport({
        id: 11,
        sector_name: "AI | Cloud\nCompute",
        created_at: "2026-04-30T00:00:00Z",
        confidence_score: 0.84,
        validation_status: "verified | audited",
        news_used: 21,
      }),
      makeReport({
        id: 12,
        sector_name: "HK China Tech",
        created_at: "2026-04-28T00:00:00Z",
        confidence_score: null,
        validation_status: null,
        news_used: 6,
      }),
      makeReport({
        id: 13,
        sector_name: "Energy",
        created_at: "2026-04-27T00:00:00Z",
        confidence_score: 72,
        validation_status: "failed",
        news_used: 14,
      }),
    ]);

    const lines = md.split("\n");
    expect(lines[0]).toBe("# MarketPulse Sector Reports Summary");
    expect(lines[1]).toBe("");
    expect(lines[2]).toBe("| Sector | Date | Confidence | Validation | News Used |");
    expect(lines[3]).toBe("| --- | --- | --- | --- | --- |");
    expect(lines[4]).toBe(
      "| AI \\| Cloud Compute | Apr 30, 2026 | 8.4/10 | verified \\| audited | 21 |",
    );
    expect(lines[5]).toBe("| HK China Tech | Apr 28, 2026 | — | — | 6 |");
    expect(lines[6]).toBe("| Energy | Apr 27, 2026 | 7.2/10 | failed | 14 |");
  });
});

describe("Track 148B — ReportTable component UI, sorting, copy, badges & craft guards", () => {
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

  it("renders preserved empty state 'No reports found.' and omits toolbar when reports list is empty", () => {
    render(<ReportTable reports={[]} />);

    expect(screen.getByText("No reports found.")).toBeInTheDocument();
    expect(screen.queryByTestId("report-table-toolbar")).toBeNull();
    expect(screen.queryByTestId("report-table-copy-btn")).toBeNull();
  });

  it("renders populated solid opaque desktop table, mobile cards, and print-hidden mobile-safe toolbar", () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 10,
            sector_name: "AI & Semiconductors",
            created_at: "2026-04-30T00:00:00Z",
            confidence_score: 0.84,
            validation_status: "passed",
            news_used: 19,
          }),
          makeReport({
            id: 11,
            sector_name: "Healthcare",
            created_at: "2026-04-28T00:00:00Z",
            confidence_score: null,
            validation_status: null,
            news_used: 7,
          }),
        ]}
      />,
    );

    const toolbar = screen.getByTestId("report-table-toolbar");
    expect(toolbar.className).toContain("print:hidden");
    expect(toolbar.className).toContain("min-w-0");
    expect(toolbar.className).toContain("max-w-full");
    expect(toolbar.className).toContain("flex-wrap");
    expect(toolbar).toHaveTextContent("2 reports");

    const desktop = screen.getByTestId("report-table-desktop");
    expect(desktop.className).toContain("bg-white");
    expect(desktop.className).toContain("dark:bg-[#161e2e]");

    const mobileCard = screen.getByTestId("report-card-10");
    const mobileLink = within(mobileCard).getByRole("link");
    expect(mobileLink).toHaveAttribute("href", "/reports/10");
    expect(mobileLink.className).toContain("bg-white");
    expect(mobileLink.className).toContain("dark:bg-[#161e2e]");

    // Backward-compatible exact link name on desktop table
    const desktopLink = screen.getByRole("link", { name: "AI & Semiconductors" });
    expect(desktopLink).toHaveAttribute("href", "/reports/10");

    expect(screen.getAllByText("8.4/10")).toHaveLength(2);
    expect(screen.getAllByText("19")).toHaveLength(2);
    expect(within(screen.getByTestId("report-row-11")).getAllByText("—")).toHaveLength(2);
  });

  it("interactively sorts across all 3 pills with aria-pressed, brushed-gold active styling, tick cue, and exact row reordering", () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_name: "Newest Low Conf",
        created_at: "2026-04-30T10:00:00Z",
        confidence_score: 0.42,
        news_used: 5,
      }),
      makeReport({
        id: 2,
        sector_name: "Mid High News",
        created_at: "2026-04-28T10:00:00Z",
        confidence_score: null,
        news_used: 31,
      }),
      makeReport({
        id: 3,
        sector_name: "Oldest Top Conf",
        created_at: "2026-04-25T10:00:00Z",
        confidence_score: 9.1,
        news_used: 14,
      }),
    ];

    render(<ReportTable reports={reports} />);

    const newestBtn = screen.getByTestId("report-table-sort-newest");
    const confidenceBtn = screen.getByTestId("report-table-sort-confidence");
    const newsBtn = screen.getByTestId("report-table-sort-news");

    const getDesktopRowIds = () =>
      Array.from(
        screen.getByTestId("report-table-desktop").querySelectorAll("tbody tr"),
      ).map((row) => row.getAttribute("data-testid"));

    const getMobileCardIds = () =>
      Array.from(screen.getByTestId("report-table-mobile").children).map((li) =>
        li.getAttribute("data-testid"),
      );

    // Default active: Newest
    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(confidenceBtn).toHaveAttribute("aria-pressed", "false");
    expect(newsBtn).toHaveAttribute("aria-pressed", "false");
    expect(newestBtn.className).toContain("border-[var(--al-gold)]");
    expect(newestBtn.className).toContain("bg-[#fef9eb]");
    expect(newestBtn.className).toContain("text-[#7c5a00]");
    expect(newestBtn.className).toContain("dark:bg-[#241d0c]");
    expect(newestBtn.className).toContain("dark:text-[#f5d57a]");
    expect(newestBtn.className).not.toContain("al-chip-btn");
    expect(getDesktopRowIds()).toEqual(["report-row-1", "report-row-2", "report-row-3"]);
    expect(getMobileCardIds()).toEqual(["report-card-1", "report-card-2", "report-card-3"]);

    // Click Confidence: Top Conf (9.1) -> Low Conf (0.42) -> Null Conf last
    fireEvent.click(confidenceBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(confidenceBtn).toHaveAttribute("aria-pressed", "true");
    expect(newestBtn).toHaveAttribute("aria-pressed", "false");
    expect(confidenceBtn.className).toContain("border-[var(--al-gold)]");
    expect(confidenceBtn.className).toContain("bg-[#fef9eb]");
    expect(confidenceBtn.className).toContain("text-[#7c5a00]");
    expect(newestBtn.className).not.toContain("bg-[#fef9eb]");
    expect(getDesktopRowIds()).toEqual(["report-row-3", "report-row-1", "report-row-2"]);
    expect(getMobileCardIds()).toEqual(["report-card-3", "report-card-1", "report-card-2"]);

    // Click News: 31 -> 14 -> 5
    fireEvent.click(newsBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(2);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");
    expect(newsBtn).toHaveAttribute("aria-pressed", "true");
    expect(confidenceBtn).toHaveAttribute("aria-pressed", "false");
    expect(newsBtn.className).toContain("border-[var(--al-gold)]");
    expect(newsBtn.className).toContain("bg-[#fef9eb]");
    expect(getDesktopRowIds()).toEqual(["report-row-2", "report-row-3", "report-row-1"]);
    expect(getMobileCardIds()).toEqual(["report-card-2", "report-card-3", "report-card-1"]);

    // Click Newest again to restore
    fireEvent.click(newestBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(3);
    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(getDesktopRowIds()).toEqual(["report-row-1", "report-row-2", "report-row-3"]);
  });

  it("renders sleek 3px confidence micro-bars with accurate widths/tones and omits bar on null confidence", () => {
    render(
      <ReportTable
        reports={[
          makeReport({ id: 21, sector_name: "Strong", confidence_score: 0.84 }),
          makeReport({ id: 22, sector_name: "Moderate", confidence_score: 6.2 }),
          makeReport({ id: 23, sector_name: "Weak", confidence_score: 38 }),
          makeReport({ id: 24, sector_name: "Missing", confidence_score: null }),
        ]}
      />,
    );

    const strongBar = screen.getByTestId("report-confidence-bar-21");
    expect(strongBar.className).toContain("h-[3px]");
    expect(strongBar).toHaveAttribute("role", "progressbar");
    expect(strongBar).toHaveAttribute("aria-valuenow", "84");
    expect(strongBar).toHaveAttribute("data-tone", "emerald");
    expect((strongBar.firstElementChild as HTMLElement).style.width).toBe("84%");
    expect((strongBar.firstElementChild as HTMLElement).className).toContain("bg-emerald-600");

    const modBar = screen.getByTestId("report-confidence-bar-22");
    expect(modBar.className).toContain("h-[3px]");
    expect(modBar).toHaveAttribute("aria-valuenow", "62");
    expect(modBar).toHaveAttribute("data-tone", "gold");
    expect((modBar.firstElementChild as HTMLElement).style.width).toBe("62%");
    expect((modBar.firstElementChild as HTMLElement).className).toContain("bg-[var(--al-gold)]");

    const weakBar = screen.getByTestId("report-confidence-bar-23");
    expect(weakBar.className).toContain("h-[3px]");
    expect(weakBar).toHaveAttribute("aria-valuenow", "38");
    expect(weakBar).toHaveAttribute("data-tone", "rose");
    expect((weakBar.firstElementChild as HTMLElement).style.width).toBe("38%");
    expect((weakBar.firstElementChild as HTMLElement).className).toContain("bg-rose-600");

    // Mobile micro-bars also render
    expect(screen.getByTestId("report-confidence-bar-mobile-21")).toHaveAttribute(
      "data-confidence-pct",
      "84",
    );

    // Null confidence omits both desktop and mobile bars
    expect(screen.queryByTestId("report-confidence-bar-24")).toBeNull();
    expect(screen.queryByTestId("report-confidence-bar-mobile-24")).toBeNull();
  });

  it("renders clean solid validation status pills (emerald for passed/verified, rose for failed, neutral slate otherwise)", () => {
    render(
      <ReportTable
        reports={[
          makeReport({ id: 31, validation_status: "passed" }),
          makeReport({ id: 32, validation_status: "verified" }),
          makeReport({ id: 33, validation_status: "failed" }),
          makeReport({ id: 34, validation_status: "pending" }),
          makeReport({ id: 35, validation_status: "unverified" }),
          makeReport({ id: 36, validation_status: null }),
        ]}
      />,
    );

    const passedPill = screen.getByTestId("report-validation-31");
    expect(passedPill).toHaveAttribute("data-validation-tone", "emerald");
    expect(passedPill.className).toContain("bg-emerald-50");
    expect(passedPill.className).toContain("text-emerald-800");
    expect(passedPill).toHaveTextContent("passed");

    const verifiedPill = screen.getByTestId("report-validation-32");
    expect(verifiedPill).toHaveAttribute("data-validation-tone", "emerald");
    expect(verifiedPill.className).toContain("bg-emerald-50");
    expect(verifiedPill).toHaveTextContent("verified");

    const failedPill = screen.getByTestId("report-validation-33");
    expect(failedPill).toHaveAttribute("data-validation-tone", "rose");
    expect(failedPill.className).toContain("bg-rose-50");
    expect(failedPill.className).toContain("text-rose-800");
    expect(failedPill).toHaveTextContent("failed");

    const pendingPill = screen.getByTestId("report-validation-34");
    expect(pendingPill).toHaveAttribute("data-validation-tone", "slate");
    expect(pendingPill.className).toContain("bg-slate-100");
    expect(pendingPill.className).toContain("text-slate-700");

    // Ensure "unverified" does NOT falsely match "verified" emerald styling
    const unverifiedPill = screen.getByTestId("report-validation-35");
    expect(unverifiedPill).toHaveAttribute("data-validation-tone", "slate");
    expect(unverifiedPill.className).toContain("bg-slate-100");

    // Null status omits badge
    expect(screen.queryByTestId("report-validation-36")).toBeNull();
  });

  it("report-table-copy-btn copies Markdown in the currently active sort order and carries print:hidden", async () => {
    const reports: ReportSummary[] = [
      makeReport({
        id: 1,
        sector_name: "Alpha Newest",
        created_at: "2026-04-30T00:00:00Z",
        confidence_score: 0.55,
        news_used: 4,
      }),
      makeReport({
        id: 2,
        sector_name: "Beta Highest Conf",
        created_at: "2026-04-20T00:00:00Z",
        confidence_score: 0.94,
        news_used: 12,
      }),
      makeReport({
        id: 3,
        sector_name: "Gamma Most News",
        created_at: "2026-04-25T00:00:00Z",
        confidence_score: 0.72,
        news_used: 40,
      }),
    ];

    render(<ReportTable reports={reports} />);

    // Sort by confidence first
    fireEvent.click(screen.getByTestId("report-table-sort-confidence"));
    vi.mocked(deskAudio.playDeskSound).mockClear();

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    expect(copyBtn.className).toContain("print:hidden");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const expectedConfidenceMd = buildReportTableMarkdown(
      sortReportSummaries(reports, "confidence"),
    );
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(expectedConfidenceMd);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    // Switch sort to news and copy again
    fireEvent.click(screen.getByTestId("report-table-sort-news"));
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const expectedNewsMd = buildReportTableMarkdown(
      sortReportSummaries(reports, "news"),
    );
    expect(tearSheet.copyTextToClipboard).toHaveBeenLastCalledWith(expectedNewsMd);
  });

  it("report-table-copy-btn flips to solid emerald single-SVG Copied with zero duplicate checkmarks and resets at 2000ms", async () => {
    render(<ReportTable reports={[makeReport()]} />);

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Table");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    // Still Copied at 1999ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Resets back to Copy Table at 2000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Table");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
  });

  it("report-table-copy-btn cleans up 2000ms timer on unmount and ignores failed clipboard writes", async () => {
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);

    const { unmount } = render(<ReportTable reports={[makeReport()]} />);
    const copyBtn = screen.getByTestId("report-table-copy-btn");

    // Failed copy does not flip state or fire audio
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Table");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    // Successful copy followed by immediate unmount clears timer cleanly
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");

    clearTimeoutSpy.mockClear();
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();

    clearTimeoutSpy.mockRestore();
  });

  it("handles singular count, zero confidence (0.0/10), and invalid created_at dates cleanly", () => {
    render(
      <ReportTable
        reports={[
          makeReport({
            id: 41,
            sector_name: "Commodities",
            created_at: "not-a-valid-date",
            confidence_score: 0,
            validation_status: "passed",
            news_used: 0,
          }),
        ]}
      />,
    );

    expect(screen.getByTestId("report-table-toolbar")).toHaveTextContent("1 report");
    expect(screen.getByTestId("report-table-toolbar")).not.toHaveTextContent("1 reports");
    expect(screen.getAllByText("0.0/10")).toHaveLength(2);

    const zeroBar = screen.getByTestId("report-confidence-bar-41");
    expect(zeroBar).toHaveAttribute("aria-valuenow", "0");
    expect(zeroBar).toHaveAttribute("data-tone", "rose");
    expect((zeroBar.firstElementChild as HTMLElement).style.width).toBe("0%");

    // Invalid date renders em-dash fallback cleanly
    const desktopRow = screen.getByTestId("report-row-41");
    expect(within(desktopRow).getByText("—")).toBeInTheDocument();
  });

  it("enforces strict zero .al-glass, zero backdrop-blur, zero .al-chip-btn, and zero duplicate checkmarks in DOM and source", async () => {
    const { container } = render(
      <ReportTable
        reports={[
          makeReport({ id: 51, validation_status: "passed", confidence_score: 0.88 }),
          makeReport({ id: 52, validation_status: "failed", confidence_score: 4.1 }),
          makeReport({ id: 53, validation_status: "pending", confidence_score: null }),
        ]}
      />,
    );

    const assertCleanDom = () => {
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(container.querySelector(".al-chip-btn")).toBeNull();
      expect(container.innerHTML).not.toContain("al-glass");
      expect(container.innerHTML).not.toContain("backdrop-blur");
      expect(container.innerHTML).not.toContain("al-chip-btn");
      expect(container.textContent).not.toContain("✓✓");
      const allElements = Array.from(container.querySelectorAll("*"));
      for (const el of allElements) {
        const cls = typeof el.className === "string" ? el.className : "";
        expect(cls).not.toContain("al-glass");
        expect(cls).not.toContain("backdrop-blur");
        expect(cls).not.toContain("al-chip-btn");
      }
    };

    assertCleanDom();

    // Also verify after flipping Copy Table to Copied emerald state
    await act(async () => {
      fireEvent.click(screen.getByTestId("report-table-copy-btn"));
      await Promise.resolve();
    });
    assertCleanDom();

    // Source-level CI craft guard on ReportTable.tsx
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/ReportTable.tsx"),
      "utf8",
    );
    expect(source).not.toContain("al-glass");
    expect(source).not.toContain("backdrop-blur");
    expect(source).not.toContain("al-chip-btn");
  });
});
