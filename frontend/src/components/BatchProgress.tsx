"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RotateCcw,
} from "lucide-react";

import { fetchBatch, type PipelineBatchView } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { formatCostUsd } from "@/lib/token-cost";
import { cn } from "@/lib/utils";

export const ACTIVE_BATCH_KEY = "marketpulse-active-batch";
const ACTIVE_BATCH_EVENT = "marketpulse-active-batch-change";

const ACTIVE = new Set(["queued", "running", "cancelling"]);

let memoryFallbackBatchId: string | null = null;

function readActiveBatchId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(ACTIVE_BATCH_KEY) ?? memoryFallbackBatchId;
  } catch {
    return memoryFallbackBatchId;
  }
}

function getServerActiveBatchId(): string | null {
  return null;
}

function subscribeActiveBatchId(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === ACTIVE_BATCH_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(ACTIVE_BATCH_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(ACTIVE_BATCH_EVENT, handleCustom);
  };
}

export function useActiveBatch() {
  const queryClient = useQueryClient();
  const batchId = useSyncExternalStore(
    subscribeActiveBatchId,
    readActiveBatchId,
    getServerActiveBatchId,
  );

  const batch = useQuery({
    queryKey: ["pipeline-batch", batchId],
    queryFn: () => fetchBatch(batchId as string),
    enabled: Boolean(batchId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && ACTIVE.has(status) ? 3000 : false;
    },
  });

  function remember(id: string) {
    memoryFallbackBatchId = id;
    try {
      window.sessionStorage.setItem(ACTIVE_BATCH_KEY, id);
      memoryFallbackBatchId = null;
    } catch {
      /* the panel still works for this page load */
    }
    if (typeof window !== "undefined") {
      try {
        window.dispatchEvent(new Event(ACTIVE_BATCH_EVENT));
      } catch {
        /* ignore dispatch errors in restricted contexts */
      }
    }
    void queryClient.invalidateQueries({ queryKey: ["pipeline-batch", id] });
  }

  return { batchId, batch, remember };
}

export function batchStatusFor(
  batch: PipelineBatchView | undefined,
  ticker: string,
): string | null {
  const match = batch?.items?.find((item) => item.ticker === ticker);
  return match?.status ?? null;
}

/**
 * Pure progress percentage helper for a pipeline batch scan (`0..100`).
 * Returns `0` when `stock_count <= 0`, `100` when terminal (`!ACTIVE.has(status)`)
 * with `stock_count > 0`, and otherwise clamps processed progress with a `4%` active floor.
 */
export function computeBatchProgressPct(
  batch: Pick<
    PipelineBatchView,
    "stock_count" | "done_count" | "skipped_count" | "failed_count" | "status"
  >,
): number {
  const stockCount = Number.isFinite(batch.stock_count) ? batch.stock_count : 0;
  if (stockCount <= 0) return 0;
  const active = ACTIVE.has(batch.status);
  if (!active) return 100;
  const doneCount = Number.isFinite(batch.done_count) ? batch.done_count : 0;
  const skippedCount = Number.isFinite(batch.skipped_count) ? batch.skipped_count : 0;
  const failedCount = Number.isFinite(batch.failed_count) ? batch.failed_count : 0;
  const raw = Math.round(((doneCount + skippedCount + failedCount) / stockCount) * 100);
  return Math.max(active ? 4 : 0, Math.min(100, raw));
}

function collapseInlineText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Generates an institutional Markdown batch scan digest with status header,
 * progress counts, optional spend, signal-change digest bullets, and failure bullets.
 */
export function buildBatchProgressMarkdown(batch: PipelineBatchView): string {
  const done = batch.done_count + batch.skipped_count;
  const total = batch.stock_count;
  const countSuffix =
    batch.skipped_count > 0 ? ` (${batch.skipped_count} skipped)` : "";

  const lines: string[] = [
    `# MarketPulse Batch Scan Digest (${batch.status})`,
    "",
    `- **Progress:** ${done} / ${total} done${countSuffix} · ${batch.failed_count} failed`,
  ];

  if (batch.spend_usd != null) {
    lines.push(`- **Spend:** ${formatCostUsd(batch.spend_usd)}`);
  }

  if (batch.digest?.length) {
    lines.push("", "## Signal Changes", "");
    for (const change of batch.digest) {
      const ticker = collapseInlineText(change.ticker);
      const horizon = collapseInlineText(change.horizon);
      const kind = collapseInlineText(change.kind);
      const fromLabel = change.from?.trim() || "new";
      const toLabel = collapseInlineText(change.to);
      lines.push(`- **${ticker}** (${horizon}, ${kind}): ${fromLabel} → ${toLabel}`);
    }
  }

  if (batch.failures?.length) {
    lines.push("", "## Failures", "");
    for (const failure of batch.failures) {
      const ticker = collapseInlineText(failure.ticker);
      const reason = collapseInlineText(failure.error || "failed");
      lines.push(`- **${ticker}**: ${reason}`);
    }
  }

  return lines.join("\n");
}

