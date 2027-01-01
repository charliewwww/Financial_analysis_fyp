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
  RefreshCw,
  RotateCcw,
} from "lucide-react";

import * as api from "@/lib/api";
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
  PipelineHealthResponse,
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

export interface ClientPipelineErrorDiagnosis {
  label: string;
  hint: string;
}

export interface TriggerErrorRecovery {
  classified: boolean;
  label: string;
  hint: string;
  message: string;
}

export interface TriggerErrorHealthContext {
  ok?: boolean;
  ready?: boolean;
  hint?: string | null;
}

const DEFAULT_OFFLINE_HINT = "Start Ollama or switch provider in Settings.";
const RUNNER_TICKER_PATTERN = /^[A-Z0-9][A-Z0-9.-]{0,14}$/;
const RAW_STACK_OR_HTTP_JARGON_RE =
  /(?:traceback\s*\(|^\s*at\s+\S+\s*\(|winerror\s*\d+|econnrefused|httpx\.|http\s*[45]\d\d\b|status\s*code\s*[45]\d\d\b|\{"detail":)/im;
const GENERIC_TRIGGER_ERROR_RE =
  /^(?:could\s+not\s+queue(?:\s+the)?\s+run\.?|the\s+server\s+hit\s+a\s+problem|internal\s+server\s+error|request\s+failed(?:\s*\(\d+\))?\.?|something\s+went\s+wrong\.?|unknown\s+error\.?|unexpected\s+error\.?|an\s+error\s+occurred\.?|run\s+failed\.?|failed\s+to\s+queue(?:\s+the)?\s+run\.?)/i;

export function normalizeRunnerTicker(raw: string): string {
  const compact = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!compact) return "";

  const hkSuffixMatch = compact.match(/^(\d{1,5})\.HK$/);
  if (hkSuffixMatch) {
    const num = Number.parseInt(hkSuffixMatch[1], 10);
    if (Number.isFinite(num) && num > 0 && num <= 99999) {
      const code = num > 9999 ? String(num) : String(num).padStart(4, "0");
      return `${code}.HK`;
    }
    return compact;
  }

  const bareHkMatch = compact.match(/^(\d{1,4}|0\d{4})$/);
  if (bareHkMatch) {
    const num = Number.parseInt(bareHkMatch[1], 10);
    if (Number.isFinite(num) && num > 0) {
      return `${String(num).padStart(4, "0")}.HK`;
    }
    return compact;
  }

  return compact;
}

export function isValidRunnerTicker(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  const clean = normalizeRunnerTicker(trimmed);
  return clean.length > 0 && RUNNER_TICKER_PATTERN.test(clean);
}

function hasApiExport(name: keyof typeof api): boolean {
  return typeof api[name] === "function";
}

/**
 * Classifies a raw pipeline failure message into a concise 1-line diagnosis
 * label and actionable recovery hint mirroring backend failure buckets.
 */
export function classifyClientPipelineError(
  message: string | null | undefined,
): ClientPipelineErrorDiagnosis {
  const raw = typeof message === "string" ? message.trim() : "";
  if (!raw) {
    return {
      label: "Run failed",
      hint: "Retry or check Engine Health in Settings.",
    };
  }

  if (
    /(?:\b429\b|rate[\s-]*limit|too\s+many\s+requests|quota|key\s+limit\s+exceeded|overloaded)/i.test(
      raw,
    )
  ) {
    return {
      label: "Rate limit",
      hint: "Wait 30s or switch to a free/local model.",
    };
  }

  if (
    /(?:\b401\b|\b403\b|api[\s_-]*key|unauthorized|unauthenticated|authentication|forbidden|invalid[\s_-]*key)/i.test(
      raw,
    )
  ) {
    return {
      label: "Invalid API key",
      hint: "Verify your key in Settings.",
    };
  }

  if (
    /(?:provider\s*offline|engine\s*offline|winerror\s*10061|econnrefused|econnreset|connection\s*(?:refused|reset|aborted|closed|error)|connecterror|\b502\b|\b503\b|bad\s+gateway|service\s+unavailable|not\s+reachable|couldn'?t\s+reach|cannot\s+connect|failed\s+to\s+fetch|network\s*error|load\s+failed|llm[\s_-]*health|ollama|unreachable|\boffline\b)/i.test(
      raw,
    )
  ) {
    return {
      label: "Engine offline",
      hint: DEFAULT_OFFLINE_HINT,
    };
  }

  if (/(?:timed?\s*out|timeout|deadline\s*exceeded|took\s+too\s+long|\b504\b)/i.test(raw)) {
    return {
      label: "Timeout",
      hint: "Retry or pick a faster model.",
    };
  }

  if (/\b(?:connection|preflight)\b/i.test(raw)) {
    return {
      label: "Engine offline",
      hint: DEFAULT_OFFLINE_HINT,
    };
  }

  return {
    label: "Run failed",
    hint: "Retry or check Engine Health in Settings.",
  };
}

/**
 * Classifies a run-trigger mutation error (including typed `ApiError` status
 * codes, proxy/network offline signals, and optional engine health preflight
 * context) into a crisp recovery banner without surfacing raw HTTP/stack jargon.
 */
export function diagnoseTriggerError(
  err: unknown,
  health?: TriggerErrorHealthContext | null,
): TriggerErrorRecovery {
  const rawMessage =
    err instanceof Error
      ? err.message.trim()
      : typeof err === "string"
        ? err.trim()
        : err &&
            typeof err === "object" &&
            "message" in err &&
            typeof err.message === "string"
          ? err.message.trim()
          : "";
  const rawDetail =
    err &&
    typeof err === "object" &&
    "detail" in err &&
    typeof err.detail === "string"
      ? err.detail.trim()
      : "";
  const raw = rawMessage || rawDetail;
  const combinedSignal =
    rawMessage && rawDetail && rawMessage !== rawDetail
      ? `${rawMessage} ${rawDetail}`
      : raw;
  const status =
    err && typeof err === "object" && "status" in err && typeof err.status === "number"
      ? err.status
      : null;
  const healthOffline = Boolean(
    health && (health.ok === false || health.ready === false),
  );
  const customHealthHint =
    typeof health?.hint === "string" ? health.hint.trim() : "";
  const offlineHint =
    healthOffline && customHealthHint ? customHealthHint : DEFAULT_OFFLINE_HINT;

  const byMessage = classifyClientPipelineError(combinedSignal);
  if (byMessage.label !== "Run failed") {
    const resolvedHint =
      byMessage.label === "Engine offline" ? offlineHint : byMessage.hint;
    return {
      classified: true,
      label: byMessage.label,
      hint: resolvedHint,
      message: `${byMessage.label} · ${resolvedHint}`,
    };
  }

  if (status === 502 || status === 503) {
    return {
      classified: true,
      label: "Engine offline",
      hint: offlineHint,
      message: `Engine offline · ${offlineHint}`,
    };
  }

  if (status === 401 || status === 403) {
    return {
      classified: true,
      label: "Invalid API key",
      hint: "Verify your key in Settings.",
      message: "Invalid API key · Verify your key in Settings.",
    };
  }

  if (status === 429) {
    return {
      classified: true,
      label: "Rate limit",
      hint: "Wait 30s or switch to a free/local model.",
      message: "Rate limit · Wait 30s or switch to a free/local model.",
    };
  }

  if (status === 504) {
    return {
      classified: true,
      label: "Timeout",
      hint: "Retry or pick a faster model.",
      message: "Timeout · Retry or pick a faster model.",
    };
  }

  const safeFallback =
    raw && !RAW_STACK_OR_HTTP_JARGON_RE.test(raw)
      ? raw
      : "Could not queue the run.";

  const isGenericOrUnclassified =
    safeFallback === "Could not queue the run." ||
    status === 0 ||
    (status !== null && status >= 500) ||
    GENERIC_TRIGGER_ERROR_RE.test(raw);

  if (healthOffline && isGenericOrUnclassified) {
    return {
      classified: true,
      label: "Engine offline",
      hint: offlineHint,
      message: `Engine offline · ${offlineHint}`,
    };
  }

  return {
    classified: false,
    label: "Run failed",
    hint: "Retry or check Engine Health in Settings.",
    message: safeFallback,
  };
}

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
    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200",
  failed:
    "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200",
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
  const [checkingHealth, setCheckingHealth] = useState(false);
  const isMountedRef = useRef(true);
  const qc = useQueryClient();

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const hasHealthFetcher = hasApiExport("fetchPipelineHealth");

  const healthQuery = useQuery<PipelineHealthResponse | null>({
    queryKey: ["pipeline-health"],
    enabled: hasHealthFetcher,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      if (typeof api.fetchPipelineHealth !== "function") return null;
      try {
        const res = await api.fetchPipelineHealth(false);
        return res ?? null;
      } catch {
        return null;
      }
    },
  });

  const sectors = useQuery({
    queryKey: ["sectors"],
    queryFn: () => api.fetchSectors(),
    staleTime: 5 * 60 * 1000,
  });

  const mutation = useMutation({
    mutationFn: (body: RunRequest) => api.triggerRun(body),
    onSuccess: (data) => onRun(data.run_id),
  });

  async function handleRefreshHealth() {
    if (checkingHealth || typeof api.fetchPipelineHealth !== "function") return;
    playDeskSound("tick");
    setCheckingHealth(true);
    try {
      const fresh = await api.fetchPipelineHealth(true);
      if (isMountedRef.current && fresh != null) {
        qc.setQueryData(["pipeline-health"], fresh);
      }
    } catch {
      // Keep prior health snapshot without surfacing noisy errors.
    } finally {
      if (isMountedRef.current) {
        setCheckingHealth(false);
      }
    }
  }

  const rawTrimmedTicker = ticker.trim();
  const rawUpperTicker = rawTrimmedTicker.toUpperCase();
  const normalizedTicker = normalizeRunnerTicker(ticker);
  const tickerInvalid =
    rawTrimmedTicker.length > 0 && !isValidRunnerTicker(ticker);
  const showCanonicalChip =
    !tickerInvalid &&
    normalizedTicker.length > 0 &&
    normalizedTicker !== rawUpperTicker;
  const canSubmit =
    !mutation.isPending &&
    !tickerInvalid &&
    Boolean(normalizedTicker) &&
    Boolean(sectorId.trim());

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    playDeskSound("tick");
    mutation.mutate({
      ticker: normalizedTicker,
      sector_id: sectorId.trim(),
    });
  }

  const health = healthQuery.data ?? null;
  const healthModel = health?.model?.trim() ?? "";
  const healthHint = health?.hint?.trim() ?? "";
  const triggerRecovery = useMemo(
    () => (mutation.isError ? diagnoseTriggerError(mutation.error, health) : null),
    [mutation.isError, mutation.error, health],
  );

  return (
    <div className="min-w-0 max-w-full space-y-3">
      {health ? (
        <div
          data-testid="pipeline-runner-health-bar"
          data-engine-ok={health.ok ? "true" : "false"}
          className={cn(
            "al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs",
            health.ok
              ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200"
              : "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200",
          )}
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                health.ok ? "bg-emerald-500" : "bg-rose-500",
              )}
              aria-hidden
            />
            <span className="shrink-0 font-semibold">
              {health.ok ? "Engine Ready" : "Engine Offline"}
            </span>
            {health.ok && healthModel ? (
              <span
                data-testid="pipeline-runner-health-model"
                className="inline-flex min-w-0 max-w-full truncate rounded-full border border-emerald-300 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800 dark:border-emerald-700 dark:bg-[#0b1f1a] dark:text-emerald-200"
              >
                {healthModel}
              </span>
            ) : null}
            {!health.ok && healthHint ? (
              <span className="min-w-0 break-words text-rose-800 dark:text-rose-200">
                {healthHint}
              </span>
            ) : null}
            {!health.ok ? (
              <Link
                href="/settings"
                data-testid="pipeline-runner-health-settings"
                className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                Settings →
              </Link>
            ) : null}
          </div>

          <button
            type="button"
            data-testid="pipeline-runner-health-refresh"
            aria-label="Recheck engine health"
            title="Recheck engine health"
            disabled={checkingHealth}
            onClick={() => void handleRefreshHealth()}
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--al-outline)] bg-white text-slate-600 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:text-white"
          >
            <RefreshCw
              className={cn("size-3.5", checkingHealth && "animate-spin")}
              aria-hidden
            />
          </button>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="grid min-w-0 max-w-full gap-3 md:grid-cols-[minmax(120px,0.6fr)_minmax(220px,1fr)_auto] md:items-end"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 max-w-full items-center justify-between gap-2">
            <label
              htmlFor="pipeline-runner-ticker"
              className="text-xs font-medium text-muted-foreground"
            >
              Ticker
            </label>
            {showCanonicalChip ? (
              <span
                id="pipeline-runner-canonical-ticker"
                data-testid="runner-canonical-ticker-chip"
                className="inline-flex max-w-full shrink-0 items-center truncate rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                → {normalizedTicker}
              </span>
            ) : null}
          </div>
          <input
            id="pipeline-runner-ticker"
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            placeholder="NVDA or 0700.HK"
            aria-invalid={tickerInvalid}
            aria-describedby={
              tickerInvalid
                ? "pipeline-runner-ticker-error"
                : showCanonicalChip
                  ? "pipeline-runner-canonical-ticker"
                  : undefined
            }
            className={cn(
              "h-10 w-full min-w-0 rounded-lg border bg-white px-3 font-mono text-sm uppercase text-foreground outline-none transition-colors focus:ring-2 dark:bg-[#0f172a]",
              tickerInvalid
                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-300 dark:border-rose-700 dark:focus:ring-rose-800"
                : "border-[var(--al-outline)] focus:border-[var(--al-gold)] focus:ring-[var(--al-gold)]",
            )}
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
            className="h-10 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-white px-3 text-sm text-foreground outline-none transition-colors focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)] dark:bg-[#0f172a]"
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
          className="h-10 max-w-full rounded-full px-5"
          disabled={!canSubmit}
        >
          {mutation.isPending ? (
            <Loader2 data-icon="inline-start" className="size-4 animate-spin" aria-hidden />
          ) : (
            <Activity data-icon="inline-start" className="size-4" aria-hidden />
          )}
          {mutation.isPending ? "Queuing" : "Run analysis"}
        </Button>
        {tickerInvalid ? (
          <div
            id="pipeline-runner-ticker-error"
            role="alert"
            data-testid="pipeline-runner-ticker-error"
            className="md:col-span-3 flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200"
          >
            <AlertCircle className="size-3.5 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden />
            <span className="min-w-0 break-words">
              Use a valid US or HKEX symbol (e.g., NVDA or 0700.HK).
            </span>
          </div>
        ) : null}
        {mutation.isPending ? (
          <div
            role="status"
            aria-live="polite"
            data-testid="pipeline-runner-optimistic-status"
            className="md:col-span-3 flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-2 text-xs font-medium text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
          >
            <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
            <span className="min-w-0 break-words">
              Queuing {normalizedTicker} — checking engine readiness…
            </span>
          </div>
        ) : null}
        {triggerRecovery ? (
          <div
            role="alert"
            data-testid="pipeline-runner-trigger-error"
            className="md:col-span-3 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <AlertCircle
                className="size-3.5 shrink-0 text-rose-600 dark:text-rose-300"
                aria-hidden
              />
              {triggerRecovery.classified ? (
                <>
                  <span className="shrink-0 font-semibold">
                    {triggerRecovery.label}
                  </span>
                  <span aria-hidden>·</span>
                  <span className="min-w-0 break-words">
                    {triggerRecovery.hint}
                  </span>
                </>
              ) : (
                <span className="min-w-0 break-words">
                  {triggerRecovery.message}
                </span>
              )}
            </div>
            <Link
              href="/settings"
              data-testid="pipeline-runner-trigger-error-settings"
              className="al-print-hide print:hidden inline-flex h-7 max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-rose-300 bg-white px-2.5 text-xs font-semibold text-rose-900 transition-colors hover:border-[var(--al-gold)] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-rose-700 dark:bg-[#161e2e] dark:text-rose-100 dark:hover:border-[var(--al-gold)] dark:hover:text-[#f5d57a]"
            >
              Settings →
            </Link>
          </div>
        ) : null}
      </form>
    </div>
  );
}

