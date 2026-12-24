"use client";

/**
 * OvernightDock — a persistent floating indicator for an active or recently
 * finished overnight session. Sits bottom-right (RunProgressDock owns
 * bottom-left), exposes Stop / collapse / dismiss controls, tactile opt-in
 * desk audio cues, and 1-click Markdown summary copy.
 */

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Moon,
  Square,
  X,
} from "lucide-react";
import {
  useOvernight,
  type OvernightStatus,
} from "@/components/overnight/OvernightContext";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

export interface OvernightDockMarkdownOptions {
  /** Reference epoch ms for computing elapsed duration (defaults to Date.now()). */
  nowMs?: number;
}

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function collapseInlineText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function escapeMarkdownCell(text: string): string {
  return collapseInlineText(text).replaceAll("|", "\\|");
}

/**
 * Returns true when an OvernightStatus represents either a live running
 * session or a finished session with recorded runs or an error worth surfacing.
 */
export function hasOvernightDockBatch(
  status: OvernightStatus | null | undefined,
): status is OvernightStatus {
  if (!status) return false;
  if (status.running) return true;
  return (
    status.completedRuns > 0 ||
    status.failedRuns > 0 ||
    Boolean(status.lastError?.trim())
  );
}

function overnightSessionSignature(status: OvernightStatus): string {
  return [
    status.startedAt ?? "",
    status.mode ?? "",
    status.cycle,
    status.completedRuns,
    status.failedRuns,
    status.tickers.join(","),
    status.lastError?.trim() ?? "",
  ].join("|");
}

/**
 * Pure Markdown exporter summarizing an active or completed OvernightDock
 * batch: session heading, batch status, mode/cycle, run totals, watchlist
 * queue table, elapsed duration, and optional error quote.
 *
 * Returns `""` when there is no active or completed overnight batch.
 */
export function buildOvernightDockMarkdown(
  status: OvernightStatus | null | undefined,
  options?: OvernightDockMarkdownOptions,
): string {
  if (!hasOvernightDockBatch(status)) return "";

  const nowMs =
    typeof options?.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();

  const completed = Math.max(0, Math.trunc(status.completedRuns));
  const failed = Math.max(0, Math.trunc(status.failedRuns));
  const totalRuns = completed + failed;
  const trimmedError = status.lastError?.trim()
    ? collapseInlineText(status.lastError)
    : null;

  let batchStatusLabel: string;
  if (status.running) {
    batchStatusLabel = failed > 0 ? "Running (with failures)" : "Running";
  } else if (failed > 0 && completed > 0) {
    batchStatusLabel = "Partial";
  } else if (failed > 0 || trimmedError) {
    batchStatusLabel = "Failed";
  } else {
    batchStatusLabel = "Completed";
  }

  const customLabel = status.label?.trim()
    ? collapseInlineText(status.label)
    : null;
  const defaultSessionLabel =
    status.mode === "loop"
      ? "Overnight loop"
      : status.mode === "once"
        ? "Overnight single pass"
        : "Overnight batch";
  const sessionLabel = customLabel ?? defaultSessionLabel;

  const modeLabel =
    status.mode === "loop"
      ? `Loop · Cycle ${Math.max(1, Math.trunc(status.cycle))}`
      : status.mode === "once"
        ? "Single pass"
        : "Overnight batch";

  const tickers = status.tickers
    .map((ticker) => ticker.trim())
    .filter((ticker) => ticker.length > 0);
  const currentTicker = status.currentTicker?.trim() || null;

  let queueSummary: string;
  if (tickers.length === 0) {
    queueSummary = "—";
  } else if (status.running) {
    const pos = Math.min(Math.max(0, status.currentIndex) + 1, tickers.length);
    queueSummary = currentTicker
      ? `${pos}/${tickers.length} tickers (current: ${currentTicker})`
      : `${pos}/${tickers.length} tickers`;
  } else {
    queueSummary = `${tickers.length} ticker${tickers.length === 1 ? "" : "s"}`;
  }

  const elapsedText =
    status.startedAt != null && Number.isFinite(status.startedAt)
      ? formatElapsed(nowMs - status.startedAt)
      : "—";

  const lines: string[] = [
    "# MarketPulse Overnight Batch Summary",
    "",
    `- **Session:** ${sessionLabel}`,
    `- **Status:** ${batchStatusLabel}`,
    `- **Mode:** ${modeLabel}`,
    `- **Runs:** ${completed} completed · ${failed} failed (${totalRuns} total)`,
    `- **Queue:** ${queueSummary}`,
    `- **Elapsed:** ${elapsedText}`,
  ];

  if (tickers.length > 0) {
    lines.push("", "## Watchlist Queue", "", "| # | Ticker | State |", "| ---: | --- | --- |");
    tickers.forEach((ticker, idx) => {
      let stateLabel: string;
      if (status.running) {
        if (
          (currentTicker && ticker.toUpperCase() === currentTicker.toUpperCase()) ||
          (currentTicker != null && idx === status.currentIndex)
        ) {
          stateLabel = "Analysing";
        } else if (idx < status.currentIndex || status.cycle > 1) {
          stateLabel = "Processed";
        } else {
          stateLabel = "Queued";
        }
      } else if (failed > 0 && completed === 0) {
        stateLabel = "Failed";
      } else if (failed > 0) {
        stateLabel = "Partial / Stopped";
      } else if (trimmedError && completed === 0) {
        stateLabel = "Error";
      } else {
        stateLabel = "Completed";
      }

      lines.push(`| ${idx + 1} | ${escapeMarkdownCell(ticker)} | ${stateLabel} |`);
    });
  }

  if (trimmedError) {
    lines.push("", `> **Last Error:** ${trimmedError}`);
  }

  return lines.join("\n");
}

