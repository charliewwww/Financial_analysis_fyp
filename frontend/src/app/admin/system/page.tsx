"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, RotateCw, X } from "lucide-react";

import { PipelineTrustBar } from "@/components/PipelineTrustBar";
import { ErrorState } from "@/components/StateMessage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import * as api from "@/lib/api";
import type { SystemHealth } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { formatClock } from "@/lib/format";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

function hasApiExport(name: keyof typeof api): boolean {
  try {
    return typeof api[name] === "function";
  } catch {
    return false;
  }
}

const EDITORIAL_CARD_CLASS =
  "min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] ring-0 dark:bg-[#161e2e]";

const STATUS_OK_CLASS =
  "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300";

const STATUS_FAIL_CLASS =
  "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300";

const HEADER_BTN_IDLE_CLASS =
  "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]";

const COPY_BTN_SUCCESS_CLASS =
  "border-emerald-300 bg-emerald-50 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:border-emerald-700 dark:hover:bg-[#0d241b] dark:hover:text-emerald-300";

function isSystemAllReady(data: SystemHealth): boolean {
  return data.langgraph_ok && data.llm_ready !== false;
}

function formatLlmLatencyMs(latencyMs: number | undefined): string | null {
  if (
    typeof latencyMs !== "number" ||
    !Number.isFinite(latencyMs) ||
    latencyMs < 0
  ) {
    return null;
  }
  return `${Math.round(latencyMs)}ms`;
}

function formatMaxConcurrency(value: number | undefined): number | null {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0
  ) {
    return null;
  }
  return Math.round(value);
}

function getRecoverySteps(data: SystemHealth): string[] {
  if (data.llm_ready !== false || !Array.isArray(data.recovery_steps)) {
    return [];
  }
  return data.recovery_steps
    .map((step) => step.trim())
    .filter((step) => step.length > 0);
}

function buildSystemHealthMarkdown(
  data: SystemHealth,
  dataUpdatedAt?: number,
): string {
  const allReady = isSystemAllReady(data);
  const lines = [
    "# MarketPulse System Health Snapshot",
    "",
    `- **Overall Status:** ${allReady ? "All Systems Ready" : "Attention Needed"}`,
    `- **Provider:** ${data.llm_provider}`,
    `- **Model:** ${data.llm_model}`,
  ];

  if (data.deepseek_disabled) {
    lines.push("- **Mode:** Local-Only ($0.00)");
  }

  const maxConcurrency = formatMaxConcurrency(data.llm_max_concurrency);
  if (maxConcurrency !== null) {
    lines.push(`- **Max Concurrency:** ${maxConcurrency}`);
  }

  if (typeof data.llm_ready === "boolean") {
    const latencyLabel = data.llm_ready
      ? formatLlmLatencyMs(data.llm_latency_ms)
      : null;
    const hintText = !data.llm_ready ? (data.llm_hint ?? "").trim() : "";
    const engineSummary = data.llm_ready
      ? latencyLabel
        ? `Ready (${latencyLabel})`
        : "Ready"
      : hintText
        ? `Offline — ${hintText}`
        : "Offline";
    lines.push(`- **LLM Engine:** ${engineSummary}`);
  }

  const recoverySteps = getRecoverySteps(data);
  if (recoverySteps.length > 0) {
    lines.push("- **Recovery Steps:**");
    for (let i = 0; i < recoverySteps.length; i += 1) {
      lines.push(`  ${i + 1}. ${recoverySteps[i]}`);
    }
  }

  lines.push(
    `- **LangGraph:** ${data.langgraph_ok ? "Ready" : "Down"}`,
    `- **ChromaDB Docs:** ${data.chromadb_docs.toLocaleString("en-US")}`,
    `- **FRED API Key:** ${data.fred_key_set ? "Set" : "Unset"}`,
    `- **SEC EDGAR:** ${data.sec_edgar_configured ? "Configured" : "Unset"}`,
  );

  if (dataUpdatedAt) {
    lines.push(`- **Updated:** ${formatClock(dataUpdatedAt)}`);
  }

  return lines.join("\n");
}

function StatusBadge({
  ok,
  label,
  testId,
}: {
  ok: boolean;
  label: string;
  testId?: string;
}) {
  return (
    <Badge
      variant="outline"
      data-testid={testId}
      className={cn(
        "gap-1 font-medium tabular-nums",
        ok ? STATUS_OK_CLASS : STATUS_FAIL_CLASS,
      )}
    >
      {ok ? (
        <Check className="size-3" aria-hidden="true" />
      ) : (
        <X className="size-3" aria-hidden="true" />
      )}
      {label}
    </Badge>
  );
}

