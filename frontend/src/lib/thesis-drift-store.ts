"use client";

export const THESIS_DRIFT_STORAGE_KEY = "marketpulse-last-seen-signals-v1";
export const THESIS_DRIFT_CHANGE_EVENT = "mp-thesis-drift-change";

const EVIDENCE_DELTA_THRESHOLD_PCT = 3;
const SPOT_DELTA_THRESHOLD_PCT = 2.0;
const EARNINGS_WINDOW_DAYS = 14;
const FLOAT_EPSILON = 1e-9;

export type VisitSnapshotSignal = "BULLISH" | "BEARISH" | "NEUTRAL";

export interface TickerVisitSnapshot {
  ticker: string;
  signal: VisitSnapshotSignal;
  evidencePct: number | null;
  spot: number | null;
  daysToEarnings: number | null;
  seenAt: string;
}

export interface TickerDriftDelta {
  ticker: string;
  signalFlipped: boolean;
  prevSignal: string;
  nextSignal: string;
  evidenceDeltaPct: number | null;
  spotDeltaPct: number | null;
  earningsEnteredWindow: boolean;
  summary: string;
  chips: string[];
}

export type TickerSnapshotCollection =
  | readonly TickerVisitSnapshot[]
  | Readonly<Record<string, TickerVisitSnapshot>>;

export type PreviousSnapshotLookup =
  | Readonly<Record<string, TickerVisitSnapshot>>
  | ReadonlyMap<string, TickerVisitSnapshot>
  | null
  | undefined;

function normalizeTicker(raw: string): string {
  return raw.trim().toUpperCase();
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function parseSignal(value: unknown): VisitSnapshotSignal | null {
  if (typeof value !== "string") return null;
  const upper = value.trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BEARISH" || upper === "NEUTRAL") {
    return upper;
  }
  return null;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded =
    (Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 10)) /
    10;
  return rounded === 0 ? 0 : rounded;
}

function sanitizeSnapshot(
  raw: unknown,
  fallbackKey?: string,
): TickerVisitSnapshot | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const rawTicker =
    typeof record.ticker === "string" && record.ticker.trim()
      ? record.ticker
      : (fallbackKey ?? "");
  const ticker = normalizeTicker(rawTicker);
  if (!ticker) return null;

  const signal = parseSignal(record.signal);
  if (!signal) return null;

  return {
    ticker,
    signal,
    evidencePct: isFiniteNumber(record.evidencePct) ? record.evidencePct : null,
    spot: isPositiveFinite(record.spot) ? record.spot : null,
    daysToEarnings: isFiniteNumber(record.daysToEarnings)
      ? record.daysToEarnings
      : null,
    seenAt: typeof record.seenAt === "string" ? record.seenAt : "",
  };
}

/**
 * Pure diff engine comparing live per-ticker snapshots against the user's
 * previously seen baseline. Only diffs tickers present in `previousMap`
 * so first-time visitors see zero spurious diffs.
 */
