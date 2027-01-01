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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  Minus,
  ArrowRight,
  Settings2,
  X,
  ChevronUp,
  ChevronDown,
  Copy,
  Check,
  RotateCcw,
} from "lucide-react";
import * as api from "@/lib/api";
import type { PipelineRun, RunStatus, RunSummary } from "@/types/api";
import { cn } from "@/lib/utils";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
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
const DISMISSED_STORAGE_KEY = "marketpulse:run-dock-dismissed";
const MAX_DISMISSED_KEYS = 100;

interface OptimisticLaunch {
  token: string;
  tickers: string[];
  analystCount: number;
  startedAt: number;
}

interface MinimizedActiveScope {
  runIds: string[];
  optimisticTickers: string[];
  createdAt: number;
}

function finishedRunKey(run: RunSummary): string {
  return `${run.run_id}:${run.status}:${run.finished_at ?? run.created_at ?? ""}`;
}

function readDismissedKeys(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

function writeDismissedKeys(keys: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      DISMISSED_STORAGE_KEY,
      JSON.stringify(keys.slice(-MAX_DISMISSED_KEYS)),
    );
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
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

function getRunErrorText(run: RunSummary): string {
  const raw =
    run.error ??
    (run as RunSummary & { error_message?: string | null }).error_message ??
    "";
  return typeof raw === "string" ? raw.trim() : "";
}

export type DockFailureCategory =
  | "engine_offline"
  | "rate_limit"
  | "timeout"
  | "auth"
  | "generic";

export interface DockFailureHint {
  category: DockFailureCategory;
  hint: string;
}

/**
 * Classify a pipeline run error string into a concise 1-line recovery hint
 * shown in the RunProgressDock failure bar.
 */
export function classifyDockFailureError(
  errorText: string | null | undefined,
): DockFailureHint {
  const msg = typeof errorText === "string" ? errorText.trim().toLowerCase() : "";
  if (!msg) {
    return {
      category: "generic",
      hint: "Check engine status and retry.",
    };
  }
  if (
    /cannot connect to local engine|engine offline|provider offline|ollama.*(?:offline|down|unreachable|not running)|(?:offline|unreachable).*ollama|connection refused|econnrefused|winerror 10061|connecterror|connection error|cannot reach|11434/.test(
      msg,
    )
  ) {
    return {
      category: "engine_offline",
      hint: "Engine offline — start Ollama or switch provider.",
    };
  }
  if (
    /\b429\b|rate[\s_-]?limit|too many requests|quota|credit|overloaded/.test(msg)
  ) {
    return {
      category: "rate_limit",
      hint: "Rate limit hit — retry in a moment.",
    };
  }
  if (
    /\b401\b|\b403\b|unauthorized|forbidden|api[\s_-]?key|invalid key|authentication|auth failed|disable_deepseek/.test(
      msg,
    )
  ) {
    return {
      category: "auth",
      hint: "API key or provider auth issue — check Settings.",
    };
  }
  if (/timeout|timed out|deadline|\b504\b/.test(msg)) {
    return {
      category: "timeout",
      hint: "Model timeout — retry or switch to faster model.",
    };
  }
  if (/ollama|name resolution/.test(msg)) {
    return {
      category: "engine_offline",
      hint: "Engine offline — start Ollama or switch provider.",
    };
  }
  return {
    category: "generic",
    hint: "Check engine status and retry.",
  };
}

/**
 * Derive a single concise classified hint for a set of failed dock runs.
 * Prefers the first specifically classified cause across failed runs and falls
 * back cleanly to the generic hint when error details are absent.
 */
export function deriveDockFailureHint(
  failedRuns: readonly RunSummary[],
): DockFailureHint | null {
  if (failedRuns.length === 0) return null;
  let fallback: DockFailureHint | null = null;
  for (const run of failedRuns) {
    const text = getRunErrorText(run);
    if (!text) continue;
    const classified = classifyDockFailureError(text);
    if (classified.category !== "generic") {
      return classified;
    }
    if (!fallback) {
      fallback = classified;
    }
  }
  return fallback ?? classifyDockFailureError(null);
}

export type RunDockFailureDiagnosisCategory =
  | "offline"
  | "auth"
  | "rate_limit"
  | "timeout"
  | "generic";

export interface RunDockFailureDiagnosis {
  category: RunDockFailureDiagnosisCategory;
  label: string;
  hint: string;
  showSettings: boolean;
}

const RUN_DOCK_FAILURE_MAX_TICKERS = 20;
const RUN_DOCK_FAILURE_MAX_REASONS = 5;
const RUN_DOCK_FAILURE_REASON_MAX_CHARS = 160;

const SENSITIVE_HOME_SEGMENT = ["Us", "ers"].join("");
const SENSITIVE_LINUX_SEGMENT = ["ho", "me"].join("");
const DOCK_LOCAL_PATH_REDACT_RE = new RegExp(
  `(?:[A-Za-z]:[\\\\/]${SENSITIVE_HOME_SEGMENT}[\\\\/][^\\s"')\\],;]+|(?:\\/${SENSITIVE_HOME_SEGMENT}\\/|\\/${SENSITIVE_LINUX_SEGMENT}\\/)[^\\s"')\\],;]+)`,
  "gi",
);
const DOCK_SECRET_TOKEN_REDACT_RE =
  /\b(?:sk-(?:proj-|or-v1-)?[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9_-]{12,}|xai-[A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._~+/-]{8,}|(?:api[_-]?key|access[_-]?token|secret[_-]?key|auth[_-]?token|token)\s*[:=]\s*["']?[A-Za-z0-9._~+/-]{6,}["']?)/gi;

function classifySingleRunDockFailure(
  errorText: string | null | undefined,
): RunDockFailureDiagnosis {
  const msg = typeof errorText === "string" ? errorText.trim().toLowerCase() : "";
  if (!msg) {
    return {
      category: "generic",
      label: "Run failed",
      hint: "Check engine health and retry failed runs.",
      showSettings: false,
    };
  }
  if (
    /(?:\b503\b|cannot\s+connect\s+to\s+local\s+engine|engine\s*offline|provider\s*offline|service\s+unavailable|econnrefused|winerror\s*10061|connection\s*(?:refused|reset|aborted|closed|error)|connecterror|cannot\s+reach|couldn'?t\s+reach|not\s+reachable|unreachable|11434|name\s+resolution|ollama.*(?:offline|down|not\s+running)|(?:offline|down|not\s+running).*ollama)/.test(
      msg,
    )
  ) {
    return {
      category: "offline",
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
      showSettings: true,
    };
  }
  if (
    /(?:\b401\b|\b403\b|unauthorized|unauthenticated|forbidden|invalid[\s_-]*api[\s_-]*key|api[\s_-]*key|invalid[\s_-]*key|authentication|auth\s+failed|auth\s+issue|disable_deepseek)/.test(
      msg,
    )
  ) {
    return {
      category: "auth",
      label: "Invalid API key",
      hint: "Verify your provider key in Settings.",
      showSettings: true,
    };
  }
  if (
    /(?:\b429\b|rate[\s_-]*limit|too\s+many\s+requests|key\s+limit\s+exceeded|insufficient\s+credit|provider\s+quota|\bquota\b|overloaded)/.test(
      msg,
    )
  ) {
    return {
      category: "rate_limit",
      label: "Rate limit",
      hint: "Wait 30s or switch to a free/local model.",
      showSettings: true,
    };
  }
  if (/(?:\b504\b|timed?\s*out|timeout|deadline|took\s+too\s+long)/.test(msg)) {
    return {
      category: "timeout",
      label: "Model timeout",
      hint: "Retry or switch to a faster model in Settings.",
      showSettings: true,
    };
  }
  if (/(?:\bollama\b|\boffline\b)/.test(msg)) {
    return {
      category: "offline",
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
      showSettings: true,
    };
  }
  return {
    category: "generic",
    label: "Run failed",
    hint: "Check engine health and retry failed runs.",
    showSettings: false,
  };
}

/**
 * Inspect failed runs across the dock and return a concise 1-line diagnosis
 * (`category`, `label`, `hint`, `showSettings`) preferring the most frequent
 * specific root cause over generic fallbacks. Returns `null` when no runs failed.
 */
export function diagnoseRunDockFailures(
  runs: readonly RunSummary[],
): RunDockFailureDiagnosis | null {
  const failedRuns = runs.filter((run) => run.status === "failed");
  if (failedRuns.length === 0) return null;

  const counts = new Map<
    RunDockFailureDiagnosisCategory,
    { count: number; diagnosis: RunDockFailureDiagnosis }
  >();
  for (const run of failedRuns) {
    const diagnosis = classifySingleRunDockFailure(getRunErrorText(run));
    const existing = counts.get(diagnosis.category);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(diagnosis.category, { count: 1, diagnosis });
    }
  }

  let best: { count: number; diagnosis: RunDockFailureDiagnosis } | null = null;
  for (const entry of counts.values()) {
    if (!best) {
      best = entry;
      continue;
    }
    const bestIsGeneric = best.diagnosis.category === "generic";
    const entryIsGeneric = entry.diagnosis.category === "generic";
    if (bestIsGeneric && !entryIsGeneric) {
      best = entry;
      continue;
    }
    if (!bestIsGeneric && entryIsGeneric) {
      continue;
    }
    if (entry.count > best.count) {
      best = entry;
    }
  }

  return best ? best.diagnosis : classifySingleRunDockFailure(null);
}

function sanitizeDockFailureReason(raw: string): string {
  const redacted = raw
    .replace(DOCK_LOCAL_PATH_REDACT_RE, "[redacted-path]")
    .replace(DOCK_SECRET_TOKEN_REDACT_RE, "[redacted-secret]");
  const cleaned = collapseInlineText(
    redacted
      .replace(/^Analyst step stopped:\s*/i, "")
      .replace(
        /\.\s*The run ended here instead of sitting on this stage\. Start it again\.?/i,
        "",
      )
      .replace(/\.+$/, ""),
  );
  if (!cleaned) return "";
  if (cleaned.length <= RUN_DOCK_FAILURE_REASON_MAX_CHARS) {
    return cleaned;
  }
  return `${cleaned.slice(0, RUN_DOCK_FAILURE_REASON_MAX_CHARS - 1).trimEnd()}…`;
}

/**
 * Format a privacy-safe Markdown failure summary for failed dock runs:
 * total failed counts, top diagnosis (`label` + `hint`), grouped per-ticker
 * failure counts, and deduplicated capped error reasons with local paths and
 * bearer/API secrets redacted. Returns `""` when no runs failed.
 */
export function buildRunDockFailureMarkdown(
  runs: readonly RunSummary[],
): string {
  const failedRuns = runs.filter((run) => run.status === "failed");
  if (failedRuns.length === 0) return "";

  const diagnosis =
    diagnoseRunDockFailures(failedRuns) ?? classifySingleRunDockFailure(null);

  const tickerCounts = new Map<string, number>();
  const reasonMap = new Map<string, { text: string; count: number }>();

  for (const run of failedRuns) {
    const ticker = collapseInlineText(run.ticker) || "Unknown";
    tickerCounts.set(ticker, (tickerCounts.get(ticker) ?? 0) + 1);

    const rawError = getRunErrorText(run);
    if (rawError) {
      const sanitized = sanitizeDockFailureReason(rawError);
      if (sanitized) {
        const key = sanitized.toLowerCase();
        const existing = reasonMap.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          reasonMap.set(key, { text: sanitized, count: 1 });
        }
      }
    }
  }

  const tickerCount = tickerCounts.size;
  const countLine =
    failedRuns.length < runs.length
      ? `${failedRuns.length} of ${runs.length} runs failed across ${tickerCount} ticker${tickerCount === 1 ? "" : "s"}`
      : `${failedRuns.length} failed across ${tickerCount} ticker${tickerCount === 1 ? "" : "s"}`;

  const lines: string[] = [
    "# MarketPulse Run Failure Diagnostics",
    "",
    `- **Failed Runs:** ${countLine}`,
    `- **Diagnosis:** ${diagnosis.label} — ${diagnosis.hint}`,
    "",
    "## Failed Runs by Ticker",
    "",
  ];

  const tickerEntries = Array.from(tickerCounts.entries());
  const visibleTickers = tickerEntries.slice(0, RUN_DOCK_FAILURE_MAX_TICKERS);
  for (const [ticker, count] of visibleTickers) {
    lines.push(`- **${ticker}: ${count} failed**`);
  }
  const hiddenTickers = tickerEntries.length - visibleTickers.length;
  if (hiddenTickers > 0) {
    lines.push(
      `- _…and ${hiddenTickers} more affected ticker${hiddenTickers === 1 ? "" : "s"}._`,
    );
  }

  lines.push("", "## Error Details", "");
  const uniqueReasons = Array.from(reasonMap.values());
  if (uniqueReasons.length === 0) {
    lines.push("- _No engine error detail recorded._");
  } else {
    const visibleReasons = uniqueReasons.slice(0, RUN_DOCK_FAILURE_MAX_REASONS);
    for (const reason of visibleReasons) {
      const suffix = reason.count > 1 ? ` (×${reason.count})` : "";
      lines.push(`- ${reason.text}${suffix}`);
    }
    const hiddenReasons = uniqueReasons.length - visibleReasons.length;
    if (hiddenReasons > 0) {
      lines.push(
        `- _…and ${hiddenReasons} more unique error${hiddenReasons === 1 ? "" : "s"}._`,
      );
    }
  }

  return lines.join("\n");
}

function summarizeRunError(errorText: string): string {
  const clean = errorText
    .replace(/^Analyst step stopped:\s*/i, "")
    .replace(/\.\s*The run ended here instead of sitting on this stage\. Start it again\.?/i, "")
    .replace(/\.+$/, "")
    .trim();
  return clean.length > 140 ? `${clean.slice(0, 137)}…` : clean;
}

function collapseInlineText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function escapeMarkdownCell(text: string): string {
  return collapseInlineText(text).replaceAll("|", "\\|");
}

/**
 * Pure Markdown exporter summarizing a RunProgressDock run batch:
 * headline counts (completed / failed / active), estimated batch spend,
 * per-ticker Markdown table, and an optional failure summary quote.
 */
export function buildRunDockSummaryMarkdown(runs: readonly RunSummary[]): string {
  if (runs.length === 0) return "";

  const completedCount = runs.filter((r) => r.status === "completed").length;
  const failedCount = runs.filter((r) => r.status === "failed").length;
  const activeCount = runs.filter(
    (r) => r.status === "pending" || r.status === "running",
  ).length;

  const grouped = runs.reduce((map, run) => {
    const key = run.ticker.trim() || "—";
    const rows = map.get(key) ?? [];
    rows.push(run);
    map.set(key, rows);
    return map;
  }, new Map<string, RunSummary[]>());

  const batchSpend = formatBatchSpend([...runs]);
  const spendText = batchSpend.hasUsage
    ? `${batchSpend.label} (${batchSpend.detail})`
    : batchSpend.label;

  const tickerCount = grouped.size;
  const lines: string[] = [
    "# MarketPulse Run Summary",
    "",
    `- **Status:** ${completedCount} completed · ${failedCount} failed · ${activeCount} active (${runs.length} run${runs.length === 1 ? "" : "s"} across ${tickerCount} ticker${tickerCount === 1 ? "" : "s"})`,
    `- **Estimated Spend:** ${spendText}`,
    "",
    "| Ticker | Status | Runs | Detail |",
    "| --- | --- | ---: | --- |",
  ];

  for (const [ticker, rows] of grouped.entries()) {
    const activeRows = rows.filter(
      (r) => r.status === "pending" || r.status === "running",
    );
    const completedRows = rows.filter((r) => r.status === "completed");
    const failedRows = rows.filter((r) => r.status === "failed");

    let statusLabel: string;
    if (activeRows.length > 0) {
      statusLabel = failedRows.length > 0 ? "Active / Failed" : "Active";
    } else if (failedRows.length > 0 && completedRows.length > 0) {
      statusLabel = "Partial";
    } else if (failedRows.length > 0) {
      statusLabel = "Failed";
    } else {
      statusLabel = "Completed";
    }

    const tickerErrorRaw =
      failedRows.find((r) => r.error?.trim())?.error?.trim() ?? null;
    const tickerError = tickerErrorRaw
      ? collapseInlineText(summarizeRunError(tickerErrorRaw))
      : null;

    const tickerSpend = formatBatchSpend(rows);

    let detail: string;
    if (activeRows.length > 0) {
      const current = activeRows[0];
      const parts: string[] = [
        `${activeRows.length} active${current?.current_node ? ` (${current.current_node})` : ""}`,
      ];
      if (completedRows.length > 0) {
        parts.push(`${completedRows.length} completed`);
      }
      if (failedRows.length > 0) {
        parts.push(`${failedRows.length} failed`);
      }
      if (tickerSpend.hasUsage) {
        parts.push(tickerSpend.label);
      }
      detail = parts.join(" · ");
    } else if (failedRows.length > 0 && completedRows.length > 0) {
      const counts = `${completedRows.length} completed · ${failedRows.length} failed`;
      detail = tickerError ? `${counts} — ${tickerError}` : counts;
    } else if (failedRows.length > 0) {
      detail = tickerError ?? `${failedRows.length} failed`;
    } else {
      const uniqueAgents = Array.from(
        new Set(
          rows
            .map((r) => r.agent_name?.trim() ?? "")
            .filter((name) => name.length > 0),
        ),
      );
      const agentText =
        uniqueAgents.length > 3
          ? `${uniqueAgents.slice(0, 3).join(", ")} +${uniqueAgents.length - 3} more`
          : uniqueAgents.length > 0
            ? uniqueAgents.join(", ")
            : "Ready";
      detail = tickerSpend.hasUsage
        ? `${agentText} · ${tickerSpend.label}`
        : agentText;
    }

    lines.push(
      `| ${escapeMarkdownCell(ticker)} | ${escapeMarkdownCell(statusLabel)} | ${rows.length} | ${escapeMarkdownCell(detail)} |`,
    );
  }

  if (failedCount > 0) {
    const firstErrorRaw =
      runs.find((r) => r.status === "failed" && r.error?.trim())?.error?.trim() ??
      null;
    const failureQuote = firstErrorRaw
      ? collapseInlineText(summarizeRunError(firstErrorRaw))
      : `${failedCount} run${failedCount === 1 ? "" : "s"} failed.`;
    lines.push("", `> **Failure Summary:** ${failureQuote}`);
  }

  return lines.join("\n");
}

export type DockTickerStatus = "running" | "failed" | "ready";
export type DockStatusFilter = "all" | DockTickerStatus;

export interface DockTickerGroup {
  ticker: string;
  rows: RunSummary[];
  activeRows: RunSummary[];
  failedRows: RunSummary[];
  status: DockTickerStatus;
  current: RunSummary | undefined;
}

export const RUN_DOCK_DEFAULT_VISIBLE_TICKERS = 12;

/**
 * Group dock runs by `run.ticker` preserving exact insertion order and
 * assigning priority status: running > failed > ready.
 */
export function groupDockRunsByTicker(
  runs: readonly RunSummary[],
): DockTickerGroup[] {
  const byTicker = new Map<string, RunSummary[]>();
  for (const run of runs) {
    const existing = byTicker.get(run.ticker);
    if (existing) {
      existing.push(run);
    } else {
      byTicker.set(run.ticker, [run]);
    }
  }

  const groups: DockTickerGroup[] = [];
  for (const [ticker, rows] of byTicker.entries()) {
    const activeRows = rows.filter(
      (run) => run.status === "pending" || run.status === "running",
    );
    const failedRows = rows.filter((run) => run.status === "failed");
    const status: DockTickerStatus =
      activeRows.length > 0
        ? "running"
        : failedRows.length > 0
          ? "failed"
          : "ready";
    const current = activeRows[0] ?? failedRows[0] ?? rows[0];
    groups.push({
      ticker,
      rows,
      activeRows,
      failedRows,
      status,
      current,
    });
  }
  return groups;
}

/**
 * Filter grouped dock tickers by status. Returns all groups when `filter === "all"`.
 */
export function filterDockTickerGroups(
  groups: readonly DockTickerGroup[],
  filter: DockStatusFilter = "all",
): DockTickerGroup[] {
  if (filter === "all") return [...groups];
  return groups.filter((group) => group.status === filter);
}

export function RunProgressDock() {
  const queryClient = useQueryClient();
  const [minimizedActiveScope, setMinimizedActiveScope] = useState<MinimizedActiveScope | null>(
    null,
  );
  const [finishedViewOverride, setFinishedViewOverride] = useState<{
    signature: string;
    expanded: boolean;
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<DockStatusFilter>("all");
  const [showAllTickers, setShowAllTickers] = useState(false);
  const [dismissedKeys, setDismissedKeys] = useState<string[]>(() => readDismissedKeys());
  const [now, setNow] = useState(() => Date.now());
  const [optimisticLaunches, setOptimisticLaunches] = useState<OptimisticLaunch[]>([]);
  const [stageStartedAt, setStageStartedAt] = useState<Record<string, { node: string; at: number }>>(
    {},
  );
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedFailures, setCopiedFailures] = useState(false);
  const [retryingFailed, setRetryingFailed] = useState(false);
  const [retryFeedback, setRetryFeedback] = useState<{
    kind: "ok" | "error";
    message: string;
  } | null>(null);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyFailuresResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const retryResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef(true);
  const fastPollUntilRef = useRef<number>(0);
  const wasActiveRef = useRef<boolean>(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
      if (copyFailuresResetTimerRef.current !== null) {
        clearTimeout(copyFailuresResetTimerRef.current);
        copyFailuresResetTimerRef.current = null;
      }
      if (retryResetTimerRef.current !== null) {
        clearTimeout(retryResetTimerRef.current);
        retryResetTimerRef.current = null;
      }
    };
  }, []);

  const runs = useQuery({
    queryKey: ["runs", "dock"],
    queryFn: () => api.fetchRuns({ page: 1, page_size: 48 }),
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
      setMinimizedActiveScope(null);
      setFinishedViewOverride(null);
      setStatusFilter("all");
      setShowAllTickers(false);
      setCopiedSummary(false);
      setCopiedFailures(false);
      setRetryFeedback(null);
      if (copyResetTimerRef.current !== null) {
        clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
      if (copyFailuresResetTimerRef.current !== null) {
        clearTimeout(copyFailuresResetTimerRef.current);
        copyFailuresResetTimerRef.current = null;
      }
      if (retryResetTimerRef.current !== null) {
        clearTimeout(retryResetTimerRef.current);
        retryResetTimerRef.current = null;
      }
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
  const dismissedKeySet = useMemo(() => new Set(dismissedKeys), [dismissedKeys]);
  const undismissedDone = useMemo(
    () => recentlyDone.filter((r) => !dismissedKeySet.has(finishedRunKey(r))),
    [recentlyDone, dismissedKeySet],
  );

  // Build synthetic pending rows only for optimistic tickers that do NOT yet have
  // a real backend active or newly-created (undismissed) finished row.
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
        // If backend already completed/failed a new run for this ticker since launch, drop placeholder
        const finishedSinceLaunch = undismissedDone.some((r) => {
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
  }, [optimisticLaunches, realActive, undismissedDone, now]);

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
    if (undismissedDone.length === 0 && active.length === 0 && optimisticLaunches.length === 0) {
      return;
    }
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
  }, [undismissedDone.length, active.length, optimisticLaunches.length]);

  const visible = useMemo<RunSummary[]>(() => {
    const map = new Map<string, RunSummary>();
    for (const r of active) map.set(r.run_id, r);
    for (const r of undismissedDone) map.set(r.run_id, r);
    return Array.from(map.values());
  }, [active, undismissedDone]);

  const tickerGroups = useMemo(() => groupDockRunsByTicker(visible), [visible]);
  const { runningCount, readyCount, failedCount } = useMemo(() => {
    let runningTickers = 0;
    let readyTickers = 0;
    let failedTickers = 0;
    for (const group of tickerGroups) {
      if (group.status === "running") runningTickers += 1;
      else if (group.status === "failed") failedTickers += 1;
      else readyTickers += 1;
    }
    return {
      runningCount: runningTickers,
      readyCount: readyTickers,
      failedCount: failedTickers,
    };
  }, [tickerGroups]);

  const distinctStatusCount =
    (runningCount > 0 ? 1 : 0) +
    (readyCount > 0 ? 1 : 0) +
    (failedCount > 0 ? 1 : 0);

  const effectiveStatusFilter: DockStatusFilter =
    statusFilter === "running" && runningCount === 0
      ? "all"
      : statusFilter === "ready" && readyCount === 0
        ? "all"
        : statusFilter === "failed" && failedCount === 0
          ? "all"
          : statusFilter;

  const filteredTickerGroups = useMemo(
    () => filterDockTickerGroups(tickerGroups, effectiveStatusFilter),
    [tickerGroups, effectiveStatusFilter],
  );

  const finishedSignature = useMemo(() => {
    if (active.length > 0 || undismissedDone.length === 0) return "";
    return undismissedDone.map(finishedRunKey).sort().join("|");
  }, [active.length, undismissedDone]);

  const isActiveMinimized = useMemo(() => {
    if (!minimizedActiveScope || active.length === 0) return false;
    const allowedIds = new Set(minimizedActiveScope.runIds);
    const allowedOptimisticTickers = new Set(minimizedActiveScope.optimisticTickers);
    return active.every((r) => {
      if (allowedIds.has(r.run_id)) return true;
      if (!allowedOptimisticTickers.has(r.ticker.toUpperCase())) return false;
      if (r.run_id.startsWith("__optimistic__:")) return true;
      const createdMs = new Date(r.created_at).getTime();
      return (
        !Number.isNaN(createdMs) &&
        Math.abs(createdMs - minimizedActiveScope.createdAt) <= OPTIMISTIC_TTL_MS
      );
    });
  }, [minimizedActiveScope, active]);

  const total = visible.length;
  const done = visible.filter((r) => r.status === "completed").length;
  const failedRuns = useMemo(
    () => visible.filter((r) => r.status === "failed"),
    [visible],
  );
  const failed = failedRuns.length;
  const running = active.length;
  const hasActiveRuns = running > 0;

  // Opt-in desk audio cue when an active batch finishes with at least one completed run.
  useEffect(() => {
    if (wasActiveRef.current && !hasActiveRuns && done > 0) {
      playDeskSound("complete");
    }
    wasActiveRef.current = hasActiveRuns;
  }, [hasActiveRuns, done]);

  if (visible.length === 0) return null;

  const nowDate = new Date(now);
  const overallPct = Math.max(
    hasActiveRuns ? 4 : 0,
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
  const etaLabel = hasActiveRuns
    ? optimisticRuns.length > 0 && realActive.length === 0
      ? "Starting…"
      : remainingSeconds != null
        ? `~${formatDuration(remainingSeconds)} left`
        : "Estimating finish"
    : null;
  const batchSpend = formatBatchSpend(visible);
  const costLabel = batchSpend.hasUsage
    ? `est. ${batchSpend.label}`
    : hasActiveRuns
      ? "cost pending"
      : null;

  const firstFailureError =
    failed > 0
      ? failedRuns.map(getRunErrorText).find((text) => text.length > 0) ?? null
      : null;
  const failureSummary = firstFailureError ? summarizeRunError(firstFailureError) : null;
  const failureHint = !hasActiveRuns ? deriveDockFailureHint(failedRuns) : null;
  const failureDiagnosis = failed > 0 ? diagnoseRunDockFailures(visible) : null;
  const showSettingsLink = Boolean(firstFailureError && isProviderConfigError(firstFailureError));

  function stageSeconds(run: RunSummary): number | null {
    if (run.status !== "running" || !run.current_node) return null;
    const seen = stageStartedAt[run.run_id];
    if (!seen || seen.node !== run.current_node) return 0;
    return Math.max(0, Math.floor((now - seen.at) / 1000));
  }

  function handleMinimizeActive() {
    setMinimizedActiveScope({
      runIds: realActive.map((r) => r.run_id),
      optimisticTickers: optimisticRuns.map((r) => r.ticker.toUpperCase()),
      createdAt: Date.now(),
    });
  }

  function handleDismissCompleted() {
    if (hasActiveRuns || undismissedDone.length === 0) return;
    const keysToDismiss = undismissedDone.map(finishedRunKey);
    setFinishedViewOverride(null);
    setStatusFilter("all");
    setShowAllTickers(false);
    setCopiedSummary(false);
    setCopiedFailures(false);
    setRetryFeedback(null);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
    if (copyFailuresResetTimerRef.current !== null) {
      clearTimeout(copyFailuresResetTimerRef.current);
      copyFailuresResetTimerRef.current = null;
    }
    if (retryResetTimerRef.current !== null) {
      clearTimeout(retryResetTimerRef.current);
      retryResetTimerRef.current = null;
    }
    setDismissedKeys((prev) => {
      const merged = Array.from(new Set([...prev, ...keysToDismiss])).slice(-MAX_DISMISSED_KEYS);
      writeDismissedKeys(merged);
      return merged;
    });
  }

  async function handleRetryFailed() {
    if (retryingFailed || failedRuns.length === 0) return;
    if (typeof api.retryFailedPipelineRuns !== "function") return;
    playDeskSound("tick");
    setRetryingFailed(true);
    setRetryFeedback(null);
    if (retryResetTimerRef.current !== null) {
      clearTimeout(retryResetTimerRef.current);
      retryResetTimerRef.current = null;
    }
    try {
      const res = await api.retryFailedPipelineRuns({
        run_ids: failedRuns.map((r) => r.run_id),
      });
      if (!isMountedRef.current) return;
      const count = res?.retried_count ?? 0;
      setRetryFeedback({
        kind: "ok",
        message:
          count > 0
            ? `Retried ${count} run${count === 1 ? "" : "s"}`
            : "No failed runs eligible to retry",
      });
      void queryClient.invalidateQueries({ queryKey: ["runs"] });
      void queryClient.invalidateQueries({ queryKey: ["pipeline-trust"] });
      retryResetTimerRef.current = setTimeout(() => {
        retryResetTimerRef.current = null;
        if (isMountedRef.current) {
          setRetryFeedback(null);
        }
      }, 4000);
    } catch (err) {
      if (!isMountedRef.current) return;
      const detail =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : "Could not retry failed runs. Check Model Settings.";
      setRetryFeedback({
        kind: "error",
        message: detail,
      });
    } finally {
      if (isMountedRef.current) {
        setRetryingFailed(false);
      }
    }
  }

  async function handleCopySummary() {
    const markdown = buildRunDockSummaryMarkdown(visible);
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

  async function handleCopyFailures() {
    if (failedRuns.length === 0) return;
    const markdown = buildRunDockFailureMarkdown(visible);
    if (!markdown) return;
    let ok = false;
    try {
      ok = await copyTextToClipboard(markdown);
    } catch {
      return;
    }
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedFailures(true);
    if (copyFailuresResetTimerRef.current !== null) {
      clearTimeout(copyFailuresResetTimerRef.current);
    }
    copyFailuresResetTimerRef.current = setTimeout(() => {
      copyFailuresResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedFailures(false);
      }
    }, 2000);
  }

  function handleSelectStatusFilter(next: DockStatusFilter) {
    if (next === effectiveStatusFilter) {
      if (statusFilter !== next) setStatusFilter(next);
      return;
    }
    playDeskSound("tick");
    setStatusFilter(next);
  }

  function handleToggleShowAllTickers() {
    playDeskSound("tick");
    setShowAllTickers((prev) => !prev);
  }

  const statusFilterPills: Array<{
    value: DockStatusFilter;
    label: string;
    testId: string;
  }> = [
    {
      value: "all",
      label: `All (${tickerGroups.length})`,
      testId: "run-dock-filter-all",
    },
  ];
  if (runningCount > 0) {
    statusFilterPills.push({
      value: "running",
      label: `Running (${runningCount})`,
      testId: "run-dock-filter-running",
    });
  }
  if (readyCount > 0) {
    statusFilterPills.push({
      value: "ready",
      label: `Ready (${readyCount})`,
      testId: "run-dock-filter-ready",
    });
  }
  if (failedCount > 0) {
    statusFilterPills.push({
      value: "failed",
      label: `Failed (${failedCount})`,
      testId: "run-dock-filter-failed",
    });
  }

  const hasOverflowTickers =
    filteredTickerGroups.length > RUN_DOCK_DEFAULT_VISIBLE_TICKERS;
  const displayedTickerGroups =
    hasOverflowTickers && !showAllTickers
      ? filteredTickerGroups.slice(0, RUN_DOCK_DEFAULT_VISIBLE_TICKERS)
      : filteredTickerGroups;
  const hiddenCount = Math.max(
    0,
    filteredTickerGroups.length - RUN_DOCK_DEFAULT_VISIBLE_TICKERS,
  );

  const stocksRunning = new Set(active.map((run) => run.ticker)).size;
  const headline =
    stocksRunning > 1
      ? `${stocksRunning} stocks running at once`
      : hasActiveRuns
        ? `Analyzing — ${running} run${running === 1 ? "" : "s"} active`
        : failed > 0 && done === 0
          ? `${failed} run${failed === 1 ? "" : "s"} failed`
          : failed > 0 && done > 0
            ? `${done} ready · ${failed} failed`
            : `${done} run${done === 1 ? "" : "s"} ready`;

  const statusTint: Record<RunStatus, string> = {
    pending: "var(--al-gold)",
    running: "var(--al-gold)",
    completed: "var(--al-bullish)",
    failed: "var(--al-bearish)",
  };

  // Minimized state while runs are actively executing — a compact solid floating
  // orb that keeps the loading signal visible without taking up screen space.
  if (hasActiveRuns && isActiveMinimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimizedActiveScope(null)}
        className="al-print-hide print:hidden fixed bottom-3 left-3 z-50 grid size-11 cursor-pointer place-items-center rounded-full border border-slate-200 bg-white shadow-lg transition hover:scale-105 sm:bottom-4 sm:left-4 sm:size-12 dark:border-slate-700 dark:bg-[#161e2e]"
        aria-label={`${headline}${etaLabel ? ` · ${etaLabel}` : ""} — expand progress`}
        title={`${headline}${etaLabel ? ` · ${etaLabel}` : ""}`}
      >
        <Loader2 className="size-5 animate-spin" style={{ color: "var(--al-gold)" }} aria-hidden />
        <span
          className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold text-white"
          style={{ background: "var(--al-gold)" }}
          aria-hidden
        >
          {running}
        </span>
      </button>
    );
  }

  // Finished runs without active work:
  // - Successful ("ready") runs default to a sleek single-row compact pill so they
  //   never obscure lower card footers on desktop or 390x844 mobile.
  // - Failed runs default to expanded so actionable error details & settings links
  //   stay immediately visible, while still offering 1-click collapse or dismiss.
  const defaultFinishedExpanded = failed > 0;
  const isFinishedExpanded =
    finishedViewOverride && finishedViewOverride.signature === finishedSignature
      ? finishedViewOverride.expanded
      : defaultFinishedExpanded;

  if (!hasActiveRuns && !isFinishedExpanded) {
    return (
      <div
        data-testid="run-dock-compact-pill"
        className="al-print-hide print:hidden fixed bottom-3 left-3 z-50 inline-flex min-w-0 max-w-[calc(100vw-4.75rem)] items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1.5 pl-3 pr-1.5 text-xs text-slate-900 shadow-lg sm:bottom-4 sm:left-4 sm:max-w-[calc(100vw-6rem)] dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-100"
        role="status"
        aria-live="polite"
      >
        {failed > 0 && done === 0 ? (
          <AlertCircle className="size-3.5 shrink-0 text-[var(--al-bearish)]" aria-hidden />
        ) : failed > 0 ? (
          <AlertCircle
            className="size-3.5 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden
          />
        ) : (
          <CheckCircle2 className="size-3.5 shrink-0 text-[var(--al-bullish)]" aria-hidden />
        )}
        <span className="truncate font-semibold tracking-tight">{headline}</span>
        <span className="text-slate-300 dark:text-slate-600" aria-hidden>
          ·
        </span>
        <Link
          href="/tickers"
          className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap font-semibold hover:underline"
          style={{ color: "var(--al-gold)" }}
        >
          View
          <ArrowRight className="size-3" aria-hidden />
        </Link>
        <span className="mx-0.5 h-3.5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden />
        <button
          type="button"
          data-testid="run-dock-expand-btn"
          onClick={() =>
            setFinishedViewOverride({ signature: finishedSignature, expanded: true })
          }
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label="Expand run details"
          title="Show run details"
        >
          <ChevronUp className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          data-testid="run-dock-dismiss-btn"
          onClick={handleDismissCompleted}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label="Dismiss completed runs"
          title="Dismiss"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="run-progress-dock"
      className="al-print-hide print:hidden fixed bottom-3 left-3 z-50 w-[308px] min-w-0 max-w-[calc(100vw-4.75rem)] rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl sm:bottom-4 sm:left-4 sm:w-[320px] sm:max-w-[calc(100vw-2rem)] dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-100"
      role="status"
      aria-live="polite"
    >
      <div className="flex min-w-0 max-w-full items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        {hasActiveRuns ? (
          <Loader2 className="size-4 shrink-0 animate-spin" style={{ color: "var(--al-gold)" }} aria-hidden />
        ) : failed > 0 && done === 0 ? (
          <AlertCircle className="size-4 shrink-0 text-[var(--al-bearish)]" aria-hidden />
        ) : failed > 0 ? (
          <AlertCircle className="size-4 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
        ) : (
          <CheckCircle2 className="size-4 shrink-0 text-[var(--al-bullish)]" aria-hidden />
        )}
        <span className="truncate text-xs font-semibold">{headline}</span>
        {etaLabel && (
          <span className="shrink-0 text-[10px] font-medium text-muted-foreground tabular-nums">
            {etaLabel}
          </span>
        )}
        {costLabel && (
          <span className="shrink-0 text-[10px] font-semibold tabular-nums" style={{ color: "var(--al-gold)" }}>
            {costLabel}
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {hasActiveRuns ? (
            <button
              type="button"
              onClick={handleMinimizeActive}
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Minimize progress"
              title="Minimize"
            >
              <Minus className="size-3.5" aria-hidden />
            </button>
          ) : (
            <>
              <button
                type="button"
                data-testid="run-dock-collapse-btn"
                onClick={() =>
                  setFinishedViewOverride({ signature: finishedSignature, expanded: false })
                }
                className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                aria-label="Collapse to compact pill"
                title="Compact view"
              >
                <ChevronDown className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                data-testid="run-dock-dismiss-btn"
                onClick={handleDismissCompleted}
                className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                aria-label="Dismiss completed runs"
                title="Dismiss"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="px-3 py-2">
        <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${overallPct}%`,
              background:
                failed > 0 && !hasActiveRuns && done === 0
                  ? "var(--al-bearish)"
                  : !hasActiveRuns && failed === 0
                    ? "var(--al-bullish)"
                    : "var(--al-gold)",
            }}
          />
        </div>

        {distinctStatusCount >= 2 ? (
          <div
            data-testid="run-dock-status-filter"
            role="group"
            aria-label="Filter batch tickers by status"
            className="print:hidden mb-2 flex min-w-0 max-w-full flex-wrap items-center gap-1"
          >
            {statusFilterPills.map((pill) => {
              const active = effectiveStatusFilter === pill.value;
              return (
                <button
                  key={pill.value}
                  type="button"
                  data-testid={pill.testId}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleSelectStatusFilter(pill.value)}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
                  )}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <ul
          className={cn(
            showAllTickers ? "max-h-72" : "max-h-52",
            "min-w-0 max-w-full space-y-1 overflow-y-auto",
          )}
        >
          {displayedTickerGroups.map((group) => {
            const { ticker, activeRows, failedRows, current } = group;
            const onStage = current ? stageSeconds(current) : null;
            return (
              <li
                key={ticker}
                data-testid="run-dock-ticker-row"
                data-ticker-status={group.status}
                className="flex min-w-0 items-center gap-2 px-1 py-0.5 text-[11px]"
              >
                <span
                  className="inline-block size-1.5 shrink-0 rounded-full"
                  style={{ background: statusTint[current?.status ?? "running"] }}
                  aria-hidden
                />
                {ticker.trim().length > 0 && ticker.trim().toUpperCase() !== "BATCH" ? (
                  <Link
                    href={`/tickers?ticker=${encodeURIComponent(ticker)}`}
                    data-testid={`run-dock-ticker-link-${ticker}`}
                    className="rounded-sm font-mono font-semibold transition-colors hover:text-[var(--al-gold)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  >
                    {ticker}
                  </Link>
                ) : (
                  <span className="font-mono font-semibold">{ticker}</span>
                )}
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

        {hasOverflowTickers ? (
          <button
            type="button"
            data-testid="run-dock-expand-list-btn"
            aria-expanded={showAllTickers}
            onClick={handleToggleShowAllTickers}
            className="print:hidden mt-1.5 inline-flex w-full min-w-0 max-w-full cursor-pointer items-center justify-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold tabular-nums text-slate-600 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100"
          >
            {showAllTickers ? (
              <>
                <ChevronUp className="size-3 shrink-0" aria-hidden />
                <span>{`Show first ${RUN_DOCK_DEFAULT_VISIBLE_TICKERS}`}</span>
              </>
            ) : (
              <>
                <ChevronDown className="size-3 shrink-0" aria-hidden />
                <span>{`Show all ${filteredTickerGroups.length} tickers (+${hiddenCount} more)`}</span>
              </>
            )}
          </button>
        ) : null}

        {failedRuns.length > 0 && failureDiagnosis ? (
          <div
            data-testid="run-dock-failure-recovery-strip"
            data-diagnosis-category={failureDiagnosis.category}
            className="mt-2 min-w-0 max-w-full space-y-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-[11px] leading-4 text-rose-900 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-100"
          >
            <div className="flex min-w-0 max-w-full items-start gap-1.5">
              <AlertCircle
                className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
                aria-hidden
              />
              <p className="min-w-0 flex-1 break-words">
                <span className="font-semibold">{failureDiagnosis.label}</span>
                <span className="text-rose-800 dark:text-rose-200">
                  {` · ${failureDiagnosis.hint}`}
                </span>
              </p>
            </div>
            <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              {failureDiagnosis.showSettings ? (
                <Link
                  href="/settings"
                  data-testid="run-dock-settings-recovery-link"
                  className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-800 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                >
                  Settings →
                </Link>
              ) : null}
              <button
                type="button"
                data-testid="run-dock-copy-failures-btn"
                onClick={() => void handleCopyFailures()}
                aria-label={
                  copiedFailures
                    ? "Copied failure diagnostics"
                    : "Copy failure diagnostics as Markdown"
                }
                title="Copy Failures (.md)"
                className={cn(
                  "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  copiedFailures
                    ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                    : "border-rose-300 bg-white text-rose-800 hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                )}
              >
                {copiedFailures ? (
                  <>
                    <Check className="size-3 shrink-0" aria-hidden />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3 shrink-0" aria-hidden />
                    <span>Copy Failures</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : null}

        {failureHint && !hasActiveRuns ? (
          <div
            data-testid="run-dock-failure-hint"
            data-failure-category={failureHint.category}
            className="mt-2 flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium leading-4 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
          >
            <AlertCircle
              className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden
            />
            <span className="min-w-0 flex-1 break-words">{failureHint.hint}</span>
          </div>
        ) : null}

        {failureSummary && !hasActiveRuns ? (
          <div
            data-testid="run-dock-error-detail"
            className="mt-2 min-w-0 max-w-full rounded-lg border px-2.5 py-1.5 text-[11px] leading-4"
            style={{
              borderColor: "var(--al-red-border)",
              backgroundColor: "var(--al-red-bg)",
              color: "var(--al-red-fg)",
            }}
          >
            <p className="line-clamp-2 break-words">{failureSummary}</p>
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

        {failedRuns.length > 0 || retryFeedback !== null ? (
          <div className="al-print-hide print:hidden mt-2 space-y-1.5">
            {failedRuns.length > 0 ? (
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="dock-retry-failed-btn"
                  disabled={retryingFailed}
                  onClick={() => void handleRetryFailed()}
                  className="al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1.5 text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fdf2cc] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
                >
                  {retryingFailed ? (
                    <>
                      <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden />
                      <span>Retrying…</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="size-3 shrink-0" aria-hidden />
                      <span>{`Retry Failed (${failedRuns.length})`}</span>
                    </>
                  )}
                </button>
                <Link
                  href="/settings"
                  data-testid="run-dock-settings-link"
                  className="al-print-hide print:hidden inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                >
                  Settings →
                </Link>
              </div>
            ) : null}
            {retryFeedback?.kind === "ok" ? (
              <div
                data-testid="dock-retry-feedback"
                className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
              >
                <Check className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{retryFeedback.message}</span>
              </div>
            ) : null}
            {retryFeedback?.kind === "error" ? (
              <div
                data-testid="dock-retry-error"
                role="alert"
                className="flex min-w-0 max-w-full items-start gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] leading-4 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 size-3 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">{retryFeedback.message}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-2 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
          <Link
            href="/tickers"
            className={cn(
              "inline-flex items-center gap-1 text-[11px] font-semibold hover:underline",
            )}
            style={{ color: "var(--al-gold)" }}
          >
            Open analysis board <ArrowRight className="size-3" aria-hidden />
          </Link>
          {!hasActiveRuns ? (
            <button
              type="button"
              data-testid="run-dock-copy-summary-btn"
              onClick={() => void handleCopySummary()}
              aria-label={
                copiedSummary
                  ? "Copied run summary"
                  : "Copy run summary as Markdown"
              }
              title="Copy run summary (.md)"
              className={cn(
                "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                copiedSummary
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300 dark:hover:text-slate-100",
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
          ) : null}
        </div>
      </div>
    </div>
  );
}
