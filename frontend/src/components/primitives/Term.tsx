"use client";

import * as React from "react";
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
 * itself interactive: a dotted underline signals "hover me," and a tooltip
 * with a plain-language definition appears on hover or keyboard focus.
 *
 * For ticker terms (kind: "ticker"), the tooltip deep-links directly to that
 * stock's 4-analyst Decision Desk. For product terms with an href, the tooltip
 * links to the relevant page.
 *
 * Accessibility: the trigger is a real <button> (or <a> if it has an href),
 * wired via React `useId()` (`aria-describedby` -> `role="tooltip"` `id`),
 * so it works with keyboard, touch, and screen readers.
 */
export function Term({ name, children, className, noLink }: TermProps) {
  const tooltipId = React.useId();
  const term: TermDefinition | null = lookupTerm(name);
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
    className
  );

  const tooltip = (
    <span
      id={tooltipId}
      role="tooltip"
      className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-lg border border-[var(--al-outline)] bg-white p-3 text-xs leading-5 text-[var(--al-on-surface-muted)] opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 dark:bg-[#161e2e] print:hidden"
    >
      {term.definition}
      {hasLink && (
        <span className="mt-1.5 flex items-center gap-1 font-semibold text-[var(--al-gold)]">
          <ArrowUpRight className="size-3" aria-hidden />
          {ctaLabel}
        </span>
      )}
    </span>
  );

  // If the term has a link, render an <a> trigger with a sibling tooltip.
  if (hasLink && resolvedHref) {
    return (
      <span className="group relative inline-flex align-middle">
        <Link
          href={resolvedHref}
          className={cn(triggerClass, "cursor-pointer")}
          aria-label={`${name}: ${term.definition}`}
          aria-describedby={tooltipId}
        >
          {displayText}
        </Link>
        {tooltip}
      </span>
    );
  }

  // No link — use a <button> so it's keyboard-accessible but doesn't navigate.
  return (
    <span className="group relative inline-flex align-middle">
      <button
        type="button"
        className={triggerClass}
        aria-label={`${name}: ${term.definition}`}
        aria-describedby={tooltipId}
      >
        {displayText}
      </button>
      {tooltip}
    </span>
  );
}
