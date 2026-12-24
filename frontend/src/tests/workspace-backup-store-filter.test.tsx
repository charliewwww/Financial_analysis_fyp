/**
 * Cycle 165 Track 165B (139th Vitest suite — 18 focused tests):
 * WorkspaceBackupCard 9-Store Inventory Filter (`All / Populated / Empty`)
 * - 7 pure unit tests for `filterWorkspaceStoreInventory`
 * - 11 component tests for `workspace-store-filter-bar`, mixed-state gating,
 *   brushed-gold active pills, tick audio suppression, auto-disengage without
 *   useEffect setState, reactive store count updates, full 9-store export
 *   preservation, print/mobile hygiene, and zero `.al-glass` / `backdrop-blur`
 *   / `.al-chip-btn` enforcement.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  filterWorkspaceStoreInventory,
  WorkspaceBackupCard,
  type WorkspaceStoreInventoryItem,
} from "@/components/WorkspaceBackupCard";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import { seedGuidedHkUsDemoWorkspace } from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import {
  DESK_WEIGHTS_CHANGE_EVENT,
  DESK_WEIGHTS_STORAGE_KEY,
  validateAndParseWorkspaceBackup,
} from "@/lib/workspace-backup";

function resetAllPersonalStores() {
  window.localStorage.clear();
  clearPortfolioState();
  clearTradeJournal();
  clearDisciplineHistory();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  window.dispatchEvent(new Event(DESK_WEIGHTS_CHANGE_EVENT));
}

function getRenderedStoreTiles(): HTMLElement[] {
  const inventory = screen.getByTestId("workspace-store-inventory");
  return Array.from(
    inventory.querySelectorAll<HTMLElement>(
      '[data-testid^="workspace-store-item-"]',
    ),
  );
}

function getRenderedStoreIds(): string[] {
  return getRenderedStoreTiles().map(
    (el) => el.dataset.testid?.replace("workspace-store-item-", "") ?? "",
  );
}

function makeInventoryItem(
  overrides: Partial<WorkspaceStoreInventoryItem> & {
    id: string;
    active: boolean;
  },
): WorkspaceStoreInventoryItem {
  return {
    label: overrides.id,
    status: overrides.active ? "2 items" : "0 items",
    tone: overrides.active ? "emerald" : "muted",
    ...overrides,
  };
}

beforeEach(() => {
  resetAllPersonalStores();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  resetAllPersonalStores();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests for filterWorkspaceStoreInventory (7 tests) ───────────

describe("filterWorkspaceStoreInventory (pure unit tests)", () => {
  const mixedItems: WorkspaceStoreInventoryItem[] = [
    makeInventoryItem({ id: "holdings", label: "Holdings", active: true }),
    makeInventoryItem({
      id: "trade-journal",
      label: "Trade Journal",
      active: false,
    }),
    makeInventoryItem({
      id: "discipline-streak",
      label: "Discipline Streak",
      active: true,
    }),
    makeInventoryItem({
      id: "risk-rules",
      label: "Risk Rules",
      active: true,
      tone: "gold",
      status: "Custom",
    }),
    makeInventoryItem({
      id: "desk-weights",
      label: "Desk Weights",
      active: false,
      status: "Default",
    }),
  ];

  it('1. returns all items in original order for default and explicit "all" filter as a fresh array', () => {
    const implicit = filterWorkspaceStoreInventory(mixedItems);
    const explicit = filterWorkspaceStoreInventory(mixedItems, "all");

    expect(implicit).toEqual(mixedItems);
    expect(explicit).toEqual(mixedItems);
    expect(implicit).not.toBe(mixedItems);
    expect(explicit).not.toBe(mixedItems);
  });

  it('2. filters strictly to active === true items when filter is "active"', () => {
    const result = filterWorkspaceStoreInventory(mixedItems, "active");

    expect(result.map((item) => item.id)).toEqual([
      "holdings",
      "discipline-streak",
      "risk-rules",
    ]);
    expect(result.every((item) => item.active === true)).toBe(true);
    expect(result).not.toBe(mixedItems);
  });

  it('3. filters strictly to active === false items when filter is "empty"', () => {
    const result = filterWorkspaceStoreInventory(mixedItems, "empty");

    expect(result.map((item) => item.id)).toEqual([
      "trade-journal",
      "desk-weights",
    ]);
    expect(result.every((item) => item.active === false)).toBe(true);
    expect(result).not.toBe(mixedItems);
  });

  it("4. handles an all-active list cleanly across all, active, and empty modes", () => {
    const allActive = [
      makeInventoryItem({ id: "holdings", active: true }),
      makeInventoryItem({ id: "pinned-ideas", active: true }),
      makeInventoryItem({ id: "private-notebook", active: true }),
    ];

    expect(filterWorkspaceStoreInventory(allActive, "all")).toEqual(allActive);
    expect(filterWorkspaceStoreInventory(allActive, "active")).toEqual(
      allActive,
    );
    expect(filterWorkspaceStoreInventory(allActive, "empty")).toEqual([]);
  });

  it("5. handles an all-empty list cleanly across all, active, and empty modes", () => {
    const allEmpty = [
      makeInventoryItem({ id: "holdings", active: false }),
      makeInventoryItem({ id: "price-alerts", active: false }),
      makeInventoryItem({ id: "desk-weights", active: false }),
    ];

    expect(filterWorkspaceStoreInventory(allEmpty, "all")).toEqual(allEmpty);
    expect(filterWorkspaceStoreInventory(allEmpty, "active")).toEqual([]);
    expect(filterWorkspaceStoreInventory(allEmpty, "empty")).toEqual(allEmpty);
  });

  it("6. returns a fresh empty array for an empty input across every filter mode", () => {
    const emptyInput: WorkspaceStoreInventoryItem[] = [];

    const allRes = filterWorkspaceStoreInventory(emptyInput, "all");
    const activeRes = filterWorkspaceStoreInventory(emptyInput, "active");
    const emptyRes = filterWorkspaceStoreInventory(emptyInput, "empty");

    expect(allRes).toEqual([]);
    expect(activeRes).toEqual([]);
    expect(emptyRes).toEqual([]);
    expect(allRes).not.toBe(emptyInput);
    expect(activeRes).not.toBe(emptyInput);
    expect(emptyRes).not.toBe(emptyInput);
  });

  it("7. never mutates deeply frozen input arrays or items and always returns fresh references", () => {
    const frozenInput = Object.freeze([
      Object.freeze(makeInventoryItem({ id: "holdings", active: true })),
      Object.freeze(makeInventoryItem({ id: "trade-journal", active: false })),
      Object.freeze(makeInventoryItem({ id: "pinned-ideas", active: true })),
    ]);

    const snapshotBefore = frozenInput.map((item) => ({ ...item }));

    const rAll = filterWorkspaceStoreInventory(frozenInput, "all");
    const rActive = filterWorkspaceStoreInventory(frozenInput, "active");
    const rEmpty = filterWorkspaceStoreInventory(frozenInput, "empty");

    expect(rAll).not.toBe(frozenInput);
    expect(rActive).not.toBe(frozenInput);
    expect(rEmpty).not.toBe(frozenInput);
    expect(rAll.map((i) => i.id)).toEqual([
      "holdings",
      "trade-journal",
      "pinned-ideas",
    ]);
    expect(rActive.map((i) => i.id)).toEqual(["holdings", "pinned-ideas"]);
    expect(rEmpty.map((i) => i.id)).toEqual(["trade-journal"]);
    expect(frozenInput).toEqual(snapshotBefore);
  });
});

// ── 2. Component Tests for WorkspaceBackupCard 9-Store Filter (11 tests) ─────

describe("WorkspaceBackupCard 9-Store Inventory Filter Strip (component tests)", () => {
  it("8. hides workspace-store-filter-bar on a clean/empty workspace (0 populated) and renders all 9 store tiles", () => {
    render(<WorkspaceBackupCard />);

    expect(
      screen.queryByTestId("workspace-store-filter-bar"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("workspace-store-filter-count"),
    ).not.toBeInTheDocument();

    const tiles = getRenderedStoreTiles();
    expect(tiles).toHaveLength(9);
    expect(
      tiles.every((tile) => tile.getAttribute("data-store-active") === "false"),
    ).toBe(true);
  });

  it("9. appears directly above workspace-store-inventory once >=1 (and <9) stores are populated with All (9) brushed-gold active", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
      currency: "USD",
    });
    togglePinnedTicker("LLY");

    render(<WorkspaceBackupCard />);

    const bar = screen.getByTestId("workspace-store-filter-bar");
    const inventory = screen.getByTestId("workspace-store-inventory");
    expect(bar.nextElementSibling).toBe(inventory);

    const group = screen.getByTestId("workspace-store-filter-group");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute("aria-label", "Filter workspace stores");

    const allPill = screen.getByTestId("workspace-store-filter-all");
    const activePill = screen.getByTestId("workspace-store-filter-active");
    const emptyPill = screen.getByTestId("workspace-store-filter-empty");

    expect(allPill).toHaveTextContent("All (9)");
    expect(activePill).toHaveTextContent("Populated (2)");
    expect(emptyPill).toHaveTextContent("Empty (7)");

    expect(allPill).toHaveAttribute("aria-pressed", "true");
    expect(allPill).toHaveAttribute("data-active", "true");
    expect(allPill.className).toContain("border-[var(--al-gold)]");
    expect(allPill.className).toContain("bg-[#fef9eb]");
    expect(allPill.className).toContain("text-[#7c5a00]");
    expect(allPill.className).toContain("dark:bg-[#241d0c]");
    expect(allPill.className).toContain("dark:text-[#f5d57a]");

    for (const inactivePill of [activePill, emptyPill]) {
      expect(inactivePill).toHaveAttribute("aria-pressed", "false");
      expect(inactivePill).toHaveAttribute("data-active", "false");
      expect(inactivePill.className).toContain("border-[var(--al-outline)]");
      expect(inactivePill.className).toContain("bg-slate-50");
      expect(inactivePill.className).toContain("dark:bg-[#1e293b]");
    }

    expect(
      screen.queryByTestId("workspace-store-filter-count"),
    ).not.toBeInTheDocument();
    expect(getRenderedStoreTiles()).toHaveLength(9);
  });

  it("10. clicking Populated (N) renders strictly active store tiles, shows Showing N of 9 stores, and fires tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 390,
      currency: "HKD",
    });
    togglePinnedTicker("9988.HK");
    saveTickerNote("0700.HK", "Cloud & gaming margin inflection");

    render(<WorkspaceBackupCard />);

    const activePill = screen.getByTestId("workspace-store-filter-active");
    expect(activePill).toHaveTextContent("Populated (3)");

    fireEvent.click(activePill);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);

    expect(activePill).toHaveAttribute("aria-pressed", "true");
    expect(activePill).toHaveAttribute("data-active", "true");
    expect(activePill.className).toContain("border-[var(--al-gold)]");
    expect(activePill.className).toContain("bg-[#fef9eb]");
    expect(activePill.className).toContain("text-[#7c5a00]");
    expect(activePill.className).toContain("dark:bg-[#241d0c]");
    expect(activePill.className).toContain("dark:text-[#f5d57a]");

    expect(screen.getByTestId("workspace-store-filter-all")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("workspace-store-filter-count")).toHaveTextContent(
      "Showing 3 of 9 stores",
    );

    const tiles = getRenderedStoreTiles();
    expect(tiles).toHaveLength(3);
    expect(
      tiles.every((tile) => tile.getAttribute("data-store-active") === "true"),
    ).toBe(true);
    expect(getRenderedStoreIds()).toEqual([
      "holdings",
      "pinned-ideas",
      "private-notebook",
    ]);
  });

  it("11. clicking Empty (M) renders strictly inactive store tiles and shows Showing M of 9 stores", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const fixedNow = new Date("2026-12-24T06:00:00.000Z");
    // Guided demo seeds 7 active stores, leaving Commute Triage & Desk Weights empty (2 empty)
    seedGuidedHkUsDemoWorkspace(fixedNow);

    render(<WorkspaceBackupCard now={fixedNow} />);

    const emptyPill = screen.getByTestId("workspace-store-filter-empty");
    expect(emptyPill).toHaveTextContent("Empty (2)");

    fireEvent.click(emptyPill);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(emptyPill).toHaveAttribute("aria-pressed", "true");
    expect(emptyPill).toHaveAttribute("data-active", "true");
    expect(emptyPill.className).toContain("border-[var(--al-gold)]");
    expect(emptyPill.className).toContain("bg-[#fef9eb]");
    expect(emptyPill.className).toContain("dark:bg-[#241d0c]");

    expect(screen.getByTestId("workspace-store-filter-count")).toHaveTextContent(
      "Showing 2 of 9 stores",
    );

    const tiles = getRenderedStoreTiles();
    expect(tiles).toHaveLength(2);
    expect(
      tiles.every((tile) => tile.getAttribute("data-store-active") === "false"),
    ).toBe(true);
    expect(getRenderedStoreIds()).toEqual(["commute-triage", "desk-weights"]);
  });

  it("12. suppresses tick audio when clicking an already-active filter pill", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 5,
      avgCost: 420,
      currency: "USD",
    });

    render(<WorkspaceBackupCard />);

    // Clicking already-active "All (9)" must NOT play tick
    fireEvent.click(screen.getByTestId("workspace-store-filter-all"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to "Populated (1)" -> plays tick once
    const activePill = screen.getByTestId("workspace-store-filter-active");
    fireEvent.click(activePill);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Re-clicking already-active "Populated (1)" suppresses tick
    fireEvent.click(activePill);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switch to "Empty (8)" -> plays tick once more
    const emptyPill = screen.getByTestId("workspace-store-filter-empty");
    fireEvent.click(emptyPill);
    expect(soundSpy).toHaveBeenCalledTimes(2);

    // Re-clicking already-active "Empty (8)" suppresses tick
    fireEvent.click(emptyPill);
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("13. clicking All (9) restores all 9 store tiles, hides the Showing readout, and fires tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 8,
      avgCost: 140,
      currency: "USD",
    });

    render(<WorkspaceBackupCard />);

    fireEvent.click(screen.getByTestId("workspace-store-filter-active"));
    expect(getRenderedStoreTiles()).toHaveLength(1);
    expect(screen.getByTestId("workspace-store-filter-count")).toHaveTextContent(
      "Showing 1 of 9 stores",
    );
    soundSpy.mockClear();

    const allPill = screen.getByTestId("workspace-store-filter-all");
    fireEvent.click(allPill);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(allPill).toHaveAttribute("aria-pressed", "true");
    expect(allPill).toHaveAttribute("data-active", "true");
    expect(
      screen.queryByTestId("workspace-store-filter-count"),
    ).not.toBeInTheDocument();
    expect(getRenderedStoreTiles()).toHaveLength(9);
  });

  it("14. auto-disengages cleanly when last active store is cleared or all 9 stores are populated with zero React useEffect warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fixedNow = new Date("2026-12-24T06:15:00.000Z");

    try {
      upsertPortfolioHolding({
        ticker: "AAPL",
        shares: 12,
        avgCost: 220,
        currency: "USD",
      });

      render(<WorkspaceBackupCard now={fixedNow} />);

      // Filter to Populated (1)
      fireEvent.click(screen.getByTestId("workspace-store-filter-active"));
      expect(getRenderedStoreTiles()).toHaveLength(1);
      expect(
        screen.getByTestId("workspace-store-filter-count"),
      ).toHaveTextContent("Showing 1 of 9 stores");

      // Clear the last active store -> 0 active, 9 empty -> auto-disengages cleanly!
      act(() => {
        clearPortfolioState();
      });

      expect(
        screen.queryByTestId("workspace-store-filter-bar"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("workspace-store-filter-count"),
      ).not.toBeInTheDocument();
      expect(getRenderedStoreTiles()).toHaveLength(9);

      // Populate all 9 stores -> 9 active, 0 empty -> stays cleanly disengaged with all 9 tiles visible!
      act(() => {
        seedGuidedHkUsDemoWorkspace(fixedNow);
        window.localStorage.setItem(
          getCommuteReviewedStorageKey(),
          JSON.stringify(["NVDA"]),
        );
        window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
        window.localStorage.setItem(
          DESK_WEIGHTS_STORAGE_KEY,
          JSON.stringify({
            supply_chain: 1.5,
            momentum: 1.0,
            value: 1.25,
            risk: 2.0,
            preset: "custom",
          }),
        );
        window.dispatchEvent(new Event(DESK_WEIGHTS_CHANGE_EVENT));
      });

      expect(
        screen.queryByTestId("workspace-store-filter-bar"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("workspace-store-filter-count"),
      ).not.toBeInTheDocument();
      const allNineTiles = getRenderedStoreTiles();
      expect(allNineTiles).toHaveLength(9);
      expect(
        allNineTiles.every(
          (tile) => tile.getAttribute("data-store-active") === "true",
        ),
      ).toBe(true);
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("15. updates Populated (N) & Empty (M) pill counts and filtered readout reactively on live store additions", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
      currency: "USD",
    });

    render(<WorkspaceBackupCard />);

    expect(
      screen.getByTestId("workspace-store-filter-active"),
    ).toHaveTextContent("Populated (1)");
    expect(
      screen.getByTestId("workspace-store-filter-empty"),
    ).toHaveTextContent("Empty (8)");

    // Engage Populated filter before adding more stores
    fireEvent.click(screen.getByTestId("workspace-store-filter-active"));
    expect(screen.getByTestId("workspace-store-filter-count")).toHaveTextContent(
      "Showing 1 of 9 stores",
    );
    expect(getRenderedStoreIds()).toEqual(["holdings"]);

    // Add 2 more live stores -> pill labels, tile list, and Showing readout update immediately
    act(() => {
      togglePinnedTicker("LLY");
      saveTickerNote("LLY", "GLP-1 capacity expansion thesis");
    });

    expect(
      screen.getByTestId("workspace-store-filter-all"),
    ).toHaveTextContent("All (9)");
    expect(
      screen.getByTestId("workspace-store-filter-active"),
    ).toHaveTextContent("Populated (3)");
    expect(
      screen.getByTestId("workspace-store-filter-empty"),
    ).toHaveTextContent("Empty (6)");
    expect(screen.getByTestId("workspace-store-filter-count")).toHaveTextContent(
      "Showing 3 of 9 stores",
    );
    expect(getRenderedStoreIds()).toEqual([
      "holdings",
      "pinned-ideas",
      "private-notebook",
    ]);
  });

  it("16. keeps full 9-store JSON export, Copy JSON, Copy Safe Backup, and Copy Inventory (.md) unaffected while filtered", async () => {
    const fixedNow = new Date("2026-12-24T06:30:00.000Z");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:filtered-full-export");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    seedGuidedHkUsDemoWorkspace(fixedNow);

    render(<WorkspaceBackupCard now={fixedNow} />);

    // Filter visible inventory down to strictly the 2 Empty stores
    fireEvent.click(screen.getByTestId("workspace-store-filter-empty"));
    expect(getRenderedStoreIds()).toEqual(["commute-triage", "desk-weights"]);

    // 1. Copy JSON still exports ALL 9 stores (including holdings, trades, streak, alerts, pins, notes)
    await act(async () => {
      fireEvent.click(screen.getByTestId("workspace-copy-json-btn"));
    });
    const copiedFullJson = copySpy.mock.calls[0]?.[0] ?? "";
    const parsedFull = validateAndParseWorkspaceBackup(copiedFullJson);
    expect(parsedFull.ok).toBe(true);
    if (parsedFull.ok) {
      expect(parsedFull.summary).toEqual({
        holdings: 4,
        trades: 4,
        streakDays: 5,
        alerts: 2,
        pinnedTickers: 2,
        tickerNotes: 3,
        riskCustomized: true,
        hasCustomDeskWeights: false,
      });
    }

    // 2. Copy Inventory (.md) still outputs all 9 stores in the Markdown table
    await act(async () => {
      fireEvent.click(screen.getByTestId("workspace-copy-summary-btn"));
    });
    const copiedMd = copySpy.mock.calls[1]?.[0] ?? "";
    expect(copiedMd).toContain("| Holdings | 4 items |");
    expect(copiedMd).toContain("| Trade Journal | 4 items |");
    expect(copiedMd).toContain("| Commute Triage | 0 items |");
    expect(copiedMd).toContain("| Desk Weights | Default |");

    // 3. Copy Safe Backup still preserves all non-sensitive research stores
    await act(async () => {
      fireEvent.click(screen.getByTestId("backup-copy-redacted-btn"));
    });
    const copiedRedactedJson = copySpy.mock.calls[2]?.[0] ?? "";
    const parsedRedacted = validateAndParseWorkspaceBackup(copiedRedactedJson);
    expect(parsedRedacted.ok).toBe(true);
    if (parsedRedacted.ok) {
      expect(parsedRedacted.snapshot.stores.pinnedTickers).toEqual([
        "LLY",
        "9988.HK",
      ]);
      expect(
        Object.keys(parsedRedacted.snapshot.stores.tickerNotes ?? {}).sort(),
      ).toEqual(["0700.HK", "9988.HK", "LLY"]);
      expect(parsedRedacted.snapshot.stores.levelAlerts).toHaveLength(2);
    }

    // 4. Export Backup (.json) still triggers full file download cleanly
    act(() => {
      fireEvent.click(screen.getByTestId("workspace-backup-export-btn"));
    });
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
  });

  it("17. applies print:hidden, al-print-hide, and mobile-safe wrapping classes across the filter bar, group, pills, and count readout", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
      currency: "USD",
    });

    render(<WorkspaceBackupCard />);

    const bar = screen.getByTestId("workspace-store-filter-bar");
    expect(bar.className).toContain("al-print-hide");
    expect(bar.className).toContain("print:hidden");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-wrap");

    const group = screen.getByTestId("workspace-store-filter-group");
    expect(group.className).toContain("min-w-0");
    expect(group.className).toContain("max-w-full");
    expect(group.className).toContain("flex-wrap");

    const pills = [
      screen.getByTestId("workspace-store-filter-all"),
      screen.getByTestId("workspace-store-filter-active"),
      screen.getByTestId("workspace-store-filter-empty"),
    ];
    for (const pill of pills) {
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("whitespace-nowrap");
    }

    fireEvent.click(screen.getByTestId("workspace-store-filter-active"));
    const countReadout = screen.getByTestId("workspace-store-filter-count");
    expect(countReadout.className).toContain("min-w-0");
    expect(countReadout.className).toContain("max-w-full");
    expect(countReadout.className).toContain("tabular-nums");
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, and zero .al-chip-btn on the filter strip and pills across all states", () => {
    const cardSource = fs.readFileSync(
      path.resolve(__dirname, "../components/WorkspaceBackupCard.tsx"),
      "utf8",
    );
    expect(cardSource).not.toMatch(/\bal-glass\b/);
    expect(cardSource).not.toMatch(/\bbackdrop-blur\b/);

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 380,
      currency: "HKD",
    });
    togglePinnedTicker("NVDA");

    render(<WorkspaceBackupCard />);

    const card = screen.getByTestId("workspace-backup-card");
    const bar = screen.getByTestId("workspace-store-filter-bar");
    const pillIds = [
      "workspace-store-filter-all",
      "workspace-store-filter-active",
      "workspace-store-filter-empty",
    ] as const;

    for (const targetId of pillIds) {
      fireEvent.click(screen.getByTestId(targetId));

      expect(card.querySelector(".al-glass")).toBeNull();
      expect(card.innerHTML).not.toContain("al-glass");
      expect(card.innerHTML).not.toContain("backdrop-blur");

      expect(bar.className).not.toContain("al-chip-btn");
      expect(bar.querySelector(".al-chip-btn")).toBeNull();
      for (const pillId of pillIds) {
        const pill = screen.getByTestId(pillId);
        expect(pill.className).not.toContain("al-chip-btn");
        expect(pill.className).not.toContain("al-glass");
        expect(pill.className).not.toContain("backdrop-blur");
      }
    }
  });
});
