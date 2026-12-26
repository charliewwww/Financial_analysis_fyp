/**
 * 117th Vitest Suite — Cycle 157 Track 157C:
 * CommuteBriefPanel 1-Click Triage Velocity Controls (`Mark All Done` & `Reset`):
 * 1. Initial 0 / N state shows `Mark All Done` and hides `Reset`.
 * 2. Clicking `Mark All Done` marks all active triage tickers reviewed via
 *    `commute-review-store`, fires `playDeskSound("complete")`, updates progress
 *    to `100% · All reviewed` (emerald), hides `Mark All Done`, and reveals `Reset`.
 * 3. Clicking `Reset` clears active triage reviewed state, fires
 *    `playDeskSound("tick")`, resets progress to `0%`, hides `Reset`, and restores
 *    `Mark All Done`.
 * 4. Partial reviewed state (`1 / N`) shows BOTH `Mark All Done` and `Reset`.
 * 5. Respects active market scope (`US Only`, `HKEX Only`, `US + HKEX`) and triage
 *    bucket filters without cross-contaminating out-of-scope reviewed tickers.
 * 6. Interacts cleanly with `Unreviewed (N)` filter auto-clearing (zero stale empty states).
 * 7. Enforces `print:hidden`, brushed-gold Light/Dark contrast classes, mobile-safe
 *    wrapping, zero duplicate checkmarks, and static + DOM zero `.al-glass` / zero
 *    `backdrop-blur` guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CommuteBriefPanel,
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
} from "@/components/CommuteBriefPanel";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearLastSeenSnapshots } from "@/lib/thesis-drift-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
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

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  createBatch: vi.fn(),
}));

let nextCardId = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-157c-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} upcoming earnings watchpoint.`,
    key_risk: `${ticker} downside invalidation risk.`,
    confidence: 0.86,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-23T00:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

/**
 * 4 cross-market tickers spanning US (2) + HKEX (2) and Action / Watch / Ignore buckets:
 * - NVDA (US, Action / Review)
 * - MSFT (US, Watch Levels — split bull/bear)
 * - 0700.HK (HKEX, Action / Review)
 * - 9988.HK (HKEX, Safe to Ignore — neutral)
 */
function buildTriageActionCards(): SignalCard[] {
  return [
    makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.9 }),
    makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.88 }),

    makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("MSFT", 2, "BEARISH", 4, { confidence: 0.84 }),

    makeCard("0700.HK", 1, "BULLISH", 5, { confidence: 0.9 }),
    makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),

    makeCard("9988.HK", 1, "NEUTRAL", 2, { confidence: 0.8 }),
    makeCard("9988.HK", 2, "NEUTRAL", 2, { confidence: 0.78 }),
  ];
}

function seedReviewedTickers(tickers: string[]): string {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(tickers));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  return key;
}

