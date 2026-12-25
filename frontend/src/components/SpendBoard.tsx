"use client";

import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Coins,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Printer,
  Receipt,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";

import { fetchSignals } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { EMPTY_LLM_CREDS, readLlmCreds, type LlmCreds } from "@/lib/llm-creds";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import type { SignalCard } from "@/types/api";
import {
  formatCostUsd,
  formatTokens,
  isLocalZeroCostModel,
  summarizeSpend,
  type SpendLine,
  type SpendSummary,
} from "@/lib/token-cost";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Pill } from "@/components/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

async function fetchAllSignals(): Promise<SignalCard[]> {
  const all: SignalCard[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  while (all.length < total && page <= 30) {
    const response = await fetchSignals({ page, page_size: 100 });
    total = response.total;
    all.push(...response.items);
    if (response.items.length === 0) break;
    page += 1;
  }
  return all;
}

const subscribeStorage = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
};

let cachedCredsRaw: string | null | undefined = undefined;
let cachedCredsObj: LlmCreds = EMPTY_LLM_CREDS;

function getClientCredsSnapshot(): LlmCreds {
  if (typeof window === "undefined") return EMPTY_LLM_CREDS;
  const raw = window.localStorage.getItem("marketpulse-llm-creds");
  if (raw !== cachedCredsRaw) {
    cachedCredsRaw = raw;
    cachedCredsObj = readLlmCreds();
  }
  return cachedCredsObj;
}

function getServerCredsSnapshot(): LlmCreds {
  return EMPTY_LLM_CREDS;
}

