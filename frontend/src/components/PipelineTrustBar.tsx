"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import * as api from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
} from "@/types/api";

export interface PipelineTrustBarProps {
  market?: "us" | "hk" | null;
  className?: string;
  /** Optional compact mode for secondary headers. */
  compact?: boolean;
  /** Show quiet right-aligned link to /observability (defaults to !compact). */
  showTelemetryLink?: boolean;
}

export interface TrustRetryErrorDiagnosis {
  category: "offline" | "auth" | "rate_limit" | "timeout" | "generic";
  message: string;
  showSettingsLink: boolean;
}

const RAW_RETRY_JARGON_RE =
  /(?:\b[45]\d{2}\b|\beconnrefused\b|\bwinerror\b|\bconnecterror\b|\bapitimeouterror\b|\bhttpx\b|\bhttp\b|error\s*code|traceback|127\.0\.0\.1|localhost:\d+)/i;

/**
 * Classifies a raw failed-run retry error into a crisp human message and
 * decides whether a 1-click `/settings` recovery link should be offered.
 */
export function classifyTrustRetryError(
  raw: string | null | undefined,
): TrustRetryErrorDiagnosis {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) {
    return {
      category: "generic",
      message: "Could not retry failed runs.",
      showSettingsLink: false,
    };
  }

  // Upstream rate limits / 429 (keeps MarketPulse "Daily quota reached" intact as generic)
  if (
    /(?:\b429\b|rate[\s-]*limit|too\s+many\s+requests|overloaded|key\s+limit\s+exceeded|insufficient\s+credit|provider\s+quota)/i.test(
      trimmed,
    )
  ) {
    return {
      category: "rate_limit",
      message: "Rate limit reached — wait 30s or switch to a free/local model.",
      showSettingsLink: false,
    };
  }

  // Authentication / API key failures
  if (
    /(?:\b401\b|\b403\b|invalid[\s_-]*api[\s_-]*key|api[\s_-]*key|unauthorized|unauthenticated|authentication|invalid[\s_-]*key|forbidden)/i.test(
      trimmed,
    )
  ) {
    return {
      category: "auth",
      message: "Invalid API key — verify your provider key in Settings.",
      showSettingsLink: true,
    };
  }

  // Timeout / 504 (unless an explicit offline/connection-refused marker is present)
  if (
    /(?:\b504\b|timed?\s*out|timeout|deadline\s*exceeded)/i.test(trimmed) &&
    !/(?:econnrefused|winerror\s*10061|connection\s*refused|engine\s*offline|provider\s*offline)/i.test(
      trimmed,
    )
  ) {
    return {
      category: "timeout",
      message: "Engine timed out — retry or choose a faster model.",
      showSettingsLink: true,
    };
  }

  // Engine / provider offline (503, Ollama, ECONNREFUSED, WinError 10061, unreachable)
  if (
    /(?:\b503\b|engine\s*offline|provider\s*offline|\bollama\b|econnrefused|winerror\s*10061|connection\s*(?:refused|reset|aborted|closed|error)|connecterror|not\s+reachable|unreachable|service\s+unavailable|\boffline\b)/i.test(
      trimmed,
    )
  ) {
    const alreadyHumanHint =
      trimmed.includes("—") &&
      trimmed.length <= 96 &&
      !RAW_RETRY_JARGON_RE.test(trimmed);
    return {
      category: "offline",
      message: alreadyHumanHint
        ? trimmed
        : "Engine offline — start Ollama or switch provider.",
      showSettingsLink: true,
    };
  }

  return {
    category: "generic",
    message: trimmed,
    showSettingsLink: false,
  };
}

const PROVIDER_DISPLAY_NAMES: Record<string, string> = {
  ollama: "Ollama",
  openrouter: "OpenRouter",
  openai: "OpenAI",
  deepseek: "DeepSeek",
  anthropic: "Anthropic",
  gemini: "Gemini",
  google: "Google",
  groq: "Groq",
  together: "Together",
  mistral: "Mistral",
  xai: "xAI",
  bedrock: "Bedrock",
  azure: "Azure",
  lmstudio: "LM Studio",
  vllm: "vLLM",
  local: "Local",
};

/**
 * Formats an engine provider identifier into a crisp, human-readable label
 * (e.g. "ollama" -> "Ollama", "openrouter" -> "OpenRouter").
 */
