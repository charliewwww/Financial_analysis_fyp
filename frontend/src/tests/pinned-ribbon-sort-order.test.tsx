/**
 * Unit + component tests for Cycle 166 Track 166A (140th Vitest suite):
 * - Pure `sortPinnedIdeaRows` helper (`pinned`, `conviction`, `alpha`)
 * - `PinnedIdeasRibbon` 3-lens sort pill group synced to chip order,
 *   `Compare Top 2`, `Blitz All (N)` / per-chip `30s`, and `Copy List (.md)`
 * - Filter + sort composition, tick-audio suppression, print & zero-glass hygiene
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PinnedIdeasRibbon,
  sortPinnedIdeaRows,
  type SortablePinnedIdeaRow,
} from "@/components/PinnedIdeasRibbon";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type { Signal, SignalCard } from "@/types/api";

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

let nextCardId = 1;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} near-term catalyst.`,
    key_risk: `${ticker} invalidation risk.`,
    confidence: 0.85,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-24T07:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function getRenderedChipTickers(ribbon: HTMLElement): string[] {
  const chips = ribbon.querySelectorAll<HTMLElement>(
    '[data-testid^="home-pinned-chip-"]',
  );
  return Array.from(chips).map((chip) =>
    (chip.getAttribute("data-testid") ?? "").replace("home-pinned-chip-", ""),
  );
}

beforeEach(() => {
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure sortPinnedIdeaRows Unit Tests (7 tests) ──────────────────────────

describe("sortPinnedIdeaRows pure helper", () => {
  it("preserves original input order under default and explicit 'pinned' mode", () => {
    const rows: SortablePinnedIdeaRow[] = [
      { ticker: "NVDA", conviction: 3.0, evidencePct: 72 },
      { ticker: "0700.HK", conviction: 5.0, evidencePct: 95 },
      { ticker: "AMD", conviction: null, evidencePct: null },
      { ticker: "LLY", conviction: 4.5, evidencePct: 88 },
    ];

    const defaultSorted = sortPinnedIdeaRows(rows);
    const explicitPinned = sortPinnedIdeaRows(rows, "pinned");

    expect(defaultSorted.map((r) => r.ticker)).toEqual([
      "NVDA",
      "0700.HK",
      "AMD",
      "LLY",
    ]);
    expect(explicitPinned.map((r) => r.ticker)).toEqual([
      "NVDA",
      "0700.HK",
      "AMD",
      "LLY",
    ]);
    expect(defaultSorted).not.toBe(rows);
    expect(explicitPinned).not.toBe(rows);
  });

  it("sorts descending by numeric conviction under 'conviction' mode", () => {
    const rows: SortablePinnedIdeaRow[] = [
      { ticker: "AMD", conviction: 2.5, evidencePct: 90 },
      { ticker: "LLY", conviction: 4.8, evidencePct: 81 },
      { ticker: "NVDA", conviction: 3.9, evidencePct: 86 },
      { ticker: "0700.HK", conviction: 5.0, evidencePct: 75 },
    ];

    const sorted = sortPinnedIdeaRows(rows, "conviction");
    expect(sorted.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "LLY",
      "NVDA",
      "AMD",
    ]);
  });

  it("tie-breaks equal conviction by descending evidencePct and then ascending ticker", () => {
    const rows: SortablePinnedIdeaRow[] = [
      { ticker: "NVDA", conviction: 4.0, evidencePct: 82 },
      { ticker: "MSFT", conviction: 4.0, evidencePct: 91 },
      { ticker: "LLY", conviction: 4.0, evidencePct: 82 },
      { ticker: "AAPL", conviction: 4.0, evidencePct: 91 },
      { ticker: "9988.HK", conviction: 4.0, evidencePct: 74 },
    ];

    const sorted = sortPinnedIdeaRows(rows, "conviction");
    expect(sorted.map((r) => r.ticker)).toEqual([
      "AAPL",
      "MSFT",
      "LLY",
      "NVDA",
      "9988.HK",
    ]);
  });

  it("treats null and non-finite conviction or evidencePct values as -1 below finite numbers", () => {
    const rows: SortablePinnedIdeaRow[] = [
      { ticker: "ZZZ", conviction: null, evidencePct: 99 },
      { ticker: "NANX", conviction: Number.NaN, evidencePct: 60 },
      { ticker: "INFX", conviction: Number.POSITIVE_INFINITY, evidencePct: null },
      { ticker: "ZERO", conviction: 0, evidencePct: 50 },
      { ticker: "LOW", conviction: 2.0, evidencePct: Number.NaN },
      { ticker: "LOW2", conviction: 2.0, evidencePct: 0 },
      { ticker: "TOP", conviction: 4.5, evidencePct: 88 },
    ];

    const sorted = sortPinnedIdeaRows(rows, "conviction");
    expect(sorted.map((r) => r.ticker)).toEqual([
      "TOP",
      "LOW2",
      "LOW",
      "ZERO",
      "ZZZ",
      "NANX",
      "INFX",
    ]);
  });

  it("sorts ascending A–Z via ticker.localeCompare under 'alpha' mode", () => {
    const rows: SortablePinnedIdeaRow[] = [
      { ticker: "NVDA", conviction: 5.0, evidencePct: 94 },
      { ticker: "9988.HK", conviction: 2.0, evidencePct: 65 },
      { ticker: "LLY", conviction: 4.5, evidencePct: 89 },
      { ticker: "0700.HK", conviction: 3.5, evidencePct: 80 },
      { ticker: "AMD", conviction: null, evidencePct: null },
    ];

    const sorted = sortPinnedIdeaRows(rows, "alpha");
    const expected = ["NVDA", "9988.HK", "LLY", "0700.HK", "AMD"].sort((a, b) =>
      a.localeCompare(b),
    );
    expect(sorted.map((r) => r.ticker)).toEqual(expected);
  });

  it("handles empty and singleton arrays cleanly by returning fresh shallow copies", () => {
    const empty: readonly SortablePinnedIdeaRow[] = [];
    const single: readonly SortablePinnedIdeaRow[] = [
      { ticker: "LLY", conviction: 4.5, evidencePct: 90 },
    ];

    for (const mode of ["pinned", "conviction", "alpha"] as const) {
      const emptyOut = sortPinnedIdeaRows(empty, mode);
      expect(emptyOut).toEqual([]);
      expect(emptyOut).not.toBe(empty);

      const singleOut = sortPinnedIdeaRows(single, mode);
      expect(singleOut).toEqual(single);
      expect(singleOut).not.toBe(single);
    }
  });

  it("never mutates frozen input arrays across all sort modes and preserves extra row properties", () => {
    const frozenInput = Object.freeze([
      Object.freeze({
        ticker: "NVDA",
        conviction: 3.0,
        evidencePct: 78,
        note: "AI compute leader",
      }),
      Object.freeze({
        ticker: "AAPL",
        conviction: 5.0,
        evidencePct: 92,
        note: "Services compounder",
      }),
      Object.freeze({
        ticker: "LLY",
        conviction: 4.2,
        evidencePct: 86,
        note: "GLP-1 franchise",
      }),
    ]);

    const byPinned = sortPinnedIdeaRows(frozenInput, "pinned");
    const byConviction = sortPinnedIdeaRows(frozenInput, "conviction");
    const byAlpha = sortPinnedIdeaRows(frozenInput, "alpha");

    expect(frozenInput.map((r) => r.ticker)).toEqual(["NVDA", "AAPL", "LLY"]);
    expect(byPinned.map((r) => r.ticker)).toEqual(["NVDA", "AAPL", "LLY"]);
    expect(byConviction.map((r) => r.ticker)).toEqual(["AAPL", "LLY", "NVDA"]);
    expect(byAlpha.map((r) => r.ticker)).toEqual(["AAPL", "LLY", "NVDA"]);
    expect(byConviction[0].note).toBe("Services compounder");
  });
});

// ── 2. PinnedIdeasRibbon 3-Lens Sort Component Tests (11 tests) ──────────────

describe("PinnedIdeasRibbon 3-lens sort (Pinned / Conviction / A–Z)", () => {
  it("hides pinned-ribbon-sort-group when only a single stock is pinned", () => {
    togglePinnedTicker("LLY");

    render(<PinnedIdeasRibbon />);

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(
      within(ribbon).getByTestId("home-pinned-chip-LLY"),
    ).toBeInTheDocument();
    expect(
      within(ribbon).queryByTestId("pinned-ribbon-sort-group"),
    ).not.toBeInTheDocument();
  });

  it("renders standalone pinned-ribbon-sort-group with Pinned active in brushed-gold Light/Dark styling for >= 2 single-market stocks with no other filters", () => {
    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");

    render(<PinnedIdeasRibbon />);

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    // Single-market with zero attribute filters -> market filter bar stays hidden
    expect(
      within(ribbon).queryByTestId("pinned-ribbon-market-filter"),
    ).not.toBeInTheDocument();

    const sortGroup = within(ribbon).getByTestId("pinned-ribbon-sort-group");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort pinned ideas");
    expect(sortGroup).toHaveTextContent("Sort:");

    const pinnedBtn = within(sortGroup).getByTestId("pinned-sort-pinned");
    const convictionBtn = within(sortGroup).getByTestId("pinned-sort-conviction");
    const alphaBtn = within(sortGroup).getByTestId("pinned-sort-alpha");

    expect(pinnedBtn).toHaveTextContent("Pinned");
    expect(convictionBtn).toHaveTextContent("Conviction");
    expect(alphaBtn).toHaveTextContent("A–Z");

    // Default active: Pinned (solid Light/Dark brushed-gold)
    expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinnedBtn).toHaveAttribute("data-active", "true");
    expect(pinnedBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinnedBtn.className).toContain("bg-[#fef9eb]");
    expect(pinnedBtn.className).toContain("text-[#7c5a00]");
    expect(pinnedBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinnedBtn.className).toContain("dark:text-[#f5d57a]");
    expect(pinnedBtn.className).not.toContain("al-chip-btn");

    // Inactive solid editorial styling on Conviction & A–Z
    for (const inactiveBtn of [convictionBtn, alphaBtn]) {
      expect(inactiveBtn).toHaveAttribute("aria-pressed", "false");
      expect(inactiveBtn).toHaveAttribute("data-active", "false");
      expect(inactiveBtn.className).toContain("bg-slate-50");
      expect(inactiveBtn.className).toContain("dark:bg-[#0f172a]");
      expect(inactiveBtn.className).not.toContain("al-chip-btn");
    }
  });

  it("embeds pinned-ribbon-sort-group cleanly inside pinned-ribbon-market-filter when filters are shown", () => {
    togglePinnedTicker("LLY");
    togglePinnedTicker("9988.HK");

    render(<PinnedIdeasRibbon />);

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    const filterBar = within(ribbon).getByTestId("pinned-ribbon-market-filter");
    const sortGroup = within(filterBar).getByTestId("pinned-ribbon-sort-group");

    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort pinned ideas");
    expect(within(sortGroup).getByTestId("pinned-sort-pinned")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("reorders rendered chips highest-conviction first (with evidencePct tie-break and uncovered last) when switching to Conviction", () => {
    // Pinned newest-first: AMD (uncovered), NVDA (3.0 / 92%), MSFT (4.0 / 78%), LLY (4.0 / 91%), 0700.HK (5.0 / 85%)
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("LLY");
    togglePinnedTicker("MSFT");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AMD");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH", { conviction: 5, confidence: 0.85 })]],
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH", { conviction: 4, confidence: 0.91 })]],
      ["MSFT", [makeSignalCard("MSFT", 1, "BULLISH", { conviction: 4, confidence: 0.78 })]],
      ["NVDA", [makeSignalCard("NVDA", 1, "NEUTRAL", { conviction: 3, confidence: 0.92 })]],
    ]);

    render(<PinnedIdeasRibbon cardsByTicker={cardsByTicker} />);

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(getRenderedChipTickers(ribbon)).toEqual([
      "AMD",
      "NVDA",
      "MSFT",
      "LLY",
      "0700.HK",
    ]);

    const convictionBtn = within(ribbon).getByTestId("pinned-sort-conviction");
    fireEvent.click(convictionBtn);

    expect(convictionBtn).toHaveAttribute("aria-pressed", "true");
    expect(convictionBtn).toHaveAttribute("data-active", "true");
    expect(convictionBtn.className).toContain("border-[var(--al-gold)]");
    expect(convictionBtn.className).toContain("bg-[#fef9eb]");
    expect(convictionBtn.className).toContain("text-[#7c5a00]");
    expect(convictionBtn.className).toContain("dark:bg-[#241d0c]");
    expect(convictionBtn.className).toContain("dark:text-[#f5d57a]");
    expect(within(ribbon).getByTestId("pinned-sort-pinned")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    expect(getRenderedChipTickers(ribbon)).toEqual([
      "0700.HK",
      "LLY",
      "MSFT",
      "NVDA",
      "AMD",
    ]);
  });

  it("updates Compare Top 2 href and label dynamically when sorting by Conviction", () => {
    // Pinned newest-first: AMD (2.0), NVDA (3.0), LLY (5.0), 0700.HK (4.5)
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AMD");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH", { conviction: 4.5, confidence: 0.88 })]],
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH", { conviction: 5, confidence: 0.9 })]],
      ["NVDA", [makeSignalCard("NVDA", 1, "NEUTRAL", { conviction: 3, confidence: 0.82 })]],
      ["AMD", [makeSignalCard("AMD", 1, "BEARISH", { conviction: 2, confidence: 0.74 })]],
    ]);

    render(<PinnedIdeasRibbon cardsByTicker={cardsByTicker} />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    // Default Pinned order top 2: AMD vs NVDA
    const compareBefore = within(ribbon).getByTestId("pinned-ribbon-compare-top2");
    expect(compareBefore).toHaveTextContent("Compare AMD vs NVDA");
    expect(compareBefore).toHaveAttribute(
      "href",
      "/tickers?ticker=AMD&compare=NVDA",
    );

    // Switch to Conviction -> top 2 become LLY (5.0) vs 0700.HK (4.5)
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-conviction"));
    const compareAfter = within(ribbon).getByTestId("pinned-ribbon-compare-top2");
    expect(compareAfter).toHaveTextContent("Compare LLY vs 0700.HK");
    expect(compareAfter).toHaveAttribute(
      "href",
      "/tickers?ticker=LLY&compare=0700.HK",
    );
  });

  it("updates Blitz All (N) and per-chip 30s queue order dynamically when sorting by Conviction", () => {
    const onOpenQuickBrief = vi.fn();

    // Pinned newest-first: AMD (uncovered), NVDA (3.0), MSFT (4.0), LLY (5.0)
    togglePinnedTicker("LLY");
    togglePinnedTicker("MSFT");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("AMD");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH", { conviction: 5, confidence: 0.92 })]],
      ["MSFT", [makeSignalCard("MSFT", 1, "BULLISH", { conviction: 4, confidence: 0.84 })]],
      ["NVDA", [makeSignalCard("NVDA", 1, "NEUTRAL", { conviction: 3, confidence: 0.8 })]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    // Under default Pinned order: covered queue is [NVDA, MSFT, LLY]
    fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-blitz-all-btn"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("NVDA", [
      "NVDA",
      "MSFT",
      "LLY",
    ]);

    // Switch to Conviction -> covered queue becomes [LLY, MSFT, NVDA]
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-conviction"));

    fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-blitz-all-btn"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("LLY", [
      "LLY",
      "MSFT",
      "NVDA",
    ]);

    // Per-chip 30s button also receives the conviction-sorted queue
    fireEvent.click(within(ribbon).getByTestId("home-pinned-30s-MSFT"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("MSFT", [
      "LLY",
      "MSFT",
      "NVDA",
    ]);
  });

  it("updates Copy List (.md) Markdown row order dynamically under Conviction and A–Z sorting", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Pinned newest-first: NVDA (3.0), AAPL (4.0), LLY (5.0)
    togglePinnedTicker("LLY");
    togglePinnedTicker("AAPL");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH", { conviction: 5, confidence: 0.91 })]],
      ["AAPL", [makeSignalCard("AAPL", 1, "BULLISH", { conviction: 4, confidence: 0.85 })]],
      ["NVDA", [makeSignalCard("NVDA", 1, "NEUTRAL", { conviction: 3, confidence: 0.79 })]],
    ]);

    render(<PinnedIdeasRibbon cardsByTicker={cardsByTicker} />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    // Conviction order: LLY -> AAPL -> NVDA
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-conviction"));
    await act(async () => {
      fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-copy-btn"));
      await Promise.resolve();
    });

    const convMarkdown = copySpy.mock.calls[0]?.[0] ?? "";
    const convLlyIdx = convMarkdown.indexOf("| LLY |");
    const convAaplIdx = convMarkdown.indexOf("| AAPL |");
    const convNvdaIdx = convMarkdown.indexOf("| NVDA |");
    expect(convLlyIdx).toBeGreaterThan(-1);
    expect(convLlyIdx).toBeLessThan(convAaplIdx);
    expect(convAaplIdx).toBeLessThan(convNvdaIdx);

    // A–Z order: AAPL -> LLY -> NVDA
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-alpha"));
    await act(async () => {
      fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-copy-btn"));
      await Promise.resolve();
    });

    const alphaMarkdown = copySpy.mock.calls[1]?.[0] ?? "";
    const alphaAaplIdx = alphaMarkdown.indexOf("| AAPL |");
    const alphaLlyIdx = alphaMarkdown.indexOf("| LLY |");
    const alphaNvdaIdx = alphaMarkdown.indexOf("| NVDA |");
    expect(alphaAaplIdx).toBeGreaterThan(-1);
    expect(alphaAaplIdx).toBeLessThan(alphaLlyIdx);
    expect(alphaLlyIdx).toBeLessThan(alphaNvdaIdx);
  });

  it("reorders chips alphabetically under A–Z, syncs Compare & Blitz All, and restores pinned order on Pinned", () => {
    const onOpenQuickBrief = vi.fn();

    // Pinned newest-first: NVDA, LLY, 9988.HK, 0700.HK
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("9988.HK");
    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH")]],
      ["9988.HK", [makeSignalCard("9988.HK", 1, "BEARISH")]],
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH")]],
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH")]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const expectedAlpha = ["NVDA", "LLY", "9988.HK", "0700.HK"].sort((a, b) =>
      a.localeCompare(b),
    );

    fireEvent.click(within(ribbon).getByTestId("pinned-sort-alpha"));
    expect(within(ribbon).getByTestId("pinned-sort-alpha")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getRenderedChipTickers(ribbon)).toEqual(expectedAlpha);

    const compareAlpha = within(ribbon).getByTestId("pinned-ribbon-compare-top2");
    expect(compareAlpha).toHaveAttribute(
      "href",
      `/tickers?ticker=${encodeURIComponent(expectedAlpha[0])}&compare=${encodeURIComponent(expectedAlpha[1])}`,
    );

    fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-blitz-all-btn"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith(
      expectedAlpha[0],
      expectedAlpha,
    );

    // Switch back to Pinned -> restores newest-first pinned order
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-pinned"));
    expect(getRenderedChipTickers(ribbon)).toEqual([
      "NVDA",
      "LLY",
      "9988.HK",
      "0700.HK",
    ]);
  });

  it("fires tick desk audio only when switching sort mode and suppresses redundant audio on already-active pill clicks", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const pinnedBtn = within(ribbon).getByTestId("pinned-sort-pinned");
    const convictionBtn = within(ribbon).getByTestId("pinned-sort-conviction");
    const alphaBtn = within(ribbon).getByTestId("pinned-sort-alpha");

    // Clicking already-active Pinned suppresses audio
    fireEvent.click(pinnedBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Conviction fires tick once; second click suppresses audio
    fireEvent.click(convictionBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    soundSpy.mockClear();
    fireEvent.click(convictionBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to A–Z fires tick once; second click suppresses audio
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    soundSpy.mockClear();
    fireEvent.click(alphaBtn);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("composes Market, Noted, and In Book filters with Sort cleanly and keeps Reset filters focused on filters", () => {
    const onOpenQuickBrief = vi.fn();

    // Pinned newest-first:
    // 0700.HK (HK, noted, in-book, conv 3.5)
    // 9988.HK (HK, noted, in-book, conv 4.8)
    // NVDA    (US, noted, unowned, conv 2.5)
    // MSFT    (US, unnoted, in-book, conv 4.2)
    // LLY     (US, noted, in-book, conv 5.0)
    // AAPL    (US, noted, in-book, conv 3.0)
    togglePinnedTicker("AAPL");
    togglePinnedTicker("LLY");
    togglePinnedTicker("MSFT");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("9988.HK");
    togglePinnedTicker("0700.HK");

    saveTickerNote("AAPL", "Services cash flow");
    saveTickerNote("LLY", "GLP-1 leader");
    saveTickerNote("NVDA", "Blackwell cycle");
    saveTickerNote("9988.HK", "Cloud inflection");
    saveTickerNote("0700.HK", "WeChat ecosystem");

    upsertPortfolioHolding({ ticker: "AAPL", shares: 10, avgCost: 220 });
    upsertPortfolioHolding({ ticker: "LLY", shares: 5, avgCost: 800 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 8, avgCost: 420 });
    upsertPortfolioHolding({ ticker: "9988.HK", shares: 200, avgCost: 90 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 100, avgCost: 370 });

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["AAPL", [makeSignalCard("AAPL", 1, "BULLISH", { conviction: 3, confidence: 0.8 })]],
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH", { conviction: 5, confidence: 0.93 })]],
      ["MSFT", [makeSignalCard("MSFT", 1, "BULLISH", { conviction: 4.2, confidence: 0.87 })]],
      ["NVDA", [makeSignalCard("NVDA", 1, "NEUTRAL", { conviction: 2.5, confidence: 0.77 })]],
      ["9988.HK", [makeSignalCard("9988.HK", 1, "BULLISH", { conviction: 4.8, confidence: 0.88 })]],
      ["0700.HK", [makeSignalCard("0700.HK", 1, "NEUTRAL", { conviction: 3.5, confidence: 0.82 })]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    // Sort by Conviction + filter to US + Noted + In Book -> [LLY (5.0), AAPL (3.0)]
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-conviction"));
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-us"));
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-noted"));
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-in-book"));

    expect(getRenderedChipTickers(ribbon)).toEqual(["LLY", "AAPL"]);
    expect(within(ribbon).getByTestId("pinned-ribbon-compare-top2")).toHaveAttribute(
      "href",
      "/tickers?ticker=LLY&compare=AAPL",
    );
    fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-blitz-all-btn"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("LLY", ["LLY", "AAPL"]);

    // Switch to A–Z while US + Noted + In Book remain active -> [AAPL, LLY]
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-alpha"));
    expect(getRenderedChipTickers(ribbon)).toEqual(["AAPL", "LLY"]);

    // Switch to HKEX (both HK stocks are noted + owned) -> sorted A–Z: [0700.HK, 9988.HK]
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-hk"));
    expect(getRenderedChipTickers(ribbon)).toEqual(["0700.HK", "9988.HK"]);

    // Narrow with disjoint filter combo on a fresh 3-stock ribbon where empty filter appears -> Reset filters preserves active sort
    cleanup();
    clearPinnedTickers();
    clearTickerNotes();
    clearPortfolioState();

    togglePinnedTicker("NVDA");
    togglePinnedTicker("AAPL");
    togglePinnedTicker("LLY");
    saveTickerNote("NVDA", "Only noted");
    upsertPortfolioHolding({ ticker: "AAPL", shares: 5, avgCost: 215 });

    render(<PinnedIdeasRibbon cardsByTicker={cardsByTicker} />);
    const freshRibbon = screen.getByTestId("home-pinned-ideas-ribbon");

    fireEvent.click(within(freshRibbon).getByTestId("pinned-sort-conviction"));
    fireEvent.click(within(freshRibbon).getByTestId("pinned-filter-noted"));
    fireEvent.click(within(freshRibbon).getByTestId("pinned-filter-in-book"));

    // Sort group stays visible even at 0 visible rows because sortBy !== "pinned"
    expect(
      within(freshRibbon).getByTestId("pinned-ribbon-sort-group"),
    ).toBeInTheDocument();
    expect(
      within(freshRibbon).getByTestId("pinned-ribbon-empty-filter"),
    ).toBeInTheDocument();

    // Reset filters restores all 3 chips while keeping Conviction sort active ([LLY, AAPL, NVDA])
    fireEvent.click(
      within(freshRibbon).getByTestId("pinned-ribbon-reset-filters-btn"),
    );
    expect(
      within(freshRibbon).getByTestId("pinned-sort-conviction"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedChipTickers(freshRibbon)).toEqual([
      "LLY",
      "AAPL",
      "NVDA",
    ]);
  });

  it("enforces print:hidden, mobile-safe wrapping, zero nested interactive controls, zero .al-glass, zero backdrop-blur, and zero .al-chip-btn", () => {
    // 1. Standalone sort toolbar (single market, no filters)
    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH", { conviction: 5, confidence: 0.9 })]],
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH", { conviction: 4, confidence: 0.85 })]],
      ["0700.HK", [makeSignalCard("0700.HK", 1, "NEUTRAL", { conviction: 3, confidence: 0.8 })]],
    ]);

    const { rerender } = render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={vi.fn()}
      />,
    );

    const standaloneRibbon = screen.getByTestId("home-pinned-ideas-ribbon");
    const standaloneSort = within(standaloneRibbon).getByTestId(
      "pinned-ribbon-sort-group",
    );
    expect(standaloneSort.className).toContain("al-print-hide");
    expect(standaloneSort.className).toContain("print:hidden");
    expect(standaloneSort.className).toContain("min-w-0");
    expect(standaloneSort.className).toContain("max-w-full");
    expect(standaloneSort.className).toContain("flex-wrap");
    expect(standaloneRibbon.innerHTML).not.toContain("al-glass");
    expect(standaloneRibbon.innerHTML).not.toContain("backdrop-blur");
    expect(standaloneRibbon.innerHTML).not.toContain("al-chip-btn");
    expect(standaloneRibbon.querySelectorAll("a a")).toHaveLength(0);
    expect(standaloneRibbon.querySelectorAll("a button")).toHaveLength(0);
    expect(standaloneRibbon.querySelectorAll("button a")).toHaveLength(0);

    // 2. Embedded sort toolbar inside filter bar (mixed markets + Noted + In Book)
    act(() => {
      togglePinnedTicker("0700.HK");
      saveTickerNote("LLY", "Core thesis");
      upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 130 });
    });
    rerender(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={vi.fn()}
      />,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    const filterBar = within(ribbon).getByTestId("pinned-ribbon-market-filter");
    const sortGroup = within(filterBar).getByTestId("pinned-ribbon-sort-group");

    expect(sortGroup.className).toContain("al-print-hide");
    expect(sortGroup.className).toContain("print:hidden");
    expect(sortGroup.className).toContain("min-w-0");
    expect(sortGroup.className).toContain("max-w-full");
    expect(sortGroup.className).toContain("flex-wrap");

    for (const id of [
      "pinned-sort-pinned",
      "pinned-sort-conviction",
      "pinned-sort-alpha",
    ]) {
      const btn = within(sortGroup).getByTestId(id);
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.closest("a")).toBeNull();
    }

    expect(ribbon.className).not.toContain("al-glass");
    expect(ribbon.innerHTML).not.toContain("al-glass");
    expect(ribbon.innerHTML).not.toContain("backdrop-blur");
    expect(ribbon.innerHTML).not.toContain("al-chip-btn");
    expect(ribbon.querySelectorAll("a a")).toHaveLength(0);
    expect(ribbon.querySelectorAll("a button")).toHaveLength(0);
    expect(ribbon.querySelectorAll("button a")).toHaveLength(0);
  });
});
