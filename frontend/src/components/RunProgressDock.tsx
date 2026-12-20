"use client";

/**
 * RunProgressDock — a persistent, global floating indicator that shows
 * active analyst pipeline runs from anywhere in the app.
 *
 * Appears instantaneously (0ms) via optimistic launch events from `run-dock-events`
 * the moment any Run / Batch button is pressed, fast-polls until real backend
 * pipeline_runs rows take over, and surfaces actionable failure details if runs fail.
 */

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, CheckCircle2, AlertCircle, Minus, ArrowRight, Settings2 } from "lucide-react";
import { fetchRuns } from "@/lib/api";
import type { PipelineRun, RunStatus, RunSummary } from "@/types/api";
import { cn } from "@/lib/utils";
import {
  runProgressPct,
  estimateRemainingSeconds,
  formatDuration,
} from "@/lib/pipeline-progress";
import { formatBatchSpend } from "@/lib/token-cost";
import {
  RUN_FAILED_EVENT,
  RUN_STARTED_EVENT,
  type RunProgressFailedDetail,
  type RunProgressStartDetail,
} from "@/lib/run-dock-events";

// The dock polls the lightweight list endpoint (RunSummary), but the
// pipeline-progress helpers reason over the richer PipelineRun shape. A
// RunSummary carries everything the elapsed-based ETA needs (status,
// current_node, started_at/created_at); node_executions is simply absent,
// which the helpers treat as "no completed stages yet".
function asPipelineRun(run: RunSummary): PipelineRun {
  return {
    run_id: run.run_id,
    ticker: run.ticker,
    sector_id: run.sector_id,
    agent_id: run.agent_id ?? null,
    agent_name: run.agent_name ?? null,
    status: run.status,
    current_node: run.current_node ?? null,
    error: run.error ?? null,
    created_at: run.created_at,
    started_at: run.started_at ?? null,
    finished_at: run.finished_at,
    signal_card_id: run.signal_card_id,
    node_executions: [],
  };
}

const RECENT_WINDOW_MS = 90_000;
const OPTIMISTIC_TTL_MS = 30_000;

interface OptimisticLaunch {
  token: string;
  tickers: string[];
  analystCount: number;
  startedAt: number;
}

function isRecentlyFinished(run: RunSummary, nowMs: number): boolean {
  if (run.status !== "completed" && run.status !== "failed") return false;
  const ts = run.finished_at ?? run.created_at;
  if (!ts) return false;
  const finished = new Date(ts).getTime();
  if (Number.isNaN(finished)) return false;
  return nowMs - finished < RECENT_WINDOW_MS;
}

function isProviderConfigError(errorText: string): boolean {
  return /deepseek|api key|api_key|provider|ollama|unauthorized|401|quota|rate.?limit|model/i.test(
    errorText,
  );
}

function summarizeRunError(errorText: string): string {
  const clean = errorText
    .replace(/^Analyst step stopped:\s*/i, "")
    .replace(/\.\s*The run ended here instead of sitting on this stage\. Start it again\.?/i, "")
    .replace(/\.+$/, "")
    .trim();
  return clean.length > 140 ? `${clean.slice(0, 137)}…` : clean;
}