export function formatProviderLabel(
  provider: string | null | undefined,
): string {
  const trimmed = typeof provider === "string" ? provider.trim() : "";
  if (!trimmed) return "";
  const normalizedKey = trimmed.toLowerCase().replace(/[\s_-]+/g, "");
  if (PROVIDER_DISPLAY_NAMES[normalizedKey]) {
    return PROVIDER_DISPLAY_NAMES[normalizedKey];
  }
  return trimmed
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

const SETTINGS_ACTIONABLE_CATEGORY_RE =
  /(?:offline|auth|api[_-]?key|timeout|rate[_-]?limit|quota)/i;

/**
 * Returns true when a failure bucket category can be fixed or mitigated in
 * `/settings` (offline engine, API key/auth, timeout, rate limit, or quota).
 */
export function isSettingsActionableCategory(
  category: string | null | undefined,
): boolean {
  if (typeof category !== "string") return false;
  return SETTINGS_ACTIONABLE_CATEGORY_RE.test(category.trim());
}

/**
 * Formats a trust percentage cleanly: returns "—" for null/NaN/non-finite,
 * whole numbers without trailing ".0" ("95%"), and 1-decimal strings ("95.5%")
 * when fractional.
 */
export function formatTrustPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10) / 10;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  return Number.isInteger(normalized)
    ? `${normalized}%`
    : `${normalized.toFixed(1)}%`;
}

/**
 * Formats average excess return alpha cleanly (e.g. "+2.4% α", "-0.8% α",
 * "0.0% α") or returns null for non-finite / missing values.
 */
export function formatExcessAlpha(
  value: number | null | undefined,
): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  if (normalized > 0) {
    return `+${normalized.toFixed(1)}% α`;
  }
  if (normalized < 0) {
    return `${normalized.toFixed(1)}% α`;
  }
  return "0.0% α";
}

export interface PipelineTrustMarkdownInput {
  trust?: PipelineTrustSummary | null;
  health?: PipelineHealthResponse | null;
  market?: "us" | "hk" | null;
}

function formatMarketScopeLabel(market?: "us" | "hk" | null): string {
  if (market === "us") return "US";
  if (market === "hk") return "HKEX";
  return "US & HKEX";
}

function sanitizeMarkdownInline(value: string | null | undefined): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Pure formatter exporting a compact, privacy-safe Markdown reliability proof
 * snapshot (market scope, Judgement Rate, Directional Accuracy + alpha,
 * Pipeline Reliability, Live Engine status, and Top Failure Breakdown when
 * failures exist).
 */
