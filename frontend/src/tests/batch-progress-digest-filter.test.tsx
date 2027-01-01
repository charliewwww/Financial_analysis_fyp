/**
 * Track 174B — Unit & component tests for `BatchProgress` Signal Change Kind Filter
 * & `Show all N` Expansion Toggle (164th Vitest Suite — 18 high-signal tests):
 * - Pure helper `filterBatchDigestChanges` (`all`, exact kind, case-insensitive, empty/null, non-mutation)
 * - Backward-compatible `buildBatchProgressMarkdown` 1-arg exact parity + 2nd-arg `kindFilter` scoped output
 * - Conditional `batch-digest-filter` (`role="group"`, `print:hidden`) hidden for 0/1 kinds, visible for >= 2 kinds
 *   with exact counts, `aria-pressed`, and Light/Dark brushed-gold active vs solid inactive pill styling
 * - Kind pill filtering, `playDeskSound("tick")`, `Copy Digest` Markdown sync, and synchronous `Copied` reset
 * - `batch-digest-expand-btn` (`Show all N` ↔ `Show fewer`, `print:hidden`) threshold at 8 rows & toggle behavior
 * - `batch.id`-scoped automatic state reset (zero `setState` in `useEffect`) & stale-kind fallback to `"all"`
 * - Static & DOM zero `.al-glass`, zero `backdrop-blur`, zero duplicate checkmarks, and mobile-safe layout guards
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
  BatchProgress,
  buildBatchProgressMarkdown,
  filterBatchDigestChanges,
  type BatchDigestChange,
} from "@/components/BatchProgress";
import type { PipelineBatchView } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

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

function makeBatch(overrides: Partial<PipelineBatchView> = {}): PipelineBatchView {
  return {
    id: "batch-174b",
    status: "completed",
    stock_count: 6,
    running_count: 0,
    done_count: 6,
    failed_count: 0,
    skipped_count: 0,
    eta_seconds: null,
    spend_usd: 0.032,
    preflight: {
      stocks: 6,
      analysts: 4,
      runs: 24,
      eta_seconds: 120,
      estimated_cost_usd: 0.04,
      note: "",
      exempt_from_daily_quota: false,
      exempt_from_active_cap: false,
    },
    digest: [],
    failures: [],
    items: [],
    ...overrides,
  };
}

function makeLargeDigest(count: number): BatchDigestChange[] {
  const tickers = [
    "NVDA",
    "0700.HK",
    "9988.HK",
    "MSFT",
    "AAPL",
    "1211.HK",
    "LLY",
    "TSM",
    "0005.HK",
    "AVGO",
    "3690.HK",
    "META",
  ];
  const kinds = ["flip", "coverage", "upgrade"] as const;
  return Array.from({ length: count }, (_, idx) => ({
    ticker: tickers[idx % tickers.length],
    horizon: idx % 2 === 0 ? "medium" : "short",
    from: idx % 3 === 1 ? null : "NEUTRAL",
    to: "BULLISH",
    kind: kinds[idx % kinds.length],
  }));
}

const MIXED_DIGEST: BatchDigestChange[] = [
  {
    ticker: "NVDA",
    horizon: "medium",
    from: "NEUTRAL",
    to: "BULLISH",
    kind: "flip",
  },
  {
    ticker: "0700.HK",
    horizon: "short",
    from: null,
    to: "BULLISH",
    kind: "coverage",
  },
  {
    ticker: "9988.HK",
    horizon: "long",
    from: "BEARISH",
    to: "NEUTRAL",
    kind: "FLIP",
  },
  {
    ticker: "MSFT",
    horizon: "medium",
    from: "BULLISH",
    to: "NEUTRAL",
    kind: "downgrade",
  },
  {
    ticker: "1211.HK",
    horizon: "short",
    from: null,
    to: "NEUTRAL",
    kind: " coverage ",
  },
];

describe("Track 174B — filterBatchDigestChanges & buildBatchProgressMarkdown", () => {
  it("filterBatchDigestChanges returns a shallow copy of all entries for all, ALL, and empty/whitespace filter without mutating input", () => {
    const originalSnapshot = MIXED_DIGEST.map((item) => ({ ...item }));

    for (const filterValue of ["all", "  ALL  ", "", "   "]) {
      const result = filterBatchDigestChanges(MIXED_DIGEST, filterValue);
      expect(result).toEqual(MIXED_DIGEST);
      expect(result).not.toBe(MIXED_DIGEST);
    }

    // Mutating returned array must not mutate source digest
    const copy = filterBatchDigestChanges(MIXED_DIGEST, "all");
    copy.pop();
    expect(MIXED_DIGEST).toEqual(originalSnapshot);
    expect(MIXED_DIGEST).toHaveLength(5);
  });

  it("filterBatchDigestChanges filters strictly by exact normalized kind with trim and case-insensitive matching", () => {
    const flips = filterBatchDigestChanges(MIXED_DIGEST, "  FlIp ");
    expect(flips).toHaveLength(2);
    expect(flips.map((entry) => entry.ticker)).toEqual(["NVDA", "9988.HK"]);

    const coverage = filterBatchDigestChanges(MIXED_DIGEST, "COVERAGE");
    expect(coverage).toHaveLength(2);
    expect(coverage.map((entry) => entry.ticker)).toEqual(["0700.HK", "1211.HK"]);

    const downgrades = filterBatchDigestChanges(MIXED_DIGEST, "downgrade");
    expect(downgrades).toHaveLength(1);
    expect(downgrades[0].ticker).toBe("MSFT");
  });

  it("filterBatchDigestChanges returns an empty array for null, undefined, empty digest, or unmatched kind", () => {
    expect(filterBatchDigestChanges(null, "flip")).toEqual([]);
    expect(filterBatchDigestChanges(undefined, "all")).toEqual([]);
    expect(filterBatchDigestChanges([], "flip")).toEqual([]);
    expect(filterBatchDigestChanges(MIXED_DIGEST, "upgrade")).toEqual([]);
  });

  it("buildBatchProgressMarkdown preserves exact byte-for-byte parity across 1-arg, empty options, and kindFilter all", () => {
    const batch = makeBatch({
      status: "completed",
      stock_count: 6,
      done_count: 5,
      skipped_count: 1,
      failed_count: 0,
      spend_usd: 0.04,
      digest: MIXED_DIGEST.slice(0, 2),
    });

    const baseline = buildBatchProgressMarkdown(batch);
    const expectedExact = [
      "# MarketPulse Batch Scan Digest (completed)",
      "",
      "- **Progress:** 6 / 6 done (1 skipped) · 0 failed",
      "- **Spend:** $0.04",
      "",
      "## Signal Changes",
      "",
      "- **NVDA** (medium, flip): NEUTRAL → BULLISH",
      "- **0700.HK** (short, coverage): new → BULLISH",
    ].join("\n");

    expect(baseline).toBe(expectedExact);
    expect(buildBatchProgressMarkdown(batch, {})).toBe(baseline);
    expect(buildBatchProgressMarkdown(batch, { kindFilter: "all" })).toBe(baseline);
    expect(buildBatchProgressMarkdown(batch, { kindFilter: " ALL " })).toBe(baseline);
    expect(buildBatchProgressMarkdown(batch, { kindFilter: "" })).toBe(baseline);
  });

  it("buildBatchProgressMarkdown with kindFilter scopes Signal Changes cleanly, notes active filter & counts, and preserves Failures", () => {
    const batch = makeBatch({
      status: "completed",
      stock_count: 6,
      done_count: 5,
      failed_count: 1,
      spend_usd: 0.025,
      digest: MIXED_DIGEST,
      failures: [{ ticker: "INTC", error: "Provider timeout" }],
    });

    const scopedMd = buildBatchProgressMarkdown(batch, { kindFilter: " FLIP " });

    expect(scopedMd).toContain("# MarketPulse Batch Scan Digest (completed)");
    expect(scopedMd).toContain("## Signal Changes (filter: flip · 2 of 5)");
    expect(scopedMd).toContain("- **NVDA** (medium, flip): NEUTRAL → BULLISH");
    expect(scopedMd).toContain("- **9988.HK** (long, FLIP): BEARISH → NEUTRAL");
    expect(scopedMd).not.toContain("- **0700.HK**");
    expect(scopedMd).not.toContain("- **MSFT**");
    expect(scopedMd).not.toContain("- **1211.HK**");
    expect(scopedMd).toContain("## Failures");
    expect(scopedMd).toContain("- **INTC**: Provider timeout");
  });

  it("buildBatchProgressMarkdown with an unmatched kindFilter notes 0 of N matching entries gracefully", () => {
    const batch = makeBatch({
      digest: MIXED_DIGEST.slice(0, 2),
    });

    const scopedMd = buildBatchProgressMarkdown(batch, {
      kindFilter: "downgrade",
    });

    expect(scopedMd).toContain("## Signal Changes (filter: downgrade · 0 of 2)");
    expect(scopedMd).toContain('- _No signal changes matching "downgrade"._');
    expect(scopedMd).not.toContain("- **NVDA**");
    expect(scopedMd).not.toContain("- **0700.HK**");
  });
});

describe("Track 174B — Conditional Signal Change Kind Filter & Copy Digest Sync", () => {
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

  it("hides batch-digest-filter when digest has 0 kinds or only 1 distinct normalized kind", () => {
    const { rerender } = render(
      <BatchProgress batch={makeBatch({ digest: [] })} />,
    );
    expect(screen.queryByTestId("batch-digest-filter")).toBeNull();
    expect(screen.queryByTestId("batch-digest-list")).toBeNull();

    // 3 rows that all normalize to "flip" -> 1 distinct kind -> filter stays hidden
    rerender(
      <BatchProgress
        batch={makeBatch({
          digest: [
            {
              ticker: "NVDA",
              horizon: "medium",
              from: "NEUTRAL",
              to: "BULLISH",
              kind: "flip",
            },
            {
              ticker: "0700.HK",
              horizon: "short",
              from: "BEARISH",
              to: "NEUTRAL",
              kind: "FLIP",
            },
            {
              ticker: "MSFT",
              horizon: "long",
              from: "NEUTRAL",
              to: "BULLISH",
              kind: " flip ",
            },
          ],
        })}
      />,
    );

    expect(screen.queryByTestId("batch-digest-filter")).toBeNull();
    expect(within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem")).toHaveLength(3);
  });

  it("renders batch-digest-filter with exact counts, first-appearance order, aria-pressed, print:hidden, and Light/Dark brushed-gold active styling when >= 2 distinct kinds exist", () => {
    render(<BatchProgress batch={makeBatch({ digest: MIXED_DIGEST })} />);

    const group = screen.getByTestId("batch-digest-filter");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute("aria-label", "Filter signal changes by kind");
    expect(group.className).toContain("print:hidden");
    expect(group.className).toContain("min-w-0");
    expect(group.className).toContain("max-w-full");
    expect(group.className).toContain("flex-wrap");

    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((btn) => btn.getAttribute("data-testid"))).toEqual([
      "batch-digest-filter-all",
      "batch-digest-filter-flip",
      "batch-digest-filter-coverage",
      "batch-digest-filter-downgrade",
    ]);

    const allPill = screen.getByTestId("batch-digest-filter-all");
    const flipPill = screen.getByTestId("batch-digest-filter-flip");
    const coveragePill = screen.getByTestId("batch-digest-filter-coverage");
    const downgradePill = screen.getByTestId("batch-digest-filter-downgrade");

    expect(allPill).toHaveTextContent("All (5)");
    expect(flipPill).toHaveTextContent("Flip (2)");
    expect(coveragePill).toHaveTextContent("Coverage (2)");
    expect(downgradePill).toHaveTextContent("Downgrade (1)");

    // Active brushed-gold Light/Dark tokens on All
    expect(allPill).toHaveAttribute("aria-pressed", "true");
    expect(allPill.className).toContain("border-[var(--al-gold)]");
    expect(allPill.className).toContain("bg-[#fef9eb]");
    expect(allPill.className).toContain("text-[#7c5a00]");
    expect(allPill.className).toContain("dark:bg-[#241d0c]");
    expect(allPill.className).toContain("dark:text-[#f5d57a]");

    // Solid inactive surface on other pills
    for (const inactivePill of [flipPill, coveragePill, downgradePill]) {
      expect(inactivePill).toHaveAttribute("aria-pressed", "false");
      expect(inactivePill.className).toContain("bg-white");
      expect(inactivePill.className).toContain("dark:bg-[#161e2e]");
      expect(inactivePill.className).not.toContain("bg-[#fef9eb]");
    }
  });

  it("clicking a kind pill filters rendered rows strictly, switches aria-pressed & brushed-gold active classes, and plays desk tick cue", () => {
    render(<BatchProgress batch={makeBatch({ digest: MIXED_DIGEST })} />);

    const flipPill = screen.getByTestId("batch-digest-filter-flip");
    const allPill = screen.getByTestId("batch-digest-filter-all");

    fireEvent.click(flipPill);

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    expect(flipPill).toHaveAttribute("aria-pressed", "true");
    expect(flipPill.className).toContain("border-[var(--al-gold)]");
    expect(flipPill.className).toContain("bg-[#fef9eb]");
    expect(flipPill.className).toContain("text-[#7c5a00]");
    expect(flipPill.className).toContain("dark:bg-[#241d0c]");
    expect(flipPill.className).toContain("dark:text-[#f5d57a]");

    expect(allPill).toHaveAttribute("aria-pressed", "false");
    expect(allPill.className).toContain("bg-white");

    const rows = within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(screen.getByTestId("batch-digest-link-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("batch-digest-link-9988.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("batch-digest-link-0700.HK")).toBeNull();
    expect(screen.queryByTestId("batch-digest-link-MSFT")).toBeNull();
  });

  it("clicking All pill restores all digest rows and returns brushed-gold active state to All", () => {
    render(<BatchProgress batch={makeBatch({ digest: MIXED_DIGEST })} />);

    fireEvent.click(screen.getByTestId("batch-digest-filter-downgrade"));
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(1);
    expect(screen.getByTestId("batch-digest-link-MSFT")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("batch-digest-filter-all"));
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(5);
    expect(screen.getByTestId("batch-digest-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("batch-digest-filter-downgrade")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(2);
  });

  it("syncs Copy Digest Markdown to active kindFilter and reverts to unfiltered Markdown when All is selected", async () => {
    const batch = makeBatch({ digest: MIXED_DIGEST });
    render(<BatchProgress batch={batch} />);

    // Filter to coverage -> Copy Digest copies filtered Markdown
    fireEvent.click(screen.getByTestId("batch-digest-filter-coverage"));
    const copyBtn = screen.getByTestId("batch-progress-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(tearSheet.copyTextToClipboard).toHaveBeenLastCalledWith(
      buildBatchProgressMarkdown(batch, { kindFilter: "coverage" }),
    );

    // Return to All -> Copy Digest copies exact unfiltered Markdown
    fireEvent.click(screen.getByTestId("batch-digest-filter-all"));

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(2);
    expect(tearSheet.copyTextToClipboard).toHaveBeenLastCalledWith(
      buildBatchProgressMarkdown(batch),
    );
  });

  it("synchronously clears Copied state and cancels pending reset timer on kind filter change", async () => {
    const batch = makeBatch({ digest: MIXED_DIGEST });
    render(<BatchProgress batch={batch} />);

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const copyBtn = screen.getByTestId("batch-progress-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied");
    clearTimeoutSpy.mockClear();

    // Switching kind pill synchronously clears Copied without waiting 2000ms
    fireEvent.click(screen.getByTestId("batch-digest-filter-flip"));

    expect(copyBtn).toHaveTextContent("Copy Digest");
    expect(clearTimeoutSpy).toHaveBeenCalled();

    clearTimeoutSpy.mockRestore();
  });
});

describe("Track 174B — Show all N Expansion Toggle, Batch Resets & Craft Guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("hides batch-digest-expand-btn when filteredDigest has 8 or fewer items", () => {
    render(<BatchProgress batch={makeBatch({ digest: makeLargeDigest(8) })} />);

    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(8);
    expect(screen.queryByTestId("batch-digest-expand-btn")).toBeNull();
  });

  it("renders Show all 11 toggle when digest has 11 items and cleanly toggles between 8 and all 11 rows with tick cue", () => {
    render(<BatchProgress batch={makeBatch({ digest: makeLargeDigest(11) })} />);

    const list = screen.getByTestId("batch-digest-list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(8);

    const expandBtn = screen.getByTestId("batch-digest-expand-btn");
    expect(expandBtn).toHaveTextContent("Show all 11");
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    expect(expandBtn.className).toContain("print:hidden");

    // Expand to all 11 rows
    fireEvent.click(expandBtn);
    expect(within(list).getAllByRole("listitem")).toHaveLength(11);
    expect(expandBtn).toHaveTextContent("Show fewer");
    expect(expandBtn).toHaveAttribute("aria-expanded", "true");
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    // Collapse back to 8 rows
    fireEvent.click(expandBtn);
    expect(within(list).getAllByRole("listitem")).toHaveLength(8);
    expect(expandBtn).toHaveTextContent("Show all 11");
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(2);
  });

  it("updates Show all N dynamically when kind filtering changes matching row count across the 8-row threshold", () => {
    const largeMixed: BatchDigestChange[] = [
      ...Array.from({ length: 10 }, (_, idx) => ({
        ticker: `US${idx + 1}`,
        horizon: "medium",
        from: "NEUTRAL",
        to: "BULLISH",
        kind: "flip",
      })),
      ...Array.from({ length: 3 }, (_, idx) => ({
        ticker: `000${idx + 1}.HK`,
        horizon: "short",
        from: null,
        to: "BULLISH",
        kind: "coverage",
      })),
    ];

    render(<BatchProgress batch={makeBatch({ digest: largeMixed })} />);

    // All (13) -> Show all 13
    expect(screen.getByTestId("batch-digest-expand-btn")).toHaveTextContent(
      "Show all 13",
    );

    // Filter to Flip (10) -> still > 8 -> Show all 10
    fireEvent.click(screen.getByTestId("batch-digest-filter-flip"));
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(8);
    expect(screen.getByTestId("batch-digest-expand-btn")).toHaveTextContent(
      "Show all 10",
    );

    // Filter to Coverage (3) -> <= 8 -> expand button hidden, 3 rows shown
    fireEvent.click(screen.getByTestId("batch-digest-filter-coverage"));
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(3);
    expect(screen.queryByTestId("batch-digest-expand-btn")).toBeNull();
  });

  it("automatically resets kindFilter and expansion state when batch.id changes", () => {
    const digestA = makeLargeDigest(11);
    const digestB = makeLargeDigest(11);

    const { rerender } = render(
      <BatchProgress batch={makeBatch({ id: "batch-alpha", digest: digestA })} />,
    );

    // Select a kind pill and expand rows on batch-alpha
    fireEvent.click(screen.getByTestId("batch-digest-expand-btn"));
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(11);
    expect(screen.getByTestId("batch-digest-expand-btn")).toHaveTextContent(
      "Show fewer",
    );

    fireEvent.click(screen.getByTestId("batch-digest-filter-flip"));
    expect(screen.getByTestId("batch-digest-filter-flip")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Switch to batch-beta -> filter resets to All and expansion resets to 8 rows
    rerender(
      <BatchProgress batch={makeBatch({ id: "batch-beta", digest: digestB })} />,
    );

    expect(screen.getByTestId("batch-digest-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("batch-digest-filter-flip")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(8);
    expect(screen.getByTestId("batch-digest-expand-btn")).toHaveTextContent(
      "Show all 11",
    );
  });

  it("falls back to All automatically when the chosen kind disappears from an updated batch with the same batch.id", () => {
    const { rerender } = render(
      <BatchProgress batch={makeBatch({ id: "batch-same", digest: MIXED_DIGEST })} />,
    );

    // Pick "downgrade" (1 row)
    fireEvent.click(screen.getByTestId("batch-digest-filter-downgrade"));
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(1);
    expect(screen.getByTestId("batch-digest-filter-downgrade")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Same batch.id updates without "downgrade" (still 2 kinds: flip + coverage)
    const withoutDowngrade = MIXED_DIGEST.filter(
      (entry) => entry.kind.trim().toLowerCase() !== "downgrade",
    );
    rerender(
      <BatchProgress
        batch={makeBatch({ id: "batch-same", digest: withoutDowngrade })}
      />,
    );

    expect(screen.queryByTestId("batch-digest-filter-downgrade")).toBeNull();
    expect(screen.getByTestId("batch-digest-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(4);

    // Now select "coverage", then update to only "flip" rows -> filter bar hides and all flip rows render
    fireEvent.click(screen.getByTestId("batch-digest-filter-coverage"));
    const flipsOnly = withoutDowngrade.filter(
      (entry) => entry.kind.trim().toLowerCase() === "flip",
    );
    rerender(
      <BatchProgress batch={makeBatch({ id: "batch-same", digest: flipsOnly })} />,
    );

    expect(screen.queryByTestId("batch-digest-filter")).toBeNull();
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(2);
  });

  it("enforces static and DOM zero .al-glass, zero backdrop-blur, zero setState in useEffect, and mobile-safe layout guards in BatchProgress.tsx", () => {
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/BatchProgress.tsx"),
      "utf8",
    );

    // Zero glassmorphism or backdrop-blur anywhere in BatchProgress.tsx
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    // Zero setState inside useEffect (pure state derivation by batch.id)
    const effectBlocks = source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    // Rendered DOM verification with filter bar + expansion toggle active
    const { container } = render(
      <BatchProgress batch={makeBatch({ digest: makeLargeDigest(11) })} />,
    );
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.textContent).not.toContain("✓✓");

    const card = screen.getByTestId("batch-progress-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
  });
});
