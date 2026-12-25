"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import * as api from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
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
  const isMountedRef = useRef(true);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (retryTimerRef.current !== null) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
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
                className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/35 dark:bg-[#0d241b] dark:text-emerald-300"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                  aria-hidden
                />
                <span>Engine Ready</span>
              </span>
            ) : (
              <span
                data-testid="pipeline-engine-status"
                data-engine-ok="false"
                className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg border border-rose-500/35 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-[#2a1219] dark:text-rose-300"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full bg-rose-500"
                  aria-hidden
                />
                <span>Engine Offline</span>
                {health.hint ? (
                  <>
                    {" "}
                    <span className="min-w-0 break-words font-normal text-rose-700/90 dark:text-rose-200/90">
                      {`· ${health.hint}`}
                    </span>
                  </>
                ) : null}
                {" "}
                <Link
                  href="/settings"
                  className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                >
                  Settings
                </Link>
              </span>
            )
          ) : hasHealthFetcher && (healthQuery.isLoading || checkingHealth) ? (
            <span
              data-testid="pipeline-engine-checking"
              role="status"
              className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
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
              className="al-print-hide print:hidden inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[var(--al-outline)] bg-slate-50 text-slate-600 transition-colors hover:border-[var(--al-gold)]/55 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-slate-100"
            >
              <RefreshCw
                className={cn("size-3", checkingHealth && "animate-spin")}
                aria-hidden
              />
            </button>
          ) : null}
        </div>

        {trust.failed_runs > 0 || retriedCount !== null || shouldShowTelemetryLink ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {trust.failed_runs > 0 ? (
              <button
                type="button"
                data-testid="pipeline-trust-retry-btn"
                disabled={retrying}
                onClick={() => void handleRetryFailed()}
                className={cn(
                  "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  retriedCount !== null
                    ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-[#0d241b] dark:text-emerald-300"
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
                className="al-print-hide print:hidden inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-emerald-700 dark:border-emerald-500/40 dark:bg-[#0d241b] dark:text-emerald-300"
              >
                <Check className="size-3.5 shrink-0" aria-hidden />
                <span>{`Retried ${retriedCount}`}</span>
              </span>
            ) : null}

            {shouldShowTelemetryLink ? (
              <Link
                href="/observability"
                data-testid="pipeline-trust-telemetry-link"
                className="al-print-hide print:hidden inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border border-transparent px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:border-[var(--al-gold)]/55 hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:text-slate-300 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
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
          className="al-print-hide print:hidden mt-2 flex min-w-0 max-w-full flex-wrap items-start gap-x-2 gap-y-1 rounded-lg border border-rose-300/80 bg-rose-50 px-2.5 py-1.5 text-[11px] leading-4 text-rose-800 dark:border-rose-500/35 dark:bg-[#2a1219] dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 break-words">
            {retryDiagnosis.message}
          </span>
          {retryDiagnosis.showSettingsLink ? (
            <Link
              href="/settings"
              data-testid="pipeline-trust-retry-settings-link"
              className="shrink-0 whitespace-nowrap font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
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
            "min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50/80 dark:bg-slate-900/60",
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
            "min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50/80 dark:bg-slate-900/60",
            compact ? "px-2.5 py-2" : "px-3 py-2.5",
          )}
        >
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Verified Accuracy
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "font-bold tracking-tight tabular-nums",
                compact ? "text-lg" : "text-xl",
                metricValueTone(trust.accuracy_pct, 55, 45),
              )}
            >
              {formatTrustPct(trust.accuracy_pct)}
            </span>
            <span className="truncate text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
              {accuracySub}
            </span>
          </div>
        </div>

        <div
          data-testid="trust-kpi-reliability"
          className={cn(
            "min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50/80 dark:bg-slate-900/60",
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
          className="mt-2.5 flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg border border-rose-200/80 bg-rose-50 px-2.5 py-1.5 text-[11px] leading-4 text-rose-800 dark:border-rose-500/30 dark:bg-[#2a1219] dark:text-rose-200"
        >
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
              <span className="min-w-0 break-words text-rose-700/90 dark:text-rose-200/85">
                {`— ${topFailure.hint}`}
              </span>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
