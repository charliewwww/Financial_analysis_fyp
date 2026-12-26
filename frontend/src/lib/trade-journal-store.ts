"use client";

import { useSyncExternalStore } from "react";

export const TRADE_JOURNAL_STORAGE_KEY = "marketpulse-trade-journal-v1";
export const TRADE_JOURNAL_CHANGE_EVENT = "marketpulse-trade-journal-change";

export type TradeJournalCurrencyPrefix = "$" | "HK$";
export type TradeJournalDirection = "LONG" | "SHORT";
export type TradeJournalStatus =
  | "planned"
  | "open"
  | "hit_target"
  | "stopped"
  | "skipped";

export interface TradeJournalEntry {
  id: string;
  createdAt: string;
  ticker: string;
  currencyPrefix: TradeJournalCurrencyPrefix;
  direction: TradeJournalDirection;
  stance: string;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number | null;
  plannedRr: number | null;
  shares: number;
  lots: number | null;
  lotSize: number | null;
  notional: number;
  riskAmount: number;
  riskPct: number;
  note: string;
  lesson?: string | null;
  status: TradeJournalStatus;
}

export interface AddTradeJournalEntryInput {
  id?: string;
  createdAt?: string;
  ticker: string;
  currencyPrefix?: string;
  direction?: TradeJournalDirection;
  stance: string;
  entryPrice: number;
  stopPrice: number;
  targetPrice?: number | null;
  plannedRr?: number | null;
  shares: number;
  lots?: number | null;
  lotSize?: number | null;
  notional: number;
  riskAmount: number;
  riskPct: number;
  note?: string;
  lesson?: string | null;
  status?: TradeJournalStatus;
}

export interface OpenUnrealizedPnl {
  pnlAmount: number;
  pnlPct: number;
  rMultiple: number | null;
  nearStop: boolean;
  nearTarget: boolean;
}

export interface AggregatedOpenPnl {
  usdPnl: number | null;
  hkdPnl: number | null;
  openWithQuoteCount: number;
}

export interface JournalDisciplineStats {
  total: number;
  /** Active plans currently in "planned" or "open" status. */
  openCount: number;
  /** Closed outcomes ("hit_target" + "stopped"). */
  closedCount: number;
  /** Win rate percentage: hit_target / (hit_target + stopped) * 100, or null if none closed. */
  winRatePct: number | null;
  /** Mean planned R:R across entries with a positive finite plannedRr, or null if none. */
  avgPlannedRr: number | null;
  /** Share of entries (0-100) with a valid directional hard stop defined, or null if empty. */
  withDefinedStopPct: number | null;
  /** Mean planned risk percentage across entries with riskPct > 0, or null if none. */
  avgRiskPct: number | null;
  /** Mean realized R-Multiple across closed entries (hit_target + stopped), or null if none closed. */
  expectancyR: number | null;
  /** Net cumulative realized R-Multiple across closed entries, or null if none closed. */
  totalRealizedR: number | null;
}

const MAX_JOURNAL_ENTRIES = 200;
const EMPTY_JOURNAL: readonly TradeJournalEntry[] = Object.freeze([]);

let cachedRaw: string | null | undefined = undefined;
let cachedParsed: readonly TradeJournalEntry[] = EMPTY_JOURNAL;
let entrySequence = 0;

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isTradeJournalDirection(value: unknown): value is TradeJournalDirection {
  return value === "LONG" || value === "SHORT";
}

export function isTradeJournalStatus(value: unknown): value is TradeJournalStatus {
  return (
    value === "planned" ||
    value === "open" ||
    value === "hit_target" ||
    value === "stopped" ||
    value === "skipped"
  );
}

function normalizeTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}

function normalizeCurrencyPrefix(
  currencyPrefix: string | undefined,
  ticker: string,
): TradeJournalCurrencyPrefix {
  const cleaned = typeof currencyPrefix === "string" ? currencyPrefix.trim() : "";
  if (cleaned === "HK$" || ticker.endsWith(".HK")) return "HK$";
  return "$";
}

function sanitizeNote(note: unknown): string {
  if (typeof note !== "string") return "";
  return note.replace(/\s+/g, " ").trim().slice(0, 240);
}

function sanitizeLesson(lesson: unknown): string | null {
  if (typeof lesson !== "string") return null;
  const cleaned = lesson.trim().slice(0, 240).trim();
  return cleaned.length > 0 ? cleaned : null;
}

