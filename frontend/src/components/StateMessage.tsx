"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Check, Copy, Inbox, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

/**
 * Shared museum-editorial empty/error state primitives.
 *
 * Uses solid opaque Light/Dark card surfaces, high-contrast semantic medallions,
 * classified error recovery hints and links, opt-in tactile desk audio cues,
 * and 1-click Markdown error detail copying.
 */

const DEFAULT_ERROR_TITLE = "Something went wrong";

const EDITORIAL_SURFACE_BASE =
  "border border-[var(--al-outline)] bg-[var(--al-surface-card)] [--al-surface-card:#ffffff] dark:[--al-surface-card:#161e2e]";

const RECOVERY_LINK_CLASS =
  "inline-flex min-w-0 max-w-full items-center justify-center rounded-full border border-[var(--al-outline)] bg-white px-3 py-1 text-xs font-medium text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]";

const SOLID_HINT_ROSE_CLASS =
  "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200";

const SOLID_HINT_AMBER_CLASS =
  "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-[#2a1f0a] dark:text-amber-200";

interface RecoveryLinkProps {
  href: "/settings" | "/observability";
  "data-testid": string;
  className: string;
  children: React.ReactNode;
}

/**
 * Direct non-nested recovery link. Uses Next.js `<Link>` on SSR and in
 * browser environments supporting `IntersectionObserver` or
 * `requestIdleCallback`, and falls back to a semantic `<a>` in minimal DOM
 * environments where `next/link`'s intersection polyfill would schedule
 * idle `setTimeout` timers on mount.
 */
function RecoveryLink({
  href,
  "data-testid": testId,
  className,
  children,
}: RecoveryLinkProps) {
  const canUseNextLink =
    typeof window === "undefined" ||
    typeof IntersectionObserver === "function" ||
    typeof window.requestIdleCallback === "function";

  if (!canUseNextLink) {
    return (
      <a href={href} data-testid={testId} className={className}>
        {children}
      </a>
    );
  }

  return (
    <Link
      href={href}
      prefetch={false}
      data-testid={testId}
      className={className}
    >
      {children}
    </Link>
  );
}

export type StateErrorCategory =
  | "engine_offline"
  | "network"
  | "rate_limit"
  | "timeout"
  | "auth";

export interface StateErrorClassification {
  category: StateErrorCategory | null;
  hint: string;
  showRecoveryLinks: boolean;
}

const EMPTY_CLASSIFICATION: StateErrorClassification = {
  category: null,
  hint: "",
  showRecoveryLinks: false,
};

/**
 * Classifies an error detail string into an actionable recovery hint and
 * determines whether Settings/Telemetry recovery links should be shown.
 */
export function classifyStateError(detail?: string): StateErrorClassification {
  const normalized =
    typeof detail === "string" ? detail.trim().toLowerCase() : "";

  if (!normalized) {
    return EMPTY_CLASSIFICATION;
  }

  if (
    /ollama|provider[\s_-]?offline|engine[\s_-]?offline|\beconnrefused\b|connection refused|\b11434\b/.test(
      normalized,
    )
  ) {
    return {
      category: "engine_offline",
      hint: "Engine offline — start Ollama or switch provider in Settings.",
      showRecoveryLinks: true,
    };
  }

  if (
    /failed to fetch|networkerror|err_connection|\b502\b|\b503\b|\b504\b|backend unreachable/.test(
      normalized,
    )
  ) {
    return {
      category: "network",
      hint: "API unreachable — check backend status and retry.",
      showRecoveryLinks: true,
    };
  }

  if (/\b429\b|rate[\s_-]?limit|quota|too many requests/.test(normalized)) {
    return {
      category: "rate_limit",
      hint: "Rate limit hit — wait a moment and retry.",
      showRecoveryLinks: false,
    };
  }

  if (/timeout|timed[\s_-]?out|deadline exceeded/.test(normalized)) {
    return {
      category: "timeout",
      hint: "Request timed out — retry in a moment.",
      showRecoveryLinks: true,
    };
  }

  if (/\b401\b|\b403\b|unauthorized|api[\s_-]?key|forbidden/.test(normalized)) {
    return {
      category: "auth",
      hint: "Session or API key issue — check Settings.",
      showRecoveryLinks: true,
    };
  }

  return EMPTY_CLASSIFICATION;
}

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
  const classified = classifyStateError(trimmedDetail);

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
        className="inline-flex size-11 items-center justify-center rounded-full border border-rose-500/30 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300"
      >
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>

      <div className="min-w-0 max-w-md">
        <p className="break-words text-sm font-semibold text-rose-700 dark:text-rose-300">
          {title}
        </p>
        {hasDetail ? (
          <p
            data-testid="error-state-detail"
            className="mt-1 break-words text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {trimmedDetail}
          </p>
        ) : null}
        {classified.hint ? (
          <p
            data-testid="error-state-hint"
            data-error-category={classified.category ?? undefined}
            className={cn(
              "mt-2 inline-flex min-w-0 max-w-full flex-wrap items-center justify-center rounded-full border px-3 py-1 text-xs font-medium leading-4 break-words",
              classified.category === "rate_limit" ||
                classified.category === "timeout"
                ? SOLID_HINT_AMBER_CLASS
                : SOLID_HINT_ROSE_CLASS,
            )}
          >
            {classified.hint}
          </p>
        ) : null}
      </div>

      {onRetry || hasDetail ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2">
          {onRetry ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="error-state-retry-btn"
              className="al-print-hide print:hidden min-w-0 max-w-full rounded-full border-[var(--al-gold)] bg-[#fef9eb] px-3.5 text-xs font-medium text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fdf2d4] hover:text-[#7c5a00] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:border-[var(--al-gold)] dark:hover:bg-[#332910] dark:hover:text-[#f5d57a]"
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
                "al-print-hide print:hidden min-w-0 max-w-full rounded-full px-3.5 text-xs transition-colors",
                copied
                  ? "border-emerald-600/50 bg-emerald-50 text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:border-emerald-700 dark:hover:bg-[#0d241b] dark:hover:text-emerald-300"
                  : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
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

      {classified.showRecoveryLinks ? (
        <div
          data-testid="error-state-recovery-links"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2"
        >
          <RecoveryLink
            href="/settings"
            data-testid="error-state-settings-link"
            className={RECOVERY_LINK_CLASS}
          >
            Settings →
          </RecoveryLink>
          <RecoveryLink
            href="/observability"
            data-testid="error-state-telemetry-link"
            className={RECOVERY_LINK_CLASS}
          >
            Telemetry →
          </RecoveryLink>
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
        className="inline-flex size-11 items-center justify-center rounded-full border border-[var(--al-gold)]/40 bg-[#fef9eb] text-[#7c5a00] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
      >
        <Inbox className="size-5" aria-hidden="true" />
      </span>

      <div className="min-w-0 max-w-md">
        <p className="break-words text-sm font-semibold text-[var(--al-on-surface)]">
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
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      ) : null}
    </div>
  );
}
