"use client";

import Link from "next/link";
import type * as React from "react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  FileText,
  HardDrive,
  Lock,
  ShieldCheck,
  Upload,
} from "lucide-react";

import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { useDisciplineHistory } from "@/lib/discipline-streak-store";
import { useLevelAlerts } from "@/lib/level-alerts-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { usePinnedTickers } from "@/lib/pinned-tickers-store";
import { usePortfolioState } from "@/lib/portfolio-store";
import {
  DEFAULT_RISK_PROFILE,
  usePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { useTickerNotes } from "@/lib/ticker-notes-store";
import { useTradeJournal } from "@/lib/trade-journal-store";
import {
  COMMUTE_ROUTINE_CHANGE_EVENT,
  COMMUTE_ROUTINE_STORAGE_KEY,
  countCompletedDisciplineDays,
  createWorkspaceBackupSnapshot,
  DEFAULT_WORKSPACE_COMMUTE_ROUTINE,
  downloadWorkspaceBackupJson,
  formatWorkspaceBackupCounts,
  recordLastBackupTimestamp,
  restoreWorkspaceBackupSnapshot,
  sanitizeDeskWeights,
  useLastBackupTimestamp,
  useStoredDeskWeights,
  validateAndParseWorkspaceBackup,
  WORKSPACE_BACKUP_APP_NAME,
  WORKSPACE_BACKUP_SCHEMA_VERSION,
  type WorkspaceBackupCounts,
  type WorkspaceBackupSnapshot,
  type WorkspaceCommuteRoutine,
} from "@/lib/workspace-backup";

export interface WorkspaceBackupCardProps {
  /** Optional fixed Date override for deterministic backup filenames in tests. */
  now?: Date;
}

export type WorkspaceRestoreDiffDelta =
  | "increase"
  | "decrease"
  | "same"
  | "changed";

export interface WorkspaceRestoreDiffRow {
  id: string;
  label: string;
  currentLabel: string;
  incomingLabel: string;
  delta: WorkspaceRestoreDiffDelta;
}

export interface WorkspaceRestoreDiffResult {
  rows: WorkspaceRestoreDiffRow[];
  hasChanges: boolean;
}

export interface WorkspaceBackupPayloadStats {
  sizeBytes: number;
  sizeLabel: string;
  activeStores: number;
  totalStores: number;
  checksumHex: string;
}

export type WorkspaceStoreInventoryFilter = "all" | "active" | "empty";

export type WorkspaceStoreInventoryId =
  | "holdings"
  | "trade-journal"
  | "discipline-streak"
  | "price-alerts"
  | "risk-rules"
  | "pinned-ideas"
  | "private-notebook"
  | "commute-triage"
  | "desk-weights";

/**
 * Direct live destination routes for each of the 9 browser-local workspace
 * stores shown in the inventory grid.
 */
export const WORKSPACE_STORE_ROUTES: Readonly<
  Record<WorkspaceStoreInventoryId, string>
> = Object.freeze({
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

export interface WorkspaceStoreInventoryItem<TId extends string = string> {
  readonly id: TId;
  readonly label: string;
  readonly status: string;
  readonly active: boolean;
  readonly tone: "emerald" | "gold" | "muted";
}

/**
 * Pure, non-mutating filter over the 9-store workspace inventory list.
 * Always returns a fresh array:
 * - `"active"` keeps strictly `item.active === true`
 * - `"empty"` keeps strictly `item.active === false`
 * - `"all"` returns a fresh shallow copy `[...items]`
 */
export function filterWorkspaceStoreInventory<T extends { active: boolean }>(
  items: readonly T[],
  filter: WorkspaceStoreInventoryFilter = "all",
): T[] {
  if (filter === "active") {
    return items.filter((item) => item.active === true);
  }
  if (filter === "empty") {
    return items.filter((item) => item.active === false);
  }
  return [...items];
}

const WORKSPACE_TOTAL_STORES = 9 as const;

function encodeUtf8Bytes(input: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(input);
  }
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let codePoint = input.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = ((codePoint - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i += 1;
      }
    }
    if (codePoint <= 0x7f) {
      bytes.push(codePoint);
    } else if (codePoint <= 0x7ff) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint <= 0xffff) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

function computeFnv1a32Hex(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i] ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

function formatPayloadSizeLabel(sizeBytes: number): string {
  const safeBytes = sanitizeNonNegativeInt(sizeBytes);
  if (safeBytes < 1024) {
    return `${safeBytes} B`;
  }
  return `${(safeBytes / 1024).toFixed(1)} KB`;
}

/**
 * Pure helper computing deterministic UTF-8 payload byte size, human-readable
 * size label, active store count across all 9 browser-local stores, and an
 * 8-char uppercase hexadecimal FNV-1a 32-bit integrity checksum.
 */
export function computeWorkspaceBackupPayloadStats(
  snapshot: WorkspaceBackupSnapshot,
): WorkspaceBackupPayloadStats {
  const serialized = JSON.stringify(snapshot);
  const bytes = encodeUtf8Bytes(serialized);
  const sizeBytes = bytes.length;
  const sizeLabel = formatPayloadSizeLabel(sizeBytes);
  const checksumHex = computeFnv1a32Hex(bytes);

  const stores = snapshot.stores;
  const hasPortfolioData = Boolean(
    stores?.portfolio &&
      ((Array.isArray(stores.portfolio.holdings) &&
        stores.portfolio.holdings.length > 0) ||
        stores.portfolio.idleCashUsd > 0 ||
        stores.portfolio.idleCashHkd > 0),
  );
  const hasTradeJournalData = Boolean(
    Array.isArray(stores?.tradeJournal) && stores.tradeJournal.length > 0,
  );
  const hasDisciplineData = Boolean(
    stores?.disciplineStreak &&
      Object.values(stores.disciplineStreak).some(
        (record) =>
          Boolean(record) && (record.completed === true || record.stepsDone > 0),
      ),
  );
  const hasCustomRiskProfile = Boolean(
    stores?.riskProfile &&
      (stores.riskProfile.customized ||
        stores.riskProfile.usAccountUsd !== DEFAULT_RISK_PROFILE.usAccountUsd ||
        stores.riskProfile.hkAccountHkd !== DEFAULT_RISK_PROFILE.hkAccountHkd ||
        stores.riskProfile.defaultRiskPct !==
          DEFAULT_RISK_PROFILE.defaultRiskPct ||
        stores.riskProfile.maxSingleNameCapPct !==
          DEFAULT_RISK_PROFILE.maxSingleNameCapPct ||
        stores.riskProfile.preferredBroker !==
          DEFAULT_RISK_PROFILE.preferredBroker),
  );
  const hasLevelAlerts = Boolean(
    Array.isArray(stores?.levelAlerts) && stores.levelAlerts.length > 0,
  );
  const hasCustomCommuteRoutine = Boolean(
    stores?.commuteRoutine &&
      (stores.commuteRoutine.post_us_close !==
        DEFAULT_WORKSPACE_COMMUTE_ROUTINE.post_us_close ||
        stores.commuteRoutine.hkex_lunch !==
          DEFAULT_WORKSPACE_COMMUTE_ROUTINE.hkex_lunch ||
        stores.commuteRoutine.pre_us_open !==
          DEFAULT_WORKSPACE_COMMUTE_ROUTINE.pre_us_open),
  );
  const hasPinnedTickers = Boolean(
    Array.isArray(stores?.pinnedTickers) && stores.pinnedTickers.length > 0,
  );
  const hasTickerNotes = Boolean(
    stores?.tickerNotes && Object.keys(stores.tickerNotes).length > 0,
  );
  const hasCustomDeskWeights =
    sanitizeDeskWeights(stores?.deskWeights) !== null;

  const activeFlags = [
    hasPortfolioData,
    hasTradeJournalData,
    hasDisciplineData,
    hasCustomRiskProfile,
    hasLevelAlerts,
    hasCustomCommuteRoutine,
    hasPinnedTickers,
    hasTickerNotes,
    hasCustomDeskWeights,
  ];
  const activeStores = activeFlags.filter(Boolean).length;

  return {
    sizeBytes,
    sizeLabel,
    activeStores,
    totalStores: WORKSPACE_TOTAL_STORES,
    checksumHex,
  };
}

/**
 * Pure helper returning a deep-cloned, restore-compatible backup snapshot with
 * personal holdings, idle cash balances, private account bankrolls, and trade
 * journal entries redacted so research setups can be safely shared.
 */
export function buildRedactedWorkspaceBackupSnapshot(
  snapshot: WorkspaceBackupSnapshot,
): WorkspaceBackupSnapshot {
  const cloned = JSON.parse(JSON.stringify(snapshot)) as WorkspaceBackupSnapshot;
  const stores = cloned.stores;

  if (stores && typeof stores === "object") {
    if (stores.portfolio !== undefined) {
      stores.portfolio = {
        holdings: [],
        idleCashUsd: 0,
        idleCashHkd: 0,
      };
    }

    if (stores.riskProfile !== undefined) {
      stores.riskProfile = {
        ...stores.riskProfile,
        usAccountUsd: DEFAULT_RISK_PROFILE.usAccountUsd,
        hkAccountHkd: DEFAULT_RISK_PROFILE.hkAccountHkd,
      };
    }

    if (stores.tradeJournal !== undefined) {
      stores.tradeJournal = [];
    }
  }

  return cloned;
}

export interface DownloadedRedactedWorkspaceBackup {
  filename: string;
  snapshot: WorkspaceBackupSnapshot;
}

/**
 * Generates and downloads a privacy-safe, redacted workspace backup file
 * (`marketpulse-workspace-safe-YYYY-MM-DD.json`) with personal holdings,
 * share counts, cost bases, idle cash, bankrolls, and trade logs stripped
 * while preserving research setups, rules, weights, alerts, and tickers.
 *
 * Intentionally does NOT overwrite `lastBackupAt`, since redacted share
 * exports exclude personal financial positions and are not full recovery points.
 */
export function downloadRedactedWorkspaceBackupJson(
  now?: Date,
): DownloadedRedactedWorkspaceBackup {
  const safeNow =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const { snapshot } = createWorkspaceBackupSnapshot(safeNow);
  const redactedSnapshot = buildRedactedWorkspaceBackupSnapshot(snapshot);
  const dateStamp = safeNow.toISOString().slice(0, 10);
  const filename = `marketpulse-workspace-safe-${dateStamp}.json`;
  const json = JSON.stringify(redactedSnapshot, null, 2);

  if (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    document.body &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  ) {
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      if (typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
    }
  }

  return {
    filename,
    snapshot: redactedSnapshot,
  };
}

let cachedCommuteRoutineRaw: string | null | undefined = undefined;
let cachedCommuteRoutine: Readonly<WorkspaceCommuteRoutine> =
  DEFAULT_WORKSPACE_COMMUTE_ROUTINE;

function getCommuteRoutineSnapshot(): Readonly<WorkspaceCommuteRoutine> {
  if (typeof window === "undefined") return DEFAULT_WORKSPACE_COMMUTE_ROUTINE;
  try {
    const raw = window.localStorage.getItem(COMMUTE_ROUTINE_STORAGE_KEY);
    if (raw === cachedCommuteRoutineRaw) return cachedCommuteRoutine;
    cachedCommuteRoutineRaw = raw;
    if (!raw) {
      cachedCommuteRoutine = DEFAULT_WORKSPACE_COMMUTE_ROUTINE;
      return cachedCommuteRoutine;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      cachedCommuteRoutine = DEFAULT_WORKSPACE_COMMUTE_ROUTINE;
      return cachedCommuteRoutine;
    }
    const record = parsed as Record<string, unknown>;
    cachedCommuteRoutine = Object.freeze({
      post_us_close:
        typeof record.post_us_close === "boolean"
          ? record.post_us_close
          : DEFAULT_WORKSPACE_COMMUTE_ROUTINE.post_us_close,
      hkex_lunch:
        typeof record.hkex_lunch === "boolean"
          ? record.hkex_lunch
          : DEFAULT_WORKSPACE_COMMUTE_ROUTINE.hkex_lunch,
      pre_us_open:
        typeof record.pre_us_open === "boolean"
          ? record.pre_us_open
          : DEFAULT_WORKSPACE_COMMUTE_ROUTINE.pre_us_open,
    });
    return cachedCommuteRoutine;
  } catch {
    cachedCommuteRoutineRaw = undefined;
    cachedCommuteRoutine = DEFAULT_WORKSPACE_COMMUTE_ROUTINE;
    return cachedCommuteRoutine;
  }
}

function getServerCommuteRoutineSnapshot(): Readonly<WorkspaceCommuteRoutine> {
  return DEFAULT_WORKSPACE_COMMUTE_ROUTINE;
}

function subscribeCommuteRoutine(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === COMMUTE_ROUTINE_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(COMMUTE_ROUTINE_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(COMMUTE_ROUTINE_CHANGE_EVENT, handleCustom);
  };
}

function useStoredCommuteRoutine(): Readonly<WorkspaceCommuteRoutine> {
  return useSyncExternalStore(
    subscribeCommuteRoutine,
    getCommuteRoutineSnapshot,
    getServerCommuteRoutineSnapshot,
  );
}

function sanitizeNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function formatDayCountLabel(days: number): string {
  const safe = sanitizeNonNegativeInt(days);
  return `${safe} ${safe === 1 ? "day" : "days"}`;
}

function formatItemCountLabel(count: number): string {
  const safe = sanitizeNonNegativeInt(count);
  return `${safe} ${safe === 1 ? "item" : "items"}`;
}

function computeNumericDelta(
  currentValue: number,
  incomingValue: number,
): "increase" | "decrease" | "same" {
  if (incomingValue > currentValue) return "increase";
  if (incomingValue < currentValue) return "decrease";
  return "same";
}

/**
 * Pure helper computing store-by-store Current vs Incoming diffs prior to
 * committing a pasted workspace restore.
 */
export function computeWorkspaceRestoreDiff(
  current: WorkspaceBackupCounts,
  incoming: WorkspaceBackupCounts,
): WorkspaceRestoreDiffResult {
  const currentHoldings = sanitizeNonNegativeInt(current.holdings);
  const incomingHoldings = sanitizeNonNegativeInt(incoming.holdings);
  const currentTrades = sanitizeNonNegativeInt(current.trades);
  const incomingTrades = sanitizeNonNegativeInt(incoming.trades);
  const currentStreak = sanitizeNonNegativeInt(current.streakDays);
  const incomingStreak = sanitizeNonNegativeInt(incoming.streakDays);
  const currentAlerts = sanitizeNonNegativeInt(current.alerts);
  const incomingAlerts = sanitizeNonNegativeInt(incoming.alerts);
  const currentPinned = sanitizeNonNegativeInt(current.pinnedTickers);
  const incomingPinned = sanitizeNonNegativeInt(incoming.pinnedTickers);
  const currentNotes = sanitizeNonNegativeInt(current.tickerNotes);
  const incomingNotes = sanitizeNonNegativeInt(incoming.tickerNotes);
  const currentRisk = Boolean(current.riskCustomized);
  const incomingRisk = Boolean(incoming.riskCustomized);
  const currentWeights = Boolean(current.hasCustomDeskWeights);
  const incomingWeights = Boolean(incoming.hasCustomDeskWeights);

  const rows: WorkspaceRestoreDiffRow[] = [
    {
      id: "holdings",
      label: "Holdings",
      currentLabel: String(currentHoldings),
      incomingLabel: String(incomingHoldings),
      delta: computeNumericDelta(currentHoldings, incomingHoldings),
    },
    {
      id: "trade-journal",
      label: "Trade Journal",
      currentLabel: String(currentTrades),
      incomingLabel: String(incomingTrades),
      delta: computeNumericDelta(currentTrades, incomingTrades),
    },
    {
      id: "discipline-streak",
      label: "Discipline Streak",
      currentLabel: formatDayCountLabel(currentStreak),
      incomingLabel: formatDayCountLabel(incomingStreak),
      delta: computeNumericDelta(currentStreak, incomingStreak),
    },
    {
      id: "armed-alerts",
      label: "Armed Alerts",
      currentLabel: String(currentAlerts),
      incomingLabel: String(incomingAlerts),
      delta: computeNumericDelta(currentAlerts, incomingAlerts),
    },
    {
      id: "pinned-ideas",
      label: "Pinned Ideas",
      currentLabel: String(currentPinned),
      incomingLabel: String(incomingPinned),
      delta: computeNumericDelta(currentPinned, incomingPinned),
    },
    {
      id: "private-notes",
      label: "Private Notes",
      currentLabel: String(currentNotes),
      incomingLabel: String(incomingNotes),
      delta: computeNumericDelta(currentNotes, incomingNotes),
    },
    {
      id: "risk-rules",
      label: "Risk Rules",
      currentLabel: currentRisk ? "Custom" : "Default",
      incomingLabel: incomingRisk ? "Custom" : "Default",
      delta: currentRisk === incomingRisk ? "same" : "changed",
    },
    {
      id: "desk-weights",
      label: "Desk Weights",
      currentLabel: currentWeights ? "Custom" : "Default",
      incomingLabel: incomingWeights ? "Custom" : "Default",
      delta: currentWeights === incomingWeights ? "same" : "changed",
    },
  ];

  return {
    rows,
    hasChanges: rows.some((row) => row.delta !== "same"),
  };
}

/**
 * Builds a clean Notion/Obsidian-ready Markdown inventory table across all 9
 * browser-local MarketPulse stores. Never accesses or includes API keys.
 */
export function buildWorkspaceInventoryMarkdown(
  counts: WorkspaceBackupCounts,
  lastBackupAt: string | null,
  commuteReviewedCount: number,
  now?: Date,
): string {
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const snapshotDate = safeDate.toISOString().slice(0, 10);
  const cleanedLastBackup =
    typeof lastBackupAt === "string" && lastBackupAt.trim().length > 0
      ? lastBackupAt.trim()
      : null;
  const backupStatus = cleanedLastBackup
    ? `Last backed up ${cleanedLastBackup.slice(0, 10)} (${cleanedLastBackup})`
    : "Not backed up yet";

  const rows: ReadonlyArray<readonly [string, string, string]> = [
    [
      "Holdings",
      formatItemCountLabel(counts.holdings),
      "Portfolio positions & idle cash",
    ],
    [
      "Trade Journal",
      formatItemCountLabel(counts.trades),
      "Planned, open & closed setups",
    ],
    [
      "Discipline Streak",
      formatDayCountLabel(counts.streakDays),
      "Completed daily review streak",
    ],
    [
      "Price Alerts",
      formatItemCountLabel(counts.alerts),
      "Armed entry, stop & target levels",
    ],
    [
      "Risk Rules",
      counts.riskCustomized ? "Custom" : "Default",
      "Account size, risk % & broker defaults",
    ],
    [
      "Pinned Ideas",
      formatItemCountLabel(counts.pinnedTickers),
      "High-conviction watchlist pins",
    ],
    [
      "Private Notebook",
      formatItemCountLabel(counts.tickerNotes),
      "Per-ticker thesis & research notes",
    ],
    [
      "Commute Triage",
      formatItemCountLabel(commuteReviewedCount),
      "Session-reviewed commute tickers",
    ],
    [
      "Desk Weights",
      counts.hasCustomDeskWeights ? "Custom" : "Default",
      "Specialist analyst weighting preset",
    ],
  ];

  const tableLines = rows.map(
    ([store, status, scope]) => `| ${store} | ${status} | ${scope} |`,
  );

  return [
    "# MarketPulse Private Workspace Inventory",
    "",
    `- **Snapshot Date:** ${snapshotDate}`,
    `- **Backup Status:** ${backupStatus}`,
    "- **Privacy:** 100% browser-local storage · API keys excluded",
    "",
    "| Store | Status | Scope |",
    "| --- | --- | --- |",
    ...tableLines,
  ].join("\n");
}

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () =>
      reject(new Error("Could not read the selected backup file."));
    reader.readAsText(file);
  });
}

