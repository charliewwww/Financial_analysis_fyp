"use client";

import type * as React from "react";
import { useCallback, useEffect, useMemo, useRef } from "react";

export interface MagneticPointerProps<T extends HTMLElement = HTMLElement> {
  onMouseMove: React.MouseEventHandler<T>;
  onMouseLeave: React.MouseEventHandler<T>;
}

/**
 * Returns true when magnetic specular pointer tracking should be suppressed:
 * - SSR (`window` unavailable)
 * - `prefers-reduced-motion: reduce` matches
 * - Coarse touch pointers (`(pointer: coarse)`)
 */
export function isMagneticHoverSuppressed(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof window.matchMedia !== "function") return false;
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return true;
    }
    if (window.matchMedia("(pointer: coarse)").matches) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Returns rAF-throttled `{ onMouseMove, onMouseLeave }` handlers that track the
 * pointer position relative to `currentTarget` into `--mx` and `--my` CSS custom
 * properties for `.al-magnetic-card` specular hover lighting.
 * Automatically no-ops under `prefers-reduced-motion: reduce` or `(pointer: coarse)`.
 */
export function useMagneticPointerProps<
  T extends HTMLElement = HTMLElement,
>(): MagneticPointerProps<T> {
  const rafIdRef = useRef<number | null>(null);
  const pendingRef = useRef<{
    target: HTMLElement;
    x: number;
    y: number;
  } | null>(null);

  const cancelPending = useCallback(() => {
    if (
      rafIdRef.current !== null &&
      typeof window !== "undefined" &&
      typeof window.cancelAnimationFrame === "function"
    ) {
      window.cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = null;
    pendingRef.current = null;
  }, []);

  useEffect(() => cancelPending, [cancelPending]);

  const onMouseMove = useCallback<React.MouseEventHandler<T>>((event) => {
    if (isMagneticHoverSuppressed()) return;

    const target = event.currentTarget;
    if (!target || typeof target.getBoundingClientRect !== "function") return;

    const rect = target.getBoundingClientRect();
    const x = Math.round((event.clientX - rect.left) * 10) / 10;
    const y = Math.round((event.clientY - rect.top) * 10) / 10;

    pendingRef.current = { target, x, y };

    if (rafIdRef.current !== null) return;

    const flush = () => {
      rafIdRef.current = null;
      const next = pendingRef.current;
      pendingRef.current = null;
      if (!next) return;
      next.target.style.setProperty("--mx", `${next.x}px`);
      next.target.style.setProperty("--my", `${next.y}px`);
    };

    if (
      typeof window !== "undefined" &&
      typeof window.requestAnimationFrame === "function"
    ) {
      rafIdRef.current = window.requestAnimationFrame(flush);
    } else {
      flush();
    }
  }, []);

  const onMouseLeave = useCallback<React.MouseEventHandler<T>>(
    (event) => {
      if (pendingRef.current?.target === event.currentTarget) {
        cancelPending();
      }
    },
    [cancelPending],
  );

  return useMemo(
    () => ({ onMouseMove, onMouseLeave }),
    [onMouseMove, onMouseLeave],
  );
}
