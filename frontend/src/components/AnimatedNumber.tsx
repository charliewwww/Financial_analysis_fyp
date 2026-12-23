"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export interface AnimatedNumberProps {
  /** Target numeric value to display and smoothly animate toward on updates. */
  value: number;
  /** Formatter converting the active numeric value into display text. */
  format: (value: number) => string;
  /** Cubic-out tween duration in milliseconds (defaults to 260ms). */
  durationMs?: number;
  className?: string;
  style?: React.CSSProperties;
  testId?: string;
}

/**
 * Returns true when motion should snap immediately with zero rAF delay:
 * - SSR (`window` unavailable)
 * - `durationMs <= 0`
 * - `requestAnimationFrame` unavailable
 * - `matchMedia` unavailable (defensive accessibility fallback when reduced-motion cannot be verified)
 * - User has enabled `prefers-reduced-motion: reduce`
 */
function shouldSnapImmediately(durationMs: number): boolean {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return true;
  if (typeof window === "undefined") return true;
  if (typeof window.requestAnimationFrame !== "function") return true;
  if (typeof window.matchMedia !== "function") return true;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return true;
  }
}

/**
 * Spring-like cubic-out tabular number odometer (`1 - (1 - t)^3`).
 * Snaps immediately on SSR, initial mount, `durationMs <= 0`, or when
 * `prefers-reduced-motion: reduce` matches, and cleanly cancels any active
 * `requestAnimationFrame` on unmount or rapid target changes.
 */
export function AnimatedNumber({
  value,
  format,
  durationMs = 260,
  className,
  style,
  testId,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const displayRef = useRef<number>(value);
  const hasMountedRef = useRef<boolean>(false);
  const rafIdRef = useRef<number | null>(null);

  const snapNow = !Number.isFinite(value) || shouldSnapImmediately(durationMs);

  useEffect(() => {
    const cancelPending = () => {
      if (
        rafIdRef.current !== null &&
        typeof window !== "undefined" &&
        typeof window.cancelAnimationFrame === "function"
      ) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      rafIdRef.current = null;
    };

    cancelPending();

    // Always snap immediately on initial mount (zero rAF delay on SSR/hydration/first paint).
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      displayRef.current = value;
      setDisplayValue(value);
      return cancelPending;
    }

    const from = displayRef.current;
    const to = value;

    if (
      snapNow ||
      !Number.isFinite(from) ||
      !Number.isFinite(to) ||
      Math.abs(to - from) < 1e-9
    ) {
      displayRef.current = to;
      setDisplayValue(to);
      return cancelPending;
    }

    let startTime: number | null = null;
    const delta = to - from;

    const tick = (now: number) => {
      const timestamp =
        typeof now === "number" && Number.isFinite(now) ? now : Date.now();
      if (startTime === null) {
        startTime = timestamp;
      }

      const elapsed = Math.max(0, timestamp - startTime);
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = t >= 1 ? to : from + delta * eased;

      displayRef.current = next;
      setDisplayValue(next);

      if (t < 1) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);

    return cancelPending;
  }, [value, durationMs, snapNow]);

  const shownValue = snapNow ? value : displayValue;

  return (
    <span
      data-testid={testId}
      className={cn("tabular-nums", className)}
      style={style}
    >
      {format(shownValue)}
    </span>
  );
}
