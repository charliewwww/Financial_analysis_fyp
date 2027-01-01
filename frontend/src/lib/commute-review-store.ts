"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

export const COMMUTE_REVIEWED_STORAGE_PREFIX = "marketpulse-commute-reviewed:";
export const COMMUTE_REVIEWED_CHANGED_EVENT =
  "marketpulse:commute-reviewed-changed";

const EMPTY_REVIEWED_JSON = "[]";

export function getHktDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Hong_Kong",
  }).format(date);
}

export function getCommuteReviewedStorageKey(date: Date = new Date()): string {
  return `${COMMUTE_REVIEWED_STORAGE_PREFIX}${getHktDateKey(date)}`;
}

function subscribeReviewedTickers(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(COMMUTE_REVIEWED_STORAGE_PREFIX)) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();
  window.addEventListener("storage", handleStorage);
  window.addEventListener(COMMUTE_REVIEWED_CHANGED_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(COMMUTE_REVIEWED_CHANGED_EVENT, handleCustom);
  };
}

function getReviewedTickersSnapshot(): string {
  if (typeof window === "undefined") return EMPTY_REVIEWED_JSON;
  try {
    return (
      window.localStorage.getItem(getCommuteReviewedStorageKey()) ??
      EMPTY_REVIEWED_JSON
    );
  } catch {
    return EMPTY_REVIEWED_JSON;
  }
}

function getServerReviewedTickersSnapshot(): string {
  return EMPTY_REVIEWED_JSON;
}

function parseReviewedTickers(raw: string): Set<string> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const out = new Set<string>();
    for (const item of parsed) {
      if (typeof item === "string") {
        const cleaned = item.trim().toUpperCase();
        if (cleaned) out.add(cleaned);
      }
    }
    return out;
  } catch {
    return new Set();
  }
}

function writeReviewedTickers(next: ReadonlySet<string>): void {
  if (typeof window === "undefined") return;
  const key = getCommuteReviewedStorageKey();
  try {
    if (next.size === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify([...next]));
    }
    window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  } catch {
    /* ignore storage quota / private mode failures */
  }
}

export interface CommuteReviewedState {
  reviewedTickers: ReadonlySet<string>;
  toggleReviewed: (ticker: string) => void;
  clearReviewed: () => void;
}

export function useCommuteReviewed(): CommuteReviewedState {
  const reviewedRaw = useSyncExternalStore(
    subscribeReviewedTickers,
    getReviewedTickersSnapshot,
    getServerReviewedTickersSnapshot,
  );

  const reviewedTickers = useMemo<ReadonlySet<string>>(
    () => parseReviewedTickers(reviewedRaw),
    [reviewedRaw],
  );

  const toggleReviewed = useCallback((ticker: string) => {
    const sym = ticker.trim().toUpperCase();
    if (!sym) return;
    const next = parseReviewedTickers(getReviewedTickersSnapshot());
    if (next.has(sym)) {
      next.delete(sym);
    } else {
      next.add(sym);
    }
    writeReviewedTickers(next);
  }, []);

  const clearReviewed = useCallback(() => {
    writeReviewedTickers(new Set());
  }, []);

  return {
    reviewedTickers,
    toggleReviewed,
    clearReviewed,
  };
}