export function buildPipelineTrustMarkdown(
  input: PipelineTrustMarkdownInput = {},
): string {
  const { trust = null, health = null, market = null } = input;
  const scopeLabel = formatMarketScopeLabel(market);

  const lines: string[] = [
    `## MarketPulse Pipeline Status (${scopeLabel})`,
    `- **Market Scope:** ${scopeLabel}`,
  ];

  if (trust) {
    const pct = formatTrustPct(trust.judgement_rate_pct);
    const detail =
      Number.isFinite(trust.completed_runs) && trust.completed_runs > 0
        ? `${trust.judged_runs}/${trust.completed_runs} runs`
        : "No runs yet";
    lines.push(`- **Judgement Rate:** ${pct} (${detail})`);
  } else {
    lines.push("- **Judgement Rate:** —");
  }

  if (trust) {
    const pct = formatTrustPct(trust.accuracy_pct);
    const scored = Number.isFinite(trust.accuracy_scored)
      ? trust.accuracy_scored
      : 0;
    const correct = Number.isFinite(trust.accuracy_correct)
      ? trust.accuracy_correct
      : 0;
    const pending = Number.isFinite(trust.accuracy_pending)
      ? trust.accuracy_pending
      : 0;
    const alpha =
      scored > 0 ? formatExcessAlpha(trust.avg_excess_return_pct) : null;
    const detailParts: string[] = [];
    if (scored > 0) {
      detailParts.push(`${correct}/${scored} 5d calls`);
      if (alpha) detailParts.push(alpha);
    } else if (pending > 0) {
      detailParts.push(`${pending} pending`);
    } else {
      detailParts.push("No scored calls yet");
    }
    lines.push(
      `- **Directional Accuracy:** ${pct} (${detailParts.join(" · ")})`,
    );
  } else {
    lines.push("- **Directional Accuracy:** —");
  }

  if (trust) {
    const pct = formatTrustPct(trust.reliability_pct);
    const terminal = Number.isFinite(trust.terminal_runs)
      ? trust.terminal_runs
      : 0;
    const completed = Number.isFinite(trust.completed_runs)
      ? trust.completed_runs
      : 0;
    const failed = Number.isFinite(trust.failed_runs) ? trust.failed_runs : 0;
    let detail: string;
    if (failed > 0) {
      detail =
        terminal > 0
          ? `${completed}/${terminal} completed · ${failed} failed`
          : `${failed} failed`;
    } else if (terminal > 0) {
      detail = `${completed}/${terminal} clean`;
    } else {
      detail = "No runs yet";
    }
    lines.push(`- **Pipeline Reliability:** ${pct} (${detail})`);
  } else {
    lines.push("- **Pipeline Reliability:** —");
  }

  const provider = formatProviderLabel(health?.provider || trust?.provider_name);
  const model = sanitizeMarkdownInline(health?.model || trust?.provider_model);
  const latency =
    health &&
    typeof health.latency_ms === "number" &&
    Number.isFinite(health.latency_ms) &&
    health.latency_ms >= 0
      ? `${Math.round(health.latency_ms)}ms`
      : "";
  const statusLabel = health ? (health.ok ? "Ready" : "Offline") : "Unchecked";
  const engineParts = [statusLabel, provider, model, latency].filter(Boolean);
  const offlineHint =
    health && !health.ok ? sanitizeMarkdownInline(health.hint) : "";
  const engineLine = offlineHint
    ? `${engineParts.join(" · ")} — ${offlineHint}`
    : engineParts.join(" · ");
  lines.push(`- **Live Engine:** ${engineLine}`);

  const failedRuns =
    trust && Number.isFinite(trust.failed_runs) ? trust.failed_runs : 0;
  if (trust && failedRuns > 0) {
    const validBuckets = (trust.top_failures ?? []).filter(
      (bucket) =>
        bucket &&
        sanitizeMarkdownInline(bucket.label).length > 0 &&
        Number.isFinite(bucket.count) &&
        bucket.count > 0,
    );
    const affectedTickers = Array.from(
      new Set(
        (trust.recent_failed_tickers ?? [])
          .map((ticker) => sanitizeMarkdownInline(ticker))
          .filter((ticker) => ticker.length > 0),
      ),
    );

    if (validBuckets.length > 0 || affectedTickers.length > 0) {
      lines.push("", "### Top Failure Breakdown");
      for (const bucket of validBuckets) {
        const label = sanitizeMarkdownInline(bucket.label);
        const hint = sanitizeMarkdownInline(bucket.hint);
        lines.push(
          hint
            ? `- **${label}** (${bucket.count}) — ${hint}`
            : `- **${label}** (${bucket.count})`,
        );
      }
      if (affectedTickers.length > 0) {
        lines.push(`- **Affected Tickers:** ${affectedTickers.join(", ")}`);
      }
    }
  }

  return lines.join("\n");
}

