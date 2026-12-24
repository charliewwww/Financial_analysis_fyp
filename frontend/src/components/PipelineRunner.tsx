"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Loader2,
  Radio,
} from "lucide-react";

import { fetchRun, fetchSectors, sseStreamUrl, triggerRun } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import {
  PIPELINE_STAGES,
  buildPipelineStageStates,
  currentPipelineStage,
  currentStageLabel,
  elapsedRunSeconds,
  formatDuration,
  getPipelineStage,
  normalizePipelineNode,
  runProgressPct,
  runTimingLabel,
  type PipelineStageId,
} from "@/lib/pipeline-progress";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { formatLiveSpend } from "@/lib/token-cost";
import { cn } from "@/lib/utils";
import type {
  NodeExecution,
  PipelineRun,
  RunRequest,
  RunStatus,
  SSEEvent,
  SSEEventType,
} from "@/types/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  PipelineTopology,
  type NodeStatus,
  type TopologyNodeState,
} from "@/components/PipelineTopology";

export interface PipelineRunTraceInput {
  runId: string;
  ticker?: string | null;
  status: RunStatus;
  progressPct: number;
  stageStates: readonly TopologyNodeState[];
  durationsByNode?: Readonly<Record<string, number>>;
  spendLabel?: string | null;
  error?: string | null;
}

const STATUS_COLOR: Record<RunStatus, string> = {
  pending:
    "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300",
  running:
    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
  completed:
    "border-emerald-500/45 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200",
  failed:
    "border-rose-500/45 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200",
};

const NODE_STATUS_COLOR: Record<NodeStatus | "skipped", string> = {
  pending: "text-slate-500 dark:text-slate-400",
  running: "text-[#7c5a00] dark:text-[#f5d57a]",
  completed: "text-emerald-700 dark:text-emerald-300",
  failed: "text-rose-700 dark:text-rose-300",
  skipped: "text-slate-500 dark:text-slate-400",
};

function collapseInlineText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function escapeMarkdownCell(value: string): string {
  return collapseInlineText(value).replaceAll("|", "\\|");
}

function nodeDurationSeconds(node: NodeExecution): number | null {
  if (
    typeof node.duration_seconds === "number" &&
    Number.isFinite(node.duration_seconds) &&
    node.duration_seconds > 0
  ) {
    return node.duration_seconds;
  }
  if (!node.started_at || !node.finished_at) return null;
  const started = Date.parse(node.started_at);
  const finished = Date.parse(node.finished_at);
  if (!Number.isFinite(started) || !Number.isFinite(finished)) return null;
  const delta = (finished - started) / 1000;
  return Number.isFinite(delta) && delta > 0 ? delta : null;
}

/**
 * Extracts positive finite duration seconds keyed by canonical `PipelineStageId`
 * from explicit `node.duration_seconds` or `started_at` / `finished_at` deltas.
 */
export function extractNodeDurationsSeconds(
  nodes: readonly NodeExecution[],
): Record<string, number> {
  const durations: Record<string, number> = {};
  for (const node of nodes) {
    const stageId = normalizePipelineNode(node.node ?? node.node_name ?? null);
    if (!stageId) continue;
    const seconds = nodeDurationSeconds(node);
    if (seconds !== null) {
      durations[stageId] = seconds;
    }
  }
  return durations;
}

/**
 * Builds an institutional Markdown trace for a pipeline run, including metadata
 * bullets, a full `PIPELINE_STAGES` execution table, and an optional error quote.
 */
