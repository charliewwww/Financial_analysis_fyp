"use client";

import * as React from "react";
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
  "border-emerald-600/40 bg-emerald-50 text-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300";

const STATUS_FAIL_CLASS =
  "border-rose-600/40 bg-rose-50 text-rose-700 dark:bg-[#2a1219] dark:text-rose-300";

const HEADER_BTN_IDLE_CLASS =
  "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]";

const COPY_BTN_SUCCESS_CLASS =
  "border-emerald-600/50 bg-emerald-50 text-emerald-700 hover:border-emerald-600/50 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-600/50 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:bg-[#0d241b] dark:hover:text-emerald-300";

function buildSystemHealthMarkdown(
  data: SystemHealth,
  dataUpdatedAt?: number,
): string {
  const lines = [
    "# MarketPulse System Health Snapshot",
    "",
    `- **Overall Status:** ${data.langgraph_ok ? "All Systems Ready" : "Attention Needed"}`,
    `- **Provider:** ${data.llm_provider}`,
    `- **Model:** ${data.llm_model}`,
    `- **LangGraph:** ${data.langgraph_ok ? "Ready" : "Down"}`,
    `- **ChromaDB Docs:** ${data.chromadb_docs.toLocaleString("en-US")}`,
    `- **FRED API Key:** ${data.fred_key_set ? "Set" : "Unset"}`,
    `- **SEC EDGAR:** ${data.sec_edgar_configured ? "Configured" : "Unset"}`,
  ];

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
        "gap-1 font-medium",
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

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <header className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="al-eyebrow">Operator console</div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">System Health</h1>
            {data ? (
              <StatusBadge
                ok={data.langgraph_ok}
                label={
                  data.langgraph_ok ? "All Systems Ready" : "Attention Needed"
                }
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
              <CardTitle className="text-sm font-semibold">LLM</CardTitle>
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
