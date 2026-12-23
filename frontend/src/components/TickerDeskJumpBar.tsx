"use client";

import * as React from "react";
import { MessageSquareText, ShieldCheck, Star } from "lucide-react";

import { openEvidenceChat } from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import {
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import { cn } from "@/lib/utils";

export interface TickerDeskJumpSection {
  id: string;
  label: string;
  shortcutHint?: string;
}

export const DEFAULT_TICKER_DESK_JUMP_SECTIONS: readonly TickerDeskJumpSection[] = [
  { id: "desk-verdict-hero", label: "Verdict" },
  { id: "desk-specialist-cards", label: "4 Desks" },
  { id: "trade-discipline-planner", label: "Trade Plan", shortcutHint: "P" },
  { id: "full-research-dossier", label: "Full Dossier" },
] as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function scrollToDeskSection(sectionId: string): boolean {
  if (typeof document === "undefined") return false;
  const target = document.getElementById(sectionId);
  if (!target) return false;
  if (typeof target.scrollIntoView === "function") {
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
  }
  return true;
}

export interface TickerDeskJumpBarProps {
  ticker: string;
  /** Optional custom section anchors; defaults to Verdict, 4 Desks, Trade Plan, Full Dossier. */
  sections?: readonly TickerDeskJumpSection[];
  /** Whether #trade-discipline-planner is active for this ticker. */
  hasTradePlan?: boolean;
  /** Whether #full-research-dossier is active for this ticker. */
  hasDossier?: boolean;
  /** Optional lead card ID attached when opening Evidence Chat. */
  leadCardId?: number | null;
  /** Opens BuyRealityCheckModal for the active ticker. */
  onOpenBuyCheck?: () => void;
  /** Optional custom handler for Ask Chat; defaults to openEvidenceChat({ ticker, cardId }). */
  onAskChat?: () => void;
  className?: string;
}

export function TickerDeskJumpBar({
  ticker,
  sections = DEFAULT_TICKER_DESK_JUMP_SECTIONS,
  hasTradePlan,
  hasDossier,
  leadCardId,
  onOpenBuyCheck,
  onAskChat,
  className,
}: TickerDeskJumpBarProps) {
  const pinnedTickers = usePinnedTickers();
  const normalizedTicker = ticker.trim().toUpperCase().replace(/\s+/g, "");

  const propEnabledSections = React.useMemo(
    () =>
      sections.filter((section) => {
        if (section.id === "trade-discipline-planner" && hasTradePlan === false) {
          return false;
        }
        if (section.id === "full-research-dossier" && hasDossier === false) {
          return false;
        }
        return true;
      }),
    [sections, hasTradePlan, hasDossier],
  );

  const [domPresentIds, setDomPresentIds] = React.useState<string[] | null>(null);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    let cancelled = false;
    const syncTargets = () => {
      if (cancelled) return;
      const found = propEnabledSections
        .map((section) => section.id)
        .filter((id) => Boolean(document.getElementById(id)));
      setDomPresentIds((prev) => {
        if (
          prev === null &&
          (found.length === 0 || found.length === propEnabledSections.length)
        ) {
          return prev;
        }
        if (
          prev &&
          prev.length === found.length &&
          prev.every((value, idx) => value === found[idx])
        ) {
          return prev;
        }
        return found;
      });
    };
    queueMicrotask(syncTargets);
    return () => {
      cancelled = true;
    };
  }, [propEnabledSections, normalizedTicker]);

  // Only filter by DOM presence when at least one section anchor exists in the document;
  // in isolated renders without target anchors, keep prop-enabled sections visible.
  const visibleSections = React.useMemo(() => {
    if (!domPresentIds || domPresentIds.length === 0) {
      return propEnabledSections;
    }
    const presentSet = new Set(domPresentIds);
    return propEnabledSections.filter((section) => presentSet.has(section.id));
  }, [propEnabledSections, domPresentIds]);

  const [activeState, setActiveState] = React.useState<{
    ticker: string;
    sectionId: string;
  } | null>(null);

  const resolvedActiveId = React.useMemo(() => {
    if (
      activeState &&
      activeState.ticker === normalizedTicker &&
      visibleSections.some((section) => section.id === activeState.sectionId)
    ) {
      return activeState.sectionId;
    }
    return visibleSections[0]?.id ?? null;
  }, [activeState, normalizedTicker, visibleSections]);

  const visibleSectionIdsKey = visibleSections.map((section) => section.id).join(",");

  React.useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof document === "undefined" ||
      typeof window.IntersectionObserver !== "function"
    ) {
      return;
    }

    const ids = visibleSectionIdsKey ? visibleSectionIdsKey.split(",") : [];
    if (ids.length === 0) return;

    const targets = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;

    const validIds = new Set(ids);
    const visibility = new Map<
      string,
      { isIntersecting: boolean; ratio: number; seq: number }
    >();
    let seq = 0;

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const targetId = (entry.target as HTMLElement | null)?.id;
          if (!targetId || !validIds.has(targetId)) continue;
          seq += 1;
          visibility.set(targetId, {
            isIntersecting: Boolean(entry.isIntersecting),
            ratio:
              typeof entry.intersectionRatio === "number" &&
              Number.isFinite(entry.intersectionRatio)
                ? entry.intersectionRatio
                : entry.isIntersecting
                  ? 1
                  : 0,
            seq,
          });
        }

        let bestId: string | null = null;
        let bestRatio = -1;
        let bestSeq = -1;
        for (const [id, state] of visibility.entries()) {
          if (!state.isIntersecting) continue;
          if (
            state.ratio > bestRatio ||
            (state.ratio === bestRatio && state.seq > bestSeq)
          ) {
            bestId = id;
            bestRatio = state.ratio;
            bestSeq = state.seq;
          }
        }

        if (bestId) {
          setActiveState((prev) =>
            prev &&
            prev.ticker === normalizedTicker &&
            prev.sectionId === bestId
              ? prev
              : { ticker: normalizedTicker, sectionId: bestId },
          );
        }
      },
      {
        rootMargin: "-112px 0px -55% 0px",
        threshold: [0, 0.15, 0.4, 0.75],
      },
    );

    for (const el of targets) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [visibleSectionIdsKey, normalizedTicker]);

  function handleJumpClick(sectionId: string) {
    setActiveState({ ticker: normalizedTicker, sectionId });
    scrollToDeskSection(sectionId);
    playDeskSound("tick");
  }

  function handleBuyCheckClick() {
    if (!onOpenBuyCheck) return;
    playDeskSound("tick");
    onOpenBuyCheck();
  }

  function handleAskChatClick() {
    playDeskSound("tick");
    if (onAskChat) {
      onAskChat();
      return;
    }
    if (!normalizedTicker) return;
    openEvidenceChat({
      ticker: normalizedTicker,
      cardId: leadCardId ?? undefined,
    });
  }

  function handlePinClick() {
    if (!normalizedTicker) return;
    togglePinnedTicker(normalizedTicker);
    playDeskSound("tick");
  }

  const pinned =
    Boolean(normalizedTicker) &&
    pinnedTickers.some((symbol) => symbol === normalizedTicker);

  if (!normalizedTicker) return null;

  return (
    <nav
      data-testid="ticker-desk-jump-bar"
      aria-label={`Section quick-jump navigation for ${normalizedTicker}`}
      className={cn(
        "al-print-hide sticky top-[60px] z-30 min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[var(--al-on-surface)] opacity-100 shadow-sm dark:border-slate-700 dark:bg-[#161e2e] print:hidden",
        className,
      )}
      style={{ opacity: 1, isolation: "isolate" }}
    >
      <div
        data-testid="jump-bar-layout"
        className="flex min-w-0 max-w-full flex-col items-stretch gap-2 md:flex-row md:items-center md:justify-between"
      >
        {/* Left: Compact ticker badge + section jump pills */}
        <div
          data-testid="jump-bar-sections-row"
          className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-1.5 md:w-auto md:flex-1"
        >
          <span
            data-testid="jump-bar-ticker-badge"
            className="inline-flex shrink-0 items-center rounded-lg border border-[var(--al-gold)]/40 bg-[var(--al-gold-container)] px-2 py-1 font-mono text-xs font-bold tracking-tight text-[var(--al-gold)]"
          >
            {normalizedTicker}
          </span>

          <div
            aria-label="Decision Desk sections"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1"
          >
            {visibleSections.map((section) => {
              const isActive = resolvedActiveId === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  data-testid={`jump-bar-pill-${section.id}`}
                  data-section-id={section.id}
                  data-active={isActive ? "true" : "false"}
                  aria-current={isActive ? "location" : undefined}
                  title={
                    section.shortcutHint
                      ? `Jump to ${section.label} (${section.shortcutHint})`
                      : `Jump to ${section.label}`
                  }
                  onClick={() => handleJumpClick(section.id)}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-[border-color,background-color,color,box-shadow,transform] duration-150 active:scale-[0.98]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                    isActive
                      ? "border-[var(--al-gold)]/75 bg-[var(--al-gold-container)] font-semibold text-[var(--al-on-surface)] ring-1 ring-[var(--al-gold)]/55"
                      : "border-slate-200 bg-slate-50 font-medium text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
                  )}
                >
                  <span>{section.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: 1-click Buy Check, Ask Chat & Pin utility micro-buttons */}
        <div
          data-testid="jump-bar-actions-row"
          className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-start gap-1.5 border-t border-slate-200/80 pt-2 dark:border-slate-700/80 md:w-auto md:shrink-0 md:justify-end md:border-t-0 md:pt-0"
        >
          {onOpenBuyCheck ? (
            <button
              type="button"
              data-testid="jump-bar-buy-check-btn"
              onClick={handleBuyCheckClick}
              title={`Open "Should I Buy Now?" Anti-FOMO check for ${normalizedTicker} (B)`}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--al-gold)]/65 bg-[var(--al-gold-container)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-[border-color,background-color,color,transform] duration-150 hover:border-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            >
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Buy Check</span>
              <kbd className="hidden min-w-[1.125rem] items-center justify-center rounded border border-[var(--al-gold)]/45 bg-white px-1 py-0.5 font-mono text-[10px] font-semibold leading-none text-[var(--al-gold)] dark:bg-[#0f172a] sm:inline-flex">
                B
              </kbd>
            </button>
          ) : null}

          <button
            type="button"
            data-testid="jump-bar-ask-chat-btn"
            onClick={handleAskChatClick}
            title={`Open grounded Evidence Chat for ${normalizedTicker}`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-[border-color,background-color,color,transform] duration-150 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:border-slate-700 dark:bg-[#0f172a]"
          >
            <MessageSquareText
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Ask Chat</span>
          </button>

          <button
            type="button"
            data-testid="jump-bar-pin-btn"
            aria-pressed={pinned}
            onClick={handlePinClick}
            title={
              pinned
                ? "Unpin ticker"
                : "Pin ticker for quick Cmd+K access"
            }
            style={pinned ? { color: "var(--al-gold)" } : undefined}
            className={cn(
              "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
              pinned
                ? "border-[var(--al-gold)]/65 bg-[var(--al-gold-container)] hover:border-[var(--al-gold)]"
                : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
            )}
          >
            <Star
              className={cn("size-3.5 shrink-0", pinned && "fill-current")}
              fill={pinned ? "currentColor" : "none"}
              style={pinned ? { color: "var(--al-gold)" } : undefined}
              aria-hidden="true"
            />
            <span>{pinned ? "Pinned" : "Pin"}</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