export function WorkspaceBackupCard({ now }: WorkspaceBackupCardProps = {}) {
  const portfolioState = usePortfolioState();
  const journalEntries = useTradeJournal();
  const disciplineHistory = useDisciplineHistory();
  const riskProfile = usePersonalRiskProfile();
  const levelAlerts = useLevelAlerts();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
  const { reviewedTickers } = useCommuteReviewed();
  const storedCommuteRoutine = useStoredCommuteRoutine();
  const storedDeskWeights = useStoredDeskWeights();
  const lastBackupAt = useLastBackupTimestamp();
  const tickerNotesCount = Object.keys(tickerNotes).length;
  const commuteReviewedCount = reviewedTickers.size;
  const hasCustomDeskWeights = storedDeskWeights !== null;
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  const [savedBackup, setSavedBackup] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedRedacted, setCopiedRedacted] = useState(false);
  const [savedRedacted, setSavedRedacted] = useState(false);
  const [storeFilter, setStoreFilter] =
    useState<WorkspaceStoreInventoryFilter>("all");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteJson, setPasteJson] = useState("");
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const savedTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const copiedSummaryTimerRef = useRef<number | null>(null);
  const copiedRedactedTimerRef = useRef<number | null>(null);
  const savedRedactedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (savedTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
      if (copiedTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
      if (
        copiedSummaryTimerRef.current !== null &&
        typeof window !== "undefined"
      ) {
        window.clearTimeout(copiedSummaryTimerRef.current);
        copiedSummaryTimerRef.current = null;
      }
      if (
        copiedRedactedTimerRef.current !== null &&
        typeof window !== "undefined"
      ) {
        window.clearTimeout(copiedRedactedTimerRef.current);
        copiedRedactedTimerRef.current = null;
      }
      if (
        savedRedactedTimerRef.current !== null &&
        typeof window !== "undefined"
      ) {
        window.clearTimeout(savedRedactedTimerRef.current);
        savedRedactedTimerRef.current = null;
      }
    };
  }, []);

  const liveCounts = useMemo<WorkspaceBackupCounts>(
    () => ({
      holdings: portfolioState.holdings.length,
      trades: journalEntries.length,
      streakDays: countCompletedDisciplineDays(disciplineHistory),
      alerts: levelAlerts.length,
      pinnedTickers: pinnedTickers.length,
      tickerNotes: tickerNotesCount,
      riskCustomized: Boolean(riskProfile.customized),
      hasCustomDeskWeights,
    }),
    [
      portfolioState.holdings.length,
      journalEntries.length,
      disciplineHistory,
      levelAlerts.length,
      pinnedTickers.length,
      tickerNotesCount,
      riskProfile.customized,
      hasCustomDeskWeights,
    ],
  );

  const liveSummaryLabel = useMemo(
    () => formatWorkspaceBackupCounts(liveCounts),
    [liveCounts],
  );

  const liveSnapshot = useMemo<WorkspaceBackupSnapshot>(
    () => ({
      schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
      exportedAt:
        now instanceof Date && Number.isFinite(now.getTime())
          ? now.toISOString()
          : (lastBackupAt ?? "1970-01-01T00:00:00.000Z"),
      app: WORKSPACE_BACKUP_APP_NAME,
      stores: {
        portfolio: {
          holdings: portfolioState.holdings.map((h) => ({ ...h })),
          idleCashUsd: portfolioState.idleCashUsd,
          idleCashHkd: portfolioState.idleCashHkd,
        },
        tradeJournal: journalEntries.map((entry) => ({ ...entry })),
        disciplineStreak: disciplineHistory,
        riskProfile,
        levelAlerts: levelAlerts.map((rule) => ({ ...rule })),
        commuteRoutine: { ...storedCommuteRoutine },
        pinnedTickers: [...pinnedTickers],
        tickerNotes,
        deskWeights: storedDeskWeights ? { ...storedDeskWeights } : null,
      },
    }),
    [
      now,
      lastBackupAt,
      portfolioState,
      journalEntries,
      disciplineHistory,
      riskProfile,
      levelAlerts,
      storedCommuteRoutine,
      pinnedTickers,
      tickerNotes,
      storedDeskWeights,
    ],
  );

  const payloadStats = useMemo(
    () => computeWorkspaceBackupPayloadStats(liveSnapshot),
    [liveSnapshot],
  );

  const trimmedPasteJson = pasteJson.trim();
  const parsedPastePreview = useMemo(
    () =>
      pasteOpen && trimmedPasteJson.length > 0
        ? validateAndParseWorkspaceBackup(trimmedPasteJson)
        : null,
    [pasteOpen, trimmedPasteJson],
  );

  const pasteDiffPreview = useMemo(() => {
    if (!parsedPastePreview || !parsedPastePreview.ok) return null;
    const incomingStores = parsedPastePreview.snapshot.stores;
    const effectiveIncoming: WorkspaceBackupCounts = {
      ...parsedPastePreview.summary,
      pinnedTickers:
        incomingStores.pinnedTickers === undefined
          ? liveCounts.pinnedTickers
          : parsedPastePreview.summary.pinnedTickers,
      tickerNotes:
        incomingStores.tickerNotes === undefined
          ? liveCounts.tickerNotes
          : parsedPastePreview.summary.tickerNotes,
      hasCustomDeskWeights:
        incomingStores.deskWeights === undefined
          ? liveCounts.hasCustomDeskWeights
          : parsedPastePreview.summary.hasCustomDeskWeights,
    };
    return computeWorkspaceRestoreDiff(liveCounts, effectiveIncoming);
  }, [parsedPastePreview, liveCounts]);

  const changedPasteDiffRows = useMemo(
    () =>
      pasteDiffPreview
        ? pasteDiffPreview.rows.filter((row) => row.delta !== "same")
        : [],
    [pasteDiffPreview],
  );

  const storeInventory = useMemo<
    readonly WorkspaceStoreInventoryItem<WorkspaceStoreInventoryId>[]
  >(
    () => [
      {
        id: "holdings",
        label: "Holdings",
        status: `${liveCounts.holdings} ${liveCounts.holdings === 1 ? "item" : "items"}`,
        active: liveCounts.holdings > 0,
        tone: liveCounts.holdings > 0 ? "emerald" : "muted",
      },
      {
        id: "trade-journal",
        label: "Trade Journal",
        status: `${liveCounts.trades} ${liveCounts.trades === 1 ? "item" : "items"}`,
        active: liveCounts.trades > 0,
        tone: liveCounts.trades > 0 ? "emerald" : "muted",
      },
      {
        id: "discipline-streak",
        label: "Discipline Streak",
        status: `${liveCounts.streakDays} ${liveCounts.streakDays === 1 ? "day" : "days"}`,
        active: liveCounts.streakDays > 0,
        tone: liveCounts.streakDays > 0 ? "emerald" : "muted",
      },
      {
        id: "price-alerts",
        label: "Price Alerts",
        status: `${liveCounts.alerts} ${liveCounts.alerts === 1 ? "item" : "items"}`,
        active: liveCounts.alerts > 0,
        tone: liveCounts.alerts > 0 ? "emerald" : "muted",
      },
      {
        id: "risk-rules",
        label: "Risk Rules",
        status: liveCounts.riskCustomized ? "Custom" : "Default",
        active: liveCounts.riskCustomized,
        tone: liveCounts.riskCustomized ? "gold" : "muted",
      },
      {
        id: "pinned-ideas",
        label: "Pinned Ideas",
        status: `${liveCounts.pinnedTickers} ${liveCounts.pinnedTickers === 1 ? "item" : "items"}`,
        active: liveCounts.pinnedTickers > 0,
        tone: liveCounts.pinnedTickers > 0 ? "emerald" : "muted",
      },
      {
        id: "private-notebook",
        label: "Private Notebook",
        status: `${liveCounts.tickerNotes} ${liveCounts.tickerNotes === 1 ? "item" : "items"}`,
        active: liveCounts.tickerNotes > 0,
        tone: liveCounts.tickerNotes > 0 ? "emerald" : "muted",
      },
      {
        id: "commute-triage",
        label: "Commute Triage",
        status: `${commuteReviewedCount} ${commuteReviewedCount === 1 ? "item" : "items"}`,
        active: commuteReviewedCount > 0,
        tone: commuteReviewedCount > 0 ? "emerald" : "muted",
      },
      {
        id: "desk-weights",
        label: "Desk Weights",
        status: liveCounts.hasCustomDeskWeights ? "Custom" : "Default",
        active: liveCounts.hasCustomDeskWeights,
        tone: liveCounts.hasCustomDeskWeights ? "gold" : "muted",
      },
    ],
    [liveCounts, commuteReviewedCount],
  );

  const activeStoreCount = useMemo(
    () => storeInventory.filter((s) => s.active).length,
    [storeInventory],
  );
  const emptyStoreCount = storeInventory.length - activeStoreCount;
  const hasMixedStoreStates = activeStoreCount > 0 && emptyStoreCount > 0;
  const effectiveStoreFilter: WorkspaceStoreInventoryFilter =
    hasMixedStoreStates ? storeFilter : "all";
  const visibleStoreInventory = useMemo(
    () => filterWorkspaceStoreInventory(storeInventory, effectiveStoreFilter),
    [storeInventory, effectiveStoreFilter],
  );

  const handleSelectStoreFilter = useCallback(
    (mode: WorkspaceStoreInventoryFilter) => {
      if (effectiveStoreFilter === mode) return;
      playDeskSound("tick");
      setStoreFilter(mode);
    },
    [effectiveStoreFilter],
  );

  const hasPersonalDataToProtect =
    liveCounts.holdings > 0 ||
    liveCounts.trades > 0 ||
    liveCounts.tickerNotes > 0;
  const lastBackupDateLabel = lastBackupAt ? lastBackupAt.slice(0, 10) : null;
  const backupBadgeState = lastBackupDateLabel
    ? "backed-up"
    : hasPersonalDataToProtect
      ? "unbacked-data"
      : "empty";
  const backupBadgeClasses = lastBackupDateLabel
    ? "border-emerald-500/35 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-[#0f2922] dark:text-emerald-200"
    : hasPersonalDataToProtect
      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]";
  const backupBadgeTitle = lastBackupDateLabel
    ? `Last exported ${lastBackupDateLabel} (${lastBackupAt})`
    : hasPersonalDataToProtect
      ? "Export a local .json backup to protect your holdings, journal, and thesis notes against browser clears"
      : "No workspace backup exported yet on this browser";

  const handleExportBackup = useCallback(() => {
    downloadWorkspaceBackupJson(now);
    playDeskSound("tick");

    if (!mountedRef.current) return;
    setRestoreError(null);
    setSavedBackup(true);

    if (typeof window !== "undefined") {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setSavedBackup(false);
        }
        savedTimerRef.current = null;
      }, 2000);
    }
  }, [now]);

  const handleCopyJson = useCallback(async () => {
    const { snapshot } = createWorkspaceBackupSnapshot(now);
    const json = JSON.stringify(snapshot, null, 2);
    const copied = await copyTextToClipboard(json);

    if (!copied) {
      if (!mountedRef.current) return;
      setRestoreStatus(null);
      setRestoreError(
        "Could not copy backup JSON to clipboard. Use Export Backup (.json) instead.",
      );
      return;
    }

    recordLastBackupTimestamp(now);
    playDeskSound("tick");

    if (!mountedRef.current) return;
    setRestoreError(null);
    setCopiedJson(true);

    if (typeof window !== "undefined") {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedJson(false);
        }
        copiedTimerRef.current = null;
      }, 2000);
    }
  }, [now]);

  const handleCopySummary = useCallback(async () => {
    const markdown = buildWorkspaceInventoryMarkdown(
      liveCounts,
      lastBackupAt,
      commuteReviewedCount,
      now,
    );
    const copied = await copyTextToClipboard(markdown);

    if (!copied) {
      if (!mountedRef.current) return;
      setRestoreStatus(null);
      setRestoreError(
        "Could not copy workspace inventory Markdown to clipboard.",
      );
      return;
    }

    playDeskSound("tick");

    if (!mountedRef.current) return;
    setRestoreError(null);
    setCopiedSummary(true);

    if (typeof window !== "undefined") {
      if (copiedSummaryTimerRef.current !== null) {
        window.clearTimeout(copiedSummaryTimerRef.current);
      }
      copiedSummaryTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedSummary(false);
        }
        copiedSummaryTimerRef.current = null;
      }, 2000);
    }
  }, [liveCounts, lastBackupAt, commuteReviewedCount, now]);

  const handleCopyRedactedJson = useCallback(async () => {
    const { snapshot } = createWorkspaceBackupSnapshot(now);
    const redactedSnapshot = buildRedactedWorkspaceBackupSnapshot(snapshot);
    const json = JSON.stringify(redactedSnapshot, null, 2);
    const copied = await copyTextToClipboard(json);

    if (!copied) {
      if (!mountedRef.current) return;
      setRestoreStatus(null);
      setRestoreError(
        "Could not copy share-safe backup JSON to clipboard.",
      );
      return;
    }

    playDeskSound("complete");

    if (!mountedRef.current) return;
    setRestoreError(null);
    setCopiedRedacted(true);

    if (typeof window !== "undefined") {
      if (copiedRedactedTimerRef.current !== null) {
        window.clearTimeout(copiedRedactedTimerRef.current);
      }
      copiedRedactedTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedRedacted(false);
        }
        copiedRedactedTimerRef.current = null;
      }, 2000);
    }
  }, [now]);

  const handleDownloadRedactedJson = useCallback(() => {
    downloadRedactedWorkspaceBackupJson(now);
    playDeskSound("complete");

    if (!mountedRef.current) return;
    setRestoreError(null);
    setSavedRedacted(true);

    if (typeof window !== "undefined") {
      if (savedRedactedTimerRef.current !== null) {
        window.clearTimeout(savedRedactedTimerRef.current);
      }
      savedRedactedTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setSavedRedacted(false);
        }
        savedRedactedTimerRef.current = null;
      }, 2000);
    }
  }, [now]);

  const handleTogglePaste = useCallback(() => {
    setPasteOpen((prev) => !prev);
  }, []);

  const handleRestorePastedJson = useCallback(() => {
    const trimmed = pasteJson.trim();
    if (!trimmed) return;

    const validation = validateAndParseWorkspaceBackup(trimmed);
    if (!validation.ok) {
      setRestoreStatus(null);
      setRestoreError(validation.error);
      return;
    }

    try {
      const restoredCounts = restoreWorkspaceBackupSnapshot(
        validation.snapshot,
      );
      playDeskSound("complete");

      setRestoreError(null);
      setRestoreStatus(
        `✓ Restored ${formatWorkspaceBackupCounts(restoredCounts)}`,
      );
      setPasteJson("");
      setPasteOpen(false);
    } catch {
      setRestoreStatus(null);
      setRestoreError(
        "Unable to save restored backup to browser storage. Your existing workspace data was left untouched.",
      );
    }
  }, [pasteJson]);

  const handleTriggerImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      let rawText = "";
      try {
        rawText = await readFileAsText(file);
      } catch {
        if (!mountedRef.current) return;
        setRestoreStatus(null);
        setRestoreError(
          "Could not read the selected file. Your existing workspace data was left untouched.",
        );
        return;
      }

      const validation = validateAndParseWorkspaceBackup(rawText);
      if (!validation.ok) {
        if (!mountedRef.current) return;
        setRestoreStatus(null);
        setRestoreError(validation.error);
        return;
      }

      try {
        const restoredCounts = restoreWorkspaceBackupSnapshot(
          validation.snapshot,
        );
        playDeskSound("complete");

        if (!mountedRef.current) return;
        setRestoreError(null);
        setRestoreStatus(
          `✓ Restored ${formatWorkspaceBackupCounts(restoredCounts)}`,
        );
      } catch {
        if (!mountedRef.current) return;
        setRestoreStatus(null);
        setRestoreError(
          "Unable to save restored backup to browser storage. Your existing workspace data was left untouched.",
        );
      }
    },
    [],
  );

  return (
    <section
      id="workspace-backup"
      data-testid="workspace-backup-card"
      aria-label="Private Full-Workspace Backup and Instant Restore"
      {...magneticCardProps}
      className="al-magnetic-card al-print-hide print:hidden scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
    >
      {/* Brushed-gold institutional hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="min-w-0 max-w-full space-y-4 p-4 sm:p-6">
        {/* Header Row */}
        <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="al-eyebrow flex min-w-0 flex-wrap items-center gap-1.5">
              <HardDrive
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">
                PRIVATE LOCAL STORAGE · ZERO-SERVER WORKSPACE PORTABILITY
              </span>
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
              Private Workspace Backup &amp; Instant Restore
            </h2>
            <p
              className="text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Export your portfolio holdings, trade journal, discipline streak,
              risk defaults, price alerts, pinned ideas, private ticker notes,
              specialist desk weights, and commute routine to a single local{" "}
              <code className="font-mono font-semibold">.json</code> file — or
              copy/paste JSON instantaneously across devices with zero server
              upload.
            </p>
          </div>

          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
            <span className="inline-flex w-fit max-w-full shrink-0 items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]">
              <Lock
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="truncate">100% Local · API Keys Excluded</span>
            </span>

            <span
              data-testid="workspace-last-backup-badge"
              data-backup-state={backupBadgeState}
              title={backupBadgeTitle}
              className={`inline-flex w-fit max-w-full shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums ${backupBadgeClasses}`}
            >
              {lastBackupDateLabel ? (
                <>
                  <Check className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Last backed up · {lastBackupDateLabel}
                  </span>
                </>
              ) : (
                <>
                  <Clock className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Not backed up yet</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Live Item-Count Summary Pill Strip */}
        <div
          data-testid="workspace-backup-summary-strip"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 dark:bg-[#0f172a]"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block size-2 shrink-0 rounded-full"
              style={{
                backgroundColor:
                  liveCounts.holdings > 0 ||
                  liveCounts.trades > 0 ||
                  liveCounts.streakDays > 0 ||
                  liveCounts.alerts > 0 ||
                  liveCounts.pinnedTickers > 0 ||
                  liveCounts.tickerNotes > 0 ||
                  liveCounts.hasCustomDeskWeights ||
                  commuteReviewedCount > 0
                    ? "var(--al-gold)"
                    : "var(--al-on-surface-muted)",
              }}
            />
            <span
              data-testid="workspace-backup-live-counts"
              className="min-w-0 break-words font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)]"
            >
              {liveSummaryLabel}
            </span>
          </div>

          <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            {liveCounts.riskCustomized
              ? "Risk Rules: Custom"
              : "Risk Rules: Default"}
          </span>
        </div>

        {/* Live 9-Store Integrity & Payload Health Strip */}
        <div
          data-testid="backup-health-strip"
          className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
        >
          <ShieldCheck
            className="size-3 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <span className="min-w-0 break-words">
            {`9-Store Integrity · ${payloadStats.activeStores}/${payloadStats.totalStores} active · ${payloadStats.sizeLabel} · #${payloadStats.checksumHex}`}
          </span>
        </div>

        {/* 9-Store Inventory Filter Strip */}
        {hasMixedStoreStates ? (
          <div
            data-testid="workspace-store-filter-bar"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2"
          >
            <div
              data-testid="workspace-store-filter-group"
              role="group"
              aria-label="Filter workspace stores"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {(
                [
                  {
                    mode: "all",
                    testId: "workspace-store-filter-all",
                    label: `All (${storeInventory.length})`,
                  },
                  {
                    mode: "active",
                    testId: "workspace-store-filter-active",
                    label: `Populated (${activeStoreCount})`,
                  },
                  {
                    mode: "empty",
                    testId: "workspace-store-filter-empty",
                    label: `Empty (${emptyStoreCount})`,
                  },
                ] as const
              ).map((option) => {
                const isActive = effectiveStoreFilter === option.mode;
                return (
                  <button
                    key={option.mode}
                    type="button"
                    data-testid={option.testId}
                    aria-pressed={isActive}
                    data-active={isActive ? "true" : "false"}
                    onClick={() => handleSelectStoreFilter(option.mode)}
                    className={`inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 ${
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {effectiveStoreFilter !== "all" ? (
              <span
                data-testid="workspace-store-filter-count"
                className="min-w-0 max-w-full break-words font-mono text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)]"
              >
                {`Showing ${visibleStoreInventory.length} of ${storeInventory.length} stores`}
              </span>
            ) : null}
          </div>
        ) : null}

        {/* 9-Store Live Inventory Grid */}
        <div
          data-testid="workspace-store-inventory"
          aria-label="9-store live workspace inventory"
          className="grid min-w-0 max-w-full grid-cols-2 gap-2 sm:grid-cols-3"
        >
          {visibleStoreInventory.map((store) => (
            <div
              key={store.id}
              data-testid={`workspace-store-item-${store.id}`}
              data-store-active={store.active ? "true" : "false"}
              className="flex min-w-0 flex-col justify-between gap-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-2.5 dark:bg-[#1e293b]"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: store.active
                      ? "var(--al-gold)"
                      : "var(--al-on-surface-muted)",
                  }}
                />
                <span className="min-w-0 truncate text-[11px] font-semibold text-[var(--al-on-surface)]">
                  {store.label}
                </span>
              </div>
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                <span
                  data-testid={`workspace-store-status-${store.id}`}
                  className={`inline-flex w-fit max-w-full items-center truncate rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    store.tone === "gold"
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : store.active
                        ? "border-emerald-500/35 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-[#0f2922] dark:text-emerald-200"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
                  }`}
                >
                  {store.status}
                </span>
                <Link
                  href={WORKSPACE_STORE_ROUTES[store.id]}
                  data-testid={`workspace-store-link-${store.id}`}
                  aria-label={`Open ${store.label}`}
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded px-1 py-0.5 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:text-[var(--al-gold)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:text-[#f5d57a] dark:hover:text-[#fde68a]"
                >
                  Open →
                </Link>
              </div>
            </div>
          ))}
        </div>

        {/* Action Controls: Export (.json), Copy JSON, Download Safe (.json), Restore (.json) & Paste JSON */}
        <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="workspace-backup-export-btn"
            onClick={handleExportBackup}
            className="al-chip-btn max-w-full whitespace-nowrap px-3.5 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            style={
              savedBackup
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                  }
                : undefined
            }
          >
            {savedBackup ? (
              <span>✓ Saved Backup</span>
            ) : (
              <>
                <Download
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Export Backup (.json)</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="workspace-copy-json-btn"
            onClick={() => void handleCopyJson()}
            className={
              copiedJson
                ? "print:hidden inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/35 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:border-emerald-500/35 dark:bg-[#0f2922] dark:text-emerald-200"
                : "al-chip-btn print:hidden max-w-full whitespace-nowrap px-3.5 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            }
          >
            {copiedJson ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied JSON</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy JSON</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="workspace-copy-summary-btn"
            onClick={() => void handleCopySummary()}
            className={
              copiedSummary
                ? "print:hidden inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-500/35 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:border-emerald-500/35 dark:bg-[#0f2922] dark:text-emerald-200"
                : "al-chip-btn print:hidden max-w-full whitespace-nowrap px-3.5 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            }
          >
            {copiedSummary ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied Summary</span>
              </>
            ) : (
              <>
                <FileText
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Inventory (.md)</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="backup-copy-redacted-btn"
            data-copied={copiedRedacted ? "true" : "false"}
            title="Copy share-safe JSON backup with personal holdings, cash balances & trade logs redacted"
            onClick={() => void handleCopyRedactedJson()}
            className="al-chip-btn al-print-hide print:hidden max-w-full shrink-0 whitespace-nowrap px-3.5 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            style={
              copiedRedacted
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                  }
                : undefined
            }
          >
            {copiedRedacted ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied Safe</span>
              </>
            ) : (
              <>
                <ShieldCheck
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Safe Backup</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="workspace-backup-download-redacted-btn"
            data-saved={savedRedacted ? "true" : "false"}
            title="Download share-safe .json backup with zero personal balances, holdings, trade logs, or API keys"
            onClick={handleDownloadRedactedJson}
            className={
              savedRedacted
                ? "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-600 bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                : "al-chip-btn al-print-hide print:hidden max-w-full shrink-0 whitespace-nowrap px-3.5 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            }
          >
            {savedRedacted ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Saved Safe JSON</span>
              </>
            ) : (
              <>
                <Download
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Download Safe (.json)</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="workspace-backup-import-btn"
            onClick={handleTriggerImport}
            className="al-chip-btn max-w-full whitespace-nowrap px-3.5 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
          >
            <Upload
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Restore Backup (.json)</span>
          </button>

          <button
            type="button"
            data-testid="workspace-paste-toggle-btn"
            aria-expanded={pasteOpen}
            aria-controls="workspace-paste-drawer"
            onClick={handleTogglePaste}
            className={
              pasteOpen
                ? "print:hidden inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "al-chip-btn print:hidden max-w-full whitespace-nowrap px-3.5 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            }
          >
            <ClipboardPaste
              className="size-3.5 shrink-0"
              style={pasteOpen ? undefined : { color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Paste JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            data-testid="workspace-backup-file-input"
            aria-label="Restore MarketPulse backup JSON file"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
        </div>

        {/* Collapsible Inline Paste JSON Restore Drawer */}
        {pasteOpen ? (
          <div
            id="workspace-paste-drawer"
            data-testid="workspace-paste-panel"
            className="print:hidden min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <label
              htmlFor="workspace-paste-textarea"
              className="block text-[11px] font-semibold text-[var(--al-on-surface-muted)]"
            >
              Paste 9-store workspace JSON copied from another browser or device
            </label>
            <textarea
              id="workspace-paste-textarea"
              data-testid="workspace-paste-textarea"
              value={pasteJson}
              onChange={(e) => setPasteJson(e.target.value)}
              rows={5}
              spellCheck={false}
              placeholder="Paste your 9-store MarketPulse workspace JSON here..."
              className="w-full min-w-0 max-w-full resize-y rounded-lg border border-[var(--al-outline)] bg-white p-2.5 font-mono text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
            />

            {parsedPastePreview ? (
              parsedPastePreview.ok && pasteDiffPreview ? (
                <div
                  data-testid="workspace-paste-diff-preview"
                  aria-live="polite"
                  className="min-w-0 max-w-full space-y-2 rounded-lg border border-emerald-500/35 bg-white p-2.5 dark:border-emerald-500/35 dark:bg-[#161e2e]"
                >
                  <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                      <ShieldCheck
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">
                        Schema v{parsedPastePreview.snapshot.schemaVersion}{" "}
                        verified · Ready to restore
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                      Current → Incoming
                    </span>
                  </div>

                  {pasteDiffPreview.hasChanges ? (
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                      {changedPasteDiffRows.map((row) => (
                        <span
                          key={row.id}
                          data-testid={`workspace-paste-diff-row-${row.id}`}
                          data-diff-delta={row.delta}
                          className={`inline-flex max-w-full flex-wrap items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            row.delta === "increase"
                              ? "border-emerald-500/35 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-[#0f2922] dark:text-emerald-200"
                              : "border-amber-500/40 bg-amber-50 text-amber-900 dark:border-amber-500/35 dark:bg-[#241d0c] dark:text-amber-200"
                          }`}
                        >
                          <span className="min-w-0 break-words">
                            {row.label}:
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            {row.currentLabel} → {row.incomingLabel}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span
                      data-testid="workspace-paste-diff-no-changes"
                      className="inline-flex max-w-full items-center rounded-md border border-[var(--al-outline)] bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
                    >
                      No store changes detected
                    </span>
                  )}
                </div>
              ) : !parsedPastePreview.ok ? (
                <div
                  role="status"
                  aria-live="polite"
                  data-testid="workspace-paste-parse-hint"
                  className="flex min-w-0 max-w-full items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-500/35 dark:bg-[#241d0c] dark:text-amber-200"
                >
                  <AlertCircle
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">
                    {parsedPastePreview.error}
                  </span>
                </div>
              ) : null
            ) : null}

            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 break-words text-[11px] text-[var(--al-on-surface-muted)]">
                Validated atomically before writing — existing data is untouched
                on error.
              </span>
              <button
                type="button"
                data-testid="workspace-paste-submit-btn"
                disabled={pasteJson.trim().length === 0}
                onClick={handleRestorePastedJson}
                className="inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#31270f]"
              >
                <Upload className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Restore Pasted JSON</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Instant Restore Confirmation Banner */}
        {restoreStatus ? (
          <div
            role="status"
            aria-live="polite"
            data-testid="workspace-backup-status"
            className="flex min-w-0 max-w-full items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/35 dark:bg-[#0f2922] dark:text-emerald-200"
          >
            <ShieldCheck
              className="mt-0.5 size-3.5 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words tabular-nums">
              {restoreStatus}
            </span>
          </div>
        ) : null}

        {/* Inline Validation / Read Error Banner */}
        {restoreError ? (
          <div
            role="alert"
            data-testid="workspace-backup-error"
            className="flex min-w-0 max-w-full items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/35 dark:bg-[#2b141a] dark:text-rose-200"
          >
            <AlertCircle
              className="mt-0.5 size-3.5 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">{restoreError}</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
