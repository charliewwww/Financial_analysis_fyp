"use client";

import {
  DISCIPLINE_STREAK_EVENT,
  DISCIPLINE_STREAK_STORAGE_KEY,
  getDisciplineHistory,
  type DailyDisciplineRecord,
  type DisciplineHistoryMap,
} from "@/lib/discipline-streak-store";
import {
  LEVEL_ALERTS_CHANGE_EVENT,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertDirection,
  type LevelAlertKind,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  MAX_PINNED_TICKERS,
  normalizePinnedTicker,
  PINNED_TICKERS_CHANGE_EVENT,
  PINNED_TICKERS_STORAGE_KEY,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  getPortfolioState,
  inferPortfolioCurrency,
  normalizePortfolioTicker,
  PORTFOLIO_CHANGE_EVENT,
  PORTFOLIO_STORAGE_KEY,
  type HoldingThesisTag,
  type PortfolioHolding,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  DEFAULT_RISK_PROFILE,
  readPersonalRiskProfile,
  RISK_PROFILE_BOUNDS,
  RISK_PROFILE_CHANGE_EVENT,
  RISK_PROFILE_STORAGE_KEY,
  type PersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import {
  readTickerNotes,
  sanitizeTickerNotesMap,
  TICKER_NOTES_CHANGE_EVENT,
  TICKER_NOTES_STORAGE_KEY,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import {
  isTradeJournalStatus,
  readTradeJournal,
  TRADE_JOURNAL_CHANGE_EVENT,
  TRADE_JOURNAL_STORAGE_KEY,
  type TradeJournalCurrencyPrefix,
  type TradeJournalDirection,
  type TradeJournalEntry,
  type TradeJournalStatus,
} from "@/lib/trade-journal-store";

export const WORKSPACE_BACKUP_SCHEMA_VERSION = 1 as const;
export const WORKSPACE_BACKUP_APP_NAME = "MarketPulse" as const;

export const COMMUTE_ROUTINE_STORAGE_KEY = "marketpulse-commute-routine";
export const COMMUTE_ROUTINE_CHANGE_EVENT =
  "marketpulse-commute-routine-change";

export interface WorkspaceCommuteRoutine {
  post_us_close: boolean;
  hkex_lunch: boolean;
  pre_us_open: boolean;
}

export const DEFAULT_WORKSPACE_COMMUTE_ROUTINE: Readonly<WorkspaceCommuteRoutine> =
  Object.freeze({
    post_us_close: true,
    hkex_lunch: true,
    pre_us_open: false,
  });

export interface WorkspaceBackupStores {
  portfolio: PortfolioState;
  tradeJournal: TradeJournalEntry[];
  disciplineStreak: DisciplineHistoryMap;
  riskProfile: PersonalRiskProfile;
  levelAlerts: LevelAlertRule[];
  commuteRoutine?: WorkspaceCommuteRoutine;
  pinnedTickers?: string[];
  tickerNotes?: Record<string, TickerNoteEntry>;
}

export interface WorkspaceBackupSnapshot {
  schemaVersion: typeof WORKSPACE_BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  app: typeof WORKSPACE_BACKUP_APP_NAME;
  stores: WorkspaceBackupStores;
}

export interface WorkspaceBackupCounts {
  holdings: number;
  trades: number;
  streakDays: number;
  alerts: number;
  pinnedTickers: number;
  tickerNotes: number;
  riskCustomized: boolean;
}

export interface CreatedWorkspaceBackup {
  snapshot: WorkspaceBackupSnapshot;
  counts: WorkspaceBackupCounts;
}

export interface DownloadedWorkspaceBackup extends CreatedWorkspaceBackup {
  filename: string;
  json: string;
}

export type ValidateWorkspaceBackupResult =
  | {
      ok: true;
      snapshot: WorkspaceBackupSnapshot;
      summary: WorkspaceBackupCounts;
    }
  | {
      ok: false;
      error: string;
    };

const MAX_HOLDINGS = 100;
const MAX_JOURNAL_ENTRIES = 200;
const MAX_DISCIPLINE_HISTORY_DAYS = 180;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const THESIS_TAG_BY_LOWER: Readonly<Record<string, HoldingThesisTag>> = {
  compounder: "Compounder",
  swing: "Swing",
  dividend: "Dividend",
  turnaround: "Turnaround",
  hedge: "Hedge",
};

const DEFAULT_ALERT_KIND_LABEL: Readonly<Record<LevelAlertKind, string>> = {
  entry: "Limit Entry",
  stop: "Hard Stop",
  target: "Base Target",
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, value)));
}

