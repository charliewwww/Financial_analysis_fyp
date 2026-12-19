"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { fetchBatch, type PipelineBatchView } from "@/lib/api";
import { formatCostUsd } from "@/lib/token-cost";

export const ACTIVE_BATCH_KEY = "marketpulse-active-batch";

const ACTIVE = new Set(["queued", "running", "cancelling"]);

export function useActiveBatch() {
  const queryClient = useQueryClient();
  const [batchId, setBatchId] = useState<string | null>(null);

  useEffect(() => {
    try {
      setBatchId(sessionStorage.getItem(ACTIVE_BATCH_KEY));
    } catch {
      setBatchId(null);
    }
  }, []);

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
    try {
      sessionStorage.setItem(ACTIVE_BATCH_KEY, id);
    } catch {
      /* the panel still works for this page load */
    }
    setBatchId(id);
    void queryClient.invalidateQueries({ queryKey: ["pipeline-batch", id] });
  }

  return { batchId, batch, remember };
}

export function batchStatusFor(batch: PipelineBatchView | undefined, ticker: string): string | null {
  const match = batch?.items?.find((item) => item.ticker === ticker);
  return match?.status ?? null;
}

export function BatchProgress({
  batch,
  onRetry,
}: {
  batch: PipelineBatchView;
  onRetry?: () => void;
}) {
  const items = batch.items ?? [];
  const running = items.filter((item) => item.status === "running");
  const queued = items.filter((item) => item.status === "queued").length;
  const done = batch.done_count + batch.skipped_count;
  const active = ACTIVE.has(batch.status);
  const eta = batch.eta_seconds == null ? null : `${Math.max(1, Math.ceil(batch.eta_seconds / 60))} min`;
  return (
    <section className="space-y-2 rounded-xl border border-border px-3 py-3 text-sm" aria-live="polite">
      <p className="font-semibold">
        {running.length
          ? `${running.length} stock${running.length === 1 ? "" : "s"} running at once`
          : active
            ? "Waiting for the next stocks to start"
            : `Scan ${batch.status}`}
        {active && eta ? ` · about ${eta} left` : ""}
        {batch.spend_usd != null ? ` · ${formatCostUsd(batch.spend_usd)}` : ""}
      </p>
      {running.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {running.map((item) => (
            <li
              key={item.ticker}
              className="rounded-full border px-2 py-0.5 text-xs font-semibold"
              style={{ borderColor: "var(--al-gold)", color: "var(--al-gold)" }}
            >
              {item.ticker} · running
            </li>
          ))}
        </ul>
      ) : null}
      <p style={{ color: "var(--al-on-surface-muted)" }}>
        {done} of {batch.stock_count} done
        {queued ? ` · ${queued} waiting` : ""}
        {batch.failed_count ? ` · ${batch.failed_count} failed` : ""}
      </p>
      {batch.digest?.length ? (
        <ul className="space-y-1 text-xs">
          {batch.digest.slice(0, 8).map((change) => (
            <li key={`${change.ticker}-${change.horizon}`}>
              {change.kind} {change.ticker} {change.horizon}: {change.from || "new"} → {change.to}
            </li>
          ))}
        </ul>
      ) : null}
      {onRetry && batch.failed_count > 0 && !active ? (
        <button type="button" className="rounded-full border px-3 py-1 text-xs font-semibold" onClick={onRetry}>
          Retry failed
        </button>
      ) : null}
      {batch.failures?.length ? (
        <ul className="space-y-1 text-xs">
          {batch.failures.slice(0, 6).map((item) => (
            <li key={item.ticker}>
              {item.ticker}: {item.error || "failed"}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