export function buildPipelineRunTraceMarkdown(
  input: PipelineRunTraceInput,
): string {
  const cleanTicker = input.ticker
    ? collapseInlineText(input.ticker).toUpperCase()
    : "";
  const cleanRunId = collapseInlineText(input.runId) || "unknown";
  const clampedPct = Number.isFinite(input.progressPct)
    ? Math.max(0, Math.min(100, Math.round(input.progressPct)))
    : 0;

  const heading = cleanTicker
    ? `# MarketPulse Pipeline Run Trace — ${cleanTicker}`
    : "# MarketPulse Pipeline Run Trace";

  const lines: string[] = [
    heading,
    "",
    `- **Run ID:** ${cleanRunId}`,
    `- **Status:** ${input.status} (${clampedPct}%)`,
  ];

  const cleanSpend = input.spendLabel ? collapseInlineText(input.spendLabel) : "";
  if (cleanSpend) {
    lines.push(`- **API Cost:** ${cleanSpend}`);
  }

  const statusByStage = new Map<string, NodeStatus>();
  for (const state of input.stageStates) {
    const canonical = normalizePipelineNode(state.node) ?? state.node;
    statusByStage.set(canonical, state.status);
  }

  lines.push("", "| Stage | Status | Duration |", "| --- | --- | --- |");

  for (const stage of PIPELINE_STAGES) {
    const status = statusByStage.get(stage.id) ?? "pending";
    const rawDuration = input.durationsByNode?.[stage.id];
    const durationLabel =
      typeof rawDuration === "number" &&
      Number.isFinite(rawDuration) &&
      rawDuration > 0
        ? formatDuration(rawDuration)
        : "—";
    lines.push(
      `| ${escapeMarkdownCell(stage.label)} | ${escapeMarkdownCell(status)} | ${escapeMarkdownCell(durationLabel)} |`,
    );
  }

  const cleanError = input.error ? collapseInlineText(input.error) : "";
  if (cleanError) {
    lines.push("", `> **Error:** ${cleanError}`);
  }

  return lines.join("\n");
}

interface TriggerFormProps {
  onRun: (runId: string) => void;
}

