"use client";

import { useSyncExternalStore } from "react";

import {
  clearDisciplineHistory,
  getDisciplineHktDateKey,
  recordDailyDisciplineProgress,
} from "@/lib/discipline-streak-store";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
  type PersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import {
  clearTickerNotes,
  readTickerNotes,
  replaceTickerNotes,
  sanitizeTickerNotesMap,
  saveTickerNote,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  type AddTradeJournalEntryInput,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";
import {
  DESK_WEIGHTS_CHANGE_EVENT,
  DESK_WEIGHTS_STORAGE_KEY,
  readStoredDeskWeights,
  sanitizeDeskWeights,
} from "@/lib/workspace-backup";

export const GUIDED_DEMO_STORAGE_KEY = "marketpulse-guided-demo-active-v1";
export const GUIDED_DEMO_PRE_NOTES_BACKUP_KEY =
  "marketpulse-guided-demo-pre-notes-v1";
export const GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY =
  "marketpulse-guided-demo-pre-desk-weights-v1";
export const GUIDED_DEMO_CHANGE_EVENT = "mp-guided-demo-change";
export const GUIDED_DEMO_STREAK_DAYS = 5;

const MS_PER_DAY = 86_400_000;

export const GUIDED_DEMO_RISK_PROFILE: Readonly<{
  usAccountUsd: number;
  hkAccountHkd: number;
  defaultRiskPct: number;
  maxSingleNameCapPct: number;
  preferredBroker: PreferredBroker;
}> = Object.freeze({
  usAccountUsd: 50_000,
  hkAccountHkd: 350_000,
  defaultRiskPct: 1.0,
  maxSingleNameCapPct: 25,
  preferredBroker: "Futu / Moomoo",
});

export const GUIDED_DEMO_PINNED_TICKERS: readonly string[] = Object.freeze([
  "LLY",
  "9988.HK",
]);

export const GUIDED_DEMO_TICKER_NOTES: ReadonlyArray<{
  ticker: string;
  note: string;
}> = Object.freeze([
  Object.freeze({
    ticker: "LLY",
    note: "Wait for pullback near 20d SMA before sizing starter GLP-1 tranche.",
  }),
  Object.freeze({
    ticker: "9988.HK",
    note: "Watch next earnings cloud acceleration; respect HK$82 support.",
  }),
  Object.freeze({
    ticker: "0700.HK",
    note: "Core compounder hold — add only on HKEX dip with 3/4 desk alignment.",
  }),
]);

export interface GuidedDemoSeedSummary {
  active: boolean;
  portfolio: PortfolioState;
  trades: TradeJournalEntry[];
  streakDays: number;
  streakDateKeys: string[];
  riskProfile: PersonalRiskProfile;
  alerts: LevelAlertRule[];
  pinnedTickers: string[];
  tickerNotes: Readonly<Record<string, TickerNoteEntry>>;
}

let memoryFallbackActive = false;

function parseActiveFlag(raw: string | null): boolean {
  return raw === "1" || raw === "true";
}

function getServerGuidedDemoSnapshot(): boolean {
  return false;
}

/**
 * Returns whether the 1-click HK/US Guided Demo workspace is currently active.
 * Always defaults to `false` during SSR or on a fresh workspace — never auto-seeds.
 */
export function isGuidedDemoActive(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return parseActiveFlag(window.localStorage.getItem(GUIDED_DEMO_STORAGE_KEY));
  } catch {
    return memoryFallbackActive;
  }
}

function subscribeGuidedDemo(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === GUIDED_DEMO_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(GUIDED_DEMO_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(GUIDED_DEMO_CHANGE_EVENT, handleCustom);
  };
}

/**
 * SSR-safe, private-browsing-safe reactive hook indicating whether
 * Guided HK/US Demo Mode is active.
 */
