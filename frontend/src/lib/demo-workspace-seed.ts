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
  getPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
  type PortfolioState,
  type UpsertPortfolioHoldingInput,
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
export const GUIDED_DEMO_PERSONA_STORAGE_KEY =
  "marketpulse-guided-demo-persona-v1";
export const GUIDED_DEMO_PRE_NOTES_BACKUP_KEY =
  "marketpulse-guided-demo-pre-notes-v1";
export const GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY =
  "marketpulse-guided-demo-pre-desk-weights-v1";
export const GUIDED_DEMO_CHANGE_EVENT = "mp-guided-demo-change";
export const GUIDED_DEMO_STREAK_DAYS = 5;

const MS_PER_DAY = 86_400_000;

export type GuidedDemoPersonaId =
  | "hk-commuter"
  | "dividend-income"
  | "us-growth";

export const DEFAULT_GUIDED_DEMO_PERSONA: GuidedDemoPersonaId = "hk-commuter";

export interface GuidedDemoPersonaMeta {
  id: GuidedDemoPersonaId;
  label: string;
  shortLabel: string;
  subtitle: string;
  compareHref: string;
  compareLabel: string;
  deskHref: string;
}

export const GUIDED_DEMO_PERSONAS: readonly GuidedDemoPersonaMeta[] =
  Object.freeze([
    Object.freeze({
      id: "hk-commuter" as const,
      label: "HK Office Commuter",
      shortLabel: "HK/US Balanced",
      subtitle: "4 holdings · 4 trades · 5d streak · 2 stops",
      compareHref: "/tickers?ticker=0700.HK&compare=NVDA",
      compareLabel: "Compare 0700.HK vs NVDA →",
      deskHref: "/tickers?ticker=0700.HK",
    }),
    Object.freeze({
      id: "dividend-income" as const,
      label: "HKEX Dividend Builder",
      shortLabel: "HKEX Income",
      subtitle: "4 HKEX holdings · 4 trades · 5d streak · 2 stops",
      compareHref: "/tickers?ticker=0005.HK&compare=1299.HK",
      compareLabel: "Compare 0005.HK vs 1299.HK →",
      deskHref: "/tickers?ticker=0005.HK",
    }),
    Object.freeze({
      id: "us-growth" as const,
      label: "US AI & Growth Swing",
      shortLabel: "US Swing",
      subtitle: "4 US holdings · 4 trades · 5d streak · 2 stops",
      compareHref: "/tickers?ticker=NVDA&compare=MSFT",
      compareLabel: "Compare NVDA vs MSFT →",
      deskHref: "/tickers?ticker=NVDA",
    }),
  ]);

export function getGuidedDemoPersonaMeta(
  persona: GuidedDemoPersonaId,
): GuidedDemoPersonaMeta {
  return (
    GUIDED_DEMO_PERSONAS.find((item) => item.id === persona) ??
    GUIDED_DEMO_PERSONAS[0]
  );
}

interface GuidedDemoRiskProfileConfig {
  usAccountUsd: number;
  hkAccountHkd: number;
  defaultRiskPct: number;
  maxSingleNameCapPct: number;
  preferredBroker: PreferredBroker;
}

interface GuidedDemoStopAlertConfig {
  id: string;
  ticker: string;
  price: number;
  currencyPrefix: "$" | "HK$";
  armedSpot: number;
}

interface GuidedDemoTickerNoteConfig {
  ticker: string;
  note: string;
}

export const GUIDED_DEMO_RISK_PROFILE: Readonly<GuidedDemoRiskProfileConfig> =
  Object.freeze({
    usAccountUsd: 50_000,
    hkAccountHkd: 350_000,
    defaultRiskPct: 1.0,
    maxSingleNameCapPct: 25,
    preferredBroker: "Futu / Moomoo",
  });

const DIVIDEND_INCOME_RISK_PROFILE: Readonly<GuidedDemoRiskProfileConfig> =
  Object.freeze({
    usAccountUsd: 20_000,
    hkAccountHkd: 500_000,
    defaultRiskPct: 0.5,
    maxSingleNameCapPct: 25,
    preferredBroker: "Futu / Moomoo",
  });

const US_GROWTH_RISK_PROFILE: Readonly<GuidedDemoRiskProfileConfig> =
  Object.freeze({
    usAccountUsd: 50_000,
    hkAccountHkd: 150_000,
    defaultRiskPct: 1.5,
    maxSingleNameCapPct: 25,
    preferredBroker: "IBKR",
  });