function generateEntryId(ticker: string): string {
  entrySequence += 1;
  const slug = ticker.replace(/[^A-Z0-9]+/g, "").slice(0, 8) || "PLAN";
  const rand = Math.random().toString(36).slice(2, 7);
  return `tj-${slug}-${Date.now()}-${entrySequence}-${rand}`;
}

function parseTradeJournal(raw: string): readonly TradeJournalEntry[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_JOURNAL;

    const seenIds = new Set<string>();
    const valid: TradeJournalEntry[] = [];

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
        !isPositiveFinite(record.entryPrice) ||
        !isNonNegativeFinite(record.stopPrice) ||
        !isNonNegativeFinite(record.shares) ||
        !isNonNegativeFinite(record.notional) ||
        !isNonNegativeFinite(record.riskAmount) ||
        !isNonNegativeFinite(record.riskPct)
      ) {
        continue;
      }

      seenIds.add(id);

      const direction: TradeJournalDirection = isTradeJournalDirection(
        record.direction,
      )
        ? record.direction
        : "LONG";
      const status: TradeJournalStatus = isTradeJournalStatus(record.status)
        ? record.status
        : "planned";
      const targetPrice = isPositiveFinite(record.targetPrice)
        ? round2(record.targetPrice)
        : null;
      const plannedRr = isPositiveFinite(record.plannedRr)
        ? round2(record.plannedRr)
        : null;
      const lotSize = isPositiveFinite(record.lotSize)
        ? Math.round(record.lotSize)
        : null;
      const lots =
        lotSize != null && isNonNegativeFinite(record.lots)
          ? Math.round(record.lots)
          : null;

      valid.push({
        id,
        createdAt: typeof record.createdAt === "string" ? record.createdAt : "",
        ticker,
        currencyPrefix: normalizeCurrencyPrefix(
          typeof record.currencyPrefix === "string"
            ? record.currencyPrefix
            : undefined,
          ticker,
        ),
        direction,
        stance:
          typeof record.stance === "string" && record.stance.trim()
            ? record.stance.trim().toUpperCase()
            : "NEUTRAL",
        entryPrice: round2(record.entryPrice),
        stopPrice: round2(record.stopPrice),
        targetPrice,
        plannedRr,
        shares: Math.max(0, Math.round(record.shares)),
        lots,
        lotSize,
        notional: round2(record.notional),
        riskAmount: round2(record.riskAmount),
        riskPct: round2(record.riskPct),
        note: sanitizeNote(record.note),
        lesson: sanitizeLesson(record.lesson),
        status,
      });

      if (valid.length >= MAX_JOURNAL_ENTRIES) break;
    }

    return valid.length === 0 ? EMPTY_JOURNAL : Object.freeze(valid);
  } catch {
    return EMPTY_JOURNAL;
  }
}

export function readTradeJournal(): readonly TradeJournalEntry[] {
  if (typeof window === "undefined") return EMPTY_JOURNAL;
  try {
    const raw = window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    cachedParsed = raw ? parseTradeJournal(raw) : EMPTY_JOURNAL;
    return cachedParsed;
  } catch {
    return EMPTY_JOURNAL;
  }
}