function clampSteps(value: unknown): 0 | 1 | 2 | 3 {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const floored = Math.floor(value);
  if (floored <= 0) return 0;
  if (floored >= 3) return 3;
  return floored as 0 | 1 | 2 | 3;
}

function isValidDateKey(dateKey: string): boolean {
  if (!DATE_KEY_PATTERN.test(dateKey)) return false;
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
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function isPreferredBroker(value: unknown): value is PreferredBroker {
  return (
    value === "Futu / Moomoo" ||
    value === "IBKR" ||
    value === "SoFi / Saxo" ||
    value === "Generic"
  );
}

function isLevelAlertKind(value: unknown): value is LevelAlertKind {
  return value === "entry" || value === "stop" || value === "target";
}

function isLevelAlertDirection(value: unknown): value is LevelAlertDirection {
  return value === "below" || value === "above";
}

function isTradeJournalDirection(
  value: unknown,
): value is TradeJournalDirection {
  return value === "LONG" || value === "SHORT";
}

function normalizeJournalCurrencyPrefix(
  prefix: unknown,
  ticker: string,
): TradeJournalCurrencyPrefix {
  const cleaned = typeof prefix === "string" ? prefix.trim() : "";
  if (cleaned === "HK$" || ticker.endsWith(".HK")) return "HK$";
  return "$";
}

function normalizeAlertCurrencyPrefix(
  prefix: unknown,
  ticker: string,
): string {
  const cleaned = typeof prefix === "string" ? prefix.trim() : "";
  if (cleaned) return cleaned;
  return ticker.endsWith(".HK") ? "HK$" : "$";
}

function sanitizeHoldingNote(note: unknown): string | undefined {
  if (typeof note !== "string") return undefined;
  const cleaned = note.replace(/\s+/g, " ").trim().slice(0, 160);
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeJournalNote(note: unknown): string {
  if (typeof note !== "string") return "";
  return note.replace(/\s+/g, " ").trim().slice(0, 240);
}

function sanitizeJournalLesson(lesson: unknown): string | null {
  if (typeof lesson !== "string") return null;
  const cleaned = lesson.trim().slice(0, 240).trim();
  return cleaned.length > 0 ? cleaned : null;
}

function sanitizePortfolioState(raw: unknown): PortfolioState {
  if (!isPlainObject(raw)) {
    return { holdings: [], idleCashUsd: 0, idleCashHkd: 0 };
  }
  const idleCashUsd = isNonNegativeFinite(raw.idleCashUsd)
    ? round2(raw.idleCashUsd)
    : 0;
  const idleCashHkd = isNonNegativeFinite(raw.idleCashHkd)
    ? round2(raw.idleCashHkd)
    : 0;

  const rawHoldings = Array.isArray(raw.holdings) ? raw.holdings : [];
  const seenIds = new Set<string>();
  const seenTickers = new Set<string>();
  const holdings: PortfolioHolding[] = [];

  for (const item of rawHoldings) {
    if (!isPlainObject(item)) continue;
    const ticker =
      typeof item.ticker === "string"
        ? normalizePortfolioTicker(item.ticker)
        : "";
    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : ticker
          ? `pf-${ticker.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
          : "";
    if (
      !id ||
      !ticker ||
      seenIds.has(id) ||
      seenTickers.has(ticker) ||
      !isPositiveFinite(item.shares) ||
      !isPositiveFinite(item.avgCost)
    ) {
      continue;
    }

    seenIds.add(id);
    seenTickers.add(ticker);
    const currency = inferPortfolioCurrency(
      ticker,
      typeof item.currency === "string" ? item.currency : undefined,
    );
    const thesisTag =
      typeof item.thesisTag === "string"
        ? THESIS_TAG_BY_LOWER[item.thesisTag.trim().toLowerCase()]
        : undefined;
    const note = sanitizeHoldingNote(item.note);

    holdings.push({
      id,
      ticker,
      shares: round2(item.shares),
      avgCost: round2(item.avgCost),
      currency,
      ...(thesisTag ? { thesisTag } : {}),
      ...(note ? { note } : {}),
      addedAt: typeof item.addedAt === "string" ? item.addedAt : "",
    });

    if (holdings.length >= MAX_HOLDINGS) break;
  }

  return {
    holdings,
    idleCashUsd,
    idleCashHkd,
  };
}

function sanitizeTradeJournalEntries(raw: unknown): TradeJournalEntry[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const valid: TradeJournalEntry[] = [];

  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const ticker =
      typeof item.ticker === "string" ? item.ticker.trim().toUpperCase() : "";
    if (
      !id ||
      !ticker ||
      seenIds.has(id) ||
      !isPositiveFinite(item.entryPrice) ||
      !isNonNegativeFinite(item.stopPrice) ||
      !isNonNegativeFinite(item.shares) ||
      !isNonNegativeFinite(item.notional) ||
      !isNonNegativeFinite(item.riskAmount) ||
      !isNonNegativeFinite(item.riskPct)
    ) {
      continue;
    }

    seenIds.add(id);
    const direction: TradeJournalDirection = isTradeJournalDirection(
      item.direction,
    )
      ? item.direction
      : "LONG";
    const status: TradeJournalStatus = isTradeJournalStatus(item.status)
      ? item.status
      : "planned";
    const targetPrice = isPositiveFinite(item.targetPrice)
      ? round2(item.targetPrice)
      : null;
    const plannedRr = isPositiveFinite(item.plannedRr)
      ? round2(item.plannedRr)
      : null;
    const lotSize = isPositiveFinite(item.lotSize)
      ? Math.round(item.lotSize)
      : null;
    const lots =
      lotSize != null && isNonNegativeFinite(item.lots)
        ? Math.round(item.lots)
        : null;

    valid.push({
      id,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
      ticker,
      currencyPrefix: normalizeJournalCurrencyPrefix(
        item.currencyPrefix,
        ticker,
      ),
      direction,
      stance:
        typeof item.stance === "string" && item.stance.trim()
          ? item.stance.trim().toUpperCase()
          : "NEUTRAL",
      entryPrice: round2(item.entryPrice),
      stopPrice: round2(item.stopPrice),
      targetPrice,
      plannedRr,
      shares: Math.max(0, Math.round(item.shares)),
      lots,
      lotSize,
      notional: round2(item.notional),
      riskAmount: round2(item.riskAmount),
      riskPct: round2(item.riskPct),
      note: sanitizeJournalNote(item.note),
      lesson: sanitizeJournalLesson(item.lesson),
      status,
    });

    if (valid.length >= MAX_JOURNAL_ENTRIES) break;
  }

  return valid;
}

function sanitizeDisciplineHistory(raw: unknown): DisciplineHistoryMap {
  if (!isPlainObject(raw)) return {};

  const validKeys = Object.keys(raw)
    .filter(isValidDateKey)
    .sort()
    .slice(-MAX_DISCIPLINE_HISTORY_DAYS);

  const out: DisciplineHistoryMap = {};
  for (const key of validKeys) {
    const val = raw[key];
    if (!isPlainObject(val)) continue;
    const stepsDone = clampSteps(val.stepsDone);
    const completed = val.completed === true || stepsDone >= 3;
    const record: DailyDisciplineRecord = {
      stepsDone: completed ? 3 : stepsDone,
      completed,
      updatedAt:
        typeof val.updatedAt === "string" && val.updatedAt.trim()
          ? val.updatedAt.trim()
          : "",
    };
    out[key] = record;
  }

  return out;
}

function sanitizeRiskProfile(raw: unknown): PersonalRiskProfile {
  if (!isPlainObject(raw)) {
    return { ...DEFAULT_RISK_PROFILE };
  }

  const usAccountUsd = isFiniteNumber(raw.usAccountUsd)
    ? clampInt(
        raw.usAccountUsd,
        RISK_PROFILE_BOUNDS.usAccountUsd.min,
        RISK_PROFILE_BOUNDS.usAccountUsd.max,
      )
    : DEFAULT_RISK_PROFILE.usAccountUsd;

  const hkAccountHkd = isFiniteNumber(raw.hkAccountHkd)
    ? clampInt(
        raw.hkAccountHkd,
        RISK_PROFILE_BOUNDS.hkAccountHkd.min,
        RISK_PROFILE_BOUNDS.hkAccountHkd.max,
      )
    : DEFAULT_RISK_PROFILE.hkAccountHkd;

  const rawRiskPct = isFiniteNumber(raw.defaultRiskPct)
    ? Math.min(
        RISK_PROFILE_BOUNDS.defaultRiskPct.max,
        Math.max(RISK_PROFILE_BOUNDS.defaultRiskPct.min, raw.defaultRiskPct),
      )
    : DEFAULT_RISK_PROFILE.defaultRiskPct;
  const defaultRiskPct = round2(rawRiskPct);

  const maxSingleNameCapPct = isFiniteNumber(raw.maxSingleNameCapPct)
    ? clampInt(
        raw.maxSingleNameCapPct,
        RISK_PROFILE_BOUNDS.maxSingleNameCapPct.min,
        RISK_PROFILE_BOUNDS.maxSingleNameCapPct.max,
      )
    : DEFAULT_RISK_PROFILE.maxSingleNameCapPct;

  const preferredBroker: PreferredBroker = isPreferredBroker(
    raw.preferredBroker,
  )
    ? raw.preferredBroker
    : DEFAULT_RISK_PROFILE.preferredBroker;

  const differsFromDefault =
    usAccountUsd !== DEFAULT_RISK_PROFILE.usAccountUsd ||
    hkAccountHkd !== DEFAULT_RISK_PROFILE.hkAccountHkd ||
    defaultRiskPct !== DEFAULT_RISK_PROFILE.defaultRiskPct ||
    maxSingleNameCapPct !== DEFAULT_RISK_PROFILE.maxSingleNameCapPct ||
    preferredBroker !== DEFAULT_RISK_PROFILE.preferredBroker;

  const customized =
    typeof raw.customized === "boolean" ? raw.customized : differsFromDefault;

  return {
    usAccountUsd,
    hkAccountHkd,
    defaultRiskPct,
    maxSingleNameCapPct,
    preferredBroker,
    customized,
  };
}

function isDefaultRiskProfile(profile: PersonalRiskProfile): boolean {
  return (
    profile.usAccountUsd === DEFAULT_RISK_PROFILE.usAccountUsd &&
    profile.hkAccountHkd === DEFAULT_RISK_PROFILE.hkAccountHkd &&
    profile.defaultRiskPct === DEFAULT_RISK_PROFILE.defaultRiskPct &&
    profile.maxSingleNameCapPct === DEFAULT_RISK_PROFILE.maxSingleNameCapPct &&
    profile.preferredBroker === DEFAULT_RISK_PROFILE.preferredBroker &&
    profile.customized === DEFAULT_RISK_PROFILE.customized
  );
}

function sanitizeLevelAlerts(raw: unknown): LevelAlertRule[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const valid: LevelAlertRule[] = [];

  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const ticker =
      typeof item.ticker === "string" ? item.ticker.trim().toUpperCase() : "";
    if (
      !id ||
      !ticker ||
      seenIds.has(id) ||
      !isLevelAlertKind(item.kind) ||
      !isLevelAlertDirection(item.direction) ||
      !isPositiveFinite(item.price)
    ) {
      continue;
    }

    seenIds.add(id);
    const armedSpot = isPositiveFinite(item.armedSpot)
      ? round2(item.armedSpot)
      : undefined;
    valid.push({
      id,
      ticker,
      kind: item.kind,
      label:
        typeof item.label === "string" && item.label.trim()
          ? item.label.trim()
          : DEFAULT_ALERT_KIND_LABEL[item.kind],
      price: round2(item.price),
      direction: item.direction,
      currencyPrefix: normalizeAlertCurrencyPrefix(item.currencyPrefix, ticker),
      createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
      ...(armedSpot != null ? { armedSpot } : {}),
    });
  }

  return valid;
}

function sanitizeCommuteRoutine(raw: unknown): WorkspaceCommuteRoutine {
  if (!isPlainObject(raw)) {
    return { ...DEFAULT_WORKSPACE_COMMUTE_ROUTINE };
  }
  return {
    post_us_close:
      typeof raw.post_us_close === "boolean"
        ? raw.post_us_close
        : DEFAULT_WORKSPACE_COMMUTE_ROUTINE.post_us_close,
    hkex_lunch:
      typeof raw.hkex_lunch === "boolean"
        ? raw.hkex_lunch
        : DEFAULT_WORKSPACE_COMMUTE_ROUTINE.hkex_lunch,
    pre_us_open:
      typeof raw.pre_us_open === "boolean"
        ? raw.pre_us_open
        : DEFAULT_WORKSPACE_COMMUTE_ROUTINE.pre_us_open,
  };
}

function sanitizePinnedTickers(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of raw) {
    if (typeof item !== "string") continue;
    const sym = normalizePinnedTicker(item);
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
    if (out.length >= MAX_PINNED_TICKERS) break;
  }

  return out;
}

function readStoredLevelAlerts(): LevelAlertRule[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return sanitizeLevelAlerts(parsed);
  } catch {
    return [];
  }
}

function readStoredCommuteRoutine(): WorkspaceCommuteRoutine {
  if (typeof window === "undefined") {
    return { ...DEFAULT_WORKSPACE_COMMUTE_ROUTINE };
  }
  try {
    const raw = window.localStorage.getItem(COMMUTE_ROUTINE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WORKSPACE_COMMUTE_ROUTINE };
    const parsed: unknown = JSON.parse(raw);
    return sanitizeCommuteRoutine(parsed);
  } catch {
    return { ...DEFAULT_WORKSPACE_COMMUTE_ROUTINE };
  }
}

/**
 * Counts completed Sleep-Well discipline streak days persisted in a history map.
 */
export function countCompletedDisciplineDays(
  history: Readonly<DisciplineHistoryMap>,
): number {
  let count = 0;
  for (const record of Object.values(history)) {
    if (!record) continue;
    if (record.completed === true || clampSteps(record.stepsDone) >= 3) {
      count += 1;
    }
  }
  return count;
}

/**
 * Summarizes item counts across all personal workspace stores.
 */
export function computeWorkspaceBackupCounts(
  stores: Pick<
    WorkspaceBackupStores,
    | "portfolio"
    | "tradeJournal"
    | "disciplineStreak"
    | "riskProfile"
    | "levelAlerts"
    | "pinnedTickers"
    | "tickerNotes"
  >,
): WorkspaceBackupCounts {
  return {
    holdings: stores.portfolio.holdings.length,
    trades: stores.tradeJournal.length,
    streakDays: countCompletedDisciplineDays(stores.disciplineStreak),
    alerts: stores.levelAlerts.length,
    pinnedTickers: Array.isArray(stores.pinnedTickers)
      ? stores.pinnedTickers.length
      : 0,
    tickerNotes: isPlainObject(stores.tickerNotes)
      ? Object.keys(stores.tickerNotes).length
      : 0,
    riskCustomized: Boolean(stores.riskProfile.customized),
  };
}

/**
 * Formats a concise, human-readable item-count summary string
 * (e.g. "4 holdings · 4 trades · 5 streak days · 2 alerts · 2 pinned · 3 notes").
 */
export function formatWorkspaceBackupCounts(
  counts: WorkspaceBackupCounts,
): string {
  const holdingsText = `${counts.holdings} ${counts.holdings === 1 ? "holding" : "holdings"}`;
  const tradesText = `${counts.trades} ${counts.trades === 1 ? "trade" : "trades"}`;
  const streakText = `${counts.streakDays} ${counts.streakDays === 1 ? "streak day" : "streak days"}`;
  const alertsText = `${counts.alerts} ${counts.alerts === 1 ? "alert" : "alerts"}`;
  const parts = [holdingsText, tradesText, streakText, alertsText];
  if (counts.pinnedTickers > 0) {
    parts.push(`${counts.pinnedTickers} pinned`);
  }
  if (counts.tickerNotes > 0) {
    parts.push(
      `${counts.tickerNotes} ${counts.tickerNotes === 1 ? "note" : "notes"}`,
    );
  }
  return parts.join(" · ");
}

/**
 * Generates the standardized private workspace backup filename:
 * `marketpulse-workspace-backup-YYYY-MM-DD.json`.
 */
export function workspaceBackupFilename(now?: Date): string {
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const dateStamp = safeDate.toISOString().slice(0, 10);
  return `marketpulse-workspace-backup-${dateStamp}.json`;
}

/**
 * Reads all live personal browser-local stores (excluding any BYO API keys)
 * into a versioned `WorkspaceBackupSnapshot` plus live summary counts.
 */
export function createWorkspaceBackupSnapshot(
  now?: Date,
): CreatedWorkspaceBackup {
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();

  const livePortfolio = getPortfolioState();
  const portfolio: PortfolioState = {
    holdings: livePortfolio.holdings.map((h) => ({ ...h })),
    idleCashUsd: livePortfolio.idleCashUsd,
    idleCashHkd: livePortfolio.idleCashHkd,
  };

  const tradeJournal: TradeJournalEntry[] = readTradeJournal().map((entry) => ({
    ...entry,
  }));

  const liveDiscipline = getDisciplineHistory();
  const disciplineStreak: DisciplineHistoryMap = {};
  for (const [dateKey, record] of Object.entries(liveDiscipline)) {
    disciplineStreak[dateKey] = { ...record };
  }

  const riskProfile: PersonalRiskProfile = { ...readPersonalRiskProfile() };
  const levelAlerts: LevelAlertRule[] = readStoredLevelAlerts().map((rule) => ({
    ...rule,
  }));
  const commuteRoutine: WorkspaceCommuteRoutine = readStoredCommuteRoutine();
  const pinnedTickers: string[] = readPinnedTickers();
  const liveTickerNotes = readTickerNotes();
  const tickerNotes: Record<string, TickerNoteEntry> = {};
  for (const [key, entry] of Object.entries(liveTickerNotes)) {
    tickerNotes[key] = { ...entry };
  }

  const stores: WorkspaceBackupStores = {
    portfolio,
    tradeJournal,
    disciplineStreak,
    riskProfile,
    levelAlerts,
    commuteRoutine,
    pinnedTickers,
    tickerNotes,
  };

  const snapshot: WorkspaceBackupSnapshot = {
    schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
    exportedAt: safeDate.toISOString(),
    app: WORKSPACE_BACKUP_APP_NAME,
    stores,
  };

  const counts = computeWorkspaceBackupCounts(stores);

  return { snapshot, counts };
}

/**
 * Triggers a clean client-side `.json` file download for the current private
 * workspace backup and revokes the Blob URL safely.
 */
export function downloadWorkspaceBackupJson(
  now?: Date,
): DownloadedWorkspaceBackup {
  const created = createWorkspaceBackupSnapshot(now);
  const filename = workspaceBackupFilename(now);
  const json = JSON.stringify(created.snapshot, null, 2);

  if (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  ) {
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      if (typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(url);
      }
    }
  }

  return {
    ...created,
    filename,
    json,
  };
}

function validateParsedBackupObject(
  parsed: unknown,
): ValidateWorkspaceBackupResult {
  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      error: "Invalid backup format: expected a JSON object.",
    };
  }

  if (parsed.app !== WORKSPACE_BACKUP_APP_NAME) {
    return {
      ok: false,
      error: 'Unrecognized backup file: expected app "MarketPulse".',
    };
  }

  if (parsed.schemaVersion !== WORKSPACE_BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported backup schema version (${String(parsed.schemaVersion ?? "missing")}). Only schemaVersion ${WORKSPACE_BACKUP_SCHEMA_VERSION} is supported.`,
    };
  }

  if (!isPlainObject(parsed.stores)) {
    return {
      ok: false,
      error: 'Invalid backup payload: missing "stores" object.',
    };
  }

  const rawStores = parsed.stores;

  if (rawStores.portfolio !== undefined && !isPlainObject(rawStores.portfolio)) {
    return {
      ok: false,
      error: 'Invalid backup payload: "stores.portfolio" must be an object.',
    };
  }
  if (
    isPlainObject(rawStores.portfolio) &&
    rawStores.portfolio.holdings !== undefined &&
    !Array.isArray(rawStores.portfolio.holdings)
  ) {
    return {
      ok: false,
      error:
        'Invalid backup payload: "stores.portfolio.holdings" must be an array.',
    };
  }

  if (
    rawStores.tradeJournal !== undefined &&
    !Array.isArray(rawStores.tradeJournal)
  ) {
    return {
      ok: false,
      error: 'Invalid backup payload: "stores.tradeJournal" must be an array.',
    };
  }

  if (
    rawStores.disciplineStreak !== undefined &&
    !isPlainObject(rawStores.disciplineStreak)
  ) {
    return {
      ok: false,
      error:
        'Invalid backup payload: "stores.disciplineStreak" must be an object.',
    };
  }

  if (
    rawStores.riskProfile !== undefined &&
    !isPlainObject(rawStores.riskProfile)
  ) {
    return {
      ok: false,
      error: 'Invalid backup payload: "stores.riskProfile" must be an object.',
    };
  }

  if (
    rawStores.levelAlerts !== undefined &&
    !Array.isArray(rawStores.levelAlerts)
  ) {
    return {
      ok: false,
      error: 'Invalid backup payload: "stores.levelAlerts" must be an array.',
    };
  }

  if (
    rawStores.commuteRoutine !== undefined &&
    !isPlainObject(rawStores.commuteRoutine)
  ) {
    return {
      ok: false,
      error:
        'Invalid backup payload: "stores.commuteRoutine" must be an object.',
    };
  }

  if (
    rawStores.pinnedTickers !== undefined &&
    !Array.isArray(rawStores.pinnedTickers)
  ) {
    return {
      ok: false,
      error:
        'Invalid backup payload: "stores.pinnedTickers" must be an array.',
    };
  }

  if (
    rawStores.tickerNotes !== undefined &&
    !isPlainObject(rawStores.tickerNotes)
  ) {
    return {
      ok: false,
      error:
        'Invalid backup payload: "stores.tickerNotes" must be an object.',
    };
  }

  const exportedAt =
    typeof parsed.exportedAt === "string" && parsed.exportedAt.trim()
      ? parsed.exportedAt.trim()
      : new Date().toISOString();

  const stores: WorkspaceBackupStores = {
    portfolio: sanitizePortfolioState(rawStores.portfolio),
    tradeJournal: sanitizeTradeJournalEntries(rawStores.tradeJournal),
    disciplineStreak: sanitizeDisciplineHistory(rawStores.disciplineStreak),
    riskProfile: sanitizeRiskProfile(rawStores.riskProfile),
    levelAlerts: sanitizeLevelAlerts(rawStores.levelAlerts),
    ...(rawStores.commuteRoutine !== undefined
      ? { commuteRoutine: sanitizeCommuteRoutine(rawStores.commuteRoutine) }
      : {}),
    ...(rawStores.pinnedTickers !== undefined
      ? { pinnedTickers: sanitizePinnedTickers(rawStores.pinnedTickers) }
      : {}),
    ...(rawStores.tickerNotes !== undefined
      ? { tickerNotes: sanitizeTickerNotesMap(rawStores.tickerNotes) }
      : {}),
  };

  const snapshot: WorkspaceBackupSnapshot = {
    schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
    exportedAt,
    app: WORKSPACE_BACKUP_APP_NAME,
    stores,
  };

  const summary = computeWorkspaceBackupCounts(stores);

  return {
    ok: true,
    snapshot,
    summary,
  };
}

/**
 * Strictly validates JSON syntax, `app === "MarketPulse"`, `schemaVersion === 1`,
 * and `stores` structure. NEVER throws — returns `{ ok: true, snapshot, summary }`
 * or `{ ok: false, error }`.
 */
export function validateAndParseWorkspaceBackup(
  rawJson: string,
): ValidateWorkspaceBackupResult {
  if (typeof rawJson !== "string" || !rawJson.trim()) {
    return {
      ok: false,
      error: "Backup file is empty. Please choose a valid MarketPulse .json file.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.replace(/^\uFEFF/, ""));
  } catch {
    return {
      ok: false,
      error:
        "Malformed JSON file. Your existing workspace data was left untouched.",
    };
  }

  return validateParsedBackupObject(parsed);
}

/**
 * Atomically writes each validated personal store back to `localStorage`
 * (rolling back all keys if a write fails) and dispatches every store's
 * custom `window` change event so `AppNav`, `/portfolio`, and `/profile`
 * update live with ZERO page reload.
 */
export function restoreWorkspaceBackupSnapshot(
  snapshot: WorkspaceBackupSnapshot,
): WorkspaceBackupCounts {
  const validated = validateParsedBackupObject(snapshot);
  if (!validated.ok) {
    throw new Error(validated.error);
  }

  const { stores } = validated.snapshot;
  const counts = validated.summary;

  if (typeof window === "undefined") {
    return counts;
  }

  const portfolioIsEmpty =
    stores.portfolio.holdings.length === 0 &&
    stores.portfolio.idleCashUsd === 0 &&
    stores.portfolio.idleCashHkd === 0;

  const disciplineIsEmpty = Object.keys(stores.disciplineStreak).length === 0;
  const riskIsDefault = isDefaultRiskProfile(stores.riskProfile);

  const operations: Array<{ key: string; value: string | null }> = [
    {
      key: PORTFOLIO_STORAGE_KEY,
      value: portfolioIsEmpty ? null : JSON.stringify(stores.portfolio),
    },
    {
      key: TRADE_JOURNAL_STORAGE_KEY,
      value:
        stores.tradeJournal.length === 0
          ? null
          : JSON.stringify(stores.tradeJournal),
    },
    {
      key: DISCIPLINE_STREAK_STORAGE_KEY,
      value: disciplineIsEmpty
        ? null
        : JSON.stringify(stores.disciplineStreak),
    },
    {
      key: RISK_PROFILE_STORAGE_KEY,
      value: riskIsDefault ? null : JSON.stringify(stores.riskProfile),
    },
    {
      key: LEVEL_ALERTS_STORAGE_KEY,
      value:
        stores.levelAlerts.length === 0
          ? null
          : JSON.stringify(stores.levelAlerts),
    },
  ];

  if (stores.commuteRoutine !== undefined) {
    operations.push({
      key: COMMUTE_ROUTINE_STORAGE_KEY,
      value: JSON.stringify(stores.commuteRoutine),
    });
  }

  if (stores.pinnedTickers !== undefined) {
    operations.push({
      key: PINNED_TICKERS_STORAGE_KEY,
      value:
        stores.pinnedTickers.length === 0
          ? null
          : JSON.stringify(stores.pinnedTickers),
    });
  }

  if (stores.tickerNotes !== undefined) {
    const noteKeys = Object.keys(stores.tickerNotes);
    operations.push({
      key: TICKER_NOTES_STORAGE_KEY,
      value:
        noteKeys.length === 0 ? null : JSON.stringify(stores.tickerNotes),
    });
  }

  const previousValues = new Map<string, string | null>();
  for (const op of operations) {
    previousValues.set(op.key, window.localStorage.getItem(op.key));
  }

  try {
    for (const op of operations) {
      if (op.value === null) {
        window.localStorage.removeItem(op.key);
      } else {
        window.localStorage.setItem(op.key, op.value);
      }
    }
  } catch (err) {
    // Roll back every key atomically so partial writes never corrupt existing state
    for (const [key, prev] of previousValues.entries()) {
      try {
        if (prev === null) {
          window.localStorage.removeItem(key);
        } else {
          window.localStorage.setItem(key, prev);
        }
      } catch {
        /* ignore rollback storage error */
      }
    }
    throw err;
  }

  const eventsToDispatch: string[] = [
    PORTFOLIO_CHANGE_EVENT,
    TRADE_JOURNAL_CHANGE_EVENT,
    DISCIPLINE_STREAK_EVENT,
    RISK_PROFILE_CHANGE_EVENT,
    LEVEL_ALERTS_CHANGE_EVENT,
  ];
  if (stores.commuteRoutine !== undefined) {
    eventsToDispatch.push(COMMUTE_ROUTINE_CHANGE_EVENT);
  }
  if (stores.pinnedTickers !== undefined) {
    eventsToDispatch.push(PINNED_TICKERS_CHANGE_EVENT);
  }
  if (stores.tickerNotes !== undefined) {
    eventsToDispatch.push(TICKER_NOTES_CHANGE_EVENT);
  }

  for (const eventName of eventsToDispatch) {
    try {
      window.dispatchEvent(new Event(eventName));
    } catch {
      /* ignore restricted environment dispatch failures */
    }
  }

  return counts;
}