export default function SystemHealthPage() {
  const queryClient = useQueryClient();
  const canMountPipelineTrustBar =
    hasApiExport("fetchPipelineTrust") && hasApiExport("fetchPipelineHealth");

  const { data, error, isLoading, isError, isFetching, dataUpdatedAt, refetch } =
    useQuery({
      queryKey: ["system", "health"],
      queryFn: () => api.fetchSystemHealth(),
      refetchInterval: 30_000,
    });

  const [copied, setCopied] = React.useState(false);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const handleRefresh = () => {
    playDeskSound("tick");
    void refetch();
    if (canMountPipelineTrustBar) {
      void queryClient.invalidateQueries({ queryKey: ["pipeline-trust"] });
      void queryClient.invalidateQueries({ queryKey: ["pipeline-health"] });
    }
  };

  const handleCopyHealth = async () => {
    if (!data) return;

    let ok = false;
    try {
      ok = await copyTextToClipboard(
        buildSystemHealthMarkdown(data, dataUpdatedAt),
      );
    } catch {
      ok = false;
    }

    if (!ok || !mountedRef.current) return;

    playDeskSound("tick");
    setCopied(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      if (mountedRef.current) {
        setCopied(false);
      }
    }, 2000);
  };

  const allReady = data ? isSystemAllReady(data) : false;
  const llmLatencyLabel = data ? formatLlmLatencyMs(data.llm_latency_ms) : null;
  const maxConcurrency = data
    ? formatMaxConcurrency(data.llm_max_concurrency)
    : null;
  const recoverySteps = data ? getRecoverySteps(data) : [];
  const llmOfflineHint =
    data && data.llm_ready === false
      ? (data.llm_hint ?? "").trim() || "Check LLM provider settings."
      : "";

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <header className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="al-eyebrow">Operator console</div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">System Health</h1>
            {data ? (
              <StatusBadge
                ok={allReady}
                label={allReady ? "All Systems Ready" : "Attention Needed"}
                testId="system-health-overall-badge"
              />
            ) : null}
          </div>
          <p
            className="text-sm"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <span>Live LLM, vector store, and API readiness.</span>{" "}
            <span className="tabular-nums">Auto-refreshes every 30s.</span>
            {dataUpdatedAt ? (
              <span aria-live="polite" className="tabular-nums">
                {" "}
                Updated {formatClock(dataUpdatedAt)}.
              </span>
            ) : null}
          </p>
        </div>

        <div
          data-testid="system-health-actions"
          className="flex flex-wrap items-center gap-2 print:hidden"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="system-health-refresh-btn"
            disabled={isFetching}
            className={cn(
              "rounded-full px-3.5 text-xs transition-colors",
              HEADER_BTN_IDLE_CLASS,
            )}
            onClick={handleRefresh}
          >
            <RotateCw
              data-icon="inline-start"
              className={cn("size-3.5", isFetching && "animate-spin")}
              aria-hidden="true"
            />
            Refresh
          </Button>

          {data ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="system-health-copy-btn"
              className={cn(
                "rounded-full px-3.5 text-xs transition-colors",
                copied ? COPY_BTN_SUCCESS_CLASS : HEADER_BTN_IDLE_CLASS,
              )}
              onClick={() => void handleCopyHealth()}
            >
              {copied ? (
                <>
                  <Check
                    data-icon="inline-start"
                    className="size-3.5"
                    aria-hidden="true"
                  />
                  Copied
                </>
              ) : (
                <>
                  <Copy
                    data-icon="inline-start"
                    className="size-3.5"
                    aria-hidden="true"
                  />
                  Copy Health
                </>
              )}
            </Button>
          ) : null}
        </div>
      </header>

      {canMountPipelineTrustBar ? (
        <PipelineTrustBar compact showTelemetryLink />
      ) : null}

      {isLoading ? (
        <div
          data-testid="system-health-loading"
          className="grid gap-4 md:grid-cols-2"
        >
          <Skeleton className="h-32 w-full rounded-[var(--al-radius-card)]" />
          <Skeleton className="h-32 w-full rounded-[var(--al-radius-card)]" />
          <Skeleton className="h-28 w-full rounded-[var(--al-radius-card)] md:col-span-2" />
        </div>
      ) : null}

      {isError ? (
        <ErrorState
          title="Failed to load system status"
          detail={error instanceof Error ? error.message : undefined}
          onRetry={() => void refetch()}
        />
      ) : null}

      {data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card
            data-testid="system-health-card-llm"
            className={EDITORIAL_CARD_CLASS}
          >
            <CardHeader>
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">LLM</CardTitle>
                {data.deepseek_disabled ? (
                  <Badge
                    variant="outline"
                    data-testid="system-health-deepseek-disabled-badge"
                    className={cn(
                      "font-medium tabular-nums",
                      STATUS_OK_CLASS,
                    )}
                  >
                    Local-Only ($0.00)
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex min-w-0 items-center justify-between gap-3">
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  Provider
                </span>
                <span className="min-w-0 break-words text-right font-mono">
                  {data.llm_provider}
                </span>
              </div>
              <div className="flex min-w-0 items-center justify-between gap-3">
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  Model
                </span>
                <span className="min-w-0 break-all text-right font-mono text-xs">
                  {data.llm_model}
                </span>
              </div>
              {maxConcurrency !== null ? (
                <div className="flex min-w-0 items-center justify-between gap-3">
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    Max Concurrency
                  </span>
                  <span
                    data-testid="system-health-concurrency-value"
                    className="font-mono text-xs tabular-nums"
                  >
                    {maxConcurrency}
                  </span>
                </div>
              ) : null}
              {typeof data.llm_ready === "boolean" ? (
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pt-1">
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    Engine
                  </span>
                  <StatusBadge
                    ok={data.llm_ready}
                    label={
                      data.llm_ready
                        ? llmLatencyLabel
                          ? `Ready · ${llmLatencyLabel}`
                          : "Ready"
                        : "Offline"
                    }
                    testId="admin-system-llm-status"
                  />
                </div>
              ) : null}
              {data.llm_ready === false ? (
                <div
                  data-testid="admin-system-llm-offline-callout"
                  className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
                >
                  <span
                    data-testid="admin-system-llm-hint"
                    className="min-w-0 flex-1 break-words"
                  >
                    {llmOfflineHint}
                  </span>
                  <Link
                    href="/settings"
                    data-testid="admin-system-llm-settings-link"
                    className="al-print-hide inline-flex shrink-0 items-center rounded-full border border-rose-300 bg-white px-2.5 py-0.5 text-xs font-medium text-rose-700 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a] print:hidden"
                  >
                    Settings →
                  </Link>
                  {recoverySteps.length > 0 ? (
                    <ol
                      data-testid="system-health-recovery-steps"
                      className="min-w-0 max-w-full w-full list-decimal space-y-1 border-t border-rose-300 pt-2 pl-4 text-xs text-rose-800 dark:border-rose-800 dark:text-rose-200"
                    >
                      {recoverySteps.map((step, idx) => (
                        <li
                          key={`${idx}-${step}`}
                          className="min-w-0 break-words"
                        >
                          {step}
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card
            data-testid="system-health-card-pipeline"
            className={EDITORIAL_CARD_CLASS}
          >
            <CardHeader>
              <CardTitle className="text-sm font-semibold">
                Pipeline &amp; vectors
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex min-w-0 items-center justify-between gap-3">
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  LangGraph
                </span>
                <StatusBadge
                  ok={data.langgraph_ok}
                  label={data.langgraph_ok ? "ready" : "down"}
                  testId="system-health-langgraph-badge"
                />
              </div>
              <div className="flex min-w-0 items-center justify-between gap-3">
                <span style={{ color: "var(--al-on-surface-muted)" }}>
                  ChromaDB docs
                </span>
                <span className="font-mono tabular-nums">
                  {data.chromadb_docs.toLocaleString("en-US")}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card
            data-testid="system-health-card-apis"
            className={cn(EDITORIAL_CARD_CLASS, "md:col-span-2")}
          >
            <CardHeader>
              <CardTitle className="text-sm font-semibold">
                External APIs
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <StatusBadge
                ok={data.fred_key_set}
                label={
                  data.fred_key_set
                    ? "FRED API key · Set"
                    : "FRED API key · Unset"
                }
                testId="system-health-fred-badge"
              />
              <StatusBadge
                ok={data.sec_edgar_configured}
                label={
                  data.sec_edgar_configured
                    ? "SEC EDGAR email · Configured"
                    : "SEC EDGAR email · Unset"
                }
                testId="system-health-sec-badge"
              />
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
