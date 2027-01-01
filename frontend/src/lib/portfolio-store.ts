"use client";

import { useSyncExternalStore } from "react";

import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import type { MarketCatalystItem, QuoteRow } from "@/lib/api";
import { extractPriceLevels, type ExtractedPriceLevels } from "@/lib/price-levels";
import type { Signal, SignalCard } from "@/types/api";

export const PORTFOLIO_STORAGE_KEY = "marketpulse-portfolio-holdings-v1";
export const PORTFOLIO_CHANGE_EVENT = "mp-portfolio-change";
export const PORTFOLIO_HOLDINGS_CHANGE_EVENT = PORTFOLIO_CHANGE_EVENT;
export const DEFAULT_USD_HKD_FX = 7.78;

const OVERWEIGHT_WEIGHT_PCT = 25;
const STOP_PROXIMITY_PCT = 2.5;
const BEARISH_LOSS_RISK_PCT = -7;
const EARNINGS_RISK_WINDOW_DAYS = 14;
const PRE_EARNINGS_TRIM_GAIN_PCT = 6;
const BEARISH_TRIM_GAIN_PCT = 3;
const ADD_MAX_WEIGHT_PCT = 15;
const ADD_MIN_RR = 1.5;
const CASH_REC_PENALTY_WEIGHT_PCT = 18;
const CASH_REC_TARGET_SLICE = 0.35;
const FLOAT_EPSILON = 1e-9;
const MAX_HOLDINGS = 100;

export type PortfolioCurrency = "USD" | "HKD";

export type HoldingThesisTag =
  | "Compounder"
  | "Swing"
  | "Dividend"
  | "Turnaround"
  | "Hedge";

export const HOLDING_THESIS_TAGS: readonly HoldingThesisTag[] = [
  "Compounder",
  "Swing",
  "Dividend",
  "Turnaround",
  "Hedge",
] as const;

export interface UpdateHoldingThesisPatch {
  thesisTag?: HoldingThesisTag;
  note?: string;
}

export interface PortfolioHolding {
  id: string;
  ticker: string;
  shares: number;
  avgCost: number;
  currency: PortfolioCurrency;
  thesisTag?: HoldingThesisTag;
  note?: string;
  addedAt: string;
}

export interface PortfolioState {
  holdings: PortfolioHolding[];
  idleCashUsd: number;
  idleCashHkd: number;
}

export interface UpsertPortfolioHoldingInput {
  id?: string;
  ticker: string;
  shares: number;
  avgCost: number;
  currency?: PortfolioCurrency;
  thesisTag?: HoldingThesisTag;
  note?: string;
  addedAt?: string;
}

export interface SetPortfolioIdleCashInput {
  idleCashUsd?: number;
  idleCashHkd?: number;
}

export type HoldingPrescriptionAction =
  | "STOP_AT_RISK"
  | "TRIM_PROTECT"
  | "ADD_PULLBACK"
  | "HOLD";

export type ConsensusSignalValue = Signal | "MIXED" | null;

export type CardsByTickerInput =
  | Readonly<Record<string, SignalCard | readonly SignalCard[] | undefined>>
  | ReadonlyMap<string, SignalCard | readonly SignalCard[]>;

export type LiveQuotesByTickerInput =
  | Readonly<Record<string, number | QuoteRow | null | undefined>>
  | ReadonlyMap<string, number | QuoteRow | null | undefined>;

export type CatalystsByTickerInput =
  | Readonly<Record<string, MarketCatalystItem | null | undefined>>
  | ReadonlyMap<string, MarketCatalystItem | null | undefined>;

export interface EvaluatePortfolioPrescriptionsInput {
  state: PortfolioState;
  cardsByTicker?: CardsByTickerInput;
  liveQuotesByTicker?: LiveQuotesByTickerInput;
  catalystsByTicker?: CatalystsByTickerInput;
  fxRate?: number | null;
}

export interface HoldingPrescriptionRow {
  holding: PortfolioHolding;
  ticker: string;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  shares: number;
  avgCost: number;
  spotPrice: number;
  hasLiveSpot: boolean;
  costBasis: number;
  marketValue: number;
  marketValueUsd: number;
  marketValueHkd: number;
  unrealizedPnl: number;
  unrealizedPnlUsd: number;
  unrealizedPnlHkd: number;
  unrealizedPnlPct: number;
  weightPct: number;
  consensusSignal: ConsensusSignalValue;
  evidencePct: number | null;
  stopPrice: number | null;
  targetPrice: number | null;
  pullbackEntry: number | null;
  riskReward: number | null;
  stopDistancePct: number | null;
  daysToEarnings: number | null;
  earningsDate: string | null;
  action: HoldingPrescriptionAction;
  rationale: string;
}

export interface ConcentrationAlert {
  ticker: string;
  weightPct: number;
  marketValueUsd: number;
  marketValueHkd: number;
}

export interface PortfolioPrescriptionsResult {
  fxRate: number;
  rows: HoldingPrescriptionRow[];
  totalEquityUsd: number;
  totalEquityHkd: number;
  investedUsd: number;
  investedHkd: number;
  idleCashUsdTotal: number;
  idleCashHkdTotal: number;
  totalCostBasisUsd: number;
  totalCostBasisHkd: number;
  totalUnrealizedPnlUsd: number;
  totalUnrealizedPnlHkd: number;
  totalUnrealizedPnlPct: number;
  cashPct: number;
  investedPct: number;
  overnightShock3Usd: number;
  overnightShock3Hkd: number;
  overnightShock5Usd: number;
  overnightShock5Hkd: number;
  concentrationAlerts: ConcentrationAlert[];
  actionCounts: Record<HoldingPrescriptionAction, number>;
  weightByTicker: Record<string, number>;
}

export interface RecommendIdleCashDeploymentInput {
  state: PortfolioState;
  cardsByTicker?: CardsByTickerInput;
  liveQuotesByTicker?: LiveQuotesByTickerInput;
  catalystsByTicker?: CatalystsByTickerInput;
  fxRate?: number | null;
  existingWeightByTicker?:
    | Readonly<Record<string, number>>
    | ReadonlyMap<string, number>;
}

export interface IdleCashRecommendation {
  ticker: string;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  consensusSignal: ConsensusSignalValue;
  evidencePct: number | null;
  spotPrice: number;
  pullbackEntry: number;
  stopPrice: number | null;
  targetPrice: number | null;
  riskReward: number | null;
  boardLotSize: number | null;
  boardLots: number | null;
  suggestedShares: number;
  estimatedCost: number;
  existingWeightPct: number;
  daysToEarnings: number | null;
  diversificationTag: string;
  reason: string;
  score: number;
}

export const SAMPLE_HK_US_PORTFOLIO: PortfolioState = {
  holdings: [
    {
      id: "sample-0700-hk",
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
      thesisTag: "Compounder",
      note: "Core HKEX cash-flow & gaming moat",
      addedAt: "2026-01-15T01:30:00.000Z",
    },
    {
      id: "sample-nvda",
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
      thesisTag: "Compounder",
      note: "AI infrastructure capex leader",
      addedAt: "2026-02-02T14:30:00.000Z",
    },
    {
      id: "sample-msft",
      ticker: "MSFT",
      shares: 10,
      avgCost: 438.0,
      currency: "USD",
      thesisTag: "Compounder",
      note: "Enterprise cloud & Copilot margin compounder",
      addedAt: "2026-02-18T14:30:00.000Z",
    },
    {
      id: "sample-1299-hk",
      ticker: "1299.HK",
      shares: 1000,
      avgCost: 68.5,
      currency: "HKD",
      thesisTag: "Dividend",
      note: "Defensive HK/Asia insurance anchor",
      addedAt: "2026-03-04T01:45:00.000Z",
    },
  ],
  idleCashUsd: 12000,
  idleCashHkd: 120000,
};

const EMPTY_PORTFOLIO_STATE: PortfolioState = Object.freeze({
  holdings: [],
  idleCashUsd: 0,
  idleCashHkd: 0,
});

const ACTION_PRIORITY: Readonly<Record<HoldingPrescriptionAction, number>> = {
  STOP_AT_RISK: 0,
  TRIM_PROTECT: 1,
  ADD_PULLBACK: 2,
  HOLD: 3,
};