export const GUIDED_DEMO_PINNED_TICKERS: readonly string[] = Object.freeze([
  "LLY",
  "9988.HK",
]);

const DIVIDEND_INCOME_PINNED_TICKERS: readonly string[] = Object.freeze([
  "0388.HK",
  "0941.HK",
]);

const US_GROWTH_PINNED_TICKERS: readonly string[] = Object.freeze([
  "AVGO",
  "TSM",
]);

export const GUIDED_DEMO_TICKER_NOTES: ReadonlyArray<GuidedDemoTickerNoteConfig> =
  Object.freeze([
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

const DIVIDEND_INCOME_TICKER_NOTES: ReadonlyArray<GuidedDemoTickerNoteConfig> =
  Object.freeze([
    Object.freeze({
      ticker: "0005.HK",
      note: "Core HKEX quarterly dividend anchor — add on dips toward HK$70 with buyback yield support.",
    }),
    Object.freeze({
      ticker: "0388.HK",
      note: "Track HKEX daily turnover momentum before sizing dividend-growth starter lot.",
    }),
    Object.freeze({
      ticker: "0941.HK",
      note: "Defensive HKEX telecom dividend yield floor — hold for semi-annual payout stability.",
    }),
  ]);

const US_GROWTH_TICKER_NOTES: ReadonlyArray<GuidedDemoTickerNoteConfig> =
  Object.freeze([
    Object.freeze({
      ticker: "AVGO",
      note: "Stalking custom-ASIC swing breakout above prior pivot; size 1.5% risk via IBKR.",
    }),
    Object.freeze({
      ticker: "TSM",
      note: "Foundry capex swing barometer — wait for 20d SMA pullback before starter tranche.",
    }),
    Object.freeze({
      ticker: "NVDA",
      note: "Core US AI swing leader — trail GTC protective stop beneath prior weekly higher low.",
    }),
  ]);

const DIVIDEND_INCOME_HOLDINGS: ReadonlyArray<UpsertPortfolioHoldingInput> =
  Object.freeze([
    Object.freeze({
      id: "demo-div-0005-hk",
      ticker: "0005.HK",
      shares: 1200,
      avgCost: 72.5,
      currency: "HKD" as const,
      thesisTag: "Dividend" as const,
      note: "Core HKEX bank dividend payer with buyback yield support",
      addedAt: "2026-01-10T01:30:00.000Z",
    }),
    Object.freeze({
      id: "demo-div-0941-hk",
      ticker: "0941.HK",
      shares: 1500,
      avgCost: 74.0,
      currency: "HKD" as const,
      thesisTag: "Dividend" as const,
      note: "High-cash-flow telecom dividend anchor with payout floor",
      addedAt: "2026-01-24T01:30:00.000Z",
    }),
    Object.freeze({
      id: "demo-div-1299-hk",
      ticker: "1299.HK",
      shares: 1200,
      avgCost: 62.5,
      currency: "HKD" as const,
      thesisTag: "Dividend" as const,
      note: "Pan-Asia insurance cash compounder & recurring dividend",
      addedAt: "2026-02-12T01:45:00.000Z",
    }),
    Object.freeze({
      id: "demo-div-0700-hk",
      ticker: "0700.HK",
      shares: 200,
      avgCost: 360.0,
      currency: "HKD" as const,
      thesisTag: "Compounder" as const,
      note: "Core HKEX free-cash-flow compounder & buyback engine",
      addedAt: "2026-03-01T01:45:00.000Z",
    }),
  ]);

const US_GROWTH_HOLDINGS: ReadonlyArray<UpsertPortfolioHoldingInput> =
  Object.freeze([
    Object.freeze({
      id: "demo-us-nvda",
      ticker: "NVDA",
      shares: 60,
      avgCost: 132.0,
      currency: "USD" as const,
      thesisTag: "Swing" as const,
      note: "AI compute breakout leader with hyperscaler capex momentum",
      addedAt: "2026-01-18T14:30:00.000Z",
    }),
    Object.freeze({
      id: "demo-us-msft",
      ticker: "MSFT",
      shares: 18,
      avgCost: 432.0,
      currency: "USD" as const,
      thesisTag: "Compounder" as const,
      note: "Azure AI cloud anchor stabilizing semiconductor swings",
      addedAt: "2026-02-04T14:30:00.000Z",
    }),
    Object.freeze({
      id: "demo-us-lly",
      ticker: "LLY",
      shares: 9,
      avgCost: 845.0,
      currency: "USD" as const,
      thesisTag: "Compounder" as const,
      note: "GLP-1 secular growth trend uncorrelated with chip cycle",
      addedAt: "2026-02-20T14:30:00.000Z",
    }),
    Object.freeze({
      id: "demo-us-amd",
      ticker: "AMD",
      shares: 45,
      avgCost: 154.0,
      currency: "USD" as const,
      thesisTag: "Swing" as const,
      note: "Data-center GPU challenger staged on higher-low swing base",
      addedAt: "2026-03-05T14:30:00.000Z",
    }),
  ]);

const HK_COMMUTER_STOP_ALERTS: ReadonlyArray<GuidedDemoStopAlertConfig> =
  Object.freeze([
    Object.freeze({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      price: 334.0,
      currencyPrefix: "HK$" as const,
      armedSpot: 368.0,
    }),
    Object.freeze({
      id: "NVDA:stop",
      ticker: "NVDA",
      price: 124.0,
      currencyPrefix: "$" as const,
      armedSpot: 136.5,
    }),
  ]);

const DIVIDEND_INCOME_STOP_ALERTS: ReadonlyArray<GuidedDemoStopAlertConfig> =
  Object.freeze([
    Object.freeze({
      id: "0005.HK:stop",
      ticker: "0005.HK",
      price: 69.5,
      currencyPrefix: "HK$" as const,
      armedSpot: 74.2,
    }),
    Object.freeze({
      id: "1299.HK:stop",
      ticker: "1299.HK",
      price: 61.0,
      currencyPrefix: "HK$" as const,
      armedSpot: 64.8,
    }),
  ]);

const US_GROWTH_STOP_ALERTS: ReadonlyArray<GuidedDemoStopAlertConfig> =
  Object.freeze([
    Object.freeze({
      id: "NVDA:stop",
      ticker: "NVDA",
      price: 124.0,
      currencyPrefix: "$" as const,
      armedSpot: 136.5,
    }),
    Object.freeze({
      id: "MSFT:stop",
      ticker: "MSFT",
      price: 412.0,
      currencyPrefix: "$" as const,
      armedSpot: 436.0,
    }),
  ]);

export interface SeedGuidedDemoOptions {
  now?: Date;
  persona?: GuidedDemoPersonaId;
}

export interface GuidedDemoSeedSummary {
  active: boolean;
  persona: GuidedDemoPersonaId;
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
let memoryFallbackPersona: GuidedDemoPersonaId = DEFAULT_GUIDED_DEMO_PERSONA;

function parseActiveFlag(raw: string | null): boolean {
  return raw === "1" || raw === "true";
}

function isGuidedDemoPersonaId(value: unknown): value is GuidedDemoPersonaId {
  return (
    value === "hk-commuter" ||
    value === "dividend-income" ||
    value === "us-growth"
  );
}

function parsePersonaId(raw: string | null): GuidedDemoPersonaId {
  return isGuidedDemoPersonaId(raw) ? raw : DEFAULT_GUIDED_DEMO_PERSONA;
}

function getServerGuidedDemoSnapshot(): boolean {
  return false;
}

function getServerGuidedDemoPersonaSnapshot(): GuidedDemoPersonaId {
  return DEFAULT_GUIDED_DEMO_PERSONA;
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

/**
 * Returns the active Guided Demo investor persona (defaults to `"hk-commuter"`).
 * SSR-safe and private-browsing-safe.
 */
export function getGuidedDemoPersona(): GuidedDemoPersonaId {
  if (typeof window === "undefined") return DEFAULT_GUIDED_DEMO_PERSONA;
  try {
    return parsePersonaId(
      window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY),
    );
  } catch {
    return memoryFallbackPersona;
  }
}

function subscribeGuidedDemo(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (
      !event.key ||
      event.key === GUIDED_DEMO_STORAGE_KEY ||
      event.key === GUIDED_DEMO_PERSONA_STORAGE_KEY
    ) {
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

/**
 * SSR-safe, private-browsing-safe reactive hook returning the active
 * Guided Demo investor persona (`"hk-commuter"` by default).
 */
export function useGuidedDemoPersona(): GuidedDemoPersonaId {
  return useSyncExternalStore(
    subscribeGuidedDemo,
    getGuidedDemoPersona,
    getServerGuidedDemoPersonaSnapshot,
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

function buildGuidedDemoJournalEntries(
  now: Date,
  persona: GuidedDemoPersonaId,
): AddTradeJournalEntryInput[] {
  const isoDaysAgo = (days: number): string =>
    new Date(now.getTime() - days * MS_PER_DAY).toISOString();

  if (persona === "dividend-income") {
    // Ordered oldest -> newest so newest ("1299.HK" open setup) sits on top after addTradeJournalEntry prepends.
    return [
      {
        id: "demo-tj-div-0005-hk",
        createdAt: isoDaysAgo(4),
        ticker: "0005.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 72.5,
        stopPrice: 69.5,
        targetPrice: 79.4,
        plannedRr: 2.3,
        shares: 800,
        lots: 2,
        lotSize: 400,
        notional: 58_000,
        riskAmount: 2_400,
        riskPct: 0.48,
        note: "Accumulated HSBC dividend pullback to 20d SMA ahead of quarterly payout.",
        lesson: "Staged board-lot limit fill at support and captured +2.3R without chasing yield.",
        status: "hit_target",
      },
      {
        id: "demo-tj-div-0388-hk",
        createdAt: isoDaysAgo(3),
        ticker: "0388.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 288.0,
        stopPrice: 276.0,
        targetPrice: 314.4,
        plannedRr: 2.2,
        shares: 200,
        lots: 2,
        lotSize: 100,
        notional: 57_600,
        riskAmount: 2_400,
        riskPct: 0.48,
        note: "HKEX turnover breakout starter sized strictly to 0.5% Sleep-Well risk cap.",
        lesson: "Honored hard GTC stop for a clean -1.0R exit when market volume faded.",
        status: "stopped",
      },
      {
        id: "demo-tj-div-0941-hk",
        createdAt: isoDaysAgo(2),
        ticker: "0941.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 74.0,
        stopPrice: 71.5,
        targetPrice: 79.5,
        plannedRr: 2.2,
        shares: 1000,
        lots: 2,
        lotSize: 500,
        notional: 74_000,
        riskAmount: 2_500,
        riskPct: 0.5,
        note: "China Mobile defensive dividend support bounce with 3/4 bullish desk consensus.",
        lesson: "Patience on board-lot limit entry delivered +2.2R income and capital gain.",
        status: "hit_target",
      },
      {
        id: "demo-tj-div-1299-hk",
        createdAt: isoDaysAgo(1),
        ticker: "1299.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 64.0,
        stopPrice: 61.0,
        targetPrice: 71.2,
        plannedRr: 2.4,
        shares: 800,
        lots: 4,
        lotSize: 200,
        notional: 51_200,
        riskAmount: 2_400,
        riskPct: 0.48,
        note: "AIA post-ex-dividend support anchor staged with GTC protective stop.",
        lesson: null,
        status: "open",
      },
    ];
  }

  if (persona === "us-growth") {
    // Ordered oldest -> newest so newest ("MSFT" open setup) sits on top after addTradeJournalEntry prepends.
    return [
      {
        id: "demo-tj-us-nvda",
        createdAt: isoDaysAgo(4),
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 132.0,
        stopPrice: 122.0,
        targetPrice: 156.0,
        plannedRr: 2.4,
        shares: 75,
        lots: null,
        lotSize: null,
        notional: 9_900,
        riskAmount: 750,
        riskPct: 1.5,
        note: "AI compute pullback to 20d SMA with 4/4 specialist desk alignment.",
        lesson: "Let IBKR bracket order capture full +2.4R swing without early profit panic.",
        status: "hit_target",
      },
      {
        id: "demo-tj-us-amd",
        createdAt: isoDaysAgo(3),
        ticker: "AMD",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 162.0,
        stopPrice: 152.0,
        targetPrice: 184.0,
        plannedRr: 2.2,
        shares: 75,
        lots: null,
        lotSize: null,
        notional: 12_150,
        riskAmount: 750,
        riskPct: 1.5,
        note: "Semiconductor relative-strength breakout with hard GTC stop under swing low.",
        lesson: "Exited cleanly at -1.0R stop when peer semiconductor breadth rolled over.",
        status: "stopped",
      },
      {
        id: "demo-tj-us-lly",
        createdAt: isoDaysAgo(2),
        ticker: "LLY",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 840.0,
        stopPrice: 802.5,
        targetPrice: 922.5,
        plannedRr: 2.2,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 16_800,
        riskAmount: 750,
        riskPct: 1.5,
        note: "GLP-1 momentum base breakout sized to 1.5% US swing risk budget.",
        lesson: "Booked +2.2R target into strength ahead of pre-earnings volatility expansion.",
        status: "hit_target",
      },
      {
        id: "demo-tj-us-msft",
        createdAt: isoDaysAgo(1),
        ticker: "MSFT",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 432.0,
        stopPrice: 412.0,
        targetPrice: 478.0,
        plannedRr: 2.3,
        shares: 37,
        lots: null,
        lotSize: null,
        notional: 15_984,
        riskAmount: 740,
        riskPct: 1.48,
        note: "Cloud Copilot swing breakout staged with IBKR GTC stop and 2.3:1 target.",
        lesson: null,
        status: "open",
      },
    ];
  }

  // Default "hk-commuter" persona — exact canonical HK/US trades.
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

function seedPortfolioForPersona(persona: GuidedDemoPersonaId): PortfolioState {
  if (persona === "dividend-income") {
    clearPortfolioState();
    for (const holding of DIVIDEND_INCOME_HOLDINGS) {
      upsertPortfolioHolding(holding);
    }
    setPortfolioIdleCash({
      idleCashUsd: 5_000,
      idleCashHkd: 155_000,
    });
    return getPortfolioState();
  }

  if (persona === "us-growth") {
    clearPortfolioState();
    for (const holding of US_GROWTH_HOLDINGS) {
      upsertPortfolioHolding(holding);
    }
    setPortfolioIdleCash({
      idleCashUsd: 18_000,
      idleCashHkd: 30_000,
    });
    return getPortfolioState();
  }

  return loadSampleHkUsPortfolio();
}

function getRiskProfileForPersona(
  persona: GuidedDemoPersonaId,
): Readonly<GuidedDemoRiskProfileConfig> {
  if (persona === "dividend-income") return DIVIDEND_INCOME_RISK_PROFILE;
  if (persona === "us-growth") return US_GROWTH_RISK_PROFILE;
  return GUIDED_DEMO_RISK_PROFILE;
}

function getStopAlertsForPersona(
  persona: GuidedDemoPersonaId,
): ReadonlyArray<GuidedDemoStopAlertConfig> {
  if (persona === "dividend-income") return DIVIDEND_INCOME_STOP_ALERTS;
  if (persona === "us-growth") return US_GROWTH_STOP_ALERTS;
  return HK_COMMUTER_STOP_ALERTS;
}

function getPinnedTickersForPersona(
  persona: GuidedDemoPersonaId,
): readonly string[] {
  if (persona === "dividend-income") return DIVIDEND_INCOME_PINNED_TICKERS;
  if (persona === "us-growth") return US_GROWTH_PINNED_TICKERS;
  return GUIDED_DEMO_PINNED_TICKERS;
}

function getTickerNotesForPersona(
  persona: GuidedDemoPersonaId,
): ReadonlyArray<GuidedDemoTickerNoteConfig> {
  if (persona === "dividend-income") return DIVIDEND_INCOME_TICKER_NOTES;
  if (persona === "us-growth") return US_GROWTH_TICKER_NOTES;
  return GUIDED_DEMO_TICKER_NOTES;
}

function setGuidedDemoState(
  active: boolean,
  persona: GuidedDemoPersonaId = DEFAULT_GUIDED_DEMO_PERSONA,
): void {
  memoryFallbackActive = active;
  memoryFallbackPersona = active ? persona : DEFAULT_GUIDED_DEMO_PERSONA;
  if (typeof window === "undefined") return;

  try {
    if (active) {
      window.localStorage.setItem(GUIDED_DEMO_PERSONA_STORAGE_KEY, persona);
      window.localStorage.setItem(GUIDED_DEMO_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(GUIDED_DEMO_PERSONA_STORAGE_KEY);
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

function resolveSeedOptions(
  nowOrOptions?: Date | GuidedDemoPersonaId | SeedGuidedDemoOptions,
): { safeNow: Date; persona: GuidedDemoPersonaId } {
  let rawNow: Date | undefined;
  let rawPersona: unknown;

  if (nowOrOptions instanceof Date) {
    rawNow = nowOrOptions;
  } else if (typeof nowOrOptions === "string") {
    rawPersona = nowOrOptions;
  } else if (nowOrOptions && typeof nowOrOptions === "object") {
    rawNow = nowOrOptions.now;
    rawPersona = nowOrOptions.persona;
  }

  const safeNow =
    rawNow instanceof Date && Number.isFinite(rawNow.getTime())
      ? rawNow
      : new Date();
  const persona = isGuidedDemoPersonaId(rawPersona)
    ? rawPersona
    : DEFAULT_GUIDED_DEMO_PERSONA;

  return { safeNow, persona };
}

/**
 * Atomically populates all 7 personal local stores (Portfolio, Trade Journal,
 * 5-Day Discipline Streak, Personal Risk Profile, 2 Armed Protective Stop Alerts,
 * 2 Stalking Pinned Stock Ideas, and 3 Private Per-Ticker Thesis Notes) via their
 * official store helpers so every `useSyncExternalStore` subscriber updates live.
 * Any pre-existing user ticker notes and custom `/agents` desk weights are
 * snapshotted before seeding and cleanly restored on `resetGuidedDemoWorkspace()`.
 *
 * Accepts either a deterministic `Date`, a `GuidedDemoPersonaId`, or an options
 * object `{ now?: Date; persona?: GuidedDemoPersonaId }`. Calling with no
 * arguments (or `"hk-commuter"`) preserves the exact canonical HK/US commuter seed.
 *
 * Only invoked on explicit user click — never called on mount.
 */
export function seedGuidedHkUsDemoWorkspace(
  nowOrOptions?: Date | GuidedDemoPersonaId | SeedGuidedDemoOptions,
): GuidedDemoSeedSummary {
  const { safeNow, persona } = resolveSeedOptions(nowOrOptions);

  // Preserve any pre-existing user private ticker notes & custom desk weights before overwriting with demo data.
  snapshotPreDemoTickerNotes();
  snapshotPreDemoDeskWeights();
  clearStoredDeskWeights();

  // 1. Personal Portfolio (4 persona-tailored holdings + idle cash)
  const portfolio = seedPortfolioForPersona(persona);

  // 2. Trade Journal (4 disciplined trades -> Grade A Autopsy + R-Curve + Weekly Packet)
  clearTradeJournal();
  const journalInputs = buildGuidedDemoJournalEntries(safeNow, persona);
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

  // 4. Personal Risk Profile (persona-calibrated account size, risk budget, and broker)
  const riskProfile = savePersonalRiskProfile({
    ...getRiskProfileForPersona(persona),
    customized: true,
  });

  // 5. Price Level Alerts (2 protective stops so AppNav Alerts Bell lights up)
  clearAllLevelAlerts();
  const alerts: LevelAlertRule[] = [];
  for (const stop of getStopAlertsForPersona(persona)) {
    const savedAlert = upsertSingleLevelAlert({
      id: stop.id,
      ticker: stop.ticker,
      kind: "stop",
      label: "Protective Stop",
      price: stop.price,
      direction: "below",
      currencyPrefix: stop.currencyPrefix,
      armedSpot: stop.armedSpot,
    });
    if (savedAlert) alerts.push(savedAlert);
  }

  // 6. Pinned Stock Ideas (reverse-toggled because togglePinnedTicker prepends newest first)
  clearPinnedTickers();
  const desiredPinned = getPinnedTickersForPersona(persona);
  for (let idx = desiredPinned.length - 1; idx >= 0; idx -= 1) {
    togglePinnedTicker(desiredPinned[idx]);
  }
  const pinnedTickers = readPinnedTickers();

  // 7. Private Per-Ticker Thesis Notes (lights up Home PinnedIdeasRibbon + Decision Desk)
  clearTickerNotes();
  for (const item of getTickerNotesForPersona(persona)) {
    saveTickerNote(item.ticker, item.note, safeNow);
  }
  const tickerNotes = readTickerNotes();

  // Mark Guided Demo active with chosen persona and notify subscribers atomically
  setGuidedDemoState(true, persona);

  return {
    active: true,
    persona,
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
 * starting from an empty workspace), clears the Guided Demo active & persona
 * markers, and dispatches `"mp-guided-demo-change"`.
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
  setGuidedDemoState(false);
}
