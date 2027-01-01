"use client";

import { useSyncExternalStore } from "react";

export const LEVEL_ALERTS_STORAGE_KEY = "marketpulse-level-alerts-v1";
export const LEVEL_ALERTS_CHANGE_EVENT = "marketpulse-level-alerts-change";

export type LevelAlertKind = "entry" | "stop" | "target";
export type LevelAlertDirection = "below" | "above";
export type LevelAlertStatus = "triggered" | "approaching" | "watching";

export interface LevelAlertRule {
  id: string;
  ticker: string;
  kind: LevelAlertKind;
  label: string;
  price: number;
  direction: LevelAlertDirection;
  currencyPrefix: string;
  createdAt: string;
  armedSpot?: number | null;
}

export interface EvaluatedLevelAlert extends LevelAlertRule {
  spot: number | null;
  distancePct: number | null;
  status: LevelAlertStatus;
  quoteDiverged: boolean;
}

export interface LevelAlertsEvaluation {
  items: EvaluatedLevelAlert[];
  triggeredCount: number;
  approachingCount: number;
  totalCount: number;
}

export interface ArmTickerPlanAlertsInput {
  ticker: string;
  currencyPrefix: string;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  entryLabel?: string;
  armedSpot?: number | null;
}

export interface UpsertSingleLevelAlertInput {
  id: string;
  ticker: string;
  kind: LevelAlertKind;
  label: string;
  price: number;
  direction: LevelAlertDirection;
  currencyPrefix?: string;
  armedSpot?: number | null;
}

const APPROACHING_THRESHOLD_PCT = 2.0;
const QUOTE_DIVERGENCE_THRESHOLD = 0.2;
const FLOAT_EPSILON = 1e-9;

const STATUS_RANK: Readonly<Record<LevelAlertStatus, number>> = {
  triggered: 0,
  approaching: 1,
  watching: 2,
};

const DEFAULT_KIND_LABEL: Readonly<Record<LevelAlertKind, string>> = {
  entry: "Limit Entry",
  stop: "Hard Stop",
  target: "Base Target",
};

const EMPTY_ALERTS: readonly LevelAlertRule[] = Object.freeze([]);

let cachedRaw: string | null | undefined = undefined;
let cachedParsed: readonly LevelAlertRule[] = EMPTY_ALERTS;

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isLevelAlertKind(value: unknown): value is LevelAlertKind {
  return value === "entry" || value === "stop" || value === "target";
}

function isLevelAlertDirection(value: unknown): value is LevelAlertDirection {
  return value === "below" || value === "above";
}

function normalizeTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}

function normalizeCurrencyPrefix(currencyPrefix: string | undefined, ticker: string): string {
  const cleaned = typeof currencyPrefix === "string" ? currencyPrefix.trim() : "";
  if (cleaned) return cleaned;
  return ticker.endsWith(".HK") ? "HK$" : "$";
}

function parseLevelAlerts(raw: string): readonly LevelAlertRule[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_ALERTS;
    const seenIds = new Set<string>();
    const valid: LevelAlertRule[] = [];

    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const id = typeof record.id === "string" ? record.id.trim() : "";
      const ticker =
        typeof record.ticker === "string" ? normalizeTicker(record.ticker) : "";
      if (
        !id ||
        !ticker ||
        seenIds.has(id) ||
        !isLevelAlertKind(record.kind) ||
        !isLevelAlertDirection(record.direction) ||
        !isPositiveFinite(record.price)
      ) {
        continue;
      }

      seenIds.add(id);
      const armedSpot = isPositiveFinite(record.armedSpot)
        ? round2(record.armedSpot)
        : undefined;
      valid.push({
        id,
        ticker,
        kind: record.kind,
        label:
          typeof record.label === "string" && record.label.trim()
            ? record.label.trim()
            : DEFAULT_KIND_LABEL[record.kind],
        price: round2(record.price),
        direction: record.direction,
        currencyPrefix: normalizeCurrencyPrefix(
          typeof record.currencyPrefix === "string" ? record.currencyPrefix : undefined,
          ticker,
        ),
        createdAt: typeof record.createdAt === "string" ? record.createdAt : "",
        ...(armedSpot != null ? { armedSpot } : {}),
      });
    }

    return valid.length === 0 ? EMPTY_ALERTS : Object.freeze(valid);
  } catch {
    return EMPTY_ALERTS;
  }
}

function readStoredAlerts(): readonly LevelAlertRule[] {
  if (typeof window === "undefined") return EMPTY_ALERTS;
  try {
    const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    cachedParsed = raw ? parseLevelAlerts(raw) : EMPTY_ALERTS;
    return cachedParsed;
  } catch {
    return EMPTY_ALERTS;
  }
}

