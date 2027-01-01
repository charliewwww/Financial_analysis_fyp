"use client";

import { useSyncExternalStore } from "react";

export const TICKER_NOTES_STORAGE_KEY = "marketpulse-ticker-notes-v1";
export const TICKER_NOTES_CHANGE_EVENT = "marketpulse-ticker-notes-change";
export const TICKER_NOTE_MAX_LENGTH = 200;
export const MAX_TICKER_NOTES = 200;

export interface TickerNoteEntry {
  ticker: string;
  note: string;
  updatedAt: string;
}

const EMPTY_TICKER_NOTES: Readonly<Record<string, TickerNoteEntry>> =
  Object.freeze({});

let cachedRaw: string | null | undefined = undefined;
let cachedNotes: Readonly<Record<string, TickerNoteEntry>> = EMPTY_TICKER_NOTES;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Normalizes a ticker symbol for personal note storage:
 * - Uppercases & removes inner whitespace (matching `pinned-tickers-store.ts`)
 * - Normalizes bare numeric HKEX codes (`700`, `0700`, `00700`, `700.hk`) to 4-digit `.HK` (`0700.HK`)
 *   (5-digit numeric codes > 9999 stay 5 digits with `.HK`).
 */
export function normalizeNoteTicker(ticker: string): string {
  if (typeof ticker !== "string") return "";
  const compact = ticker.trim().toUpperCase().replace(/\s+/g, "");
  if (!compact) return "";

  const hkNumericMatch = compact.match(/^(\d{1,5})(?:\.HK)?$/);
  if (hkNumericMatch) {
    const num = Number.parseInt(hkNumericMatch[1], 10);
    if (!Number.isFinite(num) || num <= 0 || num > 99999) {
      return "";
    }
    const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
    return `${padded}.HK`;
  }

  return compact;
}

/**
 * Cleans and caps a private 1-line investment thesis reminder to `TICKER_NOTE_MAX_LENGTH`.
 */
export function sanitizeTickerNoteText(note: string): string {
  if (typeof note !== "string") return "";
  return note
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, TICKER_NOTE_MAX_LENGTH)
    .trim();
}

/**
 * Validates and sanitizes an unknown parsed JSON payload into a clean
 * `Record<string, TickerNoteEntry>` map. Used by both storage reads and
 * `workspace-backup.ts` restore validation.
 */
export function sanitizeTickerNotesMap(
  raw: unknown,
): Record<string, TickerNoteEntry> {
  if (!isPlainObject(raw)) return {};

  const out: Record<string, TickerNoteEntry> = {};
  let count = 0;

  for (const [key, item] of Object.entries(raw)) {
    if (count >= MAX_TICKER_NOTES) break;
    if (!isPlainObject(item)) continue;

    const rawTicker =
      typeof item.ticker === "string" && item.ticker.trim()
        ? item.ticker
        : key;
    const sym = normalizeNoteTicker(rawTicker);
    if (!sym) continue;

    const cleanedNote =
      typeof item.note === "string" ? sanitizeTickerNoteText(item.note) : "";
    if (!cleanedNote) continue;

    const updatedAt =
      typeof item.updatedAt === "string" ? item.updatedAt.trim() : "";

    if (!(sym in out)) {
      count += 1;
    }
    out[sym] = {
      ticker: sym,
      note: cleanedNote,
      updatedAt,
    };
  }

  return out;
}

function freezeNotesRecord(
  record: Readonly<Record<string, TickerNoteEntry>>,
): Readonly<Record<string, TickerNoteEntry>> {
  const keys = Object.keys(record);
  if (keys.length === 0) return EMPTY_TICKER_NOTES;

  const frozen: Record<string, TickerNoteEntry> = {};
  for (const key of keys) {
    const entry = record[key];
    if (!entry) continue;
    frozen[key] = Object.freeze({ ...entry });
  }
  return Object.freeze(frozen);
}

function parseTickerNotes(raw: string): Readonly<Record<string, TickerNoteEntry>> {
  try {
    const parsed: unknown = JSON.parse(raw);
    const sanitized = sanitizeTickerNotesMap(parsed);
    return freezeNotesRecord(sanitized);
  } catch {
    return EMPTY_TICKER_NOTES;
  }
}

function getTickerNotesSnapshot(): Readonly<Record<string, TickerNoteEntry>> {
  if (typeof window === "undefined") return EMPTY_TICKER_NOTES;
  try {
    const raw = window.localStorage.getItem(TICKER_NOTES_STORAGE_KEY);
    if (raw === cachedRaw) return cachedNotes;
    cachedRaw = raw;
    cachedNotes = raw ? parseTickerNotes(raw) : EMPTY_TICKER_NOTES;
    return cachedNotes;
  } catch {
    return EMPTY_TICKER_NOTES;
  }
}

