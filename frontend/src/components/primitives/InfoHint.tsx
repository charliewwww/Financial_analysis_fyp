"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InfoHintProps {
  /** Plain-language explanation of the term. */
  label: string;
  /** Accessible name for the trigger (defaults to "More information"). */
  srLabel?: string;
  className?: string;
}

const TOOLTIP_WIDTH_PX = 224;
const VIEWPORT_MARGIN_PX = 12;
const TOOLTIP_OFFSET_PX = 8;
const TOP_CLEARANCE_PX = 96;

export interface InfoHintCoords {
  left: number;
  top: number;
  placement: "top" | "bottom";
}

/**
 * Computes viewport-clamped fixed coordinates for the portaled InfoHint tooltip
 * so it never clips off the left/right viewport edges on mobile (390px) or
 * gets cropped by `overflow-hidden` card ancestors on desktop.
 */
export function computeInfoHintCoords(
  rect: Pick<DOMRect, "left" | "top" | "bottom" | "width">,
  viewportWidth: number,
): InfoHintCoords {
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
 * InfoHint — a tiny, dependency-free tooltip for explaining finance jargon.
 *
 * Reveals on hover AND keyboard focus (the trigger is a real button wired via
 * React `useId()` `aria-describedby` -> `role="tooltip"` `id`), portaling the
 * visible tooltip to `document.body` with viewport edge clamping so it never
 * clips inside cards or narrow mobile viewports. Hidden when printing
 * institutional tear-sheets (`print:hidden`).
 */
export function InfoHint({
  label,
  srLabel = "More information",
  className,
}: InfoHintProps) {
  const tooltipId = React.useId();
  const buttonRef = React.useRef<HTMLButtonElement | null>(null);
  const [coords, setCoords] = React.useState<InfoHintCoords | null>(null);

  const openTooltip = React.useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === "undefined") return;
    setCoords(
      computeInfoHintCoords(btn.getBoundingClientRect(), window.innerWidth),
    );
  }, []);

  const closeTooltip = React.useCallback(() => {
    setCoords(null);
  }, []);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "Escape") {
        setCoords(null);
      }
    },
    [],
  );

  React.useEffect(() => {
    if (!coords) return;
    const handleRepositionOrClose = () => setCoords(null);
    window.addEventListener("scroll", handleRepositionOrClose, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", handleRepositionOrClose, {
      passive: true,
    });
    return () => {
      window.removeEventListener("scroll", handleRepositionOrClose, true);
      window.removeEventListener("resize", handleRepositionOrClose);
    };
  }, [coords]);

  const canPortal = coords !== null && typeof document !== "undefined";

  return (
    <span
      className={cn(
        "relative inline-flex align-middle print:hidden",
        className,
      )}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={srLabel}
        aria-describedby={tooltipId}
        onMouseEnter={openTooltip}
        onMouseLeave={closeTooltip}
        onFocus={openTooltip}
        onBlur={closeTooltip}
        onKeyDown={handleKeyDown}
        className="inline-grid size-4 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Info className="size-3.5" aria-hidden />
      </button>
      {canPortal ? (
        createPortal(
          <span
            id={tooltipId}
            role="tooltip"
            data-testid="info-hint-portal-tooltip"
            data-placement={coords.placement}
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform:
                coords.placement === "top" ? "translateY(-100%)" : undefined,
            }}
            className="pointer-events-none z-[120] w-56 rounded-lg border border-[var(--al-outline)] bg-white p-2.5 text-left text-xs font-normal normal-case tracking-normal leading-5 text-[var(--al-on-surface-muted)] shadow-lg dark:bg-[#161e2e] print:hidden"
          >
            {label}
          </span>,
          document.body,
        )
      ) : (
        <span
          id={tooltipId}
          role="tooltip"
          className="sr-only pointer-events-none border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]"
        >
          {label}
        </span>
      )}
    </span>
  );
}
