"use client";

import { useSyncExternalStore } from "react";

export const PINNED_TICKERS_STORAGE_KEY = "marketpulse-pinned-tickers-v1";
export const PINNED_TICKERS_CHANGE_EVENT = "mp-pinned-tickers-change";
export const MAX_PINNED_TICKERS = 12;

const EMPTY_PINNED_TICKERS: string[] = Object.freeze([]) as unknown as string[];

let cachedRaw: string | null | undefined = undefined;
let cachedTickers: string[] = EMPTY_PINNED_TICKERS;

export function normalizePinnedTicker(ticker: string): string {
  return ticker.trim().toUpperCase().replace(/\s+/g, "");
}

function sanitizePinnedList(items: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of items) {
    if (typeof item !== "string") continue;
    const sym = normalizePinnedTicker(item);
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
    if (out.length >= MAX_PINNED_TICKERS) break;
  }

  return out;
}

function parsePinnedTickers(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_PINNED_TICKERS;
    const sanitized = sanitizePinnedList(parsed);
    return sanitized.length > 0
      ? (Object.freeze(sanitized) as unknown as string[])
      : EMPTY_PINNED_TICKERS;
  } catch {
    return EMPTY_PINNED_TICKERS;
  }
}

function getPinnedTickersSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_PINNED_TICKERS;
  try {
    const raw = window.localStorage.getItem(PINNED_TICKERS_STORAGE_KEY);
    if (raw === cachedRaw) return cachedTickers;
    cachedRaw = raw;
    cachedTickers = raw ? parsePinnedTickers(raw) : EMPTY_PINNED_TICKERS;
    return cachedTickers;
  } catch {
    return EMPTY_PINNED_TICKERS;
  }
}

function getServerPinnedTickersSnapshot(): string[] {
  return EMPTY_PINNED_TICKERS;
}

function writePinnedTickers(next: readonly string[]): string[] {
  const sanitized = sanitizePinnedList(next);
  if (typeof window === "undefined") {
    return sanitized;
  }

  try {
    if (sanitized.length === 0) {
      window.localStorage.removeItem(PINNED_TICKERS_STORAGE_KEY);
      cachedRaw = null;
      cachedTickers = EMPTY_PINNED_TICKERS;
    } else {
      const serialized = JSON.stringify(sanitized);
      window.localStorage.setItem(PINNED_TICKERS_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedTickers = Object.freeze([...sanitized]) as unknown as string[];
    }
    window.dispatchEvent(new Event(PINNED_TICKERS_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }

  return [...cachedTickers];
}

function subscribePinnedTickers(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === PINNED_TICKERS_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(PINNED_TICKERS_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PINNED_TICKERS_CHANGE_EVENT, handleCustom);
  };
}

/**
 * Reads pinned ticker symbols (normalized uppercase, deduplicated, newest first, max 12).
 */
export function readPinnedTickers(): string[] {
  return [...getPinnedTickersSnapshot()];
}

/**
 * Returns whether the given ticker is currently pinned.
 */
export function isTickerPinned(ticker: string): boolean {
  const sym = normalizePinnedTicker(ticker);
  if (!sym) return false;
  return getPinnedTickersSnapshot().includes(sym);
}

/**
 * Toggles a ticker's pinned state (newest pinned first, capped at MAX_PINNED_TICKERS).
 * Returns the new pinned state (`true` if pinned, `false` if unpinned or invalid).
 */
export function togglePinnedTicker(ticker: string): boolean {
  const sym = normalizePinnedTicker(ticker);
  if (!sym) return false;

  const current = getPinnedTickersSnapshot();
  if (current.includes(sym)) {
    writePinnedTickers(current.filter((item) => item !== sym));
    return false;
  }

  writePinnedTickers([sym, ...current].slice(0, MAX_PINNED_TICKERS));
  return true;
}

/**
 * Removes a single ticker from pinned ideas if present.
 */
export function removePinnedTicker(ticker: string): void {
  const sym = normalizePinnedTicker(ticker);
  if (!sym) return;

  const current = getPinnedTickersSnapshot();
  if (!current.includes(sym)) return;
  writePinnedTickers(current.filter((item) => item !== sym));
}

/**
 * Clears all pinned stock ideas from storage and notifies subscribers.
 */
export function clearPinnedTickers(): void {
  writePinnedTickers([]);
}

/**
 * SSR-safe, private-browsing-safe reactive hook returning pinned ticker symbols
 * with a memoized snapshot reference so `useSyncExternalStore` never loops.
 */
export function usePinnedTickers(): string[] {
  return useSyncExternalStore(
    subscribePinnedTickers,
    getPinnedTickersSnapshot,
    getServerPinnedTickersSnapshot,
  );
}