let cachedRaw: string | null | undefined = undefined;
let cachedState: PortfolioState = EMPTY_PORTFOLIO_STATE;
let holdingSeq = 0;

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function normalizePortfolioTicker(ticker: string): string {
  return ticker.trim().toUpperCase().replace(/\s+/g, "");
}

export function inferPortfolioCurrency(
  ticker: string,
  explicit?: PortfolioCurrency | string,
): PortfolioCurrency {
  const sym = normalizePortfolioTicker(ticker);
  if (sym.endsWith(".HK")) return "HKD";
  return explicit === "HKD" ? "HKD" : "USD";
}

function currencyPrefixFor(currency: PortfolioCurrency): "$" | "HK$" {
  return currency === "HKD" ? "HK$" : "$";
}

const THESIS_TAG_BY_LOWER: Readonly<Record<string, HoldingThesisTag>> = {
  compounder: "Compounder",
  swing: "Swing",
  dividend: "Dividend",
  turnaround: "Turnaround",
  hedge: "Hedge",
};

function sanitizeThesisTag(value: unknown): HoldingThesisTag | undefined {
  if (typeof value !== "string") return undefined;
  return THESIS_TAG_BY_LOWER[value.trim().toLowerCase()];
}

function sanitizeNote(note: unknown): string | undefined {
  if (typeof note !== "string") return undefined;
  const cleaned = note.replace(/\s+/g, " ").trim().slice(0, 160);
  return cleaned.length > 0 ? cleaned : undefined;
}

function generateHoldingId(ticker: string): string {
  holdingSeq += 1;
  const slug = ticker.replace(/[^A-Z0-9]+/g, "").slice(0, 8) || "HOLD";
  const rand = Math.random().toString(36).slice(2, 6);
  return `pf-${slug}-${Date.now()}-${holdingSeq}-${rand}`;
}

function clonePortfolioState(state: PortfolioState): PortfolioState {
  return {
    holdings: state.holdings.map((h) => ({ ...h })),
    idleCashUsd: round2(Math.max(0, state.idleCashUsd)),
    idleCashHkd: round2(Math.max(0, state.idleCashHkd)),
  };
}

