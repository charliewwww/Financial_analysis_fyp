import * as React from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InfoHintProps {
  /** Plain-language explanation of the term. */
  label: string;
  /** Accessible name for the trigger (defaults to "More information"). */
  srLabel?: string;
  className?: string;
}

/**
 * InfoHint — a tiny, dependency-free tooltip for explaining finance jargon.
 *
 * Reveals on hover AND keyboard focus (the trigger is a real button wired via
 * React `useId()` `aria-describedby` -> `role="tooltip"` `id`), so it works
 * for mouse, keyboard, and screen-reader users without pulling in a popover
 * library. Hidden when printing institutional tear-sheets (`print:hidden`).
 */
export function InfoHint({
  label,
  srLabel = "More information",
  className,
}: InfoHintProps) {
  const tooltipId = React.useId();

  return (
    <span
      className={cn(
        "group relative inline-flex align-middle print:hidden",
        className,
      )}
    >
      <button
        type="button"
        aria-label={srLabel}
        aria-describedby={tooltipId}
        className="inline-grid size-4 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Info className="size-3.5" aria-hidden />
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-56 -translate-x-1/2 rounded-lg border border-[var(--al-outline)] bg-white p-2.5 text-xs leading-5 text-[var(--al-on-surface-muted)] opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 dark:bg-[#161e2e]"
      >
        {label}
      </span>
    </span>
  );
}
