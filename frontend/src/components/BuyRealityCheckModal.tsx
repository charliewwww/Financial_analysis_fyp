"use client";

import Link from "next/link";
import * as React from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  ImageDown,
  MessageSquareText,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Star,
  StickyNote,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import {
  getPortfolioHoldingSector,
  TECH_CLUSTER_CONCENTRATION_PCT,
  TECH_CLUSTER_SECTORS,
  type PortfolioSectorName,
} from "@/components/PortfolioSectorBalanceStrip";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import {
  computeTradeFeeEstimate,
  getBrokerFeeProfileLabel,
  resolveBrokerFeeProfile,
  type TradeFeeEstimate,
} from "@/lib/broker-fees";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import { roundToHkexTick } from "@/lib/hkex-ticks";
import {
  armTickerPlanAlerts,
  removeTickerAlerts,
  upsertSingleLevelAlert,
  useLevelAlerts,
} from "@/lib/level-alerts-store";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  DEFAULT_USD_HKD_FX,
  normalizePortfolioTicker,
  usePortfolioState,
  type PortfolioState,
} from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import {
  buildBuyCheckShareCardSvg,
  downloadShareCardPng,
  shareCardFilename,
} from "@/lib/share-card-export";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
  useTickerNote,
} from "@/lib/ticker-notes-store";
import { addTradeJournalEntry } from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";

export const PORTFOLIO_HOLDINGS_STORAGE_KEY =
  "marketpulse-portfolio-holdings-v1";

export type BuyCheckConsensusSignal =
  | "BULLISH"
  | "BEARISH"
  | "NEUTRAL"
  | "MIXED";

export type BuyCheckMacroPosture = "risk_on" | "cautious" | "risk_off";
export type BuyCheckStatus = "pass" | "caution" | "fail";
export type BuyCheckCriterionId = "chase" | "rr" | "event" | "lot" | "desk";
export type BuyCheckVerdict = "GO" | "WAIT_PULLBACK" | "DO_NOT_CHASE" | "PASS";
export type PullbackLimitPresetId =
  | "recommended"
  | "dip_2pct"
  | "near_support"
  | "custom";

export interface BuyCheckCustomLimitOptions {
  isHk: boolean;
  stopPrice: number | null;
  spotPrice: number | null;
}

export interface BuyCheckCustomLimitResult {
  valid: boolean;
  price: number | null;
  snappedPrice: number | null;
  needsTickSnap: boolean;
  error: string | null;
}

export interface BuyRealityCheckInput {
  ticker: string;
  budget: number;
  spot: number | null;
  sma20: number | null;
  sma50: number | null;
  stop: number | null;
  target: number | null;
  consensusSignal: BuyCheckConsensusSignal;
  evidencePct: number | null;
  daysToEarnings: number | null;
  macroPosture?: BuyCheckMacroPosture | null;
  existingWeightPct?: number | null;
}

export interface BuyCheckCriterion {
  id: BuyCheckCriterionId;
  label: string;
  status: BuyCheckStatus;
  metric: string;
  detail: string;
}

export interface BuyRealityCheckResult {
  ticker: string;
  isHk: boolean;
  currencyPrefix: "HK$" | "$";
  verdict: BuyCheckVerdict;
  verdictLabel: string;
  summary: string;
  criteria: BuyCheckCriterion[];
  passedCount: number;
  cautionCount: number;
  failCount: number;
  spot: number | null;
  stop: number | null;
  target: number | null;
  extensionPct: number | null;
  spotRr: number | null;
  recommendedLimitPrice: number | null;
  recommendedLimitBasis: string | null;
  pullbackRr: number | null;
  lotSize: number | null;
  minLotCost: number | null;
  affordableShares: number;
  affordableLots: number | null;
  deployedCapital: number;
  remainingBuffer: number;
  pullbackShares: number;
  pullbackLots: number | null;
  pullbackDeployedCapital: number;
}

export interface BuyRealityCheckModalProps {
  open: boolean;
  onClose: () => void;
  ticker: string;
  companyName?: string | null;
  spot: number | null;
  sma20: number | null;
  sma50: number | null;
  stop: number | null;
  target: number | null;
  consensusSignal: BuyCheckConsensusSignal;
  evidencePct: number | null;
  daysToEarnings: number | null;
  macroPosture?: BuyCheckMacroPosture | null;
  existingHoldingWeightPct?: number | null;
  initialBudget?: number;
}

export interface PreBuyPortfolioImpact {
  isOwned: boolean;
  existingShares: number;
  sectorLabel: string;
  isTechClusterTicker: boolean;
  currentWeightPct: number;
  postWeightPct: number;
  exceedsSingleNameCap: boolean;
  maxSingleNameCapPct: number;
  currentTechClusterPct: number;
  postTechClusterPct: number;
  elevatesTechClusterWarning: boolean;
  idleCashLocal: number;
  buyCapitalLocal: number;
  cashCovered: boolean;
  cashShortfallLocal: number;
}

export interface ComputePreBuyPortfolioImpactInput {
  ticker: string;
  buyCapitalLocal: number;
  isHk: boolean;
  portfolioState: PortfolioState;
  maxSingleNameCapPct: number;
  fxRate?: number;
}

export interface BuyCheckNoteSnippetInput {
  result: BuyRealityCheckResult;
  activeLimitPrice?: number | null;
  activeLimitBasis?: string | null;
  activePullbackRr?: number | null;
  usePullbackLimit?: boolean;
  portfolioImpact?: PreBuyPortfolioImpact | null;
}

export interface BuyCheckVerdictMarkdownInput {
  result: BuyRealityCheckResult;
  companyName?: string | null;
  budget?: number | null;
  activeLimitPrice?: number | null;
  activeLimitBasis?: string | null;
  activePullbackRr?: number | null;
  portfolioImpact?: PreBuyPortfolioImpact | null;
  preferredBroker?: string | null;
  hideMoney?: boolean;
  feeEstimate?: TradeFeeEstimate | null;
  feeBrokerLabel?: string | null;
}

export interface BuyCheckFlaggedCriterionInput {
  label: string;
  status: string;
  metric?: string | null;
}

export interface BuyCheckFlagsPromptInput {
  ticker: string;
  verdict: string;
  flaggedCriteria: readonly BuyCheckFlaggedCriterionInput[];
}

const PRIVATE_CURRENCY_METRIC_RE =
  /(?:(?:HK|US)\$\s*\d|\$\s*\d|\b\d[\d,.]*\s*(?:USD|HKD)\b)/i;

/**
 * Filters Buy Check decision gate criteria to flagged checks only (`caution` or `fail`),
 * or returns a shallow copy of all criteria in original order when `flagsOnly` is false.
 */
export function filterBuyCheckCriteria<T extends { status: BuyCheckStatus }>(
  criteria: readonly T[],
  flagsOnly: boolean,
): T[] {
  if (!flagsOnly) {
    return [...criteria];
  }
  return criteria.filter((criterion) => criterion.status !== "pass");
}

/**
 * Builds a concise, privacy-safe Evidence Chat interrogation prompt naming the
 * ticker, verdict, and each flagged check (`label` + `metric` + `status`).
 * Never includes personal account dollars, ticket budgets, or cash totals.
 */
export function buildBuyCheckFlagsPrompt(
  input: BuyCheckFlagsPromptInput,
): string {
  const cleanTicker = normalizeTickerSymbol(input.ticker) || "this ticker";
  const cleanVerdict = input.verdict.trim() || "FLAGGED";

  const formattedFlags: string[] = [];
  for (const item of input.flaggedCriteria) {
    const cleanLabel = item.label.trim();
    if (!cleanLabel) continue;
    const cleanStatus = item.status.trim().toUpperCase() || "FLAG";
    const rawMetric =
      typeof item.metric === "string" ? item.metric.trim() : "";
    const safeMetric =
      rawMetric &&
      rawMetric !== "—" &&
      rawMetric !== "-" &&
      !PRIVATE_CURRENCY_METRIC_RE.test(rawMetric)
        ? rawMetric
        : "";
    formattedFlags.push(
      safeMetric
        ? `${cleanLabel} (${safeMetric}, ${cleanStatus})`
        : `${cleanLabel} (${cleanStatus})`,
    );
  }

  if (formattedFlags.length === 0) {
    return `Buy Check flagged ${cleanTicker} (${cleanVerdict}). What concrete catalyst or pullback level would improve the entry setup?`;
  }

  const flagNoun = formattedFlags.length === 1 ? "this flag" : "these flags";
  return `Buy Check flagged ${cleanTicker} (${cleanVerdict}): ${formattedFlags.join("; ")}. What concrete catalyst or pullback level would resolve ${flagNoun}?`;
}

const TECH_CLUSTER_SECTOR_SET = new Set<PortfolioSectorName>(
  TECH_CLUSTER_SECTORS,
);

const US_BUDGET_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "$2k", value: 2_000 },
  { label: "$5k", value: 5_000 },
  { label: "$10k", value: 10_000 },
  { label: "$25k", value: 25_000 },
];

const HK_BUDGET_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "HK$20k", value: 20_000 },
  { label: "HK$50k", value: 50_000 },
  { label: "HK$100k", value: 100_000 },
  { label: "HK$250k", value: 250_000 },
];

const DEFAULT_US_BUDGET = 5_000;
const DEFAULT_HK_BUDGET = 50_000;
const USD_HKD_WEIGHT_APPROX = 7.8;
const FLOAT_EPSILON = 1e-9;
const MONEY_MASK = "••••";
const REPORT_HIDDEN_MONEY = "[Hidden]";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function canonicalPortfolioSymbol(raw: string): string {
  const normalized = normalizePortfolioTicker(raw);
  if (!normalized) return "";
  const hkShortMatch = /^(\d{1,3})\.HK$/.exec(normalized);
  return hkShortMatch ? `${hkShortMatch[1].padStart(4, "0")}.HK` : normalized;
}

