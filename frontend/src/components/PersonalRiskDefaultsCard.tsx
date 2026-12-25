"use client";

import { useEffect, useRef, useState } from "react";
import {
  Building2,
  Calculator,
  Check,
  Copy,
  Eye,
  EyeOff,
  Layers,
  PieChart,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
} from "lucide-react";

import { playDeskSound, type DeskSoundCue } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  PREFERRED_BROKERS,
  RISK_PROFILE_BOUNDS,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
  usePersonalRiskProfile,
  type PersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

export type DeskRiskPersonaId = "conservative" | "balanced" | "active";

export interface DeskRiskPersona {
  id: DeskRiskPersonaId;
  label: string;
  defaultRiskPct: number;
  maxSingleNameCapPct: number;
  summary: string;
}

export const DESK_RISK_PERSONAS: readonly DeskRiskPersona[] = [
  {
    id: "conservative",
    label: "Office-Worker Conservative",
    defaultRiskPct: 0.5,
    maxSingleNameCapPct: 20,
    summary: "0.5% risk · 20% cap",
  },
  {
    id: "balanced",
    label: "Balanced HK/US Swing",
    defaultRiskPct: 1.0,
    maxSingleNameCapPct: 30,
    summary: "1.0% risk · 30% cap",
  },
  {
    id: "active",
    label: "Active Conviction",
    defaultRiskPct: 1.5,
    maxSingleNameCapPct: 35,
    summary: "1.5% risk · 35% cap",
  },
] as const;

export const SIZING_STOP_WIDTHS = [5, 8, 10] as const;
export type SizingStopWidthPct = (typeof SIZING_STOP_WIDTHS)[number];

export const CUSTOM_STOP_QUICK_PRESETS = [4, 6, 12, 15] as const;
export type CustomStopQuickPreset = (typeof CUSTOM_STOP_QUICK_PRESETS)[number];

export interface SingleStopSizingResult {
  stopPct: number;
  rawPositionSize: number;
  cappedPositionSize: number;
  isCapClamped: boolean;
  allocationPct: number;
}

export const DRAWDOWN_LOSS_STREAKS = [3, 5, 10] as const;
export type DrawdownLossStreak = (typeof DRAWDOWN_LOSS_STREAKS)[number];
export type DrawdownSurvivalTier = "resilient" | "balanced" | "elevated";

export const RECOVERY_REWARD_OPTIONS = [1, 1.5, 2] as const;
export type RecoveryRewardMultiple = (typeof RECOVERY_REWARD_OPTIONS)[number];

export interface RecoveryWinsInput {
  remainingPct: number;
  riskPct: number;
  rewardR: number;
}

/**
 * Pure compounded breakeven recovery trade counter: given remaining equity %
 * after a losing streak, returns the exact integer count of consecutive
 * `+rewardR × riskPct` wins required to reach >= 100% equity.
 * Returns `0` when already at >= 100% equity or when any input is invalid.
 */
export function computeRecoveryWinsNeeded({
  remainingPct,
  riskPct,
  rewardR,
}: RecoveryWinsInput): number {
  if (
    !Number.isFinite(remainingPct) ||
    remainingPct <= 0 ||
    remainingPct >= 100
  ) {
    return 0;
  }
  if (!Number.isFinite(riskPct) || riskPct <= 0) return 0;
  if (!Number.isFinite(rewardR) || rewardR <= 0) return 0;

  const gainFraction = (riskPct * rewardR) / 100;
  if (!Number.isFinite(gainFraction) || gainFraction <= 0) return 0;

  const exactWins = Math.log(100 / remainingPct) / Math.log(1 + gainFraction);
  if (!Number.isFinite(exactWins) || exactWins <= 0) return 0;
  return Math.max(1, Math.ceil(exactWins - 1e-9));
}

export interface DrawdownSurvivalStep {
  streak: DrawdownLossStreak;
  remainingPct: number;
  drawdownPct: number;
  reboundNeededPct: number;
}

export interface DrawdownSurvivalResult {
  riskPct: number;
  steps: DrawdownSurvivalStep[];
  tier: DrawdownSurvivalTier;
  tierLabel: string;
}

export interface BuildRiskRulesMarkdownOptions {
  hideMoney?: boolean;
}

const MASKED_MONEY = "••••";
const MARKDOWN_HIDDEN_MONEY = "[Hidden]";

const DRAWDOWN_TIER_LABELS: Record<DrawdownSurvivalTier, string> = {
  resilient: "Sleep-Well Resilient",
  balanced: "Balanced Drawdown",
  elevated: "Elevated Swing",
};

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/**
 * Pure compounded consecutive-loss drawdown survival calculator across
 * 3, 5, and 10 consecutive -1R stop-outs.
 */
export function computeDrawdownSurvival(
  riskPct: number,
): DrawdownSurvivalResult {
  const safeRisk = Math.min(100, sanitizePositiveNumber(riskPct));
  const steps: DrawdownSurvivalStep[] = DRAWDOWN_LOSS_STREAKS.map((streak) => {
    const remainingPct = round1(Math.pow(1 - safeRisk / 100, streak) * 100);
    const drawdownPct = round1(100 - remainingPct);
    const reboundNeededPct =
      remainingPct > 0 ? round1((100 / remainingPct - 1) * 100) : 0;

    return {
      streak,
      remainingPct,
      drawdownPct,
      reboundNeededPct,
    };
  });

  const tenLossDrawdown = steps[steps.length - 1]?.drawdownPct ?? 0;
  const tier: DrawdownSurvivalTier =
    tenLossDrawdown <= 10
      ? "resilient"
      : tenLossDrawdown <= 15
        ? "balanced"
        : "elevated";

  return {
    riskPct: safeRisk,
    steps,
    tier,
    tierLabel: DRAWDOWN_TIER_LABELS[tier],
  };
}

export interface SizingCheatSheetInput {
  accountSize: number;
  riskPct: number;
  maxSingleNameCapPct: number;
}

export interface SizingCheatSheetRow {
  stopPct: SizingStopWidthPct;
  rawPositionSize: number;
  cappedPositionSize: number;
  isCapClamped: boolean;
  allocationPct: number;
}

export interface SizingCheatSheetResult {
  accountSize: number;
  riskPct: number;
  maxSingleNameCapPct: number;
  maxRiskAmount: number;
  maxPositionCapAmount: number;
  rows: SizingCheatSheetRow[];
}

export interface HkexBenchmarkLotSpec {
  ticker: string;
  name: string;
  boardLot: number;
  refPriceHkd: number;
}

export const HKEX_BENCHMARK_LOT_SPECS: readonly HkexBenchmarkLotSpec[] = [
  {
    ticker: "0700.HK",
    name: "Tencent 騰訊",
    boardLot: 100,
    refPriceHkd: 420,
  },
  {
    ticker: "9988.HK",
    name: "Alibaba 阿里巴巴",
    boardLot: 100,
    refPriceHkd: 90,
  },
  {
    ticker: "1299.HK",
    name: "AIA 友邦",
    boardLot: 200,
    refPriceHkd: 58,
  },
  {
    ticker: "0005.HK",
    name: "HSBC 滙豐",
    boardLot: 400,
    refPriceHkd: 72,
  },
] as const;

export interface HkexLotAffordabilityInput {
  hkAccountHkd: number;
  maxSingleNameCapPct: number;
}

export interface HkexLotAffordabilityRow {
  ticker: string;
  name: string;
  boardLot: number;
  refPriceHkd: number;
  oneLotCostHkd: number;
  maxCapHkd: number;
  oneLotWeightPct: number;
  maxLotsWithinCap: number;
  fitsWithinCap: boolean;
}