interface StreamViewProps {
  runId: string;
  onRetryRun?: (nextRunId: string) => void;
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

function StreamView({ runId, onRetryRun }: StreamViewProps) {
  const [nodes, setNodes] = useState<NodeExecution[]>([]);
  const [terminalStatus, setTerminalStatus] = useState<RunStatus | null>(null);
  const [eventError, setEventError] = useState<string | null>(null);
  const [streamIssue, setStreamIssue] = useState<string | null>(null);
  const [copiedTrace, setCopiedTrace] = useState(false);
  const [retryingRun, setRetryingRun] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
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
    queryFn: () => api.fetchRun(runId),
    refetchInterval: (query) => {
      const status = (query.state.data as PipelineRun | undefined)?.status;
      return terminalStatus || status === "completed" || status === "failed"
        ? false
        : 3000;
    },
  });

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const url = api.sseStreamUrl(runId);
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
        setStreamIssue("Event parse error; polling run status.");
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
      setStreamIssue("Stream paused — polling run status.");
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

  const errorDiagnosis = useMemo(
    () => classifyClientPipelineError(effectiveError),
    [effectiveError],
  );

  async function handleRetryRun() {
    if (retryingRun) return;
    if (typeof api.retryFailedPipelineRuns !== "function") {
      setRetryError("Retry is unavailable right now.");
      return;
    }
    setRetryingRun(true);
    setRetryError(null);
    try {
      const res = await api.retryFailedPipelineRuns({ run_ids: [runId] });
      if (!isMountedRef.current) return;
      const nextRunId = res?.runs?.[0]?.run_id;
      if (nextRunId) {
        playDeskSound("tick");
        void qc.invalidateQueries({ queryKey: ["runs"] });
        void qc.invalidateQueries({ queryKey: ["pipeline-trust"] });
        onRetryRun?.(nextRunId);
      } else {
        setRetryError("No replacement run queued. Check Settings.");
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      const detail =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : "Could not retry this run.";
      setRetryError(detail);
    } finally {
      if (isMountedRef.current) {
        setRetryingRun(false);
      }
    }
  }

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

          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2">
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
                "al-print-hide print:hidden inline-flex h-9 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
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
                className="inline-flex h-9 max-w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                <FileText className="size-3.5 shrink-0" aria-hidden />
                Open signal card
              </Link>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid min-w-0 max-w-full gap-3 md:grid-cols-4">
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
                : activeStage?.description ?? "Awaiting first stage"
            }
            icon={<Activity className="size-3.5 shrink-0" aria-hidden />}
          />
          <RunMetric
            label="Finish estimate"
            value={timing}
            detail={
              elapsed == null
                ? "Starts when worker begins"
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
          className="flex min-w-0 max-w-full items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-[#2a2110] dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{streamIssue}</span>
        </div>
      ) : null}

      {effectiveStatus === "failed" ? (
        <div className="min-w-0 max-w-full space-y-2">
          <div
            data-testid="pipeline-runner-error-banner"
            className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200"
          >
            <div
              data-testid="pipeline-runner-error-hint"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5"
            >
              <AlertCircle
                className="size-3.5 shrink-0 text-rose-600 dark:text-rose-300"
                aria-hidden
              />
              <span className="shrink-0 font-semibold">{errorDiagnosis.label}</span>
              <span aria-hidden>·</span>
              <span className="min-w-0 break-words">{errorDiagnosis.hint}</span>
            </div>
            <div className="al-print-hide print:hidden flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2">
              <Link
                href="/settings"
                data-testid="pipeline-runner-error-settings"
                className="inline-flex h-8 max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-900 transition-colors hover:border-[var(--al-gold)] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-rose-700 dark:bg-[#161e2e] dark:text-rose-100 dark:hover:border-[var(--al-gold)] dark:hover:text-[#f5d57a]"
              >
                Settings →
              </Link>
              <button
                type="button"
                data-testid="pipeline-runner-retry-btn"
                disabled={retryingRun}
                onClick={() => void handleRetryRun()}
                className="al-print-hide print:hidden inline-flex h-8 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2cc] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
              >
                {retryingRun ? (
                  <>
                    <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
                    <span>Retrying…</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                    <span>Retry Run</span>
                  </>
                )}
              </button>
            </div>
          </div>
          {retryError ? (
            <div
              role="alert"
              data-testid="pipeline-runner-retry-error"
              className="al-print-hide print:hidden flex min-w-0 max-w-full items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200"
            >
              <AlertCircle
                className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-300"
                aria-hidden
              />
              <span className="min-w-0 break-words">{retryError}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {effectiveError ? (
        <div
          role="alert"
          data-testid="pipeline-runner-run-error"
          className="flex min-w-0 max-w-full items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200"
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
            7 stages: intake to report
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
                  className="flex min-w-0 max-w-full items-start justify-between gap-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 text-sm dark:bg-[#0f172a]"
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
                      className="flex min-w-0 max-w-full items-center gap-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 text-sm dark:bg-[#0f172a]"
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
              <div className="min-w-0 max-w-full break-words rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-4 text-sm text-muted-foreground dark:bg-[#0f172a]">
                Waiting for first node event.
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
            Queue a ticker run and stream stages live.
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
              Live stage stream with automatic polling fallback.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StreamView key={activeRunId} runId={activeRunId} onRetryRun={handleRun} />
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
          <div className="mt-3 flex min-w-0 max-w-full flex-wrap gap-2">
            {otherRuns.map((id) => (
              <button
                key={id}
                type="button"
                data-testid={`pipeline-runner-session-run-${id}`}
                onClick={() => handleSelectHistoryRun(id)}
                className="max-w-full cursor-pointer rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 font-mono text-xs font-medium text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white"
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