function readStoredReviewedTickers(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

const FIXED_NOW = new Date("2026-12-23T00:15:00Z");

beforeEach(() => {
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
});

afterEach(() => {
  cleanup();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  vi.restoreAllMocks();
});

describe("Cycle 157 Track 157C — CommuteBriefPanel 1-Click Mark All Done & Reset Triage Actions", () => {
  it("renders commute-triage-progress with Mark All Done visible and Reset hidden when 0 / N setups are reviewed", () => {
    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const progress = screen.getByTestId("commute-triage-progress");
    expect(progress).toHaveTextContent("Reviewed 0 / 4 setups");
    expect(progress).toHaveAttribute("data-complete", "false");
    expect(progress).toHaveAttribute("data-reviewed-count", "0");
    expect(progress).toHaveAttribute("data-total-count", "4");

    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("0%");

    const markAllBtn = within(progress).getByTestId(
      "commute-mark-all-reviewed-btn",
    );
    expect(markAllBtn).toBeInTheDocument();
    expect(markAllBtn).toHaveTextContent("Mark All Done");
    expect(
      within(progress).queryByTestId("commute-reset-reviewed-btn"),
    ).not.toBeInTheDocument();

    const fill = within(progress).getByTestId("commute-triage-progress-fill");
    expect(fill.style.width).toBe("0%");
    expect(fill).toHaveAttribute("data-tone", "gold");
  });

  it("marks all active triage tickers reviewed on Mark All Done click, fires complete sound, reaches 100% emerald, hides Mark All Done, and reveals Reset", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const progress = within(panel).getByTestId("commute-triage-progress");

    fireEvent.click(
      within(progress).getByTestId("commute-mark-all-reviewed-btn"),
    );

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    expect(progress).toHaveTextContent("Reviewed 4 / 4 setups");
    expect(progress).toHaveAttribute("data-complete", "true");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("100% · All reviewed");

    const fill = within(progress).getByTestId("commute-triage-progress-fill");
    expect(fill.style.width).toBe("100%");
    expect(fill).toHaveAttribute("data-tone", "emerald");

    expect(
      within(progress).queryByTestId("commute-mark-all-reviewed-btn"),
    ).not.toBeInTheDocument();
    const resetBtn = within(progress).getByTestId("commute-reset-reviewed-btn");
    expect(resetBtn).toBeInTheDocument();
    expect(resetBtn).toHaveTextContent("Reset");

    const stored = readStoredReviewedTickers().sort();
    expect(stored).toEqual(["0700.HK", "9988.HK", "MSFT", "NVDA"]);
    expect(within(panel).getAllByTestId("commute-reviewed-check")).toHaveLength(
      4,
    );
  });

  it("clears reviewed status on Reset click, fires tick sound, resets progress to 0%, hides Reset, and restores Mark All Done", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const storageKey = seedReviewedTickers([
      "NVDA",
      "MSFT",
      "0700.HK",
      "9988.HK",
    ]);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const progress = within(panel).getByTestId("commute-triage-progress");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("100% · All reviewed");
    expect(
      within(progress).queryByTestId("commute-mark-all-reviewed-btn"),
    ).not.toBeInTheDocument();

    fireEvent.click(within(progress).getByTestId("commute-reset-reviewed-btn"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(progress).toHaveTextContent("Reviewed 0 / 4 setups");
    expect(progress).toHaveAttribute("data-complete", "false");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("0%");
    expect(
      within(progress).getByTestId("commute-triage-progress-fill").style.width,
    ).toBe("0%");
    expect(
      within(progress).getByTestId("commute-triage-progress-fill"),
    ).toHaveAttribute("data-tone", "gold");

    expect(
      within(progress).queryByTestId("commute-reset-reviewed-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(progress).getByTestId("commute-mark-all-reviewed-btn"),
    ).toBeInTheDocument();
    expect(
      within(panel).queryAllByTestId("commute-reviewed-check"),
    ).toHaveLength(0);
    expect(window.localStorage.getItem(storageKey)).toBeNull();
  });

  it("shows BOTH Mark All Done and Reset in partial reviewed state (1 / N) and marks only remaining tickers on Mark All Done", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    seedReviewedTickers(["NVDA"]);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const progress = screen.getByTestId("commute-triage-progress");
    expect(progress).toHaveTextContent("Reviewed 1 / 4 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("25%");

    const markAllBtn = within(progress).getByTestId(
      "commute-mark-all-reviewed-btn",
    );
    const resetBtn = within(progress).getByTestId("commute-reset-reviewed-btn");
    expect(markAllBtn).toBeInTheDocument();
    expect(resetBtn).toBeInTheDocument();

    fireEvent.click(markAllBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(progress).toHaveTextContent("Reviewed 4 / 4 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("100% · All reviewed");
    expect(readStoredReviewedTickers().sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "MSFT",
      "NVDA",
    ]);
    expect(
      within(progress).queryByTestId("commute-mark-all-reviewed-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(progress).getByTestId("commute-reset-reviewed-btn"),
    ).toBeInTheDocument();
  });

  it("resets partial reviewed state (1 / N) directly back to 0 / N on Reset click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    seedReviewedTickers(["0700.HK"]);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const progress = screen.getByTestId("commute-triage-progress");
    expect(progress).toHaveTextContent("Reviewed 1 / 4 setups");

    fireEvent.click(within(progress).getByTestId("commute-reset-reviewed-btn"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(progress).toHaveTextContent("Reviewed 0 / 4 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("0%");
    expect(readStoredReviewedTickers()).toEqual([]);
    expect(
      within(progress).queryByTestId("commute-reset-reviewed-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(progress).getByTestId("commute-mark-all-reviewed-btn"),
    ).toBeInTheDocument();
  });

  it("respects HKEX Only scope: Mark All Done reviews only HKEX setups without marking US setups", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="hk"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(within(panel).getByTestId("commute-scope-active"));

    const progress = within(panel).getByTestId("commute-triage-progress");
    expect(progress).toHaveTextContent("Reviewed 0 / 2 setups");

    fireEvent.click(
      within(progress).getByTestId("commute-mark-all-reviewed-btn"),
    );

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(progress).toHaveTextContent("Reviewed 2 / 2 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("100% · All reviewed");
    expect(readStoredReviewedTickers().sort()).toEqual(["0700.HK", "9988.HK"]);

    // Switch back to combined US + HKEX -> 2 / 4 reviewed (US untouched!)
    fireEvent.click(within(panel).getByTestId("commute-scope-combined"));
    expect(progress).toHaveTextContent("Reviewed 2 / 4 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("50%");
    expect(
      within(progress).getByTestId("commute-mark-all-reviewed-btn"),
    ).toBeInTheDocument();
    expect(
      within(progress).getByTestId("commute-reset-reviewed-btn"),
    ).toBeInTheDocument();
  });

  it("respects US Only scope: Mark All Done reviews only US setups without marking HKEX setups", () => {
    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(within(panel).getByTestId("commute-scope-active"));

    const progress = within(panel).getByTestId("commute-triage-progress");
    expect(progress).toHaveTextContent("Reviewed 0 / 2 setups");

    fireEvent.click(
      within(progress).getByTestId("commute-mark-all-reviewed-btn"),
    );

    expect(progress).toHaveTextContent("Reviewed 2 / 2 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("100% · All reviewed");
    expect(readStoredReviewedTickers().sort()).toEqual(["MSFT", "NVDA"]);

    fireEvent.click(within(panel).getByTestId("commute-scope-combined"));
    expect(progress).toHaveTextContent("Reviewed 2 / 4 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("50%");
  });

  it("respects active market scope on Reset: resetting HKEX Only preserves already-reviewed US tickers", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    seedReviewedTickers(["NVDA", "0700.HK", "9988.HK"]);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="hk"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(within(panel).getByTestId("commute-scope-active"));

    const progress = within(panel).getByTestId("commute-triage-progress");
    expect(progress).toHaveTextContent("Reviewed 2 / 2 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("100% · All reviewed");

    fireEvent.click(within(progress).getByTestId("commute-reset-reviewed-btn"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(progress).toHaveTextContent("Reviewed 0 / 2 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("0%");
    expect(readStoredReviewedTickers()).toEqual(["NVDA"]);

    // Returning to combined US + HKEX confirms NVDA remained reviewed
    fireEvent.click(within(panel).getByTestId("commute-scope-combined"));
    expect(progress).toHaveTextContent("Reviewed 1 / 4 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("25%");
    expect(
      within(within(panel).getByTestId("commute-row-NVDA")).getByTestId(
        "commute-reviewed-check",
      ),
    ).toBeInTheDocument();
  });

  it("scopes Mark All Done and Reset accurately to the active triage bucket filter (Action / Review vs All)", () => {
    seedReviewedTickers(["MSFT"]); // Watch Levels row already reviewed

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const triageGroup = within(panel).getByRole("group", {
      name: /action triage buckets/i,
    });
    const progress = within(panel).getByTestId("commute-triage-progress");

    // Switch to Action / Review (NVDA + 0700.HK -> 0 / 2 reviewed)
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Action \/ Review/i }),
    );
    expect(progress).toHaveTextContent("Reviewed 0 / 2 setups");
    expect(
      within(progress).queryByTestId("commute-reset-reviewed-btn"),
    ).not.toBeInTheDocument();

    // Mark All Done marks only Action rows (NVDA + 0700.HK), preserving MSFT
    fireEvent.click(
      within(progress).getByTestId("commute-mark-all-reviewed-btn"),
    );
    expect(progress).toHaveTextContent("Reviewed 2 / 2 setups");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("100% · All reviewed");
    expect(readStoredReviewedTickers().sort()).toEqual([
      "0700.HK",
      "MSFT",
      "NVDA",
    ]);

    // Reset inside Action / Review unmarks NVDA & 0700.HK while preserving MSFT in Watch
    fireEvent.click(within(progress).getByTestId("commute-reset-reviewed-btn"));
    expect(progress).toHaveTextContent("Reviewed 0 / 2 setups");
    expect(readStoredReviewedTickers()).toEqual(["MSFT"]);

    fireEvent.click(within(triageGroup).getByRole("button", { name: /All 4/i }));
    expect(progress).toHaveTextContent("Reviewed 1 / 4 setups");
  });

  it("interacts cleanly with Unreviewed (N) filter on Mark All Done: auto-clears filter with zero stale empty states", () => {
    seedReviewedTickers(["NVDA"]);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const unreviewedBtn = within(panel).getByTestId(
      "commute-unreviewed-filter-btn",
    );
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (3)");

    fireEvent.click(unreviewedBtn);
    expect(unreviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();

    // Click Mark All Done while Unreviewed filter is active
    fireEvent.click(
      within(panel).getByTestId("commute-mark-all-reviewed-btn"),
    );

    // Unreviewed filter hides, zero stale empty state, all 4 reviewed rows remain visible
    expect(
      within(panel).queryByTestId("commute-unreviewed-filter-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-empty-state"),
    ).not.toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-MSFT")).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-9988.HK"),
    ).toBeInTheDocument();
  });

  it("interacts cleanly with Unreviewed (N) filter on Reset: auto-clears filter and keeps it OFF when a new ticker is later reviewed", () => {
    seedReviewedTickers(["NVDA"]);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(within(panel).getByTestId("commute-unreviewed-filter-btn"));
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();

    fireEvent.click(within(panel).getByTestId("commute-reset-reviewed-btn"));

    expect(
      within(panel).queryByTestId("commute-unreviewed-filter-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByTestId("commute-empty-state"),
    ).not.toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();

    // Reviewing another ticker afterwards starts with Unreviewed filter cleanly OFF
    act(() => {
      seedReviewedTickers(["MSFT"]);
    });
    const reappearedUnreviewed = within(panel).getByTestId(
      "commute-unreviewed-filter-btn",
    );
    expect(reappearedUnreviewed).toHaveAttribute("aria-pressed", "false");
    expect(within(panel).getByTestId("commute-row-MSFT")).toBeInTheDocument();
  });

  it("clears active Unreviewed (N) filter when marking a single triage bucket 100% done so no empty state flashes", () => {
    seedReviewedTickers(["MSFT"]);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    const triageGroup = within(panel).getByRole("group", {
      name: /action triage buckets/i,
    });

    fireEvent.click(within(panel).getByTestId("commute-unreviewed-filter-btn"));
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Action \/ Review/i }),
    );
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();

    fireEvent.click(
      within(panel).getByTestId("commute-mark-all-reviewed-btn"),
    );

    expect(
      within(panel).queryByTestId("commute-empty-state"),
    ).not.toBeInTheDocument();
    expect(within(panel).getByTestId("commute-row-NVDA")).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-row-0700.HK"),
    ).toBeInTheDocument();
    expect(
      within(panel).getByTestId("commute-unreviewed-filter-btn"),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("omits triage controls while loading or empty and uses singular grammar for a 1-setup brief", () => {
    const cards = buildTriageActionCards();
    const loadingView = render(
      <CommuteBriefPanel cards={cards} activeMarket="us" isLoading />,
    );
    expect(
      screen.queryByTestId("commute-mark-all-reviewed-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-reset-reviewed-btn"),
    ).not.toBeInTheDocument();
    loadingView.unmount();

    const emptyView = render(
      <CommuteBriefPanel cards={[]} activeMarket="us" />,
    );
    expect(
      screen.queryByTestId("commute-triage-progress"),
    ).not.toBeInTheDocument();
    emptyView.unmount();

    render(
      <CommuteBriefPanel
        cards={[makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.9 })]}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const progress = screen.getByTestId("commute-triage-progress");
    expect(progress).toHaveTextContent("Reviewed 0 / 1 setup");
    fireEvent.click(
      within(progress).getByTestId("commute-mark-all-reviewed-btn"),
    );
    expect(progress).toHaveTextContent("Reviewed 1 / 1 setup");
    expect(
      within(progress).getByTestId("commute-triage-progress-pct"),
    ).toHaveTextContent("100% · All reviewed");
  });

  it("verifies print:hidden, brushed-gold Light/Dark contrast classes, editorial Reset pill styling, and mobile-safe layout classes", () => {
    seedReviewedTickers(["NVDA"]);

    render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const progress = screen.getByTestId("commute-triage-progress");
    const controls = within(progress).getByTestId(
      "commute-triage-progress-controls",
    );
    const markAllBtn = within(progress).getByTestId(
      "commute-mark-all-reviewed-btn",
    );
    const resetBtn = within(progress).getByTestId("commute-reset-reviewed-btn");

    // Print safety & mobile-safe flex-wrap cluster
    expect(progress).toHaveClass("print:hidden");
    expect(controls).toHaveClass(
      "flex",
      "flex-wrap",
      "items-center",
      "gap-1.5",
      "print:hidden",
      "min-w-0",
      "max-w-full",
    );
    expect(markAllBtn).toHaveClass("print:hidden");
    expect(resetBtn).toHaveClass("print:hidden");

    // Brushed-gold Light & Dark contrast pill classes on Mark All Done
    expect(markAllBtn.className).toContain("rounded-full");
    expect(markAllBtn.className).toContain("border-[var(--al-gold)]");
    expect(markAllBtn.className).toContain("bg-[#fef9eb]");
    expect(markAllBtn.className).toContain("text-[#7c5a00]");
    expect(markAllBtn.className).toContain("hover:bg-[#fdf2d0]");
    expect(markAllBtn.className).toContain("dark:bg-[#241d0c]");
    expect(markAllBtn.className).toContain("dark:text-[#f5d57a]");
    expect(markAllBtn.className).toContain("dark:hover:bg-[#312811]");
    expect(markAllBtn.className).toContain("cursor-pointer");

    // Solid editorial outline pill classes on Reset
    expect(resetBtn.className).toContain("rounded-full");
    expect(resetBtn.className).toContain("border-[var(--al-outline)]");
    expect(resetBtn.className).toContain("bg-white");
    expect(resetBtn.className).toContain("dark:bg-[#161e2e]");
    expect(resetBtn.className).toContain("text-[var(--al-on-surface-muted)]");
    expect(resetBtn.className).toContain("cursor-pointer");
  });

  it("enforces zero duplicate checkmarks and static + DOM zero .al-glass / zero backdrop-blur across 0%, partial, and 100% states", () => {
    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/CommuteBriefPanel.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/backdrop-blur/);

    const { container } = render(
      <CommuteBriefPanel
        cards={buildTriageActionCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const progress = screen.getByTestId("commute-triage-progress");

    // 0% state: zero checkmarks on Mark All Done button & zero glass/blur in DOM
    const markAllBtn = within(progress).getByTestId(
      "commute-mark-all-reviewed-btn",
    );
    expect(markAllBtn.textContent).not.toContain("✓");
    expect(markAllBtn.querySelectorAll("svg")).toHaveLength(0);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // 100% state: exactly 1 Check SVG in progress header, zero duplicate ✓ ✓, 1 check per row
    fireEvent.click(markAllBtn);
    const resetBtn = within(progress).getByTestId("commute-reset-reviewed-btn");
    expect(resetBtn.textContent).not.toContain("✓");
    expect(resetBtn.querySelectorAll("svg")).toHaveLength(0);
    expect(progress.querySelectorAll("svg")).toHaveLength(1);
    expect(progress.textContent ?? "").not.toMatch(/✓\s*✓/);

    const rowChecks = within(
      screen.getByTestId("commute-brief-panel"),
    ).getAllByTestId("commute-reviewed-check");
    expect(rowChecks).toHaveLength(4);
    for (const check of rowChecks) {
      expect(check.textContent?.trim()).toBe("✓");
    }

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();
  });

  it("persists Mark All Done and Reset state cleanly across component unmount and remount", () => {
    const cards = buildTriageActionCards();
    const firstRender = render(
      <CommuteBriefPanel cards={cards} activeMarket="us" now={FIXED_NOW} />,
    );

    fireEvent.click(screen.getByTestId("commute-mark-all-reviewed-btn"));
    expect(screen.getByTestId("commute-triage-progress-pct")).toHaveTextContent(
      "100% · All reviewed",
    );
    firstRender.unmount();

    // Remount -> stays 100% reviewed with Mark All Done hidden and Reset visible
    const secondRender = render(
      <CommuteBriefPanel cards={cards} activeMarket="us" now={FIXED_NOW} />,
    );
    expect(screen.getByTestId("commute-triage-progress-pct")).toHaveTextContent(
      "100% · All reviewed",
    );
    expect(
      screen.queryByTestId("commute-mark-all-reviewed-btn"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("commute-reset-reviewed-btn"));
    secondRender.unmount();

    // Remount after Reset -> stays cleanly at 0% with Mark All Done visible and Reset hidden
    render(
      <CommuteBriefPanel cards={cards} activeMarket="us" now={FIXED_NOW} />,
    );
    expect(screen.getByTestId("commute-triage-progress-pct")).toHaveTextContent(
      "0%",
    );
    expect(
      screen.getByTestId("commute-mark-all-reviewed-btn"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-reset-reviewed-btn"),
    ).not.toBeInTheDocument();
  });
});
