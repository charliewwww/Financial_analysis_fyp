"use client";

import type * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Clock,
  Download,
  HardDrive,
  Lock,
  ShieldCheck,
  Upload,
} from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import { useDisciplineHistory } from "@/lib/discipline-streak-store";
import { useLevelAlerts } from "@/lib/level-alerts-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { usePinnedTickers } from "@/lib/pinned-tickers-store";
import { usePortfolioState } from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { useTickerNotes } from "@/lib/ticker-notes-store";
import { useTradeJournal } from "@/lib/trade-journal-store";
import {
  countCompletedDisciplineDays,
  downloadWorkspaceBackupJson,
  formatWorkspaceBackupCounts,
  restoreWorkspaceBackupSnapshot,
  useLastBackupTimestamp,
  useStoredDeskWeights,
  validateAndParseWorkspaceBackup,
  type WorkspaceBackupCounts,
} from "@/lib/workspace-backup";

export interface WorkspaceBackupCardProps {
  /** Optional fixed Date override for deterministic backup filenames in tests. */
  now?: Date;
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
  const storedDeskWeights = useStoredDeskWeights();
  const lastBackupAt = useLastBackupTimestamp();
  const tickerNotesCount = Object.keys(tickerNotes).length;
  const hasCustomDeskWeights = storedDeskWeights !== null;
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  const [savedBackup, setSavedBackup] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (savedTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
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
              restore instantaneously on any browser with zero server upload.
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
                  liveCounts.hasCustomDeskWeights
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

        {/* Action Controls: Export (.json) & Restore (.json) */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5 print:hidden">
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