export function BatchProgress({
  batch,
  onRetry,
}: {
  batch: PipelineBatchView;
  onRetry?: () => void;
}) {
  const [copiedDigest, setCopiedDigest] = useState(false);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);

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

  const items = batch.items ?? [];
  const running = items.filter((item) => item.status === "running");
  const queued = items.filter((item) => item.status === "queued").length;
  const done = batch.done_count + batch.skipped_count;
  const active = ACTIVE.has(batch.status);
  const eta =
    batch.eta_seconds == null
      ? null
      : `${Math.max(1, Math.ceil(batch.eta_seconds / 60))} min`;
  const progressPct = computeBatchProgressPct(batch);
  const canCopyDigest =
    done > 0 || batch.failed_count > 0 || (batch.digest?.length ?? 0) > 0;

  const progressTone: "gold" | "emerald" | "rose" = active
    ? "gold"
    : batch.failed_count === 0
      ? "emerald"
      : done === 0
        ? "rose"
        : "gold";

  const progressFillClass =
    progressTone === "emerald"
      ? "bg-emerald-600 dark:bg-emerald-500"
      : progressTone === "rose"
        ? "bg-rose-600 dark:bg-rose-500"
        : "bg-[var(--al-gold)]";

  async function handleCopyDigest() {
    const markdown = buildBatchProgressMarkdown(batch);
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedDigest(true);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = setTimeout(() => {
      copyResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedDigest(false);
      }
    }, 2000);
  }

  function handleRetry() {
    if (!onRetry) return;
    playDeskSound("tick");
    onRetry();
  }

  return (
    <section
      data-testid="batch-progress-card"
      className="min-w-0 max-w-full space-y-3 rounded-2xl border border-[var(--al-outline)] bg-white p-4 text-sm shadow-xs dark:bg-[#161e2e]"
      aria-live="polite"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {active ? (
            <Loader2
              className="size-4 shrink-0 animate-spin"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
          ) : progressTone === "rose" ? (
            <AlertCircle
              className="size-4 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden
            />
          ) : progressTone === "gold" ? (
            <AlertCircle
              className="size-4 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
          ) : (
            <CheckCircle2
              className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden
            />
          )}
          <p className="min-w-0 font-semibold tracking-tight text-foreground">
            {running.length
              ? `${running.length} stock${running.length === 1 ? "" : "s"} running at once`
              : active
                ? "Waiting for the next stocks to start"
                : `Scan ${batch.status}`}
            {active && eta ? ` · about ${eta} left` : ""}
            {batch.spend_usd != null ? ` · ${formatCostUsd(batch.spend_usd)}` : ""}
          </p>
        </div>

        {canCopyDigest || (onRetry && batch.failed_count > 0 && !active) ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
            {canCopyDigest ? (
              <button
                type="button"
                data-testid="batch-progress-copy-btn"
                onClick={() => void handleCopyDigest()}
                aria-label={
                  copiedDigest
                    ? "Copied batch scan digest"
                    : "Copy batch scan digest as Markdown"
                }
                title="Copy Digest (.md)"
                className={cn(
                  "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  copiedDigest
                    ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                    : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white",
                )}
              >
                {copiedDigest ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 shrink-0" aria-hidden />
                    <span>Copy Digest</span>
                  </>
                )}
              </button>
            ) : null}

            {onRetry && batch.failed_count > 0 && !active ? (
              <button
                type="button"
                data-testid="batch-retry-failed-btn"
                onClick={handleRetry}
                className="print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 transition-colors hover:border-rose-400 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50 dark:border-rose-800 dark:bg-[#2a1218] dark:text-rose-200 dark:hover:bg-[#3a1820]"
              >
                <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                <span>Retry failed</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="min-w-0 space-y-1.5">
        <div
          data-testid="batch-progress-bar"
          data-tone={progressTone}
          role="progressbar"
          aria-label="Batch scan progress"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        >
          <div
            data-testid="batch-progress-bar-fill"
            className={cn("h-full rounded-full transition-all duration-300", progressFillClass)}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <p style={{ color: "var(--al-on-surface-muted)" }}>
            {done} of {batch.stock_count} done
            {queued ? ` · ${queued} waiting` : ""}
            {batch.failed_count ? ` · ${batch.failed_count} failed` : ""}
          </p>
          <span
            className="font-mono font-semibold"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {progressPct}%
          </span>
        </div>
      </div>

      {running.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Running stocks">
          {running.map((item) => (
            <li key={item.ticker} className="min-w-0 max-w-full">
              <Link
                href={`/tickers?ticker=${encodeURIComponent(item.ticker)}`}
                data-testid={`batch-running-link-${item.ticker}`}
                className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fcf2d3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
              >
                <span
                  className="inline-block size-1.5 shrink-0 animate-pulse rounded-full bg-[var(--al-gold)]"
                  aria-hidden="true"
                />
                <span className="truncate">{item.ticker}</span>
                <span className="font-sans font-medium opacity-80">· running</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {batch.digest?.length ? (
        <div className="min-w-0 space-y-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-2.5 dark:bg-[#0f172a]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Signal Changes
          </p>
          <ul className="space-y-1 text-xs">
            {batch.digest.slice(0, 8).map((change) => (
              <li
                key={`${change.ticker}-${change.horizon}`}
                className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-700 dark:text-slate-200"
              >
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {change.kind}
                </span>
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(change.ticker)}`}
                  data-testid={`batch-digest-link-${change.ticker}`}
                  className="inline-flex items-center gap-0.5 rounded-sm font-mono font-semibold text-foreground transition-colors hover:text-[var(--al-gold)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                >
                  <span>{change.ticker}</span>
                  <ArrowUpRight className="size-3 shrink-0 opacity-70" aria-hidden />
                </Link>
                <span className="text-muted-foreground">{change.horizon}:</span>
                <span className="font-medium">
                  {change.from || "new"} → {change.to}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {batch.failures?.length ? (
        <div
          data-testid="batch-failures-list"
          className="min-w-0 space-y-1.5 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-900 dark:border-rose-900 dark:bg-[#2a1218] dark:text-rose-200"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-rose-700 dark:text-rose-300">
            Failures
          </p>
          <ul className="space-y-1 text-xs">
            {batch.failures.slice(0, 6).map((item) => (
              <li key={item.ticker} className="min-w-0 break-words">
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(item.ticker)}`}
                  className="font-mono font-semibold underline-offset-2 hover:underline"
                >
                  {item.ticker}
                </Link>
                <span>: {item.error || "failed"}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