export function useGuidedDemoActive(): boolean {
  return useSyncExternalStore(
    subscribeGuidedDemo,
    isGuidedDemoActive,
    getServerGuidedDemoSnapshot,
  );
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [yearStr, monthStr, dayStr] = dateKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return dateKey;
  }
  const shifted = new Date(Date.UTC(year, month - 1, day) + deltaDays * MS_PER_DAY);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildGuidedDemoJournalEntries(now: Date): AddTradeJournalEntryInput[] {
  const isoDaysAgo = (days: number): string =>
    new Date(now.getTime() - days * MS_PER_DAY).toISOString();

  // Ordered oldest -> newest so newest ("MSFT" open setup) sits on top after addTradeJournalEntry prepends.
  return [
    {
      id: "demo-tj-0700-hk",
      createdAt: isoDaysAgo(4),
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 368.0,
      stopPrice: 350.5,
      targetPrice: 410.0,
      plannedRr: 2.4,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 73_600,
      riskAmount: 3_500,
      riskPct: 1.0,
      note: "Core HKEX pullback to 20d SMA with 3/4 bullish specialist desk consensus.",
      lesson: "Honored limit fill at support and held patiently to full +2.4R target.",
      status: "hit_target",
    },
    {
      id: "demo-tj-9988-hk",
      createdAt: isoDaysAgo(3),
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 88.5,
      stopPrice: 81.5,
      targetPrice: 103.9,
      plannedRr: 2.2,
      shares: 400,
      lots: 4,
      lotSize: 100,
      notional: 35_400,
      riskAmount: 2_800,
      riskPct: 0.8,
      note: "HKEX range support bounce staged with strict GTC stop-loss.",
      lesson: "Respected hard stop for a clean -1.0R exit with zero revenge averaging.",
      status: "stopped",
    },
    {
      id: "demo-tj-nvda",
      createdAt: isoDaysAgo(2),
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 134.0,
      stopPrice: 124.0,
      targetPrice: 155.0,
      plannedRr: 2.1,
      shares: 50,
      lots: null,
      lotSize: null,
      notional: 6_700,
      riskAmount: 500,
      riskPct: 1.0,
      note: "AI compute pullback into 20d SMA backed by supply-chain desk confirmation.",
      lesson: "Passed extended gap-up open and waited for disciplined pullback entry.",
      status: "hit_target",
    },
    {
      id: "demo-tj-msft",
      createdAt: isoDaysAgo(1),
      ticker: "MSFT",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 438.0,
      stopPrice: 418.0,
      targetPrice: 484.0,
      plannedRr: 2.3,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 10_950,
      riskAmount: 500,
      riskPct: 1.0,
      note: "Enterprise cloud anchor staged with Sleep-Well GTC stop and 2.3:1 target.",
      lesson: null,
      status: "open",
    },
  ];
}

function setGuidedDemoActiveFlag(active: boolean): void {
  memoryFallbackActive = active;
  if (typeof window === "undefined") return;

  try {
    if (active) {
      window.localStorage.setItem(GUIDED_DEMO_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(GUIDED_DEMO_STORAGE_KEY);
    }
  } catch {
    /* ignore storage quota / private browsing errors */
  }

  try {
    window.dispatchEvent(new Event(GUIDED_DEMO_CHANGE_EVENT));
  } catch {
    /* ignore dispatch failures in restricted environments */
  }
}

function snapshotPreDemoTickerNotes(): void {
  if (typeof window === "undefined") return;
  // Never overwrite the saved pre-demo snapshot if Guided Demo is already active.
  if (isGuidedDemoActive()) return;

  try {
    const existing = readTickerNotes();
    if (Object.keys(existing).length > 0) {
      window.localStorage.setItem(
        GUIDED_DEMO_PRE_NOTES_BACKUP_KEY,
        JSON.stringify(existing),
      );
    } else {
      window.localStorage.removeItem(GUIDED_DEMO_PRE_NOTES_BACKUP_KEY);
    }
  } catch {
    /* ignore storage quota / private browsing errors */
  }
}

function restoreOrClearPreDemoTickerNotes(): void {
  if (typeof window === "undefined") {
    clearTickerNotes();
    return;
  }

  let savedRaw: string | null = null;
  try {
    savedRaw = window.localStorage.getItem(GUIDED_DEMO_PRE_NOTES_BACKUP_KEY);
    window.localStorage.removeItem(GUIDED_DEMO_PRE_NOTES_BACKUP_KEY);
  } catch {
    savedRaw = null;
  }

  if (savedRaw) {
    try {
      const parsed: unknown = JSON.parse(savedRaw);
      const sanitized = sanitizeTickerNotesMap(parsed);
      if (Object.keys(sanitized).length > 0) {
        replaceTickerNotes(sanitized);
        return;
      }
    } catch {
      /* fall through to clean clear on corrupt backup */
    }
  }

  clearTickerNotes();
}

function dispatchDeskWeightsChange(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(DESK_WEIGHTS_CHANGE_EVENT));
  } catch {
    /* ignore dispatch failures in restricted environments */
  }
}

function clearStoredDeskWeights(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DESK_WEIGHTS_STORAGE_KEY);
  } catch {
    /* ignore storage quota / private browsing errors */
  }
  dispatchDeskWeightsChange();
}

function snapshotPreDemoDeskWeights(): void {
  if (typeof window === "undefined") return;
  // Never overwrite the saved pre-demo snapshot if Guided Demo is already active.
  if (isGuidedDemoActive()) return;

  try {
    const existing = readStoredDeskWeights();
    if (existing) {
      window.localStorage.setItem(
        GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY,
        JSON.stringify(existing),
      );
    } else {
      window.localStorage.removeItem(GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY);
    }
  } catch {
    /* ignore storage quota / private browsing errors */
  }
}

function restoreOrClearPreDemoDeskWeights(): void {
  if (typeof window === "undefined") return;

  let savedRaw: string | null = null;
  try {
    savedRaw = window.localStorage.getItem(
      GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY,
    );
    window.localStorage.removeItem(GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY);
  } catch {
    savedRaw = null;
  }

  if (savedRaw) {
    try {
      const parsed: unknown = JSON.parse(savedRaw);
      const sanitized = sanitizeDeskWeights(parsed);
      if (sanitized) {
        window.localStorage.setItem(
          DESK_WEIGHTS_STORAGE_KEY,
          JSON.stringify(sanitized),
        );
        dispatchDeskWeightsChange();
        return;
      }
    } catch {
      /* fall through to clean clear on corrupt backup */
    }
  }

  clearStoredDeskWeights();
}