/**
 * Pure HKEX board-lot entry affordability helper across 4 flagship blue-chip
 * reference benchmarks using official HKEX board-lot sizes.
 */
export function computeHkexLotAffordability({
  hkAccountHkd,
  maxSingleNameCapPct,
}: HkexLotAffordabilityInput): HkexLotAffordabilityRow[] {
  const safeAccount = sanitizePositiveNumber(hkAccountHkd);
  const safeCapPct = sanitizePositiveNumber(maxSingleNameCapPct);
  const maxCapHkd = (safeAccount * safeCapPct) / 100;

  return HKEX_BENCHMARK_LOT_SPECS.map((spec) => {
    const oneLotCostHkd = spec.boardLot * spec.refPriceHkd;
    const oneLotWeightPct =
      safeAccount > 0 ? round1((oneLotCostHkd / safeAccount) * 100) : 0;
    const maxLotsWithinCap =
      maxCapHkd > 0 && oneLotCostHkd > 0
        ? Math.floor((maxCapHkd + 1e-9) / oneLotCostHkd)
        : 0;
    const fitsWithinCap = maxLotsWithinCap >= 1;

    return {
      ticker: spec.ticker,
      name: spec.name,
      boardLot: spec.boardLot,
      refPriceHkd: spec.refPriceHkd,
      oneLotCostHkd,
      maxCapHkd,
      oneLotWeightPct,
      maxLotsWithinCap,
      fitsWithinCap,
    };
  });
}

export type HkexLotFitFilter = "all" | "fits" | "over";

/**
 * Pure non-mutating filter over HKEX board-lot rows by cap-fit verdict.
 */
export function filterHkexLotRows<T extends { fitsWithinCap: boolean }>(
  rows: readonly T[],
  filter: HkexLotFitFilter,
): T[] {
  if (filter === "fits") {
    return rows.filter((row) => row.fitsWithinCap === true);
  }
  if (filter === "over") {
    return rows.filter((row) => row.fitsWithinCap === false);
  }
  return rows.slice();
}

/**
 * Pure minimum HKEX account size calculator: finds the largest 1-lot cost
 * across `lotRows` (defaulting to `HKEX_BENCHMARK_LOT_SPECS`), divides by
 * `safeCapPct / 100`, rounds UP cleanly to the nearest HK$10,000, and clamps
 * to `RISK_PROFILE_BOUNDS.hkAccountHkd`.
 */
export function computeMinHkexAccountForAllLots(
  capPct: number,
  lotRows?: readonly { oneLotCostHkd: number }[],
): number {
  const costs = lotRows
    ? lotRows.map((row) => sanitizePositiveNumber(row.oneLotCostHkd))
    : HKEX_BENCHMARK_LOT_SPECS.map((spec) => spec.boardLot * spec.refPriceHkd);

  const maxOneLotCost = costs.reduce(
    (max, cost) => (cost > max ? cost : max),
    0,
  );
  const safeCapPct =
    Number.isFinite(capPct) && capPct > 0
      ? Math.min(100, capPct)
      : RISK_PROFILE_BOUNDS.maxSingleNameCapPct.min;

  const rawNeeded = (maxOneLotCost * 100) / safeCapPct;
  if (!Number.isFinite(rawNeeded)) {
    return RISK_PROFILE_BOUNDS.hkAccountHkd.max;
  }

  const roundedUp =
    rawNeeded > 0 ? Math.ceil(rawNeeded / 10_000 - 1e-9) * 10_000 : 0;

  return Math.min(
    RISK_PROFILE_BOUNDS.hkAccountHkd.max,
    Math.max(RISK_PROFILE_BOUNDS.hkAccountHkd.min, roundedUp),
  );
}

function formatHkexMaxLotsLabel(maxLotsWithinCap: number): string {
  return `Up to ${maxLotsWithinCap.toLocaleString("en-US")} ${maxLotsWithinCap === 1 ? "lot" : "lots"}`;
}

function sanitizePositiveNumber(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Pure single-stop position-sizing helper for custom stop-loss widths in [1%, 50%].
 * Returns `null` for non-finite or out-of-range stop widths.
 */
export function computeSingleStopSizingRow({
  accountSize,
  riskPct,
  maxSingleNameCapPct,
  stopPct,
}: SizingCheatSheetInput & { stopPct: number }): SingleStopSizingResult | null {
  if (!Number.isFinite(stopPct) || stopPct < 1 || stopPct > 50) {
    return null;
  }

  const safeAccountSize = sanitizePositiveNumber(accountSize);
  const safeRiskPct = sanitizePositiveNumber(riskPct);
  const safeCapPct = sanitizePositiveNumber(maxSingleNameCapPct);

  const maxRiskAmount = safeAccountSize * (safeRiskPct / 100);
  const maxPositionCapAmount = safeAccountSize * (safeCapPct / 100);
  const rawPositionSize = maxRiskAmount / (stopPct / 100);
  const isCapClamped = rawPositionSize > maxPositionCapAmount + 1e-9;
  const cappedPositionSize = Math.min(rawPositionSize, maxPositionCapAmount);
  const allocationPct =
    safeAccountSize > 0 ? (cappedPositionSize / safeAccountSize) * 100 : 0;

  return {
    stopPct,
    rawPositionSize,
    cappedPositionSize,
    isCapClamped,
    allocationPct,
  };
}

/**
 * Pure position-sizing matrix helper for 5%, 8%, and 10% stop-loss widths.
 * Clamps each tier to the user's Max Single-Name Cap when tight stops would
 * otherwise exceed single-position concentration limits.
 */
export function computeSizingCheatSheet({
  accountSize,
  riskPct,
  maxSingleNameCapPct,
}: SizingCheatSheetInput): SizingCheatSheetResult {
  const safeAccountSize = sanitizePositiveNumber(accountSize);
  const safeRiskPct = sanitizePositiveNumber(riskPct);
  const safeCapPct = sanitizePositiveNumber(maxSingleNameCapPct);

  const maxRiskAmount = safeAccountSize * (safeRiskPct / 100);
  const maxPositionCapAmount = safeAccountSize * (safeCapPct / 100);

  const rows: SizingCheatSheetRow[] = SIZING_STOP_WIDTHS.map((stopPct) => {
    const rawPositionSize = maxRiskAmount / (stopPct / 100);
    const isCapClamped = rawPositionSize > maxPositionCapAmount + 1e-9;
    const cappedPositionSize = Math.min(rawPositionSize, maxPositionCapAmount);
    const allocationPct =
      safeAccountSize > 0 ? (cappedPositionSize / safeAccountSize) * 100 : 0;

    return {
      stopPct,
      rawPositionSize,
      cappedPositionSize,
      isCapClamped,
      allocationPct,
    };
  });

  return {
    accountSize: safeAccountSize,
    riskPct: safeRiskPct,
    maxSingleNameCapPct: safeCapPct,
    maxRiskAmount,
    maxPositionCapAmount,
    rows,
  };
}

function findMatchingPersona(
  defaultRiskPct: number,
  maxSingleNameCapPct: number,
): DeskRiskPersona | null {
  return (
    DESK_RISK_PERSONAS.find(
      (persona) =>
        Math.abs(persona.defaultRiskPct - defaultRiskPct) < 0.001 &&
        persona.maxSingleNameCapPct === maxSingleNameCapPct,
    ) ?? null
  );
}

function fmtRiskPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  return value.toFixed(
    Math.abs(value * 10 - Math.round(value * 10)) >= 0.01 ? 2 : 1,
  );
}

function fmtAllocPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  return value.toFixed(1);
}

function fmtStopPct(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return String(rounded);
}

