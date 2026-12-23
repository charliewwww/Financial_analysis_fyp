"use client";

import { useSyncExternalStore } from "react";

export const DISCIPLINE_STREAK_STORAGE_KEY =
  "marketpulse-discipline-history-v1";
export const DISCIPLINE_STREAK_EVENT = "mp-discipline-history-change";

const MAX_PERSISTED_HISTORY_DAYS = 180;
const HEATMAP_WINDOW_DAYS = 30;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

export interface DailyDisciplineRecord {
  stepsDone: number;
  completed: boolean;
  updatedAt: string;
}

export type DisciplineHistoryMap = Record<string, DailyDisciplineRecord>;

export interface DisciplineHeatmapCell {
  dateKey: string;
  shortLabel: string;
  stepsDone: number;
  completed: boolean;
  level: 0 | 1 | 2 | 3;
  isToday: boolean;
}

export interface DisciplineStreakSummary {
  todayKey: string;
  cells: DisciplineHeatmapCell[];
  currentStreakDays: number;
  bestStreakDays: number;
  completedLast30Days: number;
  consistencyPct: number;
  todayCompleted: boolean;
}

const EMPTY_HISTORY: DisciplineHistoryMap = Object.freeze({});

let cachedRaw: string | null | undefined = undefined;
let cachedHistory: DisciplineHistoryMap = EMPTY_HISTORY;

// ── Date Key Helpers (Asia/Hong_Kong UTC+8) ──────────────────────────────────

function clampSteps(value: number): 0 | 1 | 2 | 3 {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const floored = Math.floor(value);
  if (floored <= 0) return 0;
  if (floored >= 3) return 3;
  return floored as 0 | 1 | 2 | 3;
}

/**
 * Returns the YYYY-MM-DD calendar date key in Asia/Hong_Kong (UTC+8).
 */
export function getDisciplineHktDateKey(now?: Date): string {
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(safeDate);

  const map = new Map(parts.map((part) => [part.type, part.value]));
  const year = map.get("year") ?? "1970";
  const month = map.get("month") ?? "01";
  const day = map.get("day") ?? "01";
  return `${year}-${month}-${day}`;
}

function parseDateKeyUtcMs(dateKey: string): number | null {
  if (!DATE_KEY_PATTERN.test(dateKey)) return null;
  const [yStr, mStr, dStr] = dateKey.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function formatUtcMsToDateKey(utcMs: number): string {
  const dt = new Date(utcMs);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatUtcMsToShortLabel(utcMs: number): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  }).format(new Date(utcMs));
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const ms = parseDateKeyUtcMs(dateKey);
  if (ms == null) return dateKey;
  return formatUtcMsToDateKey(ms + deltaDays * MS_PER_DAY);
}

// ── Serialization & Store Internals ──────────────────────────────────────────

function sanitizeRecord(value: unknown): DailyDisciplineRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const rec = value as Record<string, unknown>;
  const rawSteps = typeof rec.stepsDone === "number" ? rec.stepsDone : 0;
  const stepsDone = clampSteps(rawSteps);
  const completed = rec.completed === true || stepsDone >= 3;
  const normalizedSteps = completed ? 3 : stepsDone;
  const updatedAt =
    typeof rec.updatedAt === "string" && rec.updatedAt.trim()
      ? rec.updatedAt.trim()
      : "";

  return {
    stepsDone: normalizedSteps,
    completed,
    updatedAt,
  };
}

function parseHistory(raw: string): DisciplineHistoryMap {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return EMPTY_HISTORY;
    }

    const out: DisciplineHistoryMap = {};
    let count = 0;
    for (const [key, val] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (parseDateKeyUtcMs(key) == null) continue;
      const sanitized = sanitizeRecord(val);
      if (!sanitized) continue;
      out[key] = sanitized;
      count += 1;
    }

    return count > 0 ? Object.freeze(out) : EMPTY_HISTORY;
  } catch {
    return EMPTY_HISTORY;
  }
}