function writeStoredAlerts(next: readonly LevelAlertRule[]): void {
  if (typeof window === "undefined") return;
  try {
    if (next.length === 0) {
      window.localStorage.removeItem(LEVEL_ALERTS_STORAGE_KEY);
      cachedRaw = null;
      cachedParsed = EMPTY_ALERTS;
    } else {
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(LEVEL_ALERTS_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedParsed = Object.freeze([...next]);
    }
    window.dispatchEvent(new Event(LEVEL_ALERTS_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }
}

function subscribeLevelAlerts(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === LEVEL_ALERTS_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(LEVEL_ALERTS_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(LEVEL_ALERTS_CHANGE_EVENT, handleCustom);
  };
}

function getLevelAlertsSnapshot(): readonly LevelAlertRule[] {
  return readStoredAlerts();
}

function getServerLevelAlertsSnapshot(): readonly LevelAlertRule[] {
  return EMPTY_ALERTS;
}

/**
 * Pure evaluator for armed price-level alerts against live spot quotes.
 * Sorted by urgency: triggered -> approaching (<=2%) -> watching.
 */
export function evaluateLevelAlerts(
  alerts: readonly LevelAlertRule[],
  spotByTicker: ReadonlyMap<string, number>,
): LevelAlertsEvaluation {
  let triggeredCount = 0;
  let approachingCount = 0;

  const evaluated: EvaluatedLevelAlert[] = alerts.map((alert) => {
    const sym = normalizeTicker(alert.ticker);
    const rawSpot = spotByTicker.get(sym) ?? spotByTicker.get(alert.ticker);
    const spot = isPositiveFinite(rawSpot) ? rawSpot : null;

    if (spot == null || !isPositiveFinite(alert.price)) {
      return {
        ...alert,
        spot,
        distancePct: null,
        status: "watching",
        quoteDiverged: false,
      };
    }

    if (
      alert.armedSpot != null &&
      isPositiveFinite(alert.armedSpot) &&
      Math.abs(spot - alert.armedSpot) / alert.armedSpot >
        QUOTE_DIVERGENCE_THRESHOLD + FLOAT_EPSILON
    ) {
      return {
        ...alert,
        spot,
        distancePct: null,
        status: "watching",
        quoteDiverged: true,
      };
    }

    if (alert.direction === "below") {
      if (spot <= alert.price) {
        triggeredCount += 1;
        return {
          ...alert,
          spot,
          distancePct: 0,
          status: "triggered",
          quoteDiverged: false,
        };
      }
      const distancePct = ((spot - alert.price) / alert.price) * 100;
      const isApproaching = distancePct <= APPROACHING_THRESHOLD_PCT + FLOAT_EPSILON;
      if (isApproaching) approachingCount += 1;
      return {
        ...alert,
        spot,
        distancePct,
        status: isApproaching ? "approaching" : "watching",
        quoteDiverged: false,
      };
    }

    // direction === "above"
    if (spot >= alert.price) {
      triggeredCount += 1;
      return {
        ...alert,
        spot,
        distancePct: 0,
        status: "triggered",
        quoteDiverged: false,
      };
    }
    const distancePct = ((alert.price - spot) / alert.price) * 100;
    const isApproaching = distancePct <= APPROACHING_THRESHOLD_PCT + FLOAT_EPSILON;
    if (isApproaching) approachingCount += 1;
    return {
      ...alert,
      spot,
      distancePct,
      status: isApproaching ? "approaching" : "watching",
      quoteDiverged: false,
    };
  });

  evaluated.sort((a, b) => {
    const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    if (a.distancePct != null && b.distancePct != null) {
      return a.distancePct - b.distancePct;
    }
    if (a.distancePct != null) return -1;
    if (b.distancePct != null) return 1;
    return 0;
  });

  return {
    items: evaluated,
    triggeredCount,
    approachingCount,
    totalCount: evaluated.length,
  };
}

/**
 * Upserts Entry (below), Stop (below), and Target (above) alerts for a ticker
 * cleanly without creating duplicate entries for that ticker.
 */
export function armTickerPlanAlerts(
  input: ArmTickerPlanAlertsInput,
): LevelAlertRule[] {
  const sym = normalizeTicker(input.ticker);
  if (!sym) return [];

  const currencyPrefix = normalizeCurrencyPrefix(input.currencyPrefix, sym);
  const createdAt = new Date().toISOString();
  const armedSpot = isPositiveFinite(input.armedSpot)
    ? round2(input.armedSpot)
    : undefined;
  const entryLabel =
    typeof input.entryLabel === "string" && input.entryLabel.trim()
      ? input.entryLabel.trim()
      : DEFAULT_KIND_LABEL.entry;

  const nextForTicker: LevelAlertRule[] = [];
  if (isPositiveFinite(input.entryPrice)) {
    nextForTicker.push({
      id: `${sym}:entry`,
      ticker: sym,
      kind: "entry",
      label: entryLabel,
      price: round2(input.entryPrice),
      direction: "below",
      currencyPrefix,
      createdAt,
      ...(armedSpot != null ? { armedSpot } : {}),
    });
  }
  if (isPositiveFinite(input.stopPrice)) {
    nextForTicker.push({
      id: `${sym}:stop`,
      ticker: sym,
      kind: "stop",
      label: DEFAULT_KIND_LABEL.stop,
      price: round2(input.stopPrice),
      direction: "below",
      currencyPrefix,
      createdAt,
      ...(armedSpot != null ? { armedSpot } : {}),
    });
  }
  if (isPositiveFinite(input.targetPrice)) {
    nextForTicker.push({
      id: `${sym}:target`,
      ticker: sym,
      kind: "target",
      label: DEFAULT_KIND_LABEL.target,
      price: round2(input.targetPrice),
      direction: "above",
      currencyPrefix,
      createdAt,
      ...(armedSpot != null ? { armedSpot } : {}),
    });
  }

  if (nextForTicker.length === 0) return [];

  const existing = readStoredAlerts();
  const remaining = existing.filter((rule) => normalizeTicker(rule.ticker) !== sym);
  writeStoredAlerts([...nextForTicker, ...remaining]);
  return nextForTicker;
}

/**
 * Upserts a single price-level alert rule matched by its deterministic `id`
 * without removing other alerts on the same ticker (such as entry, stop, target,
 * or sibling scale-out rungs). Prepends the new/updated rule, persists to
 * localStorage, and dispatches LEVEL_ALERTS_CHANGE_EVENT.
 */
export function upsertSingleLevelAlert(
  input: UpsertSingleLevelAlertInput,
): LevelAlertRule | null {
  if (typeof window === "undefined") return null;
  if (!input || typeof input !== "object") return null;

  const id = typeof input.id === "string" ? input.id.trim() : "";
  const ticker =
    typeof input.ticker === "string" ? normalizeTicker(input.ticker) : "";

  if (
    !id ||
    !ticker ||
    !isLevelAlertKind(input.kind) ||
    !isLevelAlertDirection(input.direction) ||
    !isPositiveFinite(input.price)
  ) {
    return null;
  }

  const price = round2(input.price);
  if (!(price > 0)) return null;

  const currencyPrefix = normalizeCurrencyPrefix(input.currencyPrefix, ticker);
  const label =
    typeof input.label === "string" && input.label.trim()
      ? input.label.trim()
      : DEFAULT_KIND_LABEL[input.kind];
  const roundedArmedSpot = isPositiveFinite(input.armedSpot)
    ? round2(input.armedSpot)
    : undefined;
  const armedSpot =
    roundedArmedSpot != null && roundedArmedSpot > 0
      ? roundedArmedSpot
      : undefined;

  const rule: LevelAlertRule = {
    id,
    ticker,
    kind: input.kind,
    label,
    price,
    direction: input.direction,
    currencyPrefix,
    createdAt: new Date().toISOString(),
    ...(armedSpot != null ? { armedSpot } : {}),
  };

  const existing = readStoredAlerts();
  const remaining = existing.filter((item) => item.id !== id);
  writeStoredAlerts([rule, ...remaining]);
  return rule;
}

export function removeLevelAlert(id: string): void {
  const trimmed = id.trim();
  if (!trimmed) return;
  const existing = readStoredAlerts();
  const next = existing.filter((rule) => rule.id !== trimmed);
  if (next.length === existing.length) return;
  writeStoredAlerts(next);
}

export function removeTickerAlerts(ticker: string): void {
  const sym = normalizeTicker(ticker);
  if (!sym) return;
  const existing = readStoredAlerts();
  const next = existing.filter((rule) => normalizeTicker(rule.ticker) !== sym);
  if (next.length === existing.length) return;
  writeStoredAlerts(next);
}

export function clearAllLevelAlerts(): void {
  writeStoredAlerts([]);
}

/**
 * SSR-safe, private-browsing-safe reactive hook subscribing to armed price-level alerts.
 */
export function useLevelAlerts(): readonly LevelAlertRule[] {
  return useSyncExternalStore(
    subscribeLevelAlerts,
    getLevelAlertsSnapshot,
    getServerLevelAlertsSnapshot,
  );
}