function writeTradeJournal(next: readonly TradeJournalEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    if (next.length === 0) {
      window.localStorage.removeItem(TRADE_JOURNAL_STORAGE_KEY);
      cachedRaw = null;
      cachedParsed = EMPTY_JOURNAL;
    } else {
      const trimmed = next.slice(0, MAX_JOURNAL_ENTRIES);
      const serialized = JSON.stringify(trimmed);
      window.localStorage.setItem(TRADE_JOURNAL_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedParsed = Object.freeze([...trimmed]);
    }
    window.dispatchEvent(new Event(TRADE_JOURNAL_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }
}

function subscribeTradeJournal(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === TRADE_JOURNAL_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(TRADE_JOURNAL_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(TRADE_JOURNAL_CHANGE_EVENT, handleCustom);
  };
}

function getTradeJournalSnapshot(): readonly TradeJournalEntry[] {
  return readTradeJournal();
}

function getServerTradeJournalSnapshot(): readonly TradeJournalEntry[] {
  return EMPTY_JOURNAL;
}

/**
 * Append a planned trade to the personal journal (most recent first) and notify subscribers.
 */
export function addTradeJournalEntry(
  input: AddTradeJournalEntryInput,
): TradeJournalEntry {
  const ticker = normalizeTicker(input.ticker) || "TICKER";
  const currencyPrefix = normalizeCurrencyPrefix(input.currencyPrefix, ticker);
  const direction: TradeJournalDirection = isTradeJournalDirection(
    input.direction,
  )
    ? input.direction
    : "LONG";
  const status: TradeJournalStatus = isTradeJournalStatus(input.status)
    ? input.status
    : "planned";
  const lotSize = isPositiveFinite(input.lotSize)
    ? Math.round(input.lotSize)
    : null;
  const lots =
    lotSize != null && isNonNegativeFinite(input.lots)
      ? Math.round(input.lots)
      : null;

  const entry: TradeJournalEntry = {
    id:
      typeof input.id === "string" && input.id.trim()
        ? input.id.trim()
        : generateEntryId(ticker),
    createdAt:
      typeof input.createdAt === "string" && input.createdAt.trim()
        ? input.createdAt.trim()
        : new Date().toISOString(),
    ticker,
    currencyPrefix,
    direction,
    stance:
      typeof input.stance === "string" && input.stance.trim()
        ? input.stance.trim().toUpperCase()
        : "NEUTRAL",
    entryPrice: isPositiveFinite(input.entryPrice) ? round2(input.entryPrice) : 0,
    stopPrice: isNonNegativeFinite(input.stopPrice) ? round2(input.stopPrice) : 0,
    targetPrice: isPositiveFinite(input.targetPrice)
      ? round2(input.targetPrice)
      : null,
    plannedRr: isPositiveFinite(input.plannedRr) ? round2(input.plannedRr) : null,
    shares: isNonNegativeFinite(input.shares) ? Math.round(input.shares) : 0,
    lots,
    lotSize,
    notional: isNonNegativeFinite(input.notional) ? round2(input.notional) : 0,
    riskAmount: isNonNegativeFinite(input.riskAmount)
      ? round2(input.riskAmount)
      : 0,
    riskPct: isNonNegativeFinite(input.riskPct) ? round2(input.riskPct) : 0,
    note: sanitizeNote(input.note),
    lesson: sanitizeLesson(input.lesson),
    status,
  };

  const existing = readTradeJournal().filter((item) => item.id !== entry.id);
  writeTradeJournal([entry, ...existing]);
  return entry;
}

/**
 * Update the status of a single journal entry by ID.
 */
export function updateTradeJournalStatus(
  id: string,
  status: TradeJournalStatus,
): void {
  const trimmed = id.trim();
  if (!trimmed || !isTradeJournalStatus(status)) return;
  const existing = readTradeJournal();
  let changed = false;
  const next = existing.map((entry) => {
    if (entry.id !== trimmed) return entry;
    if (entry.status === status) return entry;
    changed = true;
    return { ...entry, status };
  });
  if (!changed) return;
  writeTradeJournal(next);
}

/**
 * Update the post-trade reflection/lesson of a single journal entry by ID.
 */
export function updateTradeJournalLesson(
  id: string,
  lesson: string,
): TradeJournalEntry[] {
  const trimmedId = id.trim();
  const existing = readTradeJournal();
  if (!trimmedId) return [...existing];

  const nextLesson = sanitizeLesson(lesson);
  let changed = false;
  const next: TradeJournalEntry[] = existing.map((entry) => {
    if (entry.id !== trimmedId) return entry;
    const currentLesson = sanitizeLesson(entry.lesson);
    if (currentLesson === nextLesson) return entry;
    changed = true;
    return { ...entry, lesson: nextLesson };
  });

  if (!changed) return next;
  writeTradeJournal(next);
  return next;
}

const LEVEL_PROXIMITY_PCT = 0.02;
const FLOAT_EPSILON = 1e-9;

/**
 * Pure computation of live unrealized P&L and stop/target proximity for an open trade.
 */
export function computeOpenUnrealizedPnl(
  entry: TradeJournalEntry,
  livePrice: number | null | undefined,
): OpenUnrealizedPnl | null {
  if (
    entry.status !== "open" ||
    livePrice == null ||
    !Number.isFinite(livePrice) ||
    livePrice <= 0 ||
    !Number.isFinite(entry.entryPrice) ||
    entry.entryPrice <= 0 ||
    !Number.isFinite(entry.shares) ||
    entry.shares <= 0
  ) {
    return null;
  }

  const priceDelta =
    entry.direction === "SHORT"
      ? entry.entryPrice - livePrice
      : livePrice - entry.entryPrice;
  const pnlAmount = round2(priceDelta * entry.shares);
  const pnlPct = round2((priceDelta / entry.entryPrice) * 100);
  const rMultiple = isPositiveFinite(entry.riskAmount)
    ? round2(pnlAmount / entry.riskAmount)
    : null;

  const nearStop = isPositiveFinite(entry.stopPrice)
    ? entry.direction === "SHORT"
      ? livePrice >= entry.stopPrice * (1 - LEVEL_PROXIMITY_PCT) - FLOAT_EPSILON
      : livePrice <= entry.stopPrice * (1 + LEVEL_PROXIMITY_PCT) + FLOAT_EPSILON
    : false;

  const targetPrice = entry.targetPrice;
  const nearTarget =
    targetPrice != null && isPositiveFinite(targetPrice)
      ? entry.direction === "SHORT"
        ? livePrice <= targetPrice * (1 + LEVEL_PROXIMITY_PCT) + FLOAT_EPSILON
        : livePrice >= targetPrice * (1 - LEVEL_PROXIMITY_PCT) - FLOAT_EPSILON
      : false;

  return {
    pnlAmount,
    pnlPct,
    rMultiple,
    nearStop,
    nearTarget,
  };
}

/**
 * Pure computation of aggregated live unrealized P&L across open trades,
 * strictly separated by currency ("$" vs "HK$") so USD and HKD are never summed together.
 */
export function computeAggregatedOpenPnl(
  entries: readonly TradeJournalEntry[],
  livePricesByTicker:
    | Readonly<Record<string, number>>
    | ReadonlyMap<string, number>,
): AggregatedOpenPnl {
  const normalizedPrices = new Map<string, number>();
  if (livePricesByTicker instanceof Map) {
    for (const [ticker, price] of livePricesByTicker.entries()) {
      if (typeof ticker === "string" && isPositiveFinite(price)) {
        normalizedPrices.set(normalizeTicker(ticker), price);
      }
    }
  } else if (livePricesByTicker && typeof livePricesByTicker === "object") {
    for (const [ticker, price] of Object.entries(livePricesByTicker)) {
      if (isPositiveFinite(price)) {
        normalizedPrices.set(normalizeTicker(ticker), price);
      }
    }
  }

  let usdSum = 0;
  let hasUsd = false;
  let hkdSum = 0;
  let hasHkd = false;
  let openWithQuoteCount = 0;

  for (const entry of entries) {
    if (entry.status !== "open") continue;
    const sym = normalizeTicker(entry.ticker);
    const livePrice = normalizedPrices.get(sym);
    const pnl = computeOpenUnrealizedPnl(entry, livePrice);
    if (!pnl) continue;

    openWithQuoteCount += 1;
    if (entry.currencyPrefix === "HK$" || sym.endsWith(".HK")) {
      hkdSum += pnl.pnlAmount;
      hasHkd = true;
    } else {
      usdSum += pnl.pnlAmount;
      hasUsd = true;
    }
  }

  return {
    usdPnl: hasUsd ? round2(usdSum) : null,
    hkdPnl: hasHkd ? round2(hkdSum) : null,
    openWithQuoteCount,
  };
}

/**
 * Remove a single journal entry by ID.
 */
export function removeTradeJournalEntry(id: string): void {
  const trimmed = id.trim();
  if (!trimmed) return;
  const existing = readTradeJournal();
  const next = existing.filter((entry) => entry.id !== trimmed);
  if (next.length === existing.length) return;
  writeTradeJournal(next);
}

/**
 * Clear all persisted trade journal entries.
 */
export function clearTradeJournal(): void {
  writeTradeJournal([]);
}

/**
 * Pure computation of realized R-Multiple for a closed trade journal entry.
 * Stopped trades realize -1.0R (honoring hard stop); hit-target trades realize
 * their positive finite plannedRr (or +1.0R fallback if plannedRr is absent).
 */
export function computeEntryRealizedR(entry: TradeJournalEntry): number | null {
  if (entry.status === "stopped") return -1;
  if (entry.status === "hit_target") {
    return entry.plannedRr != null &&
      Number.isFinite(entry.plannedRr) &&
      entry.plannedRr > 0
      ? round2(entry.plannedRr)
      : 1;
  }
  return null;
}

/**
 * Pure computation of personal trade-discipline KPIs across logged plans.
 */
export function computeJournalDisciplineStats(
  entries: readonly TradeJournalEntry[],
): JournalDisciplineStats {
  const total = entries.length;
  if (total === 0) {
    return {
      total: 0,
      openCount: 0,
      closedCount: 0,
      winRatePct: null,
      avgPlannedRr: null,
      withDefinedStopPct: null,
      avgRiskPct: null,
      expectancyR: null,
      totalRealizedR: null,
    };
  }

  let openCount = 0;
  let hitTargetCount = 0;
  let stoppedCount = 0;
  let definedStopCount = 0;
  let rrSum = 0;
  let rrCount = 0;
  let riskSum = 0;
  let riskCount = 0;
  let realizedRSum = 0;

  for (const entry of entries) {
    if (entry.status === "planned" || entry.status === "open") {
      openCount += 1;
    } else if (entry.status === "hit_target") {
      hitTargetCount += 1;
    } else if (entry.status === "stopped") {
      stoppedCount += 1;
    }

    const realizedR = computeEntryRealizedR(entry);
    if (realizedR != null) {
      realizedRSum += realizedR;
    }

    const hasValidStop =
      isPositiveFinite(entry.stopPrice) &&
      isPositiveFinite(entry.entryPrice) &&
      (entry.direction === "SHORT"
        ? entry.stopPrice > entry.entryPrice
        : entry.stopPrice < entry.entryPrice);
    if (hasValidStop) {
      definedStopCount += 1;
    }

    if (isPositiveFinite(entry.plannedRr)) {
      rrSum += entry.plannedRr;
      rrCount += 1;
    }

    if (isPositiveFinite(entry.riskPct)) {
      riskSum += entry.riskPct;
      riskCount += 1;
    }
  }

  const closedCount = hitTargetCount + stoppedCount;
  const winRatePct =
    closedCount > 0 ? round1((hitTargetCount / closedCount) * 100) : null;
  const avgPlannedRr = rrCount > 0 ? round2(rrSum / rrCount) : null;
  const withDefinedStopPct = round1((definedStopCount / total) * 100);
  const avgRiskPct = riskCount > 0 ? round2(riskSum / riskCount) : null;
  const expectancyR =
    closedCount > 0 ? round2(realizedRSum / closedCount) : null;
  const totalRealizedR = closedCount > 0 ? round2(realizedRSum) : null;

  return {
    total,
    openCount,
    closedCount,
    winRatePct,
    avgPlannedRr,
    withDefinedStopPct,
    avgRiskPct,
    expectancyR,
    totalRealizedR,
  };
}

/**
 * Neutralize spreadsheet formula triggers (=, +, -, @, tab, CR) and quote per RFC-4180.
 */
function escapeCsvCell(value: string | number | null | undefined): string {
  if (value == null) return "";
  let text = String(value);
  if (typeof value === "string" && text.length > 0) {
    // Neutralize leading spreadsheet formula characters (including after leading spaces/tabs)
    if (/^[=+\-@\t\r]/.test(text) || /^[\s]+[=+\-@]/.test(text)) {
      text = `'${text}`;
    }
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

const CSV_HEADERS = [
  "ID",
  "Created At",
  "Ticker",
  "Currency",
  "Direction",
  "Stance",
  "Status",
  "Entry Price",
  "Stop Price",
  "Target Price",
  "Planned R:R",
  "Shares",
  "HKEX Lots",
  "Lot Size",
  "Notional",
  "Risk Amount",
  "Risk %",
  "Note",
  "Lesson",
] as const;

/**
 * Build a strict RFC-4180 CSV export with formula-injection neutralization.
 */
export function buildTradeJournalCsv(
  entries: readonly TradeJournalEntry[],
): string {
  const rows: string[] = [CSV_HEADERS.map(escapeCsvCell).join(",")];

  for (const entry of entries) {
    const row = [
      entry.id,
      entry.createdAt,
      entry.ticker,
      entry.currencyPrefix,
      entry.direction,
      entry.stance,
      entry.status,
      entry.entryPrice.toFixed(2),
      entry.stopPrice.toFixed(2),
      entry.targetPrice != null ? entry.targetPrice.toFixed(2) : "",
      entry.plannedRr != null ? entry.plannedRr.toFixed(2) : "",
      entry.shares,
      entry.lots != null ? entry.lots : "",
      entry.lotSize != null ? entry.lotSize : "",
      entry.notional.toFixed(2),
      entry.riskAmount.toFixed(2),
      entry.riskPct.toFixed(2),
      entry.note,
      entry.lesson ?? "",
    ];
    rows.push(row.map(escapeCsvCell).join(","));
  }

  return rows.join("\r\n");
}

/**
 * SSR-safe, private-browsing-safe reactive hook subscribing to personal trade journal entries.
 */
export function useTradeJournal(): readonly TradeJournalEntry[] {
  return useSyncExternalStore(
    subscribeTradeJournal,
    getTradeJournalSnapshot,
    getServerTradeJournalSnapshot,
  );
}