function TriggerForm({ onRun }: TriggerFormProps) {
  const [ticker, setTicker] = useState("NVDA");
  const [sectorId, setSectorId] = useState("ai_semiconductors");

  const sectors = useQuery({
    queryKey: ["sectors"],
    queryFn: fetchSectors,
    staleTime: 5 * 60 * 1000,
  });

  const mutation = useMutation({
    mutationFn: (body: RunRequest) => triggerRun(body),
    onSuccess: (data) => onRun(data.run_id),
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ticker.trim() || !sectorId.trim()) return;
    playDeskSound("tick");
    mutation.mutate({
      ticker: ticker.toUpperCase().trim(),
      sector_id: sectorId.trim(),
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid min-w-0 max-w-full gap-3 md:grid-cols-[minmax(120px,0.6fr)_minmax(220px,1fr)_auto] md:items-end"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <label
          htmlFor="pipeline-runner-ticker"
          className="text-xs font-medium text-muted-foreground"
        >
          Ticker
        </label>
        <input
          id="pipeline-runner-ticker"
          value={ticker}
          onChange={(e) => setTicker(e.target.value)}
          placeholder="NVDA"
          className="h-10 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-white px-3 font-mono text-sm uppercase text-foreground outline-none transition-colors focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)]/40 dark:bg-[#0f172a]"
          disabled={mutation.isPending}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <label
          htmlFor="pipeline-runner-sector"
          className="text-xs font-medium text-muted-foreground"
        >
          Sector context
        </label>
        <select
          id="pipeline-runner-sector"
          value={sectorId}
          onChange={(e) => setSectorId(e.target.value)}
          className="h-10 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-white px-3 text-sm text-foreground outline-none transition-colors focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)]/40 dark:bg-[#0f172a]"
          disabled={mutation.isPending || sectors.isLoading}
        >
          <option value="">
            {sectors.isLoading ? "Loading sectors..." : "Select a sector..."}
          </option>
          {sectors.data?.map((sector) => (
            <option key={sector.id} value={sector.id}>
              {sector.name}
            </option>
          ))}
        </select>
      </div>
      <Button
        type="submit"
        className="h-10 rounded-full px-5"
        disabled={mutation.isPending || !ticker.trim() || !sectorId.trim()}
      >
        {mutation.isPending ? (
          <Loader2 data-icon="inline-start" className="size-4 animate-spin" aria-hidden />
        ) : (
          <Activity data-icon="inline-start" className="size-4" aria-hidden />
        )}
        {mutation.isPending ? "Queuing" : "Run analysis"}
      </Button>
      {mutation.isError ? (
        <div
          role="alert"
          data-testid="pipeline-runner-trigger-error"
          className="md:col-span-3 min-w-0 max-w-full rounded-xl border border-rose-500/40 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200"
        >
          {mutation.error instanceof Error
            ? mutation.error.message
            : "Could not queue the run."}
        </div>
      ) : null}
    </form>
  );
}

interface StreamViewProps {
  runId: string;
}

function eventPayload(
  evt: SSEEvent | Record<string, unknown>,
): Record<string, unknown> {
  const data = "data" in evt ? evt.data : null;
  return data && typeof data === "object"
    ? (data as Record<string, unknown>)
    : (evt as Record<string, unknown>);
}

function stageStatesFromEvents(nodes: NodeExecution[]): TopologyNodeState[] {
  const byId = new Map<PipelineStageId, NodeStatus>();
  for (const node of nodes) {
    const stage = getPipelineStage(node.node ?? node.node_name ?? null);
    if (!stage) continue;
    byId.set(stage.id, node.status === "skipped" ? "completed" : node.status);
  }
  return PIPELINE_STAGES.map((stage) => ({
    node: stage.id,
    status: byId.get(stage.id) ?? "pending",
  }));
}

function progressFromEvents(nodes: NodeExecution[], status: RunStatus): number {
  if (status === "completed") return 100;
  if (!nodes.length) return status === "running" ? 5 : 0;
  const completed = nodes.filter(
    (node) => node.status === "completed" || node.status === "skipped",
  ).length;
  const running = nodes.some((node) => node.status === "running") ? 0.4 : 0;
  return Math.max(
    5,
    Math.min(99, Math.round(((completed + running) / PIPELINE_STAGES.length) * 100)),
  );
}

function formatNodeDuration(node: NodeExecution): string | null {
  const seconds = nodeDurationSeconds(node);
  return seconds === null ? null : formatDuration(seconds);
}

function RunMetric({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-2 truncate text-sm font-semibold tabular-nums text-foreground">
        {value}
      </div>
      <div className="mt-1 text-xs leading-4 text-muted-foreground">{detail}</div>
    </div>
  );
}

function StreamView({ runId }: StreamViewProps) {
  const [nodes, setNodes] = useState<NodeExecution[]>([]);
  const [terminalStatus, setTerminalStatus] = useState<RunStatus | null>(null);
  const [eventError, setEventError] = useState<string | null>(null);
  const [streamIssue, setStreamIssue] = useState<string | null>(null);
  const [copiedTrace, setCopiedTrace] = useState(false);
  const esRef = useRef<EventSource | null>(null);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const qc = useQueryClient();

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

  const { data: run } = useQuery<PipelineRun>({
    queryKey: ["run", runId],
    queryFn: () => fetchRun(runId),
    refetchInterval: (query) => {
      const status = (query.state.data as PipelineRun | undefined)?.status;
      return terminalStatus || status === "completed" || status === "failed"
        ? false
        : 3000;
    },
  });

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const url = sseStreamUrl(runId);
    const es = new EventSource(url, { withCredentials: true });
    esRef.current = es;

    const handleEvent = (e: MessageEvent) => {
      try {
        const evt = JSON.parse(e.data) as SSEEvent | Record<string, unknown>;
        const eventType = (("event" in evt && evt.event) || e.type) as SSEEventType;
        const payload = eventPayload(evt);

        if (eventType === "heartbeat") {
          setStreamIssue(null);
          return;
        }

        if (eventType === "node_started") {
          const node = typeof payload.node === "string" ? payload.node : "";
          const label =
            typeof payload.label === "string"
              ? payload.label
              : getPipelineStage(node)?.label ?? node;
          if (!node) return;
          setNodes((prev) => [
            ...prev.filter((item) => (item.node ?? item.node_name) !== node),
            {
              node,
              label,
              status: "running",
              started_at:
                typeof payload.started_at === "string"
                  ? payload.started_at
                  : new Date().toISOString(),
              finished_at: null,
              error: null,
            },
          ]);
          return;
        }

        if (eventType === "node_completed") {
          const node = typeof payload.node === "string" ? payload.node : "";
          if (!node) return;
          const payloadDuration =
            typeof payload.duration_seconds === "number" &&
            Number.isFinite(payload.duration_seconds)
              ? payload.duration_seconds
              : undefined;
          setNodes((prev) => {
            const exists = prev.some(
              (item) => (item.node ?? item.node_name) === node,
            );
            const next = prev.map((item) =>
              (item.node ?? item.node_name) === node
                ? {
                    ...item,
                    status: "completed" as const,
                    finished_at:
                      typeof payload.finished_at === "string"
                        ? payload.finished_at
                        : new Date().toISOString(),
                    duration_seconds: payloadDuration ?? item.duration_seconds,
                  }
                : item,
            );
            if (exists) return next;
            return [
              ...next,
              {
                node,
                label: getPipelineStage(node)?.label ?? node,
                status: "completed",
                started_at: null,
                finished_at:
                  typeof payload.finished_at === "string"
                    ? payload.finished_at
                    : new Date().toISOString(),
                duration_seconds: payloadDuration,
                error: null,
              },
            ];
          });
          return;
        }

        if (eventType === "pipeline_completed" || eventType === "pipeline_failed") {
          if (eventType === "pipeline_failed") {
            const message =
              typeof payload.message === "string"
                ? payload.message
                : typeof payload.error === "string"
                  ? payload.error
                  : "Pipeline failed";
            setEventError(message);
            setTerminalStatus("failed");
          } else {
            setTerminalStatus("completed");
          }
          qc.invalidateQueries({ queryKey: ["run", runId] });
          qc.invalidateQueries({ queryKey: ["signals"] });
          qc.invalidateQueries({ queryKey: ["reports"] });
          qc.invalidateQueries({ queryKey: ["runs"] });
          es.close();
        }
      } catch {
        setStreamIssue("Live event could not be parsed; polling status instead.");
      }
    };

    const eventNames = [
      "node_started",
      "node_completed",
      "pipeline_completed",
      "pipeline_failed",
      "heartbeat",
    ] as const;
    for (const name of eventNames) {
      es.addEventListener(name, handleEvent);
    }
    es.onopen = () => setStreamIssue(null);
    es.onmessage = handleEvent;
    es.onerror = () => {
      setStreamIssue("Live stream paused; polling run status every few seconds.");
      es.close();
    };

    return () => {
      for (const name of eventNames) {
        es.removeEventListener(name, handleEvent);
      }
      es.close();
    };
  }, [runId, qc]);

  const effectiveStatus: RunStatus =
    run?.status === "completed" || run?.status === "failed"
      ? run.status
      : terminalStatus ?? run?.status ?? "running";
  const effectiveError = eventError ?? run?.error ?? null;

  const effectiveRun = useMemo<PipelineRun | undefined>(
    () =>
      run
        ? {
            ...run,
            status: effectiveStatus,
            error: effectiveError,
          }
        : undefined,
    [run, effectiveStatus, effectiveError],
  );

  const stageStates = useMemo(
    () =>
      effectiveRun
        ? buildPipelineStageStates(effectiveRun)
        : stageStatesFromEvents(nodes),
    [effectiveRun, nodes],
  );

  const durationsByNode = useMemo(
    () =>
      extractNodeDurationsSeconds(
        run?.node_executions && run.node_executions.length > 0
          ? run.node_executions
          : nodes,
      ),
    [run, nodes],
  );

  const progressPct = effectiveRun
    ? runProgressPct(effectiveRun)
    : progressFromEvents(nodes, effectiveStatus);
  const activeStage = effectiveRun
    ? currentPipelineStage(effectiveRun)
    : getPipelineStage(nodes.find((node) => node.status === "running")?.node ?? null);
  const timing = effectiveRun
    ? runTimingLabel(effectiveRun)
    : nodes.length
      ? "Receiving live events"
      : "Connecting to worker";
  const elapsed = effectiveRun ? elapsedRunSeconds(effectiveRun) : null;
  const signalCardId = run?.signal_card_id;
  const spend = formatLiveSpend(run ?? {});
  const stageKey = run?.current_node ?? activeStage?.id ?? "";

  // Event-driven 1s stage timer (zero synchronous setState inside useEffect).
  const [stageClock, setStageClock] = useState<{
    stageKey: string;
    elapsedSeconds: number;
  }>({ stageKey: "", elapsedSeconds: 0 });

  useEffect(() => {
    if (effectiveStatus !== "running") return;
    const stageEnteredAt = Date.now();
    const timer = setInterval(() => {
      setStageClock({
        stageKey,
        elapsedSeconds: Math.max(0, Math.floor((Date.now() - stageEnteredAt) / 1000)),
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [effectiveStatus, stageKey]);

  const stageFor =
    effectiveStatus === "running" &&
    stageClock.stageKey === stageKey &&
    stageClock.elapsedSeconds > 0
      ? formatDuration(stageClock.elapsedSeconds)
      : null;

  // Fire opt-in completion cue once on clean transition to "completed" (ref-gated, zero setState).
  const prevStatusRef = useRef<RunStatus>(effectiveStatus);
  const completedCuePlayedRef = useRef<boolean>(effectiveStatus === "completed");

  useEffect(() => {
    const previous = prevStatusRef.current;
    prevStatusRef.current = effectiveStatus;
    if (
      effectiveStatus === "completed" &&
      previous !== "completed" &&
      !completedCuePlayedRef.current
    ) {
      completedCuePlayedRef.current = true;
      playDeskSound("complete");
    }
  }, [effectiveStatus]);

  async function handleCopyTrace() {
    const markdown = buildPipelineRunTraceMarkdown({
      runId,
      ticker: run?.ticker ?? null,
      status: effectiveStatus,
      progressPct,
      stageStates,
      durationsByNode,
      spendLabel: spend.hasUsage ? spend.label : null,
      error: effectiveError,
    });
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedTrace(true);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = setTimeout(() => {
      copyResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedTrace(false);
      }
    }, 2000);
  }

  const progressFillClass =
    effectiveStatus === "completed"
      ? "bg-emerald-600 dark:bg-emerald-500"
      : effectiveStatus === "failed"
        ? "bg-rose-600 dark:bg-rose-500"
        : "bg-[var(--al-gold)]";

  return (
    <div data-testid="pipeline-runner-stream" className="min-w-0 max-w-full space-y-5">
      <section className="min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white p-4 shadow-xs dark:bg-[#161e2e]">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                data-testid="pipeline-runner-status-badge"
                className={STATUS_COLOR[effectiveStatus]}
              >
                {effectiveStatus}
              </Badge>
              <Badge
                variant="outline"
                data-testid="pipeline-runner-stream-badge"
                className={streamIssue ? STATUS_COLOR.pending : STATUS_COLOR.running}
              >
                <Radio className="mr-1 size-3" aria-hidden />
                {streamIssue ? "polling fallback" : "live stream"}
              </Badge>
              {run?.ticker ? (
                <span
                  data-testid="pipeline-runner-ticker-pill"
                  className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-foreground dark:bg-[#0f172a]"
                >
                  {run.ticker}
                </span>
              ) : null}
            </div>
            <div className="mt-3 break-all font-mono text-xs text-muted-foreground">
              {runId}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="pipeline-runner-copy-trace-btn"
              onClick={() => void handleCopyTrace()}
              aria-label={
                copiedTrace
                  ? "Copied pipeline run trace"
                  : "Copy pipeline run trace as Markdown"
              }
              title="Copy Trace (.md)"
              className={cn(
                "print:hidden inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                copiedTrace
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                  : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white",
              )}
            >
              {copiedTrace ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden />
                  <span>Copy Trace</span>
                </>
              )}
            </button>
            {signalCardId ? (
              <Link
                href={`/signals/${signalCardId}`}
                data-testid="pipeline-runner-signal-card-link"
                className="inline-flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              >
                <FileText className="size-3.5 shrink-0" aria-hidden />
                Open signal card
              </Link>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid min-w-0 gap-3 md:grid-cols-4">
          <RunMetric
            label="Current stage"
            value={
              effectiveRun
                ? currentStageLabel(effectiveRun)
                : activeStage?.label ?? "Starting"
            }
            detail={
              stageFor
                ? `${activeStage?.description ?? "Working"} · ${stageFor} on this stage`
                : activeStage?.description ?? "Waiting for the first pipeline event"
            }
            icon={<Activity className="size-3.5 shrink-0" aria-hidden />}
          />
          <RunMetric
            label="Finish estimate"
            value={timing}
            detail={
              elapsed == null
                ? "Timer starts when the worker begins"
                : `${formatDuration(elapsed)} elapsed`
            }
            icon={<Clock className="size-3.5 shrink-0" aria-hidden />}
          />
          <RunMetric
            label="API cost"
            value={spend.label}
            detail={spend.detail}
            icon={<Activity className="size-3.5 shrink-0" aria-hidden />}
          />
          <RunMetric
            label="Progress"
            value={`${progressPct}%`}
            detail={activeStage?.output ?? "Pipeline handshake"}
            icon={
              effectiveStatus === "completed" ? (
                <CheckCircle2
                  className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden
                />
              ) : effectiveStatus === "failed" ? (
                <AlertCircle
                  className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
                  aria-hidden
                />
              ) : (
                <Loader2
                  className="size-3.5 shrink-0 animate-spin text-[var(--al-gold)]"
                  aria-hidden
                />
              )
            }
          />
        </div>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-500",
              progressFillClass,
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </section>

      {streamIssue ? (
        <div
          data-testid="pipeline-runner-stream-issue"
          className="flex min-w-0 max-w-full items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-[#2a2110] dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{streamIssue}</span>
        </div>
      ) : null}

      {effectiveError ? (
        <div
          role="alert"
          data-testid="pipeline-runner-run-error"
          className="flex min-w-0 max-w-full items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200"
        >
          <AlertCircle
            className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-300"
            aria-hidden
          />
          <span className="min-w-0 break-words">{effectiveError}</span>
        </div>
      ) : null}

      <section className="min-w-0 max-w-full space-y-3">
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pipeline topology
            </div>
            <h3 className="text-base font-semibold text-foreground">
              LangGraph execution path
            </h3>
          </div>
          <span className="text-xs text-muted-foreground">
            7 stages from evidence intake to report packaging
          </span>
        </div>
        <PipelineTopology states={stageStates} durationsByNode={durationsByNode} />
      </section>

      <section className="grid min-w-0 max-w-full gap-3 lg:grid-cols-[1fr_0.8fr]">
        <div className="min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white p-4 shadow-xs dark:bg-[#161e2e]">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Stage ledger
          </div>
          <div className="mt-3 space-y-2">
            {PIPELINE_STAGES.map((stage) => {
              const status =
                stageStates.find((item) => item.node === stage.id)?.status ??
                "pending";
              const rawDuration = durationsByNode[stage.id];
              const formattedStageDuration =
                typeof rawDuration === "number" &&
                Number.isFinite(rawDuration) &&
                rawDuration > 0
                  ? formatDuration(rawDuration)
                  : null;
              return (
                <div
                  key={stage.id}
                  className="flex min-w-0 max-w-full items-start justify-between gap-3 rounded-xl border border-[var(--al-outline)]/60 bg-slate-50 px-3 py-2 text-sm dark:bg-[#0f172a]"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-foreground">{stage.label}</div>
                    <div className="text-xs leading-4 text-muted-foreground">
                      {stage.output}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {formattedStageDuration ? (
                      <span className="font-mono text-xs tabular-nums text-muted-foreground">
                        {formattedStageDuration}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        "shrink-0 text-xs font-semibold",
                        NODE_STATUS_COLOR[status],
                      )}
                    >
                      {status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white p-4 shadow-xs dark:bg-[#161e2e]">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Live events
          </div>
          <div className="mt-3 space-y-2">
            {nodes.length ? (
              nodes
                .slice(-7)
                .reverse()
                .map((node, index) => {
                  const nodeId = node.node ?? node.node_name ?? "unknown";
                  const stage = getPipelineStage(nodeId);
                  const durationLabel = formatNodeDuration(node);
                  return (
                    <div
                      key={`${nodeId}-${node.status}-${index}`}
                      className="flex min-w-0 max-w-full items-center gap-3 rounded-xl border border-[var(--al-outline)]/60 bg-slate-50 px-3 py-2 text-sm dark:bg-[#0f172a]"
                    >
                      <span
                        className={cn(
                          "h-2.5 w-2.5 shrink-0 rounded-full",
                          node.status === "completed"
                            ? "bg-emerald-500"
                            : node.status === "failed"
                              ? "bg-rose-500"
                              : "bg-[var(--al-gold)]",
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-foreground">
                          {stage?.label ?? node.label ?? nodeId}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {node.status}
                        </div>
                      </div>
                      {durationLabel ? (
                        <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                          {durationLabel}
                        </span>
                      ) : null}
                    </div>
                  );
                })
            ) : (
              <div className="rounded-xl border border-[var(--al-outline)]/60 bg-slate-50 px-3 py-4 text-sm text-muted-foreground dark:bg-[#0f172a]">
                Waiting for the worker to emit its first node event.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export function PipelineRunner() {
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);

  function handleRun(runId: string) {
    setActiveRunId(runId);
    setHistory((items) =>
      [runId, ...items.filter((item) => item !== runId)].slice(0, 8),
    );
  }

  function handleSelectHistoryRun(runId: string) {
    playDeskSound("tick");
    setActiveRunId(runId);
  }

  const otherRuns = history.filter((id) => id !== activeRunId);

  return (
    <div
      data-testid="pipeline-runner"
      className="min-w-0 max-w-full space-y-6"
    >
      <Card className="min-w-0 max-w-full border border-[var(--al-outline)] bg-white shadow-xs ring-0 dark:bg-[#161e2e]">
        <CardHeader>
          <CardTitle>Run analysis pipeline</CardTitle>
          <CardDescription>
            Start a ticker run and watch the evidence, reasoning, validation, and report packaging stages move in real time.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TriggerForm onRun={handleRun} />
        </CardContent>
      </Card>

      {activeRunId ? (
        <Card className="min-w-0 max-w-full border border-[var(--al-outline)] bg-white shadow-xs ring-0 dark:bg-[#161e2e]">
          <CardHeader>
            <CardTitle>Analysis progress</CardTitle>
            <CardDescription>
              Live SSE events are shown first; the polling endpoint keeps the run readable if the stream drops.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StreamView key={activeRunId} runId={activeRunId} />
          </CardContent>
        </Card>
      ) : null}

      {otherRuns.length > 0 ? (
        <section
          data-testid="pipeline-runner-session-runs"
          className="min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white p-4 shadow-xs dark:bg-[#161e2e]"
        >
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Session runs
          </div>
          <div className="mt-3 flex min-w-0 flex-wrap gap-2">
            {otherRuns.map((id) => (
              <button
                key={id}
                type="button"
                data-testid={`pipeline-runner-session-run-${id}`}
                onClick={() => handleSelectHistoryRun(id)}
                className="cursor-pointer rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 font-mono text-xs font-medium text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white"
              >
                {id.slice(0, 8)}
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default PipelineRunner;
