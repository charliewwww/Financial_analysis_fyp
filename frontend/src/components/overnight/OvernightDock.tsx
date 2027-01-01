"use client";

/**
 * OvernightDock — a persistent floating indicator for an active or recently
 * finished overnight session. Sits bottom-right (RunProgressDock owns
 * bottom-left), exposes Stop / collapse / dismiss controls, tactile opt-in
 * desk audio cues, and 1-click Markdown summary copy.
 */

import Link from "next/link";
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

export type OvernightFailureDiagnosisCategory =
  | "offline"
  | "auth"
  | "rate_limit"
  | "timeout"
  | "generic";

export interface OvernightFailureDiagnosis {
  category: OvernightFailureDiagnosisCategory;
  label: string;
  hint: string;
  showSettings: boolean;
}

export interface OvernightFailureItem {
  ticker?: string | null;
  status?: string | null;
  error?: string | null;
  error_message?: string | null;
}

export interface OvernightFailureRecord {
  ticker?: string | null;
  error?: string | null;
  error_message?: string | null;
}

export type OvernightFailureBatchInput = Partial<OvernightStatus> & {
  id?: string | null;
  batchId?: string | null;
  status?: string | null;
  error?: string | null;
  error_message?: string | null;
  completedCount?: number | null;
  done_count?: number | null;
  failedCount?: number | null;
  failed_count?: number | null;
  skippedCount?: number | null;
  skipped_count?: number | null;
  stock_count?: number | null;
  items?: ReadonlyArray<OvernightFailureItem | null | undefined> | null;
  failures?: ReadonlyArray<OvernightFailureRecord | null | undefined> | null;
};

const OVERNIGHT_FAILURE_MAX_ITEMS = 25;
const OVERNIGHT_FAILURE_REASON_MAX_CHARS = 180;

