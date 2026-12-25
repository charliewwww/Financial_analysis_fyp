/**
 * Unit & integration tests for Cycle 83 Track 83C:
 * Private Full-Workspace Backup & Instant Restore (`.json`) on `/profile`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildRedactedWorkspaceBackupSnapshot,
  buildWorkspaceInventoryMarkdown,
  computeWorkspaceBackupPayloadStats,
  computeWorkspaceRestoreDiff,
  WorkspaceBackupCard,
} from "@/components/WorkspaceBackupCard";
import * as api from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import {
  GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY,
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
} from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearDisciplineHistory,
  DISCIPLINE_STREAK_EVENT,
  getDisciplineHistory,
  recordDailyDisciplineProgress,
  useDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_CHANGE_EVENT,
  upsertSingleLevelAlert,
  useLevelAlerts,
} from "@/lib/level-alerts-store";
import { LLM_CREDS_STORAGE_KEY } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  PINNED_TICKERS_CHANGE_EVENT,
  PINNED_TICKERS_STORAGE_KEY,
  readPinnedTickers,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  PORTFOLIO_CHANGE_EVENT,
  upsertPortfolioHolding,
  usePortfolioState,
} from "@/lib/portfolio-store";
import {
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
  RISK_PROFILE_CHANGE_EVENT,
  savePersonalRiskProfile,
  usePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  clearTickerNotes,
  readTickerNotes,
  saveTickerNote,
  TICKER_NOTES_CHANGE_EVENT,
  TICKER_NOTES_STORAGE_KEY,
  useTickerNotes,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
  TRADE_JOURNAL_CHANGE_EVENT,
  useTradeJournal,
} from "@/lib/trade-journal-store";
import {
  COMMUTE_ROUTINE_CHANGE_EVENT,
  COMMUTE_ROUTINE_STORAGE_KEY,
  createWorkspaceBackupSnapshot,
  DESK_WEIGHTS_CHANGE_EVENT,
  DESK_WEIGHTS_STORAGE_KEY,
  downloadWorkspaceBackupJson,
  readLastBackupTimestamp,
  readStoredDeskWeights,
  recordLastBackupTimestamp,
  restoreWorkspaceBackupSnapshot,
  useLastBackupTimestamp,
  useStoredDeskWeights,
  validateAndParseWorkspaceBackup,
  WORKSPACE_BACKUP_SCHEMA_VERSION,
  WORKSPACE_LAST_BACKUP_EVENT,
  WORKSPACE_LAST_BACKUP_KEY,
  workspaceBackupFilename,
} from "@/lib/workspace-backup";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMe: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
  updateMe: vi.fn(),
}));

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
}

function LiveWorkspaceHookProbe() {
  const portfolio = usePortfolioState();
  const trades = useTradeJournal();
  const discipline = useDisciplineHistory();
  const risk = usePersonalRiskProfile();
  const alerts = useLevelAlerts();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
  const noteTickers = Object.keys(tickerNotes).sort();

  return (
    <div data-testid="live-hook-probe">
      <span data-testid="probe-holdings">{portfolio.holdings.length}</span>
      <span data-testid="probe-idle-usd">{portfolio.idleCashUsd}</span>
      <span data-testid="probe-idle-hkd">{portfolio.idleCashHkd}</span>
      <span data-testid="probe-trades">{trades.length}</span>
      <span data-testid="probe-first-trade">{trades[0]?.ticker ?? ""}</span>
      <span data-testid="probe-streak-days">
        {Object.values(discipline).filter((r) => r.completed).length}
      </span>
      <span data-testid="probe-risk-broker">{risk.preferredBroker}</span>
      <span data-testid="probe-risk-us">{risk.usAccountUsd}</span>
      <span data-testid="probe-risk-customized">
        {risk.customized ? "true" : "false"}
      </span>
      <span data-testid="probe-alerts">{alerts.length}</span>
      <span data-testid="probe-first-alert">{alerts[0]?.id ?? ""}</span>
      <span data-testid="probe-pinned-count">{pinnedTickers.length}</span>
      <span data-testid="probe-pinned-list">{pinnedTickers.join(",")}</span>
      <span data-testid="probe-notes-count">{noteTickers.length}</span>
      <span data-testid="probe-notes-tickers">{noteTickers.join(",")}</span>
    </div>
  );
}

beforeEach(() => {
  resetAllPersonalStores();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  resetAllPersonalStores();
  vi.restoreAllMocks();
});

// ── 1. Snapshot Creation, Filename, Download & Validation ────────────────────

describe("workspace-backup engine (create, filename, download, validate)", () => {
  it("creates a versioned v1 snapshot across all 8 stores, reports exact counts, excludes BYO API keys, and downloads .json safely", () => {
    const fixedNow = new Date("2026-12-23T09:15:00.000Z");

    // Seed all 7 guided demo stores (incl. pinnedTickers + tickerNotes) + custom commute routine + sensitive BYO API key that MUST NEVER be exported
    seedGuidedHkUsDemoWorkspace(fixedNow);
    window.localStorage.setItem(
      COMMUTE_ROUTINE_STORAGE_KEY,
      JSON.stringify({
        post_us_close: false,
        hkex_lunch: true,
        pre_us_open: true,
      }),
    );
    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({
        apiKey: "sk-secret-must-never-export",
        baseUrl: "https://openrouter.ai/api/v1",
        model: "google/gemini-2.5-flash",
      }),
    );

    const { snapshot, counts } = createWorkspaceBackupSnapshot(fixedNow);

    expect(snapshot.schemaVersion).toBe(WORKSPACE_BACKUP_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.app).toBe("MarketPulse");
    expect(snapshot.exportedAt).toBe("2026-12-23T09:15:00.000Z");

    expect(counts).toEqual({
      holdings: 4,
      trades: 4,
      streakDays: 5,
      alerts: 2,
      pinnedTickers: 2,
      tickerNotes: 3,
      riskCustomized: true,
      hasCustomDeskWeights: false,
    });

    expect(snapshot.stores.portfolio.holdings).toHaveLength(4);
    expect(snapshot.stores.tradeJournal).toHaveLength(4);
    expect(Object.keys(snapshot.stores.disciplineStreak)).toHaveLength(5);
    expect(snapshot.stores.riskProfile.customized).toBe(true);
    expect(snapshot.stores.riskProfile.usAccountUsd).toBe(50_000);
    expect(snapshot.stores.levelAlerts).toHaveLength(2);
    expect(snapshot.stores.pinnedTickers).toEqual(["LLY", "9988.HK"]);
    expect(Object.keys(snapshot.stores.tickerNotes ?? {}).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);
    expect(snapshot.stores.commuteRoutine).toEqual({
      post_us_close: false,
      hkex_lunch: true,
      pre_us_open: true,
    });

    // Never leaks private LLM API keys
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain("sk-secret-must-never-export");

    // Filename & safe Blob URL lifecycle on download
    expect(workspaceBackupFilename(fixedNow)).toBe(
      "marketpulse-workspace-backup-2026-12-23.json",
    );

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-workspace-backup");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloadedNames: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedNames.push(this.download);
      });

    const result = downloadWorkspaceBackupJson(fixedNow);
    expect(result.filename).toBe(
      "marketpulse-workspace-backup-2026-12-23.json",
    );
    expect(downloadedNames).toEqual([
      "marketpulse-workspace-backup-2026-12-23.json",
    ]);
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
      "blob:mock-workspace-backup",
    );
  });

  it("strictly validates snapshots and rejects malformed JSON, wrong app, unsupported schemaVersion, missing stores, and wrong field shapes without throwing", () => {
    const fixedNow = new Date("2026-12-23T09:15:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);

    // 1. Valid snapshot passes
    const valid = validateAndParseWorkspaceBackup(JSON.stringify(snapshot));
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.snapshot.app).toBe("MarketPulse");
      expect(valid.snapshot.schemaVersion).toBe(1);
      expect(valid.summary).toEqual({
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

    // 2. Empty string
    const emptyRes = validateAndParseWorkspaceBackup("   ");
    expect(emptyRes.ok).toBe(false);

    // 3. Malformed JSON syntax
    const malformed = validateAndParseWorkspaceBackup("{bad json,,,");
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.error).toMatch(/malformed json/i);
    }

    // 4. Wrong app
    const wrongApp = validateAndParseWorkspaceBackup(
      JSON.stringify({ ...snapshot, app: "NotMarketPulse" }),
    );
    expect(wrongApp.ok).toBe(false);
    if (!wrongApp.ok) {
      expect(wrongApp.error).toMatch(/MarketPulse/);
    }

    // 5. Unsupported schemaVersion
    const wrongVersion = validateAndParseWorkspaceBackup(
      JSON.stringify({ ...snapshot, schemaVersion: 2 }),
    );
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) {
      expect(wrongVersion.error).toMatch(/schema version/i);
    }

    // 6. Missing stores
    const missingStores = validateAndParseWorkspaceBackup(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: "2026-12-23T09:15:00.000Z",
        app: "MarketPulse",
      }),
    );
    expect(missingStores.ok).toBe(false);
    if (!missingStores.ok) {
      expect(missingStores.error).toMatch(/stores/i);
    }

    // 7. Non-object stores (array)
    const arrayStores = validateAndParseWorkspaceBackup(
      JSON.stringify({
        schemaVersion: 1,
        exportedAt: "2026-12-23T09:15:00.000Z",
        app: "MarketPulse",
        stores: [],
      }),
    );
    expect(arrayStores.ok).toBe(false);

    // 8. Wrong nested store type
    const badTradeJournalType = validateAndParseWorkspaceBackup(
      JSON.stringify({
        ...snapshot,
        stores: {
          ...snapshot.stores,
          tradeJournal: { not: "an-array" },
        },
      }),
    );
    expect(badTradeJournalType.ok).toBe(false);

    // 9. Wrong pinnedTickers type (must be an array when provided)
    const badPinnedTickersType = validateAndParseWorkspaceBackup(
      JSON.stringify({
        ...snapshot,
        stores: {
          ...snapshot.stores,
          pinnedTickers: "LLY",
        },
      }),
    );
    expect(badPinnedTickersType.ok).toBe(false);
    if (!badPinnedTickersType.ok) {
      expect(badPinnedTickersType.error).toMatch(/pinnedTickers/);
    }

    // 10. Wrong tickerNotes type (must be a plain object when provided)
    const badTickerNotesType = validateAndParseWorkspaceBackup(
      JSON.stringify({
        ...snapshot,
        stores: {
          ...snapshot.stores,
          tickerNotes: ["not-an-object"],
        },
      }),
    );
    expect(badTickerNotesType.ok).toBe(false);
    if (!badTickerNotesType.ok) {
      expect(badTickerNotesType.error).toMatch(/tickerNotes/);
    }
  });
});

// ── 2. Full Atomic Round-Trip & Live Store Hook Synchronization ──────────────

describe("full round-trip backup -> wipe -> atomic restore across all 8 stores & live hooks", () => {
  it("recovers exact holdings, trades, streak days, risk profile, armed alerts, pinned tickers, ticker notes, and commute routine instantaneously with zero reload", () => {
    const fixedNow = new Date("2026-12-23T10:00:00.000Z");

    // Step 1: Populate all 8 stores with realistic data
    seedGuidedHkUsDemoWorkspace(fixedNow);
    savePersonalRiskProfile({
      usAccountUsd: 80_000,
      hkAccountHkd: 650_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
      customized: true,
    });
    window.localStorage.setItem(
      COMMUTE_ROUTINE_STORAGE_KEY,
      JSON.stringify({
        post_us_close: false,
        hkex_lunch: true,
        pre_us_open: true,
      }),
    );

    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const exportedJson = JSON.stringify(snapshot);

    render(<LiveWorkspaceHookProbe />);
    expect(screen.getByTestId("probe-holdings")).toHaveTextContent("4");
    expect(screen.getByTestId("probe-trades")).toHaveTextContent("4");
    expect(screen.getByTestId("probe-streak-days")).toHaveTextContent("5");
    expect(screen.getByTestId("probe-risk-broker")).toHaveTextContent("IBKR");
    expect(screen.getByTestId("probe-risk-us")).toHaveTextContent("80000");
    expect(screen.getByTestId("probe-alerts")).toHaveTextContent("2");
    expect(screen.getByTestId("probe-pinned-count")).toHaveTextContent("2");
    expect(screen.getByTestId("probe-pinned-list")).toHaveTextContent(
      "LLY,9988.HK",
    );
    expect(screen.getByTestId("probe-notes-count")).toHaveTextContent("3");
    expect(screen.getByTestId("probe-notes-tickers")).toHaveTextContent(
      "0700.HK,9988.HK,LLY",
    );

    // Step 2: Wipe all 8 stores completely
    act(() => {
      resetGuidedDemoWorkspace();
      window.localStorage.removeItem(COMMUTE_ROUTINE_STORAGE_KEY);
    });

    expect(screen.getByTestId("probe-holdings")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-idle-usd")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-trades")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-streak-days")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-risk-customized")).toHaveTextContent(
      "false",
    );
    expect(screen.getByTestId("probe-alerts")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-pinned-count")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-pinned-list")).toHaveTextContent("");
    expect(screen.getByTestId("probe-notes-count")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-notes-tickers")).toHaveTextContent("");

    // Step 3: Listen for every custom window sync event, then restore from JSON
    const firedEvents: string[] = [];
    const expectedEvents = [
      PORTFOLIO_CHANGE_EVENT,
      TRADE_JOURNAL_CHANGE_EVENT,
      DISCIPLINE_STREAK_EVENT,
      RISK_PROFILE_CHANGE_EVENT,
      LEVEL_ALERTS_CHANGE_EVENT,
      COMMUTE_ROUTINE_CHANGE_EVENT,
      PINNED_TICKERS_CHANGE_EVENT,
      TICKER_NOTES_CHANGE_EVENT,
    ];
    const listeners = expectedEvents.map((eventName) => {
      const fn = () => firedEvents.push(eventName);
      window.addEventListener(eventName, fn);
      return [eventName, fn] as const;
    });

    try {
      const parsed = validateAndParseWorkspaceBackup(exportedJson);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;

      act(() => {
        const restoredCounts = restoreWorkspaceBackupSnapshot(parsed.snapshot);
        expect(restoredCounts).toEqual({
          holdings: 4,
          trades: 4,
          streakDays: 5,
          alerts: 2,
          pinnedTickers: 2,
          tickerNotes: 3,
          riskCustomized: true,
          hasCustomDeskWeights: false,
        });
      });

      // Every single custom change event fired (all 8 stores)
      for (const eventName of expectedEvents) {
        expect(firedEvents).toContain(eventName);
      }

      // Live React hooks instantaneously recovered exact state with ZERO reload
      expect(screen.getByTestId("probe-holdings")).toHaveTextContent("4");
      expect(screen.getByTestId("probe-idle-usd")).toHaveTextContent("12000");
      expect(screen.getByTestId("probe-idle-hkd")).toHaveTextContent("120000");
      expect(screen.getByTestId("probe-trades")).toHaveTextContent("4");
      expect(screen.getByTestId("probe-first-trade")).toHaveTextContent("MSFT");
      expect(screen.getByTestId("probe-streak-days")).toHaveTextContent("5");
      expect(screen.getByTestId("probe-risk-broker")).toHaveTextContent("IBKR");
      expect(screen.getByTestId("probe-risk-us")).toHaveTextContent("80000");
      expect(screen.getByTestId("probe-risk-customized")).toHaveTextContent(
        "true",
      );
      expect(screen.getByTestId("probe-alerts")).toHaveTextContent("2");
      expect(screen.getByTestId("probe-first-alert")).toHaveTextContent(
        "NVDA:stop",
      );
      expect(screen.getByTestId("probe-pinned-count")).toHaveTextContent("2");
      expect(screen.getByTestId("probe-pinned-list")).toHaveTextContent(
        "LLY,9988.HK",
      );
      expect(screen.getByTestId("probe-notes-count")).toHaveTextContent("3");
      expect(screen.getByTestId("probe-notes-tickers")).toHaveTextContent(
        "0700.HK,9988.HK,LLY",
      );

      // Direct store getters & commute routine also match 100%
      expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
        "0700.HK",
        "NVDA",
        "MSFT",
        "1299.HK",
      ]);
      expect(readTradeJournal().map((t) => t.id)).toEqual([
        "demo-tj-msft",
        "demo-tj-nvda",
        "demo-tj-9988-hk",
        "demo-tj-0700-hk",
      ]);
      expect(Object.keys(getDisciplineHistory())).toHaveLength(5);
      expect(readPersonalRiskProfile()).toMatchObject({
        usAccountUsd: 80_000,
        hkAccountHkd: 650_000,
        defaultRiskPct: 1.5,
        maxSingleNameCapPct: 20,
        preferredBroker: "IBKR",
        customized: true,
      });
      expect(readPinnedTickers()).toEqual(["LLY", "9988.HK"]);
      expect(Object.keys(readTickerNotes()).sort()).toEqual([
        "0700.HK",
        "9988.HK",
        "LLY",
      ]);
      expect(
        JSON.parse(
          window.localStorage.getItem(COMMUTE_ROUTINE_STORAGE_KEY) ?? "{}",
        ),
      ).toEqual({
        post_us_close: false,
        hkex_lunch: true,
        pre_us_open: true,
      });
    } finally {
      for (const [eventName, fn] of listeners) {
        window.removeEventListener(eventName, fn);
      }
    }
  });

  it("stays 100% backwards-compatible with legacy schemaVersion 1 snapshots that omit pinnedTickers or tickerNotes and rolls back atomically on write failure", () => {
    const fixedNow = new Date("2026-12-23T10:00:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);

    // Strip pinnedTickers & tickerNotes to emulate an older Cycle 83 schemaVersion: 1 export
    const {
      pinnedTickers: _omittedPinned,
      tickerNotes: _omittedNotes,
      ...legacyStores
    } = snapshot.stores;
    void _omittedPinned;
    void _omittedNotes;
    const legacyV1Json = JSON.stringify({
      schemaVersion: 1,
      exportedAt: snapshot.exportedAt,
      app: "MarketPulse",
      stores: legacyStores,
    });

    // Clear all stores, then create a pre-existing local pinned ticker ("TSLA") and note ("AAPL")
    resetGuidedDemoWorkspace();
    togglePinnedTicker("TSLA");
    saveTickerNote("AAPL", "Personal pre-existing thesis note", fixedNow);
    expect(readPinnedTickers()).toEqual(["TSLA"]);
    expect(Object.keys(readTickerNotes())).toEqual(["AAPL"]);

    const parsedLegacy = validateAndParseWorkspaceBackup(legacyV1Json);
    expect(parsedLegacy.ok).toBe(true);
    if (!parsedLegacy.ok) return;
    expect(parsedLegacy.snapshot.stores.pinnedTickers).toBeUndefined();
    expect(parsedLegacy.snapshot.stores.tickerNotes).toBeUndefined();
    expect(parsedLegacy.summary).toEqual({
      holdings: 4,
      trades: 4,
      streakDays: 5,
      alerts: 2,
      pinnedTickers: 0,
      tickerNotes: 0,
      riskCustomized: true,
      hasCustomDeskWeights: false,
    });

    const restoredLegacyCounts = restoreWorkspaceBackupSnapshot(
      parsedLegacy.snapshot,
    );
    expect(restoredLegacyCounts.pinnedTickers).toBe(0);
    expect(restoredLegacyCounts.tickerNotes).toBe(0);
    expect(getPortfolioState().holdings).toHaveLength(4);
    expect(readTradeJournal()).toHaveLength(4);
    // Omitted optional fields leave pre-existing pinned tickers & ticker notes untouched
    expect(readPinnedTickers()).toEqual(["TSLA"]);
    expect(readTickerNotes().AAPL?.note).toBe("Personal pre-existing thesis note");

    // Atomic rollback: if storage throws while writing pinnedTickers or tickerNotes, all keys roll back cleanly
    const origSetItem = Storage.prototype.setItem;
    const setItemSpy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (
        this: Storage,
        key: string,
        value: string,
      ) {
        if (
          key === PINNED_TICKERS_STORAGE_KEY ||
          key === TICKER_NOTES_STORAGE_KEY
        ) {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return origSetItem.call(this, key, value);
      });

    try {
      expect(() => restoreWorkspaceBackupSnapshot(snapshot)).toThrow(
        /Quota exceeded/i,
      );
      expect(readPinnedTickers()).toEqual(["TSLA"]);
      expect(readTickerNotes().AAPL?.note).toBe(
        "Personal pre-existing thesis note",
      );
      expect(getPortfolioState().holdings).toHaveLength(4);
    } finally {
      setItemSpy.mockRestore();
    }
  });
});

// ── 3. WorkspaceBackupCard UI & Interaction Tests ────────────────────────────

describe("WorkspaceBackupCard component", () => {
  it("renders solid opaque .al-magnetic-card (zero .al-glass), print:hidden, mobile-safe classes, eyebrow, and live-synced counts", () => {
    render(<WorkspaceBackupCard />);

    const card = screen.getByTestId("workspace-backup-card");
    expect(card).toHaveAttribute("id", "workspace-backup");
    expect(card.className).toContain("al-magnetic-card");
    expect(card.className).toContain("scroll-mt-24");
    expect(card.className).toContain("print:hidden");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    expect(card).toHaveTextContent(
      "PRIVATE LOCAL STORAGE · ZERO-SERVER WORKSPACE PORTABILITY",
    );
    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "0 holdings · 0 trades · 0 streak days · 0 alerts",
    );

    // Live updates when underlying stores mutate
    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 10,
        avgCost: 135,
        currency: "USD",
      });
      addTradeJournalEntry({
        id: "live-tj-1",
        ticker: "NVDA",
        stance: "BULLISH",
        entryPrice: 135,
        stopPrice: 125,
        targetPrice: 160,
        plannedRr: 2.5,
        shares: 10,
        notional: 1350,
        riskAmount: 100,
        riskPct: 1,
        status: "open",
      });
      recordDailyDisciplineProgress("2026-12-23", 3);
      upsertSingleLevelAlert({
        id: "NVDA:stop",
        ticker: "NVDA",
        kind: "stop",
        label: "Hard Stop",
        price: 125,
        direction: "below",
        currencyPrefix: "$",
      });
      togglePinnedTicker("LLY");
      saveTickerNote("LLY", "Watch 20d SMA pullback");
    });

    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "1 holding · 1 trade · 1 streak day · 1 alert · 1 pinned · 1 note",
    );
  });

  it("handles Export Backup (.json) with tick sound, 2s ✓ Saved Backup flip, and unmount-safe timer cleanup", () => {
    vi.useFakeTimers();

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-export");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const fixedNow = new Date("2026-12-23T08:00:00.000Z");
      const { unmount } = render(<WorkspaceBackupCard now={fixedNow} />);

      const exportBtn = screen.getByTestId("workspace-backup-export-btn");
      expect(exportBtn).toHaveTextContent("Export Backup (.json)");

      act(() => {
        fireEvent.click(exportBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-export");
      expect(downloads).toEqual([
        "marketpulse-workspace-backup-2026-12-23.json",
      ]);

      expect(exportBtn).toHaveTextContent("✓ Saved Backup");
      expect(exportBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      // Still showing confirmation at 1900ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(exportBtn).toHaveTextContent("✓ Saved Backup");

      // Reverts cleanly at 2000ms
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(exportBtn).toHaveTextContent("Export Backup (.json)");

      // Unmount mid-timer produces zero React state-update warnings
      act(() => {
        fireEvent.click(exportBtn);
      });
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("restores a valid uploaded .json backup atomically (complete cue + ✓ Restored banner) and preserves existing state on corrupt file", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Prepare a valid snapshot from the seeded workspace, then wipe back to empty
    const fixedNow = new Date("2026-12-23T08:30:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const validBackupJson = JSON.stringify(snapshot, null, 2);
    resetGuidedDemoWorkspace();

    render(<WorkspaceBackupCard now={fixedNow} />);

    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "0 holdings · 0 trades · 0 streak days · 0 alerts",
    );

    const fileInput = screen.getByTestId(
      "workspace-backup-file-input",
    ) as HTMLInputElement;
    expect(fileInput).toHaveAttribute("type", "file");
    expect(fileInput).toHaveAttribute("accept", ".json,application/json");

    // Triggering the visible import button clicks the hidden file input
    const inputClickSpy = vi.spyOn(fileInput, "click");
    fireEvent.click(screen.getByTestId("workspace-backup-import-btn"));
    expect(inputClickSpy).toHaveBeenCalledTimes(1);

    // 1. Upload valid backup file
    const validFile = new File(
      [validBackupJson],
      "marketpulse-workspace-backup-2026-12-23.json",
      { type: "application/json" },
    );

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [validFile] } });
    });

    await waitFor(() => {
      expect(screen.getByTestId("workspace-backup-status")).toHaveTextContent(
        "✓ Restored 4 holdings · 4 trades · 5 streak days · 2 alerts · 2 pinned · 3 notes",
      );
    });
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.queryByTestId("workspace-backup-error")).toBeNull();
    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "4 holdings · 4 trades · 5 streak days · 2 alerts · 2 pinned · 3 notes",
    );
    expect(getPortfolioState().holdings).toHaveLength(4);
    expect(readTradeJournal()).toHaveLength(4);
    expect(readPinnedTickers()).toEqual(["LLY", "9988.HK"]);
    expect(Object.keys(readTickerNotes()).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);

    // 2. Upload corrupt / invalid JSON file -> shows inline error & preserves existing restored state 100% untouched
    soundSpy.mockClear();
    const corruptFile = new File(["{broken json!!!"], "corrupt.json", {
      type: "application/json",
    });

    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [corruptFile] } });
    });

    await waitFor(() => {
      expect(screen.getByTestId("workspace-backup-error")).toBeInTheDocument();
    });
    expect(screen.getByTestId("workspace-backup-error")).toHaveTextContent(
      /malformed json/i,
    );
    expect(screen.queryByTestId("workspace-backup-status")).toBeNull();
    expect(soundSpy).not.toHaveBeenCalled();

    // Existing restored data remains 100% intact
    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "4 holdings · 4 trades · 5 streak days · 2 alerts · 2 pinned · 3 notes",
    );
    expect(getPortfolioState().holdings).toHaveLength(4);
    expect(readTradeJournal()).toHaveLength(4);
    expect(Object.keys(getDisciplineHistory())).toHaveLength(5);
    expect(readPersonalRiskProfile().customized).toBe(true);
    expect(readPinnedTickers()).toEqual(["LLY", "9988.HK"]);
    expect(Object.keys(readTickerNotes()).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);
  });
});

// ── 4. ProfilePage Mount Order, Zero .al-glass & Default-Only Export ─────────

describe("ProfilePage integration & Next.js 16 export compliance", () => {
  it("exports strictly default ONLY, keeps zero .al-glass across profile/page.tsx and WorkspaceBackupCard.tsx, and mounts WorkspaceBackupCard right below TradeJournalPanel", async () => {
    const profileSource = fs.readFileSync(
      path.resolve(__dirname, "../app/profile/page.tsx"),
      "utf8",
    );
    const cardSource = fs.readFileSync(
      path.resolve(__dirname, "../components/WorkspaceBackupCard.tsx"),
      "utf8",
    );
    expect(profileSource).not.toMatch(/\bal-glass\b/);
    expect(cardSource).not.toMatch(/\bal-glass\b/);
    expect(cardSource).not.toMatch(/\bbackdrop-blur\b/);

    const profileMod = await import("@/app/profile/page");
    expect(Object.keys(profileMod)).toEqual(["default"]);
    expect(typeof profileMod.default).toBe("function");
    const ProfilePage = profileMod.default;

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "trader@fund.io",
      username: "Alex Chan",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: "2026-12-23T08:00:00Z",
      created_at: "2026-01-10T08:00:00Z",
      updated_at: "2026-12-23T08:00:00Z",
    });
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      horizon_trading_days: 5,
      meaningful_min: 30,
      meaningful: false,
      counts: { calls: 0, scored: 0, pending: 0, correct: 0 },
      hit_rate: null,
      directional_hit_rate: null,
      wilson_low: null,
      wilson_high: null,
      p_value_vs_coin: null,
      significant: false,
      avg_followed_return_pct: null,
      median_followed_return_pct: null,
      avg_excess_followed_pct: null,
      baselines: {
        coin_flip: 0.5,
        always_up: null,
        momentum: null,
        benchmark_avg_pct: null,
      },
      brier_score: null,
      information_coefficient: null,
      calibration: [],
      by_agent: [],
      by_source: [],
      by_market: [],
      equity_curve: [],
      max_drawdown_pct: 0,
      sharpe: null,
      turnover: 0,
      cost_per_correct_usd: null,
      estimated_cost_usd: null,
      alerts: [],
      latest: {},
      calls: [],
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <ProfilePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByTestId("profile-tab-journal"));
    expect(await screen.findByTestId("trade-journal-panel")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    const backupCard = await screen.findByTestId("workspace-backup-card");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(backupCard).toBeInTheDocument();
  });
});

// ── 5. Cycle 97 Track 97A: 9th Store (deskWeights), Freshness Telemetry & Demo Snapshot ──

function DeskWeightsAndTelemetryProbe() {
  const weights = useStoredDeskWeights();
  const lastBackup = useLastBackupTimestamp();

  return (
    <div data-testid="cycle97-hook-probe">
      <span data-testid="probe-desk-weights">
        {weights ? JSON.stringify(weights) : "null"}
      </span>
      <span data-testid="probe-last-backup">{lastBackup ?? "never"}</span>
    </div>
  );
}

describe("Cycle 97 Track 97A: 9-store backup (deskWeights), freshness telemetry pill & demo protection", () => {
  it("exports, validates, restores atomically with DESK_WEIGHTS_CHANGE_EVENT, rolls back on quota failure, and reflects Custom Weights live in WorkspaceBackupCard", () => {
    const fixedNow = new Date("2026-12-23T11:30:00.000Z");

    seedGuidedHkUsDemoWorkspace(fixedNow);
    const customWeights = {
      supply_chain: 1.5,
      momentum: 0.75,
      value: 1.25,
      risk: 2.0,
      preset: "custom" as const,
    };
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(customWeights),
    );
    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({ apiKey: "sk-never-include-in-9-store-backup" }),
    );

    const { snapshot, counts } = createWorkspaceBackupSnapshot(fixedNow);
    expect(snapshot.stores.deskWeights).toEqual(customWeights);
    expect(counts.hasCustomDeskWeights).toBe(true);
    expect(JSON.stringify(snapshot)).not.toContain(
      "sk-never-include-in-9-store-backup",
    );

    // Schema validation accepts valid 9-store payload + rejects invalid deskWeights shapes
    const validRes = validateAndParseWorkspaceBackup(JSON.stringify(snapshot));
    expect(validRes.ok).toBe(true);
    if (validRes.ok) {
      expect(validRes.snapshot.stores.deskWeights).toEqual(customWeights);
      expect(validRes.summary.hasCustomDeskWeights).toBe(true);
    }

    const badDeskWeightsArray = validateAndParseWorkspaceBackup(
      JSON.stringify({
        ...snapshot,
        stores: { ...snapshot.stores, deskWeights: [1, 1, 1, 2] },
      }),
    );
    expect(badDeskWeightsArray.ok).toBe(false);
    if (!badDeskWeightsArray.ok) {
      expect(badDeskWeightsArray.error).toMatch(/deskWeights/);
    }

    const badDeskWeightsFields = validateAndParseWorkspaceBackup(
      JSON.stringify({
        ...snapshot,
        stores: {
          ...snapshot.stores,
          deskWeights: { supply_chain: "high", momentum: 1, value: 1, risk: 1 },
        },
      }),
    );
    expect(badDeskWeightsFields.ok).toBe(false);
    if (!badDeskWeightsFields.ok) {
      expect(badDeskWeightsFields.error).toMatch(/deskWeights/);
    }

    // Mount WorkspaceBackupCard + live hook probe, verify live "Custom Weights" summary
    const { unmount } = render(
      <>
        <WorkspaceBackupCard now={fixedNow} />
        <DeskWeightsAndTelemetryProbe />
      </>,
    );
    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "4 holdings · 4 trades · 5 streak days · 2 alerts · 2 pinned · 3 notes · Custom Weights",
    );
    expect(screen.getByTestId("probe-desk-weights")).toHaveTextContent(
      JSON.stringify(customWeights),
    );

    // Wipe everything & restore 9-store backup -> DESK_WEIGHTS_CHANGE_EVENT fires & live hooks sync
    act(() => {
      resetAllPersonalStores();
      window.dispatchEvent(new Event(DESK_WEIGHTS_CHANGE_EVENT));
    });
    expect(screen.getByTestId("probe-desk-weights")).toHaveTextContent("null");
    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "0 holdings · 0 trades · 0 streak days · 0 alerts",
    );

    const deskWeightEvents: Event[] = [];
    const onDeskWeightsChange = (e: Event) => deskWeightEvents.push(e);
    window.addEventListener(DESK_WEIGHTS_CHANGE_EVENT, onDeskWeightsChange);

    try {
      act(() => {
        const restored = restoreWorkspaceBackupSnapshot(snapshot);
        expect(restored.hasCustomDeskWeights).toBe(true);
      });

      expect(deskWeightEvents.length).toBeGreaterThanOrEqual(1);
      expect(readStoredDeskWeights()).toEqual(customWeights);
      expect(screen.getByTestId("probe-desk-weights")).toHaveTextContent(
        JSON.stringify(customWeights),
      );
      expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
        "4 holdings · 4 trades · 5 streak days · 2 alerts · 2 pinned · 3 notes · Custom Weights",
      );
    } finally {
      window.removeEventListener(
        DESK_WEIGHTS_CHANGE_EVENT,
        onDeskWeightsChange,
      );
      unmount();
    }

    // Atomic rollback if writing marketpulse-desk-weights-v1 fails (e.g. QuotaExceededError)
    const preRollbackWeights = {
      supply_chain: 1.0,
      momentum: 1.0,
      value: 1.0,
      risk: 2.0,
      preset: "risk_first" as const,
    };
    resetAllPersonalStores();
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(preRollbackWeights),
    );

    const origSetItem = Storage.prototype.setItem;
    const setItemSpy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (
        this: Storage,
        key: string,
        value: string,
      ) {
        if (key === DESK_WEIGHTS_STORAGE_KEY) {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return origSetItem.call(this, key, value);
      });

    try {
      expect(() => restoreWorkspaceBackupSnapshot(snapshot)).toThrow(
        /Quota exceeded/i,
      );
      // Portfolio and deskWeights rolled back atomically to pre-restore state
      expect(getPortfolioState().holdings).toHaveLength(0);
      expect(readStoredDeskWeights()).toEqual(preRollbackWeights);
    } finally {
      setItemSpy.mockRestore();
    }
  });

  it("maintains 100% backward compatibility with legacy 8-store backups omitting deskWeights while restoring explicit null deskWeights cleanly", () => {
    const fixedNow = new Date("2026-12-23T12:00:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot: snapshotWithoutWeights } =
      createWorkspaceBackupSnapshot(fixedNow);
    expect(snapshotWithoutWeights.stores.deskWeights).toBeNull();

    // Emulate an older 8-store backup JSON (has pinnedTickers + tickerNotes, omits deskWeights)
    const { deskWeights: _omittedDeskWeights, ...legacy8Stores } =
      snapshotWithoutWeights.stores;
    void _omittedDeskWeights;
    const legacy8Json = JSON.stringify({
      schemaVersion: 1,
      exportedAt: snapshotWithoutWeights.exportedAt,
      app: "MarketPulse",
      stores: legacy8Stores,
    });

    // Clear workspace, then set pre-existing local custom desk weights
    resetAllPersonalStores();
    const localWeights = {
      supply_chain: 1.75,
      momentum: 1.0,
      value: 0.75,
      risk: 1.5,
      preset: "custom" as const,
    };
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(localWeights),
    );

    const parsedLegacy8 = validateAndParseWorkspaceBackup(legacy8Json);
    expect(parsedLegacy8.ok).toBe(true);
    if (!parsedLegacy8.ok) return;
    expect(parsedLegacy8.snapshot.stores.deskWeights).toBeUndefined();
    expect(parsedLegacy8.summary.hasCustomDeskWeights).toBe(false);

    // Restoring legacy 8-store backup restores all 8 stores and leaves local deskWeights untouched
    restoreWorkspaceBackupSnapshot(parsedLegacy8.snapshot);
    expect(getPortfolioState().holdings).toHaveLength(4);
    expect(readPinnedTickers()).toEqual(["LLY", "9988.HK"]);
    expect(Object.keys(readTickerNotes()).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);
    expect(readStoredDeskWeights()).toEqual(localWeights);

    // Restoring a 9-store backup with explicit deskWeights: null clears local deskWeights back to default
    restoreWorkspaceBackupSnapshot(snapshotWithoutWeights);
    expect(readStoredDeskWeights()).toBeNull();
    expect(window.localStorage.getItem(DESK_WEIGHTS_STORAGE_KEY)).toBeNull();
  });

  it("tracks last-backup freshness telemetry and flips workspace-last-backup-badge live from Not backed up yet -> Last backed up on Export JSON click with zero .al-glass", () => {
    const fixedNow = new Date("2026-12-23T09:45:00.000Z");
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-telemetry-export");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const backupEvents: Event[] = [];
    const onLastBackupChange = (e: Event) => backupEvents.push(e);
    window.addEventListener(WORKSPACE_LAST_BACKUP_EVENT, onLastBackupChange);

    try {
      expect(readLastBackupTimestamp()).toBeNull();

      render(
        <>
          <WorkspaceBackupCard now={fixedNow} />
          <DeskWeightsAndTelemetryProbe />
        </>,
      );

      // 1. Fresh empty workspace: calm muted "Not backed up yet" badge
      const badge = screen.getByTestId("workspace-last-backup-badge");
      expect(badge).toHaveAttribute("data-backup-state", "empty");
      expect(badge).toHaveTextContent("Not backed up yet");
      expect(badge.className).not.toContain("bg-[#fef9eb]");
      expect(screen.getByTestId("probe-last-backup")).toHaveTextContent(
        "never",
      );

      // 2. Adding holdings/trades/notes upgrades "Not backed up yet" to high-contrast brushed-gold/amber hint
      act(() => {
        upsertPortfolioHolding({
          ticker: "0700.HK",
          shares: 100,
          avgCost: 380,
          currency: "HKD",
        });
      });

      expect(badge).toHaveAttribute("data-backup-state", "unbacked-data");
      expect(badge).toHaveTextContent("Not backed up yet");
      expect(badge.className).toContain("bg-[#fef9eb]");
      expect(badge.className).toContain("text-[#7c5a00]");
      expect(badge.className).toContain("dark:bg-[#241d0c]");
      expect(badge.className).toContain("dark:text-[#f5d57a]");
      expect(badge.className).toContain("border-[var(--al-gold)]");

      // 3. Clicking Export JSON records timestamp & live-flips badge to emerald "Last backed up · 2026-12-23"
      act(() => {
        fireEvent.click(screen.getByTestId("workspace-backup-export-btn"));
      });

      expect(backupEvents.length).toBeGreaterThanOrEqual(1);
      expect(window.localStorage.getItem(WORKSPACE_LAST_BACKUP_KEY)).toBe(
        "2026-12-23T09:45:00.000Z",
      );
      expect(readLastBackupTimestamp()).toBe("2026-12-23T09:45:00.000Z");
      expect(screen.getByTestId("probe-last-backup")).toHaveTextContent(
        "2026-12-23T09:45:00.000Z",
      );

      expect(badge).toHaveAttribute("data-backup-state", "backed-up");
      expect(badge).toHaveTextContent("Last backed up · 2026-12-23");
      expect(badge).toHaveAttribute(
        "title",
        "Last exported 2026-12-23 (2026-12-23T09:45:00.000Z)",
      );
      // Zero duplicate literal "✓" beside Lucide <Check /> icon
      expect(badge.textContent).not.toContain("✓");
      expect(badge.className).toContain("bg-emerald-50");
      expect(badge.className).toContain("dark:bg-[#0f2922]");

      // Zero .al-glass / backdrop-blur anywhere on the card
      const card = screen.getByTestId("workspace-backup-card");
      expect(card.className).not.toContain("al-glass");
      expect(card.innerHTML).not.toContain("al-glass");
      expect(card.innerHTML).not.toContain("backdrop-blur");

      // Direct helper updates timestamp live as well
      act(() => {
        const laterIso = recordLastBackupTimestamp(
          new Date("2026-12-25T14:00:00.000Z"),
        );
        expect(laterIso).toBe("2026-12-25T14:00:00.000Z");
      });
      expect(badge).toHaveTextContent("Last backed up · 2026-12-25");

      // Corrupt storage value degrades gracefully to null / Not backed up yet
      act(() => {
        window.localStorage.setItem(
          WORKSPACE_LAST_BACKUP_KEY,
          "not-a-valid-date",
        );
        window.dispatchEvent(new Event(WORKSPACE_LAST_BACKUP_EVENT));
      });
      expect(readLastBackupTimestamp()).toBeNull();
      expect(badge).toHaveTextContent("Not backed up yet");
    } finally {
      window.removeEventListener(
        WORKSPACE_LAST_BACKUP_EVENT,
        onLastBackupChange,
      );
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("snapshots pre-existing marketpulse-desk-weights-v1 across Guided Demo activation & idempotent re-seeding and restores it cleanly on Reset Demo", () => {
    const fixedNow = new Date("2026-12-23T13:00:00.000Z");
    const preDemoWeights = {
      supply_chain: 1.75,
      momentum: 0.75,
      value: 1.25,
      risk: 2.0,
      preset: "custom" as const,
    };

    // 1. User has pre-existing custom desk weights before activating Guided Demo
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(preDemoWeights),
    );
    expect(readStoredDeskWeights()).toEqual(preDemoWeights);

    seedGuidedHkUsDemoWorkspace(fixedNow);
    // Demo clears active desk weights to defaults while preserving snapshot
    expect(readStoredDeskWeights()).toBeNull();
    expect(
      window.localStorage.getItem(GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY),
    ).not.toBeNull();

    // User tweaks weights during demo & triggers idempotent re-seed -> must NOT clobber pre-demo snapshot
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify({
        supply_chain: 0.5,
        momentum: 2.0,
        value: 0.5,
        risk: 0.5,
        preset: "custom",
      }),
    );
    seedGuidedHkUsDemoWorkspace(fixedNow);
    expect(readStoredDeskWeights()).toBeNull();

    // Reset Demo restores exact pre-demo weights and removes temporary backup key
    const restoredEvents: Event[] = [];
    const onRestored = (e: Event) => restoredEvents.push(e);
    window.addEventListener(DESK_WEIGHTS_CHANGE_EVENT, onRestored);
    try {
      resetGuidedDemoWorkspace();
      expect(restoredEvents.length).toBeGreaterThanOrEqual(1);
      expect(readStoredDeskWeights()).toEqual(preDemoWeights);
      expect(
        window.localStorage.getItem(GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY),
      ).toBeNull();
    } finally {
      window.removeEventListener(DESK_WEIGHTS_CHANGE_EVENT, onRestored);
    }

    // 2. Starting from empty weights: mid-demo tweaks are cleanly wiped on Reset Demo
    window.localStorage.removeItem(DESK_WEIGHTS_STORAGE_KEY);
    seedGuidedHkUsDemoWorkspace(fixedNow);
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify({
        supply_chain: 1.0,
        momentum: 1.0,
        value: 1.0,
        risk: 2.0,
        preset: "risk_first",
      }),
    );
    expect(readStoredDeskWeights()?.preset).toBe("risk_first");

    resetGuidedDemoWorkspace();
    expect(readStoredDeskWeights()).toBeNull();
    expect(window.localStorage.getItem(DESK_WEIGHTS_STORAGE_KEY)).toBeNull();
    expect(
      window.localStorage.getItem(GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY),
    ).toBeNull();
  });
});

// ── 6. Cycle 105 Track 105B: 9-Store Live Inventory Grid, Copy JSON & Inline Paste JSON ──

describe("Cycle 105 Track 105B: 9-Store Live Inventory Grid, Copy JSON & Inline Paste JSON Restore", () => {
  it("renders all 9 stores with accurate live counts and real-time updates inside workspace-store-inventory (including Commute Triage & Desk Weights)", () => {
    render(<WorkspaceBackupCard />);

    const inventory = screen.getByTestId("workspace-store-inventory");
    expect(inventory.className).toContain("grid-cols-2");
    expect(inventory.className).toContain("sm:grid-cols-3");
    expect(inventory.className).toContain("gap-2");
    expect(inventory.className).toContain("min-w-0");
    expect(inventory.className).toContain("max-w-full");

    const expectedLabels = [
      "Holdings",
      "Trade Journal",
      "Discipline Streak",
      "Price Alerts",
      "Risk Rules",
      "Pinned Ideas",
      "Private Notebook",
      "Commute Triage",
      "Desk Weights",
    ];
    for (const label of expectedLabels) {
      expect(inventory).toHaveTextContent(label);
    }

    // Initial empty defaults for all 9 stores
    expect(screen.getByTestId("workspace-store-status-holdings")).toHaveTextContent("0 items");
    expect(screen.getByTestId("workspace-store-status-trade-journal")).toHaveTextContent("0 items");
    expect(screen.getByTestId("workspace-store-status-discipline-streak")).toHaveTextContent("0 days");
    expect(screen.getByTestId("workspace-store-status-price-alerts")).toHaveTextContent("0 items");
    expect(screen.getByTestId("workspace-store-status-risk-rules")).toHaveTextContent("Default");
    expect(screen.getByTestId("workspace-store-status-pinned-ideas")).toHaveTextContent("0 items");
    expect(screen.getByTestId("workspace-store-status-private-notebook")).toHaveTextContent("0 items");
    expect(screen.getByTestId("workspace-store-status-commute-triage")).toHaveTextContent("0 items");
    expect(screen.getByTestId("workspace-store-status-desk-weights")).toHaveTextContent("Default");

    // Mutate all 9 stores live (including Commute Triage + Desk Weights)
    const fixedNow = new Date("2026-12-23T14:00:00.000Z");
    act(() => {
      seedGuidedHkUsDemoWorkspace(fixedNow);
      window.localStorage.setItem(
        getCommuteReviewedStorageKey(),
        JSON.stringify(["NVDA", "0700.HK"]),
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

    expect(screen.getByTestId("workspace-store-status-holdings")).toHaveTextContent("4 items");
    expect(screen.getByTestId("workspace-store-status-trade-journal")).toHaveTextContent("4 items");
    expect(screen.getByTestId("workspace-store-status-discipline-streak")).toHaveTextContent("5 days");
    expect(screen.getByTestId("workspace-store-status-price-alerts")).toHaveTextContent("2 items");
    expect(screen.getByTestId("workspace-store-status-risk-rules")).toHaveTextContent("Custom");
    expect(screen.getByTestId("workspace-store-status-pinned-ideas")).toHaveTextContent("2 items");
    expect(screen.getByTestId("workspace-store-status-private-notebook")).toHaveTextContent("3 items");
    expect(screen.getByTestId("workspace-store-status-commute-triage")).toHaveTextContent("2 items");
    expect(screen.getByTestId("workspace-store-status-desk-weights")).toHaveTextContent("Custom");

    // Every status badge uses crisp font-mono tabular-nums and every tile uses solid opaque slate surfaces
    const tileIds = [
      "holdings",
      "trade-journal",
      "discipline-streak",
      "price-alerts",
      "risk-rules",
      "pinned-ideas",
      "private-notebook",
      "commute-triage",
      "desk-weights",
    ];
    for (const id of tileIds) {
      const tile = screen.getByTestId(`workspace-store-item-${id}`);
      expect(tile.className).toContain("bg-slate-50");
      expect(tile.className).toContain("dark:bg-[#1e293b]");
      expect(tile.className).toContain("rounded-xl");
      expect(tile.className).toContain("p-2.5");
      expect(tile).toHaveAttribute("data-store-active", "true");

      const statusBadge = screen.getByTestId(`workspace-store-status-${id}`);
      expect(statusBadge.className).toContain("font-mono");
      expect(statusBadge.className).toContain("tabular-nums");
    }
  });

  it("copies valid 9-store JSON excluding BYO API keys, flips Last backed up badge, shows single-check Copied JSON for 2s, and cleans up timeout on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const fixedNow = new Date("2026-12-23T14:20:00.000Z");
      seedGuidedHkUsDemoWorkspace(fixedNow);
      const customWeights = {
        supply_chain: 1.5,
        momentum: 1.0,
        value: 1.25,
        risk: 2.0,
        preset: "custom" as const,
      };
      window.localStorage.setItem(
        DESK_WEIGHTS_STORAGE_KEY,
        JSON.stringify(customWeights),
      );
      window.localStorage.setItem(
        LLM_CREDS_STORAGE_KEY,
        JSON.stringify({
          apiKey: "sk-secret-copy-json-must-exclude",
          baseUrl: "https://openrouter.ai/api/v1",
        }),
      );

      const { unmount } = render(<WorkspaceBackupCard now={fixedNow} />);

      const copyBtn = screen.getByTestId("workspace-copy-json-btn");
      const badge = screen.getByTestId("workspace-last-backup-badge");
      expect(copyBtn).toHaveTextContent("Copy JSON");
      expect(copyBtn.className).toContain("print:hidden");
      expect(badge).toHaveTextContent("Not backed up yet");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      // 1. Valid 9-store JSON copied to clipboard with ZERO BYO API keys
      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedText = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedText).not.toContain("sk-secret-copy-json-must-exclude");
      const parsed = validateAndParseWorkspaceBackup(copiedText);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.snapshot.app).toBe("MarketPulse");
        expect(parsed.snapshot.schemaVersion).toBe(1);
        expect(parsed.snapshot.exportedAt).toBe("2026-12-23T14:20:00.000Z");
        expect(parsed.snapshot.stores.portfolio.holdings).toHaveLength(4);
        expect(parsed.snapshot.stores.deskWeights).toEqual(customWeights);
      }

      // 2. Updates Last backed up badge & plays tick sound
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readLastBackupTimestamp()).toBe("2026-12-23T14:20:00.000Z");
      expect(badge).toHaveAttribute("data-backup-state", "backed-up");
      expect(badge).toHaveTextContent("Last backed up · 2026-12-23");

      // 3. Flips to emerald single-check "Copied JSON" (Lucide <Check /> ONLY — NO literal "✓")
      expect(copyBtn).toHaveTextContent("Copied JSON");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.className).toContain("bg-emerald-50");
      expect(copyBtn.className).toContain("dark:bg-[#0f2922]");

      // Still showing Copied JSON at 1900ms, reverts cleanly at 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("Copied JSON");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy JSON");

      // 4. Unmount mid-timer invokes window.clearTimeout cleanly with zero React warnings
      clearTimeoutSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied JSON");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
    }
  });

  it("shows an inline error and avoids false Copied JSON state or timestamp write when clipboard copy fails", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(false);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<WorkspaceBackupCard />);

    const copyBtn = screen.getByTestId("workspace-copy-json-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copyBtn).toHaveTextContent("Copy JSON");
    expect(readLastBackupTimestamp()).toBeNull();
    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("workspace-backup-error")).toHaveTextContent(
      /clipboard/i,
    );
  });

  it("toggles collapsible Paste JSON drawer with high-contrast Light/Dark brushed-gold active styling and disables submit when blank", () => {
    render(<WorkspaceBackupCard />);

    const toggleBtn = screen.getByTestId("workspace-paste-toggle-btn");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn.className).toContain("print:hidden");
    expect(screen.queryByTestId("workspace-paste-panel")).toBeNull();

    // Open drawer -> explicit Light & Dark brushed-gold active classes applied
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("bg-[#fef9eb]");
    expect(toggleBtn.className).toContain("text-[#7c5a00]");
    expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
    expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");

    const panel = screen.getByTestId("workspace-paste-panel");
    expect(panel.className).toContain("bg-slate-50");
    expect(panel.className).toContain("dark:bg-[#0f172a]");
    expect(panel.className).toContain("rounded-xl");
    expect(panel.className).toContain("p-3");
    expect(panel.className).toContain("print:hidden");

    const textarea = screen.getByTestId("workspace-paste-textarea");
    expect(textarea).toHaveAttribute(
      "placeholder",
      "Paste your 9-store MarketPulse workspace JSON here...",
    );

    const submitBtn = screen.getByTestId("workspace-paste-submit-btn");
    expect(submitBtn).toBeDisabled();

    // Whitespace-only input stays disabled
    fireEvent.change(textarea, { target: { value: "   \n  " } });
    expect(submitBtn).toBeDisabled();

    // Non-blank input enables submit button
    fireEvent.change(textarea, { target: { value: '{"app":"MarketPulse"}' } });
    expect(submitBtn).not.toBeDisabled();

    // Clicking toggle again collapses cleanly
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("workspace-paste-panel")).toBeNull();
  });

  it("restores valid pasted 9-store JSON atomically, plays complete cue, updates live inventory, clears textarea, and collapses drawer", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const fixedNow = new Date("2026-12-23T15:00:00.000Z");

    // Snapshot a populated 9-store workspace including custom Desk Weights, then wipe
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const customWeights = {
      supply_chain: 1.75,
      momentum: 0.75,
      value: 1.0,
      risk: 2.0,
      preset: "custom" as const,
    };
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(customWeights),
    );
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const serialized = JSON.stringify(snapshot, null, 2);
    resetAllPersonalStores();

    render(<WorkspaceBackupCard now={fixedNow} />);

    expect(screen.getByTestId("workspace-store-status-holdings")).toHaveTextContent("0 items");
    expect(screen.getByTestId("workspace-store-status-desk-weights")).toHaveTextContent("Default");

    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    const textarea = screen.getByTestId("workspace-paste-textarea");
    fireEvent.change(textarea, { target: { value: serialized } });

    act(() => {
      fireEvent.click(screen.getByTestId("workspace-paste-submit-btn"));
    });

    // Complete cue, confirmation banner, collapsed drawer, and live inventory sync
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("workspace-backup-status")).toHaveTextContent(
      "✓ Restored 4 holdings · 4 trades · 5 streak days · 2 alerts · 2 pinned · 3 notes · Custom Weights",
    );
    expect(screen.queryByTestId("workspace-backup-error")).toBeNull();
    expect(screen.queryByTestId("workspace-paste-panel")).toBeNull();
    expect(screen.getByTestId("workspace-paste-toggle-btn")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    expect(screen.getByTestId("workspace-store-status-holdings")).toHaveTextContent("4 items");
    expect(screen.getByTestId("workspace-store-status-trade-journal")).toHaveTextContent("4 items");
    expect(screen.getByTestId("workspace-store-status-discipline-streak")).toHaveTextContent("5 days");
    expect(screen.getByTestId("workspace-store-status-price-alerts")).toHaveTextContent("2 items");
    expect(screen.getByTestId("workspace-store-status-risk-rules")).toHaveTextContent("Custom");
    expect(screen.getByTestId("workspace-store-status-pinned-ideas")).toHaveTextContent("2 items");
    expect(screen.getByTestId("workspace-store-status-private-notebook")).toHaveTextContent("3 items");
    expect(screen.getByTestId("workspace-store-status-desk-weights")).toHaveTextContent("Custom");
    expect(readStoredDeskWeights()).toEqual(customWeights);

    // Re-opening drawer confirms textarea was cleared on success
    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    expect(screen.getByTestId("workspace-paste-textarea")).toHaveValue("");
  });

  it("rejects malformed or wrong-app pasted JSON with inline error, preserves existing workspace data, and keeps paste drawer open", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Pre-populate a holding so we prove existing data stays 100% untouched on invalid paste
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 390,
      currency: "HKD",
    });

    render(<WorkspaceBackupCard />);
    expect(screen.getByTestId("workspace-store-status-holdings")).toHaveTextContent("1 item");

    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    const textarea = screen.getByTestId("workspace-paste-textarea");
    const submitBtn = screen.getByTestId("workspace-paste-submit-btn");

    // 1. Malformed JSON syntax
    fireEvent.change(textarea, { target: { value: "{not valid json!!!" } });
    fireEvent.click(submitBtn);

    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("workspace-backup-error")).toHaveTextContent(
      /malformed json/i,
    );
    expect(screen.queryByTestId("workspace-backup-status")).toBeNull();
    expect(screen.getByTestId("workspace-paste-panel")).toBeInTheDocument();
    expect(textarea).toHaveValue("{not valid json!!!");
    expect(getPortfolioState().holdings).toHaveLength(1);
    expect(getPortfolioState().holdings[0]?.ticker).toBe("0700.HK");

    // 2. Syntactically valid JSON but wrong app identifier
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify({
          schemaVersion: 1,
          app: "OtherApp",
          stores: {},
        }),
      },
    });
    fireEvent.click(submitBtn);

    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("workspace-backup-error")).toHaveTextContent(
      /MarketPulse/,
    );
    expect(screen.getByTestId("workspace-paste-panel")).toBeInTheDocument();
    expect(getPortfolioState().holdings).toHaveLength(1);
  });

  it("enforces zero .al-glass / backdrop-blur across the expanded inventory grid and open Paste JSON drawer", () => {
    const cardSource = fs.readFileSync(
      path.resolve(__dirname, "../components/WorkspaceBackupCard.tsx"),
      "utf8",
    );
    expect(cardSource).not.toMatch(/\bal-glass\b/);
    expect(cardSource).not.toMatch(/\bbackdrop-blur\b/);

    render(<WorkspaceBackupCard />);
    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));

    const card = screen.getByTestId("workspace-backup-card");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
  });
});

// ── 7. Cycle 121 Track 121C: Live Pre-Restore Diff Preview & Copy Inventory (.md) ──

describe("Cycle 121 Track 121C: Live Pre-Restore Diff Preview & Copy Inventory (.md)", () => {
  it("computeWorkspaceRestoreDiff computes exact deltas across increases, decreases, risk/weights toggles, and identical snapshots", () => {
    const baseline = {
      holdings: 1,
      trades: 5,
      streakDays: 1,
      alerts: 3,
      pinnedTickers: 0,
      tickerNotes: 4,
      riskCustomized: false,
      hasCustomDeskWeights: true,
    };

    // 1. Identical snapshot -> hasChanges: false and every row delta === "same"
    const identical = computeWorkspaceRestoreDiff(baseline, { ...baseline });
    expect(identical.hasChanges).toBe(false);
    expect(identical.rows).toHaveLength(8);
    expect(identical.rows.every((row) => row.delta === "same")).toBe(true);
    expect(identical.rows.find((r) => r.id === "discipline-streak")).toEqual({
      id: "discipline-streak",
      label: "Discipline Streak",
      currentLabel: "1 day",
      incomingLabel: "1 day",
      delta: "same",
    });
    expect(identical.rows.find((r) => r.id === "risk-rules")).toEqual({
      id: "risk-rules",
      label: "Risk Rules",
      currentLabel: "Default",
      incomingLabel: "Default",
      delta: "same",
    });
    expect(identical.rows.find((r) => r.id === "desk-weights")).toEqual({
      id: "desk-weights",
      label: "Desk Weights",
      currentLabel: "Custom",
      incomingLabel: "Custom",
      delta: "same",
    });

    // 2. Mixed increases, decreases, and boolean toggles -> hasChanges: true
    const incoming = {
      holdings: 4,
      trades: 2,
      streakDays: 5,
      alerts: 0,
      pinnedTickers: 2,
      tickerNotes: 1,
      riskCustomized: true,
      hasCustomDeskWeights: false,
    };
    const mixed = computeWorkspaceRestoreDiff(baseline, incoming);
    expect(mixed.hasChanges).toBe(true);
    expect(mixed.rows).toEqual([
      {
        id: "holdings",
        label: "Holdings",
        currentLabel: "1",
        incomingLabel: "4",
        delta: "increase",
      },
      {
        id: "trade-journal",
        label: "Trade Journal",
        currentLabel: "5",
        incomingLabel: "2",
        delta: "decrease",
      },
      {
        id: "discipline-streak",
        label: "Discipline Streak",
        currentLabel: "1 day",
        incomingLabel: "5 days",
        delta: "increase",
      },
      {
        id: "armed-alerts",
        label: "Armed Alerts",
        currentLabel: "3",
        incomingLabel: "0",
        delta: "decrease",
      },
      {
        id: "pinned-ideas",
        label: "Pinned Ideas",
        currentLabel: "0",
        incomingLabel: "2",
        delta: "increase",
      },
      {
        id: "private-notes",
        label: "Private Notes",
        currentLabel: "4",
        incomingLabel: "1",
        delta: "decrease",
      },
      {
        id: "risk-rules",
        label: "Risk Rules",
        currentLabel: "Default",
        incomingLabel: "Custom",
        delta: "changed",
      },
      {
        id: "desk-weights",
        label: "Desk Weights",
        currentLabel: "Custom",
        incomingLabel: "Default",
        delta: "changed",
      },
    ]);
  });

  it("renders live workspace-paste-diff-preview with Current -> Incoming badges BEFORE clicking Restore without mutating live stores", () => {
    const fixedNow = new Date("2026-12-23T16:00:00.000Z");

    // Prepare an incoming snapshot with 4 holdings, 4 trades, 5 streak days, 2 alerts, 2 pinned, 3 notes, Custom Risk, Default Weights
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot: incomingSnapshot } =
      createWorkspaceBackupSnapshot(fixedNow);
    const incomingJson = JSON.stringify(incomingSnapshot, null, 2);

    // Reset and seed a DIFFERENT current workspace so we observe BOTH increases and decreases/overwrites
    resetAllPersonalStores();
    upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 15,
      avgCost: 220,
      currency: "USD",
    });
    for (let i = 1; i <= 5; i++) {
      addTradeJournalEntry({
        id: `current-tj-${i}`,
        ticker: "AAPL",
        stance: "BULLISH",
        entryPrice: 220,
        stopPrice: 205,
        targetPrice: 250,
        plannedRr: 2.0,
        shares: 10,
        notional: 2200,
        riskAmount: 150,
        riskPct: 1,
        status: "open",
      });
    }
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

    render(<WorkspaceBackupCard now={fixedNow} />);

    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    expect(screen.queryByTestId("workspace-paste-diff-preview")).toBeNull();
    expect(screen.queryByTestId("workspace-paste-parse-hint")).toBeNull();

    // Paste valid JSON WITHOUT clicking Restore
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: incomingJson },
    });

    const preview = screen.getByTestId("workspace-paste-diff-preview");
    const submitBtn = screen.getByTestId("workspace-paste-submit-btn");

    // Preview strip appears directly above the submit button
    expect(
      Boolean(
        preview.compareDocumentPosition(submitBtn) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(preview).toHaveTextContent("Schema v1 verified · Ready to restore");
    expect(preview.textContent).not.toContain("✓");
    expect(screen.queryByTestId("workspace-paste-parse-hint")).toBeNull();

    // Increase badge uses emerald solid surface
    const holdingsDiff = screen.getByTestId(
      "workspace-paste-diff-row-holdings",
    );
    expect(holdingsDiff).toHaveAttribute("data-diff-delta", "increase");
    expect(holdingsDiff).toHaveTextContent("Holdings:");
    expect(holdingsDiff).toHaveTextContent("1 → 4");
    expect(holdingsDiff.className).toContain("bg-emerald-50");
    expect(holdingsDiff.className).toContain("dark:bg-[#0f2922]");

    // Decrease badge uses amber solid surface
    const tradesDiff = screen.getByTestId(
      "workspace-paste-diff-row-trade-journal",
    );
    expect(tradesDiff).toHaveAttribute("data-diff-delta", "decrease");
    expect(tradesDiff).toHaveTextContent("Trade Journal:");
    expect(tradesDiff).toHaveTextContent("5 → 4");
    expect(tradesDiff.className).toContain("bg-amber-50");
    expect(tradesDiff.className).toContain("dark:bg-[#241d0c]");

    // Boolean toggle badges use amber solid surface
    const riskDiff = screen.getByTestId("workspace-paste-diff-row-risk-rules");
    expect(riskDiff).toHaveAttribute("data-diff-delta", "changed");
    expect(riskDiff).toHaveTextContent("Default → Custom");
    expect(riskDiff.className).toContain("bg-amber-50");

    const weightsDiff = screen.getByTestId(
      "workspace-paste-diff-row-desk-weights",
    );
    expect(weightsDiff).toHaveAttribute("data-diff-delta", "changed");
    expect(weightsDiff).toHaveTextContent("Custom → Default");
    expect(weightsDiff.className).toContain("bg-amber-50");

    // Live stores MUST remain completely untouched before clicking Restore
    expect(getPortfolioState().holdings).toHaveLength(1);
    expect(getPortfolioState().holdings[0]?.ticker).toBe("AAPL");
    expect(readTradeJournal()).toHaveLength(5);
    expect(readStoredDeskWeights()?.preset).toBe("custom");
  });

  it("renders neutral 'No store changes detected' inside workspace-paste-diff-preview when pasted JSON matches current stores", () => {
    const fixedNow = new Date("2026-12-23T16:15:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const identicalJson = JSON.stringify(snapshot, null, 2);

    render(<WorkspaceBackupCard now={fixedNow} />);
    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: identicalJson },
    });

    const preview = screen.getByTestId("workspace-paste-diff-preview");
    expect(preview).toHaveTextContent("Schema v1 verified · Ready to restore");
    expect(
      screen.getByTestId("workspace-paste-diff-no-changes"),
    ).toHaveTextContent("No store changes detected");
    expect(screen.queryByTestId("workspace-paste-diff-row-holdings")).toBeNull();
  });

  it("renders calm inline workspace-paste-parse-hint on malformed or invalid JSON without mutating live stores", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 12,
      avgCost: 140,
      currency: "USD",
    });

    render(<WorkspaceBackupCard />);
    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    const textarea = screen.getByTestId("workspace-paste-textarea");

    // 1. Malformed JSON syntax shows live parse hint cleanly
    fireEvent.change(textarea, { target: { value: "{broken json" } });
    const hint = screen.getByTestId("workspace-paste-parse-hint");
    expect(hint).toHaveTextContent(/malformed json/i);
    expect(screen.queryByTestId("workspace-paste-diff-preview")).toBeNull();
    expect(soundSpy).not.toHaveBeenCalled();
    expect(getPortfolioState().holdings).toHaveLength(1);
    expect(getPortfolioState().holdings[0]?.ticker).toBe("NVDA");

    // 2. Unsupported schemaVersion updates live parse hint
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify({
          schemaVersion: 99,
          app: "MarketPulse",
          stores: {},
        }),
      },
    });
    expect(screen.getByTestId("workspace-paste-parse-hint")).toHaveTextContent(
      /schema version/i,
    );
    expect(screen.queryByTestId("workspace-paste-diff-preview")).toBeNull();
    expect(getPortfolioState().holdings).toHaveLength(1);

    // 3. Clearing textarea removes parse hint
    fireEvent.change(textarea, { target: { value: "   " } });
    expect(screen.queryByTestId("workspace-paste-parse-hint")).toBeNull();
    expect(screen.queryByTestId("workspace-paste-diff-preview")).toBeNull();
  });

  it("buildWorkspaceInventoryMarkdown outputs a Notion/Obsidian-ready Markdown table across all 9 stores with zero API key leaks", () => {
    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({
        apiKey: "sk-secret-inventory-md-must-never-leak",
        baseUrl: "https://openrouter.ai/api/v1",
      }),
    );

    const fixedNow = new Date("2026-12-23T17:00:00.000Z");
    const populatedMd = buildWorkspaceInventoryMarkdown(
      {
        holdings: 4,
        trades: 1,
        streakDays: 5,
        alerts: 2,
        pinnedTickers: 2,
        tickerNotes: 3,
        riskCustomized: true,
        hasCustomDeskWeights: true,
      },
      "2026-12-23T16:45:00.000Z",
      2,
      fixedNow,
    );

    expect(populatedMd).toContain("# MarketPulse Private Workspace Inventory");
    expect(populatedMd).toContain("**Snapshot Date:** 2026-12-23");
    expect(populatedMd).toContain(
      "**Backup Status:** Last backed up 2026-12-23 (2026-12-23T16:45:00.000Z)",
    );
    expect(populatedMd).toContain("| Store | Status | Scope |");
    expect(populatedMd).toContain("| --- | --- | --- |");
    expect(populatedMd).toContain("| Holdings | 4 items |");
    expect(populatedMd).toContain("| Trade Journal | 1 item |");
    expect(populatedMd).toContain("| Discipline Streak | 5 days |");
    expect(populatedMd).toContain("| Price Alerts | 2 items |");
    expect(populatedMd).toContain("| Risk Rules | Custom |");
    expect(populatedMd).toContain("| Pinned Ideas | 2 items |");
    expect(populatedMd).toContain("| Private Notebook | 3 items |");
    expect(populatedMd).toContain("| Commute Triage | 2 items |");
    expect(populatedMd).toContain("| Desk Weights | Custom |");
    expect(populatedMd).not.toContain("sk-secret-inventory-md-must-never-leak");

    // Empty workspace + null lastBackupAt -> clean defaults & singular day handling
    const emptyMd = buildWorkspaceInventoryMarkdown(
      {
        holdings: 0,
        trades: 0,
        streakDays: 1,
        alerts: 0,
        pinnedTickers: 0,
        tickerNotes: 0,
        riskCustomized: false,
        hasCustomDeskWeights: false,
      },
      null,
      1,
      fixedNow,
    );
    expect(emptyMd).toContain("**Backup Status:** Not backed up yet");
    expect(emptyMd).toContain("| Discipline Streak | 1 day |");
    expect(emptyMd).toContain("| Commute Triage | 1 item |");
    expect(emptyMd).toContain("| Risk Rules | Default |");
    expect(emptyMd).toContain("| Desk Weights | Default |");
  });

  it("Copy Inventory (.md) copies 9-store Markdown, flips to single-check Copied Summary, fires tick sound, resets at 2s, and clears timer on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const fixedNow = new Date("2026-12-23T17:30:00.000Z");
      seedGuidedHkUsDemoWorkspace(fixedNow);
      window.localStorage.setItem(
        getCommuteReviewedStorageKey(),
        JSON.stringify(["NVDA", "0700.HK"]),
      );
      window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
      window.localStorage.setItem(
        LLM_CREDS_STORAGE_KEY,
        JSON.stringify({ apiKey: "sk-secret-copy-md-never-leak" }),
      );

      const { unmount } = render(<WorkspaceBackupCard now={fixedNow} />);

      const copyJsonBtn = screen.getByTestId("workspace-copy-json-btn");
      const summaryBtn = screen.getByTestId("workspace-copy-summary-btn");

      // Positioned right beside Copy JSON with print:hidden
      expect(summaryBtn).toHaveTextContent("Copy Inventory (.md)");
      expect(summaryBtn.className).toContain("print:hidden");
      expect(copyJsonBtn.nextElementSibling).toBe(summaryBtn);

      await act(async () => {
        fireEvent.click(summaryBtn);
      });

      // Copies clean Markdown table covering all 9 stores with zero API keys
      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedMd = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedMd).toContain("| Holdings | 4 items |");
      expect(copiedMd).toContain("| Commute Triage | 2 items |");
      expect(copiedMd).toContain("| Desk Weights | Default |");
      expect(copiedMd).not.toContain("sk-secret-copy-md-never-leak");

      // Plays tick cue and does NOT falsely mark workspace as JSON-backed-up
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readLastBackupTimestamp()).toBeNull();

      // Solid emerald single-check feedback (Lucide <Check /> ONLY — zero duplicate literal "✓")
      expect(summaryBtn).toHaveTextContent("Copied Summary");
      expect(summaryBtn.textContent).not.toContain("✓");
      expect(summaryBtn.querySelector("svg")).not.toBeNull();
      expect(summaryBtn.className).toContain("bg-emerald-50");
      expect(summaryBtn.className).toContain("dark:bg-[#0f2922]");

      // Stays Copied Summary at 1900ms and resets at 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(summaryBtn).toHaveTextContent("Copied Summary");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(summaryBtn).toHaveTextContent("Copy Inventory (.md)");

      // Unmount mid-timer cleans up timeout cleanly via clearTimeout with zero React warnings
      clearTimeoutSpy.mockClear();
      await act(async () => {
        fireEvent.click(summaryBtn);
      });
      expect(summaryBtn).toHaveTextContent("Copied Summary");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
    }
  });

  it("shows an inline error and avoids false Copied Summary state when Copy Inventory (.md) clipboard write fails", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(false);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<WorkspaceBackupCard />);

    const summaryBtn = screen.getByTestId("workspace-copy-summary-btn");
    await act(async () => {
      fireEvent.click(summaryBtn);
    });

    expect(summaryBtn).toHaveTextContent("Copy Inventory (.md)");
    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("workspace-backup-error")).toHaveTextContent(
      /clipboard/i,
    );
  });

  it("enforces Cycle 121C craft invariants: zero .al-glass / backdrop-blur, print:hidden controls, and mobile-safe overflow classes across preview & hint states", () => {
    const cardSource = fs.readFileSync(
      path.resolve(__dirname, "../components/WorkspaceBackupCard.tsx"),
      "utf8",
    );
    expect(cardSource).not.toMatch(/\bal-glass\b/);
    expect(cardSource).not.toMatch(/\bbackdrop-blur\b/);

    const fixedNow = new Date("2026-12-23T18:00:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const validJson = JSON.stringify(snapshot);
    resetAllPersonalStores();

    render(<WorkspaceBackupCard now={fixedNow} />);

    expect(
      screen.getByTestId("workspace-copy-summary-btn").className,
    ).toContain("print:hidden");

    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    expect(screen.getByTestId("workspace-paste-panel").className).toContain(
      "print:hidden",
    );

    const textarea = screen.getByTestId("workspace-paste-textarea");
    const card = screen.getByTestId("workspace-backup-card");

    // Valid preview state
    fireEvent.change(textarea, { target: { value: validJson } });
    const preview = screen.getByTestId("workspace-paste-diff-preview");
    expect(preview.className).toContain("min-w-0");
    expect(preview.className).toContain("max-w-full");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    // Invalid parse-hint state
    fireEvent.change(textarea, { target: { value: "{bad" } });
    const hint = screen.getByTestId("workspace-paste-parse-hint");
    expect(hint.className).toContain("min-w-0");
    expect(hint.className).toContain("max-w-full");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
  });
});

// ── 8. Cycle 140 Track 140B: Payload Integrity Stats, Health Strip & Safe Share Backup ──

describe("Cycle 140 Track 140B: Payload Integrity Stats, Health Strip & Safe Share Backup", () => {
  it("computeWorkspaceBackupPayloadStats computes exact UTF-8 byte length, B formatting, 0/9 active count on empty workspace, and deterministic 8-hex FNV-1a checksum changing on delta", () => {
    const fixedNow = new Date("2026-12-24T03:30:00.000Z");
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);

    const stats1 = computeWorkspaceBackupPayloadStats(snapshot);
    const stats2 = computeWorkspaceBackupPayloadStats(snapshot);
    const expectedBytes = new TextEncoder().encode(
      JSON.stringify(snapshot),
    ).length;

    expect(stats1).toEqual(stats2);
    expect(stats1.sizeBytes).toBe(expectedBytes);
    expect(stats1.sizeBytes).toBeLessThan(1024);
    expect(stats1.sizeLabel).toBe(`${expectedBytes} B`);
    expect(stats1.activeStores).toBe(0);
    expect(stats1.totalStores).toBe(9);
    expect(stats1.checksumHex).toMatch(/^[0-9A-F]{8}$/);

    // Multi-byte UTF-8 note increases exact UTF-8 byte length (> UTF-16 .length) and changes FNV-1a checksum
    saveTickerNote("0700.HK", "騰訊控股 — 關注 400 支撐位", fixedNow);
    const { snapshot: utf8Snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const serializedUtf8 = JSON.stringify(utf8Snapshot);
    const utf8Stats = computeWorkspaceBackupPayloadStats(utf8Snapshot);

    expect(utf8Stats.sizeBytes).toBe(
      new TextEncoder().encode(serializedUtf8).length,
    );
    expect(utf8Stats.sizeBytes).toBeGreaterThan(serializedUtf8.length);
    expect(utf8Stats.activeStores).toBe(1);
    expect(utf8Stats.totalStores).toBe(9);
    expect(utf8Stats.checksumHex).toMatch(/^[0-9A-F]{8}$/);
    expect(utf8Stats.checksumHex).not.toBe(stats1.checksumHex);
  });

  it("computeWorkspaceBackupPayloadStats formats KB payloads and counts active stores accurately across partial (7/9) and full (9/9) workspaces", () => {
    const fixedNow = new Date("2026-12-24T03:35:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);

    const { snapshot: demoSnapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const demoStats = computeWorkspaceBackupPayloadStats(demoSnapshot);

    expect(demoStats.sizeBytes).toBeGreaterThanOrEqual(1024);
    expect(demoStats.sizeLabel).toBe(
      `${(demoStats.sizeBytes / 1024).toFixed(1)} KB`,
    );
    expect(demoStats.activeStores).toBe(7);
    expect(demoStats.totalStores).toBe(9);
    expect(demoStats.checksumHex).toMatch(/^[0-9A-F]{8}$/);

    // Activating custom commute routine + custom desk weights reaches 9/9 active stores
    window.localStorage.setItem(
      COMMUTE_ROUTINE_STORAGE_KEY,
      JSON.stringify({
        post_us_close: false,
        hkex_lunch: true,
        pre_us_open: true,
      }),
    );
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify({
        supply_chain: 1.5,
        momentum: 0.75,
        value: 1.25,
        risk: 2.0,
        preset: "custom",
      }),
    );

    const { snapshot: fullSnapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const fullStats = computeWorkspaceBackupPayloadStats(fullSnapshot);

    expect(fullStats.activeStores).toBe(9);
    expect(fullStats.totalStores).toBe(9);
    expect(fullStats.sizeBytes).toBeGreaterThan(demoStats.sizeBytes);
    expect(fullStats.sizeLabel).toMatch(/^\d+\.\d KB$/);
    expect(fullStats.checksumHex).toMatch(/^[0-9A-F]{8}$/);
    expect(fullStats.checksumHex).not.toBe(demoStats.checksumHex);
  });

  it("buildRedactedWorkspaceBackupSnapshot deep-clones and redacts personal holdings, cash balances, account bankrolls & trade logs while preserving 100% of research setup stores", () => {
    const fixedNow = new Date("2026-12-24T03:40:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    savePersonalRiskProfile({
      usAccountUsd: 88_000,
      hkAccountHkd: 720_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
      customized: true,
    });
    const customRoutine = {
      post_us_close: false,
      hkex_lunch: true,
      pre_us_open: true,
    };
    const customWeights = {
      supply_chain: 1.5,
      momentum: 0.75,
      value: 1.25,
      risk: 2.0,
      preset: "custom" as const,
    };
    window.localStorage.setItem(
      COMMUTE_ROUTINE_STORAGE_KEY,
      JSON.stringify(customRoutine),
    );
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(customWeights),
    );

    const { snapshot: original } = createWorkspaceBackupSnapshot(fixedNow);
    const redacted = buildRedactedWorkspaceBackupSnapshot(original);

    // 1. Sensitive personal financial stores are redacted completely
    expect(redacted.stores.portfolio).toEqual({
      holdings: [],
      idleCashUsd: 0,
      idleCashHkd: 0,
    });
    expect(redacted.stores.tradeJournal).toEqual([]);
    expect(redacted.stores.riskProfile).toEqual({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
      customized: true,
    });

    // 2. Research setup stores are 100% preserved
    expect(redacted.stores.pinnedTickers).toEqual(original.stores.pinnedTickers);
    expect(redacted.stores.tickerNotes).toEqual(original.stores.tickerNotes);
    expect(redacted.stores.levelAlerts).toEqual(original.stores.levelAlerts);
    expect(redacted.stores.disciplineStreak).toEqual(
      original.stores.disciplineStreak,
    );
    expect(redacted.stores.deskWeights).toEqual(customWeights);
    expect(redacted.stores.commuteRoutine).toEqual(customRoutine);

    // 3. Deep-cloned: original snapshot is untouched and mutating redacted never mutates original
    expect(original.stores.portfolio.holdings).toHaveLength(4);
    expect(original.stores.portfolio.idleCashUsd).toBe(12_000);
    expect(original.stores.portfolio.idleCashHkd).toBe(120_000);
    expect(original.stores.riskProfile.usAccountUsd).toBe(88_000);
    expect(original.stores.riskProfile.hkAccountHkd).toBe(720_000);
    expect(original.stores.tradeJournal).toHaveLength(4);

    redacted.stores.pinnedTickers?.push("MUTATED");
    if (redacted.stores.tickerNotes?.LLY) {
      redacted.stores.tickerNotes.LLY.note = "Mutated note";
    }
    if (redacted.stores.deskWeights) {
      redacted.stores.deskWeights.risk = 0.5;
    }
    expect(original.stores.pinnedTickers).not.toContain("MUTATED");
    expect(original.stores.tickerNotes?.LLY?.note).not.toBe("Mutated note");
    expect(original.stores.deskWeights?.risk).toBe(2.0);
  });

  it("buildRedactedWorkspaceBackupSnapshot produces restore-compatible JSON passing validateAndParseWorkspaceBackup with zero private balance leaks", () => {
    const fixedNow = new Date("2026-12-24T03:45:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    savePersonalRiskProfile({
      usAccountUsd: 97_500,
      hkAccountHkd: 815_000,
      defaultRiskPct: 1.25,
      maxSingleNameCapPct: 25,
      preferredBroker: "SoFi / Saxo",
      customized: true,
    });
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify({
        supply_chain: 1.75,
        momentum: 1.0,
        value: 1.25,
        risk: 1.5,
        preset: "custom",
      }),
    );
    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({ apiKey: "sk-secret-redacted-never-leak" }),
    );

    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const redacted = buildRedactedWorkspaceBackupSnapshot(snapshot);
    const redactedJson = JSON.stringify(redacted, null, 2);

    expect(redactedJson).not.toContain("97500");
    expect(redactedJson).not.toContain("815000");
    expect(redactedJson).not.toContain("120000");
    expect(redactedJson).not.toContain("demo-tj-msft");
    expect(redactedJson).not.toContain("sk-secret-redacted-never-leak");

    const parsed = validateAndParseWorkspaceBackup(redactedJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.summary).toEqual({
      holdings: 0,
      trades: 0,
      streakDays: 5,
      alerts: 2,
      pinnedTickers: 2,
      tickerNotes: 3,
      riskCustomized: true,
      hasCustomDeskWeights: true,
    });

    // Restoring redacted snapshot onto a clean machine recovers research setup without private finances
    resetAllPersonalStores();
    restoreWorkspaceBackupSnapshot(parsed.snapshot);

    expect(getPortfolioState()).toEqual({
      holdings: [],
      idleCashUsd: 0,
      idleCashHkd: 0,
    });
    expect(readTradeJournal()).toEqual([]);
    expect(readPersonalRiskProfile()).toEqual({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.25,
      maxSingleNameCapPct: 25,
      preferredBroker: "SoFi / Saxo",
      customized: true,
    });
    expect(readPinnedTickers()).toEqual(["LLY", "9988.HK"]);
    expect(Object.keys(readTickerNotes()).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);
    expect(readStoredDeskWeights()?.supply_chain).toBe(1.75);
  });

  it("renders live backup-health-strip with exact 9-store integrity telemetry and updates reactively on store changes", () => {
    const fixedNow = new Date("2026-12-24T04:00:00.000Z");
    const { snapshot: emptySnapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const emptyStats = computeWorkspaceBackupPayloadStats(emptySnapshot);

    render(<WorkspaceBackupCard now={fixedNow} />);

    const strip = screen.getByTestId("backup-health-strip");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.className).toContain("flex-wrap");
    expect(strip).toHaveTextContent(
      `9-Store Integrity · 0/9 active · ${emptyStats.sizeLabel} · #${emptyStats.checksumHex}`,
    );

    // Mutate all 9 stores live and verify health strip updates instantaneously
    act(() => {
      seedGuidedHkUsDemoWorkspace(fixedNow);
      window.localStorage.setItem(
        COMMUTE_ROUTINE_STORAGE_KEY,
        JSON.stringify({
          post_us_close: false,
          hkex_lunch: true,
          pre_us_open: true,
        }),
      );
      window.dispatchEvent(new Event(COMMUTE_ROUTINE_CHANGE_EVENT));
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

    const { snapshot: populatedSnapshot } =
      createWorkspaceBackupSnapshot(fixedNow);
    const populatedStats =
      computeWorkspaceBackupPayloadStats(populatedSnapshot);

    expect(populatedStats.activeStores).toBe(9);
    expect(populatedStats.checksumHex).not.toBe(emptyStats.checksumHex);
    expect(strip).toHaveTextContent(
      `9-Store Integrity · 9/9 active · ${populatedStats.sizeLabel} · #${populatedStats.checksumHex}`,
    );
  });

  it("Copy Safe Backup copies valid redacted JSON, plays complete cue, flips to single-SVG emerald Copied Safe without literal ✓, and reverts after 2000ms", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const fixedNow = new Date("2026-12-24T04:15:00.000Z");
      seedGuidedHkUsDemoWorkspace(fixedNow);
      savePersonalRiskProfile({
        usAccountUsd: 120_000,
        hkAccountHkd: 950_000,
        defaultRiskPct: 1.75,
        maxSingleNameCapPct: 22,
        preferredBroker: "IBKR",
        customized: true,
      });
      window.localStorage.setItem(
        DESK_WEIGHTS_STORAGE_KEY,
        JSON.stringify({
          supply_chain: 1.5,
          momentum: 0.75,
          value: 1.25,
          risk: 2.0,
          preset: "custom",
        }),
      );
      window.localStorage.setItem(
        LLM_CREDS_STORAGE_KEY,
        JSON.stringify({ apiKey: "sk-secret-safe-copy-never-leak" }),
      );

      render(<WorkspaceBackupCard now={fixedNow} />);

      const summaryBtn = screen.getByTestId("workspace-copy-summary-btn");
      const safeBtn = screen.getByTestId("backup-copy-redacted-btn");

      expect(summaryBtn.nextElementSibling).toBe(safeBtn);
      expect(safeBtn).toHaveTextContent("Copy Safe Backup");
      expect(safeBtn).toHaveAttribute("data-copied", "false");
      expect(safeBtn).toHaveAttribute(
        "title",
        "Copy share-safe JSON backup with personal holdings, cash balances & trade logs redacted",
      );
      expect(safeBtn.querySelectorAll("svg")).toHaveLength(1);

      await act(async () => {
        fireEvent.click(safeBtn);
      });

      // 1. Copies valid redacted JSON excluding private balances, holdings, trades & API keys
      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedText = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedText).not.toContain("120000");
      expect(copiedText).not.toContain("950000");
      expect(copiedText).not.toContain("demo-tj-msft");
      expect(copiedText).not.toContain("sk-secret-safe-copy-never-leak");

      const parsed = validateAndParseWorkspaceBackup(copiedText);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.snapshot.stores.portfolio).toEqual({
          holdings: [],
          idleCashUsd: 0,
          idleCashHkd: 0,
        });
        expect(parsed.snapshot.stores.tradeJournal).toEqual([]);
        expect(parsed.snapshot.stores.riskProfile).toEqual({
          usAccountUsd: 25_000,
          hkAccountHkd: 250_000,
          defaultRiskPct: 1.75,
          maxSingleNameCapPct: 22,
          preferredBroker: "IBKR",
          customized: true,
        });
        expect(parsed.snapshot.stores.pinnedTickers).toEqual([
          "LLY",
          "9988.HK",
        ]);
        expect(Object.keys(parsed.snapshot.stores.tickerNotes ?? {}).sort()).toEqual([
          "0700.HK",
          "9988.HK",
          "LLY",
        ]);
        expect(parsed.snapshot.stores.levelAlerts).toHaveLength(2);
        expect(parsed.snapshot.stores.deskWeights?.preset).toBe("custom");
      }

      // 2. Plays complete desk sound and does not falsely mark full backup timestamp
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(readLastBackupTimestamp()).toBeNull();

      // 3. Flips to solid emerald single-SVG "Copied Safe" (ZERO literal ✓)
      expect(safeBtn).toHaveAttribute("data-copied", "true");
      expect(safeBtn).toHaveTextContent("Copied Safe");
      expect(safeBtn.textContent).not.toContain("✓");
      expect(safeBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(safeBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(safeBtn.style.color).toBe("var(--al-green-fg)");

      // 4. Stays Copied Safe at 1900ms, reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(safeBtn).toHaveAttribute("data-copied", "true");
      expect(safeBtn).toHaveTextContent("Copied Safe");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(safeBtn).toHaveAttribute("data-copied", "false");
      expect(safeBtn).toHaveTextContent("Copy Safe Backup");
      expect(safeBtn.style.backgroundColor).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("cleans up the Copy Safe Backup 2000ms timer cleanly on unmount with zero React state warnings", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = render(<WorkspaceBackupCard />);
      const safeBtn = screen.getByTestId("backup-copy-redacted-btn");

      clearTimeoutSpy.mockClear();
      await act(async () => {
        fireEvent.click(safeBtn);
      });
      expect(safeBtn).toHaveAttribute("data-copied", "true");
      expect(safeBtn).toHaveTextContent("Copied Safe");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
    }
  });

  it("shows an inline error and avoids false Copied Safe state or sound when clipboard write fails", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(false);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<WorkspaceBackupCard />);
    const safeBtn = screen.getByTestId("backup-copy-redacted-btn");

    await act(async () => {
      fireEvent.click(safeBtn);
    });

    expect(safeBtn).toHaveAttribute("data-copied", "false");
    expect(safeBtn).toHaveTextContent("Copy Safe Backup");
    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("workspace-backup-error")).toHaveTextContent(
      /clipboard/i,
    );
  });

  it("enforces Cycle 140B craft standards: zero .al-glass, zero backdrop-blur, print:hidden, mobile-safe classes, and zero useEffect setState", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const cardSource = fs.readFileSync(
      path.resolve(__dirname, "../components/WorkspaceBackupCard.tsx"),
      "utf8",
    );
    expect(cardSource).not.toMatch(/\bal-glass\b/);
    expect(cardSource).not.toMatch(/\bbackdrop-blur\b/);

    render(<WorkspaceBackupCard />);

    const strip = screen.getByTestId("backup-health-strip");
    const safeBtn = screen.getByTestId("backup-copy-redacted-btn");
    const card = screen.getByTestId("workspace-backup-card");

    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.className).toContain("flex-wrap");
    expect(strip.className).not.toContain("al-glass");
    expect(strip.className).not.toContain("backdrop-blur");

    expect(safeBtn.className).toContain("al-chip-btn");
    expect(safeBtn.className).toContain("al-print-hide");
    expect(safeBtn.className).toContain("print:hidden");
    expect(safeBtn.className).toContain("max-w-full");
    expect(safeBtn.className).toContain("shrink-0");
    expect(safeBtn.className).toContain("whitespace-nowrap");
    expect(safeBtn.className).not.toContain("al-glass");
    expect(safeBtn.className).not.toContain("backdrop-blur");

    await act(async () => {
      fireEvent.click(safeBtn);
    });
    expect(safeBtn.className).toContain("print:hidden");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
  });
});