export function OvernightDock() {
  const { status, stop } = useOvernight();
  const [now, setNow] = useState(() => Date.now());
  const [viewOverride, setViewOverride] = useState<{
    key: string;
    expanded: boolean;
  } | null>(null);
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const isMountedRef = useRef(true);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasRunningRef = useRef(false);
  const stoppedManuallyRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!status.running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [status.running]);

  // Ref-gated opt-in desk audio chime once when an active overnight batch
  // transitions cleanly to completed (never on mount, never on failure/stop).
  useEffect(() => {
    if (status.running && !wasRunningRef.current) {
      stoppedManuallyRef.current = false;
    }

    const transitionedCleanly =
      wasRunningRef.current &&
      !status.running &&
      !stoppedManuallyRef.current &&
      status.completedRuns > 0 &&
      status.failedRuns === 0 &&
      !status.lastError?.trim();

    if (transitionedCleanly) {
      playDeskSound("complete");
    }

    wasRunningRef.current = status.running;
  }, [status.running, status.completedRuns, status.failedRuns, status.lastError]);

  if (!hasOvernightDockBatch(status)) return null;

  const sessionSignature = overnightSessionSignature(status);
  if (!status.running && dismissedSignature === sessionSignature) {
    return null;
  }

  const hasErrorOrFailure =
    status.failedRuns > 0 || Boolean(status.lastError?.trim());
  const viewKey = status.running ? "running" : `finished:${sessionSignature}`;
  const defaultExpanded = status.running || hasErrorOrFailure;
  const isExpanded =
    viewOverride && viewOverride.key === viewKey
      ? viewOverride.expanded
      : defaultExpanded;

  const elapsed = status.startedAt ? formatElapsed(now - status.startedAt) : "0s";
  const position = status.tickers.length
    ? `${Math.min(status.currentIndex + 1, status.tickers.length)}/${status.tickers.length}`
    : "—";

  const headingText = status.running
    ? status.label ?? `Overnight ${status.mode === "loop" ? "loop" : "run"} active`
    : status.label ??
      (status.failedRuns > 0 && status.completedRuns === 0
        ? "Overnight run failed"
        : hasErrorOrFailure
          ? "Overnight run partial"
          : "Overnight batch complete");

  const progressPct = status.running
    ? status.tickers.length > 0
      ? Math.max(
          8,
          Math.min(
            100,
            Math.round(((status.currentIndex + 1) / status.tickers.length) * 100),
          ),
        )
      : 25
    : 100;

  const progressAccent = status.running
    ? "var(--al-gold)"
    : status.failedRuns > 0 && status.completedRuns === 0
      ? "var(--al-bearish)"
      : hasErrorOrFailure
        ? "var(--al-gold)"
        : "var(--al-bullish)";

  function handleToggleExpand() {
    playDeskSound("tick");
    setViewOverride({ key: viewKey, expanded: !isExpanded });
  }

  function handleStop() {
    stoppedManuallyRef.current = true;
    stop();
  }

  function handleDismiss() {
    if (status.running) return;
    setDismissedSignature(sessionSignature);
    setViewOverride(null);
    setCopiedSummary(false);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
  }

  async function handleCopySummary() {
    const markdown = buildOvernightDockMarkdown(status);
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedSummary(true);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = setTimeout(() => {
      copyResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedSummary(false);
      }
    }, 2000);
  }

  const statusIcon = status.running ? (
    <Moon
      className="size-4 shrink-0"
      style={{ color: "var(--al-gold)" }}
      aria-hidden
    />
  ) : status.failedRuns > 0 && status.completedRuns === 0 ? (
    <AlertCircle className="size-4 shrink-0 text-[var(--al-bearish)]" aria-hidden />
  ) : hasErrorOrFailure ? (
    <AlertCircle
      className="size-4 shrink-0"
      style={{ color: "var(--al-gold)" }}
      aria-hidden
    />
  ) : (
    <CheckCircle2 className="size-4 shrink-0 text-[var(--al-bullish)]" aria-hidden />
  );

  // Compact floating pill view (default for cleanly completed batches, or when
  // the user collapses an active or finished dock card).
  if (!isExpanded) {
    const pillSummary = status.running
      ? status.currentTicker
        ? `${status.currentTicker} · ${position}`
        : headingText
      : `${headingText} · ${status.completedRuns} done${
          status.failedRuns > 0 ? ` · ${status.failedRuns} failed` : ""
        }`;

    return (
      <div
        data-testid="overnight-dock-pill"
        className="print:hidden fixed bottom-4 right-4 z-50 inline-flex max-w-[calc(100vw-2rem)] items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-white py-1.5 pl-3 pr-1.5 text-xs text-slate-900 shadow-xl dark:bg-[#161e2e] dark:text-slate-100"
        role="status"
        aria-live="polite"
      >
        {statusIcon}
        <span className="truncate font-semibold tracking-tight">{pillSummary}</span>
        <span
          className="mx-0.5 h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700"
          aria-hidden
        />
        <button
          type="button"
          data-testid="overnight-dock-toggle-btn"
          onClick={handleToggleExpand}
          aria-label="Expand overnight dock"
          aria-expanded={false}
          title="Expand overnight details"
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <ChevronUp className="size-3.5" aria-hidden />
        </button>
        {status.running ? (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-red-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:border-slate-700 dark:text-red-400 dark:hover:bg-slate-800"
            aria-label="Stop overnight session"
          >
            <Square className="size-3" aria-hidden /> Stop
          </button>
        ) : (
          <button
            type="button"
            data-testid="overnight-dock-dismiss-btn"
            onClick={handleDismiss}
            aria-label="Dismiss overnight summary"
            title="Dismiss"
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
    );
  }

  const queuePreview =
    status.tickers.length > 0
      ? `${status.tickers.slice(0, 3).join(" · ")}${
          status.tickers.length > 3 ? ` +${status.tickers.length - 3}` : ""
        }`
      : status.running
        ? "Overnight batch"
        : "Batch summary";

  return (
    <div
      data-testid="overnight-dock"
      className="print:hidden fixed bottom-4 right-4 z-50 w-[312px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--al-outline)] bg-white shadow-xl dark:bg-[#161e2e]"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        {statusIcon}
        <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
          {headingText}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-testid="overnight-dock-toggle-btn"
            onClick={handleToggleExpand}
            aria-label="Collapse overnight dock"
            aria-expanded={true}
            title="Compact view"
            className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <ChevronDown className="size-3.5" aria-hidden />
          </button>
          {status.running ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] font-semibold text-red-600 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:text-red-400"
              aria-label="Stop overnight session"
            >
              <Square className="size-3" aria-hidden /> Stop
            </button>
          ) : (
            <button
              type="button"
              data-testid="overnight-dock-dismiss-btn"
              onClick={handleDismiss}
              aria-label="Dismiss overnight summary"
              title="Dismiss"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      </div>

      <div className="px-3 py-2 text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
        <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${progressPct}%`,
              background: progressAccent,
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>
            {status.running ? (
              status.currentTicker ? (
                <>
                  Analysing{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {status.currentTicker}
                  </span>
                </>
              ) : (
                "Preparing next ticker…"
              )
            ) : status.tickers.length > 0 ? (
              <>
                Finished{" "}
                <span className="font-mono font-semibold text-foreground">
                  {status.tickers.length} ticker{status.tickers.length === 1 ? "" : "s"}
                </span>
              </>
            ) : (
              "Session finished"
            )}
          </span>
          <span className="tabular-nums font-mono">
            {status.running
              ? position
              : status.tickers.length > 0
                ? `${status.tickers.length}/${status.tickers.length}`
                : "—"}
          </span>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="tabular-nums">
            {status.mode === "loop" ? `Cycle ${status.cycle}` : "Single pass"} · {elapsed}
          </span>
          <span className="tabular-nums">
            <span className="text-green-600 dark:text-green-400">
              {status.completedRuns} done
            </span>
            {status.failedRuns > 0 ? (
              <span className="text-red-600 dark:text-red-400">
                {" "}
                · {status.failedRuns} failed
              </span>
            ) : null}
          </span>
        </div>

        {status.lastError ? (
          <div
            data-testid="overnight-dock-error"
            className="mt-1.5 truncate rounded-md border border-amber-500/30 bg-amber-50 px-2 py-1 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300"
            title={status.lastError}
          >
            {status.lastError}
          </div>
        ) : null}

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/70 pt-2 print:hidden">
          <span className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
            {queuePreview}
          </span>
          <button
            type="button"
            data-testid="overnight-dock-copy-btn"
            onClick={() => void handleCopySummary()}
            aria-label={
              copiedSummary
                ? "Copied overnight summary"
                : "Copy overnight summary as Markdown"
            }
            title="Copy overnight batch summary (.md)"
            className={cn(
              "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              copiedSummary
                ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:border-[var(--al-gold)]/55 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-slate-100",
            )}
          >
            {copiedSummary ? (
              <>
                <Check className="size-3 shrink-0" aria-hidden />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3 shrink-0" aria-hidden />
                <span>Copy Summary</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