function writeHistory(nextMap: DisciplineHistoryMap): DisciplineHistoryMap {
  const validKeys = Object.keys(nextMap)
    .filter((key) => parseDateKeyUtcMs(key) != null)
    .sort()
    .slice(-MAX_PERSISTED_HISTORY_DAYS);

  const pruned: DisciplineHistoryMap = {};
  for (const key of validKeys) {
    const sanitized = sanitizeRecord(nextMap[key]);
    if (sanitized) {
      pruned[key] = sanitized;
    }
  }

  const isEmpty = Object.keys(pruned).length === 0;
  const frozen: DisciplineHistoryMap = isEmpty
    ? EMPTY_HISTORY
    : Object.freeze(pruned);

  if (typeof window === "undefined") {
    return frozen;
  }

  try {
    if (isEmpty) {
      window.localStorage.removeItem(DISCIPLINE_STREAK_STORAGE_KEY);
      cachedRaw = null;
      cachedHistory = EMPTY_HISTORY;
    } else {
      const serialized = JSON.stringify(pruned);
      window.localStorage.setItem(DISCIPLINE_STREAK_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedHistory = frozen;
    }
    window.dispatchEvent(new Event(DISCIPLINE_STREAK_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }

  return cachedHistory;
}

function subscribeDisciplineHistory(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === DISCIPLINE_STREAK_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(DISCIPLINE_STREAK_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DISCIPLINE_STREAK_EVENT, handleCustom);
  };
}

function getServerDisciplineHistorySnapshot(): DisciplineHistoryMap {
  return EMPTY_HISTORY;
}

// ── Public Store Actions & Hook ──────────────────────────────────────────────

/**
 * Returns the persisted HKT discipline ritual history map with referential
 * stability for React `useSyncExternalStore`.
 */
export function getDisciplineHistory(): DisciplineHistoryMap {
  if (typeof window === "undefined") return EMPTY_HISTORY;
  try {
    const raw = window.localStorage.getItem(DISCIPLINE_STREAK_STORAGE_KEY);
    if (raw === cachedRaw) return cachedHistory;
    cachedRaw = raw;
    cachedHistory = raw ? parseHistory(raw) : EMPTY_HISTORY;
    return cachedHistory;
  } catch {
    return EMPTY_HISTORY;
  }
}

/**
 * SSR-safe, private-browsing-safe reactive hook subscribing to Sleep-Well
 * daily discipline ritual history.
 */
export function useDisciplineHistory(): DisciplineHistoryMap {
  return useSyncExternalStore(
    subscribeDisciplineHistory,
    getDisciplineHistory,
    getServerDisciplineHistorySnapshot,
  );
}

/**
 * Records daily step progress (`0..3`) for an HKT calendar date (`YYYY-MM-DD`).
 * Automatically clamps `stepsDone` into `0..3` and sets `completed = stepsDone >= 3`.
 */
export function recordDailyDisciplineProgress(
  dateKey: string,
  stepsDone: number,
): DisciplineHistoryMap {
  const safeDateKey =
    parseDateKeyUtcMs(dateKey) != null ? dateKey : getDisciplineHktDateKey();
  const clamped = clampSteps(stepsDone);
  const completed = clamped >= 3;
  const current = getDisciplineHistory();

  const nextMap: DisciplineHistoryMap = {
    ...current,
    [safeDateKey]: {
      stepsDone: clamped,
      completed,
      updatedAt: new Date().toISOString(),
    },
  };

  return writeHistory(nextMap);
}

/**
 * Clears all stored Sleep-Well discipline history from localStorage.
 */
export function clearDisciplineHistory(): void {
  writeHistory({});
}

/**
 * Optional deterministic seed helper for tests and demos: populates a realistic
 * 30-day HKT discipline history ending on `todayHktKey` (default: today HKT).
 */
export function seedSampleDisciplineHistory(
  todayHktKey?: string,
): DisciplineHistoryMap {
  const resolvedToday =
    todayHktKey && parseDateKeyUtcMs(todayHktKey) != null
      ? todayHktKey
      : getDisciplineHktDateKey();

  // Pattern of steps (oldest offset -29 .. 0): includes a 6d earlier streak,
  // occasional disciplined partial days, and a current 4d streak ending today.
  const stepsByOffsetFromToday: ReadonlyArray<[number, 0 | 1 | 2 | 3]> = [
    [-27, 3],
    [-26, 3],
    [-25, 3],
    [-24, 3],
    [-23, 3],
    [-22, 3],
    [-20, 2],
    [-18, 1],
    [-16, 3],
    [-15, 3],
    [-12, 2],
    [-10, 3],
    [-9, 3],
    [-8, 3],
    [-6, 1],
    [-3, 3],
    [-2, 3],
    [-1, 3],
    [0, 3],
  ];

  const stamp = new Date().toISOString();
  const seeded: DisciplineHistoryMap = {};
  for (const [offset, steps] of stepsByOffsetFromToday) {
    const key = shiftDateKey(resolvedToday, offset);
    seeded[key] = {
      stepsDone: steps,
      completed: steps >= 3,
      updatedAt: stamp,
    };
  }

  return writeHistory(seeded);
}

// ── Pure Streak & 30-Day Heatmap Computation ─────────────────────────────────

function isRecordCompleted(record: DailyDisciplineRecord | undefined): boolean {
  if (!record) return false;
  return record.completed === true || clampSteps(record.stepsDone) >= 3;
}

/**
 * Pure helper computing the rolling 30-day HKT heatmap cells, current streak
 * (gracefully preserving yesterday's completed streak before today's morning
 * routine finishes), all-time best streak, 30-day completion count, and rate.
 */
export function computeDisciplineStreak(
  history: Readonly<Record<string, DailyDisciplineRecord>>,
  todayHktKey?: string,
): DisciplineStreakSummary {
  const resolvedTodayKey =
    todayHktKey && parseDateKeyUtcMs(todayHktKey) != null
      ? todayHktKey
      : getDisciplineHktDateKey();
  const todayUtcMs =
    parseDateKeyUtcMs(resolvedTodayKey) ??
    parseDateKeyUtcMs(getDisciplineHktDateKey()) ??
    Date.UTC(2026, 0, 1);

  const cells: DisciplineHeatmapCell[] = [];
  let completedLast30Days = 0;

  for (let offset = -(HEATMAP_WINDOW_DAYS - 1); offset <= 0; offset += 1) {
    const cellUtcMs = todayUtcMs + offset * MS_PER_DAY;
    const dateKey = formatUtcMsToDateKey(cellUtcMs);
    const record = history[dateKey];
    const completed = isRecordCompleted(record);
    const stepsDone = completed
      ? 3
      : record
        ? clampSteps(record.stepsDone)
        : 0;
    const level = (completed ? 3 : stepsDone) as 0 | 1 | 2 | 3;

    if (completed) {
      completedLast30Days += 1;
    }

    cells.push({
      dateKey,
      shortLabel: formatUtcMsToShortLabel(cellUtcMs),
      stepsDone,
      completed,
      level,
      isToday: offset === 0,
    });
  }

  const todayCompleted = cells[cells.length - 1]?.completed === true;

  // Compute current streak: count consecutive completed days ending on today,
  // or ending on yesterday HKT if today isn't completed yet (morning grace).
  let currentStreakDays = 0;
  let cursorUtcMs = todayCompleted ? todayUtcMs : todayUtcMs - MS_PER_DAY;
  while (true) {
    const cursorKey = formatUtcMsToDateKey(cursorUtcMs);
    if (!isRecordCompleted(history[cursorKey])) break;
    currentStreakDays += 1;
    cursorUtcMs -= MS_PER_DAY;
  }

  // Compute best consecutive streak across all valid historical dates <= today.
  const completedUtcDays: number[] = [];
  for (const [key, record] of Object.entries(history)) {
    if (!isRecordCompleted(record)) continue;
    const ms = parseDateKeyUtcMs(key);
    if (ms == null || ms > todayUtcMs) continue;
    completedUtcDays.push(ms);
  }
  completedUtcDays.sort((a, b) => a - b);

  let bestStreakDays = 0;
  let runningStreak = 0;
  let prevDayMs: number | null = null;
  for (const dayMs of completedUtcDays) {
    if (prevDayMs === dayMs) continue;
    if (prevDayMs != null && dayMs - prevDayMs === MS_PER_DAY) {
      runningStreak += 1;
    } else {
      runningStreak = 1;
    }
    if (runningStreak > bestStreakDays) {
      bestStreakDays = runningStreak;
    }
    prevDayMs = dayMs;
  }

  if (currentStreakDays > bestStreakDays) {
    bestStreakDays = currentStreakDays;
  }

  const consistencyPct = Math.round(
    (completedLast30Days / HEATMAP_WINDOW_DAYS) * 100,
  );

  return {
    todayKey: resolvedTodayKey,
    cells,
    currentStreakDays,
    bestStreakDays,
    completedLast30Days,
    consistencyPct,
    todayCompleted,
  };
}