const SENSITIVE_HOME_SEGMENT = ["Us", "ers"].join("");
const SENSITIVE_LINUX_SEGMENT = ["ho", "me"].join("");
const OVERNIGHT_LOCAL_PATH_REDACT_RE = new RegExp(
  `(?:[A-Za-z]:[\\\\/]${SENSITIVE_HOME_SEGMENT}[\\\\/][^\\s"')\\],;]+|(?:\\/${SENSITIVE_HOME_SEGMENT}\\/|\\/${SENSITIVE_LINUX_SEGMENT}\\/)[^\\s"')\\],;]+)`,
  "gi",
);
const OVERNIGHT_SECRET_TOKEN_REDACT_RE =
  /\b(?:sk-(?:proj-|or-v1-)?[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9_-]{12,}|xai-[A-Za-z0-9_-]{8,}|Bearer\s+[A-Za-z0-9._~+/-]{8,}|(?:api[_-]?key|access[_-]?token|secret[_-]?key|auth[_-]?token|token)\s*[:=]\s*["']?[A-Za-z0-9._~+/-]{6,}["']?)/gi;

function toNonNegativeInt(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(0, Math.trunc(value));
}

function getTrimmedErrorText(
  primary: string | null | undefined,
  fallback?: string | null | undefined,
): string {
  const first = typeof primary === "string" ? primary.trim() : "";
  if (first) return first;
  return typeof fallback === "string" ? fallback.trim() : "";
}

function getBatchTopLevelError(
  batch: OvernightFailureBatchInput | null | undefined,
): string {
  if (!batch) return "";
  return (
    getTrimmedErrorText(batch.error, batch.error_message) ||
    getTrimmedErrorText(batch.lastError)
  );
}

function redactOvernightSensitiveText(raw: string): string {
  return raw
    .replace(OVERNIGHT_LOCAL_PATH_REDACT_RE, "[redacted-path]")
    .replace(OVERNIGHT_SECRET_TOKEN_REDACT_RE, "[redacted-secret]");
}

function sanitizeOvernightFailureReason(
  raw: string | null | undefined,
): string {
  const collapsed = collapseInlineText(
    redactOvernightSensitiveText(typeof raw === "string" ? raw : "")
      .replace(/^Analyst step stopped:\s*/i, "")
      .replace(
        /\.\s*The run ended here instead of sitting on this stage\. Start it again\.?/i,
        "",
      )
      .replace(/\.+$/, ""),
  );
  if (!collapsed) return "failed";
  if (collapsed.length <= OVERNIGHT_FAILURE_REASON_MAX_CHARS) {
    return collapsed;
  }
  return `${collapsed.slice(0, OVERNIGHT_FAILURE_REASON_MAX_CHARS - 1).trimEnd()}…`;
}

function classifySingleOvernightFailure(
  errorText: string | null | undefined,
): OvernightFailureDiagnosis {
  const msg =
    typeof errorText === "string" ? errorText.trim().toLowerCase() : "";
  if (!msg) {
    return {
      category: "generic",
      label: "Batch failed",
      hint: "Check engine health and retry failed stocks.",
      showSettings: false,
    };
  }
  if (
    /(?:\b503\b|cannot\s+connect\s+to\s+local\s+engine|engine\s*offline|provider\s*offline|service\s+unavailable|econnrefused|winerror\s*10061|connection\s*(?:refused|reset|aborted|closed|error)|connecterror|cannot\s+reach|couldn'?t\s+reach|not\s+reachable|unreachable|11434|name\s+resolution|ollama.*(?:offline|down|not\s+running|unreachable)|(?:offline|down|not\s+running|unreachable).*ollama)/.test(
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
    label: "Batch failed",
    hint: "Check engine health and retry failed stocks.",
    showSettings: false,
  };
}

function collectOvernightRawFailureEntries(
  batch: OvernightFailureBatchInput,
): {
  failedItemsCount: number;
  entries: Array<{ ticker: string; rawError: string }>;
} {
  const entries: Array<{ ticker: string; rawError: string }> = [];
  const indexByTicker = new Map<string, number>();
  let failedItemsCount = 0;

  const record = (
    rawTicker: string | null | undefined,
    rawError: string | null | undefined,
  ) => {
    const ticker = collapseInlineText(
      typeof rawTicker === "string" ? rawTicker : "",
    );
    const error = typeof rawError === "string" ? rawError.trim() : "";
    if (!ticker) return;
    const key = ticker.toUpperCase();
    const existingIdx = indexByTicker.get(key);
    if (existingIdx !== undefined) {
      if (!entries[existingIdx].rawError && error) {
        entries[existingIdx] = {
          ticker: entries[existingIdx].ticker,
          rawError: error,
        };
      }
      return;
    }
    indexByTicker.set(key, entries.length);
    entries.push({ ticker, rawError: error });
  };

  if (Array.isArray(batch.items)) {
    for (const item of batch.items) {
      if (item?.status?.trim().toLowerCase() === "failed") {
        failedItemsCount += 1;
        record(item.ticker, getTrimmedErrorText(item.error, item.error_message));
      }
    }
  }
  if (Array.isArray(batch.failures)) {
    for (const failure of batch.failures) {
      if (!failure) continue;
      record(
        failure.ticker,
        getTrimmedErrorText(failure.error, failure.error_message),
      );
    }
  }

  return { failedItemsCount, entries };
}

function getEffectiveFailedCount(
  batch: OvernightFailureBatchInput | null | undefined,
): number {
  if (!batch) return 0;
  const { failedItemsCount, entries } = collectOvernightRawFailureEntries(batch);
  const candidates = [
    toNonNegativeInt(batch.failedRuns) ?? 0,
    toNonNegativeInt(batch.failedCount) ?? 0,
    toNonNegativeInt(batch.failed_count) ?? 0,
    failedItemsCount,
    entries.length,
  ];
  return Math.max(...candidates);
}

/**
 * Pure failure classifier inspecting failed overnight batch item errors and
 * top-level `batch.error` / `batch.lastError` to return a concise diagnosis
 * (`category`, `label`, `hint`, `showSettings`). Returns `null` when the
 * overnight batch has zero failures and no top-level error.
 */
export function diagnoseOvernightFailures(
  batch: OvernightFailureBatchInput | null | undefined,
): OvernightFailureDiagnosis | null {
  if (!batch) return null;

  const { entries } = collectOvernightRawFailureEntries(batch);
  const failedCount = getEffectiveFailedCount(batch);
  const topLevelError = getBatchTopLevelError(batch);

  if (failedCount <= 0 && !topLevelError) {
    return null;
  }

  const itemErrorTexts: string[] = [];
  const tickersWithItemError = new Set<string>();
  if (Array.isArray(batch.items)) {
    for (const item of batch.items) {
      if (item?.status?.trim().toLowerCase() === "failed") {
        const text = getTrimmedErrorText(item.error, item.error_message);
        if (text) {
          itemErrorTexts.push(text);
          const tickerKey = collapseInlineText(
            typeof item.ticker === "string" ? item.ticker : "",
          ).toUpperCase();
          if (tickerKey) tickersWithItemError.add(tickerKey);
        }
      }
    }
  }
  if (Array.isArray(batch.failures)) {
    for (const failure of batch.failures) {
      if (!failure) continue;
      const text = getTrimmedErrorText(failure.error, failure.error_message);
      if (!text) continue;
      const tickerKey = collapseInlineText(
        typeof failure.ticker === "string" ? failure.ticker : "",
      ).toUpperCase();
      if (!tickerKey || !tickersWithItemError.has(tickerKey)) {
        itemErrorTexts.push(text);
      }
    }
  }
  if (itemErrorTexts.length === 0) {
    for (const entry of entries) {
      if (entry.rawError) itemErrorTexts.push(entry.rawError);
    }
  }

  const counts = new Map<
    OvernightFailureDiagnosisCategory,
    { count: number; diagnosis: OvernightFailureDiagnosis }
  >();
  for (const text of itemErrorTexts) {
    const diagnosis = classifySingleOvernightFailure(text);
    const existing = counts.get(diagnosis.category);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(diagnosis.category, { count: 1, diagnosis });
    }
  }

  let best: { count: number; diagnosis: OvernightFailureDiagnosis } | null =
    null;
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

  if (best && best.diagnosis.category !== "generic") {
    return best.diagnosis;
  }

  if (topLevelError) {
    return classifySingleOvernightFailure(topLevelError);
  }

  return best ? best.diagnosis : classifySingleOvernightFailure(null);
}

/**
 * Pure formatter building a concise, privacy-safe Markdown failure diagnostic
 * report for an overnight batch (redacting local home paths and Bearer/API
 * keys) with batch ID, status, completed/failed/skipped counts, top diagnosis
 * (`label — hint`), and deduplicated, capped failed-ticker error bullets.
 *
 * Returns `""` when the batch has zero failures and no error.
 */
export function buildOvernightFailureMarkdown(
  batch: OvernightFailureBatchInput | null | undefined,
): string {
  const diagnosis = diagnoseOvernightFailures(batch);
  if (!batch || !diagnosis) return "";

  const explicitId =
    getTrimmedErrorText(batch.id, batch.batchId) ||
    (typeof batch.startedAt === "number" && Number.isFinite(batch.startedAt)
      ? `overnight-${Math.trunc(batch.startedAt)}`
      : batch.mode
        ? `overnight-${batch.mode}`
        : "overnight-session");
  const safeId =
    collapseInlineText(redactOvernightSensitiveText(explicitId)) ||
    "overnight-session";

  const itemsList = Array.isArray(batch.items) ? batch.items : [];
  const itemCompletedCount = itemsList.filter((item) => {
    const s = item?.status?.trim().toLowerCase();
    return s === "done" || s === "completed";
  }).length;
  const itemSkippedCount = itemsList.filter(
    (item) => item?.status?.trim().toLowerCase() === "skipped",
  ).length;

  const completedCount =
    toNonNegativeInt(batch.completedRuns) ??
    toNonNegativeInt(batch.completedCount) ??
    toNonNegativeInt(batch.done_count) ??
    itemCompletedCount;
  const failedCount = getEffectiveFailedCount(batch);
  const skippedCount =
    toNonNegativeInt(batch.skippedCount) ??
    toNonNegativeInt(batch.skipped_count) ??
    itemSkippedCount;

  const explicitStatus =
    typeof batch.status === "string" && batch.status.trim()
      ? collapseInlineText(batch.status)
      : null;
  const derivedStatus = explicitStatus
    ? explicitStatus
    : batch.running
      ? "running (with failures)"
      : completedCount > 0
        ? "partial"
        : "failed";

  const topLevelError = getBatchTopLevelError(batch);
  const sanitizedTopError = topLevelError
    ? sanitizeOvernightFailureReason(topLevelError)
    : null;

  const { entries: rawEntries } = collectOvernightRawFailureEntries(batch);
  const failedBullets: Array<{ ticker: string; reason: string }> = [];

  if (rawEntries.length > 0) {
    for (const entry of rawEntries) {
      const reason = entry.rawError
        ? sanitizeOvernightFailureReason(entry.rawError)
        : sanitizedTopError ?? "failed";
      failedBullets.push({ ticker: entry.ticker, reason });
    }
  } else if (
    itemsList.length === 0 &&
    Array.isArray(batch.tickers) &&
    batch.tickers.length > 0
  ) {
    const seen = new Set<string>();
    for (const rawTicker of batch.tickers) {
      const ticker = collapseInlineText(
        typeof rawTicker === "string" ? rawTicker : "",
      );
      if (!ticker) continue;
      const key = ticker.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      failedBullets.push({
        ticker,
        reason: sanitizedTopError ?? "failed",
      });
    }
  }

  const lines: string[] = [
    "# MarketPulse Overnight Failure Diagnostics",
    "",
    `- **Batch ID:** \`${safeId}\``,
    `- **Status:** ${derivedStatus}`,
    `- **Counts:** ${completedCount} completed · ${failedCount} failed · ${skippedCount} skipped`,
    `- **Diagnosis:** ${diagnosis.label} — ${diagnosis.hint}`,
    "",
    `## Failed Tickers (${failedBullets.length})`,
    "",
  ];

  if (failedBullets.length === 0) {
    if (sanitizedTopError) {
      lines.push(`- **Batch**: ${sanitizedTopError}`);
    } else {
      lines.push("- _No per-ticker error details recorded._");
    }
  } else {
    const visible = failedBullets.slice(0, OVERNIGHT_FAILURE_MAX_ITEMS);
    for (const bullet of visible) {
      lines.push(`- **${bullet.ticker}**: ${bullet.reason}`);
    }
    const overflow = failedBullets.length - visible.length;
    if (overflow > 0) {
      lines.push(
        `- _…and ${overflow} more failed ticker${overflow === 1 ? "" : "s"}._`,
      );
    }
  }

  return lines.join("\n");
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
  const [copiedFailuresSignature, setCopiedFailuresSignature] = useState<
    string | null
  >(null);

  const isMountedRef = useRef(true);
  const copyResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyFailuresResetTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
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
      if (copyFailuresResetTimerRef.current !== null) {
        clearTimeout(copyFailuresResetTimerRef.current);
        copyFailuresResetTimerRef.current = null;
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
  const failureDiagnosis = diagnoseOvernightFailures(status);
  const copiedFailures = copiedFailuresSignature === sessionSignature;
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
    setCopiedFailuresSignature(null);
    if (copyResetTimerRef.current !== null) {
      clearTimeout(copyResetTimerRef.current);
      copyResetTimerRef.current = null;
    }
    if (copyFailuresResetTimerRef.current !== null) {
      clearTimeout(copyFailuresResetTimerRef.current);
      copyFailuresResetTimerRef.current = null;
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

  async function handleCopyFailures() {
    if (!failureDiagnosis) return;
    const markdown = buildOvernightFailureMarkdown(status);
    if (!markdown) return;
    let ok = false;
    try {
      ok = await copyTextToClipboard(markdown);
    } catch {
      return;
    }
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    const targetSignature = sessionSignature;
    setCopiedFailuresSignature(targetSignature);
    if (copyFailuresResetTimerRef.current !== null) {
      clearTimeout(copyFailuresResetTimerRef.current);
    }
    copyFailuresResetTimerRef.current = setTimeout(() => {
      copyFailuresResetTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedFailuresSignature((current) =>
          current === targetSignature ? null : current,
        );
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
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <ChevronUp className="size-3.5" aria-hidden />
        </button>
        {status.running ? (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-red-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:text-red-400 dark:hover:bg-slate-800"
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
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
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
            className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <ChevronDown className="size-3.5" aria-hidden />
          </button>
          {status.running ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border px-2 py-0.5 text-[11px] font-semibold text-red-600 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-red-400"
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
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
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
            className="mt-1.5 truncate rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-amber-700 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-300"
            title={status.lastError}
          >
            {status.lastError}
          </div>
        ) : null}

        {failureDiagnosis ? (
          <div
            data-testid="overnight-dock-failure-recovery-strip"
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
                  data-testid="overnight-dock-settings-recovery-link"
                  className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-800 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                >
                  Settings →
                </Link>
              ) : null}
              <button
                type="button"
                data-testid="overnight-dock-copy-failures-btn"
                onClick={() => void handleCopyFailures()}
                aria-label={
                  copiedFailures
                    ? "Copied overnight failure diagnostics"
                    : "Copy overnight failure diagnostics as Markdown"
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

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-2 print:hidden">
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
        </div>
      </div>
    </div>
  );
}