function parsePortfolioState(raw: string): PortfolioState {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return EMPTY_PORTFOLIO_STATE;
    const obj = parsed as Record<string, unknown>;

    const idleCashUsd = isNonNegativeFinite(obj.idleCashUsd)
      ? round2(obj.idleCashUsd)
      : 0;
    const idleCashHkd = isNonNegativeFinite(obj.idleCashHkd)
      ? round2(obj.idleCashHkd)
      : 0;

    const rawHoldings = Array.isArray(obj.holdings) ? obj.holdings : [];
    const seenIds = new Set<string>();
    const seenTickers = new Set<string>();
    const holdings: PortfolioHolding[] = [];

    for (const item of rawHoldings) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const ticker =
        typeof rec.ticker === "string" ? normalizePortfolioTicker(rec.ticker) : "";
      const id =
        typeof rec.id === "string" && rec.id.trim()
          ? rec.id.trim()
          : ticker
            ? `pf-${ticker.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
            : "";

      if (
        !id ||
        !ticker ||
        seenIds.has(id) ||
        seenTickers.has(ticker) ||
        !isPositiveFinite(rec.shares) ||
        !isPositiveFinite(rec.avgCost)
      ) {
        continue;
      }

      seenIds.add(id);
      seenTickers.add(ticker);
      const currency = inferPortfolioCurrency(
        ticker,
        typeof rec.currency === "string" ? rec.currency : undefined,
      );
      const thesisTag = sanitizeThesisTag(rec.thesisTag);
      const note = sanitizeNote(rec.note);
      holdings.push({
        id,
        ticker,
        shares: round2(rec.shares),
        avgCost: round2(rec.avgCost),
        currency,
        ...(thesisTag ? { thesisTag } : {}),
        ...(note ? { note } : {}),
        addedAt: typeof rec.addedAt === "string" ? rec.addedAt : "",
      });

      if (holdings.length >= MAX_HOLDINGS) break;
    }

    if (holdings.length === 0 && idleCashUsd === 0 && idleCashHkd === 0) {
      return EMPTY_PORTFOLIO_STATE;
    }

    return Object.freeze({
      holdings,
      idleCashUsd,
      idleCashHkd,
    });
  } catch {
    return EMPTY_PORTFOLIO_STATE;
  }
}

export function getPortfolioState(): PortfolioState {
  if (typeof window === "undefined") return EMPTY_PORTFOLIO_STATE;
  try {
    const raw = window.localStorage.getItem(PORTFOLIO_STORAGE_KEY);
    if (raw === cachedRaw) return cachedState;
    cachedRaw = raw;
    cachedState = raw ? parsePortfolioState(raw) : EMPTY_PORTFOLIO_STATE;
    return cachedState;
  } catch {
    return EMPTY_PORTFOLIO_STATE;
  }
}

function writePortfolioState(next: PortfolioState): PortfolioState {
  const sanitizedHoldings = next.holdings.slice(0, MAX_HOLDINGS);
  const idleCashUsd = isNonNegativeFinite(next.idleCashUsd)
    ? round2(next.idleCashUsd)
    : 0;
  const idleCashHkd = isNonNegativeFinite(next.idleCashHkd)
    ? round2(next.idleCashHkd)
    : 0;

  const isEmpty =
    sanitizedHoldings.length === 0 && idleCashUsd === 0 && idleCashHkd === 0;

  if (typeof window === "undefined") {
    return isEmpty
      ? EMPTY_PORTFOLIO_STATE
      : { holdings: sanitizedHoldings, idleCashUsd, idleCashHkd };
  }

  try {
    if (isEmpty) {
      window.localStorage.removeItem(PORTFOLIO_STORAGE_KEY);
      cachedRaw = null;
      cachedState = EMPTY_PORTFOLIO_STATE;
    } else {
      const payload: PortfolioState = {
        holdings: sanitizedHoldings,
        idleCashUsd,
        idleCashHkd,
      };
      const serialized = JSON.stringify(payload);
      window.localStorage.setItem(PORTFOLIO_STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedState = Object.freeze({
        holdings: sanitizedHoldings.map((h) => ({ ...h })),
        idleCashUsd,
        idleCashHkd,
      });
    }
    window.dispatchEvent(new Event(PORTFOLIO_HOLDINGS_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private browsing failures */
  }
  return cachedState;
}

function subscribePortfolio(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === PORTFOLIO_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(PORTFOLIO_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PORTFOLIO_CHANGE_EVENT, handleCustom);
  };
}

function getServerPortfolioSnapshot(): PortfolioState {
  return EMPTY_PORTFOLIO_STATE;
}

/**
 * SSR-safe, private-browsing-safe reactive hook for personal portfolio holdings & idle cash.
 */
export function usePortfolioState(): PortfolioState {
  return useSyncExternalStore(
    subscribePortfolio,
    getPortfolioState,
    getServerPortfolioSnapshot,
  );
}

/**
 * Add a new holding or update an existing holding matching the normalized ticker.
 * Auto-normalizes ticker to uppercase and enforces `"HKD"` for `*.HK` symbols.
 */
export function upsertPortfolioHolding(
  input: UpsertPortfolioHoldingInput,
): PortfolioHolding | null {
  const ticker = normalizePortfolioTicker(input.ticker);
  if (!ticker || !isPositiveFinite(input.shares) || !isPositiveFinite(input.avgCost)) {
    return null;
  }

  const current = getPortfolioState();
  const currency = inferPortfolioCurrency(ticker, input.currency);
  const thesisTag = sanitizeThesisTag(input.thesisTag);
  const note = sanitizeNote(input.note);

  const existingIdx = current.holdings.findIndex(
    (h) =>
      normalizePortfolioTicker(h.ticker) === ticker ||
      (typeof input.id === "string" && input.id.trim() !== "" && h.id === input.id.trim()),
  );

  let saved: PortfolioHolding;
  const nextHoldings = [...current.holdings];

  if (existingIdx >= 0) {
    const prev = nextHoldings[existingIdx];
    saved = {
      id:
        typeof input.id === "string" && input.id.trim()
          ? input.id.trim()
          : prev.id,
      ticker,
      shares: round2(input.shares),
      avgCost: round2(input.avgCost),
      currency,
      ...(thesisTag !== undefined
        ? { thesisTag }
        : prev.thesisTag
          ? { thesisTag: prev.thesisTag }
          : {}),
      ...(note !== undefined ? { note } : prev.note ? { note: prev.note } : {}),
      addedAt:
        typeof input.addedAt === "string" && input.addedAt.trim()
          ? input.addedAt.trim()
          : prev.addedAt || new Date().toISOString(),
    };
    nextHoldings[existingIdx] = saved;
  } else {
    saved = {
      id:
        typeof input.id === "string" && input.id.trim()
          ? input.id.trim()
          : generateHoldingId(ticker),
      ticker,
      shares: round2(input.shares),
      avgCost: round2(input.avgCost),
      currency,
      ...(thesisTag ? { thesisTag } : {}),
      ...(note ? { note } : {}),
      addedAt:
        typeof input.addedAt === "string" && input.addedAt.trim()
          ? input.addedAt.trim()
          : new Date().toISOString(),
    };
    nextHoldings.push(saved);
  }

  writePortfolioState({
    ...current,
    holdings: nextHoldings,
  });
  return saved;
}

/**
 * Update a holding's buy-thesis tag and/or 1-line anti-panic buy reason note,
 * persist cleanly to localStorage, and dispatch PORTFOLIO_HOLDINGS_CHANGE_EVENT.
 */
export function updateHoldingThesis(
  ticker: string,
  patch: UpdateHoldingThesisPatch,
): PortfolioHolding | null {
  const sym = normalizePortfolioTicker(ticker);
  if (!sym) return null;

  const current = getPortfolioState();
  const existingIdx = current.holdings.findIndex(
    (h) => normalizePortfolioTicker(h.ticker) === sym,
  );
  if (existingIdx < 0) return null;

  const prev = current.holdings[existingIdx];
  const hasThesisTagPatch = Object.prototype.hasOwnProperty.call(
    patch,
    "thesisTag",
  );
  const hasNotePatch = Object.prototype.hasOwnProperty.call(patch, "note");

  const nextThesisTag = hasThesisTagPatch
    ? sanitizeThesisTag(patch.thesisTag)
    : prev.thesisTag;
  const nextNote = hasNotePatch ? sanitizeNote(patch.note) : prev.note;

  const updated: PortfolioHolding = {
    id: prev.id,
    ticker: prev.ticker,
    shares: prev.shares,
    avgCost: prev.avgCost,
    currency: prev.currency,
    ...(nextThesisTag ? { thesisTag: nextThesisTag } : {}),
    ...(nextNote ? { note: nextNote } : {}),
    addedAt: prev.addedAt,
  };

  const nextHoldings = [...current.holdings];
  nextHoldings[existingIdx] = updated;

  writePortfolioState({
    ...current,
    holdings: nextHoldings,
  });
  return updated;
}

/**
 * Remove a holding by its unique ID.
 */
export function removePortfolioHolding(id: string): void {
  const trimmed = id.trim();
  if (!trimmed) return;
  const current = getPortfolioState();
  const nextHoldings = current.holdings.filter((h) => h.id !== trimmed);
  if (nextHoldings.length === current.holdings.length) return;
  writePortfolioState({
    ...current,
    holdings: nextHoldings,
  });
}

/**
 * Update idle USD and/or HKD cash balances.
 */
export function setPortfolioIdleCash(
  input: SetPortfolioIdleCashInput,
): PortfolioState {
  const current = getPortfolioState();
  const nextUsd =
    typeof input.idleCashUsd === "number" && Number.isFinite(input.idleCashUsd)
      ? round2(Math.max(0, input.idleCashUsd))
      : current.idleCashUsd;
  const nextHkd =
    typeof input.idleCashHkd === "number" && Number.isFinite(input.idleCashHkd)
      ? round2(Math.max(0, input.idleCashHkd))
      : current.idleCashHkd;

  if (nextUsd === current.idleCashUsd && nextHkd === current.idleCashHkd) {
    return current;
  }

  return writePortfolioState({
    ...current,
    idleCashUsd: nextUsd,
    idleCashHkd: nextHkd,
  });
}

/**
 * Load the realistic HKEX + US starter portfolio in 1 click.
 */
export function loadSampleHkUsPortfolio(): PortfolioState {
  return writePortfolioState(clonePortfolioState(SAMPLE_HK_US_PORTFOLIO));
}

/**
 * Clear all portfolio holdings and idle cash balances.
 */
export function clearPortfolioState(): void {
  writePortfolioState({
    holdings: [],
    idleCashUsd: 0,
    idleCashHkd: 0,
  });
}

// ── Pure Institutional Prescription & Idle Cash Engine ───────────────────────

function normalizeFxRate(fxRate: number | null | undefined): number {
  return isPositiveFinite(fxRate) ? fxRate : DEFAULT_USD_HKD_FX;
}

function toUsd(amount: number, currency: PortfolioCurrency, fxRate: number): number {
  return currency === "HKD" ? amount / fxRate : amount;
}

function toHkd(amount: number, currency: PortfolioCurrency, fxRate: number): number {
  return currency === "USD" ? amount * fxRate : amount;
}

function buildNormalizedCardsMap(
  input: CardsByTickerInput | undefined,
): Map<string, SignalCard[]> {
  const map = new Map<string, SignalCard[]>();
  if (!input) return map;

  const entries: Array<[string, SignalCard | readonly SignalCard[] | undefined]> =
    input instanceof Map ? Array.from(input.entries()) : Object.entries(input);

  for (const [rawTicker, rawCards] of entries) {
    const sym = normalizePortfolioTicker(rawTicker);
    if (!sym || !rawCards) continue;
    const list = Array.isArray(rawCards) ? [...rawCards] : [rawCards as SignalCard];
    const valid = list.filter((c): c is SignalCard => Boolean(c && typeof c === "object"));
    if (valid.length === 0) continue;
    const existing = map.get(sym);
    map.set(sym, existing ? [...existing, ...valid] : valid);
  }

  return map;
}

function buildNormalizedQuotesMap(
  input: LiveQuotesByTickerInput | undefined,
): Map<string, number> {
  const map = new Map<string, number>();
  if (!input) return map;

  const entries: Array<[string, number | QuoteRow | null | undefined]> =
    input instanceof Map ? Array.from(input.entries()) : Object.entries(input);

  for (const [rawTicker, rawQuote] of entries) {
    const sym = normalizePortfolioTicker(rawTicker);
    if (!sym || rawQuote == null) continue;
    const price =
      typeof rawQuote === "number"
        ? rawQuote
        : typeof rawQuote === "object"
          ? rawQuote.price
          : null;
    if (isPositiveFinite(price)) {
      map.set(sym, price);
    }
  }

  return map;
}

function buildNormalizedCatalystsMap(
  input: CatalystsByTickerInput | undefined,
): Map<string, MarketCatalystItem> {
  const map = new Map<string, MarketCatalystItem>();
  if (!input) return map;

  const entries: Array<[string, MarketCatalystItem | null | undefined]> =
    input instanceof Map ? Array.from(input.entries()) : Object.entries(input);

  for (const [rawTicker, item] of entries) {
    const sym = normalizePortfolioTicker(rawTicker);
    if (!sym || !item || typeof item !== "object") continue;
    map.set(sym, item);
  }

  return map;
}

function normalizeEvidencePct(confidence: number | null | undefined): number | null {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return null;
  if (confidence <= 1) return Math.round(Math.max(0, confidence) * 100);
  if (confidence <= 10) return Math.round(confidence * 10);
  return Math.round(Math.min(100, confidence));
}

interface SummarizedTickerSignals {
  consensusSignal: ConsensusSignalValue;
  evidencePct: number | null;
  levels: ExtractedPriceLevels;
  stopPrice: number | null;
  targetPrice: number | null;
}

function summarizeTickerCards(
  ticker: string,
  cards: readonly SignalCard[],
): SummarizedTickerSignals {
  const emptyLevels: ExtractedPriceLevels = {
    currency: ticker.endsWith(".HK") ? "HKD" : "USD",
    spotPrice: null,
    sma20: null,
    sma50: null,
    supportPrice: null,
    resistancePrice: null,
    invalidationPrice: null,
    week52Low: null,
    week52High: null,
  };

  if (cards.length === 0) {
    return {
      consensusSignal: null,
      evidencePct: null,
      levels: emptyLevels,
      stopPrice: null,
      targetPrice: null,
    };
  }

  let bull = 0;
  let bear = 0;
  let neutral = 0;
  let evidSum = 0;
  let evidCount = 0;

  for (const card of cards) {
    if (card.signal === "BULLISH") bull += 1;
    else if (card.signal === "BEARISH") bear += 1;
    else neutral += 1;

    const pct = normalizeEvidencePct(card.confidence);
    if (pct != null) {
      evidSum += pct;
      evidCount += 1;
    }
  }

  const total = cards.length;
  let consensusSignal: ConsensusSignalValue;
  if (bull > 0 && bear === 0 && bull >= neutral) {
    consensusSignal = "BULLISH";
  } else if (bear > 0 && bull === 0 && bear >= neutral) {
    consensusSignal = "BEARISH";
  } else if (bull > bear && bull / total >= 0.6) {
    consensusSignal = "BULLISH";
  } else if (bear > bull && bear / total >= 0.6) {
    consensusSignal = "BEARISH";
  } else if (neutral > bull && neutral > bear) {
    consensusSignal = "NEUTRAL";
  } else {
    consensusSignal = "MIXED";
  }

  const evidencePct = evidCount > 0 ? Math.round(evidSum / evidCount) : null;

  // Merge extracted price levels across cards without fabricating numbers.
  const merged: ExtractedPriceLevels = { ...emptyLevels };
  let longInvalidation: number | null = null;

  for (const card of cards) {
    const lv = extractPriceLevels(card);
    if (lv.currency === "HKD") merged.currency = "HKD";
    if (merged.spotPrice == null && lv.spotPrice != null) merged.spotPrice = lv.spotPrice;
    if (merged.sma20 == null && lv.sma20 != null) merged.sma20 = lv.sma20;
    if (merged.sma50 == null && lv.sma50 != null) merged.sma50 = lv.sma50;
    if (merged.supportPrice == null && lv.supportPrice != null) {
      merged.supportPrice = lv.supportPrice;
    }
    if (merged.resistancePrice == null && lv.resistancePrice != null) {
      merged.resistancePrice = lv.resistancePrice;
    }
    if (merged.week52Low == null && lv.week52Low != null) {
      merged.week52Low = lv.week52Low;
    }
    if (merged.week52High == null && lv.week52High != null) {
      merged.week52High = lv.week52High;
    }

    // For a long holding, only treat downside invalidation (below card spot, non-BEARISH)
    // as a protective stop level.
    if (
      longInvalidation == null &&
      lv.invalidationPrice != null &&
      card.signal !== "BEARISH" &&
      (lv.spotPrice == null || lv.invalidationPrice < lv.spotPrice)
    ) {
      longInvalidation = lv.invalidationPrice;
    }
    if (merged.invalidationPrice == null && lv.invalidationPrice != null) {
      merged.invalidationPrice = lv.invalidationPrice;
    }
  }

  const refSpot = merged.spotPrice;
  const sma50Support =
    merged.sma50 != null && (refSpot == null || merged.sma50 < refSpot)
      ? merged.sma50
      : null;
  const rawStop = longInvalidation ?? merged.supportPrice ?? sma50Support;
  const stopPrice = rawStop != null ? round2(rawStop) : null;
  const targetPrice =
    merged.resistancePrice != null ? round2(merged.resistancePrice) : null;

  return {
    consensusSignal,
    evidencePct,
    levels: merged,
    stopPrice,
    targetPrice,
  };
}

function resolvePullbackEntry(
  spotPrice: number,
  levels: ExtractedPriceLevels,
  stopPrice: number | null,
): number {
  if (
    levels.sma20 != null &&
    levels.sma20 > 0 &&
    levels.sma20 < spotPrice &&
    (stopPrice == null || levels.sma20 > stopPrice)
  ) {
    return round2(levels.sma20);
  }
  if (
    levels.supportPrice != null &&
    levels.supportPrice > 0 &&
    levels.supportPrice < spotPrice &&
    stopPrice != null &&
    levels.supportPrice > stopPrice
  ) {
    return round2(levels.supportPrice);
  }
  return round2(spotPrice);
}

function fmtPriceInline(value: number, prefix: "$" | "HK$"): string {
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtMoneyCompact(value: number, prefix: "$" | "HK$"): string {
  const abs = Math.abs(value);
  const rounded = round2(abs);
  const hasCents = Math.abs(rounded - Math.round(rounded)) >= 0.005;
  return `${prefix}${rounded.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedMoney(value: number, prefix: "$" | "HK$"): string {
  const rounded = round2(value);
  if (rounded === 0) return `${prefix}0.00`;
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${prefix}${Math.abs(rounded).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedPct(value: number): string {
  const rounded = round1(value);
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

/**
 * Pure institutional prescription engine evaluating each holding in the user's
 * cross-border HKEX + US portfolio, overnight -3%/-5% equity drawdown exposure,
 * concentration warnings (>25%), and crisp 1-line action prescriptions.
 */
export function evaluatePortfolioPrescriptions({
  state,
  cardsByTicker,
  liveQuotesByTicker,
  catalystsByTicker,
  fxRate,
}: EvaluatePortfolioPrescriptionsInput): PortfolioPrescriptionsResult {
  const safeFx = normalizeFxRate(fxRate);
  const cardsMap = buildNormalizedCardsMap(cardsByTicker);
  const quotesMap = buildNormalizedQuotesMap(liveQuotesByTicker);
  const catalystsMap = buildNormalizedCatalystsMap(catalystsByTicker);

  const safeIdleUsd = isNonNegativeFinite(state.idleCashUsd)
    ? round2(state.idleCashUsd)
    : 0;
  const safeIdleHkd = isNonNegativeFinite(state.idleCashHkd)
    ? round2(state.idleCashHkd)
    : 0;

  const idleCashUsdTotal = round2(safeIdleUsd + safeIdleHkd / safeFx);
  const idleCashHkdTotal = round2(safeIdleHkd + safeIdleUsd * safeFx);

  interface DraftRow {
    holding: PortfolioHolding;
    ticker: string;
    currency: PortfolioCurrency;
    currencyPrefix: "$" | "HK$";
    shares: number;
    avgCost: number;
    spotPrice: number;
    hasLiveSpot: boolean;
    costBasis: number;
    costBasisUsd: number;
    costBasisHkd: number;
    marketValue: number;
    marketValueUsd: number;
    marketValueHkd: number;
    unrealizedPnl: number;
    unrealizedPnlUsd: number;
    unrealizedPnlHkd: number;
    unrealizedPnlPct: number;
    consensusSignal: ConsensusSignalValue;
    evidencePct: number | null;
    stopPrice: number | null;
    targetPrice: number | null;
    pullbackEntry: number | null;
    riskReward: number | null;
    stopDistancePct: number | null;
    daysToEarnings: number | null;
    earningsDate: string | null;
  }

  const drafts: DraftRow[] = [];
  let investedUsdSum = 0;
  let investedHkdSum = 0;
  let costBasisUsdSum = 0;
  let costBasisHkdSum = 0;
  let pnlUsdSum = 0;
  let pnlHkdSum = 0;

  for (const holding of state.holdings) {
    const ticker = normalizePortfolioTicker(holding.ticker);
    if (!ticker || !isPositiveFinite(holding.shares) || !isPositiveFinite(holding.avgCost)) {
      continue;
    }

    const currency = inferPortfolioCurrency(ticker, holding.currency);
    const currencyPrefix = currencyPrefixFor(currency);
    const cards = cardsMap.get(ticker) ?? [];
    const summary = summarizeTickerCards(ticker, cards);
    const liveQuote = quotesMap.get(ticker) ?? null;
    const catalyst = catalystsMap.get(ticker) ?? null;

    const spotPrice = round2(
      liveQuote ?? summary.levels.spotPrice ?? holding.avgCost,
    );
    const hasLiveSpot = liveQuote != null || summary.levels.spotPrice != null;

    const costBasis = round2(holding.shares * holding.avgCost);
    const marketValue = round2(holding.shares * spotPrice);
    const unrealizedPnl = round2(marketValue - costBasis);
    const unrealizedPnlPct =
      costBasis > 0 ? round2((unrealizedPnl / costBasis) * 100) : 0;

    const costBasisUsd = toUsd(costBasis, currency, safeFx);
    const costBasisHkd = toHkd(costBasis, currency, safeFx);
    const marketValueUsd = toUsd(marketValue, currency, safeFx);
    const marketValueHkd = toHkd(marketValue, currency, safeFx);
    const unrealizedPnlUsd = toUsd(unrealizedPnl, currency, safeFx);
    const unrealizedPnlHkd = toHkd(unrealizedPnl, currency, safeFx);

    investedUsdSum += marketValueUsd;
    investedHkdSum += marketValueHkd;
    costBasisUsdSum += costBasisUsd;
    costBasisHkdSum += costBasisHkd;
    pnlUsdSum += unrealizedPnlUsd;
    pnlHkdSum += unrealizedPnlHkd;

    // If card had no spot but had sma50, make sure sma50 is strictly below live spot before using it.
    let stopPrice = summary.stopPrice;
    if (
      stopPrice != null &&
      summary.levels.invalidationPrice == null &&
      summary.levels.supportPrice == null &&
      summary.levels.sma50 === stopPrice &&
      summary.levels.spotPrice == null &&
      stopPrice >= spotPrice
    ) {
      stopPrice = null;
    }

    const targetPrice = summary.targetPrice;
    const pullbackEntry = resolvePullbackEntry(spotPrice, summary.levels, stopPrice);

    const stopDistancePct =
      stopPrice != null && stopPrice > 0
        ? round2(((spotPrice - stopPrice) / stopPrice) * 100)
        : null;

    const riskReward =
      targetPrice != null &&
      stopPrice != null &&
      targetPrice > spotPrice &&
      spotPrice > stopPrice
        ? round2((targetPrice - spotPrice) / (spotPrice - stopPrice))
        : null;

    const daysToEarnings =
      catalyst &&
      typeof catalyst.days_to_earnings === "number" &&
      Number.isFinite(catalyst.days_to_earnings)
        ? Math.round(catalyst.days_to_earnings)
        : null;

    drafts.push({
      holding,
      ticker,
      currency,
      currencyPrefix,
      shares: holding.shares,
      avgCost: holding.avgCost,
      spotPrice,
      hasLiveSpot,
      costBasis,
      costBasisUsd: round2(costBasisUsd),
      costBasisHkd: round2(costBasisHkd),
      marketValue,
      marketValueUsd: round2(marketValueUsd),
      marketValueHkd: round2(marketValueHkd),
      unrealizedPnl,
      unrealizedPnlUsd: round2(unrealizedPnlUsd),
      unrealizedPnlHkd: round2(unrealizedPnlHkd),
      unrealizedPnlPct,
      consensusSignal: summary.consensusSignal,
      evidencePct: summary.evidencePct,
      stopPrice,
      targetPrice,
      pullbackEntry,
      riskReward,
      stopDistancePct,
      daysToEarnings,
      earningsDate: catalyst?.earnings_date ?? null,
    });
  }

  const investedUsd = round2(investedUsdSum);
  const investedHkd = round2(investedHkdSum);
  const totalCostBasisUsd = round2(costBasisUsdSum);
  const totalCostBasisHkd = round2(costBasisHkdSum);
  const totalUnrealizedPnlUsd = round2(pnlUsdSum);
  const totalUnrealizedPnlHkd = round2(pnlHkdSum);
  const totalUnrealizedPnlPct =
    totalCostBasisUsd > 0
      ? round2((totalUnrealizedPnlUsd / totalCostBasisUsd) * 100)
      : 0;

  const totalEquityUsd = round2(investedUsd + idleCashUsdTotal);
  const totalEquityHkd = round2(investedHkd + idleCashHkdTotal);
  const cashPct =
    totalEquityUsd > 0 ? round1((idleCashUsdTotal / totalEquityUsd) * 100) : 0;
  const investedPct =
    totalEquityUsd > 0 ? round1((investedUsd / totalEquityUsd) * 100) : 0;

  const overnightShock3Usd = round2(investedUsd * 0.03);
  const overnightShock3Hkd = round2(investedHkd * 0.03);
  const overnightShock5Usd = round2(investedUsd * 0.05);
  const overnightShock5Hkd = round2(investedHkd * 0.05);

  const concentrationAlerts: ConcentrationAlert[] = [];
  const weightByTicker: Record<string, number> = {};
  const actionCounts: Record<HoldingPrescriptionAction, number> = {
    STOP_AT_RISK: 0,
    TRIM_PROTECT: 0,
    ADD_PULLBACK: 0,
    HOLD: 0,
  };

  const rows: HoldingPrescriptionRow[] = drafts.map((draft) => {
    const weightPct =
      totalEquityUsd > 0
        ? round1((draft.marketValueUsd / totalEquityUsd) * 100)
        : 0;
    weightByTicker[draft.ticker] = weightPct;

    if (weightPct > OVERWEIGHT_WEIGHT_PCT + FLOAT_EPSILON) {
      concentrationAlerts.push({
        ticker: draft.ticker,
        weightPct,
        marketValueUsd: draft.marketValueUsd,
        marketValueHkd: draft.marketValueHkd,
      });
    }

    const hasUpcomingEarnings =
      draft.daysToEarnings != null &&
      draft.daysToEarnings >= 0 &&
      draft.daysToEarnings <= EARNINGS_RISK_WINDOW_DAYS;

    const nearOrBelowStop =
      draft.stopPrice != null &&
      draft.stopDistancePct != null &&
      draft.stopDistancePct <= STOP_PROXIMITY_PCT + FLOAT_EPSILON;

    const bearishDeepLoss =
      draft.consensusSignal === "BEARISH" &&
      draft.unrealizedPnlPct <= BEARISH_LOSS_RISK_PCT + FLOAT_EPSILON;

    let action: HoldingPrescriptionAction;
    let rationale: string;

    if (nearOrBelowStop || bearishDeepLoss) {
      action = "STOP_AT_RISK";
      if (draft.stopPrice != null && draft.spotPrice <= draft.stopPrice + FLOAT_EPSILON) {
        rationale = `Spot ${fmtPriceInline(draft.spotPrice, draft.currencyPrefix)} breached ${fmtPriceInline(draft.stopPrice, draft.currencyPrefix)} stop — review exit.`;
      } else if (draft.stopPrice != null && nearOrBelowStop && draft.stopDistancePct != null) {
        rationale = `Within ${Math.max(0, draft.stopDistancePct).toFixed(1)}% of ${fmtPriceInline(draft.stopPrice, draft.currencyPrefix)} stop — arm protection now.`;
      } else {
        rationale = `Down ${Math.abs(draft.unrealizedPnlPct).toFixed(1)}% on Bearish consensus — cut risk or tighten stop.`;
      }
    } else if (
      weightPct > OVERWEIGHT_WEIGHT_PCT + FLOAT_EPSILON ||
      (hasUpcomingEarnings &&
        draft.unrealizedPnlPct >= PRE_EARNINGS_TRIM_GAIN_PCT - FLOAT_EPSILON) ||
      (draft.consensusSignal === "BEARISH" &&
        draft.unrealizedPnlPct >= BEARISH_TRIM_GAIN_PCT - FLOAT_EPSILON)
    ) {
      action = "TRIM_PROTECT";
      if (weightPct > OVERWEIGHT_WEIGHT_PCT + FLOAT_EPSILON) {
        rationale = `Overweight at ${weightPct.toFixed(1)}% (>25% cap) — trim into strength to rebalance.`;
      } else if (
        hasUpcomingEarnings &&
        draft.daysToEarnings != null &&
        draft.unrealizedPnlPct >= PRE_EARNINGS_TRIM_GAIN_PCT - FLOAT_EPSILON
      ) {
        rationale = `Earnings in ${draft.daysToEarnings}d with +${draft.unrealizedPnlPct.toFixed(1)}% gain — lock partial profit pre-event.`;
      } else {
        rationale = `Bearish desk read with +${draft.unrealizedPnlPct.toFixed(1)}% gain — harvest profit or raise stop.`;
      }
    } else if (
      draft.consensusSignal === "BULLISH" &&
      weightPct < ADD_MAX_WEIGHT_PCT - FLOAT_EPSILON &&
      !hasUpcomingEarnings &&
      draft.riskReward != null &&
      draft.riskReward >= ADD_MIN_RR - FLOAT_EPSILON
    ) {
      action = "ADD_PULLBACK";
      const entryText = fmtPriceInline(
        draft.pullbackEntry ?? draft.spotPrice,
        draft.currencyPrefix,
      );
      rationale = `Bullish at ${weightPct.toFixed(1)}% wt (${draft.riskReward.toFixed(1)}:1 R:R) — stage add near ${entryText}.`;
    } else {
      action = "HOLD";
      if (hasUpcomingEarnings && draft.daysToEarnings != null) {
        rationale = `Earnings in ${draft.daysToEarnings}d — hold steady and avoid adding pre-event.`;
      } else if (draft.consensusSignal === "BULLISH" && draft.stopPrice != null) {
        rationale = `Bullish thesis intact (${weightPct.toFixed(1)}% wt) — hold above ${fmtPriceInline(draft.stopPrice, draft.currencyPrefix)} stop.`;
      } else if (draft.consensusSignal === "BEARISH") {
        rationale = `Bearish bias (${fmtSignedPct(draft.unrealizedPnlPct)}) — watch closely and keep stops tight.`;
      } else if (draft.stopPrice != null) {
        rationale = `Balanced at ${weightPct.toFixed(1)}% weight — maintain ${fmtPriceInline(draft.stopPrice, draft.currencyPrefix)} stop.`;
      } else if (draft.consensusSignal == null) {
        rationale = draft.hasLiveSpot
          ? `Awaiting desk signal (${weightPct.toFixed(1)}% wt) — run Single Stock scan.`
          : `Tracked at cost basis (${weightPct.toFixed(1)}% wt) — awaiting live quote & signal.`;
      } else {
        rationale = `Balanced ${draft.consensusSignal.toLowerCase()} posture (${weightPct.toFixed(1)}% wt) — hold steady.`;
      }
    }

    actionCounts[action] += 1;

    return {
      holding: draft.holding,
      ticker: draft.ticker,
      currency: draft.currency,
      currencyPrefix: draft.currencyPrefix,
      shares: draft.shares,
      avgCost: draft.avgCost,
      spotPrice: draft.spotPrice,
      hasLiveSpot: draft.hasLiveSpot,
      costBasis: draft.costBasis,
      marketValue: draft.marketValue,
      marketValueUsd: draft.marketValueUsd,
      marketValueHkd: draft.marketValueHkd,
      unrealizedPnl: draft.unrealizedPnl,
      unrealizedPnlUsd: draft.unrealizedPnlUsd,
      unrealizedPnlHkd: draft.unrealizedPnlHkd,
      unrealizedPnlPct: draft.unrealizedPnlPct,
      weightPct,
      consensusSignal: draft.consensusSignal,
      evidencePct: draft.evidencePct,
      stopPrice: draft.stopPrice,
      targetPrice: draft.targetPrice,
      pullbackEntry: draft.pullbackEntry,
      riskReward: draft.riskReward,
      stopDistancePct: draft.stopDistancePct,
      daysToEarnings: draft.daysToEarnings,
      earningsDate: draft.earningsDate,
      action,
      rationale,
    };
  });

  rows.sort((a, b) => {
    const rankDiff = ACTION_PRIORITY[a.action] - ACTION_PRIORITY[b.action];
    if (rankDiff !== 0) return rankDiff;
    if (b.weightPct !== a.weightPct) return b.weightPct - a.weightPct;
    return a.ticker.localeCompare(b.ticker);
  });

  concentrationAlerts.sort((a, b) => b.weightPct - a.weightPct);

  return {
    fxRate: safeFx,
    rows,
    totalEquityUsd,
    totalEquityHkd,
    investedUsd,
    investedHkd,
    idleCashUsdTotal,
    idleCashHkdTotal,
    totalCostBasisUsd,
    totalCostBasisHkd,
    totalUnrealizedPnlUsd,
    totalUnrealizedPnlHkd,
    totalUnrealizedPnlPct,
    cashPct,
    investedPct,
    overnightShock3Usd,
    overnightShock3Hkd,
    overnightShock5Usd,
    overnightShock5Hkd,
    concentrationAlerts,
    actionCounts,
    weightByTicker,
  };
}

/**
 * Ranks up to 3 top covered setups where the user has sufficient native idle cash
 * (HKEX board-lot minimum via `getHkexBoardLotSize` for `.HK`, >= 1 share for US).
 * Penalizes tickers already >18% weight or within 14d of earnings; rewards diversification.
 */
export function recommendIdleCashDeployment({
  state,
  cardsByTicker,
  liveQuotesByTicker,
  catalystsByTicker,
  fxRate,
  existingWeightByTicker,
}: RecommendIdleCashDeploymentInput): IdleCashRecommendation[] {
  const safeFx = normalizeFxRate(fxRate);
  const cardsMap = buildNormalizedCardsMap(cardsByTicker);
  const quotesMap = buildNormalizedQuotesMap(liveQuotesByTicker);
  const catalystsMap = buildNormalizedCatalystsMap(catalystsByTicker);

  if (cardsMap.size === 0) return [];

  const weightMap = new Map<string, number>();
  if (existingWeightByTicker instanceof Map) {
    for (const [k, v] of existingWeightByTicker.entries()) {
      const sym = normalizePortfolioTicker(k);
      if (sym && typeof v === "number" && Number.isFinite(v) && v >= 0) {
        weightMap.set(sym, v);
      }
    }
  } else if (existingWeightByTicker && typeof existingWeightByTicker === "object") {
    for (const [k, v] of Object.entries(existingWeightByTicker)) {
      const sym = normalizePortfolioTicker(k);
      if (sym && typeof v === "number" && Number.isFinite(v) && v >= 0) {
        weightMap.set(sym, v);
      }
    }
  } else {
    const evaluated = evaluatePortfolioPrescriptions({
      state,
      cardsByTicker,
      liveQuotesByTicker,
      catalystsByTicker,
      fxRate: safeFx,
    });
    for (const [k, v] of Object.entries(evaluated.weightByTicker)) {
      weightMap.set(k, v);
    }
  }

  // Determine current HKEX vs US share of invested holdings for cross-border balance bonus.
  let hkInvestedUsd = 0;
  let usInvestedUsd = 0;
  for (const h of state.holdings) {
    const sym = normalizePortfolioTicker(h.ticker);
    if (!sym || !isPositiveFinite(h.shares) || !isPositiveFinite(h.avgCost)) continue;
    const cur = inferPortfolioCurrency(sym, h.currency);
    const quote = quotesMap.get(sym) ?? h.avgCost;
    const valUsd = toUsd(h.shares * quote, cur, safeFx);
    if (cur === "HKD") hkInvestedUsd += valUsd;
    else usInvestedUsd += valUsd;
  }
  const totalInvestedUsd = hkInvestedUsd + usInvestedUsd;
  const hkSharePct =
    totalInvestedUsd > 0 ? (hkInvestedUsd / totalInvestedUsd) * 100 : 50;
  const usSharePct =
    totalInvestedUsd > 0 ? (usInvestedUsd / totalInvestedUsd) * 100 : 50;

  const candidates: IdleCashRecommendation[] = [];

  for (const [ticker, cards] of cardsMap.entries()) {
    const summary = summarizeTickerCards(ticker, cards);
    const liveQuote = quotesMap.get(ticker) ?? null;
    const spotPrice = liveQuote ?? summary.levels.spotPrice;
    if (!isPositiveFinite(spotPrice)) continue;

    const currency = inferPortfolioCurrency(ticker);
    const currencyPrefix = currencyPrefixFor(currency);
    const availableCash =
      currency === "HKD"
        ? Math.max(0, state.idleCashHkd)
        : Math.max(0, state.idleCashUsd);
    if (!(availableCash > 0)) continue;

    const stopPrice = summary.stopPrice;
    const targetPrice = summary.targetPrice;
    const pullbackEntry = resolvePullbackEntry(spotPrice, summary.levels, stopPrice);
    if (!isPositiveFinite(pullbackEntry)) continue;

    const riskReward =
      targetPrice != null &&
      stopPrice != null &&
      targetPrice > pullbackEntry &&
      pullbackEntry > stopPrice
        ? round2((targetPrice - pullbackEntry) / (pullbackEntry - stopPrice))
        : targetPrice != null &&
            stopPrice != null &&
            targetPrice > spotPrice &&
            spotPrice > stopPrice
          ? round2((targetPrice - spotPrice) / (spotPrice - stopPrice))
          : null;

    // Only consider BULLISH or genuinely constructive (NEUTRAL with R:R >= 1.5) setups.
    const isConstructive =
      summary.consensusSignal === "BULLISH" ||
      (summary.consensusSignal === "NEUTRAL" &&
        riskReward != null &&
        riskReward >= ADD_MIN_RR);
    if (!isConstructive) continue;

    const boardLotSize = getHkexBoardLotSize(ticker);
    let boardLots: number | null = null;
    let suggestedShares = 0;
    let estimatedCost = 0;

    if (boardLotSize != null) {
      const oneLotCost = pullbackEntry * boardLotSize;
      if (availableCash + FLOAT_EPSILON < oneLotCost) continue;
      const maxAffordableLots = Math.floor(availableCash / oneLotCost);
      const targetBudget = Math.max(oneLotCost, availableCash * CASH_REC_TARGET_SLICE);
      boardLots = Math.max(
        1,
        Math.min(maxAffordableLots, Math.floor(targetBudget / oneLotCost)),
      );
      suggestedShares = boardLots * boardLotSize;
      estimatedCost = round2(suggestedShares * pullbackEntry);
    } else {
      if (availableCash + FLOAT_EPSILON < pullbackEntry) continue;
      const maxAffordableShares = Math.floor(availableCash / pullbackEntry);
      const targetBudget = Math.max(
        pullbackEntry,
        availableCash * CASH_REC_TARGET_SLICE,
      );
      suggestedShares = Math.max(
        1,
        Math.min(maxAffordableShares, Math.floor(targetBudget / pullbackEntry)),
      );
      estimatedCost = round2(suggestedShares * pullbackEntry);
    }

    if (suggestedShares <= 0 || estimatedCost <= 0) continue;

    const existingWeightPct = round1(weightMap.get(ticker) ?? 0);
    const catalyst = catalystsMap.get(ticker) ?? null;
    const daysToEarnings =
      catalyst &&
      typeof catalyst.days_to_earnings === "number" &&
      Number.isFinite(catalyst.days_to_earnings)
        ? Math.round(catalyst.days_to_earnings)
        : null;
    const hasImminentEarnings =
      daysToEarnings != null &&
      daysToEarnings >= 0 &&
      daysToEarnings <= EARNINGS_RISK_WINDOW_DAYS;

    // Composite ranking score
    let score = summary.consensusSignal === "BULLISH" ? 45 : 20;
    score += summary.evidencePct != null ? (summary.evidencePct / 100) * 25 : 10;
    score += riskReward != null ? Math.min(25, riskReward * 9) : 6;

    if (existingWeightPct > CASH_REC_PENALTY_WEIGHT_PCT + FLOAT_EPSILON) {
      score -= 48;
    } else if (existingWeightPct <= FLOAT_EPSILON) {
      score += 16;
    } else if (existingWeightPct < 10) {
      score += 8;
    }

    if (hasImminentEarnings) {
      score -= 32;
    }

    if (currency === "HKD" && hkSharePct < 45) {
      score += 10;
    } else if (currency === "USD" && usSharePct < 45) {
      score += 10;
    }

    let diversificationTag: string;
    if (existingWeightPct <= FLOAT_EPSILON) {
      diversificationTag =
        currency === "HKD" ? "Diversifies HKEX" : "New US Exposure";
    } else if (existingWeightPct < ADD_MAX_WEIGHT_PCT) {
      diversificationTag = "Adds to under-weight";
    } else {
      diversificationTag = "Rebalances existing";
    }

    const sizePhrase =
      boardLots != null && boardLotSize != null
        ? `${boardLots} ${boardLots === 1 ? "lot" : "lots"} (${suggestedShares.toLocaleString("en-US")} sh)`
        : `${suggestedShares.toLocaleString("en-US")} sh`;
    const evidPhrase =
      summary.evidencePct != null ? ` · ${summary.evidencePct}% evid` : "";
    const rrPhrase = riskReward != null ? ` · ${riskReward.toFixed(1)}:1 R:R` : "";
    const earnPhrase =
      hasImminentEarnings && daysToEarnings != null
        ? ` · Earnings in ${daysToEarnings}d`
        : "";
    const stanceWord = summary.consensusSignal === "BULLISH" ? "Bullish" : "Constructive";
    const reason = `${stanceWord}${evidPhrase}${rrPhrase} — stage ${sizePhrase} near ${fmtPriceInline(pullbackEntry, currencyPrefix)}${earnPhrase}.`;

    candidates.push({
      ticker,
      currency,
      currencyPrefix,
      consensusSignal: summary.consensusSignal,
      evidencePct: summary.evidencePct,
      spotPrice: round2(spotPrice),
      pullbackEntry,
      stopPrice,
      targetPrice,
      riskReward,
      boardLotSize,
      boardLots,
      suggestedShares,
      estimatedCost,
      existingWeightPct,
      daysToEarnings,
      diversificationTag,
      reason,
      score: round2(score),
    });
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.existingWeightPct !== b.existingWeightPct) {
      return a.existingWeightPct - b.existingWeightPct;
    }
    const evA = a.evidencePct ?? -1;
    const evB = b.evidencePct ?? -1;
    if (evB !== evA) return evB - evA;
    return a.ticker.localeCompare(b.ticker);
  });

  return candidates.slice(0, 3);
}

const ACTION_DISPLAY_LABEL: Readonly<Record<HoldingPrescriptionAction, string>> = {
  STOP_AT_RISK: "STOP AT RISK",
  TRIM_PROTECT: "TRIM / PROTECT",
  ADD_PULLBACK: "ADD PULLBACK",
  HOLD: "HOLD",
};

export interface BuildPortfolioCopilotMarkdownOptions {
  preferredBroker?: string | null;
  /** When true, redacts personal dollar balances, P&L $, overnight stress $, and ticket outlays with `[Hidden]`. */
  hideMoney?: boolean;
}

const HIDDEN_MONEY_MARKDOWN = "[Hidden]";

/**
 * Structured institutional Markdown export of the Personal Portfolio Co-Pilot plan
 * (zero paragraph walls — crisp tables only).
 */
export function buildPortfolioCopilotMarkdown(
  evaluation: PortfolioPrescriptionsResult,
  recommendations: readonly IdleCashRecommendation[],
  displayCurrency: PortfolioCurrency,
  fxRate?: number | null,
  now?: Date,
  options?: BuildPortfolioCopilotMarkdownOptions,
): string {
  const safeFx = normalizeFxRate(fxRate ?? evaluation.fxRate);
  const dateStamp = (now ?? new Date()).toISOString().slice(0, 10);
  const isHkd = displayCurrency === "HKD";
  const prefix: "$" | "HK$" = isHkd ? "HK$" : "$";
  const altPrefix: "$" | "HK$" = isHkd ? "$" : "HK$";
  const brokerLabel =
    typeof options?.preferredBroker === "string" &&
    options.preferredBroker.trim().length > 0
      ? options.preferredBroker.trim()
      : null;
  const hideMoney = Boolean(options?.hideMoney);

  const totalEq = isHkd ? evaluation.totalEquityHkd : evaluation.totalEquityUsd;
  const totalEqAlt = isHkd ? evaluation.totalEquityUsd : evaluation.totalEquityHkd;
  const invested = isHkd ? evaluation.investedHkd : evaluation.investedUsd;
  const idleCash = isHkd ? evaluation.idleCashHkdTotal : evaluation.idleCashUsdTotal;
  const pnl = isHkd
    ? evaluation.totalUnrealizedPnlHkd
    : evaluation.totalUnrealizedPnlUsd;
  const shock3 = isHkd
    ? evaluation.overnightShock3Hkd
    : evaluation.overnightShock3Usd;
  const shock5 = isHkd
    ? evaluation.overnightShock5Hkd
    : evaluation.overnightShock5Usd;

  const headerLine = brokerLabel
    ? `# MarketPulse Personal Portfolio Co-Pilot (${dateStamp}) · ${brokerLabel}`
    : `# MarketPulse Personal Portfolio Co-Pilot (${dateStamp})`;

  const totalValueCell = hideMoney
    ? `${HIDDEN_MONEY_MARKDOWN} (@ ${safeFx.toFixed(2)} USD/HKD)`
    : `${fmtMoneyCompact(totalEq, prefix)} (${fmtMoneyCompact(totalEqAlt, altPrefix)} @ ${safeFx.toFixed(2)} USD/HKD)`;
  const investedAndCashCell = hideMoney
    ? `${HIDDEN_MONEY_MARKDOWN} (${evaluation.investedPct.toFixed(1)}%) / ${HIDDEN_MONEY_MARKDOWN} (${evaluation.cashPct.toFixed(1)}%)`
    : `${fmtMoneyCompact(invested, prefix)} (${evaluation.investedPct.toFixed(1)}%) / ${fmtMoneyCompact(idleCash, prefix)} (${evaluation.cashPct.toFixed(1)}%)`;
  const totalPnlCell = hideMoney
    ? `${HIDDEN_MONEY_MARKDOWN} (${fmtSignedPct(evaluation.totalUnrealizedPnlPct)})`
    : `${fmtSignedMoney(pnl, prefix)} (${fmtSignedPct(evaluation.totalUnrealizedPnlPct)})`;
  const shockCell = hideMoney
    ? `${HIDDEN_MONEY_MARKDOWN} / ${HIDDEN_MONEY_MARKDOWN} on invested equity`
    : `-${fmtMoneyCompact(shock3, prefix)} / -${fmtMoneyCompact(shock5, prefix)} on invested equity`;

  const lines: string[] = [
    headerLine,
    "",
    ...(hideMoney
      ? ["> Privacy mask active — personal dollar balances redacted.", ""]
      : []),
    "| Metric | Value |",
    "| --- | --- |",
    ...(brokerLabel
      ? [`| Preferred Broker | ${escapeMarkdownCell(brokerLabel)} |`]
      : []),
    `| Total Portfolio Value | ${totalValueCell} |`,
    `| Invested Equity / Idle Cash | ${investedAndCashCell} |`,
    `| Total Unrealized P&L | ${totalPnlCell} |`,
    `| Overnight Sleep-Well Shock (-3% / -5%) | ${shockCell} |`,
    `| Action Mix | ${evaluation.actionCounts.STOP_AT_RISK} Stop at Risk · ${evaluation.actionCounts.TRIM_PROTECT} Trim/Protect · ${evaluation.actionCounts.ADD_PULLBACK} Add Pullback · ${evaluation.actionCounts.HOLD} Hold |`,
    "",
  ];

  if (evaluation.concentrationAlerts.length > 0) {
    const alertList = evaluation.concentrationAlerts
      .map((a) => `${a.ticker} (${a.weightPct.toFixed(1)}%)`)
      .join(", ");
    lines.push(`> Concentration Alert (>25% single-name cap): ${alertList}`);
    lines.push("");
  }

  lines.push("## Holdings Action Prescriptions");
  lines.push("");
  if (evaluation.rows.length > 0) {
    const hasAnyThesis = evaluation.rows.some(
      (r) => Boolean(r.holding.thesisTag) || Boolean(r.holding.note),
    );
    if (hasAnyThesis) {
      lines.push(
        "| Ticker | Shares | Avg Cost | Spot | Market Value | Unrealized P&L | Weight | Action | Stop | Buy Thesis | Rationale |",
      );
      lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    } else {
      lines.push(
        "| Ticker | Shares | Avg Cost | Spot | Market Value | Unrealized P&L | Weight | Action | Stop | Rationale |",
      );
      lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    }
    for (const row of evaluation.rows) {
      const stopStr =
        row.stopPrice != null
          ? fmtPriceInline(row.stopPrice, row.currencyPrefix)
          : "—";
      const marketValueCell = hideMoney
        ? HIDDEN_MONEY_MARKDOWN
        : fmtMoneyCompact(row.marketValue, row.currencyPrefix);
      const rowPnlCell = hideMoney
        ? `${HIDDEN_MONEY_MARKDOWN} (${fmtSignedPct(row.unrealizedPnlPct)})`
        : `${fmtSignedMoney(row.unrealizedPnl, row.currencyPrefix)} (${fmtSignedPct(row.unrealizedPnlPct)})`;
      if (hasAnyThesis) {
        const thesisParts: string[] = [];
        if (row.holding.thesisTag) thesisParts.push(`[${row.holding.thesisTag}]`);
        if (row.holding.note) thesisParts.push(row.holding.note);
        const thesisCell =
          thesisParts.length > 0 ? escapeMarkdownCell(thesisParts.join(" ")) : "—";
        lines.push(
          `| ${escapeMarkdownCell(row.ticker)} | ${row.shares.toLocaleString("en-US")} | ${fmtPriceInline(row.avgCost, row.currencyPrefix)} | ${fmtPriceInline(row.spotPrice, row.currencyPrefix)} | ${marketValueCell} | ${rowPnlCell} | ${row.weightPct.toFixed(1)}% | ${ACTION_DISPLAY_LABEL[row.action]} | ${stopStr} | ${thesisCell} | ${escapeMarkdownCell(row.rationale)} |`,
        );
      } else {
        lines.push(
          `| ${escapeMarkdownCell(row.ticker)} | ${row.shares.toLocaleString("en-US")} | ${fmtPriceInline(row.avgCost, row.currencyPrefix)} | ${fmtPriceInline(row.spotPrice, row.currencyPrefix)} | ${marketValueCell} | ${rowPnlCell} | ${row.weightPct.toFixed(1)}% | ${ACTION_DISPLAY_LABEL[row.action]} | ${stopStr} | ${escapeMarkdownCell(row.rationale)} |`,
        );
      }
    }
  } else {
    lines.push("_No holdings recorded._");
  }
  lines.push("");

  if (recommendations.length > 0) {
    lines.push("## Best Use of Idle Cash");
    lines.push("");
    lines.push(
      "| Ticker | Diversification | Suggested Size | Est. Cost | Pullback Entry | Stop | Reason |",
    );
    lines.push("| --- | --- | --- | --- | --- | --- | --- |");
    for (const rec of recommendations) {
      const sizing =
        rec.boardLots != null && rec.boardLotSize != null
          ? `${rec.boardLots} ${rec.boardLots === 1 ? "lot" : "lots"} (${rec.suggestedShares.toLocaleString("en-US")} sh)`
          : `${rec.suggestedShares.toLocaleString("en-US")} sh`;
      const stopStr =
        rec.stopPrice != null
          ? fmtPriceInline(rec.stopPrice, rec.currencyPrefix)
          : "—";
      const estCostCell = hideMoney
        ? HIDDEN_MONEY_MARKDOWN
        : fmtMoneyCompact(rec.estimatedCost, rec.currencyPrefix);
      lines.push(
        `| ${escapeMarkdownCell(rec.ticker)} | ${escapeMarkdownCell(rec.diversificationTag)} | ${escapeMarkdownCell(sizing)} | ${estCostCell} | ${fmtPriceInline(rec.pullbackEntry, rec.currencyPrefix)} | ${stopStr} | ${escapeMarkdownCell(rec.reason)} |`,
      );
    }
    lines.push("");
  }

  lines.push(
    "> Not financial advice. Generated by MarketPulse Personal Portfolio Co-Pilot.",
  );

  return lines.join("\n");
}
