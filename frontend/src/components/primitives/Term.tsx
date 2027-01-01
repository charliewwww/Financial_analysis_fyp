"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { lookupTerm, type TermDefinition } from "@/lib/terms";

export interface TermProps {
  /** The term key to look up in the terms dictionary (e.g. "VST", "signal"). */
  name: string;
  /** Override the display text (defaults to the term key itself). */
  children?: React.ReactNode;
  className?: string;
  /** Force tooltip-only mode (no link), even if the term has an href.
   *  Use this inside <Link> containers to avoid nested <a> tags. */
  noLink?: boolean;
}

const TOOLTIP_WIDTH_PX = 256;
const VIEWPORT_MARGIN_PX = 12;
const TOOLTIP_OFFSET_PX = 8;
const TOP_CLEARANCE_PX = 112;

export interface TermTooltipCoords {
  left: number;
  top: number;
  placement: "top" | "bottom";
}

/**
 * Computes viewport-clamped fixed coordinates for the portaled Term tooltip
 * so it never clips off the left/right viewport edges on mobile (390px) or
 * gets cropped by `overflow-hidden` card ancestors on desktop.
 */
export function computeTermTooltipCoords(
  rect: Pick<DOMRect, "left" | "top" | "bottom" | "width">,
  viewportWidth: number,
): TermTooltipCoords {
  const safeViewportW =
    Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 1024;
  const maxLeft = Math.max(
    VIEWPORT_MARGIN_PX,
    safeViewportW - TOOLTIP_WIDTH_PX - VIEWPORT_MARGIN_PX,
  );
  const idealLeft = rect.left + rect.width / 2 - TOOLTIP_WIDTH_PX / 2;
  const left = Math.round(
    Math.min(Math.max(VIEWPORT_MARGIN_PX, idealLeft), maxLeft),
  );
  const placement: "top" | "bottom" =
    rect.top >= TOP_CLEARANCE_PX ? "top" : "bottom";
  const top = Math.round(
    placement === "top"
      ? rect.top - TOOLTIP_OFFSET_PX
      : rect.bottom + TOOLTIP_OFFSET_PX,
  );
  return { left, top, placement };
}

/**
 * Resolve the navigation target for a glossary term.
 *
 * Ticker terms targeting `/tickers` deep-link directly to that ticker's
 * 4-analyst Decision Desk (`/tickers?ticker=NVDA`, `/tickers?ticker=0700.HK`).
 */
export function resolveTermHref(
  name: string,
  term: TermDefinition,
): string | null {
  if (!term.href) return null;
  if (term.kind === "ticker" && term.href === "/tickers") {
    const normalized = name.trim().toUpperCase();
    return normalized
      ? `/tickers?ticker=${encodeURIComponent(normalized)}`
      : term.href;
  }
  return term.href;
}

/**
 * Term — an inline, hover-to-explain annotation for jargon and tickers.
 *
 * Unlike InfoHint (which adds a separate info icon), Term makes the word
 * itself interactive: a dotted underline signals "hover me," and a viewport-
 * clamped tooltip with a plain-language definition portals to `document.body`
 * on hover or keyboard focus so it never clips inside cards or narrow mobile
 * viewports.
 *
 * For ticker terms (kind: "ticker"), the tooltip deep-links directly to that
 * stock's 4-analyst Decision Desk. For product terms with an href, the tooltip
 * links to the relevant page.
 *
 * Accessibility: the trigger is a real <button> (or <a> if it has an href),
 * wired via React `useId()` (`aria-describedby` -> `role="tooltip"` `id`),
 * so it works with keyboard, touch, and screen readers with zero duplicate IDs.
 */