function getServerTickerNotesSnapshot(): Readonly<
  Record<string, TickerNoteEntry>
> {
  return EMPTY_TICKER_NOTES;
}

function writeTickerNotes(
  next: Readonly<Record<string, TickerNoteEntry>>,
): Readonly<Record<string, TickerNoteEntry>> {
  const sanitized = sanitizeTickerNotesMap(next);
  const frozen = freezeNotesRecord(sanitized);
  const isEmpty = Object.keys(sanitized).length === 0;

  if (typeof window === "undefined") {
    return frozen;
  }

  try {
    if (isEmpty) {
      window.localStorage.removeItem(TICKER_NOTES_STORAGE_KEY);
      cachedRaw = null;
      cachedNotes = EMPTY_TICKER_NOTES;
    } else {
      const serialized = JSON.stringify(sanitized);
      window.localStorage.setItem(TICKER_NOTES_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedNotes = frozen;
    }
    window.dispatchEvent(new Event(TICKER_NOTES_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }

  return cachedNotes;
}

function subscribeTickerNotes(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === TICKER_NOTES_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(TICKER_NOTES_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(TICKER_NOTES_CHANGE_EVENT, handleCustom);
  };
}

/**
 * Reads all saved private per-ticker thesis notes (normalized keys).
 */
export function readTickerNotes(): Readonly<Record<string, TickerNoteEntry>> {
  const snapshot = getTickerNotesSnapshot();
  const out: Record<string, TickerNoteEntry> = {};
  for (const [key, entry] of Object.entries(snapshot)) {
    out[key] = { ...entry };
  }
  return out;
}

/**
 * Returns the saved private note entry for a single ticker, or `null` if none exists.
 */
export function getTickerNote(ticker: string): TickerNoteEntry | null {
  const sym = normalizeNoteTicker(ticker);
  if (!sym) return null;
  const entry = getTickerNotesSnapshot()[sym];
  return entry ? { ...entry } : null;
}

/**
 * Saves a concise private 1-line investment thesis note for a ticker (trimmed &
 * truncated to 200 chars). Saving an empty/whitespace-only string deletes the
 * existing note cleanly and returns `null`.
 */
export function saveTickerNote(
  ticker: string,
  note: string,
  now?: Date,
): TickerNoteEntry | null {
  const sym = normalizeNoteTicker(ticker);
  if (!sym) return null;

  const cleaned = sanitizeTickerNoteText(note);
  if (!cleaned) {
    removeTickerNote(sym);
    return null;
  }

  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const entry: TickerNoteEntry = {
    ticker: sym,
    note: cleaned,
    updatedAt: safeDate.toISOString(),
  };

  const current = getTickerNotesSnapshot();
  writeTickerNotes({
    ...current,
    [sym]: entry,
  });

  return { ...entry };
}

/**
 * Removes a single ticker's saved note if present and notifies subscribers.
 */
export function removeTickerNote(ticker: string): void {
  const sym = normalizeNoteTicker(ticker);
  if (!sym) return;

  const current = getTickerNotesSnapshot();
  if (!(sym in current)) return;

  const next: Record<string, TickerNoteEntry> = {};
  for (const [key, entry] of Object.entries(current)) {
    if (key !== sym) {
      next[key] = entry;
    }
  }
  writeTickerNotes(next);
}

/**
 * Replaces the entire ticker-notes store atomically (sanitized) and notifies subscribers.
 */
export function replaceTickerNotes(
  notes: Readonly<Record<string, TickerNoteEntry>>,
): Readonly<Record<string, TickerNoteEntry>> {
  const written = writeTickerNotes(notes);
  const out: Record<string, TickerNoteEntry> = {};
  for (const [key, entry] of Object.entries(written)) {
    out[key] = { ...entry };
  }
  return out;
}

/**
 * Clears all saved per-ticker notes from storage and notifies subscribers.
 */
export function clearTickerNotes(): void {
  writeTickerNotes({});
}

/**
 * SSR-safe, private-browsing-safe reactive hook returning all saved ticker notes
 * with a memoized snapshot reference so `useSyncExternalStore` never loops.
 */
export function useTickerNotes(): Readonly<Record<string, TickerNoteEntry>> {
  return useSyncExternalStore(
    subscribeTickerNotes,
    getTickerNotesSnapshot,
    getServerTickerNotesSnapshot,
  );
}

/**
 * SSR-safe reactive hook returning the saved personal note for a single ticker
 * (or `null` when none exists).
 */
export function useTickerNote(ticker: string): TickerNoteEntry | null {
  const notes = useTickerNotes();
  const sym = normalizeNoteTicker(ticker);
  if (!sym) return null;
  return notes[sym] ?? null;
}
