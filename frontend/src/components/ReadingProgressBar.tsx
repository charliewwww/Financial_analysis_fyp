"use client";

import * as React from "react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export interface ReadingProgressBarProps {
  /** Accessible progressbar label (defaults to "Reading progress"). */
  label?: string;
  className?: string;
}

/**
 * Computes normalized vertical document scroll progress in `[0, 1]`.
 */
export function computeReadingProgress(): number {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return 0;
  }
  const docEl = document.documentElement;
  const body = document.body;
  const scrollHeight = Math.max(
    docEl?.scrollHeight ?? 0,
    body?.scrollHeight ?? 0,
  );
  const clientHeight =
    (typeof window.innerHeight === "number" && window.innerHeight > 0
      ? window.innerHeight
      : docEl?.clientHeight) || 0;
  const maxScrollable = scrollHeight - clientHeight;
  if (!Number.isFinite(maxScrollable) || maxScrollable <= 0) {
    return 0;
  }
  const scrollY =
    typeof window.scrollY === "number"
      ? window.scrollY
      : (docEl?.scrollTop ?? 0);
  const ratio = scrollY / maxScrollable;
  if (!Number.isFinite(ratio)) return 0;
  return Math.min(1, Math.max(0, ratio));
}

/**
 * Sleek 2px brushed-gold viewport reading progress hairline.
 * Tracks window scroll via passive scroll + resize listeners with rAF throttling,
 * renders via GPU-accelerated `transform: scaleX(...)` from `transform-origin: left`,
 * and stays completely hidden during print/PDF output.
 */
export function ReadingProgressBar({
  label = "Reading progress",
  className,
}: ReadingProgressBarProps) {
  const [progress, setProgress] = useState<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let rafId: number | null = null;

    const commitProgress = () => {
      rafId = null;
      setProgress(computeReadingProgress());
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      if (typeof window.requestAnimationFrame === "function") {
        rafId = window.requestAnimationFrame(commitProgress);
      } else {
        commitProgress();
      }
    };

    // Sync initial position on mount (e.g., anchor jump or restored scroll)
    // via rAF scheduling so React 19 never triggers synchronous setState in effect.
    scheduleUpdate();

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      if (
        rafId !== null &&
        typeof window.cancelAnimationFrame === "function"
      ) {
        window.cancelAnimationFrame(rafId);
      }
      rafId = null;
    };
  }, []);

  const pct = Math.round(progress * 100);

  return (
    <div
      data-testid="reading-progress-bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn(
        "fixed inset-x-0 top-0 z-[55] h-[2px] pointer-events-none overflow-hidden al-print-hide print:hidden",
        className,
      )}
    >
      <div
        data-testid="reading-progress-fill"
        className="h-full w-full origin-left transition-opacity duration-150"
        style={{
          background:
            "linear-gradient(90deg, var(--al-gold), var(--al-gold-light))",
          transform: `scaleX(${progress})`,
          transformOrigin: "left",
          opacity: progress > 0 ? 1 : 0,
          willChange: "transform",
        }}
      />
    </div>
  );
}