export function RunProgressDock() {
  const [minimized, setMinimized] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [optimisticLaunches, setOptimisticLaunches] = useState<OptimisticLaunch[]>([]);
  const [stageStartedAt, setStageStartedAt] = useState<Record<string, { node: string; at: number }>>(
    {},
  );
  const fastPollUntilRef = useRef<number>(0);

  const runs = useQuery({
    queryKey: ["runs", "dock"],
    queryFn: () => fetchRuns({ page: 1, page_size: 48 }),
    retry: false,
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      const anyActive = items.some(
        (r) => r.status === "pending" || r.status === "running",
      );
      if (anyActive) return 2000;
      if (Date.now() < fastPollUntilRef.current) return 1000;
      return 12000;
    },
  });

  const refetchRuns = runs.refetch;

  // Listen for instant run-launch events so the dock appears on frame 1 (0ms)
  useEffect(() => {
    const timers: number[] = [];

    function onRunStarted(ev: Event) {
      const detail = (ev as CustomEvent<RunProgressStartDetail>).detail;
      if (!detail || !detail.tickers?.length) return;
      const startedAt = detail.startedAt || Date.now();
      fastPollUntilRef.current = startedAt + OPTIMISTIC_TTL_MS;
      setMinimized(false);
      setNow(Date.now());
      setOptimisticLaunches((prev) => [
        ...prev.filter((item) => startedAt - item.startedAt < OPTIMISTIC_TTL_MS),
        {
          token: detail.token,
          tickers: detail.tickers,
          analystCount: detail.analystCount,
          startedAt,
        },
      ]);
      // Pull real backend rows immediately and once more after async batch fanout commits
      void refetchRuns();
      timers.push(window.setTimeout(() => void refetchRuns(), 650));
      timers.push(window.setTimeout(() => void refetchRuns(), 1800));
    }

    function onRunFailed(ev: Event) {
      const detail = (ev as CustomEvent<RunProgressFailedDetail>).detail;
      if (!detail?.token) return;
      setOptimisticLaunches((prev) => prev.filter((item) => item.token !== detail.token));
    }

    window.addEventListener(RUN_STARTED_EVENT, onRunStarted);
    window.addEventListener(RUN_FAILED_EVENT, onRunFailed);
    return () => {
      window.removeEventListener(RUN_STARTED_EVENT, onRunStarted);
      window.removeEventListener(RUN_FAILED_EVENT, onRunFailed);
      for (const t of timers) window.clearTimeout(t);
    };
  }, [refetchRuns]);

  const items = useMemo(() => runs.data?.items ?? [], [runs.data]);

  const realActive = useMemo(
    () => items.filter((r) => r.status === "pending" || r.status === "running"),
    [items],
  );
  const recentlyDone = useMemo(
    () => items.filter((r) => isRecentlyFinished(r, now)),
    [items, now],
  );

  // Build synthetic pending rows only for optimistic tickers that do NOT yet have
  // a real backend active or newly-created finished row.
  const optimisticRuns = useMemo<RunSummary[]>(() => {
    if (optimisticLaunches.length === 0) return [];
    const activeTickers = new Set(realActive.map((r) => r.ticker.toUpperCase()));
    const out: RunSummary[] = [];
    const seenTicker = new Set<string>();

    for (const launch of optimisticLaunches) {
      if (now - launch.startedAt > OPTIMISTIC_TTL_MS) continue;
      for (const ticker of launch.tickers) {
        const sym = ticker.toUpperCase();
        if (sym === "BATCH") {
          if (realActive.length > 0) continue;
        } else if (activeTickers.has(sym)) {
          continue;
        }
        // If backend already completed/failed a run for this ticker since launch, drop placeholder
        const finishedSinceLaunch = recentlyDone.some((r) => {
          if (sym !== "BATCH" && r.ticker.toUpperCase() !== sym) return false;
          const ts = new Date(r.finished_at ?? r.created_at).getTime();
          return !Number.isNaN(ts) && ts >= launch.startedAt - 2000;
        });
        if (finishedSinceLaunch || seenTicker.has(sym)) continue;
        seenTicker.add(sym);

        const iso = new Date(launch.startedAt).toISOString();
        for (let i = 0; i < launch.analystCount; i += 1) {
          out.push({
            run_id: `__optimistic__:${launch.token}:${sym}:${i}`,
            ticker: sym,
            sector_id: "general",
            agent_id: null,
            agent_name: null,
            status: "pending",
            current_node: "starting",
            error: null,
            created_at: iso,
            started_at: iso,
            finished_at: null,
            signal_card_id: null,
          });
        }
      }
    }
    return out;
  }, [optimisticLaunches, realActive, recentlyDone, now]);

  const active = useMemo(
    () => [...realActive, ...optimisticRuns],
    [realActive, optimisticRuns],
  );

  const activeRef = useRef<RunSummary[]>([]);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // Tick so the "recently finished" window, optimistic TTL, stage timer,
  // and live ETA update smoothly between polls.
  useEffect(() => {
    if (recentlyDone.length === 0 && active.length === 0 && optimisticLaunches.length === 0) return;
    const syncStageTimestamps = (ts: number) => {
      const currentActive = activeRef.current;
      setStageStartedAt((prev) => {
        let changed = false;
        const next = { ...prev };
        const activeIds = new Set<string>();
        for (const run of currentActive) {
          activeIds.add(run.run_id);
          if (run.status === "running" && run.current_node) {
            const existing = prev[run.run_id];
            if (!existing || existing.node !== run.current_node) {
              next[run.run_id] = { node: run.current_node, at: ts };
              changed = true;
            }
          }
        }
        for (const key of Object.keys(next)) {
          if (!activeIds.has(key)) {
            delete next[key];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };
    const t = setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      syncStageTimestamps(ts);
      setOptimisticLaunches((prev) => {
        const kept = prev.filter((item) => ts - item.startedAt < OPTIMISTIC_TTL_MS);
        return kept.length === prev.length ? prev : kept;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [recentlyDone.length, active.length, optimisticLaunches.length]);

  const visible = useMemo<RunSummary[]>(() => {
    const map = new Map<string, RunSummary>();
    for (const r of active) map.set(r.run_id, r);
    for (const r of recentlyDone) map.set(r.run_id, r);
    return Array.from(map.values());
  }, [active, recentlyDone]);

  if (visible.length === 0) return null;

  const total = visible.length;
  const done = visible.filter((r) => r.status === "completed").length;
  const failed = visible.filter((r) => r.status === "failed").length;
  const running = active.length;
  const nowDate = new Date(now);
  const overallPct = Math.max(
    running > 0 ? 4 : 0,
    Math.round(
      visible.reduce((sum, r) => sum + runProgressPct(asPipelineRun(r)), 0) / total,
    ),
  );

  // Live ETA: the longest remaining time across the still-active runs, since
  // the batch is only "done" once the slowest run finishes.
  const remainingSeconds = active.reduce<number | null>((longest, r) => {
    const eta = estimateRemainingSeconds(asPipelineRun(r), nowDate);
    if (eta == null) return longest;
    return longest == null ? eta : Math.max(longest, eta);
  }, null);
  const etaLabel =
    running > 0
      ? optimisticRuns.length > 0 && realActive.length === 0
        ? "Starting…"
        : remainingSeconds != null
          ? `~${formatDuration(remainingSeconds)} left`
          : "Estimating finish"
      : null;
  const batchSpend = formatBatchSpend(visible);
  const costLabel = batchSpend.hasUsage ? `est. ${batchSpend.label}` : running > 0 ? "cost pending" : null;

  const firstFailureError =
    failed > 0
      ? visible.find((r) => r.status === "failed" && r.error?.trim())?.error?.trim() ?? null
      : null;
  const failureSummary = firstFailureError ? summarizeRunError(firstFailureError) : null;
  const showSettingsLink = Boolean(firstFailureError && isProviderConfigError(firstFailureError));

  function stageSeconds(run: RunSummary): number | null {
    if (run.status !== "running" || !run.current_node) return null;
    const seen = stageStartedAt[run.run_id];
    if (!seen || seen.node !== run.current_node) return 0;
    return Math.max(0, Math.floor((now - seen.at) / 1000));
  }

  const stocksRunning = new Set(active.map((run) => run.ticker)).size;
  const headline =
    stocksRunning > 1
      ? `${stocksRunning} stocks running at once`
      : running > 0
        ? `Analyzing — ${running} run${running === 1 ? "" : "s"} active`
        : failed > 0 && done === 0
          ? `${failed} run${failed === 1 ? "" : "s"} failed`
          : `${done} run${done === 1 ? "" : "s"} ready`;

  const statusTint: Record<RunStatus, string> = {
    pending: "var(--al-gold)",
    running: "var(--al-gold)",
    completed: "var(--al-bullish)",
    failed: "var(--al-bearish)",
  };

  // Collapsed state — a small floating ball that keeps the loading signal
  // visible without taking up screen space. Click it to restore the panel.
  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed bottom-4 left-4 z-50 grid size-12 place-items-center rounded-full border border-border bg-background/95 shadow-xl backdrop-blur transition hover:scale-105"
        aria-label={`${headline}${etaLabel ? ` · ${etaLabel}` : ""} — expand progress`}
        title={`${headline}${etaLabel ? ` · ${etaLabel}` : ""}`}
      >
        {running > 0 ? (
          <Loader2 className="size-5 animate-spin" style={{ color: "var(--al-gold)" }} aria-hidden />
        ) : failed > 0 && done === 0 ? (
          <AlertCircle className="size-5 text-[var(--al-bearish)]" aria-hidden />
        ) : (
          <CheckCircle2 className="size-5 text-[var(--al-bullish)]" aria-hidden />
        )}
        <span
          className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold text-white"
          style={{
            background:
              running > 0
                ? "var(--al-gold)"
                : failed > 0 && done === 0
                  ? "var(--al-bearish)"
                  : "var(--al-bullish)",
          }}
          aria-hidden
        >
          {running > 0 ? running : total}
        </span>
      </button>
    );
  }

  return (
    <div
      data-testid="run-progress-dock"
      className="fixed bottom-4 left-4 z-50 w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-background/95 shadow-xl backdrop-blur"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        {running > 0 ? (
          <Loader2 className="size-4 shrink-0 animate-spin" style={{ color: "var(--al-gold)" }} aria-hidden />
        ) : failed > 0 && done === 0 ? (
          <AlertCircle className="size-4 shrink-0 text-[var(--al-bearish)]" aria-hidden />
        ) : (
          <CheckCircle2 className="size-4 shrink-0 text-[var(--al-bullish)]" aria-hidden />
        )}
        <span className="text-xs font-semibold">{headline}</span>
        {etaLabel && (
          <span className="text-[10px] font-medium text-muted-foreground tabular-nums">
            {etaLabel}
          </span>
        )}
        {costLabel && (
          <span className="text-[10px] font-semibold tabular-nums" style={{ color: "var(--al-gold)" }}>
            {costLabel}
          </span>
        )}
        <button
          type="button"
          onClick={() => setMinimized(true)}
          className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted"
          aria-label="Minimize progress"
          title="Minimize"
        >
          <Minus className="size-3.5" aria-hidden />
        </button>
      </div>

      <div className="px-3 py-2">
        <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${overallPct}%`,
              background:
                failed > 0 && running === 0 && done === 0 ? "var(--al-bearish)" : "var(--al-gold)",
            }}
          />
        </div>

        <ul className="max-h-52 space-y-1 overflow-y-auto">
          {Array.from(
            visible.reduce((map, run) => {
              const rows = map.get(run.ticker) ?? [];
              rows.push(run);
              map.set(run.ticker, rows);
              return map;
            }, new Map<string, RunSummary[]>()),
          )
            .slice(0, 12)
            .map(([ticker, rows]) => {
              const activeRows = rows.filter((run) => run.status === "pending" || run.status === "running");
              const failedRows = rows.filter((run) => run.status === "failed");
              const current = activeRows[0] ?? rows[0];
              const onStage = current ? stageSeconds(current) : null;
              return (
                <li key={ticker} className="flex items-center gap-2 px-1 py-0.5 text-[11px]">
                  <span
                    className="inline-block size-1.5 shrink-0 rounded-full"
                    style={{ background: statusTint[current?.status ?? "running"] }}
                    aria-hidden
                  />
                  <span className="font-mono font-semibold">{ticker}</span>
                  <span className="truncate text-muted-foreground">
                    {activeRows.length
                      ? `${activeRows.length} analyst${activeRows.length === 1 ? "" : "s"}`
                      : failedRows.length
                        ? `${failedRows.length} failed`
                        : "ready"}
                    {current?.status === "pending" && current.current_node === "starting"
                      ? " · starting"
                      : current?.status === "running" && current.current_node
                        ? ` · ${current.current_node}`
                        : ""}
                    {onStage != null ? ` · ${formatDuration(onStage)}` : ""}
                  </span>
                </li>
              );
            })}
        </ul>

        {failureSummary && running === 0 ? (
          <div
            data-testid="run-dock-error-detail"
            className="mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] leading-4"
            style={{
              borderColor: "var(--al-red-border)",
              backgroundColor: "var(--al-red-bg)",
              color: "var(--al-red-fg)",
            }}
          >
            <p className="line-clamp-2">{failureSummary}</p>
            {showSettingsLink ? (
              <Link
                href="/settings"
                className="mt-1 inline-flex items-center gap-1 font-semibold underline underline-offset-2"
              >
                <Settings2 className="size-3" aria-hidden />
                Check Model Settings →
              </Link>
            ) : null}
          </div>
        ) : null}

        <Link
          href="/tickers"
          className={cn(
            "mt-2 inline-flex items-center gap-1 text-[11px] font-semibold hover:underline",
          )}
          style={{ color: "var(--al-gold)" }}
        >
          Open analysis board <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
