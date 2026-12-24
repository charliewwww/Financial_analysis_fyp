"use client";

import * as React from "react";
import { AlertTriangle, Check, Copy, Inbox, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

/**
 * Shared museum-editorial empty/error state primitives.
 *
 * Uses solid opaque Light/Dark card surfaces, high-contrast semantic medallions,
 * opt-in tactile desk audio cues, and 1-click Markdown error detail copying.
 */

const DEFAULT_ERROR_TITLE = "Something went wrong";

const EDITORIAL_SURFACE_BASE =
  "border border-[var(--al-outline)] bg-[var(--al-surface-card)] [--al-surface-card:#ffffff] dark:[--al-surface-card:#161e2e]";

/**
 * Builds a clean Markdown troubleshooting report for an error state.
 */
export function buildErrorStateMarkdown(title: string, detail?: string): string {
  const safeTitle = title.trim() || DEFAULT_ERROR_TITLE;
  const safeDetail = detail?.trim() ?? "";

  const lines = [
    "# MarketPulse Error Report",
    "",
    `- **Issue:** ${safeTitle}`,
  ];

  if (safeDetail.length > 0) {
    lines.push(`- **Details:** ${safeDetail}`);
  }

  return lines.join("\n");
}

export interface ErrorStateProps {
  /** Short, human title. */
  title?: string;
  /** Optional detail line (e.g. the error message). */
  detail?: string;
  /** When provided, renders a "Try again" button. */
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = DEFAULT_ERROR_TITLE,
  detail,
  onRetry,
  className,
}: ErrorStateProps) {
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

  const trimmedDetail = detail?.trim() ?? "";
  const hasDetail = trimmedDetail.length > 0;

  const handleRetry = () => {
    playDeskSound("tick");
    onRetry?.();
  };

  const handleCopyDetails = async () => {
    let ok = false;
    try {
      ok = await copyTextToClipboard(buildErrorStateMarkdown(title, detail));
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
    <div
      role="alert"
      data-testid="error-state"
      className={[
        EDITORIAL_SURFACE_BASE,
        cn(
          "flex min-w-0 max-w-full flex-col items-center gap-3.5 rounded-[var(--al-radius-card)] bg-white p-8 text-center shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]",
          className,
        ),
      ].join(" ")}
    >
      <span
        data-testid="error-state-medallion"
        aria-hidden="true"
        className="inline-flex size-11 items-center justify-center rounded-full border border-rose-500/30 bg-rose-50 text-rose-600 dark:bg-[#2a1219] dark:text-rose-300"
      >
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>

      <div className="min-w-0 max-w-md">
        <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          {title}
        </p>
        {hasDetail ? (
          <p
            className="mt-1 break-words text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {trimmedDetail}
          </p>
        ) : null}
      </div>

      {onRetry || hasDetail ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="error-state-retry-btn"
              className="rounded-full px-3.5 text-xs"
              onClick={handleRetry}
            >
              <RotateCw data-icon="inline-start" className="size-3.5" aria-hidden="true" />
              Try again
            </Button>
          ) : null}

          {hasDetail ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="error-state-copy-btn"
              className={cn(
                "print:hidden rounded-full px-3.5 text-xs transition-colors",
                copied
                  ? "border-emerald-600/50 bg-emerald-50 text-emerald-700 hover:border-emerald-600/50 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-600/50 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:bg-[#0d241b] dark:hover:text-emerald-300"
                  : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              )}
              onClick={handleCopyDetails}
            >
              {copied ? (
                <>
                  <Check data-icon="inline-start" className="size-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy data-icon="inline-start" className="size-3.5" aria-hidden="true" />
                  Copy Details
                </>
              )}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  detail?: string;
  /** Optional call-to-action node (e.g. a Link/Button). */
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ title, detail, action, className }: EmptyStateProps) {
  const trimmedDetail = detail?.trim() ?? "";

  return (
    <div
      role="status"
      data-testid="empty-state"
      className={[
        EDITORIAL_SURFACE_BASE,
        cn(
          "flex min-w-0 max-w-full flex-col items-center gap-3.5 rounded-[var(--al-radius-card)] bg-white p-8 text-center shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]",
          className,
        ),
      ].join(" ")}
    >
      <span
        data-testid="empty-state-medallion"
        aria-hidden="true"
        className="inline-flex size-11 items-center justify-center rounded-full border border-[var(--al-gold)]/40 bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
      >
        <Inbox className="size-5" aria-hidden="true" />
      </span>

      <div className="min-w-0 max-w-md">
        <p className="text-sm font-semibold text-[var(--al-on-surface)]">
          {title}
        </p>
        {trimmedDetail.length > 0 ? (
          <p
            className="mt-1 break-words text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {trimmedDetail}
          </p>
        ) : null}
      </div>

      {action ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      ) : null}
    </div>
  );
}