function fmtCash(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Builds a Notion/Obsidian-ready Markdown risk rulebook containing the user's
 * US ($) and HKEX (HK$) accounts, preferred broker, risk/concentration caps,
 * 5% / 8% / 10% stop-width position-sizing tables, and consecutive-loss
 * drawdown survival metrics. When `options?.hideMoney` is true, all dollar
 * amounts are redacted as `[Hidden]` so zero raw balances leak.
 */
export function buildRiskRulesMarkdown(
  profile: Pick<
    PersonalRiskProfile,
    | "usAccountUsd"
    | "hkAccountHkd"
    | "defaultRiskPct"
    | "maxSingleNameCapPct"
    | "preferredBroker"
  >,
  options?: BuildRiskRulesMarkdownOptions,
): string {
  const hideMoney = Boolean(options?.hideMoney);
  const formatMoney = (value: number, prefix: "$" | "HK$"): string =>
    hideMoney ? MARKDOWN_HIDDEN_MONEY : fmtCash(value, prefix);

  const usSheet = computeSizingCheatSheet({
    accountSize: profile.usAccountUsd,
    riskPct: profile.defaultRiskPct,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const hkSheet = computeSizingCheatSheet({
    accountSize: profile.hkAccountHkd,
    riskPct: profile.defaultRiskPct,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const drawdownSurvival = computeDrawdownSurvival(profile.defaultRiskPct);
  const hkexLotRows = computeHkexLotAffordability({
    hkAccountHkd: profile.hkAccountHkd,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const matchedPersona = findMatchingPersona(
    profile.defaultRiskPct,
    profile.maxSingleNameCapPct,
  );
  const anyClamped =
    usSheet.rows.some((row) => row.isCapClamped) ||
    hkSheet.rows.some((row) => row.isCapClamped);

  const renderTable = (
    sheet: SizingCheatSheetResult,
    prefix: "$" | "HK$",
  ): string[] => [
    `| Stop-Loss Width | Deployable Position (${prefix}) | Portfolio Weight | Cap Status |`,
    "| --- | ---: | ---: | --- |",
    ...sheet.rows.map((row) => {
      const status = row.isCapClamped
        ? hideMoney
          ? "Cap clamped"
          : `Cap clamped (from ${fmtCash(row.rawPositionSize, prefix)})`
        : "Within cap";
      return `| ${row.stopPct}% Stop | ${formatMoney(row.cappedPositionSize, prefix)} | ${fmtAllocPct(row.allocationPct)}% | ${status} |`;
    }),
  ];

  const renderSurvivalTable = (): string[] => [
    "| Losing Streak | Remaining Equity | Cumulative Drawdown | Rebound Needed |",
    "| --- | ---: | ---: | ---: |",
    ...drawdownSurvival.steps.map(
      (step) =>
        `| ${step.streak} Losses (-1R) | ${fmtAllocPct(step.remainingPct)}% | -${fmtAllocPct(step.drawdownPct)}% | +${fmtAllocPct(step.reboundNeededPct)}% |`,
    ),
  ];

  const renderHkexLotTable = (): string[] => [
    `| Ticker | Board Lot | 1-Lot Cost (Ref) | HK Account % | Cap Check (${hkSheet.maxSingleNameCapPct}% Cap) |`,
    "| --- | ---: | ---: | ---: | --- |",
    ...hkexLotRows.map((row) => {
      const verdict = row.fitsWithinCap
        ? formatHkexMaxLotsLabel(row.maxLotsWithinCap)
        : `1 lot > ${hkSheet.maxSingleNameCapPct}% cap`;
      return `| ${row.ticker} (${row.name}) | ${row.boardLot} sh/lot | ${formatMoney(row.oneLotCostHkd, "HK$")} | ${fmtAllocPct(row.oneLotWeightPct)}% | ${verdict} |`;
    }),
  ];

  const lines: string[] = [
    "# MarketPulse Personal Risk Rules & Sizing Matrix",
    "",
    `- **Desk Persona:** ${matchedPersona ? `${matchedPersona.label} (${matchedPersona.summary})` : `Custom (${fmtRiskPct(profile.defaultRiskPct)}% risk · ${profile.maxSingleNameCapPct}% cap)`}`,
    `- **Preferred Broker:** ${profile.preferredBroker}`,
    ...(hideMoney
      ? [`- **Privacy Mask:** Enabled (${MARKDOWN_HIDDEN_MONEY})`]
      : []),
    `- **US Account ($):** ${formatMoney(usSheet.accountSize, "$")} · Max Risk/Trade: ${formatMoney(usSheet.maxRiskAmount, "$")} · Max Single-Name Cap: ${formatMoney(usSheet.maxPositionCapAmount, "$")}`,
    `- **HKEX Account (HK$):** ${formatMoney(hkSheet.accountSize, "HK$")} · Max Risk/Trade: ${formatMoney(hkSheet.maxRiskAmount, "HK$")} · Max Single-Name Cap: ${formatMoney(hkSheet.maxPositionCapAmount, "HK$")}`,
    `- **Default Risk per Trade:** ${fmtRiskPct(usSheet.riskPct)}%`,
    `- **Max Single-Name Cap:** ${usSheet.maxSingleNameCapPct}%`,
    "",
    "## US Desk ($) Sizing Matrix",
    "",
    ...renderTable(usSheet, "$"),
    "",
    "## HKEX Desk (HK$) Sizing Matrix",
    "",
    ...renderTable(hkSheet, "HK$"),
    "",
    "## Consecutive-Loss Drawdown Survival",
    "",
    `- **Resilience Tier:** ${drawdownSurvival.tierLabel} (${fmtRiskPct(drawdownSurvival.riskPct)}% risk/trade)`,
    "",
    ...renderSurvivalTable(),
    "",
    "## HKEX Board-Lot Cap Check (Reference Benchmarks)",
    "",
    `- **HKEX Single-Name Cap Budget:** ${formatMoney(hkSheet.maxPositionCapAmount, "HK$")} (${hkSheet.maxSingleNameCapPct}% cap)`,
    "",
    ...renderHkexLotTable(),
    "",
    anyClamped
      ? `> **Cap Clamping Note:** Stop-width tiers marked **Cap clamped** are automatically capped at your ${usSheet.maxSingleNameCapPct}% Max Single-Name Cap (${formatMoney(usSheet.maxPositionCapAmount, "$")} US / ${formatMoney(hkSheet.maxPositionCapAmount, "HK$")} HKEX) so tight stop-losses never breach position concentration limits.`
      : `> **Sizing Rule:** Deployable capital = min(Max Risk / Stop-Loss %, ${usSheet.maxSingleNameCapPct}% Single-Name Cap). All 5% / 8% / 10% stop-width tiers currently fit within your single-name concentration cap.`,
    "",
    "_Generated from MarketPulse Personal Risk Defaults. For educational & personal risk planning only._",
  ];

  return lines.join("\n");
}

const US_ACCOUNT_CHIPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "$10k", value: 10_000 },
  { label: "$25k", value: 25_000 },
  { label: "$50k", value: 50_000 },
  { label: "$100k", value: 100_000 },
];

const HK_ACCOUNT_CHIPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "HK$100k", value: 100_000 },
  { label: "HK$250k", value: 250_000 },
  { label: "HK$500k", value: 500_000 },
  { label: "HK$1M", value: 1_000_000 },
];

const RISK_PILL_OPTIONS: ReadonlyArray<{
  value: number;
  label: string;
  tag: string;
}> = [
  { value: 0.5, label: "0.5%", tag: "Conservative" },
  { value: 1, label: "1.0%", tag: "Standard" },
  { value: 1.5, label: "1.5%", tag: "Moderate" },
  { value: 2, label: "2.0%", tag: "Active" },
];

const SINGLE_NAME_CAP_OPTIONS: ReadonlyArray<{
  value: number;
  label: string;
  tag: string;
}> = [
  { value: 20, label: "20%", tag: "Strict" },
  { value: 25, label: "25%", tag: "Disciplined" },
  { value: 30, label: "30%", tag: "Standard" },
  { value: 35, label: "35%", tag: "Concentrated" },
];

export interface PersonalRiskDefaultsCardProps {
  /** Optional externally synchronized privacy mask (e.g. from `/profile` header `Hide $`). */
  hideMoney?: boolean;
  /** Optional toggle callback paired with `hideMoney` to keep page-level `Hide $` in sync. */
  onToggleHideMoney?: () => void;
}

export function PersonalRiskDefaultsCard({
  hideMoney: controlledHideMoney,
  onToggleHideMoney,
}: PersonalRiskDefaultsCardProps = {}) {
  const profile = usePersonalRiskProfile();
  const magneticProps = useMagneticPointerProps<HTMLElement>();

  const [usDraft, setUsDraft] = useState<string | null>(null);
  const [hkDraft, setHkDraft] = useState<string | null>(null);
  const [syncedFlash, setSyncedFlash] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);
  const [localHideMoney, setLocalHideMoney] = useState(false);
  const hideMoney =
    typeof controlledHideMoney === "boolean"
      ? controlledHideMoney
      : localHideMoney;
  const [customStopInput, setCustomStopInput] = useState<string>("");
  const [hkexLotFilter, setHkexLotFilter] = useState<HkexLotFitFilter>("all");
  const [recoveryR, setRecoveryR] = useState<RecoveryRewardMultiple>(2);

  const mountedRef = useRef(true);
  const syncedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (syncedTimerRef.current !== null) {
        clearTimeout(syncedTimerRef.current);
        syncedTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  function triggerSyncedFeedback(sound: DeskSoundCue = "tick") {
    playDeskSound(sound);
    setSyncedFlash(true);
    if (syncedTimerRef.current !== null) {
      clearTimeout(syncedTimerRef.current);
    }
    syncedTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSyncedFlash(false);
      }
      syncedTimerRef.current = null;
    }, 2500);
  }

  function handleToggleHideMoney() {
    if (onToggleHideMoney) {
      onToggleHideMoney();
      return;
    }
    playDeskSound("tick");
    setLocalHideMoney((prev) => !prev);
  }

  async function handleCopyRiskRules() {
    const markdown = buildRiskRulesMarkdown(profile, { hideMoney });
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedRules(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedRules(false);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handlePersonaSelect(persona: DeskRiskPersona) {
    savePersonalRiskProfile({
      defaultRiskPct: persona.defaultRiskPct,
      maxSingleNameCapPct: persona.maxSingleNameCapPct,
    });
    triggerSyncedFeedback();
  }

  function handleUsInputChange(raw: string) {
    setUsDraft(raw);
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (
      Number.isFinite(parsed) &&
      parsed >= RISK_PROFILE_BOUNDS.usAccountUsd.min
    ) {
      savePersonalRiskProfile({ usAccountUsd: parsed });
      triggerSyncedFeedback();
    }
  }

  function handleUsInputBlur() {
    if (usDraft !== null) {
      const cleaned = usDraft.replaceAll(",", "").trim();
      const parsed = Number(cleaned);
      if (cleaned && Number.isFinite(parsed)) {
        savePersonalRiskProfile({ usAccountUsd: parsed });
        triggerSyncedFeedback();
      }
    }
    setUsDraft(null);
  }

  function handleUsChipSelect(amount: number) {
    setUsDraft(null);
    savePersonalRiskProfile({ usAccountUsd: amount });
    triggerSyncedFeedback();
  }

  function handleHkInputChange(raw: string) {
    setHkDraft(raw);
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (
      Number.isFinite(parsed) &&
      parsed >= RISK_PROFILE_BOUNDS.hkAccountHkd.min
    ) {
      savePersonalRiskProfile({ hkAccountHkd: parsed });
      triggerSyncedFeedback();
    }
  }

  function handleHkInputBlur() {
    if (hkDraft !== null) {
      const cleaned = hkDraft.replaceAll(",", "").trim();
      const parsed = Number(cleaned);
      if (cleaned && Number.isFinite(parsed)) {
        savePersonalRiskProfile({ hkAccountHkd: parsed });
        triggerSyncedFeedback();
      }
    }
    setHkDraft(null);
  }

  function handleHkChipSelect(amount: number) {
    setHkDraft(null);
    savePersonalRiskProfile({ hkAccountHkd: amount });
    triggerSyncedFeedback();
  }

  function handleRiskSelect(riskPct: number) {
    savePersonalRiskProfile({ defaultRiskPct: riskPct });
    triggerSyncedFeedback();
  }

  function handleMaxCapSelect(capPct: number) {
    savePersonalRiskProfile({ maxSingleNameCapPct: capPct });
    triggerSyncedFeedback();
  }

  function handleBrokerSelect(broker: PreferredBroker) {
    savePersonalRiskProfile({ preferredBroker: broker });
    triggerSyncedFeedback();
  }

  function handleResetDefaults() {
    setUsDraft(null);
    setHkDraft(null);
    setHkexLotFilter("all");
    resetPersonalRiskProfile();
    triggerSyncedFeedback();
  }

  const usSheet = computeSizingCheatSheet({
    accountSize: profile.usAccountUsd,
    riskPct: profile.defaultRiskPct,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const hkSheet = computeSizingCheatSheet({
    accountSize: profile.hkAccountHkd,
    riskPct: profile.defaultRiskPct,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const trimmedCustomStop = customStopInput.trim();
  const parsedCustomStop =
    trimmedCustomStop.length > 0 ? Number(trimmedCustomStop) : Number.NaN;
  const customUsRow =
    trimmedCustomStop.length > 0
      ? computeSingleStopSizingRow({
          accountSize: profile.usAccountUsd,
          riskPct: profile.defaultRiskPct,
          maxSingleNameCapPct: profile.maxSingleNameCapPct,
          stopPct: parsedCustomStop,
        })
      : null;
  const customHkRow =
    trimmedCustomStop.length > 0
      ? computeSingleStopSizingRow({
          accountSize: profile.hkAccountHkd,
          riskPct: profile.defaultRiskPct,
          maxSingleNameCapPct: profile.maxSingleNameCapPct,
          stopPct: parsedCustomStop,
        })
      : null;
  const isCustomStopOutOfRange =
    trimmedCustomStop.length > 0 &&
    (customUsRow === null || customHkRow === null);

  function handleCustomStopPresetSelect(preset: CustomStopQuickPreset) {
    const isAlreadyActive =
      customUsRow !== null && Math.abs(customUsRow.stopPct - preset) < 1e-6;
    if (isAlreadyActive) {
      if (customStopInput !== String(preset)) {
        setCustomStopInput(String(preset));
      }
      return;
    }
    setCustomStopInput(String(preset));
    playDeskSound("tick");
  }

  function handleClearCustomStop() {
    if (customStopInput.trim().length === 0) return;
    setCustomStopInput("");
    playDeskSound("tick");
  }
  const drawdownSurvival = computeDrawdownSurvival(profile.defaultRiskPct);
  const hkexLotRows = computeHkexLotAffordability({
    hkAccountHkd: profile.hkAccountHkd,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const hkexFitCount = hkexLotRows.filter((row) => row.fitsWithinCap).length;
  const overCapCount = hkexLotRows.length - hkexFitCount;
  const hasMixedLotFit = hkexFitCount > 0 && overCapCount > 0;
  const effectiveLotFilter: HkexLotFitFilter = hasMixedLotFit
    ? hkexLotFilter
    : "all";
  const visibleHkexLotRows = filterHkexLotRows(hkexLotRows, effectiveLotFilter);
  const minHkexAccountNeeded = computeMinHkexAccountForAllLots(
    profile.maxSingleNameCapPct,
    hkexLotRows,
  );

  function handleHkexLotFilterSelect(nextFilter: HkexLotFitFilter) {
    if (effectiveLotFilter === nextFilter) return;
    setHkexLotFilter(nextFilter);
    playDeskSound("tick");
  }

  function handleFitAllHkexLots() {
    setHkDraft(null);
    setHkexLotFilter("all");
    savePersonalRiskProfile({ hkAccountHkd: minHkexAccountNeeded });
    triggerSyncedFeedback("complete");
  }

  function handleRecoveryRSelect(nextR: RecoveryRewardMultiple) {
    if (recoveryR === nextR) return;
    setRecoveryR(nextR);
    playDeskSound("tick");
  }
  const activePersona = findMatchingPersona(
    profile.defaultRiskPct,
    profile.maxSingleNameCapPct,
  );
  const usDisplayValue = usDraft ?? String(profile.usAccountUsd);
  const hkDisplayValue = hkDraft ?? String(profile.hkAccountHkd);

  const sizingDesks: ReadonlyArray<{
    key: "us" | "hk";
    title: string;
    prefix: "$" | "HK$";
    sheet: SizingCheatSheetResult;
  }> = [
    { key: "us", title: "US Desk ($)", prefix: "$", sheet: usSheet },
    { key: "hk", title: "HKEX Desk (HK$)", prefix: "HK$", sheet: hkSheet },
  ];

  return (
    <section
      id="risk-defaults"
      data-testid="personal-risk-defaults-card"
      aria-label="Personal risk and broker defaults"
      {...magneticProps}
      className="al-magnetic-card scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
    >
      {/* Brushed-gold institutional accent hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="min-w-0 max-w-full space-y-5 p-4 sm:p-6">
        {/* Header Row */}
        <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="al-eyebrow flex min-w-0 flex-wrap items-center gap-1.5">
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">
                PERSONAL EXECUTION DEFAULTS · SYNCED TO TRADE PLANNER
              </span>
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
              Personal Risk &amp; Broker Defaults
            </h2>
            <p
              className="text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Auto-fills equity, risk caps, and broker across planners.
            </p>
          </div>

          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2">
            {syncedFlash ? (
              <span
                role="status"
                aria-live="polite"
                data-testid="risk-profile-synced-indicator"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
              >
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>Synced</span>
              </span>
            ) : profile.customized ? (
              <span
                data-testid="risk-profile-custom-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: "var(--al-gold)" }}
                />
                <span>Custom Profile</span>
              </span>
            ) : null}

            <button
              type="button"
              data-testid="risk-profile-privacy-btn"
              data-active={hideMoney ? "true" : "false"}
              aria-pressed={hideMoney}
              onClick={handleToggleHideMoney}
              title={
                hideMoney
                  ? "Show dollar balances, sizing amounts, and copied Markdown figures"
                  : "Hide dollar balances and sizing amounts for screen-sharing and Markdown export"
              }
              aria-label={
                hideMoney ? "Show dollar amounts" : "Hide dollar amounts"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                hideMoney
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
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
              data-testid="risk-profile-copy-btn"
              onClick={() => void handleCopyRiskRules()}
              title="Copy Personal Risk Rules & Sizing Matrix as Markdown"
              aria-label={
                copiedRules
                  ? "Copied Personal Risk Rules as Markdown"
                  : "Copy Personal Risk Rules as Markdown"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                copiedRules
                  ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-[#0d241b] dark:text-emerald-300"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
              )}
            >
              {copiedRules ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied Rules</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Risk Rules</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="risk-profile-reset-btn"
              onClick={handleResetDefaults}
              className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
          </div>
        </div>

        {/* 1-Click Desk Persona Presets */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow flex items-center gap-1.5">
              <Sparkles
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Desk Persona Presets</span>
            </span>
            <span
              className="font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {activePersona
                ? `Active: ${activePersona.label}`
                : `Custom · ${fmtRiskPct(profile.defaultRiskPct)}% risk · ${profile.maxSingleNameCapPct}% cap`}
            </span>
          </div>

          <div
            role="group"
            data-testid="risk-persona-group"
            aria-label="Desk risk persona presets"
            className="grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {DESK_RISK_PERSONAS.map((persona) => {
              const isActive = activePersona?.id === persona.id;
              return (
                <button
                  key={persona.id}
                  type="button"
                  data-testid={`risk-persona-${persona.id}`}
                  aria-pressed={isActive}
                  data-active={isActive ? "true" : "false"}
                  onClick={() => handlePersonaSelect(persona)}
                  className={cn(
                    "flex min-w-0 max-w-full cursor-pointer select-none flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#0f172a]",
                  )}
                >
                  <span className="flex w-full min-w-0 items-center justify-between gap-1.5">
                    <span className="min-w-0 break-words text-xs font-bold leading-snug">
                      {persona.label}
                    </span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="inline-block size-1.5 shrink-0 rounded-full bg-[var(--al-gold)]"
                      />
                    )}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-[11px] font-semibold tabular-nums",
                      isActive
                        ? "text-[#7c5a00]/90 dark:text-[#f5d57a]/90"
                        : "text-[var(--al-on-surface-muted)]",
                    )}
                  >
                    {persona.summary}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Account Size Controls: US ($) & HKEX (HK$) */}
        <div className="grid min-w-0 max-w-full grid-cols-1 gap-4 sm:grid-cols-2">
          {/* US Account Size ($) */}
          <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="risk-profile-us-account-input"
                className="al-eyebrow"
              >
                US Account Size ($)
              </label>
              <span
                data-testid="risk-profile-us-badge"
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {hideMoney ? MASKED_MONEY : fmtCash(profile.usAccountUsd, "$")}
              </span>
            </div>

            <div className="relative min-w-0 max-w-full">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-[var(--al-on-surface-muted)]"
              >
                $
              </span>
              <input
                id="risk-profile-us-account-input"
                data-testid="risk-profile-us-account"
                type={hideMoney ? "text" : "number"}
                inputMode={hideMoney ? undefined : "decimal"}
                min={hideMoney ? undefined : RISK_PROFILE_BOUNDS.usAccountUsd.min}
                max={hideMoney ? undefined : RISK_PROFILE_BOUNDS.usAccountUsd.max}
                step={hideMoney ? undefined : 1000}
                readOnly={hideMoney}
                disabled={hideMoney}
                aria-label="US Account Size ($)"
                value={hideMoney ? MASKED_MONEY : usDisplayValue}
                onChange={(e) => {
                  if (!hideMoney) handleUsInputChange(e.target.value);
                }}
                onBlur={() => {
                  if (!hideMoney) handleUsInputBlur();
                }}
                onKeyDown={(e) => {
                  if (!hideMoney && e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
                className={cn(
                  "h-9 w-full min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white pr-3 pl-7 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                  hideMoney && "cursor-not-allowed opacity-75",
                )}
              />
            </div>

            <div
              role="group"
              aria-label="US account size quick presets"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {US_ACCOUNT_CHIPS.map((chip) => {
                const active = profile.usAccountUsd === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    data-testid={`risk-profile-us-preset-${chip.value}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleUsChipSelect(chip.value)}
                    className={cn(
                      "inline-flex shrink-0 cursor-pointer select-none items-center justify-center rounded-full border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                    )}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* HKEX Account Size (HK$) */}
          <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="risk-profile-hk-account-input"
                className="al-eyebrow"
              >
                HKEX Account Size (HK$)
              </label>
              <span
                data-testid="risk-profile-hk-badge"
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {hideMoney
                  ? MASKED_MONEY
                  : fmtCash(profile.hkAccountHkd, "HK$")}
              </span>
            </div>

            <div className="relative min-w-0 max-w-full">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-[var(--al-on-surface-muted)]"
              >
                HK$
              </span>
              <input
                id="risk-profile-hk-account-input"
                data-testid="risk-profile-hk-account"
                type={hideMoney ? "text" : "number"}
                inputMode={hideMoney ? undefined : "decimal"}
                min={hideMoney ? undefined : RISK_PROFILE_BOUNDS.hkAccountHkd.min}
                max={hideMoney ? undefined : RISK_PROFILE_BOUNDS.hkAccountHkd.max}
                step={hideMoney ? undefined : 10000}
                readOnly={hideMoney}
                disabled={hideMoney}
                aria-label="HKEX Account Size (HK$)"
                value={hideMoney ? MASKED_MONEY : hkDisplayValue}
                onChange={(e) => {
                  if (!hideMoney) handleHkInputChange(e.target.value);
                }}
                onBlur={() => {
                  if (!hideMoney) handleHkInputBlur();
                }}
                onKeyDown={(e) => {
                  if (!hideMoney && e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
                className={cn(
                  "h-9 w-full min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white pr-3 pl-11 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                  hideMoney && "cursor-not-allowed opacity-75",
                )}
              />
            </div>

            <div
              role="group"
              aria-label="HKEX account size quick presets"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {HK_ACCOUNT_CHIPS.map((chip) => {
                const active = profile.hkAccountHkd === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    data-testid={`risk-profile-hk-preset-${chip.value}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleHkChipSelect(chip.value)}
                    className={cn(
                      "inline-flex shrink-0 cursor-pointer select-none items-center justify-center rounded-full border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      active
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                    )}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Default Risk per Trade */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow">Default Risk per Trade</span>
            <span
              className="font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {fmtRiskPct(profile.defaultRiskPct)}% per stop-loss
            </span>
          </div>
          <div
            role="group"
            aria-label="Personal default risk per trade"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {RISK_PILL_OPTIONS.map((opt) => {
              const active =
                Math.abs(profile.defaultRiskPct - opt.value) < 0.001;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`risk-profile-risk-${opt.value}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleRiskSelect(opt.value)}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                  )}
                >
                  <span className="font-mono font-bold">{opt.label}</span>
                  <span className="font-medium opacity-85">{opt.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Max Single-Name Cap */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow flex items-center gap-1.5">
              <PieChart
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Max Single-Name Cap</span>
            </span>
            <span
              className="font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Flags holdings &gt; {profile.maxSingleNameCapPct}% on Portfolio
            </span>
          </div>
          <div
            role="group"
            aria-label="Max single-name concentration cap"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {SINGLE_NAME_CAP_OPTIONS.map((opt) => {
              const active = profile.maxSingleNameCapPct === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`risk-profile-cap-${opt.value}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleMaxCapSelect(opt.value)}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                  )}
                >
                  <span className="font-mono font-bold">{opt.label}</span>
                  <span className="font-medium opacity-85">{opt.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Broker */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow flex items-center gap-1.5">
              <Building2
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Preferred Broker</span>
            </span>
            <span
              className="text-[11px] font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Displayed on synced Trade Planner tickets
            </span>
          </div>
          <div
            role="group"
            aria-label="Preferred broker"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {PREFERRED_BROKERS.map((broker) => {
              const active = profile.preferredBroker === broker;
              return (
                <button
                  key={broker}
                  type="button"
                  data-testid={`risk-profile-broker-${broker}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleBrokerSelect(broker)}
                  className={cn(
                    "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                  )}
                >
                  {broker}
                </button>
              );
            })}
          </div>
        </div>

        {/* Instant US & HKEX Position-Sizing Reference Matrix */}
        <div
          data-testid="risk-profile-sizing-matrix"
          aria-label="US and HKEX position-sizing cheat sheet"
          className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#1e293b]"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="al-eyebrow flex items-center gap-1.5">
                <Calculator
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Instant Position-Sizing Cheat Sheet</span>
              </div>
              <p
                className="mt-0.5 text-[11px] leading-4"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Size per trade at 5%/8%/10% stops (max{" "}
                {profile.maxSingleNameCapPct}% cap).
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
              {fmtRiskPct(profile.defaultRiskPct)}% risk ·{" "}
              {profile.maxSingleNameCapPct}% cap
            </span>
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
            {sizingDesks.map((desk) => (
              <div
                key={desk.key}
                data-testid={`risk-matrix-${desk.key}-column`}
                className="min-w-0 max-w-full space-y-2.5 rounded-lg border border-[var(--al-outline)] bg-white p-3 dark:bg-[#0f172a]"
              >
                <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-b border-[var(--al-outline)] pb-2">
                  <span className="text-xs font-bold text-[var(--al-on-surface)]">
                    {desk.title}
                  </span>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                    Risk{" "}
                    {hideMoney
                      ? MASKED_MONEY
                      : fmtCash(desk.sheet.maxRiskAmount, desk.prefix)}{" "}
                    · Cap{" "}
                    {hideMoney
                      ? MASKED_MONEY
                      : fmtCash(desk.sheet.maxPositionCapAmount, desk.prefix)}
                  </span>
                </div>

                <div className="min-w-0 max-w-full space-y-1.5">
                  {desk.sheet.rows.map((row) => (
                    <div
                      key={row.stopPct}
                      data-testid={`risk-matrix-${desk.key}-${row.stopPct}`}
                      title={
                        hideMoney
                          ? row.isCapClamped
                            ? `Position clamped to ${profile.maxSingleNameCapPct}% single-name cap (${MASKED_MONEY})`
                            : `${row.stopPct}% stop-loss allows ${fmtAllocPct(row.allocationPct)}% of account (${MASKED_MONEY})`
                          : row.isCapClamped
                            ? `Raw risk size ${fmtCash(row.rawPositionSize, desk.prefix)} clamped to ${profile.maxSingleNameCapPct}% single-name cap (${fmtCash(desk.sheet.maxPositionCapAmount, desk.prefix)})`
                            : `${row.stopPct}% stop-loss allows ${fmtCash(row.cappedPositionSize, desk.prefix)} (${fmtAllocPct(row.allocationPct)}% of account)`
                      }
                      className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-[var(--al-outline)]/70 bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-[#161e2e]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                          {row.stopPct}% Stop
                        </span>
                        {row.isCapClamped && (
                          <span
                            data-testid={`risk-matrix-${desk.key}-${row.stopPct}-clamped`}
                            className="inline-flex shrink-0 items-center rounded-full border border-amber-500/45 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-800 dark:border-amber-400/40 dark:bg-[#241d0c] dark:text-amber-200"
                          >
                            Cap clamped
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-baseline gap-1.5 font-mono tabular-nums">
                        <span className="font-bold text-[var(--al-on-surface)]">
                          {hideMoney
                            ? MASKED_MONEY
                            : fmtCash(row.cappedPositionSize, desk.prefix)}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                          ({fmtAllocPct(row.allocationPct)}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Custom Stop-Loss Width Sizing Preview Strip */}
          <div
            data-testid="risk-matrix-custom-stop-strip"
            className="al-print-hide print:hidden min-w-0 max-w-full space-y-2.5 rounded-lg border border-[var(--al-outline)] bg-white p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                <label
                  htmlFor="risk-matrix-custom-stop-input"
                  className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]"
                >
                  Custom Stop %:
                </label>
                <div
                  role="group"
                  aria-label="Custom stop-loss quick presets"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {CUSTOM_STOP_QUICK_PRESETS.map((preset) => {
                    const isActive =
                      customUsRow !== null &&
                      Math.abs(customUsRow.stopPct - preset) < 1e-6;
                    return (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`risk-matrix-custom-stop-preset-${preset}`}
                        aria-pressed={isActive}
                        data-active={isActive ? "true" : "false"}
                        onClick={() => handleCustomStopPresetSelect(preset)}
                        className={cn(
                          "inline-flex shrink-0 cursor-pointer select-none items-center justify-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                          isActive
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                        )}
                      >
                        {`${preset}%`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                <input
                  id="risk-matrix-custom-stop-input"
                  data-testid="risk-matrix-custom-stop-input"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  max={50}
                  step={0.5}
                  aria-label="Custom stop-loss width percentage"
                  placeholder="e.g. 6.5"
                  value={customStopInput}
                  onChange={(e) => setCustomStopInput(e.target.value)}
                  className="h-7 w-24 min-w-0 max-w-full rounded-lg border border-[var(--al-outline)] bg-slate-50 px-2 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] placeholder:font-normal placeholder:text-[var(--al-on-surface-muted)]/70 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25 dark:bg-[#161e2e]"
                />
                {trimmedCustomStop.length > 0 && (
                  <button
                    type="button"
                    data-testid="risk-matrix-custom-stop-clear"
                    onClick={handleClearCustomStop}
                    className="inline-flex shrink-0 cursor-pointer select-none items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#1e293b]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {customUsRow && customHkRow ? (
              <div
                data-testid="risk-matrix-custom-stop-results"
                className="grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-2"
              >
                {(
                  [
                    {
                      key: "us",
                      label: "US Desk",
                      prefix: "$" as const,
                      row: customUsRow,
                      maxCapAmount: usSheet.maxPositionCapAmount,
                    },
                    {
                      key: "hk",
                      label: "HKEX Desk",
                      prefix: "HK$" as const,
                      row: customHkRow,
                      maxCapAmount: hkSheet.maxPositionCapAmount,
                    },
                  ] as const
                ).map((desk) => {
                  const stopLabel = fmtStopPct(desk.row.stopPct);
                  return (
                    <div
                      key={desk.key}
                      data-testid={`risk-matrix-custom-${desk.key}`}
                      title={
                        hideMoney
                          ? desk.row.isCapClamped
                            ? `Position clamped to ${profile.maxSingleNameCapPct}% single-name cap (${MASKED_MONEY})`
                            : `${stopLabel}% stop-loss allows ${fmtAllocPct(desk.row.allocationPct)}% of account (${MASKED_MONEY})`
                          : desk.row.isCapClamped
                            ? `Raw risk size ${fmtCash(desk.row.rawPositionSize, desk.prefix)} clamped to ${profile.maxSingleNameCapPct}% single-name cap (${fmtCash(desk.maxCapAmount, desk.prefix)})`
                            : `${stopLabel}% stop-loss allows ${fmtCash(desk.row.cappedPositionSize, desk.prefix)} (${fmtAllocPct(desk.row.allocationPct)}% of account)`
                      }
                      className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-[var(--al-outline)] bg-slate-50 px-2.5 py-2 text-xs dark:bg-[#161e2e]"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-[var(--al-on-surface)]">
                          {desk.label}
                        </span>
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                          {`${stopLabel}% Stop`}
                        </span>
                        {desk.row.isCapClamped && (
                          <span
                            data-testid={`risk-matrix-custom-${desk.key}-clamped`}
                            className="inline-flex shrink-0 items-center rounded-full border border-amber-500/45 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-800 dark:border-amber-400/40 dark:bg-[#241d0c] dark:text-amber-200"
                          >
                            Cap clamped
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-baseline gap-1.5 font-mono tabular-nums">
                        <span className="font-bold text-[var(--al-on-surface)]">
                          {hideMoney
                            ? MASKED_MONEY
                            : fmtCash(desk.row.cappedPositionSize, desk.prefix)}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                          {`(${fmtAllocPct(desk.row.allocationPct)}%)`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : isCustomStopOutOfRange ? (
              <p
                role="status"
                data-testid="risk-matrix-custom-stop-hint"
                className="text-[11px] font-medium text-[var(--al-on-surface-muted)]"
              >
                Enter a stop width between 1% and 50%
              </p>
            ) : null}
          </div>
        </div>

        {/* Consecutive-Loss Drawdown Survival Calculator */}
        <div
          data-testid="risk-profile-drawdown-survival"
          aria-label="Consecutive-loss drawdown survival calculator"
          className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#1e293b]"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="al-eyebrow flex items-center gap-1.5">
                <TrendingDown
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Consecutive-Loss Drawdown Survival</span>
              </div>
              <p
                className="mt-0.5 text-[11px] leading-4"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Equity left after 3, 5, and 10 -1R losses (
                {fmtRiskPct(drawdownSurvival.riskPct)}%/trade).
              </p>
            </div>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <div
                role="group"
                data-testid="risk-survival-rr-group"
                aria-label="Recovery win multiple"
                className="al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-wrap items-center gap-1"
              >
                <span className="mr-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                  Recovery:
                </span>
                {RECOVERY_REWARD_OPTIONS.map((multiple) => {
                  const isActive = recoveryR === multiple;
                  return (
                    <button
                      key={multiple}
                      type="button"
                      data-testid={`risk-survival-rr-${multiple}`}
                      aria-pressed={isActive}
                      data-active={isActive ? "true" : "false"}
                      onClick={() => handleRecoveryRSelect(multiple)}
                      className={cn(
                        "inline-flex shrink-0 cursor-pointer select-none items-center justify-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                      )}
                    >
                      {`${multiple}R`}
                    </button>
                  );
                })}
              </div>

              <span
                data-testid="risk-survival-tier"
                data-tier={drawdownSurvival.tier}
                className={cn(
                  "inline-flex max-w-full shrink-0 items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none whitespace-nowrap",
                  drawdownSurvival.tier === "resilient"
                    ? "border-emerald-500/35 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-[#0d241b] dark:text-emerald-300"
                    : drawdownSurvival.tier === "balanced"
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-amber-500/45 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-[#241d0c] dark:text-amber-200",
                )}
              >
                {drawdownSurvival.tierLabel}
              </span>
            </div>
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-3">
            {drawdownSurvival.steps.map((step) => {
              const winsNeeded = computeRecoveryWinsNeeded({
                remainingPct: step.remainingPct,
                riskPct: drawdownSurvival.riskPct,
                rewardR: recoveryR,
              });
              return (
                <div
                  key={step.streak}
                  data-testid={`risk-survival-${step.streak}`}
                  className="min-w-0 max-w-full space-y-1.5 rounded-lg border border-[var(--al-outline)] bg-white p-3 dark:bg-[#0f172a]"
                >
                  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-1.5">
                    <span className="text-xs font-bold text-[var(--al-on-surface)]">
                      {step.streak} Losses
                    </span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-rose-700 dark:text-rose-300">
                      -{fmtAllocPct(step.drawdownPct)}%
                    </span>
                  </div>

                  <div className="flex min-w-0 flex-wrap items-baseline gap-1.5 font-mono tabular-nums">
                    <span className="text-base font-bold text-[var(--al-on-surface)]">
                      {fmtAllocPct(step.remainingPct)}%
                    </span>
                    <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                      equity left
                    </span>
                  </div>

                  <div className="space-y-1 border-t border-[var(--al-outline)]/70 pt-1.5 text-[11px]">
                    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-1">
                      <span className="text-[var(--al-on-surface-muted)]">
                        Rebound needed
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                        +{fmtAllocPct(step.reboundNeededPct)}%
                      </span>
                    </div>
                    <div
                      data-testid={`risk-survival-wins-${step.streak}`}
                      className="flex min-w-0 flex-wrap items-baseline justify-between gap-1 tabular-nums"
                    >
                      <span className="text-[var(--al-on-surface-muted)]">
                        {`Wins @ ${recoveryR}R`}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                        {`${winsNeeded} ${winsNeeded === 1 ? "win" : "wins"}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* HKEX Board-Lot Cap Check */}
        <div
          data-testid="risk-defaults-hkex-lot-check"
          aria-label="HKEX board-lot single-name cap check"
          className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#1e293b]"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="al-eyebrow flex items-center gap-1.5">
                <Layers
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>HKEX Board-Lot Cap Check</span>
              </div>
              <p
                className="mt-0.5 text-[11px] leading-4"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Blue-chip 1-lot cost vs. {profile.maxSingleNameCapPct}% cap (
                {hideMoney
                  ? MASKED_MONEY
                  : fmtCash(hkSheet.maxPositionCapAmount, "HK$")}{" "}
                max).
              </p>
            </div>
            <span
              data-testid="hkex-lot-check-summary"
              className={cn(
                "inline-flex max-w-full shrink-0 items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold leading-none whitespace-nowrap tabular-nums",
                hkexFitCount === hkexLotRows.length
                  ? "border-emerald-500/35 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-[#0d241b] dark:text-emerald-300"
                  : "border-amber-500/45 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-[#241d0c] dark:text-amber-200",
              )}
            >
              {`${hkexFitCount}/${hkexLotRows.length} fit cap`}
            </span>
          </div>

          {(hasMixedLotFit || overCapCount > 0) && (
            <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
              {hasMixedLotFit ? (
                <div
                  role="group"
                  data-testid="hkex-lot-filter-group"
                  aria-label="Filter HKEX board-lot benchmarks"
                  className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      {
                        id: "all" as const,
                        label: `All (${hkexLotRows.length})`,
                      },
                      {
                        id: "fits" as const,
                        label: `Fits Cap (${hkexFitCount})`,
                      },
                      {
                        id: "over" as const,
                        label: `Over Cap (${overCapCount})`,
                      },
                    ] as const
                  ).map((opt) => {
                    const isActive = effectiveLotFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`hkex-lot-filter-${opt.id}`}
                        aria-pressed={isActive}
                        data-active={isActive ? "true" : "false"}
                        onClick={() => handleHkexLotFilterSelect(opt.id)}
                        className={cn(
                          "inline-flex shrink-0 cursor-pointer select-none items-center justify-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                          isActive
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {overCapCount > 0 ? (
                <button
                  type="button"
                  data-testid="hkex-lot-fit-all-btn"
                  onClick={handleFitAllHkexLots}
                  title={
                    hideMoney
                      ? "Raise HKEX account to the minimum balance so all benchmark lots fit within your single-name cap"
                      : `Raise HKEX account to ${fmtCash(minHkexAccountNeeded, "HK$")} so all ${hkexLotRows.length} benchmark board lots fit within your ${profile.maxSingleNameCapPct}% cap`
                  }
                  className="al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 font-mono text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
                >
                  <Sparkles className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {hideMoney
                      ? "Set Min Account to Fit All"
                      : `Set ${fmtCash(minHkexAccountNeeded, "HK$")} to Fit All`}
                  </span>
                </button>
              ) : null}
            </div>
          )}

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
            {visibleHkexLotRows.map((row) => (
              <div
                key={row.ticker}
                data-testid={`hkex-lot-check-${row.ticker}`}
                title={
                  hideMoney
                    ? `${row.ticker} (${row.name}) · ${row.boardLot} sh/lot · ${fmtAllocPct(row.oneLotWeightPct)}% of HKEX account (${MASKED_MONEY})`
                    : `${row.ticker} (${row.name}) · ${row.boardLot} sh/lot @ ref ${fmtCash(row.refPriceHkd, "HK$")} = ${fmtCash(row.oneLotCostHkd, "HK$")} (${fmtAllocPct(row.oneLotWeightPct)}% of HKEX account)`
                }
                className="min-w-0 max-w-full space-y-2 rounded-lg border border-[var(--al-outline)] bg-white p-3 dark:bg-[#0f172a]"
              >
                <div className="flex min-w-0 max-w-full flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <span className="font-mono text-xs font-bold text-[var(--al-on-surface)]">
                      {row.ticker}
                    </span>
                    <span className="min-w-0 break-words text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                      {row.name}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                    {`${row.boardLot} sh/lot`}
                  </span>
                </div>

                <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)]/70 pt-2">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-1.5 font-mono tabular-nums">
                    <span
                      data-testid={`hkex-lot-cost-${row.ticker}`}
                      className="text-xs font-bold text-[var(--al-on-surface)]"
                    >
                      {hideMoney
                        ? MASKED_MONEY
                        : fmtCash(row.oneLotCostHkd, "HK$")}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                      {`(${fmtAllocPct(row.oneLotWeightPct)}%)`}
                    </span>
                  </div>

                  {row.fitsWithinCap ? (
                    <span
                      data-testid={`hkex-lot-verdict-${row.ticker}`}
                      data-over-cap="false"
                      className="inline-flex max-w-full shrink-0 items-center rounded-full border border-emerald-500/35 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold leading-none whitespace-nowrap text-emerald-700 dark:border-emerald-400/35 dark:bg-[#0d241b] dark:text-emerald-300"
                    >
                      {formatHkexMaxLotsLabel(row.maxLotsWithinCap)}
                    </span>
                  ) : (
                    <span
                      data-testid={`hkex-lot-verdict-${row.ticker}`}
                      data-over-cap="true"
                      className="inline-flex max-w-full shrink-0 items-center rounded-full border border-amber-500/45 bg-amber-50 px-2 py-0.5 text-[10px] font-bold leading-none whitespace-nowrap text-amber-800 dark:border-amber-400/40 dark:bg-[#241d0c] dark:text-amber-200"
                    >
                      {`1 lot > ${profile.maxSingleNameCapPct}% cap`}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <p
            className="text-[11px] leading-4"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {hideMoney
              ? "Illustrative HKEX blue-chip reference levels for cap sizing."
              : `Reference levels (${HKEX_BENCHMARK_LOT_SPECS.map((s) => `${s.ticker} ${fmtCash(s.refPriceHkd, "HK$")}`).join(" · ")}) — illustrative cap sizing.`}
          </p>
        </div>

        {/* Live Max Dollar Risk Summary Strip */}
        <div
          data-testid="risk-profile-summary-strip"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 text-xs leading-5 tabular-nums dark:bg-[#0f172a]"
        >
          <span className="min-w-0 break-words text-[var(--al-on-surface-muted)]">
            US Max Loss:{" "}
            <strong className="font-mono font-bold text-[var(--al-on-surface)]">
              {hideMoney
                ? MASKED_MONEY
                : fmtCash(usSheet.maxRiskAmount, "$")}
              /trade
            </strong>{" "}
            · HKEX Max Loss:{" "}
            <strong className="font-mono font-bold text-[var(--al-on-surface)]">
              {hideMoney
                ? MASKED_MONEY
                : fmtCash(hkSheet.maxRiskAmount, "HK$")}
              /trade
            </strong>
          </span>
          <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            {`${profile.maxSingleNameCapPct}% cap · ${profile.preferredBroker}`}
          </span>
        </div>
      </div>
    </section>
  );
}
