/**
 * Cycle 191 Track 191B (211th Vitest suite — 20 focused tests):
 * WorkspaceBackupCard 1-Click `Download Safe (.json)` & Direct Live Store Jump Links (`Open →`)
 * - 8 pure/helper tests for `WORKSPACE_STORE_ROUTES` and `downloadRedactedWorkspaceBackupJson`
 * - 6 component tests for `workspace-backup-download-redacted-btn` (emerald confirmation,
 *   single-SVG check, audio cue, timer cleanup, error clearing, filter independence)
 * - 6 component & craft tests for all 9 `workspace-store-link-*` `<Link>` jump tiles,
 *   semantic HTML hygiene, filter integration, mobile/print overflow safety, and strict guardrails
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
  downloadRedactedWorkspaceBackupJson,
  WORKSPACE_STORE_ROUTES,
  WorkspaceBackupCard,
  type WorkspaceStoreInventoryId,
} from "@/components/WorkspaceBackupCard";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import { seedGuidedHkUsDemoWorkspace } from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { LLM_CREDS_STORAGE_KEY } from "@/lib/llm-creds";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  DEFAULT_RISK_PROFILE,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import {
  COMMUTE_ROUTINE_STORAGE_KEY,
  DESK_WEIGHTS_CHANGE_EVENT,
  DESK_WEIGHTS_STORAGE_KEY,
  readLastBackupTimestamp,
  validateAndParseWorkspaceBackup,
  WORKSPACE_LAST_BACKUP_KEY,
} from "@/lib/workspace-backup";

const ALL_NINE_STORES: ReadonlyArray<{
  readonly id: WorkspaceStoreInventoryId;
  readonly label: string;
  readonly href: string;
}> = [
  { id: "holdings", label: "Holdings", href: "/portfolio" },
  {
    id: "trade-journal",
    label: "Trade Journal",
    href: "/profile#trade-journal",
  },
  { id: "discipline-streak", label: "Discipline Streak", href: "/profile" },
  { id: "price-alerts", label: "Price Alerts", href: "/tickers" },
  { id: "risk-rules", label: "Risk Rules", href: "/profile" },
  { id: "pinned-ideas", label: "Pinned Ideas", href: "/" },
  {
    id: "private-notebook",
    label: "Private Notebook",
    href: "/profile#private-notebook",
  },
  { id: "commute-triage", label: "Commute Triage", href: "/" },
  { id: "desk-weights", label: "Desk Weights", href: "/agents" },
];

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

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === "function") {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("Failed to read Blob text"));
    reader.readAsText(blob);
  });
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

// ── 1. WORKSPACE_STORE_ROUTES & downloadRedactedWorkspaceBackupJson (8 tests) ──

describe("WORKSPACE_STORE_ROUTES & downloadRedactedWorkspaceBackupJson", () => {
  it("1. exports frozen WORKSPACE_STORE_ROUTES with exact destinations for all 9 workspace stores", () => {
    expect(Object.isFrozen(WORKSPACE_STORE_ROUTES)).toBe(true);
    expect(Object.keys(WORKSPACE_STORE_ROUTES).sort()).toEqual(
      ALL_NINE_STORES.map((s) => s.id).sort(),
    );

    expect(WORKSPACE_STORE_ROUTES).toEqual({
      holdings: "/portfolio",
      "trade-journal": "/profile#trade-journal",
      "discipline-streak": "/profile",
      "price-alerts": "/tickers",
      "risk-rules": "/profile",
      "pinned-ideas": "/",
      "private-notebook": "/profile#private-notebook",
      "commute-triage": "/",
      "desk-weights": "/agents",
    });
  });

  it("2. downloads marketpulse-workspace-safe-YYYY-MM-DD.json via application/json;charset=utf-8 Blob and cleans up anchor & Blob URL", async () => {
    const fixedNow = new Date("2026-12-24T11:30:00.000Z");
    const capturedBlobs: Blob[] = [];
    const downloadedFiles: Array<{ download: string; href: string }> = [];

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        if (obj instanceof Blob) capturedBlobs.push(obj);
        return "blob:safe-backup-download";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedFiles.push({ download: this.download, href: this.href });
      });

    const result = downloadRedactedWorkspaceBackupJson(fixedNow);

    expect(result.filename).toBe("marketpulse-workspace-safe-2026-12-24.json");
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:safe-backup-download");
    expect(downloadedFiles).toEqual([
      {
        download: "marketpulse-workspace-safe-2026-12-24.json",
        href: "blob:safe-backup-download",
      },
    ]);
    expect(document.body.querySelectorAll("a[download]")).toHaveLength(0);

    expect(capturedBlobs).toHaveLength(1);
    expect(capturedBlobs[0]?.type).toBe("application/json;charset=utf-8");
    const rawBlobText = await readBlobText(capturedBlobs[0]!);
    expect(JSON.parse(rawBlobText)).toEqual(result.snapshot);
  });

  it("3. redacts personal holdings, share counts, cost bases, idle cash, bankrolls, trade logs, and excludes BYO API keys", async () => {
    const fixedNow = new Date("2026-12-24T11:35:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    upsertPortfolioHolding({
      ticker: "AVGO",
      shares: 47,
      avgCost: 181.25,
      currency: "USD",
    });
    savePersonalRiskProfile({
      usAccountUsd: 165_000,
      hkAccountHkd: 1_250_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
      customized: true,
    });
    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({
        apiKey: "sk-live-secret-must-never-download",
        baseUrl: "https://openrouter.ai/api/v1",
      }),
    );

    const capturedBlobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj) => {
      if (obj instanceof Blob) capturedBlobs.push(obj);
      return "blob:redacted-check";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const { snapshot } = downloadRedactedWorkspaceBackupJson(fixedNow);
    const blobText = await readBlobText(capturedBlobs[0]!);

    expect(snapshot.stores.portfolio).toEqual({
      holdings: [],
      idleCashUsd: 0,
      idleCashHkd: 0,
    });
    expect(snapshot.stores.tradeJournal).toEqual([]);
    expect(snapshot.stores.riskProfile.usAccountUsd).toBe(
      DEFAULT_RISK_PROFILE.usAccountUsd,
    );
    expect(snapshot.stores.riskProfile.hkAccountHkd).toBe(
      DEFAULT_RISK_PROFILE.hkAccountHkd,
    );

    expect(blobText).not.toContain("165000");
    expect(blobText).not.toContain("1250000");
    expect(blobText).not.toContain("181.25");
    expect(blobText).not.toContain("AVGO");
    expect(blobText).not.toContain("demo-tj-msft");
    expect(blobText).not.toContain("sk-live-secret-must-never-download");
  });

  it("4. preserves research setup stores (risk rules, alerts, streak, routine, pins, notes, desk weights) in restore-compatible schema v1 JSON", async () => {
    const fixedNow = new Date("2026-12-24T11:40:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    savePersonalRiskProfile({
      usAccountUsd: 95_000,
      hkAccountHkd: 750_000,
      defaultRiskPct: 1.25,
      maxSingleNameCapPct: 18,
      preferredBroker: "SoFi / Saxo",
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

    const capturedBlobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj) => {
      if (obj instanceof Blob) capturedBlobs.push(obj);
      return "blob:research-preserved";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const { snapshot } = downloadRedactedWorkspaceBackupJson(fixedNow);
    const blobText = await readBlobText(capturedBlobs[0]!);
    const validated = validateAndParseWorkspaceBackup(blobText);

    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.summary).toEqual({
        holdings: 0,
        trades: 0,
        streakDays: 5,
        alerts: 2,
        pinnedTickers: 2,
        tickerNotes: 3,
        riskCustomized: true,
        hasCustomDeskWeights: true,
      });
    }

    expect(snapshot.stores.riskProfile).toEqual({
      usAccountUsd: DEFAULT_RISK_PROFILE.usAccountUsd,
      hkAccountHkd: DEFAULT_RISK_PROFILE.hkAccountHkd,
      defaultRiskPct: 1.25,
      maxSingleNameCapPct: 18,
      preferredBroker: "SoFi / Saxo",
      customized: true,
    });
    expect(snapshot.stores.pinnedTickers).toEqual(["LLY", "9988.HK"]);
    expect(Object.keys(snapshot.stores.tickerNotes ?? {}).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);
    expect(snapshot.stores.levelAlerts).toHaveLength(2);
    expect(snapshot.stores.commuteRoutine).toEqual(customRoutine);
    expect(snapshot.stores.deskWeights).toEqual(customWeights);
  });

  it("5. falls back safely to a valid ISO YYYY-MM-DD filename when now is omitted or an invalid Date", () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fallback-date");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const invalidDateResult = downloadRedactedWorkspaceBackupJson(
      new Date("not-a-valid-date"),
    );
    const omittedDateResult = downloadRedactedWorkspaceBackupJson();

    expect(invalidDateResult.filename).toMatch(
      /^marketpulse-workspace-safe-\d{4}-\d{2}-\d{2}\.json$/,
    );
    expect(omittedDateResult.filename).toMatch(
      /^marketpulse-workspace-safe-\d{4}-\d{2}-\d{2}\.json$/,
    );
  });

  it("6. does NOT overwrite or populate lastBackupAt so redacted share files never masquerade as full financial backups", () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:no-timestamp");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    // 1. Clean state stays null
    downloadRedactedWorkspaceBackupJson(new Date("2026-12-24T12:00:00.000Z"));
    expect(readLastBackupTimestamp()).toBeNull();
    expect(window.localStorage.getItem(WORKSPACE_LAST_BACKUP_KEY)).toBeNull();

    // 2. Existing full-backup timestamp stays untouched
    const earlierFullBackupIso = "2026-12-20T08:00:00.000Z";
    window.localStorage.setItem(
      WORKSPACE_LAST_BACKUP_KEY,
      earlierFullBackupIso,
    );
    downloadRedactedWorkspaceBackupJson(new Date("2026-12-24T12:05:00.000Z"));
    expect(window.localStorage.getItem(WORKSPACE_LAST_BACKUP_KEY)).toBe(
      earlierFullBackupIso,
    );
  });

  it("7. degrades gracefully in restricted environments where URL.createObjectURL is unavailable", () => {
    const origCreateObjectUrl = URL.createObjectURL;
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    try {
      const fixedNow = new Date("2026-12-24T12:10:00.000Z");
      const result = downloadRedactedWorkspaceBackupJson(fixedNow);
      expect(result.filename).toBe("marketpulse-workspace-safe-2026-12-24.json");
      expect(result.snapshot.app).toBe("MarketPulse");
      expect(result.snapshot.stores.portfolio.holdings).toEqual([]);
    } finally {
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        writable: true,
        value: origCreateObjectUrl,
      });
    }
  });

  it("8. removes temporary anchor and revokes Blob URL in finally even when anchor.click() throws", () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:throw-cleanup");
    const revokeSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("Blocked download");
    });

    expect(() =>
      downloadRedactedWorkspaceBackupJson(new Date("2026-12-24T12:15:00.000Z")),
    ).toThrow("Blocked download");

    expect(revokeSpy).toHaveBeenCalledWith("blob:throw-cleanup");
    expect(document.body.querySelectorAll("a[download]")).toHaveLength(0);
  });
});

// ── 2. Download Safe (.json) Button UI & Micro-Interaction Tests (6 tests) ───

describe("WorkspaceBackupCard Download Safe (.json) button", () => {
  it("9. mounts right beside Copy Safe Backup in the print-hidden action bar with Download Safe (.json), single SVG, and privacy tooltip", () => {
    render(<WorkspaceBackupCard />);

    const copySafeBtn = screen.getByTestId("backup-copy-redacted-btn");
    const downloadSafeBtn = screen.getByTestId(
      "workspace-backup-download-redacted-btn",
    );

    expect(copySafeBtn.nextElementSibling).toBe(downloadSafeBtn);
    expect(downloadSafeBtn).toHaveTextContent("Download Safe (.json)");
    expect(downloadSafeBtn).toHaveAttribute("type", "button");
    expect(downloadSafeBtn).toHaveAttribute("data-saved", "false");
    expect(downloadSafeBtn.getAttribute("title")).toMatch(/balances/i);
    expect(downloadSafeBtn.getAttribute("title")).toMatch(/API keys/i);
    expect(downloadSafeBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(downloadSafeBtn.className).toContain("al-print-hide");
    expect(downloadSafeBtn.className).toContain("print:hidden");
    expect(downloadSafeBtn.parentElement?.className).toContain("al-print-hide");
    expect(downloadSafeBtn.parentElement?.className).toContain("print:hidden");
  });

  it("10. clicking downloads safe JSON, fires complete sound, and flips to solid emerald single-SVG Saved Safe JSON with zero literal ✓", () => {
    const fixedNow = new Date("2026-12-24T12:20:00.000Z");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:btn-download-safe");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloadedNames: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadedNames.push(this.download);
    });

    render(<WorkspaceBackupCard now={fixedNow} />);

    const btn = screen.getByTestId("workspace-backup-download-redacted-btn");
    fireEvent.click(btn);

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:btn-download-safe");
    expect(downloadedNames).toEqual([
      "marketpulse-workspace-safe-2026-12-24.json",
    ]);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(soundSpy).toHaveBeenCalledTimes(1);

    expect(btn).toHaveAttribute("data-saved", "true");
    expect(btn).toHaveTextContent("Saved Safe JSON");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(btn.className).toContain("border-emerald-600");
    expect(btn.className).toContain("bg-emerald-600");
    expect(btn.className).toContain("text-white");
    expect(btn.className).toContain("dark:border-emerald-500");
    expect(btn.className).toContain("dark:bg-emerald-500");
    expect(btn.className).toContain("dark:text-slate-950");
  });

  it("11. holds Saved Safe JSON for 2000ms, reverts cleanly afterward, and resets the timer on rapid repeat clicks", () => {
    vi.useFakeTimers();
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:timer-check");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<WorkspaceBackupCard now={new Date("2026-12-24T12:25:00.000Z")} />);
    const btn = screen.getByTestId("workspace-backup-download-redacted-btn");

    fireEvent.click(btn);
    expect(btn).toHaveTextContent("Saved Safe JSON");

    // Still emerald at 1500ms; clicking again restarts the 2000ms window
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(btn).toHaveTextContent("Saved Safe JSON");

    fireEvent.click(btn);
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(btn).toHaveTextContent("Saved Safe JSON");

    // 550ms later (total 2050ms after second click) reverts cleanly
    act(() => {
      vi.advanceTimersByTime(550);
    });
    expect(btn).toHaveAttribute("data-saved", "false");
    expect(btn).toHaveTextContent("Download Safe (.json)");
  });

  it("12. cleans up pending 2000ms Saved Safe JSON timer on unmount with zero React state warnings", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:unmount-check");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = render(<WorkspaceBackupCard />);
      const btn = screen.getByTestId("workspace-backup-download-redacted-btn");

      clearTimeoutSpy.mockClear();
      fireEvent.click(btn);
      expect(btn).toHaveTextContent("Saved Safe JSON");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("13. clears any prior restoreError banner on click without altering the workspace-last-backup-badge state", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(false);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:clear-err");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 390,
      currency: "HKD",
    });

    render(<WorkspaceBackupCard now={new Date("2026-12-24T12:30:00.000Z")} />);

    // Trigger an inline error via failed clipboard copy
    await act(async () => {
      fireEvent.click(screen.getByTestId("workspace-copy-json-btn"));
    });
    expect(screen.getByTestId("workspace-backup-error")).toBeInTheDocument();

    const badge = screen.getByTestId("workspace-last-backup-badge");
    expect(badge).toHaveAttribute("data-backup-state", "unbacked-data");

    // Clicking Download Safe (.json) clears the error and keeps badge at unbacked-data
    fireEvent.click(
      screen.getByTestId("workspace-backup-download-redacted-btn"),
    );

    expect(screen.queryByTestId("workspace-backup-error")).toBeNull();
    expect(badge).toHaveAttribute("data-backup-state", "unbacked-data");
    expect(readLastBackupTimestamp()).toBeNull();
  });

  it("14. exports complete redacted research snapshot even while the 9-store filter is narrowed to Empty", async () => {
    const fixedNow = new Date("2026-12-24T12:35:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);

    const capturedBlobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj) => {
      if (obj instanceof Blob) capturedBlobs.push(obj);
      return "blob:filtered-safe-download";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<WorkspaceBackupCard now={fixedNow} />);

    // Narrow inventory grid to strictly the 2 empty stores
    fireEvent.click(screen.getByTestId("workspace-store-filter-empty"));
    expect(
      screen
        .getByTestId("workspace-store-inventory")
        .querySelectorAll('[data-testid^="workspace-store-item-"]'),
    ).toHaveLength(2);

    fireEvent.click(
      screen.getByTestId("workspace-backup-download-redacted-btn"),
    );

    expect(capturedBlobs).toHaveLength(1);
    const parsed = validateAndParseWorkspaceBackup(
      await readBlobText(capturedBlobs[0]!),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.snapshot.stores.portfolio.holdings).toEqual([]);
      expect(parsed.snapshot.stores.tradeJournal).toEqual([]);
      expect(parsed.snapshot.stores.pinnedTickers).toEqual(["LLY", "9988.HK"]);
      expect(
        Object.keys(parsed.snapshot.stores.tickerNotes ?? {}).sort(),
      ).toEqual(["0700.HK", "9988.HK", "LLY"]);
      expect(parsed.snapshot.stores.levelAlerts).toHaveLength(2);
    }
  });
});

// ── 3. Direct Live Store Jump Links (`Open →`) & Guardrails (6 tests) ────────

describe("WorkspaceBackupCard direct live store jump links & editorial guardrails", () => {
  it("15. renders all 9 workspace-store-link-* Next.js Links inside each store tile with exact href, aria-label, and Open → text", () => {
    render(<WorkspaceBackupCard />);

    for (const store of ALL_NINE_STORES) {
      const tile = screen.getByTestId(`workspace-store-item-${store.id}`);
      const link = within(tile).getByTestId(`workspace-store-link-${store.id}`);

      expect(link.tagName).toBe("A");
      expect(link).toHaveAttribute("href", store.href);
      expect(link).toHaveAttribute("aria-label", `Open ${store.label}`);
      expect(link).toHaveTextContent("Open →");
    }
  });

  it("16. preserves all existing workspace-store-item-* and workspace-store-status-* testids, data-store-active, and live reactive counts", () => {
    const fixedNow = new Date("2026-12-24T12:40:00.000Z");
    render(<WorkspaceBackupCard now={fixedNow} />);

    for (const store of ALL_NINE_STORES) {
      const tile = screen.getByTestId(`workspace-store-item-${store.id}`);
      expect(tile).toHaveAttribute("data-store-active", "false");
      expect(
        within(tile).getByTestId(`workspace-store-status-${store.id}`),
      ).toBeInTheDocument();
      expect(
        within(tile).getByTestId(`workspace-store-link-${store.id}`),
      ).toBeInTheDocument();
    }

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

    for (const store of ALL_NINE_STORES) {
      const tile = screen.getByTestId(`workspace-store-item-${store.id}`);
      expect(tile).toHaveAttribute("data-store-active", "true");
      expect(
        within(tile).getByTestId(`workspace-store-link-${store.id}`),
      ).toHaveAttribute("href", WORKSPACE_STORE_ROUTES[store.id]);
    }

    expect(
      screen.getByTestId("workspace-store-status-holdings"),
    ).toHaveTextContent("4 items");
    expect(
      screen.getByTestId("workspace-store-status-desk-weights"),
    ).toHaveTextContent("Custom");
  });

  it("17. maintains clean semantic HTML: zero nested <button> inside any store link and zero enclosing <button> ancestor", () => {
    render(<WorkspaceBackupCard />);

    for (const store of ALL_NINE_STORES) {
      const link = screen.getByTestId(`workspace-store-link-${store.id}`);
      expect(link.tagName).toBe("A");
      expect(link.querySelector("button")).toBeNull();
      expect(link.closest("button")).toBeNull();
    }
  });

  it("18. keeps store jump links synced with All / Populated / Empty inventory filter toggles", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
      currency: "USD",
    });
    togglePinnedTicker("LLY");
    saveTickerNote("LLY", "Capacity inflection thesis");

    render(<WorkspaceBackupCard />);

    // Populated filter shows exactly 3 matching store links
    fireEvent.click(screen.getByTestId("workspace-store-filter-active"));
    expect(
      screen.getByTestId("workspace-store-link-holdings"),
    ).toHaveAttribute("href", "/portfolio");
    expect(
      screen.getByTestId("workspace-store-link-pinned-ideas"),
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByTestId("workspace-store-link-private-notebook"),
    ).toHaveAttribute("href", "/profile#private-notebook");
    expect(
      screen.queryByTestId("workspace-store-link-desk-weights"),
    ).not.toBeInTheDocument();

    // Empty filter shows the other 6 store links including /agents
    fireEvent.click(screen.getByTestId("workspace-store-filter-empty"));
    expect(
      screen.getByTestId("workspace-store-link-desk-weights"),
    ).toHaveAttribute("href", "/agents");
    expect(
      screen.queryByTestId("workspace-store-link-holdings"),
    ).not.toBeInTheDocument();

    // All restores all 9 jump links
    fireEvent.click(screen.getByTestId("workspace-store-filter-all"));
    for (const store of ALL_NINE_STORES) {
      expect(
        screen.getByTestId(`workspace-store-link-${store.id}`),
      ).toBeInTheDocument();
    }
  });

  it("19. applies print-hide and 390x844 mobile-safe wrapping classes across every store footer row, jump link, and Download Safe button", () => {
    render(<WorkspaceBackupCard />);

    const downloadBtn = screen.getByTestId(
      "workspace-backup-download-redacted-btn",
    );
    expect(downloadBtn.className).toContain("al-print-hide");
    expect(downloadBtn.className).toContain("print:hidden");
    expect(downloadBtn.className).toContain("max-w-full");
    expect(downloadBtn.className).toContain("shrink-0");
    expect(downloadBtn.className).toContain("whitespace-nowrap");

    for (const store of ALL_NINE_STORES) {
      const link = screen.getByTestId(`workspace-store-link-${store.id}`);
      expect(link.className).toContain("al-print-hide");
      expect(link.className).toContain("print:hidden");
      expect(link.className).toContain("max-w-full");
      expect(link.className).toContain("shrink-0");
      expect(link.className).toContain("whitespace-nowrap");

      const footerRow = link.parentElement;
      expect(footerRow).not.toBeNull();
      expect(footerRow?.className).toContain("min-w-0");
      expect(footerRow?.className).toContain("flex-wrap");
      expect(footerRow?.className).toContain("justify-between");
    }
  });

  it("20. enforces zero forbidden glass/blur tokens, zero useEffect setState, and clean solid editorial markup across idle and saved states", () => {
    const forbiddenGlassRe = new RegExp(`\\b${"al"}-${"glass"}\\b`);
    const forbiddenBlurRe = new RegExp(`\\b${"backdrop"}-${"blur"}\\b`);

    const cardSource = fs.readFileSync(
      path.resolve(__dirname, "../components/WorkspaceBackupCard.tsx"),
      "utf8",
    );
    expect(cardSource).not.toMatch(forbiddenGlassRe);
    expect(cardSource).not.toMatch(forbiddenBlurRe);

    // Inspect every useEffect body to guarantee zero setState calls inside useEffect
    const useEffectBlocks = cardSource.match(/useEffect\(\(\) => \{[\s\S]*?\}, \[[^\]]*\]\);/g) ?? [];
    expect(useEffectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:guardrail-check");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<WorkspaceBackupCard />);
    const card = screen.getByTestId("workspace-backup-card");

    expect(card.innerHTML).not.toMatch(forbiddenGlassRe);
    expect(card.innerHTML).not.toMatch(forbiddenBlurRe);

    fireEvent.click(
      screen.getByTestId("workspace-backup-download-redacted-btn"),
    );

    expect(card.innerHTML).not.toMatch(forbiddenGlassRe);
    expect(card.innerHTML).not.toMatch(forbiddenBlurRe);
  });
});