export function Term({ name, children, className, noLink }: TermProps) {
  const tooltipId = React.useId();
  const term: TermDefinition | null = lookupTerm(name);
  const [coords, setCoords] = React.useState<TermTooltipCoords | null>(null);

  const openTooltip = React.useCallback(
    (event: React.SyntheticEvent<HTMLElement>) => {
      if (typeof window === "undefined") return;
      setCoords(
        computeTermTooltipCoords(
          event.currentTarget.getBoundingClientRect(),
          window.innerWidth,
        ),
      );
    },
    [],
  );

  const closeTooltip = React.useCallback(() => {
    setCoords(null);
  }, []);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key === "Escape") {
        setCoords(null);
      }
    },
    [],
  );

  React.useEffect(() => {
    if (!coords || !term) return;
    const handleRepositionOrClose = () => setCoords(null);
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCoords(null);
      }
    };
    window.addEventListener("scroll", handleRepositionOrClose, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", handleRepositionOrClose, {
      passive: true,
    });
    window.addEventListener("keydown", handleWindowKeyDown);
    return () => {
      window.removeEventListener("scroll", handleRepositionOrClose, true);
      window.removeEventListener("resize", handleRepositionOrClose);
      window.removeEventListener("keydown", handleWindowKeyDown);
    };
  }, [coords, term]);

  const displayText = children ?? name;
  const kind = term?.kind;

  // If the term isn't in the dictionary, just render plain text — no annotation.
  if (!term) {
    return <span className={className}>{displayText}</span>;
  }

  const isTicker = kind === "ticker";
  const resolvedHref = resolveTermHref(name, term);
  const hasLink = Boolean(resolvedHref) && !noLink;
  const normalizedSymbol = name.trim().toUpperCase();
  const ctaLabel = isTicker ? `Open ${normalizedSymbol} Desk` : "Explore";

  const triggerClass = cn(
    "al-term",
    isTicker && "al-term-ticker",
    className,
  );

  const tooltipContent = (
    <>
      {term.definition}
      {hasLink && (
        <span className="mt-1.5 flex items-center gap-1 font-semibold text-[var(--al-gold)]">
          <ArrowUpRight className="size-3" aria-hidden />
          {ctaLabel}
        </span>
      )}
    </>
  );

  const canPortal = coords !== null && typeof document !== "undefined";

  const tooltip = canPortal ? (
    createPortal(
      <span
        id={tooltipId}
        role="tooltip"
        data-testid="term-portal-tooltip"
        data-placement={coords.placement}
        style={{
          position: "fixed",
          left: `${coords.left}px`,
          top: `${coords.top}px`,
          transform:
            coords.placement === "top" ? "translateY(-100%)" : undefined,
        }}
        className="pointer-events-none z-[120] w-64 rounded-lg border border-[var(--al-outline)] bg-white p-3 text-left text-xs font-normal normal-case tracking-normal leading-5 text-[var(--al-on-surface-muted)] shadow-lg dark:bg-[#161e2e] print:hidden"
      >
        {tooltipContent}
      </span>,
      document.body,
    )
  ) : (
    <span
      id={tooltipId}
      role="tooltip"
      className="sr-only pointer-events-none border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#161e2e] print:hidden"
    >
      {tooltipContent}
    </span>
  );

  // If the term has a link, render an <a> trigger with a sibling/portaled tooltip.
  if (hasLink && resolvedHref) {
    return (
      <span className="relative inline-flex align-middle">
        <Link
          href={resolvedHref}
          className={cn(triggerClass, "cursor-pointer")}
          aria-label={`${name}: ${term.definition}`}
          aria-describedby={tooltipId}
          onMouseEnter={openTooltip}
          onMouseLeave={closeTooltip}
          onFocus={openTooltip}
          onBlur={closeTooltip}
          onKeyDown={handleKeyDown}
        >
          {displayText}
        </Link>
        {tooltip}
      </span>
    );
  }

  // No link — use a <button> so it's keyboard-accessible but doesn't navigate.
  return (
    <span className="relative inline-flex align-middle">
      <button
        type="button"
        className={triggerClass}
        aria-label={`${name}: ${term.definition}`}
        aria-describedby={tooltipId}
        onMouseEnter={openTooltip}
        onMouseLeave={closeTooltip}
        onFocus={openTooltip}
        onBlur={closeTooltip}
        onKeyDown={handleKeyDown}
      >
        {displayText}
      </button>
      {tooltip}
    </span>
  );
}