function isSameDay(iso: string, now: Date): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function sumCost(lines: SpendLine[]): number {
  return lines.reduce((sum, line) => sum + (line.estimatedCostUsd ?? 0), 0);
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const MODEL_SHARE_COLORS = [
  "#b8860b", // Signature warm gold
  "#5a7ea6", // Muted slate-blue
  "#5c8a72", // Soft sage
  "#7d72a1", // Muted lavender-slate
  "#64748b", // Institutional slate
  "#a67c52", // Warm bronze
  "#4f8394", // Muted teal-slate
  "#9c6b78", // Dusty rose-slate
] as const;

function formatEfficiencyCost(cost: number): string {
  if (!Number.isFinite(cost) || cost <= 0) return "$0.0000";
  if (cost < 1) return `$${cost.toFixed(4)}`;
  return `$${cost.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTokenSharePct(pct: number, localTokens: number): string {
  if (!Number.isFinite(pct) || localTokens <= 0 || pct <= 0) return "0%";
  if (pct >= 99.95) return "100%";
  if (pct < 0.05) return "<0.1%";
  return `${pct.toFixed(1)}%`;
}

function normalizeConfidencePct(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  const pct = value <= 1 ? value * 100 : value;
  return Math.max(0, Math.min(100, pct));
}

function formatQualitySummary(
  item: Pick<ModelBreakdownItem, "avgEvidencePct" | "passRatePct">,
): string | null {
  const parts: string[] = [];
  if (item.avgEvidencePct != null) parts.push(`${item.avgEvidencePct}% avg evidence`);
  if (item.passRatePct != null) parts.push(`${item.passRatePct}% pass`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export interface ModelBreakdownItem {
  model: string;
  runs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number | null;
  isZeroCost: boolean;
  hasUnpriced: boolean;
  sharePct: number;
  exactSharePct: number;
  avgEvidencePct: number | null;
  passRatePct: number | null;
  color: string;
}

export type SpendModelSortMode = "tokens" | "runs" | "evidence" | "cost";

const MODEL_SORT_OPTIONS: readonly {
  id: SpendModelSortMode;
  label: string;
}[] = [
  { id: "tokens", label: "Tokens" },
  { id: "runs", label: "Runs" },
  { id: "evidence", label: "Evidence %" },
  { id: "cost", label: "Cost" },
];

/**
 * Pure, non-mutating sorter for Model Breakdown rows across 4 lenses:
 * Tokens, Runs, Evidence %, and Cost. Always returns a fresh array.
 */
export function sortModelBreakdownItems(
  items: readonly ModelBreakdownItem[],
  sortBy: SpendModelSortMode = "tokens",
): ModelBreakdownItem[] {
  const copy = [...items];
  if (copy.length <= 1) return copy;

  const safeEvidence = (value: number | null): number =>
    value != null && Number.isFinite(value) ? value : -1;
  const safeCost = (value: number | null): number =>
    value != null && Number.isFinite(value) ? value : 0;

  return copy.sort((a, b) => {
    if (sortBy === "runs") {
      return (
        b.runs - a.runs ||
        b.totalTokens - a.totalTokens ||
        a.model.localeCompare(b.model)
      );
    }
    if (sortBy === "evidence") {
      return (
        safeEvidence(b.avgEvidencePct) - safeEvidence(a.avgEvidencePct) ||
        safeEvidence(b.passRatePct) - safeEvidence(a.passRatePct) ||
        b.totalTokens - a.totalTokens ||
        a.model.localeCompare(b.model)
      );
    }
    if (sortBy === "cost") {
      return (
        safeCost(b.estimatedCostUsd) - safeCost(a.estimatedCostUsd) ||
        b.totalTokens - a.totalTokens ||
        a.model.localeCompare(b.model)
      );
    }
    return (
      b.totalTokens - a.totalTokens ||
      b.runs - a.runs ||
      a.model.localeCompare(b.model)
    );
  });
}

export type SpendRunSortMode = "newest" | "tokens" | "cost";

const RUN_SORT_OPTIONS: readonly {
  id: SpendRunSortMode;
  label: string;
}[] = [
  { id: "newest", label: "Newest" },
  { id: "tokens", label: "Most Tokens" },
  { id: "cost", label: "Highest Cost" },
];

function compareRunTimestampsDesc(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  const aValid = Number.isFinite(ta);
  const bValid = Number.isFinite(tb);
  if (aValid && bValid) return tb - ta;
  if (aValid !== bValid) return bValid ? 1 : -1;
  return 0;
}

/**
 * Pure, non-mutating search filter & 3-lens sorter for Recent Runs lines
 * (Newest, Most Tokens, Highest Cost). Matches trimmed case-insensitive query
 * across `ticker` and `model`. Always returns a fresh array.
 */
export function filterAndSortSpendLines(
  lines: readonly SpendLine[],
  query: string,
  sortBy: SpendRunSortMode = "newest",
): SpendLine[] {
  const normalizedQuery = query.trim().toLowerCase();
  const indexed = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => {
      if (!normalizedQuery) return true;
      const ticker = (line.ticker ?? "").toLowerCase();
      const model = (line.model ?? "").toLowerCase();
      return ticker.includes(normalizedQuery) || model.includes(normalizedQuery);
    });

  if (indexed.length <= 1) {
    return indexed.map((entry) => entry.line);
  }

  const safeTokens = (value: number): number =>
    Number.isFinite(value) ? value : 0;

  indexed.sort((a, b) => {
    if (sortBy === "tokens") {
      return (
        safeTokens(b.line.totalTokens) - safeTokens(a.line.totalTokens) ||
        compareRunTimestampsDesc(a.line.createdAt, b.line.createdAt) ||
        a.line.ticker.localeCompare(b.line.ticker) ||
        a.index - b.index
      );
    }

    if (sortBy === "cost") {
      const aPriced =
        a.line.estimatedCostUsd != null &&
        Number.isFinite(a.line.estimatedCostUsd);
      const bPriced =
        b.line.estimatedCostUsd != null &&
        Number.isFinite(b.line.estimatedCostUsd);
      if (aPriced !== bPriced) return bPriced ? 1 : -1;
      const costDiff =
        aPriced && bPriced
          ? (b.line.estimatedCostUsd as number) -
            (a.line.estimatedCostUsd as number)
          : 0;
      return (
        costDiff ||
        safeTokens(b.line.totalTokens) - safeTokens(a.line.totalTokens) ||
        compareRunTimestampsDesc(a.line.createdAt, b.line.createdAt) ||
        a.line.ticker.localeCompare(b.line.ticker) ||
        a.index - b.index
      );
    }

    return (
      compareRunTimestampsDesc(a.line.createdAt, b.line.createdAt) ||
      a.index - b.index
    );
  });

  return indexed.map((entry) => entry.line);
}

const ACTIVE_SPEND_SCOPE_LABEL = "All Recorded Runs";

type SpendTimeRange = "all" | "30d" | "7d" | "24h";
type SpendTierFilter = "all" | "local" | "cloud";

const TIME_RANGE_OPTIONS: readonly {
  id: SpendTimeRange;
  label: string;
  scopeLabel: string;
  days: number | null;
}[] = [
  { id: "all", label: "All time", scopeLabel: ACTIVE_SPEND_SCOPE_LABEL, days: null },
  { id: "30d", label: "30d", scopeLabel: "Last 30 Days", days: 30 },
  { id: "7d", label: "7d", scopeLabel: "Last 7 Days", days: 7 },
  { id: "24h", label: "24h", scopeLabel: "Last 24 Hours", days: 1 },
];

const TIER_FILTER_OPTIONS: readonly {
  id: SpendTierFilter;
  label: string;
}[] = [
  { id: "all", label: "All tiers" },
  { id: "local", label: "Local $0.00" },
  { id: "cloud", label: "Cloud" },
];

function formatCostUsdNonNegative(value: number): string {
  return formatCostUsd(Math.max(0, value));
}

function formatRoundedTokens(value: number): string {
  return formatTokens(Math.max(0, Math.round(value)));
}

export type CloudBenchmarkId = "gpt-4o" | "claude-sonnet" | "gemini-pro";

export interface CloudBenchmarkRate {
  id: CloudBenchmarkId;
  label: string;
  provider: string;
  inputPer1M: number;
  outputPer1M: number;
}

export const CLOUD_BENCHMARK_RATES: Record<CloudBenchmarkId, CloudBenchmarkRate> = {
  "gpt-4o": {
    id: "gpt-4o",
    label: "GPT-4o",
    provider: "OpenAI",
    inputPer1M: 2.5,
    outputPer1M: 10.0,
  },
  "claude-sonnet": {
    id: "claude-sonnet",
    label: "Claude Sonnet",
    provider: "Anthropic",
    inputPer1M: 3.0,
    outputPer1M: 15.0,
  },
  "gemini-pro": {
    id: "gemini-pro",
    label: "Gemini Pro",
    provider: "Google",
    inputPer1M: 1.25,
    outputPer1M: 10.0,
  },
};

const CLOUD_BENCHMARK_ORDER: readonly CloudBenchmarkId[] = [
  "gpt-4o",
  "claude-sonnet",
  "gemini-pro",
];

export type SpendWorkspaceTab = "overview" | "ledger";

export const DEFAULT_VISIBLE_SPEND_RUNS = 10;

const SPEND_WORKSPACE_TABS: ReadonlyArray<{
  id: SpendWorkspaceTab;
  label: string;
  testId: string;
}> = [
  {
    id: "overview",
    label: "Overview & Models",
    testId: "spend-tab-overview",
  },
  {
    id: "ledger",
    label: "Run Ledger & Pace",
    testId: "spend-tab-ledger",
  },
];

export const SAVINGS_MONTHLY_PACE_PRESETS = [10, 30, 100] as const;
export type SavingsMonthlyPace = (typeof SAVINGS_MONTHLY_PACE_PRESETS)[number];

const ANALYSTS_PER_TICKER = 4;
const DEFAULT_SAVINGS_PACE_TICKERS: SavingsMonthlyPace = 30;
const MIN_SAVINGS_PACE_TICKERS = 1;
const MAX_SAVINGS_PACE_TICKERS = 500;
const DEFAULT_USD_HKD_FX = 7.8;
const MASKED_DOLLARS = "••••";

function normalizeMonthlyPaceTickers(value: number): number {
  if (!Number.isFinite(value) || value < MIN_SAVINGS_PACE_TICKERS) {
    return DEFAULT_SAVINGS_PACE_TICKERS;
  }
  return Math.min(MAX_SAVINGS_PACE_TICKERS, Math.round(value));
}

export interface CloudSubscriptionTier {
  readonly id: "pro-20" | "ultra-200";
  readonly label: string;
  readonly monthlyUsd: number;
}

export type CloudSubscriptionTierId = CloudSubscriptionTier["id"];

export const CLOUD_SUBSCRIPTION_TIERS: readonly CloudSubscriptionTier[] = [
  { id: "pro-20", label: "Pro AI Plan", monthlyUsd: 20 },
  { id: "ultra-200", label: "Ultra AI Plan", monthlyUsd: 200 },
] as const;

export interface CloudSubscriptionPaybackItem {
  id: CloudSubscriptionTierId;
  label: string;
  monthlyUsd: number;
  monthlyHkd: number;
  coveragePct: number;
  isFullyCovered: boolean;
  paybackDays: number | null;
  monthlyMultiple: number;
  summaryText: string;
}

/**
 * Pure break-even calculator translating projected monthly local Ollama savings
 * into cloud AI subscription coverage percentage, payback days, and multiples.
 */
export function computeCloudSubscriptionPayback(
  projectedMonthlyDeskUsd: number,
  usdHkdFx = DEFAULT_USD_HKD_FX,
): CloudSubscriptionPaybackItem[] {
  const safeFx =
    Number.isFinite(usdHkdFx) && usdHkdFx > 0 ? usdHkdFx : DEFAULT_USD_HKD_FX;
  const safeProjected =
    Number.isFinite(projectedMonthlyDeskUsd) && projectedMonthlyDeskUsd > 0
      ? projectedMonthlyDeskUsd
      : 0;

  return CLOUD_SUBSCRIPTION_TIERS.map((tier) => {
    const monthlyHkd = tier.monthlyUsd * safeFx;
    const coveragePct =
      safeProjected > 0 ? Math.max(0, (safeProjected / tier.monthlyUsd) * 100) : 0;
    const isFullyCovered = safeProjected >= tier.monthlyUsd;
    const paybackDays =
      safeProjected > 0 ? (tier.monthlyUsd / safeProjected) * 30 : null;
    const monthlyMultiple = safeProjected > 0 ? safeProjected / tier.monthlyUsd : 0;
    const formatTierUsd = `$${tier.monthlyUsd.toLocaleString("en-US")}`;

    let summaryText: string;
    if (safeProjected <= 0 || paybackDays === null) {
      summaryText = "Run local boards to measure";
    } else if (isFullyCovered) {
      const daysText =
        paybackDays < 1 ? "<1 day" : `${paybackDays.toFixed(1)} days`;
      summaryText = `Covers ${formatTierUsd}/mo in ${daysText} (${monthlyMultiple.toFixed(1)}×/mo)`;
    } else {
      summaryText = `Covers ${Math.round(coveragePct)}% of ${formatTierUsd}/mo`;
    }

    return {
      id: tier.id,
      label: tier.label,
      monthlyUsd: tier.monthlyUsd,
      monthlyHkd,
      coveragePct,
      isFullyCovered,
      paybackDays,
      monthlyMultiple,
      summaryText,
    };
  });
}

export interface LocalOllamaSavings {
  benchmarkId: CloudBenchmarkId;
  benchmarkLabel: string;
  inputPer1M: number;
  outputPer1M: number;
  usdHkdFx: number;
  tickersPerMonth: number;
  localRuns: number;
  totalRecordedRuns: number;
  localPromptTokens: number;
  localCompletionTokens: number;
  localTotalTokens: number;
  savedUsd: number;
  savedHkd: number;
  avgSavedPerRunUsd: number;
  projectedMonthlyDeskUsd: number;
  projectedMonthlyDeskHkd: number;
  projectedAnnualDeskUsd: number;
  projectedAnnualDeskHkd: number;
}

/**
 * Pure formatter for the Local Zero-Cost Run Share pill & ROI Markdown line.
 * Returns null when no recorded runs exist or 0 local runs exist (zero noise).
 * Strips `$0.00` cleanly when `hideDollars` is active.
 */
export function formatLocalZeroCostShareLabel(
  localRuns: number,
  totalRuns: number,
  hideDollars = false,
): string | null {
  if (
    !Number.isFinite(localRuns) ||
    !Number.isFinite(totalRuns) ||
    totalRuns <= 0 ||
    localRuns <= 0
  ) {
    return null;
  }
  const safeTotal = Math.round(totalRuns);
  const safeLocal = Math.min(safeTotal, Math.round(localRuns));
  const sharePct =
    safeLocal === safeTotal
      ? 100
      : Math.min(99, Math.max(1, Math.round((safeLocal / safeTotal) * 100)));
  const runNoun = safeTotal === 1 ? "run" : "runs";
  const prefix = hideDollars ? `${sharePct}% local` : `${sharePct}% local $0.00`;
  return `${prefix} · ${safeLocal.toLocaleString("en-US")}/${safeTotal.toLocaleString("en-US")} ${runNoun}`;
}

function formatSavingsUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "$0.00";
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatSavingsHkd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "HK$0.00";
  if (value < 0.01) return `HK$${value.toFixed(4)}`;
  return `HK$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Pure counterfactual calculator estimating cloud API spend avoided by running
 * local zero-cost Ollama models across recorded analysis runs.
 */
export function computeLocalOllamaSavings(
  lines: readonly SpendLine[],
  benchmarkId: CloudBenchmarkId,
  usdHkdFx = DEFAULT_USD_HKD_FX,
  tickersPerMonth: number = DEFAULT_SAVINGS_PACE_TICKERS,
): LocalOllamaSavings {
  const rate = CLOUD_BENCHMARK_RATES[benchmarkId];
  const safeFx = Number.isFinite(usdHkdFx) && usdHkdFx > 0 ? usdHkdFx : DEFAULT_USD_HKD_FX;
  const safeTickersPerMonth = normalizeMonthlyPaceTickers(tickersPerMonth);
  const monthlySpecialistRuns = safeTickersPerMonth * ANALYSTS_PER_TICKER;

  let totalRecordedRuns = 0;
  let localRuns = 0;
  let localPromptTokens = 0;
  let localCompletionTokens = 0;

  for (const line of lines) {
    if (!line.recorded) continue;
    totalRecordedRuns += 1;
    if (!isLocalZeroCostModel(line.model)) continue;
    localRuns += 1;
    localPromptTokens += Math.max(
      0,
      Number.isFinite(line.promptTokens) ? line.promptTokens : 0,
    );
    localCompletionTokens += Math.max(
      0,
      Number.isFinite(line.completionTokens) ? line.completionTokens : 0,
    );
  }

  const localTotalTokens = localPromptTokens + localCompletionTokens;
  const savedUsd =
    (localPromptTokens / 1_000_000) * rate.inputPer1M +
    (localCompletionTokens / 1_000_000) * rate.outputPer1M;
  const savedHkd = savedUsd * safeFx;
  const avgSavedPerRunUsd = localRuns > 0 ? savedUsd / localRuns : 0;
  const projectedMonthlyDeskUsd =
    localRuns > 0 ? avgSavedPerRunUsd * monthlySpecialistRuns : 0;
  const projectedMonthlyDeskHkd = projectedMonthlyDeskUsd * safeFx;
  const projectedAnnualDeskUsd = projectedMonthlyDeskUsd * 12;
  const projectedAnnualDeskHkd = projectedMonthlyDeskHkd * 12;

  return {
    benchmarkId,
    benchmarkLabel: rate.label,
    inputPer1M: rate.inputPer1M,
    outputPer1M: rate.outputPer1M,
    usdHkdFx: safeFx,
    tickersPerMonth: safeTickersPerMonth,
    localRuns,
    totalRecordedRuns,
    localPromptTokens,
    localCompletionTokens,
    localTotalTokens,
    savedUsd,
    savedHkd,
    avgSavedPerRunUsd,
    projectedMonthlyDeskUsd,
    projectedMonthlyDeskHkd,
    projectedAnnualDeskUsd,
    projectedAnnualDeskHkd,
  };
}

export interface OllamaSavingsBriefMarkdownOptions {
  /** When true, masks personal saved USD & HKD amounts with `••••` while preserving token counts and published benchmark list rates. */
  redactDollars?: boolean;
}

/**
 * Build a shareable Markdown cost-savings proof brief comparing $0.00 local
 * Ollama runs against published cloud API list rates.
 */
export function buildOllamaSavingsBriefMarkdown(
  savings: LocalOllamaSavings,
  benchmarkLabel?: string,
  options?: OllamaSavingsBriefMarkdownOptions,
): string {
  const redactDollars = Boolean(options?.redactDollars);
  const resolvedLabel = (benchmarkLabel ?? savings.benchmarkLabel).trim() || savings.benchmarkLabel;
  const runNoun = savings.localRuns === 1 ? "local run" : "local runs";
  const rateText = `$${savings.inputPer1M.toFixed(2)}/1M in · $${savings.outputPer1M.toFixed(2)}/1M out`;
  const paceTickers = normalizeMonthlyPaceTickers(savings.tickersPerMonth);

  const estimatedSavedCell = redactDollars
    ? `${MASKED_DOLLARS} (~${MASKED_DOLLARS} at ${savings.usdHkdFx.toFixed(2)} USD/HKD)`
    : `${formatSavingsUsd(savings.savedUsd)} (~${formatSavingsHkd(savings.savedHkd)} at ${savings.usdHkdFx.toFixed(2)} USD/HKD)`;
  const avgSavedCell = redactDollars
    ? `${MASKED_DOLLARS} / run`
    : `${formatSavingsUsd(savings.avgSavedPerRunUsd)} / run`;
  const projectedMonthlyCell = redactDollars
    ? `${MASKED_DOLLARS} / mo (~${MASKED_DOLLARS} / mo)`
    : `${formatSavingsUsd(savings.projectedMonthlyDeskUsd)} / mo (~${formatSavingsHkd(savings.projectedMonthlyDeskHkd)} / mo)`;

  const lines: string[] = [
    "# MarketPulse Local Ollama Cloud-API Savings Proof",
    "",
    `- **Cloud Benchmark:** ${escapeMarkdownCell(resolvedLabel)} (${rateText} published list rates)`,
    "- **Local Marginal API Spend:** $0.00 paid locally (Zero-Key Local Ollama)",
    ...(redactDollars
      ? [
          "",
          `> Privacy mask active — personal dollar savings redacted (${MASKED_DOLLARS}).`,
        ]
      : []),
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Estimated Saved vs ${escapeMarkdownCell(resolvedLabel)} | ${estimatedSavedCell} |`,
    `| Local Tokens Processed | ${savings.localRuns.toLocaleString("en-US")} ${runNoun} · ${formatTokens(savings.localPromptTokens)} in / ${formatTokens(savings.localCompletionTokens)} out (${formatTokens(savings.localTotalTokens)} total) |`,
    `| Avg Saved per Local Run | ${avgSavedCell} |`,
    `| Est. 30-day desk pace (${paceTickers} tickers × 4 analysts) | ${projectedMonthlyCell} |`,
    "",
    "> Generated by MarketPulse · Zero-Key Local Inference Advantage (published cloud list-rate estimate).",
  ];

  return lines.join("\n");
}

export interface OllamaSavingsRoiMarkdownParams {
  savings: LocalOllamaSavings;
  benchmarkLabel: string;
  tickersPerMonth: number;
  usdPer1MIn: number;
  usdPer1MOut: number;
  /** Optional total recorded runs override for computing Local Zero-Cost Run Share. */
  totalRecordedRuns?: number;
  /** When true, masks personal saved USD & HKD amounts with `••••` while preserving token counts, desk pace, and published benchmark list rates. */
  redactDollars?: boolean;
}

/**
 * Build an executive Markdown ROI summary table comparing $0.00 local Ollama
 * execution against published cloud-API list rates at a chosen monthly desk pace.
 */
export function buildOllamaSavingsRoiMarkdown(
  params: OllamaSavingsRoiMarkdownParams,
): string {
  const { savings } = params;
  const redactDollars = Boolean(params.redactDollars);
  const resolvedLabel = params.benchmarkLabel.trim() || savings.benchmarkLabel;
  const safeFx =
    Number.isFinite(savings.usdHkdFx) && savings.usdHkdFx > 0
      ? savings.usdHkdFx
      : DEFAULT_USD_HKD_FX;
  const safeTickersPerMonth =
    Number.isFinite(params.tickersPerMonth) &&
    params.tickersPerMonth >= MIN_SAVINGS_PACE_TICKERS
      ? Math.min(MAX_SAVINGS_PACE_TICKERS, Math.round(params.tickersPerMonth))
      : normalizeMonthlyPaceTickers(savings.tickersPerMonth);
  const basePace = normalizeMonthlyPaceTickers(savings.tickersPerMonth);
  const safeIn = Number.isFinite(params.usdPer1MIn) ? params.usdPer1MIn : savings.inputPer1M;
  const safeOut = Number.isFinite(params.usdPer1MOut) ? params.usdPer1MOut : savings.outputPer1M;

  const projectedMonthlyUsd =
    safeTickersPerMonth === basePace
      ? savings.projectedMonthlyDeskUsd
      : savings.localRuns > 0 && Number.isFinite(savings.avgSavedPerRunUsd)
        ? savings.avgSavedPerRunUsd * safeTickersPerMonth * ANALYSTS_PER_TICKER
        : savings.projectedMonthlyDeskUsd * (safeTickersPerMonth / basePace);
  const projectedMonthlyHkd =
    safeTickersPerMonth === basePace
      ? savings.projectedMonthlyDeskHkd
      : projectedMonthlyUsd * safeFx;
  const projectedAnnualUsd = projectedMonthlyUsd * 12;
  const projectedAnnualHkd = projectedMonthlyHkd * 12;
  const monthlyRuns = safeTickersPerMonth * ANALYSTS_PER_TICKER;

  const avoidedCell = redactDollars
    ? `${MASKED_DOLLARS} (~${MASKED_DOLLARS}, $0.00 paid locally)`
    : `${formatSavingsUsd(savings.savedUsd)} (~${formatSavingsHkd(savings.savedHkd)}, $0.00 paid locally)`;
  const monthlyCell = redactDollars
    ? `${MASKED_DOLLARS}/mo (~${MASKED_DOLLARS}/mo)`
    : `${formatSavingsUsd(projectedMonthlyUsd)}/mo (~${formatSavingsHkd(projectedMonthlyHkd)}/mo)`;
  const annualCell = redactDollars
    ? `${MASKED_DOLLARS}/yr (~${MASKED_DOLLARS}/yr)`
    : `${formatSavingsUsd(projectedAnnualUsd)}/yr (~${formatSavingsHkd(projectedAnnualHkd)}/yr)`;

  const resolvedTotalRuns =
    params.totalRecordedRuns != null &&
    Number.isFinite(params.totalRecordedRuns) &&
    params.totalRecordedRuns > 0
      ? Math.max(savings.localRuns, Math.round(params.totalRecordedRuns))
      : Math.max(savings.localRuns, savings.totalRecordedRuns || 0);
  const localZeroCostShareCell = formatLocalZeroCostShareLabel(
    savings.localRuns,
    resolvedTotalRuns,
    redactDollars,
  );

  const lines: string[] = [
    `# Local Ollama $0.00 Cloud-API Savings ROI (vs ${escapeMarkdownCell(resolvedLabel)})`,
    "",
    `- **Cloud Benchmark:** ${escapeMarkdownCell(resolvedLabel)} ($${safeIn.toFixed(2)}/1M in · $${safeOut.toFixed(2)}/1M out)`,
    "- **Local Execution Cost:** $0.00 paid locally",
    ...(redactDollars
      ? [
          "",
          `> Privacy mask active — personal dollar savings redacted (${MASKED_DOLLARS}).`,
        ]
      : []),
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Actual Local Runs | ${savings.localRuns.toLocaleString("en-US")} |`,
    ...(localZeroCostShareCell
      ? [`| Local Zero-Cost Run Share | ${escapeMarkdownCell(localZeroCostShareCell)} |`]
      : []),
    `| Local Tokens Processed | ${formatTokens(savings.localTotalTokens)} (${formatTokens(savings.localPromptTokens)} in / ${formatTokens(savings.localCompletionTokens)} out) |`,
    `| Actual Cloud Cost Avoided | ${avoidedCell} |`,
    `| Monthly Desk Pace | ${safeTickersPerMonth.toLocaleString("en-US")} tickers × ${ANALYSTS_PER_TICKER} analysts (${monthlyRuns.toLocaleString("en-US")} specialist runs/mo) |`,
    `| 30-Day Projected Savings | ${monthlyCell} |`,
    `| 12-Month Annualized Savings | ${annualCell} |`,
    "",
    `> Generated by MarketPulse · Counterfactual cloud-API ROI at ${safeFx.toFixed(2)} USD/HKD.`,
  ];

  return lines.join("\n");
}

interface SpendKpiCardProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  adornment?: ReactNode;
  testId?: string;
}

function SpendKpiCard({ label, value, sub, adornment, testId }: SpendKpiCardProps) {
  const magneticProps = useMagneticPointerProps<HTMLDivElement>();
  return (
    <div
      data-testid={testId}
      {...magneticProps}
      className="al-magnetic-card flex min-w-0 flex-col gap-1 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)]"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="al-eyebrow">{label}</span>
        {adornment ? <div className="shrink-0">{adornment}</div> : null}
      </div>
      <div
        className="font-heading text-2xl font-extrabold tracking-tight tabular-nums"
        style={{ color: "var(--al-on-surface)" }}
      >
        {value}
      </div>
      {sub ? (
        <div className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
          {sub}
        </div>
      ) : null}
    </div>
  );
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function copyWithFocusedTextareaFallback(text: string): boolean {
  if (typeof document === "undefined" || !text) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

export interface SpendSummaryMarkdownOptions {
  /** Precomputed model breakdown rows; computed from summary.lines when omitted. */
  breakdown?: readonly ModelBreakdownItem[];
  /** ISO YYYY-MM-DD date stamp override for deterministic output. */
  dateStamp?: string;
  /** When true, masks personal spend dollar figures with `••••` while preserving token counts and percentages. */
  redactDollars?: boolean;
}

/**
 * Build a crisp institutional Markdown Token Spend & Cost Accounting brief.
 * Pure & deterministic: performs no network I/O and invents no figures.
 */
export function buildSpendSummaryMarkdown(
  summary: SpendSummary,
  options?: SpendSummaryMarkdownOptions,
): string {
  const redactDollars = Boolean(options?.redactDollars);
  const dateStamp = options?.dateStamp ?? new Date().toISOString().slice(0, 10);
  const recordedLines = summary.lines.filter((line) => line.recorded);
  const zeroCostRuns = recordedLines.filter((line) => line.estimatedCostUsd === 0).length;
  const pricedCloudRuns = recordedLines.filter(
    (line) => line.estimatedCostUsd != null && line.estimatedCostUsd > 0,
  ).length;
  const unpricedRuns = recordedLines.filter((line) => line.estimatedCostUsd == null).length;
  const localZeroCostTokens = recordedLines.reduce(
    (sum, line) => (isLocalZeroCostModel(line.model) ? sum + line.totalTokens : sum),
    0,
  );
  const localZeroCostTokenSharePct =
    summary.totalTokens > 0 ? (localZeroCostTokens / summary.totalTokens) * 100 : 0;
  const localTokenShareText = formatTokenSharePct(
    localZeroCostTokenSharePct,
    localZeroCostTokens,
  );

  let spendValue = redactDollars ? MASKED_DOLLARS : formatCostUsd(summary.estimatedCostUsd);
  if (summary.recordedRuns > 0) {
    if (summary.hasUnknownPrice) {
      spendValue = redactDollars
        ? `${MASKED_DOLLARS} (unpriced models excluded)`
        : `${formatCostUsd(summary.estimatedCostUsd)} (unpriced models excluded)`;
    } else if (summary.estimatedCostUsd === 0) {
      spendValue = redactDollars
        ? `${MASKED_DOLLARS} (100% local zero-cost)`
        : "$0.00 (100% local zero-cost)";
    } else {
      const avgPerRun = summary.estimatedCostUsd / summary.recordedRuns;
      spendValue = redactDollars
        ? `${MASKED_DOLLARS} (avg ${MASKED_DOLLARS} / run)`
        : `${formatCostUsd(summary.estimatedCostUsd)} (avg ${formatCostUsd(avgPerRun)} / run)`;
    }
  }

  const totalCards = summary.lines.length;
  const runsValue =
    summary.unrecordedRuns > 0
      ? `${summary.recordedRuns.toLocaleString("en-US")} recorded (${totalCards.toLocaleString("en-US")} total ${totalCards === 1 ? "card" : "cards"} · ${summary.unrecordedRuns.toLocaleString("en-US")} unrecorded)`
      : `${summary.recordedRuns.toLocaleString("en-US")} recorded (${totalCards.toLocaleString("en-US")} total ${totalCards === 1 ? "card" : "cards"})`;

  const tokensValue = `${formatTokens(summary.totalTokens)} (${formatTokens(summary.promptTokens)} in · ${formatTokens(summary.completionTokens)} out)`;

  const splitValue = `${zeroCostRuns.toLocaleString("en-US")} local $0.00 (${localTokenShareText} of tokens) vs ${pricedCloudRuns.toLocaleString("en-US")} priced cloud${
    unpricedRuns > 0 ? ` · ${unpricedRuns.toLocaleString("en-US")} unpriced` : ""
  }`;

  const lines: string[] = [
    `# MarketPulse Token Spend & Cost Accounting (${dateStamp})`,
    "",
    ...(redactDollars
      ? [
          `> Privacy mask active — personal spend dollar amounts redacted (${MASKED_DOLLARS}).`,
          "",
        ]
      : []),
    "| Metric | Value |",
    "| --- | --- |",
    `| Total Estimated Spend | ${escapeMarkdownCell(spendValue)} |`,
    `| Total Runs / Cards | ${escapeMarkdownCell(runsValue)} |`,
    `| Total Tokens | ${escapeMarkdownCell(tokensValue)} |`,
    `| Local $0.00 Runs vs Priced Cloud Runs | ${escapeMarkdownCell(splitValue)} |`,
  ];

  const resolvedBreakdown =
    options?.breakdown ?? buildModelBreakdown(summary.lines, summary.totalTokens);
  const topGroups = resolvedBreakdown.slice(0, 8);

  if (topGroups.length > 0) {
    lines.push(
      "",
      "## Top Models Breakdown",
      "",
      "| Group | Calls | Tokens | Est. Cost |",
      "| --- | --- | --- | --- |",
    );

    for (const item of topGroups) {
      const costText =
        item.estimatedCostUsd == null
          ? "n/a"
          : redactDollars
            ? item.isZeroCost && isLocalZeroCostModel(item.model)
              ? `${MASKED_DOLLARS} (local)`
              : MASKED_DOLLARS
            : item.isZeroCost && isLocalZeroCostModel(item.model)
              ? "$0.00 (local)"
              : formatCostUsd(item.estimatedCostUsd);
      const tokensText = `${formatTokens(item.totalTokens)} (${item.exactSharePct.toFixed(1)}%)`;
      lines.push(
        `| ${escapeMarkdownCell(item.model)} | ${item.runs.toLocaleString("en-US")} | ${tokensText} | ${costText} |`,
      );
    }
  }

  lines.push(
    "",
    "> Generated by MarketPulse · Real-time LLM Token & Cost Accounting.",
  );

  return lines.join("\n");
}

function buildModelBreakdown(
  lines: SpendLine[],
  totalTokens: number,
  cards: SignalCard[] = [],
): ModelBreakdownItem[] {
  const cardById = new Map<number, SignalCard>();
  for (const card of cards) {
    cardById.set(card.id, card);
  }

  const buckets = new Map<
    string,
    {
      runs: number;
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      costSum: number;
      pricedRuns: number;
      zeroCostRuns: number;
      unpricedRuns: number;
      confidenceSum: number;
      confidenceCount: number;
      validatedRuns: number;
      passedRuns: number;
    }
  >();

  for (const line of lines) {
    if (!line.recorded) continue;
    const key = line.model || "Unspecified model";
    const bucket = buckets.get(key) ?? {
      runs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      costSum: 0,
      pricedRuns: 0,
      zeroCostRuns: 0,
      unpricedRuns: 0,
      confidenceSum: 0,
      confidenceCount: 0,
      validatedRuns: 0,
      passedRuns: 0,
    };
    bucket.runs += 1;
    bucket.promptTokens += line.promptTokens;
    bucket.completionTokens += line.completionTokens;
    bucket.totalTokens += line.totalTokens;
    if (line.estimatedCostUsd == null) {
      bucket.unpricedRuns += 1;
    } else {
      bucket.pricedRuns += 1;
      bucket.costSum += line.estimatedCostUsd;
      if (line.estimatedCostUsd === 0) bucket.zeroCostRuns += 1;
    }
    const card = cardById.get(line.id);
    if (card) {
      const confPct = normalizeConfidencePct(card.confidence);
      if (confPct != null) {
        bucket.confidenceSum += confPct;
        bucket.confidenceCount += 1;
      }
      const validation = card.validation_score?.trim().toUpperCase();
      if (validation) {
        bucket.validatedRuns += 1;
        if (validation === "PASSED") {
          bucket.passedRuns += 1;
        }
      }
    }
    buckets.set(key, bucket);
  }

  const sorted = Array.from(buckets.entries())
    .map(([model, bucket]) => {
      const exactSharePct = totalTokens > 0 ? (bucket.totalTokens / totalTokens) * 100 : 0;
      return {
        model,
        runs: bucket.runs,
        promptTokens: bucket.promptTokens,
        completionTokens: bucket.completionTokens,
        totalTokens: bucket.totalTokens,
        estimatedCostUsd: bucket.pricedRuns > 0 ? bucket.costSum : null,
        isZeroCost:
          bucket.pricedRuns > 0 && bucket.zeroCostRuns === bucket.runs && bucket.costSum === 0,
        hasUnpriced: bucket.unpricedRuns > 0,
        sharePct: Math.round(exactSharePct),
        exactSharePct,
        avgEvidencePct:
          bucket.confidenceCount > 0
            ? Math.round(bucket.confidenceSum / bucket.confidenceCount)
            : null,
        passRatePct:
          bucket.validatedRuns > 0
            ? Math.round((bucket.passedRuns / bucket.validatedRuns) * 100)
            : null,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens || b.runs - a.runs);

  return sorted.map((item, idx) => ({
    ...item,
    color:
      sorted.length === 1 && item.isZeroCost
        ? "#5c8a72"
        : MODEL_SHARE_COLORS[idx % MODEL_SHARE_COLORS.length],
  }));
}

function RunRow({
  line,
  isByoModel,
  hideDollars = false,
}: {
  line: SpendLine;
  isByoModel: boolean;
  hideDollars?: boolean;
}) {
  const isZeroCost = line.recorded && line.estimatedCostUsd === 0;
  const isLocal = isZeroCost && isLocalZeroCostModel(line.model);
  const isUnpriced = line.recorded && line.estimatedCostUsd == null;

  return (
    <li
      data-testid="spend-run-row"
      data-run-ticker={line.ticker}
      className="al-row-interactive border-b border-[var(--al-outline)] last:border-b-0"
    >
      <Link
        href={`/signals/${line.id}`}
        className="group flex items-start justify-between gap-3 px-4 py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--al-gold)]"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold tracking-tight text-[var(--al-on-surface)] transition-colors duration-150 group-hover:text-[var(--al-gold)]">
              {line.ticker}
            </span>
            {line.model ? (
              <span className="max-w-full truncate rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                {line.model}
              </span>
            ) : null}
            {isZeroCost ? (
              <Pill variant="gray" className="normal-case">
                {isLocal ? "Local" : "Zero-cost"}
              </Pill>
            ) : null}
            {isByoModel ? (
              <Pill variant="gold" className="normal-case">
                <KeyRound className="size-2.5" aria-hidden />
                BYO key
              </Pill>
            ) : null}
            {isUnpriced ? (
              <Pill variant="amber" className="normal-case">Unpriced</Pill>
            ) : null}
            {!line.recorded ? (
              <Pill variant="gray" className="normal-case">Not recorded</Pill>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            <span className="tabular-nums">{formatWhen(line.createdAt)}</span>
            {line.recorded ? (
              <>
                <span aria-hidden>·</span>
                <span className="font-mono tabular-nums">
                  {formatTokens(line.promptTokens)} in · {formatTokens(line.completionTokens)} out
                </span>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5 text-right">
          <div>
            <div
              data-testid={`spend-run-cost-${line.id}`}
              data-masked={
                hideDollars && line.recorded && line.estimatedCostUsd != null
                  ? "true"
                  : "false"
              }
              className="font-mono text-sm font-bold tabular-nums"
              style={{
                color: line.recorded
                  ? "var(--al-on-surface)"
                  : "var(--al-on-surface-muted)",
              }}
            >
              {!line.recorded
                ? "—"
                : line.estimatedCostUsd == null
                  ? "n/a"
                  : hideDollars
                    ? MASKED_DOLLARS
                    : formatCostUsd(line.estimatedCostUsd)}
            </div>
            {line.recorded ? (
              <div className="font-mono text-[11px] tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
                {formatTokens(line.totalTokens)} tok
              </div>
            ) : null}
          </div>
          <ArrowUpRight
            className="size-4 shrink-0 text-[var(--al-on-surface-muted)] transition-all duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
            aria-hidden
          />
        </div>
      </Link>
    </li>
  );
}

export function SpendBoard() {
  const [activeTab, setActiveTab] = useState<SpendWorkspaceTab>("overview");
  const tabButtonRefs = useRef<
    Record<SpendWorkspaceTab, HTMLButtonElement | null>
  >({
    overview: null,
    ledger: null,
  });
  const [expandedRunsSignature, setExpandedRunsSignature] = useState<
    string | null
  >(null);
  const [hoveredModel, setHoveredModel] = useState<string | null>(null);
  const [modelSortBy, setModelSortBy] = useState<SpendModelSortMode>("tokens");
  const [runsSearch, setRunsSearch] = useState<string>("");
  const [runsSortBy, setRunsSortBy] = useState<SpendRunSortMode>("newest");
  const [timeRange, setTimeRange] = useState<SpendTimeRange>("all");
  const [rangeCutoffMs, setRangeCutoffMs] = useState<number | null>(null);
  const [tierFilter, setTierFilter] = useState<SpendTierFilter>("all");
  const [hideDollars, setHideDollars] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const copyBriefTimerRef = useRef<number | null>(null);
  const [savingsBenchmark, setSavingsBenchmark] = useState<CloudBenchmarkId>("gpt-4o");
  const [monthlyPace, setMonthlyPace] = useState<number>(DEFAULT_SAVINGS_PACE_TICKERS);
  const [lastPresetPace, setLastPresetPace] = useState<SavingsMonthlyPace>(
    DEFAULT_SAVINGS_PACE_TICKERS,
  );
  const [customPaceInput, setCustomPaceInput] = useState<string>("");
  const [copiedSavingsProof, setCopiedSavingsProof] = useState(false);
  const copySavingsTimerRef = useRef<number | null>(null);
  const [copiedSavingsRoi, setCopiedSavingsRoi] = useState(false);
  const copySavingsRoiTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyBriefTimerRef.current !== null) {
        window.clearTimeout(copyBriefTimerRef.current);
        copyBriefTimerRef.current = null;
      }
      if (copySavingsTimerRef.current !== null) {
        window.clearTimeout(copySavingsTimerRef.current);
        copySavingsTimerRef.current = null;
      }
      if (copySavingsRoiTimerRef.current !== null) {
        window.clearTimeout(copySavingsRoiTimerRef.current);
        copySavingsRoiTimerRef.current = null;
      }
    };
  }, []);

  const creds = useSyncExternalStore(
    subscribeStorage,
    getClientCredsSnapshot,
    getServerCredsSnapshot,
  );
  const hasByoKey = Boolean(creds.apiKey || creds.baseUrl);

  const signals = useQuery({
    queryKey: ["signals", "spend"],
    queryFn: fetchAllSignals,
  });

  const rawSignals = signals.data;
  const filteredSignals = useMemo(() => {
    if (!rawSignals) return null;
    if (rangeCutoffMs == null && tierFilter === "all") return rawSignals;
    return rawSignals.filter((card) => {
      if (rangeCutoffMs != null) {
        const ts = new Date(card.created_at).getTime();
        if (Number.isNaN(ts) || ts < rangeCutoffMs) return false;
      }
      if (tierFilter === "local") {
        return isLocalZeroCostModel(card.llm_model);
      }
      if (tierFilter === "cloud") {
        return !isLocalZeroCostModel(card.llm_model);
      }
      return true;
    });
  }, [rawSignals, rangeCutoffMs, tierFilter]);

  const summary: SpendSummary | null = useMemo(
    () => (filteredSignals ? summarizeSpend(filteredSignals) : null),
    [filteredSignals],
  );

  const breakdown = useMemo(
    () =>
      summary
        ? buildModelBreakdown(summary.lines, summary.totalTokens, filteredSignals ?? [])
        : [],
    [summary, filteredSignals],
  );

  const sortedModelBreakdown = useMemo(
    () => sortModelBreakdownItems(breakdown, modelSortBy),
    [breakdown, modelSortBy],
  );

  const activeRunsSearch =
    summary && summary.lines.length > 1 ? runsSearch : "";
  const trimmedRunsSearch = activeRunsSearch.trim();

  const visibleLines = useMemo(
    () =>
      summary
        ? filterAndSortSpendLines(summary.lines, activeRunsSearch, runsSortBy)
        : [],
    [summary, activeRunsSearch, runsSortBy],
  );

  const runsPaginationSignature = `${timeRange}|${tierFilter}|${trimmedRunsSearch.toLowerCase()}|${runsSortBy}|${summary?.lines.length ?? 0}`;
  const showAllRuns = expandedRunsSignature === runsPaginationSignature;
  const hasMoreRuns = visibleLines.length > DEFAULT_VISIBLE_SPEND_RUNS;
  const displayedRunLines =
    hasMoreRuns && !showAllRuns
      ? visibleLines.slice(0, DEFAULT_VISIBLE_SPEND_RUNS)
      : visibleLines;

  function handleSelectWorkspaceTab(next: SpendWorkspaceTab) {
    if (next === activeTab) return;
    playDeskSound("tick");
    setActiveTab(next);
  }

  function handleWorkspaceTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const currentIdx = SPEND_WORKSPACE_TABS.findIndex(
      (tab) => tab.id === activeTab,
    );
    if (currentIdx === -1) return;

    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % SPEND_WORKSPACE_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx =
        (currentIdx - 1 + SPEND_WORKSPACE_TABS.length) %
        SPEND_WORKSPACE_TABS.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = SPEND_WORKSPACE_TABS.length - 1;
    }

    if (nextIdx === null) return;
    event.preventDefault();
    const nextTab = SPEND_WORKSPACE_TABS[nextIdx];
    if (!nextTab) return;
    handleSelectWorkspaceTab(nextTab.id);
    tabButtonRefs.current[nextTab.id]?.focus();
  }

  const isCustomPaceActive = !(
    SAVINGS_MONTHLY_PACE_PRESETS as readonly number[]
  ).includes(monthlyPace);

  function handleCustomPaceChange(raw: string) {
    setCustomPaceInput(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setMonthlyPace(lastPresetPace);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < MIN_SAVINGS_PACE_TICKERS) {
      setMonthlyPace(lastPresetPace);
      return;
    }
    setMonthlyPace(Math.min(MAX_SAVINGS_PACE_TICKERS, Math.round(parsed)));
  }

  function handleCustomPaceBlur() {
    const trimmed = customPaceInput.trim();
    if (!trimmed) {
      setCustomPaceInput("");
      setMonthlyPace(lastPresetPace);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < MIN_SAVINGS_PACE_TICKERS) {
      setCustomPaceInput("");
      setMonthlyPace(lastPresetPace);
      return;
    }
    const clamped = Math.min(MAX_SAVINGS_PACE_TICKERS, Math.round(parsed));
    setMonthlyPace(clamped);
    setCustomPaceInput(String(clamped));
  }

  const localSavings = useMemo(
    () =>
      computeLocalOllamaSavings(
        summary?.lines ?? [],
        savingsBenchmark,
        DEFAULT_USD_HKD_FX,
        monthlyPace,
      ),
    [summary, savingsBenchmark, monthlyPace],
  );
  const subscriptionPayback = useMemo(
    () =>
      computeCloudSubscriptionPayback(
        localSavings.projectedMonthlyDeskUsd,
        localSavings.usdHkdFx,
      ),
    [localSavings.projectedMonthlyDeskUsd, localSavings.usdHkdFx],
  );
  const activeBenchmarkRate = CLOUD_BENCHMARK_RATES[savingsBenchmark];

  const activeRangeOpt =
    TIME_RANGE_OPTIONS.find((opt) => opt.id === timeRange) ?? TIME_RANGE_OPTIONS[0];
  const activeTierOpt =
    TIER_FILTER_OPTIONS.find((opt) => opt.id === tierFilter) ?? TIER_FILTER_OPTIONS[0];
  const hasActiveFilter = timeRange !== "all" || tierFilter !== "all";
  const activeScopeLabel = !hasActiveFilter
    ? ACTIVE_SPEND_SCOPE_LABEL
    : tierFilter === "all"
      ? activeRangeOpt.scopeLabel
      : timeRange === "all"
        ? activeTierOpt.label
        : `${activeRangeOpt.scopeLabel} · ${activeTierOpt.label}`;

  const now = new Date();
  const printDateStamp = now.toISOString().slice(0, 10);
  const isExportDisabled = signals.isLoading || !summary;

  async function handleCopySpendBrief() {
    if (!summary) return;
    playDeskSound("tick");
    const markdown = buildSpendSummaryMarkdown(summary, {
      breakdown,
      redactDollars: hideDollars,
    });
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!isMountedRef.current) return;
    setCopiedBrief(true);
    if (copyBriefTimerRef.current !== null) {
      window.clearTimeout(copyBriefTimerRef.current);
    }
    copyBriefTimerRef.current = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setCopiedBrief(false);
      copyBriefTimerRef.current = null;
    }, 2000);
  }

  async function handleCopySavingsRoi() {
    if (!summary || localSavings.localRuns <= 0) return;
    playDeskSound("tick");
    const markdown = buildOllamaSavingsRoiMarkdown({
      savings: localSavings,
      benchmarkLabel: activeBenchmarkRate.label,
      tickersPerMonth: monthlyPace,
      usdPer1MIn: activeBenchmarkRate.inputPer1M,
      usdPer1MOut: activeBenchmarkRate.outputPer1M,
      totalRecordedRuns: summary.recordedRuns,
      redactDollars: hideDollars,
    });
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!isMountedRef.current) return;
    setCopiedSavingsRoi(true);
    if (copySavingsRoiTimerRef.current !== null) {
      window.clearTimeout(copySavingsRoiTimerRef.current);
    }
    copySavingsRoiTimerRef.current = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setCopiedSavingsRoi(false);
      copySavingsRoiTimerRef.current = null;
    }, 1800);
  }

  async function handleCopySavingsProof() {
    if (!summary || localSavings.localRuns <= 0) return;
    playDeskSound("tick");
    const markdown = buildOllamaSavingsBriefMarkdown(
      localSavings,
      activeBenchmarkRate.label,
      { redactDollars: hideDollars },
    );
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!isMountedRef.current) return;
    setCopiedSavingsProof(true);
    if (copySavingsTimerRef.current !== null) {
      window.clearTimeout(copySavingsTimerRef.current);
    }
    copySavingsTimerRef.current = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setCopiedSavingsProof(false);
      copySavingsTimerRef.current = null;
    }, 2000);
  }

  function handlePrintSpend() {
    if (isExportDisabled) return;
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }
  const recordedLines = summary?.lines.filter((line) => line.recorded) ?? [];
  const todayLines = recordedLines.filter((line) => isSameDay(line.createdAt, now));
  const todayCost = sumCost(todayLines);
  const avgCostPerRun =
    summary && summary.recordedRuns > 0 ? summary.estimatedCostUsd / summary.recordedRuns : null;
  const allZeroCost =
    Boolean(summary && summary.recordedRuns > 0 && summary.estimatedCostUsd === 0 && !summary.hasUnknownPrice);
  const zeroCostRunCount = recordedLines.filter((line) => line.estimatedCostUsd === 0).length;
  const localZeroCostShareLabel = formatLocalZeroCostShareLabel(
    localSavings.localRuns,
    recordedLines.length,
    hideDollars,
  );
  const pricedLines = recordedLines.filter((line) => line.estimatedCostUsd != null);
  const pricedRunCount = pricedLines.length;
  const avgPricedRunCost =
    summary && pricedRunCount > 0 ? summary.estimatedCostUsd / pricedRunCount : null;
  const estFullBoardCost = avgPricedRunCost != null ? avgPricedRunCost * 4 : null;
  const localZeroCostTokens = recordedLines.reduce(
    (sum, line) => (isLocalZeroCostModel(line.model) ? sum + line.totalTokens : sum),
    0,
  );
  const localZeroCostTokenSharePct =
    summary && summary.totalTokens > 0
      ? (localZeroCostTokens / summary.totalTokens) * 100
      : 0;
  const pricedCloudRunCount = recordedLines.filter(
    (line) => line.estimatedCostUsd != null && line.estimatedCostUsd > 0,
  ).length;
  const hasMixedLocalAndCloud = zeroCostRunCount > 0 && pricedCloudRunCount > 0;
  const localZeroCostPct =
    hasMixedLocalAndCloud && recordedLines.length > 0
      ? Math.max(1, Math.round((zeroCostRunCount / recordedLines.length) * 100))
      : 0;
  const promptPct =
    summary && summary.totalTokens > 0
      ? Math.round((summary.promptTokens / summary.totalTokens) * 100)
      : 0;
  const maxModelTokens = breakdown.reduce((max, item) => Math.max(max, item.totalTokens), 0);
  const inspectedModel = breakdown.find((item) => item.model === hoveredModel) ?? null;
  const inspectedQuality = inspectedModel ? formatQualitySummary(inspectedModel) : null;

  const costQualityCallout = useMemo(() => {
    const localHighQuality = breakdown
      .filter(
        (item) =>
          item.isZeroCost &&
          isLocalZeroCostModel(item.model) &&
          item.avgEvidencePct != null &&
          item.avgEvidencePct >= 80,
      )
      .sort((a, b) => (b.avgEvidencePct ?? 0) - (a.avgEvidencePct ?? 0));
    const cloudModels = breakdown.filter(
      (item) => !item.isZeroCost && !isLocalZeroCostModel(item.model),
    );
    if (localHighQuality.length === 0 || cloudModels.length === 0) return null;
    const topLocal = localHighQuality[0];
    const cloudWithEvidence = cloudModels.filter((item) => item.avgEvidencePct != null);
    const cloudAvgPct =
      cloudWithEvidence.length > 0
        ? Math.round(
            cloudWithEvidence.reduce((sum, item) => sum + (item.avgEvidencePct ?? 0), 0) /
              cloudWithEvidence.length,
          )
        : null;
    return {
      localAvgPct: topLocal.avgEvidencePct as number,
      cloudAvgPct,
    };
  }, [breakdown]);

  return (
    <div className="min-w-0 max-w-full space-y-6">
      {/* Print-Only Institutional Spend Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="spend-print-masthead"
        aria-label="Token spend and cost accounting print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Token Spend &amp; Cost Accounting
          </div>
          <span
            suppressHydrationWarning
            className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            {printDateStamp}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Window:
            </strong>{" "}
            {activeScopeLabel} ({hasByoKey ? "BYO API key" : "Default provider key"})
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Total Spend:
            </strong>{" "}
            <span data-testid="spend-print-total-cost">
              {summary
                ? hideDollars
                  ? MASKED_DOLLARS
                  : formatCostUsd(summary.estimatedCostUsd)
                : "—"}
            </span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Total Tokens:
            </strong>{" "}
            {summary ? formatTokens(summary.totalTokens) : "—"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Runs:
            </strong>{" "}
            {summary
              ? `${summary.recordedRuns.toLocaleString("en-US")} recorded (${zeroCostRunCount.toLocaleString("en-US")} local $0.00 · ${pricedCloudRunCount.toLocaleString("en-US")} cloud)`
              : "—"}
          </span>
        </div>
      </section>

      <header className="flex min-w-0 max-w-full flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="mt-1 flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]"
            style={{ color: "var(--al-gold)" }}
          >
            <Receipt className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="al-eyebrow">Usage &amp; accounting</span>
              {hasByoKey ? (
                <Pill variant="gold" className="normal-case">
                  <KeyRound className="size-3" aria-hidden />
                  BYO API key active
                </Pill>
              ) : (
                <Pill variant="gray" className="normal-case">
                  Default provider key
                </Pill>
              )}
              {allZeroCost ? (
                <Pill variant="gray" className="normal-case">
                  <Sparkles className="size-3" style={{ color: "var(--al-gold)" }} aria-hidden />
                  Zero-cost local runs
                </Pill>
              ) : null}
              {localZeroCostShareLabel ? (
                <span
                  data-testid="spend-zero-cost-share-pill"
                  data-masked={hideDollars ? "true" : "false"}
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
                >
                  {localZeroCostShareLabel}
                </span>
              ) : null}
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Run spend</h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              Token usage and estimated cost by model.
            </p>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            data-testid="spend-privacy-toggle-btn"
            data-active={hideDollars ? "true" : "false"}
            aria-pressed={hideDollars}
            onClick={() => {
              playDeskSound("tick");
              setHideDollars((prev) => !prev);
            }}
            title={
              hideDollars
                ? "Show personal dollar spend, savings, and copied Markdown amounts"
                : "Mask personal dollar spend, savings, and copied Markdown amounts for screen-sharing"
            }
            aria-label={hideDollars ? "Show dollar amounts" : "Hide dollar amounts"}
            className={
              hideDollars
                ? "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-[var(--al-gold)] dark:hover:text-white"
            }
          >
            {hideDollars ? (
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
            data-testid="spend-copy-brief-btn"
            onClick={() => void handleCopySpendBrief()}
            disabled={isExportDisabled}
            title="Copy structured Markdown token spend and cost accounting brief"
            className={`al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]${
              copiedBrief ? " border-emerald-300 dark:border-emerald-800" : ""
            }`}
            style={
              copiedBrief
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : undefined
            }
          >
            {copiedBrief ? (
              <span>✓ Copied brief</span>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Spend Brief</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="spend-print-btn"
            onClick={handlePrintSpend}
            disabled={isExportDisabled}
            title="Print or save Token Spend & Cost Accounting sheet as PDF"
            className="al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <Printer className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
          <Link
            href="/settings"
            className={buttonVariants({
              variant: "outline",
              className:
                "al-print-hide max-w-full shrink-0 rounded-full px-4 active:scale-[0.985] print:hidden",
            })}
          >
            <Settings2 data-icon="inline-start" className="size-4" aria-hidden />
            {hasByoKey ? "Manage BYO key" : "Configure BYO key"}
          </Link>
        </div>
      </header>

      {signals.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : null}

      {signals.isError ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-destructive">Couldn’t load run history.</p>
            <p className="mt-0.5 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
              Check connection and retry.
            </p>
          </div>
          <Button
            variant="outline"
            className="rounded-full px-4 active:scale-[0.985]"
            onClick={() => void signals.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {summary ? (
        <>
          {(rawSignals?.length ?? 0) > 0 ? (
            <div
              data-testid="spend-filter-bar"
              className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 print:hidden"
            >
              <div
                className="flex min-w-0 flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Spend time range"
              >
                {TIME_RANGE_OPTIONS.map((opt) => {
                  const active = timeRange === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`spend-range-${opt.id}`}
                      data-active={active ? "true" : undefined}
                      aria-pressed={active}
                      onClick={() => {
                        playDeskSound("tick");
                        setTimeRange(opt.id);
                        setRangeCutoffMs(
                          opt.days != null ? Date.now() - opt.days * 86_400_000 : null,
                        );
                      }}
                      className="al-chip-btn shrink-0 whitespace-nowrap"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div
                className="flex min-w-0 flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter runs by cost tier"
              >
                {TIER_FILTER_OPTIONS.map((opt) => {
                  const active = tierFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`spend-tier-${opt.id}`}
                      data-active={active ? "true" : undefined}
                      aria-pressed={active}
                      onClick={() => {
                        playDeskSound("tick");
                        setTierFilter(opt.id);
                      }}
                      className="al-chip-btn shrink-0 whitespace-nowrap"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SpendKpiCard
              testId="spend-kpi-card-total"
              label={hasActiveFilter ? activeScopeLabel : "All recorded runs"}
              value={
                hideDollars ? (
                  <span data-testid="spend-kpi-total-cost" data-masked="true">
                    {MASKED_DOLLARS}
                  </span>
                ) : (
                  <AnimatedNumber
                    value={summary.estimatedCostUsd}
                    format={formatCostUsdNonNegative}
                    testId="spend-kpi-total-cost"
                  />
                )
              }
              sub={
                <span className="tabular-nums">
                  {summary.recordedRuns.toLocaleString("en-US")} run
                  {summary.recordedRuns === 1 ? "" : "s"} ·{" "}
                  {formatTokens(summary.totalTokens)} tokens
                </span>
              }
              adornment={
                allZeroCost ? (
                  <Pill variant="gray" className="normal-case">Zero-cost</Pill>
                ) : (
                  <Wallet className="size-4" style={{ color: "var(--al-gold)" }} aria-hidden />
                )
              }
            />
            <SpendKpiCard
              testId="spend-kpi-card-today"
              label="Today"
              value={
                hideDollars ? (
                  <span data-testid="spend-kpi-today-cost" data-masked="true">
                    {MASKED_DOLLARS}
                  </span>
                ) : (
                  <AnimatedNumber
                    value={todayCost}
                    format={formatCostUsdNonNegative}
                    testId="spend-kpi-today-cost"
                  />
                )
              }
              sub={
                <span className="tabular-nums">
                  {todayLines.length.toLocaleString("en-US")} run
                  {todayLines.length === 1 ? "" : "s"} finished today
                </span>
              }
              adornment={
                todayCost === 0 && todayLines.length > 0 ? (
                  <Pill variant="gray" className="normal-case">Zero-cost</Pill>
                ) : null
              }
            />
            <SpendKpiCard
              testId="spend-kpi-card-tokens"
              label="Tokens"
              value={
                <AnimatedNumber
                  value={summary.totalTokens}
                  format={formatRoundedTokens}
                  testId="spend-kpi-total-tokens"
                />
              }
              sub={
                <div className="mt-1 space-y-1">
                  <div className="bar-track h-1.5">
                    <div className="bar-fill" style={{ width: `${promptPct}%` }} />
                  </div>
                  <span className="font-mono tabular-nums">
                    {formatTokens(summary.promptTokens)} in · {formatTokens(summary.completionTokens)} out
                  </span>
                </div>
              }
              adornment={<Layers className="size-4" style={{ color: "var(--al-gold)" }} aria-hidden />}
            />
            <SpendKpiCard
              testId="spend-kpi-card-avg"
              label="Avg per run"
              value={
                avgCostPerRun == null ? (
                  "—"
                ) : hideDollars ? (
                  <span data-testid="spend-kpi-avg-cost" data-masked="true">
                    {MASKED_DOLLARS}
                  </span>
                ) : (
                  <AnimatedNumber
                    value={avgCostPerRun}
                    format={formatCostUsdNonNegative}
                    testId="spend-kpi-avg-cost"
                  />
                )
              }
              sub={
                <span className="tabular-nums">
                  {breakdown.length.toLocaleString("en-US")} model
                  {breakdown.length === 1 ? "" : "s"} tracked
                </span>
              }
              adornment={<Cpu className="size-4" style={{ color: "var(--al-gold)" }} aria-hidden />}
            />
          </div>

          <div
            data-testid="spend-workspace-tabs"
            role="tablist"
            aria-label="Spend workspace sections"
            onKeyDown={handleWorkspaceTabKeyDown}
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-1.5 shadow-[var(--al-shadow-premium)]"
          >
            {SPEND_WORKSPACE_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(node) => {
                    tabButtonRefs.current[tab.id] = node;
                  }}
                  id={`spend-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  data-testid={tab.testId}
                  data-active={isActive ? "true" : "false"}
                  aria-selected={isActive}
                  aria-controls={`spend-tabpanel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => handleSelectWorkspaceTab(tab.id)}
                  className={
                    isActive
                      ? "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2 text-xs font-semibold text-[#7c5a00] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:text-sm dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-xl border border-transparent bg-[var(--al-surface-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:text-sm"
                  }
                >
                  {tab.id === "overview" ? (
                    <Layers className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Receipt className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`spend-tabpanel-${activeTab}`}
            aria-labelledby={`spend-tab-${activeTab}`}
            data-testid={`spend-tabpanel-${activeTab}`}
            data-active-tab={activeTab}
            className="min-w-0 max-w-full space-y-6"
          >
            {summary.lines.length === 0 ? (
              hasActiveFilter ? (
                <section className="flex flex-col items-center justify-center gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-10 text-center shadow-[var(--al-shadow-premium)]">
                  <Receipt className="size-8" style={{ color: "var(--al-gold)" }} aria-hidden />
                  <div>
                    <p className="text-sm font-semibold">No matching runs.</p>
                    <p className="mt-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      Widen the window or reset filters.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playDeskSound("tick");
                      setTimeRange("all");
                      setRangeCutoffMs(null);
                      setTierFilter("all");
                      setRunsSearch("");
                      setRunsSortBy("newest");
                    }}
                    className="al-chip-btn px-4 py-1.5"
                  >
                    Reset filters
                  </button>
                </section>
              ) : (
                <section className="flex flex-col items-center justify-center gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-10 text-center shadow-[var(--al-shadow-premium)]">
                  <Receipt className="size-8" style={{ color: "var(--al-gold)" }} aria-hidden />
                  <div>
                    <p className="text-sm font-semibold">No analysis runs yet.</p>
                    <p className="mt-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      Run an analyst board to track spend.
                    </p>
                  </div>
                  <Link
                    href="/tickers"
                    className={buttonVariants({
                      className:
                        "al-gold-gradient rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)]",
                    })}
                  >
                    Open Decision Desk
                  </Link>
                </section>
              )
            ) : activeTab === "overview" ? (
              <>
                {summary.recordedRuns > 0 ? (
                  <section
                    data-testid="spend-unit-economics"
                    aria-label="Full Board Unit Economics"
                    className="al-print-block min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="al-eyebrow">Unit economics</div>
                        <h2 className="mt-0.5 text-base font-semibold tracking-tight text-[var(--al-on-surface)] sm:text-lg">
                          Full Board Unit Economics
                        </h2>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href="/plans"
                          className="inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-medium text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                        >
                          Plans &amp; ROI →
                        </Link>
                        <Link
                          href="/settings"
                          className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-1 text-xs font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                        >
                          Tune Models →
                        </Link>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3.5">
                        <div
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Avg 1-Desk Run
                        </div>
                        <div className="mt-1.5 font-mono text-lg font-bold tracking-tight tabular-nums text-[var(--al-on-surface)]">
                          {avgPricedRunCost == null
                            ? "n/a"
                            : avgPricedRunCost === 0
                              ? "$0.00 local"
                              : hideDollars
                                ? MASKED_DOLLARS
                                : formatCostUsd(avgPricedRunCost)}
                        </div>
                        <p
                          className="mt-1 text-xs leading-5 tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {avgPricedRunCost == null
                            ? "No priced models yet"
                            : avgPricedRunCost === 0
                              ? `Across ${pricedRunCount.toLocaleString("en-US")} zero-cost run${pricedRunCount === 1 ? "" : "s"}`
                              : `Across ${pricedRunCount.toLocaleString("en-US")} priced run${pricedRunCount === 1 ? "" : "s"}`}
                        </p>
                      </div>

                      <div className="min-w-0 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] p-3.5 dark:bg-[#241d0c]">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7c5a00] dark:text-[#f5d57a]">
                          Est. Full 4-Desk + Dossier Board
                        </div>
                        <div className="mt-1.5 font-mono text-lg font-bold tracking-tight tabular-nums text-[var(--al-on-surface)]">
                          {estFullBoardCost == null
                            ? "n/a"
                            : estFullBoardCost === 0
                              ? "~$0.00"
                              : hideDollars
                                ? MASKED_DOLLARS
                                : `~${formatCostUsd(estFullBoardCost)} / board`}
                        </div>
                        <p
                          className="mt-1 text-xs leading-5 tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {estFullBoardCost == null
                            ? "Add a priced model to project"
                            : estFullBoardCost === 0
                              ? "100% local · vs $24k/yr terminal"
                              : "4× avg desk · vs $24k/yr terminal"}
                        </p>
                      </div>

                      <div className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className="text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            Local Zero-Cost Routing
                          </div>
                          <span
                            className="shrink-0 font-mono text-[10px] font-medium uppercase tracking-wider"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            by tokens
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5">
                          <span className="font-mono text-lg font-bold tracking-tight tabular-nums text-[var(--al-on-surface)]">
                            {formatTokenSharePct(localZeroCostTokenSharePct, localZeroCostTokens)}
                          </span>
                          <span
                            className="text-xs font-medium"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            of tokens at $0.00
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-1">
                          <div className="bar-track h-1.5">
                            <div
                              className="bar-fill"
                              style={{
                                width: `${Math.min(100, Math.max(0, Math.round(localZeroCostTokenSharePct)))}%`,
                              }}
                            />
                          </div>
                          <p
                            className="text-xs leading-5 tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {formatTokens(localZeroCostTokens)} of {formatTokens(summary.totalTokens)}{" "}
                            tokens at $0.00
                          </p>
                        </div>
                      </div>
                    </div>
                  </section>
                ) : null}

                {breakdown.length > 0 ? (
                  <section
                    data-testid="spend-model-breakdown"
                    className="al-print-block min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
                    onMouseLeave={() => setHoveredModel(null)}
                  >
                    <div className="space-y-2.5">
                      <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="al-eyebrow">Model breakdown</div>
                          <h2 className="mt-0.5 text-lg">Token &amp; cost distribution</h2>
                        </div>
                        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                          {allZeroCost ? (
                            <Pill variant="gray" className="normal-case">
                              <Sparkles className="size-3 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
                              Zero-cost local / sandbox
                            </Pill>
                          ) : avgCostPerRun != null && pricedCloudRunCount > 0 ? (
                            <Pill variant="gold" className="normal-case tabular-nums">
                              <Coins className="size-3 shrink-0" aria-hidden />
                              Avg {hideDollars ? MASKED_DOLLARS : formatEfficiencyCost(avgCostPerRun)} / run
                            </Pill>
                          ) : null}
                          {hasMixedLocalAndCloud ? (
                            <Pill
                              variant="gray"
                              className="normal-case tabular-nums"
                              title={`${zeroCostRunCount.toLocaleString("en-US")} of ${recordedLines.length.toLocaleString("en-US")} recorded runs executed on zero-cost local models`}
                            >
                              <Sparkles className="size-3 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
                              {localZeroCostPct}% zero-cost local runs
                            </Pill>
                          ) : null}
                          <Pill variant="gray" className="normal-case tabular-nums">
                            {breakdown.length.toLocaleString("en-US")} model
                            {breakdown.length === 1 ? "" : "s"}
                          </Pill>
                        </div>
                      </div>

                      {breakdown.length >= 2 ? (
                        <div
                          data-testid="spend-model-sort-group"
                          role="group"
                          aria-label="Sort model breakdown"
                          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                        >
                          <span
                            className="font-mono text-[11px] font-medium uppercase tracking-wider"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            Sort:
                          </span>
                          {MODEL_SORT_OPTIONS.map((opt) => {
                            const active = modelSortBy === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid={`spend-model-sort-${opt.id}`}
                                data-active={active ? "true" : "false"}
                                aria-pressed={active}
                                onClick={() => {
                                  if (modelSortBy === opt.id) return;
                                  playDeskSound("tick");
                                  setModelSortBy(opt.id);
                                }}
                                className={
                                  active
                                    ? "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                    : "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
                                }
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>

                    {/* Stacked Model Share Bar (aligned with /observability token-bar language) */}
                    <div className="space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3.5 sm:p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Layers
                            className="size-4 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden
                          />
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--al-on-surface)]">
                            Token Share by Model
                          </h3>
                        </div>
                        <div
                          className="min-w-0 max-w-full text-xs tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {inspectedModel ? (
                            <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <strong className="max-w-full truncate font-mono text-[var(--al-on-surface)]">
                                {inspectedModel.model}
                              </strong>
                              <span>
                                · {formatTokens(inspectedModel.totalTokens)} tok (
                                {inspectedModel.exactSharePct.toFixed(1)}%)
                              </span>
                              <span>
                                ·{" "}
                                {inspectedModel.estimatedCostUsd == null
                                  ? "n/a"
                                  : hideDollars
                                    ? MASKED_DOLLARS
                                    : formatCostUsd(inspectedModel.estimatedCostUsd)}
                              </span>
                              {inspectedQuality ? (
                                <span className="font-medium text-[var(--al-on-surface)]">
                                  · {inspectedQuality}
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span>
                              Total{" "}
                              <strong className="text-[var(--al-on-surface)]">
                                {summary.totalTokens.toLocaleString("en-US")}
                              </strong>{" "}
                              tokens · {promptPct}% in / {Math.max(0, 100 - promptPct)}% out
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        className="flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                        role="img"
                        aria-label="Token share stacked bar across tracked models"
                      >
                        {breakdown.map((item) => {
                          const dimmed = hoveredModel != null && hoveredModel !== item.model;
                          const costLabel =
                            item.estimatedCostUsd == null
                              ? "unpriced"
                              : hideDollars
                                ? MASKED_DOLLARS
                                : formatCostUsd(item.estimatedCostUsd);
                          const qualityLabel = formatQualitySummary(item);
                          return (
                            <button
                              key={item.model}
                              type="button"
                              onClick={() => {
                                playDeskSound("tick");
                                setHoveredModel((prev) => (prev === item.model ? null : item.model));
                              }}
                              onMouseEnter={() => setHoveredModel(item.model)}
                              onFocus={() => setHoveredModel(item.model)}
                              onBlur={() => setHoveredModel(null)}
                              title={`${item.model}: ${item.totalTokens.toLocaleString("en-US")} tokens (${item.exactSharePct.toFixed(1)}%) — ${item.promptTokens.toLocaleString("en-US")} in / ${item.completionTokens.toLocaleString("en-US")} out · ${costLabel}${qualityLabel ? ` · ${qualityLabel}` : ""}`}
                              aria-label={`${item.model}: ${item.exactSharePct.toFixed(1)}% token share`}
                              className="h-full cursor-pointer border-r border-white transition-opacity duration-150 last:border-r-0 focus:outline-none dark:border-slate-900"
                              style={{
                                width: `${item.exactSharePct.toFixed(2)}%`,
                                minWidth: item.totalTokens > 0 ? "4px" : undefined,
                                backgroundColor: item.color,
                                opacity: dimmed ? 0.35 : 1,
                              }}
                            />
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {breakdown.map((item) => {
                          const active = hoveredModel === item.model;
                          const costLabel =
                            item.estimatedCostUsd == null
                              ? "unpriced"
                              : hideDollars
                                ? MASKED_DOLLARS
                                : formatCostUsd(item.estimatedCostUsd);
                          return (
                            <button
                              key={item.model}
                              type="button"
                              onClick={() => {
                                playDeskSound("tick");
                                setHoveredModel((prev) => (prev === item.model ? null : item.model));
                              }}
                              onMouseEnter={() => setHoveredModel(item.model)}
                              onFocus={() => setHoveredModel(item.model)}
                              onBlur={() => setHoveredModel(null)}
                              title={`Prompt: ${item.promptTokens.toLocaleString("en-US")} · Completion: ${item.completionTokens.toLocaleString("en-US")} · Cost: ${costLabel}`}
                              className={`inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                                active
                                  ? "bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                  : "border-[var(--al-outline)] bg-[var(--al-surface-card)]"
                              }`}
                              style={active ? { borderColor: item.color } : undefined}
                            >
                              <span
                                className="size-2 shrink-0 rounded-full"
                                style={{ backgroundColor: item.color }}
                                aria-hidden
                              />
                              <span className="truncate font-mono font-medium text-[var(--al-on-surface)]">
                                {item.model}
                              </span>
                              <span className="shrink-0 font-mono font-bold tabular-nums text-[var(--al-on-surface)]">
                                {item.exactSharePct.toFixed(1)}%
                              </span>
                              <span
                                className="hidden shrink-0 font-mono tabular-nums sm:inline"
                                style={{ color: "var(--al-on-surface-muted)" }}
                              >
                                ({formatTokens(item.totalTokens)})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {costQualityCallout ? (
                      <div
                        role="note"
                        aria-label="Cost-vs-quality frontier callout"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2.5 text-xs text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 leading-5">
                          <Sparkles
                            className="size-3.5 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden
                          />
                          <span className="font-semibold text-[var(--al-on-surface)]">
                            Local Ollama matches cloud evidence quality at $0.00 marginal cost
                          </span>
                          {costQualityCallout.cloudAvgPct != null ? (
                            <span
                              className="tabular-nums"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              ({costQualityCallout.localAvgPct}% local vs {costQualityCallout.cloudAvgPct}% cloud avg)
                            </span>
                          ) : null}
                        </div>
                        <Pill variant="gray" className="shrink-0 normal-case tabular-nums">
                          {costQualityCallout.localAvgPct}% avg evidence
                        </Pill>
                      </div>
                    ) : null}

                    <div className="space-y-3.5">
                      {sortedModelBreakdown.map((item) => {
                        const widthPct =
                          maxModelTokens > 0
                            ? Math.max(4, Math.round((item.totalTokens / maxModelTokens) * 100))
                            : 0;
                        const dimmed = hoveredModel != null && hoveredModel !== item.model;
                        const qualityText = formatQualitySummary(item);
                        return (
                          <div
                            key={item.model}
                            data-testid="spend-model-row"
                            data-model={item.model}
                            onMouseEnter={() => setHoveredModel(item.model)}
                            className="min-w-0 space-y-1.5 transition-opacity duration-150"
                            style={{ opacity: dimmed ? 0.55 : 1 }}
                          >
                            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <span
                                  className="size-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: item.color }}
                                  aria-hidden
                                />
                                <span className="min-w-0 truncate font-mono font-semibold text-[var(--al-on-surface)]">
                                  {item.model}
                                </span>
                                <span className="tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
                                  {item.runs.toLocaleString("en-US")} run{item.runs === 1 ? "" : "s"}
                                </span>
                                {item.isZeroCost ? (
                                  <Pill variant="gray" className="normal-case">
                                    {isLocalZeroCostModel(item.model) ? "Local" : "Zero-cost"}
                                  </Pill>
                                ) : null}
                                {item.hasUnpriced ? (
                                  <Pill variant="amber" className="normal-case">Unpriced</Pill>
                                ) : null}
                                {hasByoKey && creds.model && item.model.toLowerCase() === creds.model.toLowerCase() ? (
                                  <Pill variant="gold" className="normal-case">BYO active</Pill>
                                ) : null}
                              </div>
                              <div className="flex shrink-0 items-center gap-3 font-mono tabular-nums">
                                <span style={{ color: "var(--al-on-surface-muted)" }}>
                                  {formatTokens(item.totalTokens)} ({item.exactSharePct.toFixed(1)}%)
                                </span>
                                <span
                                  data-masked={
                                    hideDollars && item.estimatedCostUsd != null
                                      ? "true"
                                      : "false"
                                  }
                                  className="min-w-[4.5rem] text-right font-bold"
                                  style={{ color: "var(--al-on-surface)" }}
                                >
                                  {item.estimatedCostUsd == null
                                    ? "n/a"
                                    : hideDollars
                                      ? MASKED_DOLLARS
                                      : formatCostUsd(item.estimatedCostUsd)}
                                </span>
                              </div>
                            </div>
                            <div className="bar-track">
                              <div
                                className="al-bar-fill-smooth h-full rounded-full"
                                style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                              />
                            </div>
                            {qualityText ? (
                              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] tabular-nums">
                                <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[var(--al-on-surface)]">
                                  <ShieldCheck
                                    className="size-3 shrink-0"
                                    style={{
                                      color:
                                        item.avgEvidencePct != null && item.avgEvidencePct >= 80
                                          ? "var(--al-gold)"
                                          : "var(--al-on-surface-muted)",
                                    }}
                                    aria-hidden
                                  />
                                  <span>{qualityText}</span>
                                </span>
                                <span
                                  className="font-mono"
                                  style={{ color: "var(--al-on-surface-muted)" }}
                                >
                                  {formatTokens(item.promptTokens)} in · {formatTokens(item.completionTokens)} out
                                </span>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {summary.unrecordedRuns > 0 || summary.hasUnknownPrice ? (
                  <div className="flex flex-wrap gap-2 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                    {summary.unrecordedRuns > 0 ? (
                      <p className="rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2">
                        {summary.unrecordedRuns.toLocaleString("en-US")} earlier run
                        {summary.unrecordedRuns === 1 ? "" : "s"} excluded (no token counts).
                      </p>
                    ) : null}
                    {summary.hasUnknownPrice ? (
                      <p className="rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2">
                        Models without a price entry show n/a.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : (
              <>
                {localSavings.localRuns > 0 ? (
                  <section
                    data-testid="spend-ollama-savings-card"
                    aria-label="Local Ollama Cloud-API Savings"
                    className="al-print-block min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 shadow-xs space-y-4"
                  >
                    <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="al-eyebrow">ZERO-KEY LOCAL INFERENCE ADVANTAGE</div>
                        <h2 className="mt-0.5 text-base font-semibold tracking-tight text-[var(--al-on-surface)] sm:text-lg">
                          Local Ollama Cloud-API Savings
                        </h2>
                        <p
                          className="mt-1 text-xs leading-5"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Avoided cloud spend at{" "}
                          <strong className="font-semibold text-[var(--al-on-surface)]">
                            {activeBenchmarkRate.label}
                          </strong>{" "}
                          rates (${activeBenchmarkRate.inputPer1M.toFixed(2)}/$
                          {activeBenchmarkRate.outputPer1M.toFixed(2)} per 1M).
                        </p>
                      </div>

                      <div className="al-print-hide flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 self-start print:hidden">
                        <button
                          type="button"
                          data-testid="spend-copy-savings-btn"
                          onClick={() => void handleCopySavingsRoi()}
                          title="Copy executive Markdown ROI summary of Local Ollama cloud-API savings"
                          className={
                            copiedSavingsRoi
                              ? "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-200"
                              : "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:border-[var(--al-gold)] hover:bg-[#fdf2d0] print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                          }
                        >
                          {copiedSavingsRoi ? (
                            <>
                              <Check className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>Copied ROI</span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>Copy ROI</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          data-testid="spend-savings-copy-btn"
                          onClick={() => void handleCopySavingsProof()}
                          title="Copy structured Markdown proof of Local Ollama cloud-API savings"
                          className={
                            copiedSavingsProof
                              ? "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 transition-colors print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-200"
                              : "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[var(--al-gold)] hover:text-slate-950 print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-200 dark:hover:border-[var(--al-gold)] dark:hover:text-white"
                          }
                        >
                          {copiedSavingsProof ? (
                            <>
                              <Check className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>Copied Proof</span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>Copy Savings Proof</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5">
                      <div
                        data-testid="spend-savings-benchmark-group"
                        role="group"
                        aria-label="Cloud API benchmark rates"
                        className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                      >
                        {CLOUD_BENCHMARK_ORDER.map((id) => {
                          const rate = CLOUD_BENCHMARK_RATES[id];
                          const active = savingsBenchmark === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              data-testid={`spend-savings-benchmark-${id}`}
                              data-active={active ? "true" : undefined}
                              aria-pressed={active}
                              onClick={() => {
                                playDeskSound("tick");
                                setSavingsBenchmark(id);
                              }}
                              className={
                                active
                                  ? "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                  : "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
                              }
                            >
                              <span>{rate.label}</span>
                              <span className="font-mono text-[11px] font-medium tabular-nums opacity-80">
                                ${rate.inputPer1M}/${rate.outputPer1M}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                        <span
                          className="font-mono text-[11px] font-medium uppercase tracking-wider"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Desk pace
                        </span>
                        <div
                          data-testid="spend-pace-presets"
                          role="group"
                          aria-label="Monthly desk pace"
                          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                        >
                          {SAVINGS_MONTHLY_PACE_PRESETS.map((preset) => {
                            const active = monthlyPace === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                data-testid={`spend-pace-preset-${preset}`}
                                data-active={active ? "true" : undefined}
                                aria-pressed={active}
                                onClick={() => {
                                  playDeskSound("tick");
                                  setLastPresetPace(preset);
                                  setMonthlyPace(preset);
                                  setCustomPaceInput("");
                                }}
                                className={
                                  active
                                    ? "inline-flex max-w-full shrink-0 cursor-pointer items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                    : "inline-flex max-w-full shrink-0 cursor-pointer items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
                                }
                              >
                                {preset}/mo
                              </button>
                            );
                          })}
                          <div className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1">
                            <input
                              type="number"
                              inputMode="numeric"
                              data-testid="spend-savings-custom-pace-input"
                              data-active={isCustomPaceActive ? "true" : "false"}
                              min={MIN_SAVINGS_PACE_TICKERS}
                              max={MAX_SAVINGS_PACE_TICKERS}
                              step={5}
                              value={customPaceInput}
                              onChange={(event) => handleCustomPaceChange(event.target.value)}
                              onBlur={handleCustomPaceBlur}
                              aria-label="Custom monthly tickers pace"
                              placeholder="Custom"
                              className={
                                isCustomPaceActive
                                  ? "al-print-hide print:hidden w-20 max-w-full rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#7c5a00] placeholder:text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:placeholder:text-[#f5d57a]"
                                  : "al-print-hide print:hidden w-20 max-w-full rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-slate-700 placeholder:font-sans placeholder:font-medium placeholder:text-slate-500 transition-colors hover:border-slate-300 focus-visible:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-200 dark:placeholder:text-slate-400 dark:hover:border-slate-600"
                              }
                            />
                            <span
                              className="font-mono text-[11px] font-medium tabular-nums"
                              style={{ color: "var(--al-on-surface-muted)" }}
                              aria-hidden="true"
                            >
                              /mo
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
                      <div
                        data-testid="spend-savings-usd"
                        className="min-w-0 rounded-xl border border-[var(--al-gold)] bg-[#fefcf5] p-3.5 dark:border-[var(--al-gold)] dark:bg-[#1c1a12]"
                      >
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7c5a00] dark:text-[#f5d57a]">
                          Estimated Saved
                        </div>
                        <div className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
                          {hideDollars ? (
                            <span data-testid="spend-savings-usd-odometer" data-masked="true">
                              {MASKED_DOLLARS}
                            </span>
                          ) : (
                            <AnimatedNumber
                              value={localSavings.savedUsd}
                              format={formatSavingsUsd}
                              testId="spend-savings-usd-odometer"
                            />
                          )}
                        </div>
                        <div
                          className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-xs tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          <span>
                            {hideDollars
                              ? MASKED_DOLLARS
                              : `~${formatSavingsHkd(localSavings.savedHkd)}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                            $0.00 paid locally
                          </span>
                        </div>
                      </div>

                      <div
                        data-testid="spend-savings-tokens"
                        className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[#fafaf8] p-3.5 dark:bg-[#0f172a]"
                      >
                        <div
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Local Tokens Processed
                        </div>
                        <div className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
                          <AnimatedNumber
                            value={localSavings.localTotalTokens}
                            format={formatRoundedTokens}
                            testId="spend-savings-tokens-odometer"
                          />
                        </div>
                        <div
                          className="mt-1 font-mono text-xs leading-5 tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {localSavings.localRuns.toLocaleString("en-US")} local{" "}
                          {localSavings.localRuns === 1 ? "run" : "runs"} ·{" "}
                          {formatTokens(localSavings.localPromptTokens)} in /{" "}
                          {formatTokens(localSavings.localCompletionTokens)} out
                        </div>
                      </div>

                      <div
                        data-testid="spend-savings-monthly"
                        className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[#fafaf8] p-3.5 dark:bg-[#0f172a]"
                      >
                        <div
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          30-Day Desk Projection
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
                          {hideDollars ? (
                            <span
                              data-testid="spend-savings-monthly-odometer"
                              data-masked="true"
                            >
                              {MASKED_DOLLARS}
                            </span>
                          ) : (
                            <AnimatedNumber
                              value={localSavings.projectedMonthlyDeskUsd}
                              format={formatSavingsUsd}
                              testId="spend-savings-monthly-odometer"
                            />
                          )}
                          <span
                            className="text-xs font-medium"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            / mo
                          </span>
                        </div>
                        <div
                          className="mt-1 text-xs leading-5 tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          <span className="font-mono">
                            {hideDollars
                              ? `${MASKED_DOLLARS}/mo`
                              : `~${formatSavingsHkd(localSavings.projectedMonthlyDeskHkd)}/mo`}
                          </span>{" "}
                          · Est. 30-day desk pace ({monthlyPace} tickers × 4 analysts)
                        </div>
                        <div
                          data-testid="spend-savings-annual"
                          data-masked={hideDollars ? "true" : "false"}
                          className="mt-1.5 max-w-full break-words font-mono text-xs font-semibold tabular-nums text-[#7c5a00] dark:text-[#f5d57a]"
                        >
                          {hideDollars
                            ? `${MASKED_DOLLARS}/yr`
                            : `~${formatSavingsUsd(localSavings.projectedAnnualDeskUsd)}/yr (~${formatSavingsHkd(localSavings.projectedAnnualDeskHkd)}/yr)`}
                        </div>
                      </div>
                    </div>

                    <div
                      data-testid="spend-subscription-payback-strip"
                      className="min-w-0 max-w-full space-y-2 border-t border-[var(--al-outline)] pt-3.5"
                    >
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                        <span
                          className="font-mono text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Cloud Subscription Break-Even Payback
                        </span>
                        <span
                          className="font-mono text-[11px] tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          vs {activeBenchmarkRate.label} · {monthlyPace}/mo pace
                        </span>
                      </div>

                      <div className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {subscriptionPayback.map((tier) => {
                          const barWidthPct = Math.min(100, Math.max(0, tier.coveragePct));
                          const tierTitle = hideDollars
                            ? tier.label
                            : `${tier.label} · $${tier.monthlyUsd.toLocaleString("en-US")}/mo`;
                          const tierSummary = hideDollars
                            ? tier.paybackDays == null
                              ? "Run local boards to measure"
                              : tier.isFullyCovered
                                ? `Covered in ${
                                    tier.paybackDays < 1
                                      ? "<1 day"
                                      : `${tier.paybackDays.toFixed(1)} days`
                                  } (${tier.monthlyMultiple.toFixed(1)}×/mo)`
                                : `Covers ${Math.round(tier.coveragePct)}% of plan`
                            : tier.summaryText;

                          return (
                            <div
                              key={tier.id}
                              data-testid={`spend-payback-${tier.id}`}
                              data-covered={tier.isFullyCovered ? "true" : "false"}
                              className="min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-[#fafaf8] p-3 dark:bg-[#0f172a]"
                            >
                              <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                                <span className="font-mono text-xs font-semibold text-[var(--al-on-surface)]">
                                  {tierTitle}
                                </span>
                                <span
                                  data-testid={`spend-payback-summary-${tier.id}`}
                                  className={
                                    tier.isFullyCovered
                                      ? "inline-flex max-w-full items-center rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-200"
                                      : "inline-flex max-w-full items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#7c5a00] dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                  }
                                >
                                  {tierSummary}
                                </span>
                              </div>
                              <div
                                role="progressbar"
                                aria-label={`${tier.label} monthly payback coverage`}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={Math.round(barWidthPct)}
                                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                              >
                                <div
                                  data-testid={`spend-payback-bar-${tier.id}`}
                                  className={
                                    tier.isFullyCovered
                                      ? "h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-400"
                                      : "h-full rounded-full bg-[var(--al-gold)] transition-all duration-300"
                                  }
                                  style={{ width: `${barWidthPct.toFixed(1)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </section>
                ) : null}

                <section
                  data-testid="spend-runs-table"
                  className="min-w-0 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-3">
                    <span className="al-eyebrow">Recent runs</span>
                    <span
                      data-testid="spend-runs-count"
                      className="font-mono text-xs tabular-nums"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {trimmedRunsSearch.length > 0
                        ? `${visibleLines.length.toLocaleString("en-US")} of ${summary.lines.length.toLocaleString("en-US")} shown`
                        : `${summary.lines.length.toLocaleString("en-US")} total`}
                    </span>
                  </div>

                  {summary.lines.length > 1 ? (
                    <div
                      data-testid="spend-runs-controls"
                      className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-2.5"
                    >
                      <div className="relative flex min-w-0 max-w-full flex-1 items-center sm:max-w-xs">
                        <Search
                          className="pointer-events-none absolute left-3 size-3.5 shrink-0"
                          style={{ color: "var(--al-on-surface-muted)" }}
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          data-testid="spend-runs-search"
                          value={runsSearch}
                          onChange={(event) => setRunsSearch(event.target.value)}
                          aria-label="Filter recent runs"
                          placeholder="Filter ticker or model…"
                          className="w-full min-w-0 max-w-full rounded-full border border-[var(--al-outline)] bg-slate-50 py-1.5 pl-8 pr-8 text-xs font-medium text-slate-900 placeholder:text-slate-500 transition-colors hover:border-slate-300 focus-visible:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-100 dark:placeholder:text-slate-400 dark:hover:border-slate-600 [&::-webkit-search-cancel-button]:appearance-none"
                        />
                        {runsSearch.length > 0 ? (
                          <button
                            type="button"
                            data-testid="spend-runs-search-clear"
                            aria-label="Clear recent runs search"
                            onClick={() => {
                              playDeskSound("tick");
                              setRunsSearch("");
                            }}
                            className="absolute right-1.5 inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <X className="size-3" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>

                      <div
                        data-testid="spend-runs-sort-group"
                        role="group"
                        aria-label="Sort recent runs"
                        className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                      >
                        <span
                          className="font-mono text-[11px] font-medium uppercase tracking-wider"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Sort:
                        </span>
                        {RUN_SORT_OPTIONS.map((opt) => {
                          const active = runsSortBy === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              data-testid={`spend-runs-sort-${opt.id}`}
                              data-active={active ? "true" : "false"}
                              aria-pressed={active}
                              onClick={() => {
                                if (runsSortBy === opt.id) return;
                                playDeskSound("tick");
                                setRunsSortBy(opt.id);
                              }}
                              className={
                                active
                                  ? "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                  : "inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
                              }
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {visibleLines.length === 0 && trimmedRunsSearch.length > 0 ? (
                    <div
                      data-testid="spend-runs-empty-search"
                      className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2.5 px-4 py-8 text-center"
                    >
                      <p className="max-w-full break-words text-sm font-medium text-[var(--al-on-surface)]">
                        No recent runs match &quot;{trimmedRunsSearch}&quot;.
                      </p>
                      <button
                        type="button"
                        data-testid="spend-runs-search-reset"
                        onClick={() => {
                          playDeskSound("tick");
                          setRunsSearch("");
                        }}
                        className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                      >
                        Clear search
                      </button>
                    </div>
                  ) : (
                    <>
                      <ul>
                        {displayedRunLines.map((line) => (
                          <RunRow
                            key={line.id}
                            line={line}
                            hideDollars={hideDollars}
                            isByoModel={Boolean(
                              hasByoKey &&
                                creds.model &&
                                line.model &&
                                line.model.toLowerCase() === creds.model.toLowerCase(),
                            )}
                          />
                        ))}
                      </ul>
                      {hasMoreRuns ? (
                        <div
                          data-testid="spend-runs-pagination-bar"
                          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-gold)] bg-[#fef9eb] px-4 py-2.5 text-xs text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        >
                          <span className="font-mono font-semibold tabular-nums">
                            Showing {displayedRunLines.length} of {visibleLines.length}
                          </span>
                          <button
                            type="button"
                            data-testid="spend-runs-toggle-all"
                            aria-expanded={showAllRuns}
                            onClick={() => {
                              playDeskSound("tick");
                              setExpandedRunsSignature((prev) =>
                                prev === runsPaginationSignature
                                  ? null
                                  : runsPaginationSignature,
                              );
                            }}
                            className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-white px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#faf0cf] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#171207] dark:text-[#f5d57a] dark:hover:bg-[#312610]"
                          >
                            <span>
                              {showAllRuns
                                ? `Show top ${DEFAULT_VISIBLE_SPEND_RUNS}`
                                : `Show all ${visibleLines.length} runs`}
                            </span>
                            <ChevronDown
                              className={
                                showAllRuns
                                  ? "size-3.5 shrink-0 rotate-180 transition-transform duration-150"
                                  : "size-3.5 shrink-0 transition-transform duration-150"
                              }
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      ) : null}
                    </>
                  )}
                </section>
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