function excessAlphaToneClass(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;
  if (normalized > 0) {
    return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300";
  }
  if (normalized < 0) {
    return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300";
  }
  return "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

function metricValueTone(
  value: number | null | undefined,
  highThreshold: number,
  midThreshold: number,
): string {
  if (value == null || !Number.isFinite(value)) {
    return "text-slate-400 dark:text-slate-500";
  }
  if (value >= highThreshold) {
    return "text-emerald-700 dark:text-emerald-400";
  }
  if (value >= midThreshold) {
    return "text-[#7c5a00] dark:text-[#f5d57a]";
  }
  return "text-rose-700 dark:text-rose-400";
}

export function PipelineTrustBar({
  market = null,
  className,
  compact = false,
  showTelemetryLink,
}: PipelineTrustBarProps) {
  const shouldShowTelemetryLink = showTelemetryLink ?? !compact;
  const queryClient = useQueryClient();
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retriedCount, setRetriedCount] = useState<number | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [showFailureDetails, setShowFailureDetails] = useState(false);
  const [copiedStatus, setCopiedStatus] = useState(false);
  const isMountedRef = useRef(true);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const hasTrustFetcher = typeof api.fetchPipelineTrust === "function";
  const hasHealthFetcher = typeof api.fetchPipelineHealth === "function";

  const trustQuery = useQuery<PipelineTrustSummary | null>({
    queryKey: ["pipeline-trust", market ?? "all"],
    enabled: hasTrustFetcher,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      if (typeof api.fetchPipelineTrust !== "function") return null;
      try {
        const res = await api.fetchPipelineTrust(market ?? undefined);
        return res ?? null;
      } catch {
        return null;
      }
    },
  });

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

  const trust = trustQuery.data ?? null;
  const health = healthQuery.data ?? null;

  if (!trust) return null;

  const topFailure =
    trust.failed_runs > 0 && trust.top_failures.length > 0
      ? trust.top_failures[0]
      : null;

  const failedTickers = Array.from(
    new Set(
      (trust.recent_failed_tickers ?? [])
        .map((ticker) => (typeof ticker === "string" ? ticker.trim() : ""))
        .filter((ticker) => ticker.length > 0),
    ),
  );

  const hasExtraFailureDetails =
    trust.top_failures.length > 1 || failedTickers.length > 0;

  const showBreakdownSettingsLink = trust.top_failures.some((bucket) =>
    isSettingsActionableCategory(bucket.category),
  );

  const shouldShowCopyStatus =
    !compact && showTelemetryLink !== false && Boolean(trust || health);

  const topFailureSharePct =
    topFailure && trust.failed_runs > 0
      ? Math.min(100, Math.round((topFailure.count / trust.failed_runs) * 100))
      : null;

  async function handleCopyStatus() {
    if (!trust && !health) return;
    const markdown = buildPipelineTrustMarkdown({ trust, health, market });
    let ok = false;
    try {
      ok = await copyTextToClipboard(markdown);
    } catch {
      ok = false;
    }
    if (!ok || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedStatus(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedStatus(false);
      }
    }, 2000);
  }

  const providerLabel = formatProviderLabel(health?.provider);
  const providerTitle =
    health && providerLabel
      ? [
          providerLabel,
          health.model?.trim() || null,
          typeof health.latency_ms === "number" &&
          Number.isFinite(health.latency_ms)
            ? `${Math.round(health.latency_ms)}ms`
            : null,
        ]
          .filter((part): part is string => Boolean(part))
          .join(" · ")
      : undefined;

  async function handleRefreshHealth() {
    if (checkingHealth || typeof api.fetchPipelineHealth !== "function") return;
    playDeskSound("tick");
    setCheckingHealth(true);
    try {
      const fresh = await api.fetchPipelineHealth(true);
      if (isMountedRef.current) {
        queryClient.setQueryData(["pipeline-health"], fresh ?? null);
      }
    } catch {
      // Silent fallback keeps prior snapshot without noisy error banners.
    } finally {
      if (isMountedRef.current) {
        setCheckingHealth(false);
      }
    }
  }

  async function handleRetryFailed() {
    if (retrying || !trust || trust.failed_runs <= 0) return;
    if (typeof api.retryFailedPipelineRuns !== "function") return;
    setRetrying(true);
    setRetryError(null);
    if (retryTimerRef.current !== null) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    try {
      const payload =
        trust.recent_failed_run_ids.length > 0
          ? { run_ids: trust.recent_failed_run_ids }
          : {};
      const res = await api.retryFailedPipelineRuns(payload);
      if (!isMountedRef.current) return;
      const count = res?.retried_count ?? 0;
      playDeskSound("complete");
      setRetriedCount(count);
      void queryClient.invalidateQueries({ queryKey: ["runs"] });
      void queryClient.invalidateQueries({ queryKey: ["pipeline-trust"] });
      retryTimerRef.current = setTimeout(() => {
        retryTimerRef.current = null;
        if (isMountedRef.current) {
          setRetriedCount(null);
        }
      }, 4000);
    } catch (err) {
      if (!isMountedRef.current) return;
      const detail =
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : "Could not retry failed runs.";
      setRetryError(detail);
    } finally {
      if (isMountedRef.current) {
        setRetrying(false);
      }
    }
  }

  const judgementSub =
    trust.completed_runs > 0
      ? `${trust.judged_runs}/${trust.completed_runs} runs`
      : "No runs yet";

  const accuracySub =
    trust.accuracy_scored > 0
      ? `${trust.accuracy_correct}/${trust.accuracy_scored} 5d calls`
      : `${trust.accuracy_pending} pending`;

  const excessAlphaText =
    !compact && trust.accuracy_scored > 0
      ? formatExcessAlpha(trust.avg_excess_return_pct)
      : null;

  const reliabilitySub =
    trust.failed_runs > 0
      ? `${trust.failed_runs} failed`
      : trust.terminal_runs > 0
        ? `${trust.completed_runs}/${trust.terminal_runs} clean`
        : "No runs yet";

  const retryDiagnosis = retryError ? classifyTrustRetryError(retryError) : null;

  return (
    <section
      data-testid="pipeline-trust-bar"
      data-compact={compact ? "true" : "false"}
      aria-label="Pipeline Health"
      className={cn(
        "min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]",
        compact ? "p-3" : "p-3.5 sm:p-4",
        className,
      )}
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span className="text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Pipeline Health
          </span>

          {health ? (
            health.ok ? (
              <span
                data-testid="pipeline-engine-status"
                data-engine-ok="true"
                title={providerTitle}
                className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                  aria-hidden
                />
                <span>Engine Ready</span>
                {!compact && providerLabel ? (
                  <>
                    {" "}
                    <span
                      data-testid="pipeline-engine-provider"
                      title={providerTitle}
                      className="truncate font-normal text-emerald-600 dark:text-emerald-400"
                    >
                      {`· ${providerLabel}`}
                    </span>
                  </>
                ) : null}
              </span>
            ) : (
              <span
                data-testid="pipeline-engine-status"
                data-engine-ok="false"
                className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full bg-rose-500"
                  aria-hidden
                />
                <span>Engine Offline</span>
                {health.hint ? (
                  <>
                    {" "}
                    <span className="min-w-0 break-words font-normal text-rose-700 dark:text-rose-200">
                      {`· ${health.hint}`}
                    </span>
                  </>
                ) : null}
                {" "}
                <Link
                  href="/settings"
                  className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                >
                  Settings
                </Link>
              </span>
            )
          ) : hasHealthFetcher && (healthQuery.isLoading || checkingHealth) ? (
            <span
              data-testid="pipeline-engine-checking"
              role="status"
              className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            >
              <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden />
              <span>Checking engine…</span>
            </span>
          ) : null}

          {hasHealthFetcher ? (
            <button
              type="button"
              data-testid="pipeline-health-refresh-btn"
              aria-label="Check engine health"
              title="Check engine health"
              disabled={checkingHealth}
              onClick={() => void handleRefreshHealth()}
              className="al-print-hide print:hidden inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--al-outline)] bg-slate-50 text-slate-600 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-slate-800 dark:text-slate-300 dark:hover:text-slate-100"
            >
              <RefreshCw
                className={cn("size-3", checkingHealth && "animate-spin")}
                aria-hidden
              />
            </button>
          ) : null}
        </div>

        {trust.failed_runs > 0 ||
        retriedCount !== null ||
        shouldShowCopyStatus ||
        shouldShowTelemetryLink ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {trust.failed_runs > 0 ? (
              <button
                type="button"
                data-testid="pipeline-trust-retry-btn"
                disabled={retrying}
                onClick={() => void handleRetryFailed()}
                className={cn(
                  "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  retriedCount !== null
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                    : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf2cc] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]",
                )}
              >
                {retrying ? (
                  <>
                    <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
                    <span>Retrying…</span>
                  </>
                ) : retriedCount !== null ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden />
                    <span>{`Retried ${retriedCount}`}</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                    <span>{`Retry Failed (${trust.failed_runs})`}</span>
                  </>
                )}
              </button>
            ) : retriedCount !== null ? (
              <span
                data-testid="pipeline-trust-retry-feedback"
                className="al-print-hide print:hidden inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
              >
                <Check className="size-3.5 shrink-0" aria-hidden />
                <span>{`Retried ${retriedCount}`}</span>
              </span>
            ) : null}

            {shouldShowCopyStatus ? (
              <button
                type="button"
                data-testid="pipeline-trust-copy-btn"
                aria-label={
                  copiedStatus
                    ? "Pipeline status copied"
                    : "Copy pipeline status summary"
                }
                title="Copy pipeline status summary"
                onClick={() => void handleCopyStatus()}
                className={cn(
                  "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  copiedStatus
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                    : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                )}
              >
                {copiedStatus ? (
                  <>
                    <Check className="size-3 shrink-0" aria-hidden />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3 shrink-0" aria-hidden />
                    <span>Copy Status</span>
                  </>
                )}
              </button>
            ) : null}

            {shouldShowTelemetryLink ? (
              <Link
                href="/observability"
                data-testid="pipeline-trust-telemetry-link"
                className="al-print-hide print:hidden inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border border-transparent px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-300 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
              >
                Telemetry →
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {retryDiagnosis ? (
        <div
          data-testid="pipeline-trust-retry-error"
          role="alert"
          className="al-print-hide print:hidden mt-2 flex min-w-0 max-w-full flex-wrap items-start gap-x-2 gap-y-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] leading-4 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 break-words">
            {retryDiagnosis.message}
          </span>
          {retryDiagnosis.showSettingsLink ? (
            <Link
              href="/settings"
              data-testid="pipeline-trust-retry-settings-link"
              className="shrink-0 whitespace-nowrap font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              Settings →
            </Link>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          "grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-3",
          compact ? "mt-2.5" : "mt-3",
        )}
      >
        <div
          data-testid="trust-kpi-judgement"
          className={cn(
            "min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]",
            compact ? "px-2.5 py-2" : "px-3 py-2.5",
          )}
        >
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Judgement Rate
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "font-bold tracking-tight tabular-nums",
                compact ? "text-lg" : "text-xl",
                metricValueTone(trust.judgement_rate_pct, 85, 60),
              )}
            >
              {formatTrustPct(trust.judgement_rate_pct)}
            </span>
            <span className="truncate text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
              {judgementSub}
            </span>
          </div>
        </div>

        <div
          data-testid="trust-kpi-accuracy"
          className={cn(
            "min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]",
            compact ? "px-2.5 py-2" : "px-3 py-2.5",
          )}
        >
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Verified Accuracy
          </div>
          <div className="mt-0.5 flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span
              className={cn(
                "font-bold tracking-tight tabular-nums",
                compact ? "text-lg" : "text-xl",
                metricValueTone(trust.accuracy_pct, 55, 45),
              )}
            >
              {formatTrustPct(trust.accuracy_pct)}
            </span>
            <span className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
              <span className="truncate text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {accuracySub}
              </span>
              {excessAlphaText !== null &&
              trust.avg_excess_return_pct != null ? (
                <span
                  data-testid="trust-kpi-accuracy-excess"
                  title="Average 5-day excess return vs benchmark"
                  className={cn(
                    "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums",
                    excessAlphaToneClass(trust.avg_excess_return_pct),
                  )}
                >
                  {excessAlphaText}
                </span>
              ) : null}
            </span>
          </div>
        </div>

        <div
          data-testid="trust-kpi-reliability"
          className={cn(
            "min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]",
            compact ? "px-2.5 py-2" : "px-3 py-2.5",
          )}
        >
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Reliability
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "font-bold tracking-tight tabular-nums",
                compact ? "text-lg" : "text-xl",
                metricValueTone(trust.reliability_pct, 90, 70),
              )}
            >
              {formatTrustPct(trust.reliability_pct)}
            </span>
            <span
              className={cn(
                "truncate text-[11px] font-medium tabular-nums",
                trust.failed_runs > 0
                  ? "font-semibold text-rose-700 dark:text-rose-300"
                  : "text-slate-500 dark:text-slate-400",
              )}
            >
              {reliabilitySub}
            </span>
          </div>
        </div>
      </div>

      {topFailure ? (
        <div
          data-testid="pipeline-trust-failure-hint"
          className="mt-2.5 flex min-w-0 max-w-full flex-col rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] leading-4 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <AlertCircle
                className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
                aria-hidden
              />
              <span className="font-semibold">
                {`Top error: ${topFailure.label} (${topFailure.count})`}
              </span>
              {topFailure.hint ? (
                <>
                  {" "}
                  <span className="min-w-0 break-words text-rose-700 dark:text-rose-200">
                    {`— ${topFailure.hint}`}
                  </span>
                </>
              ) : null}
            </div>

            {hasExtraFailureDetails ? (
              <button
                type="button"
                data-testid="pipeline-trust-error-breakdown-toggle"
                aria-expanded={showFailureDetails}
                aria-controls="pipeline-trust-error-breakdown-list"
                onClick={() => {
                  playDeskSound("tick");
                  setShowFailureDetails((prev) => !prev);
                }}
                className={cn(
                  "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  showFailureDetails
                    ? "border-rose-400 bg-rose-100 text-rose-900 dark:border-rose-700 dark:bg-[#3a1922] dark:text-rose-100"
                    : "border-rose-300 bg-white text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:bg-[#3a1922]",
                )}
              >
                <span>
                  {showFailureDetails
                    ? "Hide"
                    : trust.top_failures.length > 1
                      ? `+${trust.top_failures.length - 1} more`
                      : "Details"}
                </span>
                <ChevronDown
                  className={cn(
                    "size-3 shrink-0 transition-transform",
                    showFailureDetails && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>
            ) : null}
          </div>

          {hasExtraFailureDetails && showFailureDetails ? (
            <div
              id="pipeline-trust-error-breakdown-list"
              data-testid="pipeline-trust-error-breakdown-list"
              className="mt-2 min-w-0 max-w-full space-y-1.5 rounded-md border border-rose-200 bg-white p-2 text-[11px] text-slate-700 dark:border-rose-900 dark:bg-[#161e2e] dark:text-slate-200"
            >
              <div
                data-testid="pipeline-trust-breakdown-summary"
                className="min-w-0 max-w-full break-words border-b border-rose-200 pb-1.5 text-[11px] font-semibold tabular-nums text-rose-900 dark:border-rose-900 dark:text-rose-200"
              >
                {topFailureSharePct !== null
                  ? `Primary cause: ${topFailure.label} (${topFailure.count}/${trust.failed_runs} failed · ${topFailureSharePct}%)`
                  : `Primary cause: ${topFailure.label} (${topFailure.count} failed)`}
              </div>

              <ul className="min-w-0 max-w-full space-y-1">
                {trust.top_failures.map((bucket, idx) => (
                  <li
                    key={`${bucket.category}-${idx}`}
                    className="flex min-w-0 max-w-full flex-wrap items-baseline gap-x-1.5 gap-y-0.5"
                  >
                    <span className="font-semibold text-rose-800 dark:text-rose-300">
                      {bucket.label}
                    </span>
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-rose-800 dark:bg-[#2a1219] dark:text-rose-200">
                      {bucket.count}
                    </span>
                    {bucket.hint ? (
                      <span className="min-w-0 break-words text-slate-600 dark:text-slate-300">
                        {`— ${bucket.hint}`}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>

              {failedTickers.length > 0 ? (
                <div
                  data-testid="pipeline-trust-failed-tickers"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1 border-t border-rose-200 pt-1.5 text-[11px] text-slate-600 dark:border-rose-900 dark:text-slate-300"
                >
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Affected:
                  </span>
                  {" "}
                  <span className="min-w-0 break-words font-mono text-[10px] font-semibold text-slate-800 dark:text-slate-100">
                    {failedTickers.join(", ")}
                  </span>
                </div>
              ) : null}

              <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1 border-t border-rose-200 pt-1.5 dark:border-rose-900">
                {showBreakdownSettingsLink ? (
                  <Link
                    href="/settings"
                    data-testid="pipeline-trust-breakdown-settings-link"
                    className="inline-flex shrink-0 items-center whitespace-nowrap font-semibold text-rose-800 underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-rose-300"
                  >
                    Settings →
                  </Link>
                ) : null}
                <button
                  type="button"
                  data-testid="pipeline-trust-breakdown-copy-btn"
                  aria-label={
                    copiedStatus
                      ? "Failure diagnostics copied"
                      : "Copy failure diagnostics"
                  }
                  onClick={() => void handleCopyStatus()}
                  className={cn(
                    "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap font-semibold underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    copiedStatus
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-slate-700 hover:text-[#7c5a00] dark:text-slate-300 dark:hover:text-[#f5d57a]",
                  )}
                >
                  {copiedStatus ? (
                    <>
                      <Check className="size-3 shrink-0" aria-hidden />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3 shrink-0" aria-hidden />
                      <span>Copy Diagnostics</span>
                    </>
                  )}
                </button>
                <Link
                  href="/observability"
                  data-testid="pipeline-trust-breakdown-telemetry-link"
                  className="inline-flex shrink-0 items-center whitespace-nowrap font-semibold text-slate-700 underline underline-offset-2 hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-300 dark:hover:text-[#f5d57a]"
                >
                  Telemetry →
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