/**
 * Atomically populates all 7 personal local stores (Portfolio, Trade Journal,
 * 5-Day Discipline Streak, Personal Risk Profile, 2 Armed Protective Stop Alerts,
 * 2 Stalking Pinned Stock Ideas, and 3 Private Per-Ticker Thesis Notes) via their
 * official store helpers so every `useSyncExternalStore` subscriber updates live.
 * Any pre-existing user ticker notes and custom `/agents` desk weights are
 * snapshotted before seeding and cleanly restored on `resetGuidedDemoWorkspace()`.
 *
 * Only invoked on explicit user click — never called on mount.
 */
export function seedGuidedHkUsDemoWorkspace(now?: Date): GuidedDemoSeedSummary {
  const safeNow =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();

  // Preserve any pre-existing user private ticker notes & custom desk weights before overwriting with demo data.
  snapshotPreDemoTickerNotes();
  snapshotPreDemoDeskWeights();
  clearStoredDeskWeights();

  // 1. Personal Portfolio (4 realistic HK/US holdings + idle HKD/USD cash)
  const portfolio = loadSampleHkUsPortfolio();

  // 2. Trade Journal (4 disciplined HK/US trades -> Grade A Autopsy + R-Curve + Weekly Packet)
  clearTradeJournal();
  const journalInputs = buildGuidedDemoJournalEntries(safeNow);
  const trades: TradeJournalEntry[] = [];
  for (const input of journalInputs) {
    trades.push(addTradeJournalEntry(input));
  }

  // 3. 30-Day Discipline Streak (past 5 consecutive HKT days completed -> 5d Sleep-Well Streak)
  clearDisciplineHistory();
  const todayHktKey = getDisciplineHktDateKey(safeNow);
  const streakDateKeys: string[] = [];
  for (let offset = -(GUIDED_DEMO_STREAK_DAYS - 1); offset <= 0; offset += 1) {
    const dateKey = shiftDateKey(todayHktKey, offset);
    streakDateKeys.push(dateKey);
    recordDailyDisciplineProgress(dateKey, 3);
  }

  // 4. Personal Risk Profile (realistic HK/US Futu/Moomoo rules)
  const riskProfile = savePersonalRiskProfile({
    ...GUIDED_DEMO_RISK_PROFILE,
    customized: true,
  });

  // 5. Price Level Alerts (2 protective stops for 0700.HK & NVDA so AppNav Alerts Bell lights up)
  clearAllLevelAlerts();
  const alerts: LevelAlertRule[] = [];
  const tencentStop = upsertSingleLevelAlert({
    id: "0700.HK:stop",
    ticker: "0700.HK",
    kind: "stop",
    label: "Protective Stop",
    price: 334.0,
    direction: "below",
    currencyPrefix: "HK$",
    armedSpot: 368.0,
  });
  if (tencentStop) alerts.push(tencentStop);

  const nvdaStop = upsertSingleLevelAlert({
    id: "NVDA:stop",
    ticker: "NVDA",
    kind: "stop",
    label: "Protective Stop",
    price: 124.0,
    direction: "below",
    currencyPrefix: "$",
    armedSpot: 136.5,
  });
  if (nvdaStop) alerts.push(nvdaStop);

  // 6. Pinned Stock Ideas (2 stalking ideas distinct from the 4 owned holdings: LLY & 9988.HK)
  clearPinnedTickers();
  togglePinnedTicker("9988.HK");
  togglePinnedTicker("LLY");
  const pinnedTickers = readPinnedTickers();

  // 7. Private Per-Ticker Thesis Notes (LLY & 9988.HK light up PinnedIdeasRibbon + 0700.HK on Decision Desk)
  clearTickerNotes();
  for (const item of GUIDED_DEMO_TICKER_NOTES) {
    saveTickerNote(item.ticker, item.note, safeNow);
  }
  const tickerNotes = readTickerNotes();

  // Mark Guided Demo active and notify subscribers
  setGuidedDemoActiveFlag(true);

  return {
    active: true,
    portfolio,
    trades,
    streakDays: streakDateKeys.length,
    streakDateKeys,
    riskProfile,
    alerts,
    pinnedTickers,
    tickerNotes,
  };
}

/**
 * Cleanly wipes Guided Demo state back to empty/default across personal local
 * stores, restores any pre-existing user ticker notes (or clears them when
 * starting from an empty workspace), clears the Guided Demo marker, and
 * dispatches `"mp-guided-demo-change"`.
 */
export function resetGuidedDemoWorkspace(): void {
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearDisciplineHistory();
  resetPersonalRiskProfile();
  clearPinnedTickers();
  restoreOrClearPreDemoTickerNotes();
  restoreOrClearPreDemoDeskWeights();
  setGuidedDemoActiveFlag(false);
}