function computeProfileDefaultBudget(
  accountSize: number,
  isHk: boolean,
): number {
  const step = isHk ? 1_000 : 100;
  const minBudget = isHk ? 1_000 : 100;
  const raw = accountSize * 0.2;
  if (!Number.isFinite(raw) || raw <= 0) {
    return isHk ? DEFAULT_HK_BUDGET : DEFAULT_US_BUDGET;
  }
  return Math.max(minBudget, Math.round(raw / step) * step);
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function normalizeTickerSymbol(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

function fmtPrice(value: number, prefix: "HK$" | "$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatHkexCustomPrice(value: number): string {
  if (!Number.isFinite(value)) return "HK$0.00";
  const scaled = Math.round(value * 1000);
  const decimals = scaled % 10 !== 0 ? 3 : 2;
  return `HK$${value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function formatCustomLimitDraftValue(value: number, isHk: boolean): string {
  if (!Number.isFinite(value)) return "";
  if (isHk) {
    const scaled = Math.round(value * 1000);
    const decimals = scaled % 10 !== 0 ? 3 : 2;
    return value.toFixed(decimals);
  }
  return value.toFixed(2);
}

/**
 * Pure helper parsing and validating a custom pullback limit price string.
 * Accepts optional commas/spaces, enforces positive finite prices above stop,
 * and computes official HKEX Rule 501 downward tick-snap metadata for HKEX names.
 */
export function parseBuyCheckCustomLimit(
  raw: string,
  opts: BuyCheckCustomLimitOptions,
): BuyCheckCustomLimitResult {
  const cleaned = raw.replace(/[\s,]+/g, "");
  if (!cleaned) {
    return {
      valid: false,
      price: null,
      snappedPrice: null,
      needsTickSnap: false,
      error: "Enter a valid positive limit price.",
    };
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return {
      valid: false,
      price: null,
      snappedPrice: null,
      needsTickSnap: false,
      error: "Enter a valid positive limit price.",
    };
  }

  if (
    opts.stopPrice != null &&
    Number.isFinite(opts.stopPrice) &&
    parsed <= opts.stopPrice
  ) {
    return {
      valid: false,
      price: null,
      snappedPrice: null,
      needsTickSnap: false,
      error: "Limit must stay above stop loss.",
    };
  }

  let snappedPrice: number;
  if (opts.isHk) {
    const downSnapped = roundToHkexTick(parsed, "down");
    if (
      opts.stopPrice != null &&
      Number.isFinite(opts.stopPrice) &&
      downSnapped <= opts.stopPrice
    ) {
      const upSnapped = roundToHkexTick(parsed, "up");
      snappedPrice = upSnapped > opts.stopPrice ? upSnapped : downSnapped;
    } else {
      snappedPrice = downSnapped;
    }
  } else {
    snappedPrice = Math.round(parsed * 100) / 100;
  }

  const needsTickSnap =
    opts.isHk &&
    Number.isFinite(snappedPrice) &&
    snappedPrice > 0 &&
    Math.abs(snappedPrice - parsed) > 1e-6;

  return {
    valid: true,
    price: parsed,
    snappedPrice,
    needsTickSnap,
    error: null,
  };
}

function fmtCash(value: number, prefix: "HK$" | "$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = round2(Math.abs(value));
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatVerdictLabel(verdict: BuyCheckVerdict): string {
  if (verdict === "GO") return "GO";
  if (verdict === "WAIT_PULLBACK") return "WAIT FOR PULLBACK";
  if (verdict === "DO_NOT_CHASE") return "DO NOT CHASE";
  return "PASS";
}

function buildVerdictSummary(params: {
  verdict: BuyCheckVerdict;
  ticker: string;
  currencyPrefix: "HK$" | "$";
  consensusSignal: BuyCheckConsensusSignal;
  lotCheck: BuyCheckCriterion;
  chaseCheck: BuyCheckCriterion;
  rrCheck: BuyCheckCriterion;
  eventCheck: BuyCheckCriterion;
  recommendedLimitPrice: number | null;
  macroPosture?: BuyCheckMacroPosture | null;
}): string {
  const {
    verdict,
    ticker,
    currencyPrefix,
    consensusSignal,
    lotCheck,
    chaseCheck,
    rrCheck,
    eventCheck,
    recommendedLimitPrice,
    macroPosture,
  } = params;

  if (verdict === "PASS") {
    if (consensusSignal === "BEARISH") {
      return `Desk consensus on ${ticker} is BEARISH — stand aside instead of fighting institutional flow.`;
    }
    if (lotCheck.status === "fail") {
      return `${lotCheck.detail} — raise budget or skip until ticket fits your board-lot floor.`;
    }
    return `Setup fails baseline discipline checks on ${ticker} — pass for now.`;
  }

  if (verdict === "DO_NOT_CHASE") {
    if (chaseCheck.status === "fail" && recommendedLimitPrice != null) {
      return `${chaseCheck.detail} — stage a patient limit near ${fmtPrice(recommendedLimitPrice, currencyPrefix)} instead of chasing spot.`;
    }
    if (rrCheck.status === "fail" && eventCheck.status === "fail") {
      return `Compressed R:R into an imminent earnings window — do not chase binary event risk.`;
    }
    return `Overextended entry profile on ${ticker} — let price cool off before committing capital.`;
  }

  if (verdict === "WAIT_PULLBACK") {
    if (eventCheck.status === "fail") {
      return `${eventCheck.detail} — wait for post-earnings clarity or scale in on a pullback.`;
    }
    if (rrCheck.status === "fail" && recommendedLimitPrice != null) {
      return `${rrCheck.detail} — wait for a pullback near ${fmtPrice(recommendedLimitPrice, currencyPrefix)} to restore asymmetry.`;
    }
    if (chaseCheck.status === "caution" && recommendedLimitPrice != null) {
      return `Slightly stretched above the 20d SMA — bid patiently near ${fmtPrice(recommendedLimitPrice, currencyPrefix)}.`;
    }
    if (macroPosture === "risk_off") {
      return `Macro posture is Risk-Off — demand a pullback discount before deploying fresh capital.`;
    }
    return `Edge improves meaningfully on a disciplined pullback — avoid market orders at spot.`;
  }

  return `Price extension, asymmetry, event window, and ticket sizing are aligned on ${ticker} for a disciplined limit order.`;
}

/**
 * Pure Anti-FOMO decision engine evaluating 5 institutional checks
 * (20d SMA chase extension, spot R:R, earnings trap, board-lot sizing, desk alignment)
 * and computing a disciplined pullback limit price + R:R upgrade.
 */
export function evaluateBuyRealityCheck(
  input: BuyRealityCheckInput,
): BuyRealityCheckResult {
  const ticker = normalizeTickerSymbol(input.ticker) || "TICKER";
  const lotSize = getHkexBoardLotSize(ticker);
  const isHk = lotSize != null;
  const currencyPrefix: "HK$" | "$" = isHk ? "HK$" : "$";

  const spot = isPositiveFinite(input.spot) ? round2(input.spot) : null;
  const sma20 = isPositiveFinite(input.sma20) ? round2(input.sma20) : null;
  const stop = isPositiveFinite(input.stop) ? round2(input.stop) : null;
  const target = isPositiveFinite(input.target) ? round2(input.target) : null;
  const safeBudget =
    typeof input.budget === "number" &&
    Number.isFinite(input.budget) &&
    input.budget > 0
      ? input.budget
      : 0;

  // 1. 20d SMA Extension (chase)
  let extensionPct: number | null = null;
  let chaseCheck: BuyCheckCriterion;
  if (spot != null && sma20 != null) {
    const rawExt = ((spot - sma20) / sma20) * 100;
    extensionPct = Math.round(rawExt * 100) / 100;
    const sign = rawExt > 0 ? "+" : "";
    const metric = `${sign}${rawExt.toFixed(1)}%`;
    if (rawExt > 6.0) {
      chaseCheck = {
        id: "chase",
        label: "20d SMA Extension",
        status: "fail",
        metric,
        detail: `Extended +${rawExt.toFixed(1)}% above 20d SMA (${fmtPrice(sma20, currencyPrefix)})`,
      };
    } else if (rawExt > 3.0) {
      chaseCheck = {
        id: "chase",
        label: "20d SMA Extension",
        status: "caution",
        metric,
        detail: `Stretched +${rawExt.toFixed(1)}% above 20d SMA (${fmtPrice(sma20, currencyPrefix)})`,
      };
    } else {
      chaseCheck = {
        id: "chase",
        label: "20d SMA Extension",
        status: "pass",
        metric,
        detail:
          rawExt >= 0
            ? `Within +3.0% discipline zone of 20d SMA (${fmtPrice(sma20, currencyPrefix)})`
            : `Trading ${rawExt.toFixed(1)}% below 20d SMA (${fmtPrice(sma20, currencyPrefix)})`,
      };
    }
  } else {
    chaseCheck = {
      id: "chase",
      label: "20d SMA Extension",
      status: "pass",
      metric: "—",
      detail: "20d SMA unavailable in snapshot — no extension breach",
    };
  }

  // 2. Spot Reward-to-Risk (rr)
  let spotRr: number | null = null;
  let rrCheck: BuyCheckCriterion;
  if (spot != null && stop != null && target != null) {
    const riskPerShare = spot - stop;
    if (riskPerShare <= 0) {
      spotRr = 0;
      rrCheck = {
        id: "rr",
        label: "Spot Reward-to-Risk",
        status: "fail",
        metric: "0.0:1",
        detail: "Asymmetry 0.0:1 below 1.5:1 floor (spot at or below stop)",
      };
    } else {
      const rawRr = (target - spot) / riskPerShare;
      const clampedRr = Math.max(0, rawRr);
      spotRr = round2(clampedRr);
      const metric = `${clampedRr.toFixed(1)}:1`;
      if (rawRr < 1.5) {
        rrCheck = {
          id: "rr",
          label: "Spot Reward-to-Risk",
          status: "fail",
          metric,
          detail: `Asymmetry ${clampedRr.toFixed(1)}:1 below 1.5:1 floor`,
        };
      } else if (rawRr < 2.0) {
        rrCheck = {
          id: "rr",
          label: "Spot Reward-to-Risk",
          status: "caution",
          metric,
          detail: `Asymmetry ${clampedRr.toFixed(1)}:1 — workable, under 2.0:1 ideal`,
        };
      } else {
        rrCheck = {
          id: "rr",
          label: "Spot Reward-to-Risk",
          status: "pass",
          metric,
          detail: `Favorable ${clampedRr.toFixed(1)}:1 asymmetry above 2.0:1 bar`,
        };
      }
    }
  } else {
    rrCheck = {
      id: "rr",
      label: "Spot Reward-to-Risk",
      status: "caution",
      metric: "—",
      detail: "Stop or target missing — verify R:R before placing order",
    };
  }

  // 3. Earnings Trap Guard (event)
  let eventCheck: BuyCheckCriterion;
  if (
    typeof input.daysToEarnings === "number" &&
    Number.isFinite(input.daysToEarnings)
  ) {
    const days = Math.round(input.daysToEarnings);
    if (days >= 0 && days <= 14) {
      eventCheck = {
        id: "event",
        label: "Earnings Trap Guard",
        status: "fail",
        metric: days === 0 ? "Today" : `${days}d`,
        detail:
          days === 0
            ? "Earnings in 0d — binary gap trap"
            : `Earnings in ${days}d — binary gap trap`,
      };
    } else if (days >= 15 && days <= 21) {
      eventCheck = {
        id: "event",
        label: "Earnings Trap Guard",
        status: "caution",
        metric: `${days}d`,
        detail: `Earnings in ${days}d — approaching event window`,
      };
    } else {
      eventCheck = {
        id: "event",
        label: "Earnings Trap Guard",
        status: "pass",
        metric: days > 21 ? `${days}d` : "Clear",
        detail:
          days > 21
            ? `Earnings in ${days}d — outside 14d binary trap`
            : "No imminent earnings within 14d",
      };
    }
  } else {
    eventCheck = {
      id: "event",
      label: "Earnings Trap Guard",
      status: "pass",
      metric: "Clear",
      detail: "No imminent earnings within 14d",
    };
  }

  // 4. Budget & HKEX Board-Lot Sizing (lot)
  let minLotCost: number | null = null;
  let affordableShares = 0;
  let affordableLots: number | null = isHk ? 0 : null;
  let deployedCapital = 0;
  let remainingBuffer = round2(safeBudget);
  let lotCheck: BuyCheckCriterion;

  if (spot == null) {
    lotCheck = {
      id: "lot",
      label: isHk ? "HKEX Board-Lot Sizing" : "Budget & Share Sizing",
      status: "fail",
      metric: "No spot",
      detail: "Spot price unavailable to verify ticket affordability",
    };
  } else if (isHk && lotSize != null) {
    minLotCost = round2(spot * lotSize);
    if (safeBudget + FLOAT_EPSILON < minLotCost) {
      affordableLots = 0;
      affordableShares = 0;
      deployedCapital = 0;
      remainingBuffer = round2(safeBudget);
      lotCheck = {
        id: "lot",
        label: "HKEX Board-Lot Sizing",
        status: "fail",
        metric: "0 lots",
        detail: `Need ${fmtCash(minLotCost, "HK$")} for 1 min lot (${lotSize.toLocaleString("en-US")} sh)`,
      };
    } else {
      affordableLots = Math.floor((safeBudget + FLOAT_EPSILON) / minLotCost);
      affordableShares = affordableLots * lotSize;
      deployedCapital = round2(affordableShares * spot);
      remainingBuffer = round2(Math.max(0, safeBudget - deployedCapital));
      const lotWord = affordableLots === 1 ? "lot" : "lots";
      lotCheck = {
        id: "lot",
        label: "HKEX Board-Lot Sizing",
        status: "pass",
        metric: `${affordableShares.toLocaleString("en-US")} sh (${affordableLots} ${lotWord})`,
        detail: `Deploys ${fmtCash(deployedCapital, "HK$")} · ${fmtCash(remainingBuffer, "HK$")} buffer`,
      };
    }
  } else {
    minLotCost = spot;
    if (safeBudget + FLOAT_EPSILON < spot) {
      affordableShares = 0;
      affordableLots = null;
      deployedCapital = 0;
      remainingBuffer = round2(safeBudget);
      lotCheck = {
        id: "lot",
        label: "Budget & Share Sizing",
        status: "fail",
        metric: "0 sh",
        detail: `Need ${fmtCash(spot, "$")} for 1 whole share`,
      };
    } else {
      affordableShares = Math.floor((safeBudget + FLOAT_EPSILON) / spot);
      affordableLots = null;
      deployedCapital = round2(affordableShares * spot);
      remainingBuffer = round2(Math.max(0, safeBudget - deployedCapital));
      lotCheck = {
        id: "lot",
        label: "Budget & Share Sizing",
        status: "pass",
        metric: `${affordableShares.toLocaleString("en-US")} sh`,
        detail: `Deploys ${fmtCash(deployedCapital, "$")} · ${fmtCash(remainingBuffer, "$")} buffer`,
      };
    }
  }

  // 5. Desk Verdict & Concentration (desk)
  const existingWeight =
    typeof input.existingWeightPct === "number" &&
    Number.isFinite(input.existingWeightPct) &&
    input.existingWeightPct > 0
      ? Math.round(input.existingWeightPct * 10) / 10
      : null;
  const evSuffix =
    typeof input.evidencePct === "number" && Number.isFinite(input.evidencePct)
      ? ` · ${Math.round(input.evidencePct)}% ev`
      : "";

  let deskCheck: BuyCheckCriterion;
  if (input.consensusSignal === "BEARISH") {
    deskCheck = {
      id: "desk",
      label: "Desk & Concentration",
      status: "fail",
      metric: `BEARISH${evSuffix}`,
      detail: "Desk consensus is BEARISH — avoid long FOMO",
    };
  } else if (existingWeight != null && existingWeight > 20) {
    deskCheck = {
      id: "desk",
      label: "Desk & Concentration",
      status: "caution",
      metric: `${input.consensusSignal} · ${existingWeight}%`,
      detail: `Already ${existingWeight}% of holdings`,
    };
  } else if (input.consensusSignal === "BULLISH") {
    deskCheck = {
      id: "desk",
      label: "Desk & Concentration",
      status: "pass",
      metric: `BULLISH${evSuffix}`,
      detail:
        existingWeight != null
          ? `Bullish consensus · Current weight ${existingWeight}%`
          : "Bullish desk alignment · Concentration clear",
    };
  } else {
    deskCheck = {
      id: "desk",
      label: "Desk & Concentration",
      status: "caution",
      metric: `${input.consensusSignal}${evSuffix}`,
      detail:
        input.consensusSignal === "MIXED"
          ? "Mixed analyst desks — demand higher margin of safety"
          : "Neutral desk consensus — limited directional edge",
    };
  }

  const criteria: BuyCheckCriterion[] = [
    chaseCheck,
    rrCheck,
    eventCheck,
    lotCheck,
    deskCheck,
  ];

  // Verdict Synthesis
  let verdict: BuyCheckVerdict;
  if (input.consensusSignal === "BEARISH" || lotCheck.status === "fail") {
    verdict = "PASS";
  } else if (
    chaseCheck.status === "fail" ||
    (rrCheck.status === "fail" && eventCheck.status === "fail")
  ) {
    verdict = "DO_NOT_CHASE";
  } else if (
    rrCheck.status === "fail" ||
    eventCheck.status === "fail" ||
    chaseCheck.status === "caution" ||
    input.macroPosture === "risk_off"
  ) {
    verdict = "WAIT_PULLBACK";
  } else {
    verdict = "GO";
  }

  // Disciplined Pullback Limit Price & R:R Upgrade
  let recommendedLimitPrice: number | null = null;
  let recommendedLimitBasis: string | null = null;
  if (spot != null) {
    if (sma20 != null && sma20 < spot && (stop == null || sma20 > stop)) {
      recommendedLimitPrice = sma20;
      recommendedLimitBasis = "20d SMA pullback";
    } else {
      let fallback = Math.round(spot * 0.975 * 100) / 100;
      let clamped = false;
      if (stop != null && stop < spot && fallback <= stop) {
        const midpoint = round2((spot + stop) / 2);
        fallback = midpoint > stop ? midpoint : round2(stop + 0.01);
        clamped = true;
      }
      recommendedLimitPrice = fallback;
      recommendedLimitBasis = clamped
        ? "Pullback above stop"
        : "-2.5% limit pullback";
    }
  }

  let pullbackRr: number | null = null;
  if (
    recommendedLimitPrice != null &&
    stop != null &&
    target != null &&
    recommendedLimitPrice > stop
  ) {
    const rawPullbackRr =
      (target - recommendedLimitPrice) / (recommendedLimitPrice - stop);
    pullbackRr = round2(Math.max(0, rawPullbackRr));
  }

  // Affordability at the disciplined pullback limit price
  let pullbackShares = 0;
  let pullbackLots: number | null = isHk ? 0 : null;
  let pullbackDeployedCapital = 0;
  if (recommendedLimitPrice != null && safeBudget > 0) {
    if (isHk && lotSize != null) {
      const pullbackLotCost = round2(recommendedLimitPrice * lotSize);
      pullbackLots =
        pullbackLotCost > 0
          ? Math.floor((safeBudget + FLOAT_EPSILON) / pullbackLotCost)
          : 0;
      pullbackShares = pullbackLots * lotSize;
      pullbackDeployedCapital = round2(pullbackShares * recommendedLimitPrice);
    } else {
      pullbackShares = Math.floor(
        (safeBudget + FLOAT_EPSILON) / recommendedLimitPrice,
      );
      pullbackLots = null;
      pullbackDeployedCapital = round2(pullbackShares * recommendedLimitPrice);
    }
  }

  const passedCount = criteria.filter((c) => c.status === "pass").length;
  const cautionCount = criteria.filter((c) => c.status === "caution").length;
  const failCount = criteria.filter((c) => c.status === "fail").length;

  const verdictLabel = formatVerdictLabel(verdict);
  const summary = buildVerdictSummary({
    verdict,
    ticker,
    currencyPrefix,
    consensusSignal: input.consensusSignal,
    lotCheck,
    chaseCheck,
    rrCheck,
    eventCheck,
    recommendedLimitPrice,
    macroPosture: input.macroPosture,
  });

  return {
    ticker,
    isHk,
    currencyPrefix,
    verdict,
    verdictLabel,
    summary,
    criteria,
    passedCount,
    cautionCount,
    failCount,
    spot,
    stop,
    target,
    extensionPct,
    spotRr,
    recommendedLimitPrice,
    recommendedLimitBasis,
    pullbackRr,
    lotSize,
    minLotCost,
    affordableShares,
    affordableLots,
    deployedCapital,
    remainingBuffer,
    pullbackShares,
    pullbackLots,
    pullbackDeployedCapital,
  };
}

/**
 * Pure synchronous pre-buy portfolio guard calculator.
 * Evaluates how adding `buyCapitalLocal` of `ticker` shifts single-name weight,
 * combined Tech/AI & Internet cluster beta, and local idle cash coverage.
 * Returns `null` when the portfolio has no holdings or `buyCapitalLocal <= 0`.
 */
export function computePreBuyPortfolioImpact({
  ticker,
  buyCapitalLocal,
  isHk,
  portfolioState,
  maxSingleNameCapPct,
  fxRate = DEFAULT_USD_HKD_FX,
}: ComputePreBuyPortfolioImpactInput): PreBuyPortfolioImpact | null {
  if (
    !portfolioState ||
    !Array.isArray(portfolioState.holdings) ||
    portfolioState.holdings.length === 0 ||
    !isPositiveFinite(buyCapitalLocal)
  ) {
    return null;
  }

  const targetSym = canonicalPortfolioSymbol(ticker);
  if (!targetSym) return null;

  const safeFx = isPositiveFinite(fxRate) ? fxRate : DEFAULT_USD_HKD_FX;
  const safeMaxCap = isPositiveFinite(maxSingleNameCapPct)
    ? maxSingleNameCapPct
    : 30;

  let currentInvestedUsd = 0;
  let existingTargetUsd = 0;
  let existingShares = 0;
  let isOwned = false;
  let currentTechClusterUsd = 0;

  for (const holding of portfolioState.holdings) {
    if (!holding) continue;
    const hSym = canonicalPortfolioSymbol(holding.ticker);
    if (!hSym) continue;
    const shares = isPositiveFinite(holding.shares) ? holding.shares : 0;
    const avgCost = isPositiveFinite(holding.avgCost) ? holding.avgCost : 0;
    const nativeValue = shares * avgCost;
    if (!(nativeValue > 0)) continue;

    const holdingIsHk = holding.currency === "HKD" || hSym.endsWith(".HK");
    const holdingUsd = holdingIsHk ? nativeValue / safeFx : nativeValue;

    currentInvestedUsd += holdingUsd;
    if (hSym === targetSym) {
      isOwned = true;
      existingShares += shares;
      existingTargetUsd += holdingUsd;
    }

    const holdingSector = getPortfolioHoldingSector(hSym);
    if (TECH_CLUSTER_SECTOR_SET.has(holdingSector)) {
      currentTechClusterUsd += holdingUsd;
    }
  }

  if (!(currentInvestedUsd > 0)) {
    return null;
  }

  const cleanBuyCapitalLocal = round2(buyCapitalLocal);
  const buyCapitalUsd = isHk ? buyCapitalLocal / safeFx : buyCapitalLocal;
  const postTotalUsd = currentInvestedUsd + buyCapitalUsd;
  const postTargetUsd = existingTargetUsd + buyCapitalUsd;

  const sectorLabel = getPortfolioHoldingSector(targetSym);
  const isTechClusterTicker = TECH_CLUSTER_SECTOR_SET.has(sectorLabel);
  const postTechClusterUsd =
    currentTechClusterUsd + (isTechClusterTicker ? buyCapitalUsd : 0);

  const currentWeightPct = round1(
    (existingTargetUsd / currentInvestedUsd) * 100,
  );
  const postWeightPct = round1((postTargetUsd / postTotalUsd) * 100);
  const exceedsSingleNameCap = postWeightPct > safeMaxCap;

  const currentTechClusterPct = round1(
    (currentTechClusterUsd / currentInvestedUsd) * 100,
  );
  const postTechClusterPct = round1((postTechClusterUsd / postTotalUsd) * 100);
  const elevatesTechClusterWarning =
    postTechClusterPct > TECH_CLUSTER_CONCENTRATION_PCT && isTechClusterTicker;

  const rawIdleCash = isHk
    ? portfolioState.idleCashHkd
    : portfolioState.idleCashUsd;
  const idleCashLocal =
    typeof rawIdleCash === "number" &&
    Number.isFinite(rawIdleCash) &&
    rawIdleCash > 0
      ? round2(rawIdleCash)
      : 0;
  const cashCovered = idleCashLocal + FLOAT_EPSILON >= cleanBuyCapitalLocal;
  const cashShortfallLocal = cashCovered
    ? 0
    : round2(Math.max(0, cleanBuyCapitalLocal - idleCashLocal));

  return {
    isOwned,
    existingShares: round2(existingShares),
    sectorLabel,
    isTechClusterTicker,
    currentWeightPct,
    postWeightPct,
    exceedsSingleNameCap,
    maxSingleNameCapPct: safeMaxCap,
    currentTechClusterPct,
    postTechClusterPct,
    elevatesTechClusterWarning,
    idleCashLocal,
    buyCapitalLocal: cleanBuyCapitalLocal,
    cashCovered,
    cashShortfallLocal,
  };
}

const BUY_CHECK_NOTE_PREFIX = "[Buy Check · ";
const BUY_CHECK_CLAUSE_RE =
  /^(?:Stop |R:R |Caution:|Book |Tech\/AI |Cash )/;

/**
 * Splits a single-line personal note on `" · "` while keeping bracketed tags
 * such as `[Buy Check · WAIT]` intact as a single segment.
 */
function splitNoteSegments(text: string): string[] {
  const segments: string[] = [];
  let bracketDepth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "[") {
      bracketDepth += 1;
    } else if (ch === "]" && bracketDepth > 0) {
      bracketDepth -= 1;
    } else if (
      bracketDepth === 0 &&
      text.startsWith(" · ", i)
    ) {
      const part = text.slice(start, i).trim();
      if (part) segments.push(part);
      start = i + 3;
      i += 2;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) segments.push(tail);
  return segments;
}

function formatCompactNoteVerdictTag(verdict: BuyCheckVerdict): string {
  if (verdict === "GO") return "GO";
  if (verdict === "WAIT_PULLBACK") return "WAIT";
  if (verdict === "DO_NOT_CHASE") return "DO NOT CHASE";
  return "PASS";
}

function clampSingleLineNote(text: string, maxLen = TICKER_NOTE_MAX_LENGTH): string {
  const clean = text.replace(/[\r\n]+/g, " ").replace(/\s{2,}/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  if (maxLen <= 1) return clean.slice(0, Math.max(0, maxLen));
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function escapeMarkdownTableCell(text: string): string {
  return text.replace(/[\r\n]+/g, " ").replace(/\s{2,}/g, " ").trim().replaceAll("|", "\\|");
}

function formatCriterionDetail(
  criterion: BuyCheckCriterion,
  result: BuyRealityCheckResult,
  hideMoney: boolean,
  maskToken: string,
): string {
  if (!hideMoney || criterion.id !== "lot") {
    return criterion.detail;
  }
  if (criterion.status === "pass") {
    return `Deploys ${maskToken} · ${maskToken} buffer`;
  }
  if (result.isHk && result.lotSize != null && result.minLotCost != null) {
    return `Need ${maskToken} for 1 min lot (${result.lotSize.toLocaleString("en-US")} sh)`;
  }
  return criterion.detail;
}

function formatVerdictSummaryDisplay(
  result: BuyRealityCheckResult,
  hideMoney: boolean,
  maskToken: string,
): string {
  if (!hideMoney) return result.summary;
  if (result.verdict === "PASS" && result.isHk && result.minLotCost != null) {
    return result.summary.replace(
      fmtCash(result.minLotCost, "HK$"),
      maskToken,
    );
  }
  return result.summary;
}

/**
 * Pure helper building a crisp single-line personal ticker note snippet
 * (`<= TICKER_NOTE_MAX_LENGTH`) from the current Anti-FOMO Buy Check verdict.
 */
export function buildBuyCheckNoteSnippet({
  result,
  activeLimitPrice,
  activePullbackRr,
  usePullbackLimit,
  portfolioImpact,
}: BuyCheckNoteSnippetInput): string {
  const prefix = result.currencyPrefix;
  const tag = formatCompactNoteVerdictTag(result.verdict);
  const resolvedLimit = isPositiveFinite(activeLimitPrice)
    ? round2(activeLimitPrice)
    : result.recommendedLimitPrice;
  const resolvedSpot = isPositiveFinite(result.spot) ? round2(result.spot) : null;

  const preferPullback =
    usePullbackLimit === true ||
    result.verdict === "WAIT_PULLBACK" ||
    result.verdict === "DO_NOT_CHASE" ||
    result.verdict === "PASS" ||
    result.cautionCount > 0 ||
    result.failCount > 0 ||
    (usePullbackLimit !== false &&
      resolvedLimit != null &&
      result.recommendedLimitPrice != null &&
      Math.abs(resolvedLimit - result.recommendedLimitPrice) >= 0.005);

  let entryClause = "";
  let resolvedRr: number | null = null;
  if (preferPullback && resolvedLimit != null) {
    entryClause = `pullback limit ${fmtPrice(resolvedLimit, prefix)}`;
    resolvedRr = activePullbackRr ?? result.pullbackRr ?? result.spotRr;
  } else if (resolvedSpot != null) {
    entryClause = `spot ${fmtPrice(resolvedSpot, prefix)}`;
    resolvedRr = result.spotRr ?? activePullbackRr ?? result.pullbackRr;
  } else if (resolvedLimit != null) {
    entryClause = `pullback limit ${fmtPrice(resolvedLimit, prefix)}`;
    resolvedRr = activePullbackRr ?? result.pullbackRr ?? result.spotRr;
  }

  const head = entryClause
    ? `[Buy Check · ${tag}] ${result.ticker} ${entryClause}`
    : `[Buy Check · ${tag}] ${result.ticker}`;

  const parts: string[] = [head];
  if (isPositiveFinite(result.stop)) {
    parts.push(`Stop ${fmtPrice(result.stop, prefix)}`);
  }
  if (typeof resolvedRr === "number" && Number.isFinite(resolvedRr)) {
    parts.push(`R:R ${resolvedRr.toFixed(1)}:1`);
  }

  const cautions: string[] = [];
  if (portfolioImpact) {
    if (portfolioImpact.exceedsSingleNameCap) {
      cautions.push(
        `>${portfolioImpact.maxSingleNameCapPct}% cap (${portfolioImpact.postWeightPct.toFixed(1)}%)`,
      );
    }
    if (portfolioImpact.elevatesTechClusterWarning) {
      cautions.push(`Tech/AI ${portfolioImpact.postTechClusterPct.toFixed(1)}%`);
    }
    if (!portfolioImpact.cashCovered && portfolioImpact.cashShortfallLocal > 0) {
      cautions.push(`Cash -${fmtCash(portfolioImpact.cashShortfallLocal, prefix)}`);
    }
  }

  if (cautions.length > 0) {
    const withCaution = `${parts.join(" · ")} · Caution: ${cautions.join(", ")}`;
    if (withCaution.length <= TICKER_NOTE_MAX_LENGTH) {
      return clampSingleLineNote(withCaution, TICKER_NOTE_MAX_LENGTH);
    }
    const withPrimaryCaution = `${parts.join(" · ")} · Caution: ${cautions[0]}`;
    if (withPrimaryCaution.length <= TICKER_NOTE_MAX_LENGTH) {
      return clampSingleLineNote(withPrimaryCaution, TICKER_NOTE_MAX_LENGTH);
    }
  }

  return clampSingleLineNote(parts.join(" · "), TICKER_NOTE_MAX_LENGTH);
}

/**
 * Pure helper merging a newly generated `[Buy Check · ...]` snippet into an
 * existing personal ticker note without duplicating or spamming repeated clicks.
 * - Replaces any prior `[Buy Check · ...]` block cleanly while preserving custom prose.
 * - Appends with `" · "` when custom prose exists, clamped safely to `TICKER_NOTE_MAX_LENGTH`.
 */
export function mergeBuyCheckNoteSnippet(
  existingNote: string | null | undefined,
  snippet: string,
): string {
  const cleanSnippet = clampSingleLineNote(snippet, TICKER_NOTE_MAX_LENGTH);
  const cleanExisting = (existingNote ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!cleanExisting) return cleanSnippet;
  if (cleanExisting === cleanSnippet || cleanExisting.includes(cleanSnippet)) {
    return clampSingleLineNote(cleanExisting, TICKER_NOTE_MAX_LENGTH);
  }

  // Strip any previous [Buy Check · ...] block while keeping user-authored prose intact.
  const segments = splitNoteSegments(cleanExisting);
  const customSegments: string[] = [];
  let inBuyCheckBlock = false;
  let hadBuyCheckPrefix = false;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (seg.startsWith(BUY_CHECK_NOTE_PREFIX)) {
      inBuyCheckBlock = true;
      if (i === 0) hadBuyCheckPrefix = true;
      continue;
    }
    if (inBuyCheckBlock && BUY_CHECK_CLAUSE_RE.test(seg)) {
      continue;
    }
    inBuyCheckBlock = false;
    customSegments.push(seg);
  }

  const customNote = customSegments.join(" · ").trim();
  if (!customNote) {
    return cleanSnippet;
  }

  const separator = " · ";
  const combined = hadBuyCheckPrefix
    ? `${cleanSnippet}${separator}${customNote}`
    : `${customNote}${separator}${cleanSnippet}`;
  if (combined.length <= TICKER_NOTE_MAX_LENGTH) {
    return combined;
  }

  const maxCustomLen =
    TICKER_NOTE_MAX_LENGTH - cleanSnippet.length - separator.length;
  if (maxCustomLen < 8) {
    return cleanSnippet;
  }
  const trimmedCustom = clampSingleLineNote(customNote, maxCustomLen);
  return hadBuyCheckPrefix
    ? `${cleanSnippet}${separator}${trimmedCustom}`
    : `${trimmedCustom}${separator}${cleanSnippet}`;
}

/**
 * Pure helper building a Notion/WhatsApp-ready Markdown brief for the
 * "Should I Buy Now?" Anti-FOMO verdict, 5 institutional checks, and
 * optional Your Book Impact summary.
 */
export function buildBuyCheckVerdictMarkdown({
  result,
  companyName,
  budget,
  activeLimitPrice,
  activeLimitBasis,
  activePullbackRr,
  portfolioImpact,
  preferredBroker,
  hideMoney = false,
  feeEstimate = null,
  feeBrokerLabel = null,
}: BuyCheckVerdictMarkdownInput): string {
  const prefix = result.currencyPrefix;
  const resolvedLimit = isPositiveFinite(activeLimitPrice)
    ? round2(activeLimitPrice)
    : result.recommendedLimitPrice;
  const resolvedBasis = activeLimitBasis ?? result.recommendedLimitBasis;
  const resolvedPullbackRr = activePullbackRr ?? result.pullbackRr;

  const scoreParts = [`${result.passedCount}/${result.criteria.length} pass`];
  if (result.cautionCount > 0) scoreParts.push(`${result.cautionCount} caution`);
  if (result.failCount > 0) scoreParts.push(`${result.failCount} fail`);

  const lines: string[] = [];
  lines.push(`# MarketPulse "Should I Buy Now?" Verdict — ${result.ticker}`);
  lines.push("");

  if (companyName && companyName.trim()) {
    lines.push(`- **Company:** ${companyName.trim()}`);
  }
  lines.push(`- **Verdict:** ${result.verdictLabel}`);
  lines.push(`- **Score:** ${scoreParts.join(" · ")}`);
  lines.push(
    `- **Summary:** ${formatVerdictSummaryDisplay(result, hideMoney, REPORT_HIDDEN_MONEY)}`,
  );

  if (isPositiveFinite(budget)) {
    const lotSuffix =
      result.isHk && result.affordableLots != null && result.affordableShares > 0
        ? ` (${result.affordableShares.toLocaleString("en-US")} sh · ${result.affordableLots} ${result.affordableLots === 1 ? "lot" : "lots"})`
        : result.affordableShares > 0
          ? ` (${result.affordableShares.toLocaleString("en-US")} sh)`
          : "";
    const budgetText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : fmtCash(budget, prefix);
    lines.push(`- **Ticket Budget:** ${budgetText}${lotSuffix}`);
  }

  if (preferredBroker && preferredBroker.trim() && preferredBroker !== "Generic") {
    lines.push(`- **Order Venue:** Limit Order · ${preferredBroker.trim()}`);
  }

  if (feeEstimate && feeEstimate.roundTripCost > 0) {
    const brokerName =
      feeBrokerLabel && feeBrokerLabel.trim()
        ? feeBrokerLabel.trim()
        : `${getBrokerFeeProfileLabel(feeEstimate.broker)} ${feeEstimate.market === "HKEX" ? "HK" : "US"}`;
    const feeCostText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : fmtPrice(feeEstimate.roundTripCost, prefix);
    const stampNote =
      feeEstimate.market === "HKEX"
        ? " · incl. 0.10% HKEX Stamp Duty"
        : "";
    lines.push(
      `- **Est. Round-Trip Fees (${brokerName}):** ${feeCostText} (${feeEstimate.roundTripPct.toFixed(2)}% drag${stampNote})`,
    );
  }

  const levelParts: string[] = [];
  if (isPositiveFinite(result.spot)) {
    levelParts.push(`Spot ${fmtPrice(result.spot, prefix)}`);
  }
  if (resolvedLimit != null) {
    const basisSuffix = resolvedBasis ? ` (${resolvedBasis})` : "";
    levelParts.push(`Pullback Limit ${fmtPrice(resolvedLimit, prefix)}${basisSuffix}`);
  }
  if (isPositiveFinite(result.stop)) {
    levelParts.push(`Stop ${fmtPrice(result.stop, prefix)}`);
  }
  if (isPositiveFinite(result.target)) {
    levelParts.push(`Target ${fmtPrice(result.target, prefix)}`);
  }
  if (levelParts.length > 0) {
    lines.push(`- **Key Levels:** ${levelParts.join(" · ")}`);
  }

  if (result.spotRr != null && resolvedPullbackRr != null) {
    lines.push(
      `- **Reward-to-Risk:** Spot ${result.spotRr.toFixed(1)}:1 → Pullback ${resolvedPullbackRr.toFixed(1)}:1`,
    );
  } else if (resolvedPullbackRr != null) {
    lines.push(`- **Reward-to-Risk:** Pullback ${resolvedPullbackRr.toFixed(1)}:1`);
  } else if (result.spotRr != null) {
    lines.push(`- **Reward-to-Risk:** Spot ${result.spotRr.toFixed(1)}:1`);
  }

  lines.push("");
  lines.push(`## ${result.criteria.length} Institutional Checks`);
  lines.push("");
  lines.push("| Check | Reading | Status | Detail |");
  lines.push("| --- | --- | --- | --- |");
  for (const criterion of result.criteria) {
    const detailText = formatCriterionDetail(
      criterion,
      result,
      hideMoney,
      REPORT_HIDDEN_MONEY,
    );
    lines.push(
      `| ${escapeMarkdownTableCell(criterion.label)} | ${escapeMarkdownTableCell(criterion.metric)} | ${statusBadgeLabel(criterion.status)} | ${escapeMarkdownTableCell(detailText)} |`,
    );
  }

  if (portfolioImpact) {
    lines.push("");
    lines.push("## Your Book Impact");
    lines.push("");
    const weightLine = portfolioImpact.isOwned
      ? `In Book · ${portfolioImpact.existingShares.toLocaleString("en-US")} sh (${portfolioImpact.currentWeightPct.toFixed(1)}% → ${portfolioImpact.postWeightPct.toFixed(1)}%)`
      : `New position → ${portfolioImpact.postWeightPct.toFixed(1)}%`;
    const capNote = portfolioImpact.exceedsSingleNameCap
      ? ` — Exceeds ${portfolioImpact.maxSingleNameCapPct}% single-name cap`
      : ` — Within ${portfolioImpact.maxSingleNameCapPct}% single-name cap`;
    lines.push(`- **Position Weight:** ${weightLine}${capNote}`);

    const techNote = portfolioImpact.elevatesTechClusterWarning
      ? ` (>${TECH_CLUSTER_CONCENTRATION_PCT}% cluster warning)`
      : "";
    lines.push(
      `- **Sector / Tech Beta:** ${portfolioImpact.sectorLabel} · Tech/AI ${portfolioImpact.currentTechClusterPct.toFixed(1)}% → ${portfolioImpact.postTechClusterPct.toFixed(1)}%${techNote}`,
    );

    const cashCurrency = result.isHk ? "HKD" : "USD";
    const idleCashText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : fmtCash(portfolioImpact.idleCashLocal, prefix);
    const ticketCapitalText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : fmtCash(portfolioImpact.buyCapitalLocal, prefix);
    const shortfallText = hideMoney
      ? REPORT_HIDDEN_MONEY
      : fmtCash(portfolioImpact.cashShortfallLocal, prefix);
    const cashLine = portfolioImpact.cashCovered
      ? `Covered (${idleCashText} idle vs ${ticketCapitalText} ticket)`
      : `Shortfall ${shortfallText} (${idleCashText} idle vs ${ticketCapitalText} ticket)`;
    lines.push(`- **Idle Cash (${cashCurrency}):** ${cashLine}`);
  }

  lines.push("");
  lines.push(
    "> Math-only anti-FOMO discipline gate — not financial advice. Generated by MarketPulse.",
  );

  return lines.join("\n");
}

/**
 * Safely reads optional portfolio holdings from localStorage (without importing
 * portfolio-store.ts) to compute existing position weight for concentration checks.
 */
function readExistingWeightFromStorage(
  ticker: string,
  fallbackSpot: number | null,
): number | null {
  if (typeof window === "undefined") return null;
  const target = normalizeTickerSymbol(ticker);
  if (!target) return null;

  try {
    const raw = window.localStorage.getItem(PORTFOLIO_HOLDINGS_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === "object" &&
          Array.isArray((parsed as { holdings?: unknown[] }).holdings)
        ? ((parsed as { holdings: unknown[] }).holdings)
        : parsed &&
            typeof parsed === "object" &&
            Array.isArray((parsed as { items?: unknown[] }).items)
          ? ((parsed as { items: unknown[] }).items)
          : [];

    if (list.length === 0) return null;

    let totalUsdValue = 0;
    let targetUsdValue = 0;
    let explicitWeightPct: number | null = null;

    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const sym =
        typeof rec.ticker === "string"
          ? normalizeTickerSymbol(rec.ticker)
          : "";
      if (!sym) continue;

      const directWeight =
        typeof rec.weightPct === "number" && Number.isFinite(rec.weightPct)
          ? rec.weightPct
          : typeof rec.weight_pct === "number" &&
              Number.isFinite(rec.weight_pct)
            ? rec.weight_pct
            : null;
      if (sym === target && directWeight != null && directWeight > 0) {
        explicitWeightPct = Math.round(directWeight * 10) / 10;
      }

      const shares = isPositiveFinite(rec.shares)
        ? rec.shares
        : isPositiveFinite(rec.quantity)
          ? rec.quantity
          : 0;
      const unitPrice = isPositiveFinite(rec.currentPrice)
        ? rec.currentPrice
        : isPositiveFinite(rec.spot)
          ? rec.spot
          : isPositiveFinite(rec.avgCost)
            ? rec.avgCost
            : isPositiveFinite(rec.avg_cost)
              ? rec.avg_cost
              : sym === target && isPositiveFinite(fallbackSpot)
                ? fallbackSpot
                : 0;
      const rawValue = isPositiveFinite(rec.marketValue)
        ? rec.marketValue
        : isPositiveFinite(rec.notional)
          ? rec.notional
          : shares * unitPrice;

      if (!(rawValue > 0)) continue;
      const itemIsHk =
        sym.endsWith(".HK") ||
        rec.currencyPrefix === "HK$" ||
        rec.currency === "HKD";
      const usdNormalized = itemIsHk
        ? rawValue / USD_HKD_WEIGHT_APPROX
        : rawValue;

      totalUsdValue += usdNormalized;
      if (sym === target) {
        targetUsdValue += usdNormalized;
      }
    }

    if (explicitWeightPct != null) return explicitWeightPct;
    if (totalUsdValue > 0 && targetUsdValue > 0) {
      return Math.round((targetUsdValue / totalUsdValue) * 1000) / 10;
    }
    return null;
  } catch {
    return null;
  }
}

function StatusIcon({ status }: { status: BuyCheckStatus }) {
  if (status === "pass") {
    return (
      <CheckCircle2
        className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
    );
  }
  if (status === "caution") {
    return (
      <AlertTriangle
        className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
        aria-hidden="true"
      />
    );
  }
  return (
    <ShieldAlert
      className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
      aria-hidden="true"
    />
  );
}

function statusBadgeClasses(status: BuyCheckStatus): string {
  if (status === "pass") {
    return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300";
  }
  if (status === "caution") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-300";
  }
  return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300";
}

function statusBadgeLabel(status: BuyCheckStatus): string {
  if (status === "pass") return "PASS";
  if (status === "caution") return "CAUTION";
  return "FAIL";
}

function verdictBannerClasses(verdict: BuyCheckVerdict): {
  container: string;
  badge: string;
  accentText: string;
} {
  if (verdict === "GO") {
    return {
      container:
        "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]",
      badge:
        "border-emerald-700 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950",
      accentText: "text-emerald-800 dark:text-emerald-200",
    };
  }
  if (verdict === "WAIT_PULLBACK") {
    return {
      container:
        "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-[#241d0c]",
      badge:
        "border-amber-700 bg-amber-600 text-white dark:border-amber-300 dark:bg-amber-400 dark:text-slate-950",
      accentText: "text-amber-900 dark:text-amber-200",
    };
  }
  return {
    container:
      "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-[#2a1219]",
    badge:
      "border-rose-700 bg-rose-600 text-white dark:border-rose-400 dark:bg-rose-500 dark:text-white",
    accentText: "text-rose-900 dark:text-rose-200",
  };
}

/**
 * 1-Click "Should I Buy Right Now?" Anti-FOMO Decision Gate Modal.
 * Solid opaque institutional surface (ZERO glassmorphism, ZERO backdrop-blur).
 */
export function BuyRealityCheckModal({
  open,
  onClose,
  ticker,
  companyName,
  spot,
  sma20,
  sma50,
  stop,
  target,
  consensusSignal,
  evidencePct,
  daysToEarnings,
  macroPosture = null,
  existingHoldingWeightPct,
  initialBudget,
}: BuyRealityCheckModalProps) {
  const isClient = useIsClient();
  const riskProfile = usePersonalRiskProfile();
  const portfolioState = usePortfolioState();
  const normalizedTicker = normalizeTickerSymbol(ticker) || "TICKER";
  const isHk = getHkexBoardLotSize(normalizedTicker) != null;
  const presets = isHk ? HK_BUDGET_PRESETS : US_BUDGET_PRESETS;
  const currencyPrefix: "HK$" | "$" = isHk ? "HK$" : "$";

  const profileBudgetSyncKey = `${riskProfile.usAccountUsd}|${riskProfile.hkAccountHkd}|${riskProfile.customized ? 1 : 0}`;
  const defaultUsBudget = riskProfile.customized
    ? computeProfileDefaultBudget(riskProfile.usAccountUsd, false)
    : DEFAULT_US_BUDGET;
  const defaultHkBudget = riskProfile.customized
    ? computeProfileDefaultBudget(riskProfile.hkAccountHkd, true)
    : DEFAULT_HK_BUDGET;

  const [customBudgets, setCustomBudgets] = React.useState<{
    syncKey: string;
    us?: number;
    hk?: number;
  } | null>(null);
  const [budgetDraft, setBudgetDraft] = React.useState<{
    key: string;
    value: string;
  } | null>(null);
  const [loggedKey, setLoggedKey] = React.useState<string | null>(null);
  const [savedShareCard, setSavedShareCard] = React.useState(false);
  const [savedNote, setSavedNote] = React.useState(false);
  const [copiedVerdict, setCopiedVerdict] = React.useState(false);
  const [hideMoney, setHideMoney] = React.useState(false);
  const [flagsOnly, setFlagsOnly] = React.useState(false);
  const [limitPreset, setLimitPreset] =
    React.useState<PullbackLimitPresetId>("recommended");
  const [customLimitDraft, setCustomLimitDraft] = React.useState<string>("");
  const [prevOpen, setPrevOpen] = React.useState(open);
  const [prevTicker, setPrevTicker] = React.useState(normalizedTicker);

  const closeBtnRef = React.useRef<HTMLButtonElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const shareCardTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const saveNoteTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const copyVerdictTimerRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const mountedRef = React.useRef(true);

  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setBudgetDraft(null);
      setLoggedKey(null);
      setSavedShareCard(false);
      setSavedNote(false);
      setCopiedVerdict(false);
      setHideMoney(false);
      setFlagsOnly(false);
      setLimitPreset("recommended");
      setCustomLimitDraft("");
      if (isPositiveFinite(initialBudget)) {
        setCustomBudgets((prev) => ({
          ...(prev && prev.syncKey === profileBudgetSyncKey
            ? prev
            : { syncKey: profileBudgetSyncKey }),
          ...(isHk ? { hk: initialBudget } : { us: initialBudget }),
        }));
      }
    }
  }

  if (prevTicker !== normalizedTicker) {
    setPrevTicker(normalizedTicker);
    setFlagsOnly(false);
    setLimitPreset("recommended");
    setCustomLimitDraft("");
    setSavedNote(false);
    setCopiedVerdict(false);
  }

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (shareCardTimerRef.current) {
        clearTimeout(shareCardTimerRef.current);
        shareCardTimerRef.current = null;
      }
      if (saveNoteTimerRef.current) {
        clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
      if (copyVerdictTimerRef.current) {
        clearTimeout(copyVerdictTimerRef.current);
        copyVerdictTimerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (!open) {
      if (shareCardTimerRef.current) {
        clearTimeout(shareCardTimerRef.current);
        shareCardTimerRef.current = null;
      }
      if (saveNoteTimerRef.current) {
        clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
      if (copyVerdictTimerRef.current) {
        clearTimeout(copyVerdictTimerRef.current);
        copyVerdictTimerRef.current = null;
      }
    }
  }, [open]);

  const activeCustomBudgets =
    customBudgets != null && customBudgets.syncKey === profileBudgetSyncKey
      ? customBudgets
      : null;
  const activeBudget = isHk
    ? activeCustomBudgets?.hk ??
      (isPositiveFinite(initialBudget) ? initialBudget : defaultHkBudget)
    : activeCustomBudgets?.us ??
      (isPositiveFinite(initialBudget) ? initialBudget : defaultUsBudget);
  const marketKey = isHk ? "HK" : "US";

  const pinnedTickers = usePinnedTickers();
  const pinnedSymbol = normalizePinnedTicker(normalizedTicker);
  const isPinned = Boolean(pinnedSymbol && pinnedTickers.includes(pinnedSymbol));
  const existingTickerNote = useTickerNote(normalizedTicker);

  const allAlerts = useLevelAlerts();
  const tickerAlerts = React.useMemo(
    () =>
      allAlerts.filter(
        (rule) => normalizeTickerSymbol(rule.ticker) === normalizedTicker,
      ),
    [allAlerts, normalizedTicker],
  );

  // Save and restore focus on open/close
  const prevFocusOpenRef = React.useRef(false);
  React.useEffect(() => {
    if (open && !prevFocusOpenRef.current) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    } else if (!open && prevFocusOpenRef.current) {
      const prevEl = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prevEl && typeof prevEl.focus === "function" && prevEl.isConnected) {
        requestAnimationFrame(() => prevEl.focus());
      }
    }
    prevFocusOpenRef.current = open;
  }, [open]);

  // Escape key close + body scroll lock while modal is open
  React.useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, onClose]);

  const resolvedExistingWeightPct = React.useMemo(() => {
    if (
      typeof existingHoldingWeightPct === "number" &&
      Number.isFinite(existingHoldingWeightPct)
    ) {
      return existingHoldingWeightPct;
    }
    if (!open || !isClient) return null;
    if (portfolioState.holdings.length > 0) {
      const targetSym = canonicalPortfolioSymbol(normalizedTicker);
      let totalUsd = 0;
      let targetUsd = 0;
      for (const holding of portfolioState.holdings) {
        const hSym = canonicalPortfolioSymbol(holding.ticker);
        const nativeVal = holding.shares * holding.avgCost;
        if (!(nativeVal > 0)) continue;
        const holdingIsHk =
          holding.currency === "HKD" || hSym.endsWith(".HK");
        const usd = holdingIsHk ? nativeVal / DEFAULT_USD_HKD_FX : nativeVal;
        totalUsd += usd;
        if (hSym === targetSym) targetUsd += usd;
      }
      if (totalUsd > 0 && targetUsd > 0) {
        return round1((targetUsd / totalUsd) * 100);
      }
      return null;
    }
    return readExistingWeightFromStorage(normalizedTicker, spot);
  }, [
    existingHoldingWeightPct,
    open,
    isClient,
    portfolioState.holdings,
    normalizedTicker,
    spot,
  ]);

  const result = React.useMemo(
    () =>
      evaluateBuyRealityCheck({
        ticker: normalizedTicker,
        budget: activeBudget,
        spot,
        sma20,
        sma50,
        stop,
        target,
        consensusSignal,
        evidencePct,
        daysToEarnings,
        macroPosture,
        existingWeightPct: resolvedExistingWeightPct,
      }),
    [
      normalizedTicker,
      activeBudget,
      spot,
      sma20,
      sma50,
      stop,
      target,
      consensusSignal,
      evidencePct,
      daysToEarnings,
      macroPosture,
      resolvedExistingWeightPct,
    ],
  );

  const flaggedCriteria = React.useMemo(
    () => filterBuyCheckCriteria(result.criteria, true),
    [result.criteria],
  );
  const passCount = result.criteria.reduce(
    (count, criterion) => (criterion.status === "pass" ? count + 1 : count),
    0,
  );
  const canFilterFlags = flaggedCriteria.length > 0 && passCount > 0;
  const effectiveFlagsOnly = flagsOnly && canFilterFlags;
  const visibleCriteria = React.useMemo(
    () => filterBuyCheckCriteria(result.criteria, effectiveFlagsOnly),
    [result.criteria, effectiveFlagsOnly],
  );

  const existingEntryAlert = React.useMemo(
    () => tickerAlerts.find((rule) => rule.kind === "entry") ?? null,
    [tickerAlerts],
  );

  const hasPullbackPresetBounds =
    result.spot != null &&
    result.stop != null &&
    result.target != null &&
    result.recommendedLimitPrice != null;

  const limitPresetOptions = React.useMemo(() => {
    if (
      !hasPullbackPresetBounds ||
      result.spot == null ||
      result.stop == null ||
      result.recommendedLimitPrice == null
    ) {
      return [];
    }
    const dip2Price = round2(result.spot * 0.98);
    const dip2Selectable =
      dip2Price > result.stop && dip2Price < result.spot;
    const nearSupportPrice = round2(result.stop * 1.01);
    const nearSupportSelectable =
      nearSupportPrice < result.spot && nearSupportPrice > result.stop;

    return [
      {
        id: "recommended" as const,
        testId: "buy-check-limit-preset-recommended",
        label: "Recommended",
        basis: result.recommendedLimitBasis ?? "Recommended pullback",
        price: result.recommendedLimitPrice,
        selectable: result.recommendedLimitPrice > 0,
        disabledReason: undefined as string | undefined,
      },
      {
        id: "dip_2pct" as const,
        testId: "buy-check-limit-preset-dip-2pct",
        label: "-2% Dip",
        basis: "-2% Dip",
        price: dip2Price,
        selectable: dip2Selectable,
        disabledReason: dip2Selectable
          ? undefined
          : `-2% Dip (${fmtPrice(dip2Price, currencyPrefix)}) must stay above stop (${fmtPrice(result.stop, currencyPrefix)})`,
      },
      {
        id: "near_support" as const,
        testId: "buy-check-limit-preset-near-support",
        label: "Near Support (+1%)",
        basis: "Near Support (+1%)",
        price: nearSupportPrice,
        selectable: nearSupportSelectable,
        disabledReason: nearSupportSelectable
          ? undefined
          : `Near Support (+1%) (${fmtPrice(nearSupportPrice, currencyPrefix)}) must stay below spot (${fmtPrice(result.spot, currencyPrefix)})`,
      },
    ];
  }, [
    hasPullbackPresetBounds,
    result.spot,
    result.stop,
    result.recommendedLimitPrice,
    result.recommendedLimitBasis,
    currencyPrefix,
  ]);

  const parsedCustomLimit = React.useMemo(
    () =>
      parseBuyCheckCustomLimit(customLimitDraft, {
        isHk,
        stopPrice: result.stop,
        spotPrice: result.spot,
      }),
    [customLimitDraft, isHk, result.stop, result.spot],
  );

  const activePresetOption = React.useMemo(() => {
    if (limitPreset === "custom") return null;
    const requested = limitPresetOptions.find(
      (opt) => opt.id === limitPreset && opt.selectable,
    );
    if (requested) return requested;
    return limitPresetOptions[0] ?? null;
  }, [limitPresetOptions, limitPreset]);

  const effectiveLimitPreset: PullbackLimitPresetId =
    limitPreset === "custom" && hasPullbackPresetBounds
      ? "custom"
      : activePresetOption?.id ?? "recommended";

  const hasValidCustomLimit =
    effectiveLimitPreset === "custom" &&
    parsedCustomLimit.valid &&
    parsedCustomLimit.price != null;

  const activeLimitPrice = hasValidCustomLimit
    ? parsedCustomLimit.price
    : effectiveLimitPreset === "custom"
      ? result.recommendedLimitPrice
      : activePresetOption != null
        ? activePresetOption.price
        : result.recommendedLimitPrice;
  const activeLimitBasis = hasValidCustomLimit
    ? "Custom limit"
    : effectiveLimitPreset === "recommended" || effectiveLimitPreset === "custom"
      ? result.recommendedLimitBasis
      : activePresetOption?.basis ?? result.recommendedLimitBasis;

  const activePullbackRr = React.useMemo(() => {
    if (
      effectiveLimitPreset === "recommended" ||
      (effectiveLimitPreset === "custom" && !hasValidCustomLimit)
    ) {
      return result.pullbackRr;
    }
    if (
      activeLimitPrice != null &&
      result.stop != null &&
      result.target != null &&
      activeLimitPrice > result.stop
    ) {
      const rawRr =
        (result.target - activeLimitPrice) / (activeLimitPrice - result.stop);
      return round2(Math.max(0, rawRr));
    }
    return null;
  }, [
    effectiveLimitPreset,
    hasValidCustomLimit,
    result.pullbackRr,
    activeLimitPrice,
    result.stop,
    result.target,
  ]);

  const activePullbackSizing = React.useMemo(() => {
    if (
      effectiveLimitPreset === "recommended" ||
      (effectiveLimitPreset === "custom" && !hasValidCustomLimit)
    ) {
      return {
        shares: result.pullbackShares,
        lots: result.pullbackLots,
        deployedCapital: result.pullbackDeployedCapital,
      };
    }
    if (activeLimitPrice == null || !(activeLimitPrice > 0) || !(activeBudget > 0)) {
      return {
        shares: 0,
        lots: result.isHk ? 0 : null,
        deployedCapital: 0,
      };
    }
    if (result.isHk && result.lotSize != null) {
      const lotCost = round2(activeLimitPrice * result.lotSize);
      const lots =
        lotCost > 0
          ? Math.floor((activeBudget + FLOAT_EPSILON) / lotCost)
          : 0;
      const shares = lots * result.lotSize;
      return {
        shares,
        lots,
        deployedCapital: round2(shares * activeLimitPrice),
      };
    }
    const shares = Math.floor(
      (activeBudget + FLOAT_EPSILON) / activeLimitPrice,
    );
    return {
      shares,
      lots: null,
      deployedCapital: round2(shares * activeLimitPrice),
    };
  }, [
    effectiveLimitPreset,
    hasValidCustomLimit,
    result.pullbackShares,
    result.pullbackLots,
    result.pullbackDeployedCapital,
    result.isHk,
    result.lotSize,
    activeLimitPrice,
    activeBudget,
  ]);

  const activeDeployedCapital =
    activePullbackSizing.deployedCapital > 0
      ? activePullbackSizing.deployedCapital
      : result.deployedCapital > 0
        ? result.deployedCapital
        : activeBudget;

  const brokerFeeProfile = resolveBrokerFeeProfile(riskProfile.preferredBroker);
  const feeBrokerDisplayLabel = `${getBrokerFeeProfileLabel(brokerFeeProfile)} ${isHk ? "HK" : "US"}`;

  const feeEntryPrice =
    activePullbackSizing.shares > 0 &&
    activeLimitPrice != null &&
    activeLimitPrice > 0
      ? activeLimitPrice
      : result.affordableShares > 0 && result.spot != null && result.spot > 0
        ? result.spot
        : null;
  const feeShares =
    activePullbackSizing.shares > 0 &&
    activeLimitPrice != null &&
    activeLimitPrice > 0
      ? activePullbackSizing.shares
      : result.affordableShares > 0 && result.spot != null && result.spot > 0
        ? result.affordableShares
        : 0;

  const feeEstimate = React.useMemo(() => {
    if (feeShares <= 0 || feeEntryPrice == null || !(feeEntryPrice > 0)) {
      return null;
    }
    return computeTradeFeeEstimate({
      market: isHk ? "HKEX" : "US",
      notional: round2(feeShares * feeEntryPrice),
      shares: feeShares,
      broker: brokerFeeProfile,
      sideCount: 2,
    });
  }, [feeShares, feeEntryPrice, isHk, brokerFeeProfile]);

  const portfolioImpact = React.useMemo(
    () =>
      computePreBuyPortfolioImpact({
        ticker: normalizedTicker,
        buyCapitalLocal: activeDeployedCapital,
        isHk,
        portfolioState,
        maxSingleNameCapPct: riskProfile.maxSingleNameCapPct,
      }),
    [
      normalizedTicker,
      activeDeployedCapital,
      isHk,
      portfolioState,
      riskProfile.maxSingleNameCapPct,
    ],
  );

  const currentLogKey = `${normalizedTicker}:${activeBudget}:${activeLimitPrice ?? "spot"}`;
  const isLogged = loggedKey === currentLogKey;

  const trapEntryPrice = activeLimitPrice ?? result.spot;
  const isTrapArmed = Boolean(
    tickerAlerts.length > 0 &&
      (trapEntryPrice == null ||
        (existingEntryAlert != null &&
          Math.abs(existingEntryAlert.price - round2(trapEntryPrice)) < 0.005)),
  );

  function handleTogglePin() {
    if (!pinnedSymbol) return;
    togglePinnedTicker(pinnedSymbol);
    playDeskSound("tick");
  }

  function handleTogglePrivacyMask() {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  function handleToggleFlagsOnly() {
    if (!canFilterFlags) return;
    setFlagsOnly((prev) => !prev);
    playDeskSound("tick");
  }

  function handleAskChatOnFlags() {
    if (flaggedCriteria.length === 0) return;
    const prompt = buildBuyCheckFlagsPrompt({
      ticker: normalizedTicker,
      verdict: result.verdictLabel,
      flaggedCriteria: flaggedCriteria.map((criterion) => ({
        label: criterion.label,
        status: criterion.status,
        metric: criterion.metric,
      })),
    });
    const chatDetail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: normalizedTicker,
      prompt,
    };
    openEvidenceChat(chatDetail);
    playDeskSound("tick");
    onClose();
  }

  function handleLimitPresetClick(nextPreset: PullbackLimitPresetId) {
    if (nextPreset === "custom") {
      if (!hasPullbackPresetBounds) return;
      if (effectiveLimitPreset !== "custom") {
        const seedPrice = activeLimitPrice ?? result.recommendedLimitPrice;
        setCustomLimitDraft(
          seedPrice != null ? formatCustomLimitDraftValue(seedPrice, isHk) : "",
        );
      }
      setLimitPreset("custom");
      playDeskSound("tick");
      return;
    }
    const targetOption = limitPresetOptions.find((opt) => opt.id === nextPreset);
    if (!targetOption || !targetOption.selectable) return;
    setLimitPreset(nextPreset);
    playDeskSound("tick");
  }

  function handleSnapCustomLimitTick() {
    if (!isHk || parsedCustomLimit.snappedPrice == null) return;
    setCustomLimitDraft(
      formatCustomLimitDraftValue(parsedCustomLimit.snappedPrice, true),
    );
    playDeskSound("tick");
  }

  function setBudgetValue(nextAmount: number) {
    const clean =
      Number.isFinite(nextAmount) && nextAmount >= 0
        ? Math.round(nextAmount)
        : 0;
    setCustomBudgets((prev) => ({
      ...(prev && prev.syncKey === profileBudgetSyncKey
        ? prev
        : { syncKey: profileBudgetSyncKey }),
      ...(isHk ? { hk: clean } : { us: clean }),
    }));
  }

  function handlePresetClick(amount: number) {
    setBudgetDraft(null);
    setBudgetValue(amount);
    playDeskSound("tick");
  }

  function handleBudgetInputChange(raw: string) {
    setBudgetDraft({ key: marketKey, value: raw });
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) {
      setBudgetValue(0);
      return;
    }
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      setBudgetValue(parsed);
    }
  }

  function handleArmPullbackTrap() {
    if (isTrapArmed) {
      removeTickerAlerts(normalizedTicker);
      return;
    }
    if (trapEntryPrice == null || !(trapEntryPrice > 0)) return;
    const entryLabel = activeLimitBasis
      ? `Pullback (${activeLimitBasis})`
      : "Pullback Limit";
    const hasStopOrTargetAlert = tickerAlerts.some(
      (rule) => rule.kind === "stop" || rule.kind === "target",
    );
    if (
      !hasStopOrTargetAlert &&
      ((result.stop ?? 0) > 0 || (result.target ?? 0) > 0)
    ) {
      armTickerPlanAlerts({
        ticker: normalizedTicker,
        currencyPrefix: result.currencyPrefix,
        entryPrice: trapEntryPrice,
        entryLabel,
        stopPrice: result.stop ?? 0,
        targetPrice: result.target ?? 0,
        armedSpot: result.spot,
      });
    }
    upsertSingleLevelAlert({
      id: `${normalizedTicker}:entry`,
      ticker: normalizedTicker,
      kind: "entry",
      label: entryLabel,
      price: trapEntryPrice,
      direction: "below",
      currencyPrefix: result.currencyPrefix,
      armedSpot: result.spot,
    });
    playDeskSound("arm");
  }

  function handleLogDisciplinedPlan() {
    const entryPrice = activeLimitPrice ?? result.spot;
    if (entryPrice == null || !(entryPrice > 0)) return;
    const stopPrice =
      result.stop != null && result.stop > 0
        ? result.stop
        : round2(entryPrice * 0.94);
    const shares =
      activePullbackSizing.shares > 0
        ? activePullbackSizing.shares
        : result.affordableShares;
    const lots = result.isHk
      ? activePullbackSizing.shares > 0
        ? activePullbackSizing.lots
        : result.affordableLots
      : null;
    const notional =
      activePullbackSizing.shares > 0
        ? activePullbackSizing.deployedCapital
        : result.deployedCapital;
    const riskPerShare = entryPrice > stopPrice ? entryPrice - stopPrice : 0;
    const riskAmount = round2(shares * riskPerShare);
    const riskPct =
      activeBudget > 0 && riskAmount > 0
        ? round2((riskAmount / activeBudget) * 100)
        : 0;

    addTradeJournalEntry({
      ticker: normalizedTicker,
      currencyPrefix: result.currencyPrefix,
      direction: "LONG",
      stance: consensusSignal,
      entryPrice,
      stopPrice,
      targetPrice: result.target,
      plannedRr: activePullbackRr ?? result.spotRr,
      shares,
      lots,
      lotSize: result.lotSize,
      notional,
      riskAmount,
      riskPct,
      note: `Anti-FOMO Gate (${result.verdictLabel}) · ${activeLimitBasis ?? "Disciplined limit"} @ ${fmtPrice(entryPrice, result.currencyPrefix)}`,
      status: "planned",
    });

    playDeskSound("complete");
    setLoggedKey(currentLogKey);
  }

  async function handleShareCard() {
    playDeskSound("tick");
    const svg = buildBuyCheckShareCardSvg({
      ticker: result.ticker,
      companyName,
      isHk: result.isHk,
      currencyPrefix: result.currencyPrefix,
      verdict: result.verdict,
      verdictLabel: result.verdictLabel,
      summary: result.summary,
      budget: activeBudget,
      spot: result.spot,
      stop: result.stop,
      target: result.target,
      spotRr: result.spotRr,
      recommendedLimitPrice: activeLimitPrice,
      recommendedLimitBasis: activeLimitBasis,
      pullbackRr: activePullbackRr,
      lotSize: result.lotSize,
      minLotCost: result.minLotCost,
      affordableShares: result.affordableShares,
      affordableLots: result.affordableLots,
      deployedCapital: result.deployedCapital,
      remainingBuffer: result.remainingBuffer,
      criteria: result.criteria,
    });
    const filename = shareCardFilename("buy-check", result.ticker);
    const ok = await downloadShareCardPng(svg, filename);
    if (!ok || !mountedRef.current) return;
    setSavedShareCard(true);
    if (shareCardTimerRef.current) clearTimeout(shareCardTimerRef.current);
    shareCardTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedShareCard(false);
      }
      shareCardTimerRef.current = null;
    }, 2000);
  }

  function handleSaveToNote() {
    const snippet = buildBuyCheckNoteSnippet({
      result,
      activeLimitPrice,
      activeLimitBasis,
      activePullbackRr,
      usePullbackLimit:
        effectiveLimitPreset !== "recommended" &&
        (effectiveLimitPreset !== "custom" || hasValidCustomLimit)
          ? true
          : result.verdict !== "GO",
      portfolioImpact,
    });
    const nextNote = mergeBuyCheckNoteSnippet(existingTickerNote?.note, snippet);
    const saved = saveTickerNote(normalizedTicker, nextNote);
    if (!saved) return;
    playDeskSound("complete");
    setSavedNote(true);
    if (saveNoteTimerRef.current) {
      clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedNote(false);
      }
      saveNoteTimerRef.current = null;
    }, 2000);
  }

  async function handleCopyVerdict() {
    const markdown = buildBuyCheckVerdictMarkdown({
      result,
      companyName,
      budget: activeBudget,
      activeLimitPrice,
      activeLimitBasis,
      activePullbackRr,
      portfolioImpact,
      preferredBroker:
        riskProfile.customized && riskProfile.preferredBroker !== "Generic"
          ? riskProfile.preferredBroker
          : null,
      hideMoney,
      feeEstimate,
      feeBrokerLabel: feeBrokerDisplayLabel,
    });
    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }
    if (!copied || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedVerdict(true);
    if (copyVerdictTimerRef.current) {
      clearTimeout(copyVerdictTimerRef.current);
    }
    copyVerdictTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedVerdict(false);
      }
      copyVerdictTimerRef.current = null;
    }, 2000);
  }

  if (!isClient || !open) return null;

  const bannerTone = verdictBannerClasses(result.verdict);
  const inputDisplayValue =
    budgetDraft && budgetDraft.key === marketKey
      ? budgetDraft.value
      : String(activeBudget);

  const canExecutePlan = trapEntryPrice != null && trapEntryPrice > 0;

  return createPortal(
    <div className="al-print-hide print:hidden fixed inset-0 z-[60] flex items-center justify-center overflow-x-hidden p-3 sm:p-4">
      {/* Solid scrim — ZERO backdrop-blur */}
      <button
        type="button"
        aria-label="Close buy reality check backdrop"
        data-testid="buy-reality-check-backdrop"
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-black/55 dark:bg-black/70"
      />

      {/* 100% solid opaque institutional modal dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="buy-reality-check-title"
        data-testid="buy-reality-check-modal"
        className="al-print-hide print:hidden relative z-10 flex max-h-[90vh] w-[calc(100vw-24px)] min-w-0 max-w-[calc(100vw-24px)] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-[var(--al-on-surface)] opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e] sm:w-full sm:max-w-2xl"
        style={{ opacity: 1, isolation: "isolate" }}
      >
        {/* Warm-gold top hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
          }}
        />

        {/* Header */}
        <div className="flex min-w-0 shrink-0 flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-4 pb-3 pt-4 dark:border-slate-700 dark:bg-[#161e2e] sm:flex-nowrap sm:px-5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow">Anti-FOMO Decision Gate</span>
            </div>
            <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h2
                id="buy-reality-check-title"
                className="font-mono text-lg font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-xl"
              >
                {normalizedTicker}
              </h2>
              {companyName ? (
                <span className="min-w-0 truncate text-xs font-medium text-[var(--al-on-surface-muted)] sm:text-sm">
                  {companyName}
                </span>
              ) : null}
              <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)] dark:border-slate-700 dark:bg-[#0f172a]">
                {isHk ? "HKEX · HKD" : "US · USD"}
              </span>
              {result.spot != null ? (
                <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
                  Spot {fmtPrice(result.spot, currencyPrefix)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              data-testid="buy-check-privacy-btn"
              aria-pressed={hideMoney}
              data-hidden={hideMoney ? "true" : "false"}
              onClick={handleTogglePrivacyMask}
              title={
                hideMoney
                  ? "Show personal dollar totals"
                  : "Mask personal dollar totals"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex h-8 min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                hideMoney
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                  : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
              )}
            >
              {hideMoney ? (
                <>
                  <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Show $</span>
                </>
              ) : (
                <>
                  <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Hide $</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="buy-check-pin-btn"
              aria-pressed={isPinned}
              onClick={handleTogglePin}
              title={
                isPinned
                  ? `Unpin ${normalizedTicker} from Pinned Ideas`
                  : `Pin ${normalizedTicker} to Stalk`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex h-8 min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                isPinned
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                  : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
              )}
            >
              <Star
                className={cn("size-3.5 shrink-0", isPinned && "fill-current")}
                fill={isPinned ? "currentColor" : "none"}
                style={isPinned ? { color: "var(--al-gold)" } : undefined}
                aria-hidden="true"
              />
              <span>{isPinned ? "Pinned" : "Pin to Stalk"}</span>
            </button>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close buy reality check"
              data-testid="buy-reality-check-close-btn"
              className="al-print-hide print:hidden inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#0f172a]"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="min-w-0 max-w-full flex-1 space-y-3.5 overflow-y-auto overflow-x-hidden bg-white px-4 py-3.5 dark:bg-[#161e2e] sm:px-5 sm:py-4">
          {/* Verdict Banner */}
          <div
            data-testid="buy-check-verdict"
            data-verdict={result.verdict}
            className={cn(
              "min-w-0 max-w-full space-y-2.5 rounded-xl border p-3.5",
              bannerTone.container,
            )}
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-3 py-1 font-mono text-xs font-extrabold tracking-wide",
                    bannerTone.badge,
                  )}
                >
                  {result.verdictLabel}
                </span>
                {riskProfile.customized &&
                riskProfile.preferredBroker !== "Generic" ? (
                  <span
                    data-testid="buy-check-broker-pill"
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]"
                  >
                    <Building2
                      className="size-3 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span>{`Limit Order · ${riskProfile.preferredBroker}`}</span>
                  </span>
                ) : null}
              </div>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                {`${result.passedCount}/5 pass`}
                {result.cautionCount > 0
                  ? ` · ${result.cautionCount} caution`
                  : ""}
                {result.failCount > 0 ? ` · ${result.failCount} fail` : ""}
              </span>
            </div>

            <p
              className={cn(
                "break-words text-xs font-semibold leading-5 sm:text-[13px]",
                bannerTone.accentText,
              )}
            >
              {formatVerdictSummaryDisplay(result, hideMoney, MONEY_MASK)}
            </p>

            {/* Spot vs Disciplined Pullback Limit Comparison Strip */}
            {result.spot != null && activeLimitPrice != null ? (
              <div
                data-testid="buy-check-pullback-strip"
                className="min-w-0 max-w-full space-y-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-[#0f172a]"
              >
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="text-[var(--al-on-surface-muted)]">
                      Spot {fmtPrice(result.spot, currencyPrefix)}
                    </span>
                    <ArrowRight
                      className="size-3 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span
                      className="font-bold"
                      style={{ color: "var(--al-gold)" }}
                    >
                      Limit{" "}
                      <AnimatedNumber
                        value={activeLimitPrice}
                        format={(val) => fmtPrice(val, currencyPrefix)}
                        testId="buy-check-active-limit-price"
                      />
                    </span>
                  </div>
                  {result.stop != null && result.target != null ? (
                    <span className="text-[11px] text-[var(--al-on-surface-muted)]">
                      {`Stop ${fmtPrice(result.stop, currencyPrefix)} · Target ${fmtPrice(result.target, currencyPrefix)}`}
                    </span>
                  ) : null}
                </div>

                <div
                  data-testid="buy-check-rr-upgrade-copy"
                  className="break-words text-[11px] font-semibold tabular-nums leading-snug text-[var(--al-on-surface)]"
                >
                  {result.spotRr != null &&
                  activePullbackRr != null &&
                  activePullbackRr > result.spotRr ? (
                    <>
                      {"Waiting for "}
                      <AnimatedNumber
                        value={activeLimitPrice}
                        format={(val) => fmtPrice(val, currencyPrefix)}
                      />
                      {` upgrades R:R from ${result.spotRr.toFixed(1)}:1 → `}
                      <AnimatedNumber
                        value={activePullbackRr}
                        format={(val) => `${val.toFixed(1)}:1`}
                        testId="buy-check-pullback-rr"
                        className="font-mono font-bold"
                        style={{ color: "var(--al-gold)" }}
                      />
                    </>
                  ) : activePullbackRr != null ? (
                    <>
                      {"Pullback limit "}
                      <AnimatedNumber
                        value={activeLimitPrice}
                        format={(val) => fmtPrice(val, currencyPrefix)}
                      />
                      {" holds "}
                      <AnimatedNumber
                        value={activePullbackRr}
                        format={(val) => `${val.toFixed(1)}:1`}
                        testId="buy-check-pullback-rr"
                        className="font-mono font-bold"
                        style={{ color: "var(--al-gold)" }}
                      />
                      {" R:R"}
                    </>
                  ) : (
                    `Disciplined limit anchor: ${fmtPrice(activeLimitPrice, currencyPrefix)} (${activeLimitBasis ?? "pullback"})`
                  )}
                </div>

                {limitPresetOptions.length > 0 ? (
                  <div
                    data-testid="buy-check-limit-presets"
                    role="group"
                    aria-label="Pullback limit price presets"
                    className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2 dark:border-slate-700"
                  >
                    <span className="al-eyebrow mr-0.5 shrink-0 text-[9px]">
                      Anchor
                    </span>
                    {limitPresetOptions.map((option) => {
                      const selected = effectiveLimitPreset === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          data-testid={option.testId}
                          aria-pressed={selected}
                          disabled={!option.selectable}
                          title={
                            option.disabledReason ??
                            `Test ${option.label} limit entry at ${fmtPrice(option.price, currencyPrefix)}`
                          }
                          onClick={() => handleLimitPresetClick(option.id)}
                          className={cn(
                            "inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:cursor-not-allowed disabled:opacity-45",
                            selected
                              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                              : "border-slate-200 bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:border-slate-700 dark:bg-[#161e2e]",
                          )}
                        >
                          <span className="whitespace-nowrap">{option.label}</span>
                          <span className="whitespace-nowrap font-mono text-[10px] tabular-nums opacity-80">
                            {fmtPrice(option.price, currencyPrefix)}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      data-testid="buy-check-limit-preset-custom"
                      aria-pressed={effectiveLimitPreset === "custom"}
                      title={
                        hasValidCustomLimit && parsedCustomLimit.price != null
                          ? `Test custom limit entry at ${fmtPrice(parsedCustomLimit.price, currencyPrefix)}`
                          : "Test a custom pullback limit price"
                      }
                      onClick={() => handleLimitPresetClick("custom")}
                      className={cn(
                        "inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        effectiveLimitPreset === "custom"
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-slate-200 bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:border-slate-700 dark:bg-[#161e2e]",
                      )}
                    >
                      <span className="whitespace-nowrap">Custom</span>
                      {hasValidCustomLimit && parsedCustomLimit.price != null ? (
                        <span className="whitespace-nowrap font-mono text-[10px] tabular-nums opacity-80">
                          {fmtPrice(parsedCustomLimit.price, currencyPrefix)}
                        </span>
                      ) : null}
                    </button>
                  </div>
                ) : null}

                {limitPresetOptions.length > 0 &&
                effectiveLimitPreset === "custom" ? (
                  <div
                    data-testid="buy-check-custom-limit-row"
                    className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2 border-t border-slate-200 pt-2 dark:border-slate-700"
                  >
                    <label
                      htmlFor="buy-check-custom-limit-input"
                      className="al-eyebrow shrink-0 text-[9px]"
                    >
                      Custom Limit
                    </label>
                    <div className="relative flex min-w-0 items-center">
                      <span
                        data-testid="buy-check-custom-limit-currency"
                        className="pointer-events-none absolute left-2 font-mono text-[11px] font-bold text-[var(--al-on-surface-muted)]"
                      >
                        {currencyPrefix}
                      </span>
                      <input
                        id="buy-check-custom-limit-input"
                        data-testid="buy-check-custom-limit-input"
                        type="text"
                        inputMode="decimal"
                        value={customLimitDraft}
                        onChange={(event) =>
                          setCustomLimitDraft(event.target.value)
                        }
                        placeholder={
                          result.recommendedLimitPrice != null
                            ? result.recommendedLimitPrice.toFixed(2)
                            : "0.00"
                        }
                        aria-label="Custom limit price"
                        aria-invalid={parsedCustomLimit.error != null}
                        className={cn(
                          "h-7 w-28 min-w-0 max-w-full rounded-lg border bg-white pr-2 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)] outline-none transition-colors focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)] dark:bg-[#0f172a]",
                          isHk ? "pl-9" : "pl-5",
                          parsedCustomLimit.error != null
                            ? "border-rose-500 dark:border-rose-400"
                            : "border-slate-200 dark:border-slate-700",
                        )}
                      />
                    </div>

                    {isHk &&
                    parsedCustomLimit.needsTickSnap &&
                    parsedCustomLimit.snappedPrice != null ? (
                      <button
                        type="button"
                        data-testid="buy-check-custom-snap-tick-btn"
                        onClick={handleSnapCustomLimitTick}
                        title={`Snap to official HKEX Rule 501 spread tick (${formatHkexCustomPrice(parsedCustomLimit.snappedPrice)})`}
                        className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2d240f]"
                      >
                        <span className="whitespace-nowrap">
                          {`Snap ${formatHkexCustomPrice(parsedCustomLimit.snappedPrice)}`}
                        </span>
                      </button>
                    ) : null}

                    {parsedCustomLimit.error != null ? (
                      <p
                        data-testid="buy-check-custom-limit-error"
                        role="alert"
                        className="min-w-0 max-w-full basis-full break-words text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                      >
                        {parsedCustomLimit.error}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Interactive Budget Controls */}
          <div className="min-w-0 max-w-full space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="buy-check-budget-input"
                className="al-eyebrow text-[10px]"
              >
                Intended Ticket Budget ({isHk ? "HKD" : "USD"})
              </label>
              {result.lotSize != null ? (
                <span
                  data-testid="buy-check-min-lot-summary"
                  className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
                >
                  {`1 lot = ${result.lotSize.toLocaleString("en-US")} sh`}
                  {result.minLotCost != null
                    ? ` (${hideMoney ? MONEY_MASK : fmtCash(result.minLotCost, "HK$")})`
                    : ""}
                </span>
              ) : null}
            </div>

            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
              <div
                role="group"
                aria-label="Budget presets"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                {presets.map((preset) => {
                  const selected = activeBudget === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      data-testid={`buy-check-preset-${preset.value}`}
                      aria-pressed={selected}
                      onClick={() => handlePresetClick(preset.value)}
                      className={cn(
                        "min-w-0 max-w-full cursor-pointer rounded-full border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        selected
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-slate-200 bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:border-slate-700 dark:bg-[#161e2e]",
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative flex min-w-0 flex-1 items-center sm:max-w-[165px] sm:ml-auto">
                {!hideMoney ? (
                  <span className="pointer-events-none absolute left-2.5 font-mono text-xs font-bold text-[var(--al-on-surface-muted)]">
                    {currencyPrefix}
                  </span>
                ) : null}
                <input
                  id="buy-check-budget-input"
                  data-testid="buy-check-budget-input"
                  type={hideMoney ? "text" : "number"}
                  min={hideMoney ? undefined : 0}
                  step={hideMoney ? undefined : isHk ? 1000 : 100}
                  readOnly={hideMoney}
                  value={hideMoney ? MONEY_MASK : inputDisplayValue}
                  onChange={(event) => {
                    if (!hideMoney) {
                      handleBudgetInputChange(event.target.value);
                    }
                  }}
                  onBlur={() => setBudgetDraft(null)}
                  aria-label="Custom ticket budget"
                  className={cn(
                    "h-8 w-full min-w-0 rounded-lg border border-slate-200 bg-white pr-2.5 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)] outline-none focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#161e2e]",
                    hideMoney
                      ? "pl-2.5 text-[var(--al-on-surface-muted)]"
                      : isHk
                        ? "pl-10"
                        : "pl-6",
                  )}
                />
              </div>
            </div>

            {/* Live Broker Fee Reality Preview Strip */}
            {feeEstimate != null ? (
              <div
                data-testid="buy-check-fee-reality"
                data-market={isHk ? "HKEX" : "US"}
                data-broker={brokerFeeProfile}
                className="flex min-w-0 max-w-full flex-col gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-[#161e2e]"
              >
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <Receipt
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span className="al-eyebrow text-[10px]">
                      Broker Fee Reality
                    </span>
                    <span
                      data-testid="buy-check-fee-broker"
                      className="inline-flex shrink-0 items-center rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]"
                    >
                      {feeBrokerDisplayLabel}
                    </span>
                  </div>

                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-xs tabular-nums">
                    <span className="text-[11px] text-[var(--al-on-surface-muted)]">
                      Round-trip est.
                    </span>
                    <span
                      data-testid="buy-check-fee-amount"
                      className="font-bold text-[var(--al-on-surface)]"
                    >
                      {hideMoney
                        ? MONEY_MASK
                        : fmtPrice(feeEstimate.roundTripCost, currencyPrefix)}
                    </span>
                    <span
                      data-testid="buy-check-fee-drag-pct"
                      className="inline-flex shrink-0 items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    >
                      {`${feeEstimate.roundTripPct.toFixed(2)}% drag`}
                    </span>
                  </div>
                </div>

                <div className="min-w-0 break-words text-[11px] leading-snug text-[var(--al-on-surface-muted)]">
                  {isHk ? (
                    <>
                      <span>
                        {`incl. 0.10% HKEX Stamp Duty (${hideMoney ? MONEY_MASK : `${fmtCash(feeEstimate.stampDutyOneWay, "HK$")}/side`}) + SFC/HKEX/CCASS levies`}
                      </span>
                      <span className="font-mono tabular-nums">
                        {` · ${feeShares.toLocaleString("en-US")} sh`}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>2-way broker commission + regulatory fees</span>
                      <span className="font-mono tabular-nums">
                        {` · ${feeShares.toLocaleString("en-US")} sh`}
                      </span>
                    </>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {/* Your Book Impact — Live Pre-Buy Portfolio Guard Strip */}
          {portfolioImpact != null ? (
            <section
              data-testid="buy-check-portfolio-impact"
              aria-label="Your Book Impact"
              className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Briefcase
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span className="al-eyebrow text-[10px]">
                    Your Book Impact
                  </span>
                  <span
                    data-testid="buy-check-impact-ticket"
                    className="font-mono text-[10px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
                  >
                    {`· ${hideMoney ? MONEY_MASK : fmtCash(portfolioImpact.buyCapitalLocal, currencyPrefix)} ticket`}
                  </span>
                </div>

                <Link
                  href="/portfolio"
                  data-testid="buy-check-portfolio-link"
                  onClick={onClose}
                  className="al-print-hide print:hidden inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--al-outline)] bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e]"
                >
                  <span>Portfolio →</span>
                </Link>
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
                {/* Tile 1: Position Weight */}
                <div
                  data-testid="buy-check-impact-weight"
                  data-warning={
                    portfolioImpact.exceedsSingleNameCap ? "true" : "false"
                  }
                  className={cn(
                    "flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border bg-white p-2.5 dark:bg-[#161e2e]",
                    portfolioImpact.exceedsSingleNameCap
                      ? "border-amber-300 dark:border-amber-800"
                      : "border-slate-200 dark:border-slate-700",
                  )}
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                      Position Weight
                    </span>
                    {portfolioImpact.exceedsSingleNameCap ? (
                      <span
                        data-testid="buy-check-impact-cap-warning"
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none text-amber-800 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-300"
                      >
                        <AlertTriangle
                          className="size-2.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{`> ${portfolioImpact.maxSingleNameCapPct}% cap`}</span>
                      </span>
                    ) : null}
                  </div>

                  <div className="min-w-0 break-words font-mono text-xs font-bold tabular-nums leading-snug text-[var(--al-on-surface)]">
                    {portfolioImpact.isOwned ? (
                      <>
                        <span>
                          {`In Book · ${portfolioImpact.existingShares.toLocaleString("en-US")} sh `}
                        </span>
                        <span>
                          {`(${portfolioImpact.currentWeightPct.toFixed(1)}% → `}
                          <AnimatedNumber
                            value={portfolioImpact.postWeightPct}
                            durationMs={160}
                            format={(val) => `${val.toFixed(1)}%`}
                            testId="buy-check-impact-post-weight"
                          />
                          {")"}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>{"New → "}</span>
                        <AnimatedNumber
                          value={portfolioImpact.postWeightPct}
                          durationMs={160}
                          format={(val) => `${val.toFixed(1)}%`}
                          testId="buy-check-impact-post-weight"
                        />
                      </>
                    )}
                  </div>

                  <div className="text-[10px] leading-tight text-[var(--al-on-surface-muted)]">
                    {portfolioImpact.exceedsSingleNameCap
                      ? `Exceeds ${portfolioImpact.maxSingleNameCapPct}% single-name cap`
                      : `Within ${portfolioImpact.maxSingleNameCapPct}% single-name cap`}
                  </div>
                </div>

                {/* Tile 2: Sector / Tech Beta */}
                <div
                  data-testid="buy-check-impact-sector"
                  data-warning={
                    portfolioImpact.elevatesTechClusterWarning
                      ? "true"
                      : "false"
                  }
                  className={cn(
                    "flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border bg-white p-2.5 dark:bg-[#161e2e]",
                    portfolioImpact.elevatesTechClusterWarning
                      ? "border-amber-300 dark:border-amber-800"
                      : "border-slate-200 dark:border-slate-700",
                  )}
                >
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                      Sector / Tech Beta
                    </span>
                    {portfolioImpact.elevatesTechClusterWarning ? (
                      <span
                        data-testid="buy-check-impact-tech-warning"
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none text-amber-800 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-300"
                      >
                        <AlertTriangle
                          className="size-2.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{`>${TECH_CLUSTER_CONCENTRATION_PCT}% cluster`}</span>
                      </span>
                    ) : null}
                  </div>

                  <div className="min-w-0 break-words font-mono text-xs font-bold tabular-nums leading-snug text-[var(--al-on-surface)]">
                    {`Tech/AI ${portfolioImpact.currentTechClusterPct.toFixed(1)}% → `}
                    <AnimatedNumber
                      value={portfolioImpact.postTechClusterPct}
                      durationMs={160}
                      format={(val) => `${val.toFixed(1)}%`}
                      testId="buy-check-impact-post-tech"
                    />
                  </div>

                  <div className="min-w-0 break-words text-[10px] leading-tight text-[var(--al-on-surface-muted)]">
                    {portfolioImpact.sectorLabel}
                  </div>
                </div>

                {/* Tile 3: Idle Cash Coverage */}
                <div
                  data-testid="buy-check-impact-cash"
                  data-status={
                    portfolioImpact.cashCovered ? "covered" : "shortfall"
                  }
                  className={cn(
                    "flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border bg-white p-2.5 dark:bg-[#161e2e]",
                    portfolioImpact.cashCovered
                      ? "border-emerald-300 dark:border-emerald-800"
                      : "border-amber-300 dark:border-amber-800",
                  )}
                >
                  <div className="flex min-w-0 items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                      Idle Cash ({isHk ? "HKD" : "USD"})
                    </span>
                  </div>

                  <div
                    data-testid="buy-check-impact-cash-status"
                    className={cn(
                      "inline-flex min-w-0 flex-wrap items-center gap-1 font-mono text-xs font-bold tabular-nums leading-snug",
                      portfolioImpact.cashCovered
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-amber-800 dark:text-amber-300",
                    )}
                  >
                    {portfolioImpact.cashCovered ? (
                      <>
                        <CheckCircle2
                          className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <span>
                          {`Covered (${hideMoney ? MONEY_MASK : fmtCash(portfolioImpact.idleCashLocal, currencyPrefix)})`}
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle
                          className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                          aria-hidden="true"
                        />
                        <span>
                          {`Shortfall ${hideMoney ? MONEY_MASK : fmtCash(portfolioImpact.cashShortfallLocal, currencyPrefix)}`}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="min-w-0 break-words font-mono text-[10px] tabular-nums leading-tight text-[var(--al-on-surface-muted)]">
                    {portfolioImpact.cashCovered
                      ? `Covered by idle cash · ${hideMoney ? MONEY_MASK : fmtCash(Math.max(0, round2(portfolioImpact.idleCashLocal - portfolioImpact.buyCapitalLocal)), currencyPrefix)} left`
                      : `Idle ${hideMoney ? MONEY_MASK : fmtCash(portfolioImpact.idleCashLocal, currencyPrefix)} vs ${hideMoney ? MONEY_MASK : fmtCash(portfolioImpact.buyCapitalLocal, currencyPrefix)} ticket`}
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {/* 5-Row Responsive Institutional Checklist Grid */}
          <div
            data-testid="buy-check-criteria"
            className="min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#161e2e]"
          >
            <div
              data-testid="buy-check-criteria-toolbar"
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b border-[var(--al-outline)] bg-slate-50 px-3 py-2 dark:bg-[#0f172a]"
            >
              <span
                data-testid="buy-check-criteria-summary"
                className="min-w-0 font-mono text-[10px] font-bold uppercase tracking-wider tabular-nums text-[var(--al-on-surface-muted)]"
              >
                {effectiveFlagsOnly
                  ? `Showing ${visibleCriteria.length} flagged of ${result.criteria.length}`
                  : `${result.criteria.length} Gate Checks`}
              </span>
              {canFilterFlags ? (
                <button
                  type="button"
                  data-testid="buy-check-flags-only-btn"
                  aria-pressed={effectiveFlagsOnly}
                  data-active={effectiveFlagsOnly ? "true" : "false"}
                  onClick={handleToggleFlagsOnly}
                  className={cn(
                    "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    effectiveFlagsOnly
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-slate-300 bg-white text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:border-slate-600 dark:bg-[#161e2e] dark:text-slate-200",
                  )}
                >
                  <span>{`Flags Only (${flaggedCriteria.length})`}</span>
                </button>
              ) : null}
            </div>
            <div
              aria-hidden="true"
              className="hidden border-b border-[var(--al-outline)] bg-slate-50 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)] dark:bg-[#0f172a] sm:grid sm:grid-cols-[175px_minmax(0,1fr)_auto] sm:items-center sm:gap-3"
            >
              <span>Check</span>
              <span>Reading &amp; Gate Signal</span>
              <span className="text-right">Status</span>
            </div>
            <div
              role="list"
              aria-label="Anti-FOMO decision criteria"
              className="divide-y divide-[var(--al-outline)]/75"
            >
              {visibleCriteria.map((criterion) => (
                <div
                  key={criterion.id}
                  role="listitem"
                  data-testid={`buy-check-row-${criterion.id}`}
                  data-status={criterion.status}
                  className="grid min-w-0 grid-cols-1 gap-1 bg-white px-3 py-2.5 text-xs dark:bg-[#161e2e] sm:grid-cols-[175px_minmax(0,1fr)_auto] sm:items-center sm:gap-3"
                >
                  <div className="flex min-w-0 items-center justify-between gap-2 sm:contents">
                    <div className="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--al-on-surface)] sm:order-1">
                      <StatusIcon status={criterion.status} />
                      <span
                        data-testid={`buy-check-label-${criterion.id}`}
                        className="leading-snug"
                      >
                        {criterion.label}
                      </span>
                    </div>
                    <div className="shrink-0 sm:order-3 sm:flex sm:justify-end">
                      <span
                        data-testid={`buy-check-status-${criterion.id}`}
                        className={cn(
                          "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-extrabold leading-none tracking-wider",
                          statusBadgeClasses(criterion.status),
                        )}
                      >
                        {statusBadgeLabel(criterion.status)}
                      </span>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:order-2">
                    <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
                      {criterion.metric}
                    </span>
                    <span className="min-w-0 break-words text-[11px] tabular-nums leading-4 text-[var(--al-on-surface-muted)]">
                      {formatCriterionDetail(
                        criterion,
                        result,
                        hideMoney,
                        MONEY_MASK,
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div className="shrink-0 space-y-2 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-[#0f172a] sm:px-5">
          <div
            data-testid="buy-check-footer-actions"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            <button
              type="button"
              data-testid="buy-check-arm-trap-btn"
              data-armed={isTrapArmed ? "true" : "false"}
              aria-pressed={isTrapArmed}
              disabled={!canExecutePlan && !isTrapArmed}
              onClick={handleArmPullbackTrap}
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1",
                isTrapArmed
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                  : "border-[var(--al-gold)] bg-white text-[var(--al-on-surface)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#161e2e] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              )}
            >
              {isTrapArmed ? (
                <>
                  <BellRing className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{`✓ Trap Armed (${tickerAlerts.length})`}</span>
                </>
              ) : (
                <>
                  <Bell
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Set Pullback Alert</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="buy-check-log-plan-btn"
              data-logged={isLogged ? "true" : "false"}
              disabled={!canExecutePlan}
              onClick={handleLogDisciplinedPlan}
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-1",
                isLogged
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                  : "border-slate-300 bg-white text-[var(--al-on-surface)] hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-600 dark:bg-[#161e2e] dark:hover:text-emerald-300",
              )}
            >
              {isLogged ? (
                <span>✓ Logged</span>
              ) : (
                <>
                  <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Log Plan</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="buy-check-share-card-btn"
              onClick={() => void handleShareCard()}
              title="Download 1200×630 PNG share card"
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:flex-1",
                savedShareCard
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                  : "border-slate-300 bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] dark:border-slate-600 dark:bg-[#161e2e]",
              )}
            >
              {savedShareCard ? (
                <span>✓ Saved PNG</span>
              ) : (
                <>
                  <ImageDown
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Share Card</span>
                </>
              )}
            </button>
          </div>

          <div
            data-testid="buy-check-utility-actions"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            <button
              type="button"
              data-testid="buy-check-save-note-btn"
              data-saved={savedNote ? "true" : "false"}
              onClick={handleSaveToNote}
              title={
                existingTickerNote
                  ? `Update ${normalizedTicker} note with verdict`
                  : `Save verdict to ${normalizedTicker} note`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:flex-1",
                savedNote
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                  : "border-slate-300 bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] dark:border-slate-600 dark:bg-[#161e2e]",
              )}
            >
              {savedNote ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Saved to Note</span>
                </>
              ) : (
                <>
                  <StickyNote
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Save to Note</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="buy-check-copy-btn"
              data-copied={copiedVerdict ? "true" : "false"}
              onClick={() => void handleCopyVerdict()}
              title="Copy Buy Check verdict Markdown"
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:flex-1",
                copiedVerdict
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                  : "border-slate-300 bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] dark:border-slate-600 dark:bg-[#161e2e]",
              )}
            >
              {copiedVerdict ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied Verdict</span>
                </>
              ) : (
                <>
                  <Copy
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Copy Verdict</span>
                </>
              )}
            </button>
            {flaggedCriteria.length > 0 ? (
              <button
                type="button"
                data-testid="buy-check-ask-flags-btn"
                onClick={handleAskChatOnFlags}
                title={`Ask Evidence Chat about ${normalizedTicker} flags`}
                className="al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-auto cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-600 dark:bg-[#161e2e] sm:flex-1"
              >
                <MessageSquareText
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>
                  {`Ask Chat (${flaggedCriteria.length} ${flaggedCriteria.length === 1 ? "Flag" : "Flags"})`}
                </span>
              </button>
            ) : null}
          </div>
          <p
            data-testid="buy-check-disclaimer"
            className="text-center text-[10px] leading-4 text-[var(--al-on-surface-muted)]"
          >
            Math-only discipline gate — not financial advice.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