export function computeTickerVisitDeltas(
  currentSnapshots: TickerSnapshotCollection,
  previousMap: PreviousSnapshotLookup,
): Map<string, TickerDriftDelta> {
  const result = new Map<string, TickerDriftDelta>();
  if (!previousMap) return result;

  const prevLookup = new Map<string, TickerVisitSnapshot>();
  if (previousMap instanceof Map) {
    for (const [key, item] of previousMap.entries()) {
      const sanitized = sanitizeSnapshot(item, key);
      if (sanitized) prevLookup.set(sanitized.ticker, sanitized);
    }
  } else if (typeof previousMap === "object") {
    for (const [key, item] of Object.entries(previousMap)) {
      const sanitized = sanitizeSnapshot(item, key);
      if (sanitized) prevLookup.set(sanitized.ticker, sanitized);
    }
  }

  if (prevLookup.size === 0) return result;

  const currentList: TickerVisitSnapshot[] = [];
  if (Array.isArray(currentSnapshots)) {
    for (const item of currentSnapshots) {
      const sanitized = sanitizeSnapshot(item);
      if (sanitized) currentList.push(sanitized);
    }
  } else if (currentSnapshots && typeof currentSnapshots === "object") {
    for (const [key, item] of Object.entries(currentSnapshots)) {
      const sanitized = sanitizeSnapshot(item, key);
      if (sanitized) currentList.push(sanitized);
    }
  }

  for (const current of currentList) {
    const prev = prevLookup.get(current.ticker);
    if (!prev) continue;

    const chips: string[] = [];

    const signalFlipped = current.signal !== prev.signal;
    if (signalFlipped) {
      chips.push(`${prev.signal} → ${current.signal}`);
    }

    let evidenceDeltaPct: number | null = null;
    if (
      isFiniteNumber(current.evidencePct) &&
      isFiniteNumber(prev.evidencePct)
    ) {
      const rawEvidDelta = current.evidencePct - prev.evidencePct;
      if (
        Math.abs(rawEvidDelta) + FLOAT_EPSILON >=
        EVIDENCE_DELTA_THRESHOLD_PCT
      ) {
        const roundedEvid = Math.round(rawEvidDelta);
        evidenceDeltaPct = roundedEvid === 0 ? 0 : roundedEvid;
        chips.push(
          `Evid ${evidenceDeltaPct > 0 ? "+" : ""}${evidenceDeltaPct}%`,
        );
      }
    }

    let spotDeltaPct: number | null = null;
    if (isPositiveFinite(current.spot) && isPositiveFinite(prev.spot)) {
      const rawSpotPct = ((current.spot - prev.spot) / prev.spot) * 100;
      if (Math.abs(rawSpotPct) + FLOAT_EPSILON >= SPOT_DELTA_THRESHOLD_PCT) {
        spotDeltaPct = round1(rawSpotPct);
        chips.push(
          `${spotDeltaPct > 0 ? "+" : ""}${spotDeltaPct.toFixed(1)}%`,
        );
      }
    }

    const prevDays = isFiniteNumber(prev.daysToEarnings)
      ? prev.daysToEarnings
      : null;
    const currDays = isFiniteNumber(current.daysToEarnings)
      ? current.daysToEarnings
      : null;
    const earningsEnteredWindow =
      (prevDays == null || prevDays > EARNINGS_WINDOW_DAYS) &&
      currDays != null &&
      currDays >= 0 &&
      currDays <= EARNINGS_WINDOW_DAYS;
    if (earningsEnteredWindow && currDays != null) {
      chips.push(`Earn ${Math.round(currDays)}d`);
    }

    if (chips.length === 0) continue;

    result.set(current.ticker, {
      ticker: current.ticker,
      signalFlipped,
      prevSignal: prev.signal,
      nextSignal: current.signal,
      evidenceDeltaPct,
      spotDeltaPct,
      earningsEnteredWindow,
      summary: chips.join(" · "),
      chips,
    });
  }

  return result;
}

/**
 * SSR-safe reader returning the last-seen ticker snapshots persisted in localStorage.
 */
export function readLastSeenSnapshots(): Record<string, TickerVisitSnapshot> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(THESIS_DRIFT_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, TickerVisitSnapshot> = {};
    for (const [key, item] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      const sanitized = sanitizeSnapshot(item, key);
      if (sanitized) out[sanitized.ticker] = sanitized;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * SSR-safe writer persisting sanitized last-seen ticker snapshots to localStorage.
 */
export function saveLastSeenSnapshots(
  snapshots: Record<string, TickerVisitSnapshot>,
): void {
  if (typeof window === "undefined") return;
  try {
    const normalized: Record<string, TickerVisitSnapshot> = {};
    if (snapshots && typeof snapshots === "object") {
      for (const [key, item] of Object.entries(snapshots)) {
        const sanitized = sanitizeSnapshot(item, key);
        if (sanitized) normalized[sanitized.ticker] = sanitized;
      }
    }
    if (Object.keys(normalized).length === 0) {
      window.localStorage.removeItem(THESIS_DRIFT_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        THESIS_DRIFT_STORAGE_KEY,
        JSON.stringify(normalized),
      );
    }
    window.dispatchEvent(new Event(THESIS_DRIFT_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }
}

/**
 * SSR-safe helper clearing all persisted last-seen ticker snapshots.
 */
export function clearLastSeenSnapshots(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(THESIS_DRIFT_STORAGE_KEY);
    window.dispatchEvent(new Event(THESIS_DRIFT_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }
}
