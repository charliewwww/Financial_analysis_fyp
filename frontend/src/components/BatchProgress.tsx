"use client";

import Link from "next/link";
import { useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { QueryClientContext, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RotateCcw,
} from "lucide-react";

import * as api from "@/lib/api";
import type { PipelineBatchView } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { formatCostUsd } from "@/lib/token-cost";
import { cn } from "@/lib/utils";
import type { PipelineBatchDiagnostics } from "@/types/api";

export type BatchProgressView = PipelineBatchView & PipelineBatchDiagnostics;

export interface BatchTopFailureDiagnosis {
  category:
    | "provider_offline"
    | "rate_limit"
    | "auth"
    | "timeout"
    | "data_fetch"
    | "validation"
    | "other";
  label: string;
  hint: string;
  showSettings: boolean;
}

export const ACTIVE_BATCH_KEY = "marketpulse-active-batch";
const ACTIVE_BATCH_EVENT = "marketpulse-active-batch-change";

const ACTIVE = new Set(["queued", "running", "cancelling"]);
const DIGEST_PREVIEW_LIMIT = 8;
const FAILURE_REASON_MAX_CHARS = 180;
const FAILURE_REPORT_MAX_ITEMS = 25;

const SENSITIVE_HOME_SEGMENT = ["Us", "ers"].join("");
const SENSITIVE_LINUX_SEGMENT = ["ho", "me"].join("");
const LOCAL_PATH_REDACT_RE = new RegExp(
  `(?:[A-Za-z]:\\\\${SENSITIVE_HOME_SEGMENT}\\\\[^\\s"')\\]]+|(?:\\/${SENSITIVE_HOME_SEGMENT}\\/|\\/${SENSITIVE_LINUX_SEGMENT}\\/)[^\\s"')\\]]+)`,
  "gi",
);
const SECRET_TOKEN_REDACT_RE =
  /\b(?:sk-[A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._-]{8,}|(?:api[_-]?key|token)\s*[:=]\s*["']?[A-Za-z0-9._-]{6,}["']?)/gi;

export type BatchDigestChange = NonNullable<PipelineBatchView["digest"]>[number];

export type BatchFailureHintInput = Pick<
  Partial<PipelineBatchView>,
  "items" | "failures" | "status" | "failed_count"
> & {
  error?: string | null;
};

const HINT_ENGINE_OFFLINE = "Engine offline — start Ollama or switch provider.";
const HINT_RATE_LIMIT = "Rate limit hit — retry in a moment.";
const HINT_TIMEOUT = "Model timeout — retry or switch to faster model.";
const HINT_AUTH = "API key or provider auth issue — check Settings.";
const HINT_GENERIC = "Check engine status and retry failed stocks.";

function getRetryFailedPipelineRuns(): typeof api.retryFailedPipelineRuns | null {
  try {
    if (
      "retryFailedPipelineRuns" in api &&
      typeof api.retryFailedPipelineRuns === "function"
    ) {
      return api.retryFailedPipelineRuns;
    }
  } catch {
    /* ignore partial-mock property errors */
  }
  return null;
}

function classifyBatchErrorText(errorText: string): string | null {
  const msg = errorText.trim().toLowerCase();
  if (!msg) return null;
  if (
    /cannot connect to local engine|engine offline|provider offline|ollama.*(?:offline|down|unreachable|not running)|(?:offline|unreachable).*ollama|connection refused|econnrefused|winerror 10061|connecterror|connection error|cannot reach|11434/.test(
      msg,
    )
  ) {
    return HINT_ENGINE_OFFLINE;
  }
  if (
    /\b429\b|rate[\s_-]?limit|too many requests|quota|credit|overloaded/.test(msg)
  ) {
    return HINT_RATE_LIMIT;
  }
  if (
    /\b401\b|\b403\b|unauthorized|forbidden|api[\s_-]?key|invalid key|authentication|auth failed|auth issue|disable_deepseek/.test(
      msg,
    )
  ) {
    return HINT_AUTH;
  }
  if (/timeout|timed out|deadline|\b504\b/.test(msg)) {
    return HINT_TIMEOUT;
  }
  if (/ollama|name resolution|offline/.test(msg)) {
    return HINT_ENGINE_OFFLINE;
  }
  return null;
}

/**
 * Pure diagnosis helper inspecting failed `batch.items` (`item.error`),
 * `batch.failures`, and optional `batch.error` to produce a crisp 1-line
 * actionable recovery hint.
 */
export function deriveBatchFailureHint(
  batch: BatchFailureHintInput | null | undefined,
): string {
  if (!batch) return HINT_GENERIC;

  const candidates: string[] = [];
  if (Array.isArray(batch.items)) {
    for (const item of batch.items) {
      if (item?.status === "failed" && typeof item.error === "string" && item.error.trim()) {
        candidates.push(item.error);
      }
    }
    for (const item of batch.items) {
      if (item?.status !== "failed" && typeof item?.error === "string" && item.error.trim()) {
        candidates.push(item.error);
      }
    }
  }
  if (Array.isArray(batch.failures)) {
    for (const failure of batch.failures) {
      if (typeof failure?.error === "string" && failure.error.trim()) {
        candidates.push(failure.error);
      }
    }
  }
  if (typeof batch.error === "string" && batch.error.trim()) {
    candidates.push(batch.error);
  }

  for (const text of candidates) {
    const specific = classifyBatchErrorText(text);
    if (specific) return specific;
  }

  return HINT_GENERIC;
}

function classifyBatchTopFailureError(errorText: string): BatchTopFailureDiagnosis {
  const msg = errorText.trim().toLowerCase();
  if (!msg) {
    return {
      category: "other",
      label: "Pipeline error",
      hint: "Retry failed runs or check engine health.",
      showSettings: false,
    };
  }
  if (
    /yfinance|yahoo|edgar|sec filing|market data|fetch failed/.test(msg)
  ) {
    return {
      category: "data_fetch",
      label: "Market data fetch",
      hint: "Upstream quote or news feed timed out; retry.",
      showSettings: false,
    };
  }
  if (/validation failed|needs_review|claim check/.test(msg)) {
    return {
      category: "validation",
      label: "Claim validation",
      hint: "Verification flagged numbers; rerun to refresh.",
      showSettings: false,
    };
  }
  if (
    /\b429\b|rate[\s_-]?limit|too many requests|quota|key limit exceeded|credit|overloaded/.test(
      msg,
    )
  ) {
    return {
      category: "rate_limit",
      label: "Rate limit / quota",
      hint: "Wait 30s or switch to a free/local model.",
      showSettings: true,
    };
  }
  if (
    /\b401\b|\b403\b|unauthorized|forbidden|api[\s_-]?key|invalid key|authentication|auth failed|auth issue|disable_deepseek/.test(
      msg,
    )
  ) {
    return {
      category: "auth",
      label: "Auth / API key",
      hint: "Verify your API key in Settings.",
      showSettings: true,
    };
  }
  if (
    /cannot connect to local engine|engine offline|provider offline|ollama.*(?:offline|down|unreachable|not running)|(?:offline|unreachable).*ollama|connection refused|econnrefused|winerror 10061|connecterror|connection error|cannot reach|11434|name resolution/.test(
      msg,
    )
  ) {
    return {
      category: "provider_offline",
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
      showSettings: true,
    };
  }
  if (/timeout|timed out|deadline|\b504\b/.test(msg)) {
    return {
      category: "timeout",
      label: "Model timeout",
      hint: "Retry or choose a faster model.",
      showSettings: true,
    };
  }
  if (/ollama|offline/.test(msg)) {
    return {
      category: "provider_offline",
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
      showSettings: true,
    };
  }
  return {
    category: "other",
    label: "Pipeline error",
    hint: "Retry failed runs or check engine health.",
    showSettings: false,
  };
}

function inferDiagnosisCategoryFromLabel(
  label: string,
): BatchTopFailureDiagnosis["category"] {
  const norm = label.trim().toLowerCase();
  if (/market data|data fetch/.test(norm)) return "data_fetch";
  if (/claim validation|validation/.test(norm)) return "validation";
  if (/rate[\s_-]?limit|quota|credit/.test(norm)) return "rate_limit";
  if (/auth|api[\s_-]?key/.test(norm)) return "auth";
  if (/engine offline|provider offline|ollama/.test(norm)) {
    return "provider_offline";
  }
  if (/timeout/.test(norm)) return "timeout";
  return "other";
}

function isSettingsRelatedDiagnosis(label: string, hint: string): boolean {
  const normLabel = label.trim().toLowerCase();
  if (
    /market data|data fetch|claim validation|validation|pipeline error/.test(
      normLabel,
    )
  ) {
    return false;
  }
  const combined = `${normLabel} ${hint.trim().toLowerCase()}`;
  return /engine offline|provider offline|ollama|auth|api[\s_-]?key|model timeout|timeout|rate[\s_-]?limit|quota|credit|switch provider|settings/.test(
    combined,
  );
}

/**
 * Pure reliability percentage helper for terminal batches (`0..100`, 1 decimal).
 * Returns `null` while the batch is active or when there are 0 terminal items.
 */
export function deriveBatchReliabilityPct(
  batch: Pick<
    BatchProgressView,
    "status" | "done_count" | "failed_count" | "reliability_pct"
  >,
): number | null {
  if (ACTIVE.has(batch.status)) {
    return null;
  }
  if (
    typeof batch.reliability_pct === "number" &&
    Number.isFinite(batch.reliability_pct)
  ) {
    return Math.max(
      0,
      Math.min(100, Math.round(batch.reliability_pct * 10) / 10),
    );
  }
  const doneCount = Number.isFinite(batch.done_count)
    ? Math.max(0, batch.done_count)
    : 0;
  const failedCount = Number.isFinite(batch.failed_count)
    ? Math.max(0, batch.failed_count)
    : 0;
  const terminal = doneCount + failedCount;
  if (terminal <= 0) return null;
  return Math.round((doneCount / terminal) * 1000) / 10;
}

/**
 * Resolves the single-line top failure diagnosis from server-provided
 * `top_failure_label`/`top_failure_hint` or client-side frequency fallback
 * across failed items. Returns `null` when there are 0 failed items.
 */
export function deriveBatchTopFailure(
  batch: Pick<
    BatchProgressView,
    | "failed_count"
    | "items"
    | "failures"
    | "top_failure_label"
    | "top_failure_hint"
  >,
): BatchTopFailureDiagnosis | null {
  const failedItems = Array.isArray(batch.items)
    ? batch.items.filter((item) => item?.status === "failed")
    : [];
  const hasFailures =
    (Number.isFinite(batch.failed_count) && batch.failed_count > 0) ||
    failedItems.length > 0 ||
    (Array.isArray(batch.failures) && batch.failures.length > 0);
  if (!hasFailures) return null;

  const serverLabel =
    typeof batch.top_failure_label === "string"
      ? batch.top_failure_label.trim()
      : "";
  const serverHint =
    typeof batch.top_failure_hint === "string"
      ? batch.top_failure_hint.trim()
      : "";
  if (serverLabel) {
    return {
      category: inferDiagnosisCategoryFromLabel(serverLabel),
      label: serverLabel,
      hint: serverHint,
      showSettings: isSettingsRelatedDiagnosis(serverLabel, serverHint),
    };
  }

  const rawErrors: string[] = [];
  for (const item of failedItems) {
    if (typeof item.error === "string" && item.error.trim()) {
      rawErrors.push(item.error.trim());
    }
  }
  if (rawErrors.length === 0 && Array.isArray(batch.failures)) {
    for (const failure of batch.failures) {
      if (typeof failure?.error === "string" && failure.error.trim()) {
        rawErrors.push(failure.error.trim());
      }
    }
  }
  if (rawErrors.length === 0) return null;

  const buckets = new Map<
    BatchTopFailureDiagnosis["category"],
    { count: number; diagnosis: BatchTopFailureDiagnosis }
  >();
  for (const raw of rawErrors) {
    const diagnosis = classifyBatchTopFailureError(raw);
    const existing = buckets.get(diagnosis.category);
    if (existing) {
      existing.count += 1;
    } else {
      buckets.set(diagnosis.category, { count: 1, diagnosis });
    }
  }

  let best: { count: number; diagnosis: BatchTopFailureDiagnosis } | null = null;
  for (const entry of buckets.values()) {
    if (
      !best ||
      entry.count > best.count ||
      (entry.count === best.count &&
        best.diagnosis.category === "other" &&
        entry.diagnosis.category !== "other")
    ) {
      best = entry;
    }
  }
  return best ? best.diagnosis : null;
}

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
    queryFn: () => api.fetchBatch(batchId as string),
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

function formatDigestKindLabel(kind: string): string {
  const cleaned = collapseInlineText(kind).replace(/[_-]+/g, " ");
  if (!cleaned) return "";
  return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Pure deterministic filter for batch signal-change digest entries by kind.
 * Normalizes `kindFilter` via `trim().toLowerCase()`; `"all"` or empty returns
 * a shallow copy of all entries without mutating the input array.
 */
export function filterBatchDigestChanges(
  digest: readonly BatchDigestChange[] | null | undefined,
  kindFilter: string,
): BatchDigestChange[] {
  if (!digest || digest.length === 0) return [];
  const normalizedKind = (kindFilter ?? "").trim().toLowerCase();
  if (!normalizedKind || normalizedKind === "all") {
    return digest.slice();
  }
  return digest.filter(
    (change) => (change.kind ?? "").trim().toLowerCase() === normalizedKind,
  );
}

/**
 * Generates an institutional Markdown batch scan digest with status header,
 * progress counts, optional spend, signal-change digest bullets, and failure bullets.
 * Optional `options.kindFilter` scopes the Signal Changes section cleanly while
 * keeping omitted / `"all"` output byte-for-byte identical.
 */
export function buildBatchProgressMarkdown(
  batch: PipelineBatchView,
  options?: { kindFilter?: string },
): string {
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

  const normalizedKindFilter = collapseInlineText(
    options?.kindFilter ?? "",
  ).toLowerCase();
  const isKindFiltered =
    normalizedKindFilter.length > 0 && normalizedKindFilter !== "all";

  if (batch.digest?.length) {
    const digestEntries = isKindFiltered
      ? filterBatchDigestChanges(batch.digest, normalizedKindFilter)
      : batch.digest;

    if (isKindFiltered) {
      lines.push(
        "",
        `## Signal Changes (filter: ${normalizedKindFilter} · ${digestEntries.length} of ${batch.digest.length})`,
        "",
      );
      if (digestEntries.length === 0) {
        lines.push(`- _No signal changes matching "${normalizedKindFilter}"._`);
      } else {
        for (const change of digestEntries) {
          const ticker = collapseInlineText(change.ticker);
          const horizon = collapseInlineText(change.horizon);
          const kind = collapseInlineText(change.kind);
          const fromLabel = change.from?.trim() || "new";
          const toLabel = collapseInlineText(change.to);
          lines.push(`- **${ticker}** (${horizon}, ${kind}): ${fromLabel} → ${toLabel}`);
        }
      }
    } else {
      lines.push("", "## Signal Changes", "");
      for (const change of digestEntries) {
        const ticker = collapseInlineText(change.ticker);
        const horizon = collapseInlineText(change.horizon);
        const kind = collapseInlineText(change.kind);
        const fromLabel = change.from?.trim() || "new";
        const toLabel = collapseInlineText(change.to);
        lines.push(`- **${ticker}** (${horizon}, ${kind}): ${fromLabel} → ${toLabel}`);
      }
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

function sanitizeFailureReason(raw: string | null | undefined): string {
  const collapsed = collapseInlineText(typeof raw === "string" ? raw : "");
  if (!collapsed) return "failed";
  const redacted = collapsed
    .replace(LOCAL_PATH_REDACT_RE, "[redacted-path]")
    .replace(SECRET_TOKEN_REDACT_RE, "[redacted-secret]");
  if (redacted.length <= FAILURE_REASON_MAX_CHARS) {
    return redacted;
  }
  return `${redacted.slice(0, FAILURE_REASON_MAX_CHARS - 1).trimEnd()}…`;
}

function collectUniqueFailureEntries(
  batch: Pick<BatchProgressView, "failures" | "items">,
): Array<{ ticker: string; reason: string }> {
  const entries: Array<{ ticker: string; reason: string }> = [];
  const indexByTicker = new Map<string, number>();

  const record = (rawTicker: string | null | undefined, rawError: string | null | undefined) => {
    const ticker = collapseInlineText(typeof rawTicker === "string" ? rawTicker : "");
    if (!ticker) return;
    const key = ticker.toUpperCase();
    const reason = sanitizeFailureReason(rawError);
    const existingIdx = indexByTicker.get(key);
    if (existingIdx !== undefined) {
      if (entries[existingIdx].reason === "failed" && reason !== "failed") {
        entries[existingIdx] = { ticker: entries[existingIdx].ticker, reason };
      }
      return;
    }
    indexByTicker.set(key, entries.length);
    entries.push({ ticker, reason });
  };

  if (Array.isArray(batch.failures)) {
    for (const failure of batch.failures) {
      record(failure?.ticker, failure?.error);
    }
  }
  if (Array.isArray(batch.items)) {
    for (const item of batch.items) {
      if (item?.status === "failed") {
        record(item.ticker, item.error);
      }
    }
  }

  return entries;
}

/**
 * Generates a concise, privacy-safe Markdown failure diagnostic report for a
 * pipeline batch, including batch ID, status, completed/failed/skipped counts,
 * top failure diagnosis (`label` + `hint`), and capped failed-ticker bullets.
 */
export function buildBatchFailureReportMarkdown(batch: BatchProgressView): string {
  const safeId = collapseInlineText(batch.id || "") || "unknown";
  const safeStatus = collapseInlineText(batch.status || "") || "unknown";
  const completedCount = Number.isFinite(batch.done_count)
    ? Math.max(0, Math.trunc(batch.done_count))
    : 0;
  const failedCount = Number.isFinite(batch.failed_count)
    ? Math.max(0, Math.trunc(batch.failed_count))
    : 0;
  const skippedCount = Number.isFinite(batch.skipped_count)
    ? Math.max(0, Math.trunc(batch.skipped_count))
    : 0;
  const stockCount = Number.isFinite(batch.stock_count)
    ? Math.max(0, Math.trunc(batch.stock_count))
    : 0;

  const failedEntries = collectUniqueFailureEntries(batch);
  const effectiveFailedCount = Math.max(failedCount, failedEntries.length);
  const topFailure = deriveBatchTopFailure(batch);

  const lines: string[] = [
    "# MarketPulse Batch Failure Report",
    "",
    `- **Batch ID:** \`${safeId}\``,
    `- **Status:** ${safeStatus}`,
    `- **Counts:** ${completedCount} completed · ${failedCount} failed · ${skippedCount} skipped (of ${stockCount} stocks)`,
  ];

  if (topFailure) {
    const label = collapseInlineText(topFailure.label);
    const hint = collapseInlineText(topFailure.hint);
    lines.push(
      hint
        ? `- **Top Diagnosis:** ${label} — ${hint}`
        : `- **Top Diagnosis:** ${label}`,
    );
  } else if (effectiveFailedCount > 0) {
    lines.push(
      `- **Top Diagnosis:** Pipeline error — ${deriveBatchFailureHint(batch)}`,
    );
  }

  lines.push("", `## Failed Tickers (${failedEntries.length})`, "");
  if (failedEntries.length === 0) {
    lines.push(
      effectiveFailedCount > 0
        ? "- _No per-ticker error details recorded._"
        : "- _No failed tickers recorded._",
    );
  } else {
    const capped = failedEntries.slice(0, FAILURE_REPORT_MAX_ITEMS);
    for (const entry of capped) {
      lines.push(`- **${entry.ticker}**: ${entry.reason}`);
    }
    const overflow = failedEntries.length - capped.length;
    if (overflow > 0) {
      lines.push(
        `- _…and ${overflow} more failed ticker${overflow === 1 ? "" : "s"}._`,
      );
    }
  }

  return lines.join("\n");
}

export function BatchProgress({
  batch,
  onRetry,
  onCancel,
}: {
  batch: BatchProgressView;
  onRetry?: () => void;
  onCancel?: () => void;
}) {
  const ambientQueryClient = useContext(QueryClientContext);
  const [copiedBatchId, setCopiedBatchId] = useState<string | null>(null);
  const [copiedFailuresBatchId, setCopiedFailuresBatchId] = useState<
    string | null
  >(null);
  const [kindFilterState, setKindFilterState] = useState<{
    batchId: string;
    kind: string;
  }>({
    batchId: batch.id,
    kind: "all",
  });
  const [expandedState, setExpandedState] = useState<{
    batchId: string;
    expanded: boolean;
  }>({
    batchId: batch.id,
    expanded: false,
  });
  const [retryingFailed, setRetryingFailed] = useState(false);
  const [retryFeedback, setRetryFeedback] = useState<{
    batchId: string;
    kind: "ok" | "error";
    message: string;
  } | null>(null);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyFailuresResetTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const retryResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryInFlightRef = useRef(false);
  const isMountedRef = useRef(true);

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

  const items = batch.items ?? [];
  const running = items.filter((item) => item.status === "running");
  const failedItems = items.filter((item) => item?.status === "failed");
  const queued = items.filter((item) => item.status === "queued").length;
  const done = batch.done_count + batch.skipped_count;
  const active = ACTIVE.has(batch.status);
  const eta =
    batch.eta_seconds == null
      ? null
      : `${Math.max(1, Math.ceil(batch.eta_seconds / 60))} min`;
  const progressPct = computeBatchProgressPct(batch);
  const digest = batch.digest ?? [];
  const canCopyDigest = done > 0 || batch.failed_count > 0 || digest.length > 0;
  const copiedDigest = copiedBatchId === batch.id;
  const canCopyFailures =
    failedItems.length > 0 ||
    (Number.isFinite(batch.failed_count) && batch.failed_count > 0) ||
    (Array.isArray(batch.failures) && batch.failures.length > 0);
  const copiedFailures = copiedFailuresBatchId === batch.id;

  const distinctKinds: { kind: string; label: string; count: number }[] = [];
  const kindCounts = new Map<
    string,
    { kind: string; label: string; count: number }
  >();
  for (const change of digest) {
    const normalizedKind = (change.kind ?? "").trim().toLowerCase();
    if (!normalizedKind) continue;
    const existing = kindCounts.get(normalizedKind);
    if (existing) {
      existing.count += 1;
    } else {
      const entry = {
        kind: normalizedKind,
        label: formatDigestKindLabel(normalizedKind),
        count: 1,
      };
      kindCounts.set(normalizedKind, entry);
      distinctKinds.push(entry);
    }
  }

  const showDigestFilter = distinctKinds.length >= 2;
  const scopedKindFilter =
    kindFilterState.batchId === batch.id ? kindFilterState.kind : "all";
  const effectiveKindFilter =
    showDigestFilter &&
    scopedKindFilter !== "all" &&
    kindCounts.has(scopedKindFilter)
      ? scopedKindFilter
      : "all";

  const filteredDigest =
    effectiveKindFilter === "all"
      ? digest
      : filterBatchDigestChanges(digest, effectiveKindFilter);

  const isDigestExpanded =
    expandedState.batchId === batch.id &&
    expandedState.expanded &&
    filteredDigest.length > DIGEST_PREVIEW_LIMIT;

  const visibleDigest = isDigestExpanded
    ? filteredDigest
    : filteredDigest.slice(0, DIGEST_PREVIEW_LIMIT);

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

  const showFailureRecovery =
    !active && (canCopyFailures || batch.status === "failed");
  const failureHint = showFailureRecovery ? deriveBatchFailureHint(batch) : null;
  const reliabilityPct = deriveBatchReliabilityPct(batch);
  const reliabilityTone: "emerald" | "gold" | "rose" | null =
    reliabilityPct == null
      ? null
      : reliabilityPct >= 90
        ? "emerald"
        : reliabilityPct >= 70
          ? "gold"
          : "rose";
  const reliabilityLabel =
    reliabilityPct == null
      ? null
      : `${Number.isInteger(reliabilityPct) ? reliabilityPct : reliabilityPct.toFixed(1)}% reliable`;
  const topFailure = deriveBatchTopFailure(batch);
  const retryLimit = Math.max(1, batch.failed_count);
  const hasRetryApi = getRetryFailedPipelineRuns() !== null;
  const canSelfRetry = !onRetry && Boolean(ambientQueryClient) && hasRetryApi;
  const activeRetryFeedback =
    retryFeedback?.batchId === batch.id ? retryFeedback : null;

  function handleSelectKindFilter(nextKind: string) {
    setKindFilterState({ batchId: batch.id, kind: nextKind });
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
    setCopiedBatchId(null);
    playDeskSound("tick");
  }

  function handleToggleDigestExpand() {
    setExpandedState({ batchId: batch.id, expanded: !isDigestExpanded });
    playDeskSound("tick");
  }

  async function handleCopyDigest() {
    const markdown =
      effectiveKindFilter !== "all"
        ? buildBatchProgressMarkdown(batch, { kindFilter: effectiveKindFilter })
        : buildBatchProgressMarkdown(batch);
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    const targetBatchId = batch.id;
    setCopiedBatchId(targetBatchId);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = setTimeout(() => {
      copyResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedBatchId((current) =>
          current === targetBatchId ? null : current,
        );
      }
    }, 2000);
  }

  async function handleCopyFailures() {
    if (!canCopyFailures) return;
    const markdown = buildBatchFailureReportMarkdown(batch);
    if (!markdown) return;
    let ok = false;
    try {
      ok = await copyTextToClipboard(markdown);
    } catch {
      return;
    }
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    const targetBatchId = batch.id;
    setCopiedFailuresBatchId(targetBatchId);
    if (copyFailuresResetTimerRef.current !== null) {
      clearTimeout(copyFailuresResetTimerRef.current);
    }
    copyFailuresResetTimerRef.current = setTimeout(() => {
      copyFailuresResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedFailuresBatchId((current) =>
          current === targetBatchId ? null : current,
        );
      }
    }, 2000);
  }

  function handleRetry() {
    if (!onRetry) return;
    playDeskSound("tick");
    onRetry();
  }

  function handleCancel() {
    if (!onCancel || batch.status === "cancelling") return;
    playDeskSound("tick");
    onCancel();
  }

  async function handleRetryFailedRuns() {
    if (retryInFlightRef.current || retryingFailed) return;
    const retryFn = getRetryFailedPipelineRuns();
    if (!retryFn) return;
    const targetBatchId = batch.id;
    const limit = Math.max(1, batch.failed_count);
    retryInFlightRef.current = true;
    setRetryingFailed(true);
    setRetryFeedback(null);
    if (retryResetTimerRef.current !== null) {
      clearTimeout(retryResetTimerRef.current);
      retryResetTimerRef.current = null;
    }
    playDeskSound("tick");
    try {
      const res = await retryFn({ limit });
      if (!isMountedRef.current) return;
      const count =
        typeof res?.retried_count === "number" &&
        Number.isFinite(res.retried_count)
          ? res.retried_count
          : limit;
      setRetryFeedback({
        batchId: targetBatchId,
        kind: "ok",
        message: `Retried ${count}`,
      });
      if (ambientQueryClient) {
        void ambientQueryClient.invalidateQueries({
          queryKey: ["pipeline-runs"],
        });
        void ambientQueryClient.invalidateQueries({
          queryKey: ["pipeline-trust"],
        });
        void ambientQueryClient.invalidateQueries({
          queryKey: ["pipeline-batch", targetBatchId],
        });
      }
      retryResetTimerRef.current = setTimeout(() => {
        retryResetTimerRef.current = null;
        if (isMountedRef.current) {
          setRetryFeedback((current) =>
            current?.batchId === targetBatchId && current.kind === "ok"
              ? null
              : current,
          );
        }
      }, 4000);
    } catch (err) {
      if (!isMountedRef.current) return;
      const detail =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : "Could not retry failed stocks. Check Settings.";
      setRetryFeedback({
        batchId: targetBatchId,
        kind: "error",
        message: detail,
      });
    } finally {
      retryInFlightRef.current = false;
      if (isMountedRef.current) {
        setRetryingFailed(false);
      }
    }
  }

  return (
    <section
      data-testid="batch-progress-card"
      className="min-w-0 max-w-full space-y-3 rounded-2xl border border-[var(--al-outline)] bg-white p-4 text-sm shadow-xs dark:bg-[#161e2e]"
      aria-live="polite"
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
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
          {reliabilityLabel && reliabilityTone ? (
            <span
              data-testid="batch-reliability-pill"
              data-tone={reliabilityTone}
              className={cn(
                "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums leading-tight",
                reliabilityTone === "emerald"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0f2922] dark:text-emerald-200"
                  : reliabilityTone === "gold"
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200",
              )}
            >
              {reliabilityLabel}
            </span>
          ) : null}
        </div>

        {canCopyDigest ||
        (onRetry && batch.failed_count > 0 && !active) ||
        (onCancel && active) ? (
          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 print:hidden">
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
                  "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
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

            {onCancel && active ? (
              <button
                type="button"
                data-testid="batch-cancel-btn"
                disabled={batch.status === "cancelling"}
                onClick={handleCancel}
                className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 transition-colors hover:border-rose-400 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-rose-800 dark:bg-[#2a1218] dark:text-rose-200 dark:hover:bg-[#3a1820]"
              >
                <span>
                  {batch.status === "cancelling" ? "Cancelling…" : "Cancel"}
                </span>
              </button>
            ) : null}

            {onRetry && batch.failed_count > 0 && !active ? (
              <button
                type="button"
                data-testid="batch-retry-failed-btn"
                onClick={handleRetry}
                className="print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 transition-colors hover:border-rose-400 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-rose-800 dark:bg-[#2a1218] dark:text-rose-200 dark:hover:bg-[#3a1820]"
              >
                <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                <span>Retry failed</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="min-w-0 max-w-full space-y-1.5">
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

        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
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

      {topFailure ? (
        <div
          data-testid="batch-top-failure-banner"
          role="status"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-100"
        >
          <div className="flex min-w-0 max-w-full flex-1 items-center gap-2">
            <AlertCircle
              className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden
            />
            <p className="min-w-0 break-words leading-snug">
              <span className="font-semibold">
                {`Top error: ${topFailure.label}`}
              </span>
              {topFailure.hint ? (
                <span className="text-rose-800 dark:text-rose-200">
                  {` — ${topFailure.hint}`}
                </span>
              ) : null}
            </p>
          </div>
          {topFailure.showSettings ? (
            <Link
              href="/settings"
              data-testid="batch-failure-settings-link"
              className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-rose-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-rose-800 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
            >
              Settings →
            </Link>
          ) : null}
        </div>
      ) : null}

      {showFailureRecovery && failureHint ? (
        <div
          data-testid="batch-failure-recovery-bar"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs dark:border-rose-800 dark:bg-[#2a1219]"
        >
          <div className="flex min-w-0 max-w-full flex-1 items-center gap-2 text-rose-900 dark:text-rose-100">
            <AlertCircle
              className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden
            />
            <span
              data-testid="batch-failure-hint"
              className="min-w-0 break-words font-medium leading-snug"
            >
              {failureHint}
            </span>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {canSelfRetry ? (
              <button
                type="button"
                data-testid="batch-retry-failed-btn"
                disabled={retryingFailed}
                onClick={() => void handleRetryFailedRuns()}
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fcf2d3] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
              >
                {retryingFailed ? (
                  <>
                    <Loader2
                      className="size-3.5 shrink-0 animate-spin"
                      aria-hidden
                    />
                    <span>Retrying…</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                    <span>{`Retry Failed (${retryLimit})`}</span>
                  </>
                )}
              </button>
            ) : null}

            {activeRetryFeedback?.kind === "ok" ? (
              <span
                data-testid="batch-retry-feedback"
                role="status"
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200"
              >
                <Check className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{activeRetryFeedback.message}</span>
              </span>
            ) : null}

            {canCopyFailures ? (
              <button
                type="button"
                data-testid="batch-copy-failures-btn"
                onClick={() => void handleCopyFailures()}
                aria-label={
                  copiedFailures
                    ? "Copied batch failure report"
                    : "Copy failed tickers report as Markdown"
                }
                title="Copy Failures (.md)"
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  copiedFailures
                    ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                    : "border-rose-300 bg-white text-rose-800 hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                )}
              >
                {copiedFailures ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 shrink-0" aria-hidden />
                    <span>Copy Failures</span>
                  </>
                )}
              </button>
            ) : null}

            <Link
              href="/settings"
              data-testid="batch-settings-link"
              className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-200 dark:hover:text-white"
            >
              Settings →
            </Link>

            <Link
              href="/observability"
              data-testid="batch-telemetry-link"
              className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-200 dark:hover:text-white"
            >
              Telemetry →
            </Link>
          </div>

          {activeRetryFeedback?.kind === "error" ? (
            <div
              data-testid="batch-retry-error"
              role="alert"
              className="flex w-full min-w-0 max-w-full items-start gap-1.5 rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200"
            >
              <AlertCircle
                className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
                aria-hidden
              />
              <span className="min-w-0 break-words">
                {activeRetryFeedback.message}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {running.length ? (
        <ul className="flex min-w-0 max-w-full flex-wrap gap-1.5" aria-label="Running stocks">
          {running.map((item) => (
            <li key={item.ticker} className="min-w-0 max-w-full">
              <Link
                href={`/tickers?ticker=${encodeURIComponent(item.ticker)}`}
                data-testid={`batch-running-link-${item.ticker}`}
                className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fcf2d3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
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

      {digest.length ? (
        <div className="min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-2.5 dark:bg-[#0f172a]">
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Signal Changes
            </p>
            {showDigestFilter ? (
              <div
                data-testid="batch-digest-filter"
                role="group"
                aria-label="Filter signal changes by kind"
                className="print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  data-testid="batch-digest-filter-all"
                  aria-pressed={effectiveKindFilter === "all"}
                  onClick={() => handleSelectKindFilter("all")}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    effectiveKindFilter === "all"
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white",
                  )}
                >
                  {`All (${digest.length})`}
                </button>
                {distinctKinds.map((entry) => {
                  const isActive = effectiveKindFilter === entry.kind;
                  return (
                    <button
                      key={entry.kind}
                      type="button"
                      data-testid={`batch-digest-filter-${entry.kind}`}
                      aria-pressed={isActive}
                      onClick={() => handleSelectKindFilter(entry.kind)}
                      className={cn(
                        "inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-white text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white",
                      )}
                    >
                      {`${entry.label} (${entry.count})`}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <ul
            data-testid="batch-digest-list"
            className="min-w-0 max-w-full space-y-1 text-xs"
          >
            {visibleDigest.map((change, index) => (
              <li
                key={`${change.ticker}-${change.horizon}-${change.kind}-${index}`}
                className="flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-700 dark:text-slate-200"
              >
                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {change.kind}
                </span>
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(change.ticker)}`}
                  data-testid={`batch-digest-link-${change.ticker}`}
                  className="inline-flex items-center gap-0.5 rounded-sm font-mono font-semibold text-foreground transition-colors hover:text-[var(--al-gold)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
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

          {filteredDigest.length > DIGEST_PREVIEW_LIMIT ? (
            <div className="print:hidden flex min-w-0 max-w-full flex-wrap items-center pt-0.5">
              <button
                type="button"
                data-testid="batch-digest-expand-btn"
                aria-expanded={isDigestExpanded}
                onClick={handleToggleDigestExpand}
                className="print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-200 dark:hover:text-white"
              >
                {isDigestExpanded
                  ? "Show fewer"
                  : `Show all ${filteredDigest.length}`}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {batch.failures?.length ? (
        <div
          data-testid="batch-failures-list"
          className="min-w-0 max-w-full space-y-1.5 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-900 dark:border-rose-900 dark:bg-[#2a1218] dark:text-rose-200"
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
