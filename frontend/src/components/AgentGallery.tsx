"use client";

import Link from "next/link";
import type { FormEvent, KeyboardEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Crown,
  FilePenLine,
  NotebookPen,
  PlayCircle,
  Printer,
  RotateCcw,
  Save,
  Scale,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";

import * as api from "@/lib/api";
import type { PerformanceBreakdown } from "@/lib/api";
import type { AgentSummary, Signal, SignalCard } from "@/types/api";
import { sortAgents } from "@/lib/agent-catalog";
import { useMarket, type MarketId } from "@/lib/market-context";
import {
  normalizePortfolioTicker,
  usePortfolioState,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import {
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  TICKER_NOTE_MAX_LENGTH,
  normalizeNoteTicker,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { SignalCompassGauge } from "@/components/IntuitionSignals";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Pill, type PillVariant } from "@/components/primitives";
import { cn } from "@/lib/utils";

const MIN_INSTRUCTIONS_CHARS = 40;
const DESK_WEIGHTS_STORAGE_KEY = "marketpulse-desk-weights-v1";

export type DeskKey = "supply_chain" | "momentum" | "value" | "risk";
export type WeightPresetId = "equal" | "risk_first" | "accuracy" | "custom";
export type DeskWeights = Record<DeskKey, number>;
export type SandboxPosture = "BULLISH" | "MIXED" | "NEUTRAL" | "BEARISH";
export type RegimePhilosophyId =
  | "equal"
  | "risk_first"
  | "accuracy_weighted"
  | "active";
export type AgentDirectoryFilter = "all" | "builtin" | "custom";
export type AgentDirectorySort = "default" | "hit_rate" | "calls";
export type AgentWorkspaceTab = "analysts" | "sandbox";
export type AgentDirectoryStat = {
  hitRate: number | null;
  scoredCalls: number;
  liveCalls: number;
};

const AGENT_WORKSPACE_TABS: ReadonlyArray<{
  id: AgentWorkspaceTab;
  label: string;
  testId: string;
}> = [
  { id: "analysts", label: "Analysts", testId: "agents-tab-analysts" },
  {
    id: "sandbox",
    label: "Conviction Sandbox",
    testId: "agents-tab-sandbox",
  },
];

const AGENT_DIRECTORY_SORT_OPTIONS: ReadonlyArray<{
  id: AgentDirectorySort;
  label: string;
}> = [
  { id: "default", label: "Default" },
  { id: "hit_rate", label: "Top Hit Rate" },
  { id: "calls", label: "Most Calls" },
];

export interface AgentMakerStarterTemplate {
  id: "hkex_southbound" | "earnings_tone" | "options_flow";
  label: string;
  name: string;
  description: string;
  skillContent: string;
}

export const AGENT_MAKER_STARTER_TEMPLATES: readonly AgentMakerStarterTemplate[] = [
  {
    id: "hkex_southbound",
    label: "HKEX Southbound Flow",
    name: "HKEX Southbound Flow Analyst",
    description:
      "Tracks Stock Connect net inflows, short-selling ratios, and HKD liquidity shifts.",
    skillContent:
      "Analyze HKEX Southbound Stock Connect net buying trends, top active turnover rank, short-interest ratio changes, and CNH/HKD liquidity catalysts. Highlight institutional accumulation versus retail crowding and state explicit invalidation levels in HK$.",
  },
  {
    id: "earnings_tone",
    label: "Earnings & Guidance Tone",
    name: "Earnings Guidance Tone Analyst",
    description:
      "Audits management guidance revisions, gross-margin commentary, and capex tone.",
    skillContent:
      "Compare management's latest quarterly revenue and gross-margin guidance against consensus expectations and prior-quarter filings. Flag subtle hedging language, capex acceleration or deceleration, inventory commentary, and exact beat/raise or miss/cut triggers.",
  },
  {
    id: "options_flow",
    label: "Options & Volatility Flow",
    name: "Options Volatility Analyst",
    description:
      "Monitors implied volatility rank, skew shifts, and pre-earnings expected moves.",
    skillContent:
      "Evaluate implied volatility rank, put/call skew shifts, unusual near-dated call or put volume, and options-implied earnings move versus historical realized volatility. Identify crowded positioning and asymmetric risk/reward levels.",
  },
] as const;
type TopDeskBadgeMode = "none" | "unique" | "partial_tie" | "evenly_matched";
type SignalCardWithAgentName = SignalCard & { agent_name?: string | null };

interface SavedDeskWeightsRecord {
  weights: DeskWeights;
  preset: WeightPresetId;
}

interface DeskWeightState {
  activePreset: WeightPresetId;
  customWeights: DeskWeights;
  hasSavedWeights: boolean;
}

interface DeskStanceProfile {
  bullCount: number;
  neutralCount: number;
  bearCount: number;
  total: number;
  avgConviction: number | null;
}

interface DeskConfig {
  key: DeskKey;
  shortLabel: string;
  fullName: string;
  icon: LucideIcon;
  accent: string;
}

interface DeskPlaybook {
  primaryBadge: string;
  retrievalBadges: readonly string[];
  decisionFocus: string;
  horizonLens: string;
}

const SANDBOX_DESKS: readonly DeskConfig[] = [
  {
    key: "supply_chain",
    shortLabel: "Supply Chain",
    fullName: "Supply Chain Analyst",
    icon: Workflow,
    accent: "var(--al-sector-optical)",
  },
  {
    key: "momentum",
    shortLabel: "Momentum",
    fullName: "Momentum Analyst",
    icon: Activity,
    accent: "var(--al-green-bold)",
  },
  {
    key: "value",
    shortLabel: "Value",
    fullName: "Value Analyst",
    icon: Scale,
    accent: "var(--al-sector-ai)",
  },
  {
    key: "risk",
    shortLabel: "Risk",
    fullName: "Risk Analyst",
    icon: ShieldAlert,
    accent: "var(--al-amber-bold)",
  },
] as const;

const EQUAL_WEIGHTS: DeskWeights = {
  supply_chain: 1.0,
  momentum: 1.0,
  value: 1.0,
  risk: 1.0,
};

const RISK_FIRST_WEIGHTS: DeskWeights = {
  supply_chain: 1.0,
  momentum: 1.0,
  value: 1.0,
  risk: 2.0,
};

const PRIORITY_TICKERS_BY_MARKET: Record<MarketId, readonly string[]> = {
  us: ["NVDA", "MSFT", "LLY"],
  hk: ["0700.HK", "9988.HK", "1299.HK"],
};

const PLAYBOOKS_BY_DESK: Record<DeskKey, DeskPlaybook> = {
  supply_chain: {
    primaryBadge: "PageIndex Filings",
    retrievalBadges: [
      "PageIndex Filings",
      "Hybrid RRF",
      "Zero-Lookahead Memory",
    ],
    decisionFocus:
      "Maps upstream bottlenecks, capex guidance, and BOM ripple effects.",
    horizonLens: "5d catalysts & 3m inventory",
  },
  value: {
    primaryBadge: "PageIndex Filings",
    retrievalBadges: [
      "PageIndex Filings",
      "Hybrid RRF",
      "Zero-Lookahead Memory",
    ],
    decisionFocus:
      "Audits cash flow yield, margins, and peer valuation multiples.",
    horizonLens: "3m–1y valuation & revisions",
  },
  momentum: {
    primaryBadge: "Hybrid RRF",
    retrievalBadges: [
      "Hybrid RRF",
      "Zero-Lookahead Memory",
      "PageIndex Filings",
    ],
    decisionFocus:
      "Tracks trend structure, SMA20/50 regimes, and breakout velocity.",
    horizonLens: "5d breakout follow-through",
  },
  risk: {
    primaryBadge: "Zero-Lookahead Memory",
    retrievalBadges: [
      "Zero-Lookahead Memory",
      "PageIndex Filings",
      "Hybrid RRF",
    ],
    decisionFocus:
      "Stress-tests downside asymmetry, regulatory risk, and invalidation triggers.",
    horizonLens: "Capital preservation & invalidation",
  },
};

const FALLBACK_BUILTIN_PLAYBOOK: DeskPlaybook = {
  primaryBadge: "PageIndex Filings",
  retrievalBadges: [
    "PageIndex Filings",
    "Hybrid RRF",
    "Zero-Lookahead Memory",
  ],
  decisionFocus:
    "Synthesizes filings, retrieval evidence, and zero-lookahead memory.",
  horizonLens: "Multi-horizon evidence",
};

function getFetchPerformanceFn(): typeof api.fetchPerformance | null {
  try {
    const fn = api.fetchPerformance;
    return typeof fn === "function" ? fn : null;
  } catch {
    return null;
  }
}

function getFetchSignalsFn(): typeof api.fetchSignals | null {
  try {
    const fn = api.fetchSignals;
    return typeof fn === "function" ? fn : null;
  } catch {
    return null;
  }
}

function agentSlug(agent: AgentSummary): string {
  const slug = agent.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || `agent-${agent.id}`;
}

function classifyDeskKey(raw: string | null | undefined): DeskKey | null {
  const lower = (raw ?? "").trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes("supply")) return "supply_chain";
  if (lower.includes("momentum")) return "momentum";
  if (lower.includes("value")) return "value";
  if (lower.includes("risk")) return "risk";
  return null;
}

function normalizeSignalStance(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY" || upper === "STRONG_BUY") {
    return "BULLISH";
  }
  if (
    upper === "BEARISH" ||
    upper === "SELL" ||
    upper === "AVOID" ||
    upper === "STRONG_SELL"
  ) {
    return "BEARISH";
  }
  return "NEUTRAL";
}

function stanceSign(signal: Signal): -1 | 0 | 1 {
  if (signal === "BULLISH") return 1;
  if (signal === "BEARISH") return -1;
  return 0;
}

function stancePillVariant(signal: Signal | SandboxPosture): PillVariant {
  if (signal === "BULLISH") return "green";
  if (signal === "BEARISH") return "red";
  if (signal === "MIXED") return "amber";
  return "gray";
}

function clampWeight(value: number): number {
  const clamped = Math.max(0.5, Math.min(2.0, value));
  return Math.round(clamped * 4) / 4;
}

function normalizeTickerKey(raw: string): string {
  const norm = normalizePortfolioTicker(raw);
  if (!norm) return "";
  const hkDigits = /^0*(\d{1,4})\.HK$/.exec(norm);
  return hkDigits ? `${hkDigits[1].padStart(4, "0")}.HK` : norm;
}

export function filterCoveredSandboxTickers<T extends { ticker: string }>(
  entries: readonly T[],
  ownedNormalizedKeys: ReadonlySet<string>,
  inBookOnly: boolean,
): T[] {
  if (!inBookOnly) {
    return [...entries];
  }
  if (ownedNormalizedKeys.size === 0) {
    return [];
  }
  const canonicalOwned = new Set<string>();
  for (const rawKey of ownedNormalizedKeys) {
    const normalized = normalizeTickerKey(rawKey);
    if (normalized) {
      canonicalOwned.add(normalized);
    }
  }
  if (canonicalOwned.size === 0) {
    return [];
  }
  return entries.filter((entry) => {
    const key = normalizeTickerKey(entry.ticker);
    return key ? canonicalOwned.has(key) : false;
  });
}

function safePositiveCount(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

function resolveValidHitRateStat(
  stat: AgentDirectoryStat | undefined,
): { hitRate: number; scoredCalls: number } | null {
  if (!stat) return null;
  const scoredCalls = safePositiveCount(stat.scoredCalls);
  if (
    scoredCalls <= 0 ||
    stat.hitRate == null ||
    typeof stat.hitRate !== "number" ||
    !Number.isFinite(stat.hitRate)
  ) {
    return null;
  }
  return { hitRate: stat.hitRate, scoredCalls };
}

/**
 * Pure roster summary label helper for the Agents gallery header pill.
 * Clamps negative and non-finite inputs to `0`.
 */
export function formatAgentRosterSummary(
  builtinCount: number,
  customCount: number,
): string {
  const b =
    typeof builtinCount === "number" &&
    Number.isFinite(builtinCount) &&
    builtinCount > 0
      ? Math.floor(builtinCount)
      : 0;
  const c =
    typeof customCount === "number" &&
    Number.isFinite(customCount) &&
    customCount > 0
      ? Math.floor(customCount)
      : 0;
  if (b === 0 && c === 0) return "";
  if (c > 0) return `${b} built-in · ${c} custom`;
  return `${b} built-in ${b === 1 ? "desk" : "desks"}`;
}

/**
 * Pure, non-mutating specialist directory filter & 3-lens sort helper.
 * - Filters by source (`all`, `builtin`, `custom`).
 * - Sorts by `default` (original input order), `hit_rate` (descending finite
 *   hitRate with `scoredCalls > 0`, tie-break descending `scoredCalls`, then
 *   original index; unscored desks stay at the end in original order), or
 *   `calls` (descending `liveCalls`, tie-break descending `scoredCalls`, then
 *   original index).
 */
export function filterAndSortAgents(
  agents: readonly AgentSummary[],
  options: {
    filter?: AgentDirectoryFilter;
    sortBy?: AgentDirectorySort;
    statsById?: ReadonlyMap<number, AgentDirectoryStat>;
  } = {},
): AgentSummary[] {
  if (!agents || agents.length === 0) return [];

  const filter: AgentDirectoryFilter = options.filter ?? "all";
  const sortBy: AgentDirectorySort = options.sortBy ?? "default";
  const statsById = options.statsById;

  const indexed: Array<{ agent: AgentSummary; originalIndex: number }> = [];
  for (let i = 0; i < agents.length; i += 1) {
    const agent = agents[i];
    if (filter === "builtin" && agent.is_builtin !== true) continue;
    if (filter === "custom" && agent.is_builtin) continue;
    indexed.push({ agent, originalIndex: i });
  }

  if (sortBy === "default" || indexed.length <= 1) {
    return indexed.map((entry) => entry.agent);
  }

  indexed.sort((a, b) => {
    const statA = statsById?.get(a.agent.id);
    const statB = statsById?.get(b.agent.id);

    if (sortBy === "hit_rate") {
      const validA = resolveValidHitRateStat(statA);
      const validB = resolveValidHitRateStat(statB);
      if (validA && validB) {
        if (validB.hitRate !== validA.hitRate) {
          return validB.hitRate - validA.hitRate;
        }
        if (validB.scoredCalls !== validA.scoredCalls) {
          return validB.scoredCalls - validA.scoredCalls;
        }
        return a.originalIndex - b.originalIndex;
      }
      if (validA) return -1;
      if (validB) return 1;
      return a.originalIndex - b.originalIndex;
    }

    const liveA = safePositiveCount(statA?.liveCalls);
    const liveB = safePositiveCount(statB?.liveCalls);
    if (liveB !== liveA) {
      return liveB - liveA;
    }

    const scoredA = safePositiveCount(statA?.scoredCalls);
    const scoredB = safePositiveCount(statB?.scoredCalls);
    if (scoredB !== scoredA) {
      return scoredB - scoredA;
    }

    return a.originalIndex - b.originalIndex;
  });

  return indexed.map((entry) => entry.agent);
}

function normalizeHkexSearchQuery(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return null;
  const match = /^(?:HKEX:)?0*([1-9]\d{0,3})(?:\.HK)?$/.exec(cleaned);
  if (!match) return null;
  return `${match[1].padStart(4, "0")}.HK`;
}

/**
 * Pure, non-mutating Consensus Sandbox covered ticker search helper.
 * Matches trimmed case-insensitive substrings on `ticker.toUpperCase()` plus
 * canonical HKEX numeric shorthand (e.g. `"700"`, `"00700"`, `"HKEX:700"` ->
 * `"0700.HK"`, without false-matching `"007"` to `"0700.HK"`).
 */
export function filterSandboxTickersByQuery<T extends { ticker: string }>(
  entries: readonly T[],
  query: string,
): T[] {
  const trimmed = (query ?? "").trim();
  if (!trimmed) {
    return [...entries];
  }
  const upperQuery = trimmed.toUpperCase();
  const hkexCanonicalQuery = normalizeHkexSearchQuery(trimmed);

  return entries.filter((entry) => {
    const tickerUpper = (entry.ticker ?? "").trim().toUpperCase();
    if (!tickerUpper) return false;
    if (tickerUpper.includes(upperQuery)) return true;
    if (hkexCanonicalQuery) {
      const entryCanonical = normalizeTickerKey(tickerUpper);
      if (entryCanonical === hkexCanonicalQuery) return true;
    }
    return false;
  });
}

function weightsMatch(a: DeskWeights, b: DeskWeights): boolean {
  return (
    Math.abs(a.supply_chain - b.supply_chain) < 1e-6 &&
    Math.abs(a.momentum - b.momentum) < 1e-6 &&
    Math.abs(a.value - b.value) < 1e-6 &&
    Math.abs(a.risk - b.risk) < 1e-6
  );
}

function readSavedDeskWeights(): SavedDeskWeightsRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DESK_WEIGHTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    const candidate =
      obj.weights && typeof obj.weights === "object"
        ? (obj.weights as Record<string, unknown>)
        : obj;

    const sc = candidate.supply_chain;
    const mom = candidate.momentum;
    const val = candidate.value;
    const risk = candidate.risk;

    if (
      typeof sc !== "number" ||
      !Number.isFinite(sc) ||
      typeof mom !== "number" ||
      !Number.isFinite(mom) ||
      typeof val !== "number" ||
      !Number.isFinite(val) ||
      typeof risk !== "number" ||
      !Number.isFinite(risk)
    ) {
      return null;
    }

    const weights: DeskWeights = {
      supply_chain: clampWeight(sc),
      momentum: clampWeight(mom),
      value: clampWeight(val),
      risk: clampWeight(risk),
    };

    const rawPreset = obj.preset;
    let preset: WeightPresetId = "custom";
    if (rawPreset === "equal" && weightsMatch(weights, EQUAL_WEIGHTS)) {
      preset = "equal";
    } else if (
      rawPreset === "risk_first" &&
      weightsMatch(weights, RISK_FIRST_WEIGHTS)
    ) {
      preset = "risk_first";
    } else if (weightsMatch(weights, EQUAL_WEIGHTS)) {
      preset = "equal";
    } else if (weightsMatch(weights, RISK_FIRST_WEIGHTS)) {
      preset = "risk_first";
    }

    return { weights, preset };
  } catch {
    return null;
  }
}

function writeSavedDeskWeights(
  weights: DeskWeights,
  preset: WeightPresetId,
): boolean {
  if (typeof window === "undefined") return false;
  try {
    const payload = {
      supply_chain: clampWeight(weights.supply_chain),
      momentum: clampWeight(weights.momentum),
      value: clampWeight(weights.value),
      risk: clampWeight(weights.risk),
      preset,
    };
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(payload),
    );
    return true;
  } catch {
    return false;
  }
}

function clearSavedDeskWeights(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DESK_WEIGHTS_STORAGE_KEY);
  } catch {
    /* ignore storage restrictions */
  }
}

function createInitialDeskWeightState(): DeskWeightState {
  const saved = readSavedDeskWeights();
  if (!saved) {
    return {
      activePreset: "equal",
      customWeights: EQUAL_WEIGHTS,
      hasSavedWeights: false,
    };
  }
  return {
    activePreset: saved.preset,
    customWeights: saved.weights,
    hasSavedWeights: true,
  };
}

function parseTimestampMs(raw: string | null | undefined): number {
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function resolveDeskHitRate(
  deskKey: DeskKey,
  agents: AgentSummary[],
  statsByAgent: Map<string, PerformanceBreakdown>,
): number | null {
  for (const agent of agents) {
    if (classifyDeskKey(agent.name) !== deskKey) continue;
    const stat = statsByAgent.get(agent.name.trim().toLowerCase());
    const rate = resolveHitRate(stat);
    if (rate != null) return rate;
  }
  for (const [key, stat] of statsByAgent.entries()) {
    if (classifyDeskKey(key) !== deskKey) continue;
    const rate = resolveHitRate(stat);
    if (rate != null) return rate;
  }
  return null;
}

function computeAccuracyWeights(
  agents: AgentSummary[],
  statsByAgent: Map<string, PerformanceBreakdown>,
): DeskWeights {
  const next: DeskWeights = { ...EQUAL_WEIGHTS };
  for (const desk of SANDBOX_DESKS) {
    const rate = resolveDeskHitRate(desk.key, agents, statsByAgent);
    if (rate != null) {
      next[desk.key] = clampWeight(rate * 2);
    }
  }
  return next;
}

interface CoveredTickerEntry {
  ticker: string;
  cardsByDesk: Partial<Record<DeskKey, SignalCard>>;
  coveredCount: number;
  latestMs: number;
}

export interface WeightedVerdictResult {
  score: number;
  posture: SandboxPosture;
  compassSignal: Signal;
  weightedAvgConviction: number | null;
  avgConfidencePct: number | null;
  gaugeLabel: string;
  bullishCount: number;
  neutralCount: number;
  bearishCount: number;
}

export interface RegimeSensitivityRow {
  id: RegimePhilosophyId;
  label: string;
  presetId: Exclude<WeightPresetId, "custom"> | null;
  weights: DeskWeights;
  normalizedWeights: DeskWeights;
  verdict: WeightedVerdictResult;
  score: number;
  posture: SandboxPosture;
  isMatched: boolean;
}

export interface RegimeSensitivityMatrixInput {
  cardsByDesk: Partial<Record<DeskKey, SignalCard>>;
  activeWeights: DeskWeights;
  accuracyWeights?: DeskWeights;
  activePreset?: WeightPresetId;
}

export interface RegimeSensitivityMatrix {
  rows: readonly [
    RegimeSensitivityRow,
    RegimeSensitivityRow,
    RegimeSensitivityRow,
    RegimeSensitivityRow,
  ];
  isUnanimous: boolean;
  stabilityLabel: "Unanimous across regimes" | "Weight-sensitive call";
  scoreSpread: number;
  minScore: number;
  maxScore: number;
}

function normalizeDeskWeights(weights: DeskWeights): DeskWeights {
  const sc =
    Number.isFinite(weights.supply_chain) && weights.supply_chain > 0
      ? weights.supply_chain
      : 0;
  const mom =
    Number.isFinite(weights.momentum) && weights.momentum > 0
      ? weights.momentum
      : 0;
  const val =
    Number.isFinite(weights.value) && weights.value > 0 ? weights.value : 0;
  const risk =
    Number.isFinite(weights.risk) && weights.risk > 0 ? weights.risk : 0;
  const total = sc + mom + val + risk;
  if (total <= 0) {
    return {
      supply_chain: 0.25,
      momentum: 0.25,
      value: 0.25,
      risk: 0.25,
    };
  }
  return {
    supply_chain: Math.round((sc / total) * 10000) / 10000,
    momentum: Math.round((mom / total) * 10000) / 10000,
    value: Math.round((val / total) * 10000) / 10000,
    risk: Math.round((risk / total) * 10000) / 10000,
  };
}

function formatNormalizedShares(normalized: DeskWeights): string {
  const sc = Math.round(normalized.supply_chain * 100);
  const mom = Math.round(normalized.momentum * 100);
  const val = Math.round(normalized.value * 100);
  const risk = Math.round(normalized.risk * 100);
  return `SC ${sc}% · M ${mom}% · V ${val}% · R ${risk}%`;
}

function computeWeightedVerdict(
  cardsByDesk: Partial<Record<DeskKey, SignalCard>>,
  weights: DeskWeights,
): WeightedVerdictResult {
  let weightedDirectionalSum = 0;
  let totalWeightedConviction = 0;
  let totalWeight = 0;
  let confidenceWeightedSum = 0;
  let confidenceWeightTotal = 0;
  let bullishCount = 0;
  let neutralCount = 0;
  let bearishCount = 0;

  for (const desk of SANDBOX_DESKS) {
    const card = cardsByDesk[desk.key];
    if (!card) continue;
    const stance = normalizeSignalStance(card.signal);
    const weight = weights[desk.key] ?? 1.0;
    const rawConv =
      typeof card.conviction === "number" &&
      Number.isFinite(card.conviction) &&
      card.conviction > 0
        ? Math.max(1, Math.min(5, card.conviction))
        : 3;

    if (stance === "BULLISH") bullishCount += 1;
    else if (stance === "BEARISH") bearishCount += 1;
    else neutralCount += 1;

    weightedDirectionalSum += stanceSign(stance) * rawConv * weight;
    totalWeightedConviction += rawConv * weight;
    totalWeight += weight;

    if (typeof card.confidence === "number" && Number.isFinite(card.confidence)) {
      const normalizedConf =
        card.confidence <= 1 ? card.confidence * 100 : card.confidence;
      confidenceWeightedSum += Math.max(0, Math.min(100, normalizedConf)) * weight;
      confidenceWeightTotal += weight;
    }
  }

  const score =
    totalWeightedConviction > 0
      ? Math.max(
          -100,
          Math.min(
            100,
            Math.round((weightedDirectionalSum / totalWeightedConviction) * 100),
          ),
        )
      : 0;

  let posture: SandboxPosture;
  if (score >= 15) {
    posture = "BULLISH";
  } else if (score <= -15) {
    posture = "BEARISH";
  } else if (bullishCount > 0 && bearishCount > 0) {
    posture = "MIXED";
  } else {
    posture = "NEUTRAL";
  }

  const compassSignal: Signal =
    posture === "BULLISH"
      ? "BULLISH"
      : posture === "BEARISH"
        ? "BEARISH"
        : "NEUTRAL";

  const weightedAvgConviction =
    totalWeight > 0
      ? Math.max(
          1,
          Math.min(5, Math.round((totalWeightedConviction / totalWeight) * 10) / 10),
        )
      : null;

  const gaugeLabel =
    posture === "BULLISH"
      ? score >= 60
        ? "Strong Bullish"
        : "Constructive Bull"
      : posture === "BEARISH"
        ? score <= -60
          ? "Strong Bearish"
          : "Cautious Bear"
        : posture === "MIXED"
          ? "Mixed Consensus"
          : "Neutral Balance";

  return {
    score,
    posture,
    compassSignal,
    weightedAvgConviction,
    avgConfidencePct:
      confidenceWeightTotal > 0
        ? Math.round(confidenceWeightedSum / confidenceWeightTotal)
        : null,
    gaugeLabel,
    bullishCount,
    neutralCount,
    bearishCount,
  };
}

function formatSignedScore(score: number): string {
  if (score > 0) return `+${score}`;
  return String(score);
}

/**
 * Computes a 4-philosophy sensitivity stress-test across the 3 canonical weighting
 * regimes (`equal`, `risk_first`, `accuracy_weighted`) plus the user's current
 * `active` mix. Unanimity and score spread are evaluated over the 3 canonical
 * regimes so investors immediately see how resilient the ticker's house call is
 * to specialist disagreement.
 */
export function computeRegimeSensitivityMatrix(
  input: RegimeSensitivityMatrixInput,
): RegimeSensitivityMatrix {
  const resolvedAccuracyWeights: DeskWeights = input.accuracyWeights
    ? { ...input.accuracyWeights }
    : { ...EQUAL_WEIGHTS };
  const resolvedActiveWeights: DeskWeights = { ...input.activeWeights };

  const equalVerdict = computeWeightedVerdict(input.cardsByDesk, EQUAL_WEIGHTS);
  const riskFirstVerdict = computeWeightedVerdict(
    input.cardsByDesk,
    RISK_FIRST_WEIGHTS,
  );
  const accuracyVerdict = computeWeightedVerdict(
    input.cardsByDesk,
    resolvedAccuracyWeights,
  );
  const activeVerdict = computeWeightedVerdict(
    input.cardsByDesk,
    resolvedActiveWeights,
  );

  let matchedRegime: RegimePhilosophyId;
  if (input.activePreset === "equal") {
    matchedRegime = "equal";
  } else if (input.activePreset === "risk_first") {
    matchedRegime = "risk_first";
  } else if (input.activePreset === "accuracy") {
    matchedRegime = "accuracy_weighted";
  } else if (input.activePreset === "custom") {
    matchedRegime = "active";
  } else if (weightsMatch(resolvedActiveWeights, EQUAL_WEIGHTS)) {
    matchedRegime = "equal";
  } else if (weightsMatch(resolvedActiveWeights, RISK_FIRST_WEIGHTS)) {
    matchedRegime = "risk_first";
  } else if (weightsMatch(resolvedActiveWeights, resolvedAccuracyWeights)) {
    matchedRegime = "accuracy_weighted";
  } else {
    matchedRegime = "active";
  }

  const rows: RegimeSensitivityMatrix["rows"] = [
    {
      id: "equal",
      label: "Equal (25% × 4)",
      presetId: "equal",
      weights: { ...EQUAL_WEIGHTS },
      normalizedWeights: normalizeDeskWeights(EQUAL_WEIGHTS),
      verdict: equalVerdict,
      score: equalVerdict.score,
      posture: equalVerdict.posture,
      isMatched: matchedRegime === "equal",
    },
    {
      id: "risk_first",
      label: "Risk-First",
      presetId: "risk_first",
      weights: { ...RISK_FIRST_WEIGHTS },
      normalizedWeights: normalizeDeskWeights(RISK_FIRST_WEIGHTS),
      verdict: riskFirstVerdict,
      score: riskFirstVerdict.score,
      posture: riskFirstVerdict.posture,
      isMatched: matchedRegime === "risk_first",
    },
    {
      id: "accuracy_weighted",
      label: "Accuracy-Weighted",
      presetId: "accuracy",
      weights: resolvedAccuracyWeights,
      normalizedWeights: normalizeDeskWeights(resolvedAccuracyWeights),
      verdict: accuracyVerdict,
      score: accuracyVerdict.score,
      posture: accuracyVerdict.posture,
      isMatched: matchedRegime === "accuracy_weighted",
    },
    {
      id: "active",
      label: "Active Mix",
      presetId: null,
      weights: resolvedActiveWeights,
      normalizedWeights: normalizeDeskWeights(resolvedActiveWeights),
      verdict: activeVerdict,
      score: activeVerdict.score,
      posture: activeVerdict.posture,
      isMatched: matchedRegime === "active",
    },
  ];

  const canonicalScores = [
    equalVerdict.score,
    riskFirstVerdict.score,
    accuracyVerdict.score,
  ];
  const minScore = Math.min(...canonicalScores);
  const maxScore = Math.max(...canonicalScores);
  const scoreSpread = Math.round(maxScore - minScore);
  const isUnanimous =
    equalVerdict.posture === riskFirstVerdict.posture &&
    equalVerdict.posture === accuracyVerdict.posture;

  return {
    rows,
    isUnanimous,
    stabilityLabel: isUnanimous
      ? "Unanimous across regimes"
      : "Weight-sensitive call",
    scoreSpread,
    minScore,
    maxScore,
  };
}

function weightPresetLabel(preset: WeightPresetId): string {
  if (preset === "equal") return "Equal Weight";
  if (preset === "risk_first") return "Risk-First";
  if (preset === "accuracy") return "Accuracy-Weighted";
  return "Custom Mix";
}

export interface AgentRegimeNoteSummaryInput {
  ticker: string;
  presetLabel: string;
  posture: SandboxPosture;
  score: number;
  isUnanimous: boolean;
  scoreSpread: number;
  weights: DeskWeights;
}

export function buildAgentRegimeNoteSummary(
  params: AgentRegimeNoteSummaryInput,
): string {
  const ticker =
    normalizeNoteTicker(params.ticker) ||
    params.ticker.trim().toUpperCase() ||
    "UNKNOWN";
  const presetLabel =
    params.presetLabel
      .replace(/[\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Equal Weight";
  const safeScore = Number.isFinite(params.score)
    ? Math.round(params.score)
    : 0;
  const safeSpread = Number.isFinite(params.scoreSpread)
    ? Math.max(0, Math.round(params.scoreSpread))
    : 0;
  const stabilitySegment = params.isUnanimous
    ? "Unanimous across 4 regimes"
    : `Weight-Sensitive Δ${safeSpread}`;
  const normalized = normalizeDeskWeights(params.weights);
  const sc = Math.round(normalized.supply_chain * 100);
  const mom = Math.round(normalized.momentum * 100);
  const val = Math.round(normalized.value * 100);
  const risk = Math.round(normalized.risk * 100);

  const raw = `[Desk Regime · ${presetLabel}] ${ticker} · ${params.posture} (${formatSignedScore(safeScore)}) · ${stabilitySegment} · Weights SC ${sc}%/Mom ${mom}%/Val ${val}%/Risk ${risk}%`;
  const singleLine = raw.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();

  if (singleLine.length <= TICKER_NOTE_MAX_LENGTH) {
    return singleLine;
  }
  return `${singleLine.slice(0, TICKER_NOTE_MAX_LENGTH - 1).trimEnd()}…`;
}

function escapeMarkdownTableCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

export interface AgentSandboxMarkdownInput {
  ticker: string;
  presetLabel: string;
  weights: DeskWeights;
  cardsByDesk: Partial<Record<DeskKey, SignalCard>>;
  verdict?: WeightedVerdictResult | null;
  equalVerdict?: WeightedVerdictResult | null;
  dateStamp?: string;
}

export function buildAgentSandboxMarkdown(
  input: AgentSandboxMarkdownInput,
): string {
  const ticker = input.ticker.trim().toUpperCase() || "UNKNOWN";
  const presetLabel = input.presetLabel.trim() || "Equal Weight";
  const dateStamp =
    input.dateStamp && /^\d{4}-\d{2}-\d{2}$/.test(input.dateStamp.trim())
      ? input.dateStamp.trim()
      : new Date().toISOString().slice(0, 10);

  const weighted =
    input.verdict ?? computeWeightedVerdict(input.cardsByDesk, input.weights);
  const equal =
    input.equalVerdict ??
    computeWeightedVerdict(input.cardsByDesk, EQUAL_WEIGHTS);
  const scoreDelta = weighted.score - equal.score;
  const deltaSuffix =
    scoreDelta !== 0
      ? ` (${scoreDelta > 0 ? "+" : ""}${scoreDelta} pts vs Equal baseline ${formatSignedScore(equal.score)})`
      : "";

  const lines: string[] = [
    `# MarketPulse Specialist Board & Weight Sandbox (${ticker} · ${presetLabel} · ${dateStamp})`,
    "",
    `**Posture:** ${weighted.posture} (${weighted.gaugeLabel}) · **Weighted Score:** ${formatSignedScore(weighted.score)}${deltaSuffix} · **Active Preset:** ${presetLabel}`,
    "",
    "| Desk | Weight | Signal | Conviction | Retrieval Stack |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const desk of SANDBOX_DESKS) {
    const card = input.cardsByDesk[desk.key];
    const weight = input.weights[desk.key] ?? 1.0;
    const signalLabel = card ? normalizeSignalStance(card.signal) : "Unassigned";
    const conv =
      card &&
      typeof card.conviction === "number" &&
      Number.isFinite(card.conviction)
        ? `${Math.max(0, Math.min(5, Math.round(card.conviction)))}/5`
        : "—";
    const retrievalStack = PLAYBOOKS_BY_DESK[desk.key].retrievalBadges.join(" · ");
    lines.push(
      `| ${escapeMarkdownTableCell(desk.fullName)} | ${weight.toFixed(2)}× | ${signalLabel} | ${conv} | ${escapeMarkdownTableCell(retrievalStack)} |`,
    );
  }

  lines.push(
    "",
    "> Generated by MarketPulse · 4-Desk Adversarial Research Board · Not financial advice.",
  );

  return lines.join("\n");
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

function resolvePlaybook(agentName: string): DeskPlaybook {
  const deskKey = classifyDeskKey(agentName);
  return deskKey ? PLAYBOOKS_BY_DESK[deskKey] : FALLBACK_BUILTIN_PLAYBOOK;
}

function resolveHitRate(stat: PerformanceBreakdown | undefined): number | null {
  if (!stat || stat.n <= 0) return null;
  if (typeof stat.hit_rate === "number" && Number.isFinite(stat.hit_rate)) {
    return Math.max(0, Math.min(1, stat.hit_rate));
  }
  return Math.max(0, Math.min(1, stat.correct / stat.n));
}

function hitRatePalette(hitRate: number): { bar: string; fg: string } {
  if (hitRate >= 0.6) {
    return { bar: "var(--al-bullish)", fg: "var(--al-green-fg)" };
  }
  if (hitRate >= 0.45) {
    return { bar: "var(--al-amber-bold)", fg: "var(--al-amber-fg)" };
  }
  return { bar: "var(--al-bearish)", fg: "var(--al-red-fg)" };
}

function agentRoleMeta(
  name: string,
  isBuiltin: boolean,
): {
  roleLabel: string;
  icon: LucideIcon;
  accent: string;
} {
  const lower = name.toLowerCase();
  if (lower.includes("supply")) {
    return {
      roleLabel: "Supply Chain Desk",
      icon: Workflow,
      accent: "var(--al-sector-optical)",
    };
  }
  if (lower.includes("value")) {
    return {
      roleLabel: "Value & Fundamentals",
      icon: Scale,
      accent: "var(--al-sector-ai)",
    };
  }
  if (lower.includes("momentum")) {
    return {
      roleLabel: "Momentum & Technicals",
      icon: Activity,
      accent: "var(--al-green-bold)",
    };
  }
  if (lower.includes("risk")) {
    return {
      roleLabel: "Risk & Governance",
      icon: ShieldAlert,
      accent: "var(--al-amber-bold)",
    };
  }
  return {
    roleLabel: isBuiltin ? "Specialist Analyst" : "Custom Skill Lane",
    icon: Sparkles,
    accent: "var(--al-gold)",
  };
}

export function AgentGallery() {
  const { market } = useMarket();
  const portfolio = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AgentWorkspaceTab>("analysts");
  const tabButtonRefs = useRef<
    Record<AgentWorkspaceTab, HTMLButtonElement | null>
  >({
    analysts: null,
    sandbox: null,
  });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [skillContent, setSkillContent] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);
  const [expandedPlaybooks, setExpandedPlaybooks] = useState<Record<number, boolean>>({});
  const [agentFilter, setAgentFilter] = useState<AgentDirectoryFilter>("all");
  const [agentSort, setAgentSort] = useState<AgentDirectorySort>("default");
  const [tickerSelection, setTickerSelection] = useState<{
    market: MarketId;
    ticker: string;
  } | null>(null);
  const [sandboxInBookOnly, setSandboxInBookOnly] = useState(false);
  const [sandboxSearchState, setSandboxSearchState] = useState<{
    market: MarketId;
    query: string;
  }>({ market, query: "" });
  const [weightState, setWeightState] = useState<DeskWeightState>(
    createInitialDeskWeightState,
  );
  const { activePreset, customWeights, hasSavedWeights } = weightState;
  const [savedWeightsFeedback, setSavedWeightsFeedback] = useState(false);
  const [savedRegimeNoteTicker, setSavedRegimeNoteTicker] = useState<
    string | null
  >(null);
  const [copiedWeights, setCopiedWeights] = useState(false);
  const copyWeightsTimerRef = useRef<number | null>(null);
  const saveWeightsTimerRef = useRef<number | null>(null);
  const saveRegimeNoteTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  const ownedHoldingsByTicker = useMemo(() => {
    const map = new Map<string, PortfolioHolding>();
    for (const holding of portfolio.holdings) {
      const key = normalizeTickerKey(holding.ticker);
      if (key && !map.has(key)) {
        map.set(key, holding);
      }
    }
    return map;
  }, [portfolio.holdings]);

  const ownedNormalizedKeys = useMemo(
    () => new Set<string>(ownedHoldingsByTicker.keys()),
    [ownedHoldingsByTicker],
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyWeightsTimerRef.current !== null) {
        window.clearTimeout(copyWeightsTimerRef.current);
        copyWeightsTimerRef.current = null;
      }
      if (saveWeightsTimerRef.current !== null) {
        window.clearTimeout(saveWeightsTimerRef.current);
        saveWeightsTimerRef.current = null;
      }
      if (saveRegimeNoteTimerRef.current !== null) {
        window.clearTimeout(saveRegimeNoteTimerRef.current);
        saveRegimeNoteTimerRef.current = null;
      }
    };
  }, []);

  const agents = useQuery({
    queryKey: ["agents"],
    queryFn: () => api.fetchAgents(),
    retry: false,
    staleTime: 60_000,
  });

  const fetchPerformanceFn = getFetchPerformanceFn();
  const fetchSignalsFn = getFetchSignalsFn();

  const performance = useQuery({
    queryKey: ["agent-performance", market],
    queryFn: async () =>
      fetchPerformanceFn
        ? (await fetchPerformanceFn({ market, source: "analyst", horizon: "5" })) ?? null
        : null,
    enabled: fetchPerformanceFn !== null,
    retry: false,
    staleTime: 60_000,
  });

  const signals = useQuery({
    queryKey: ["agent-sandbox-signals", market],
    queryFn: async () => {
      if (!fetchSignalsFn) return null;
      try {
        const res = await fetchSignalsFn({ market, page: 1, page_size: 40 });
        return res ?? null;
      } catch {
        return null;
      }
    },
    enabled: fetchSignalsFn !== null,
    retry: false,
    staleTime: 60_000,
  });

  const items = useMemo(
    () => sortAgents(agents.data ?? []),
    [agents.data],
  );

  const statsByAgent = useMemo(() => {
    const map = new Map<string, PerformanceBreakdown>();
    const rows = performance.data?.by_agent ?? [];
    for (const row of rows) {
      if (!row?.key) continue;
      map.set(row.key.trim().toLowerCase(), row);
    }
    return map;
  }, [performance.data?.by_agent]);

  const topDesks = useMemo(() => {
    const candidates: Array<{ id: number; rate: number; n: number }> = [];
    let scoredDeskCount = 0;

    for (const agent of items) {
      const stat = statsByAgent.get(agent.name.trim().toLowerCase());
      const rate = resolveHitRate(stat);
      if (!stat || stat.n < 1 || rate == null) continue;
      scoredDeskCount += 1;
      if (rate < 0.5) continue;
      candidates.push({ id: agent.id, rate, n: stat.n });
    }

    if (candidates.length === 0) {
      return {
        ids: new Set<number>(),
        mode: "none" as TopDeskBadgeMode,
        scoredDeskCount,
      };
    }

    const maxRate = Math.max(...candidates.map((c) => c.rate));
    const rateLeaders = candidates.filter((c) => Math.abs(c.rate - maxRate) < 1e-9);
    const maxCount = Math.max(...rateLeaders.map((c) => c.n));
    const leaders = rateLeaders.filter((c) => c.n === maxCount);
    const topCount = leaders.length;

    let mode: TopDeskBadgeMode = "none";
    if (topCount === 1) {
      mode = "unique";
    } else if (topCount === scoredDeskCount && scoredDeskCount > 1) {
      mode = "evenly_matched";
    } else if (topCount > 1 && topCount < scoredDeskCount) {
      mode = "partial_tie";
    }

    return {
      ids: new Set(leaders.map((c) => c.id)),
      mode,
      scoredDeskCount,
    };
  }, [items, statsByAgent]);

  const stanceProfilesByAgentId = useMemo(() => {
    const rawCards = Array.isArray(signals.data?.items)
      ? (signals.data.items as SignalCardWithAgentName[])
      : [];
    const map = new Map<number, DeskStanceProfile>();
    if (rawCards.length === 0 || items.length === 0) return map;

    const agentIds = new Set<number>();
    const agentIdByName = new Map<string, number>();
    const agentIdByDeskKey = new Map<DeskKey, number>();

    for (const agent of items) {
      agentIds.add(agent.id);
      agentIdByName.set(agent.name.trim().toLowerCase(), agent.id);
      if (agent.is_builtin) {
        const dk = classifyDeskKey(agent.name);
        if (dk && !agentIdByDeskKey.has(dk)) {
          agentIdByDeskKey.set(dk, agent.id);
        }
      }
    }

    const accumulators = new Map<
      number,
      {
        bullCount: number;
        neutralCount: number;
        bearCount: number;
        total: number;
        convictionSum: number;
        convictionCount: number;
      }
    >();

    for (const card of rawCards) {
      let matchedId: number | undefined;
      if (card.agent_id != null && agentIds.has(card.agent_id)) {
        matchedId = card.agent_id;
      } else if (typeof card.agent_name === "string" && card.agent_name.trim()) {
        const normalizedName = card.agent_name.trim().toLowerCase();
        matchedId = agentIdByName.get(normalizedName);
        if (matchedId === undefined) {
          const dk = classifyDeskKey(normalizedName);
          if (dk) matchedId = agentIdByDeskKey.get(dk);
        }
      } else {
        const dk = classifyDeskKey(card.signal_type);
        if (dk) matchedId = agentIdByDeskKey.get(dk);
      }

      if (matchedId === undefined) continue;

      let acc = accumulators.get(matchedId);
      if (!acc) {
        acc = {
          bullCount: 0,
          neutralCount: 0,
          bearCount: 0,
          total: 0,
          convictionSum: 0,
          convictionCount: 0,
        };
        accumulators.set(matchedId, acc);
      }

      const stance = normalizeSignalStance(card.signal);
      if (stance === "BULLISH") acc.bullCount += 1;
      else if (stance === "BEARISH") acc.bearCount += 1;
      else acc.neutralCount += 1;
      acc.total += 1;

      if (
        typeof card.conviction === "number" &&
        Number.isFinite(card.conviction) &&
        card.conviction > 0
      ) {
        acc.convictionSum += Math.max(1, Math.min(5, card.conviction));
        acc.convictionCount += 1;
      }
    }

    for (const [agentId, acc] of accumulators.entries()) {
      map.set(agentId, {
        bullCount: acc.bullCount,
        neutralCount: acc.neutralCount,
        bearCount: acc.bearCount,
        total: acc.total,
        avgConviction:
          acc.convictionCount > 0
            ? Math.round((acc.convictionSum / acc.convictionCount) * 10) / 10
            : null,
      });
    }

    return map;
  }, [items, signals.data]);

  const coveredTickers = useMemo<CoveredTickerEntry[]>(() => {
    const rawCards = Array.isArray(signals.data?.items) ? signals.data.items : [];
    if (rawCards.length === 0) return [];

    const agentNameById = new Map<number, string>();
    for (const agent of items) {
      agentNameById.set(agent.id, agent.name);
    }

    const byTicker = new Map<
      string,
      { cardsByDesk: Partial<Record<DeskKey, SignalCard>>; latestMs: number }
    >();

    for (const card of rawCards) {
      const ticker = (card.ticker ?? "").trim().toUpperCase();
      if (!ticker) continue;

      const agentName = card.agent_id != null ? agentNameById.get(card.agent_id) : undefined;
      const deskKey = classifyDeskKey(agentName) ?? classifyDeskKey(card.signal_type);
      if (!deskKey) continue;

      let bucket = byTicker.get(ticker);
      if (!bucket) {
        bucket = { cardsByDesk: {}, latestMs: 0 };
        byTicker.set(ticker, bucket);
      }

      const cardMs = parseTimestampMs(card.created_at);
      const existing = bucket.cardsByDesk[deskKey];
      const existingMs = existing ? parseTimestampMs(existing.created_at) : -1;

      if (!existing || cardMs > existingMs || (cardMs === existingMs && card.id > existing.id)) {
        bucket.cardsByDesk[deskKey] = card;
      }
      if (cardMs > bucket.latestMs) {
        bucket.latestMs = cardMs;
      }
    }

    const priorityList = PRIORITY_TICKERS_BY_MARKET[market];
    const priorityRank = new Map<string, number>(
      priorityList.map((symbol, idx) => [symbol, idx]),
    );

    const entries: CoveredTickerEntry[] = Array.from(byTicker.entries()).map(
      ([ticker, bucket]) => ({
        ticker,
        cardsByDesk: bucket.cardsByDesk,
        coveredCount: Object.keys(bucket.cardsByDesk).length,
        latestMs: bucket.latestMs,
      }),
    );

    entries.sort((a, b) => {
      const rankA = priorityRank.get(a.ticker);
      const rankB = priorityRank.get(b.ticker);
      if (rankA != null && rankB != null) return rankA - rankB;
      if (rankA != null) return -1;
      if (rankB != null) return 1;
      if (b.coveredCount !== a.coveredCount) return b.coveredCount - a.coveredCount;
      if (b.latestMs !== a.latestMs) return b.latestMs - a.latestMs;
      return a.ticker.localeCompare(b.ticker);
    });

    return entries;
  }, [items, market, signals.data]);

  const inBookCoveredCount = useMemo(() => {
    if (coveredTickers.length === 0 || ownedNormalizedKeys.size === 0) return 0;
    let count = 0;
    for (const entry of coveredTickers) {
      const normKey = normalizeTickerKey(entry.ticker);
      if (normKey && ownedNormalizedKeys.has(normKey)) {
        count += 1;
      }
    }
    return count;
  }, [coveredTickers, ownedNormalizedKeys]);

  const hasMixedCoveredBook =
    inBookCoveredCount > 0 && inBookCoveredCount < coveredTickers.length;

  const effectiveSandboxInBookOnly = sandboxInBookOnly && hasMixedCoveredBook;

  const inBookFilteredTickers = useMemo(
    () =>
      filterCoveredSandboxTickers(
        coveredTickers,
        ownedNormalizedKeys,
        effectiveSandboxInBookOnly,
      ),
    [coveredTickers, ownedNormalizedKeys, effectiveSandboxInBookOnly],
  );

  const showSandboxTickerSearch = coveredTickers.length >= 4;
  const rawSandboxQuery =
    sandboxSearchState.market === market ? sandboxSearchState.query : "";
  const effectiveSandboxQuery = showSandboxTickerSearch ? rawSandboxQuery : "";

  const visibleCoveredTickers = useMemo(
    () =>
      filterSandboxTickersByQuery(inBookFilteredTickers, effectiveSandboxQuery),
    [inBookFilteredTickers, effectiveSandboxQuery],
  );

  const activeTickerEntry = useMemo(() => {
    if (coveredTickers.length === 0) return null;
    if (visibleCoveredTickers.length > 0) {
      if (tickerSelection && tickerSelection.market === market) {
        const matched = visibleCoveredTickers.find(
          (entry) => entry.ticker === tickerSelection.ticker,
        );
        if (matched) return matched;
      }
      return visibleCoveredTickers[0];
    }
    const fallbackPool =
      inBookFilteredTickers.length > 0 ? inBookFilteredTickers : coveredTickers;
    if (tickerSelection && tickerSelection.market === market) {
      const matchedFallback = fallbackPool.find(
        (entry) => entry.ticker === tickerSelection.ticker,
      );
      if (matchedFallback) return matchedFallback;
    }
    return fallbackPool[0] ?? null;
  }, [
    coveredTickers,
    inBookFilteredTickers,
    visibleCoveredTickers,
    market,
    tickerSelection,
  ]);

  const accuracyWeights = useMemo(
    () => computeAccuracyWeights(items, statsByAgent),
    [items, statsByAgent],
  );

  const deskHitRates = useMemo(() => {
    const rates: Record<DeskKey, number | null> = {
      supply_chain: resolveDeskHitRate("supply_chain", items, statsByAgent),
      momentum: resolveDeskHitRate("momentum", items, statsByAgent),
      value: resolveDeskHitRate("value", items, statsByAgent),
      risk: resolveDeskHitRate("risk", items, statsByAgent),
    };
    return rates;
  }, [items, statsByAgent]);

  const effectiveWeights: DeskWeights = useMemo(() => {
    if (activePreset === "equal") return EQUAL_WEIGHTS;
    if (activePreset === "risk_first") return RISK_FIRST_WEIGHTS;
    if (activePreset === "accuracy") return accuracyWeights;
    return customWeights;
  }, [accuracyWeights, activePreset, customWeights]);

  const totalDeskWeight = useMemo(
    () =>
      SANDBOX_DESKS.reduce(
        (sum, desk) => sum + (effectiveWeights[desk.key] ?? 1.0),
        0,
      ),
    [effectiveWeights],
  );

  const sandboxVerdicts = useMemo(() => {
    if (!activeTickerEntry) return null;
    const equal = computeWeightedVerdict(activeTickerEntry.cardsByDesk, EQUAL_WEIGHTS);
    const weighted = computeWeightedVerdict(activeTickerEntry.cardsByDesk, effectiveWeights);
    const scoreDelta = weighted.score - equal.score;
    const postureChanged = weighted.posture !== equal.posture;
    const hasVerdictShift = postureChanged || Math.abs(scoreDelta) >= 5;
    return {
      equal,
      weighted,
      scoreDelta,
      postureChanged,
      hasVerdictShift,
    };
  }, [activeTickerEntry, effectiveWeights]);

  const regimeMatrix = useMemo<RegimeSensitivityMatrix | null>(() => {
    if (!activeTickerEntry) return null;
    return computeRegimeSensitivityMatrix({
      cardsByDesk: activeTickerEntry.cardsByDesk,
      activeWeights: effectiveWeights,
      accuracyWeights,
      activePreset,
    });
  }, [accuracyWeights, activePreset, activeTickerEntry, effectiveWeights]);

  const counts = useMemo(() => {
    let builtin = 0;
    let custom = 0;
    for (const agent of items) {
      if (agent.is_builtin) builtin += 1;
      else custom += 1;
    }
    return { builtin, custom };
  }, [items]);

  const rosterSummary = formatAgentRosterSummary(counts.builtin, counts.custom);

  const effectiveAgentFilter: AgentDirectoryFilter =
    counts.custom > 0 ? agentFilter : "all";

  const agentDirectoryStatsById = useMemo(() => {
    const map = new Map<number, AgentDirectoryStat>();
    for (const agent of items) {
      const stat = statsByAgent.get(agent.name.trim().toLowerCase());
      const hitRate = resolveHitRate(stat);
      const scoredCalls = stat && stat.n > 0 ? stat.n : 0;
      const liveCalls = stanceProfilesByAgentId.get(agent.id)?.total ?? 0;
      map.set(agent.id, {
        hitRate,
        scoredCalls,
        liveCalls,
      });
    }
    return map;
  }, [items, statsByAgent, stanceProfilesByAgentId]);

  const displayedAgents = useMemo(
    () =>
      filterAndSortAgents(items, {
        filter: effectiveAgentFilter,
        sortBy: agentSort,
        statsById: agentDirectoryStatsById,
      }),
    [items, effectiveAgentFilter, agentSort, agentDirectoryStatsById],
  );

  function handleSelectWorkspaceTab(next: AgentWorkspaceTab) {
    if (next === activeTab) return;
    playDeskSound("tick");
    setActiveTab(next);
  }

  function handleWorkspaceTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const currentIdx = AGENT_WORKSPACE_TABS.findIndex(
      (tab) => tab.id === activeTab,
    );
    if (currentIdx === -1) return;

    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % AGENT_WORKSPACE_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx =
        (currentIdx - 1 + AGENT_WORKSPACE_TABS.length) %
        AGENT_WORKSPACE_TABS.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = AGENT_WORKSPACE_TABS.length - 1;
    }

    if (nextIdx === null) return;
    event.preventDefault();
    const nextTab = AGENT_WORKSPACE_TABS[nextIdx];
    handleSelectWorkspaceTab(nextTab.id);
    tabButtonRefs.current[nextTab.id]?.focus();
  }

  function handleSelectAgentFilter(next: AgentDirectoryFilter) {
    if (next === effectiveAgentFilter) return;
    playDeskSound("tick");
    setAgentFilter(next);
  }

  function handleSelectAgentSort(next: AgentDirectorySort) {
    if (next === agentSort) return;
    playDeskSound("tick");
    setAgentSort(next);
  }

  function handleClearSandboxSearch() {
    if (!effectiveSandboxQuery) return;
    playDeskSound("tick");
    clearSavedRegimeNoteFeedback();
    setSandboxSearchState({ market, query: "" });
  }

  function togglePlaybook(agentId: number) {
    setExpandedPlaybooks((prev) => ({
      ...prev,
      [agentId]: !prev[agentId],
    }));
  }

  function clearSavedRegimeNoteFeedback() {
    if (saveRegimeNoteTimerRef.current !== null) {
      window.clearTimeout(saveRegimeNoteTimerRef.current);
      saveRegimeNoteTimerRef.current = null;
    }
    setSavedRegimeNoteTicker(null);
  }

  function handlePresetSelect(preset: Exclude<WeightPresetId, "custom">) {
    playDeskSound("tick");
    clearSavedRegimeNoteFeedback();
    const nextWeights =
      preset === "equal"
        ? EQUAL_WEIGHTS
        : preset === "risk_first"
          ? RISK_FIRST_WEIGHTS
          : accuracyWeights;
    setWeightState((prev) => ({
      ...prev,
      activePreset: preset,
      customWeights: nextWeights,
    }));
  }

  function handleSliderChange(deskKey: DeskKey, nextValue: number) {
    const snapped = clampWeight(nextValue);
    clearSavedRegimeNoteFeedback();
    setWeightState((prev) => ({
      ...prev,
      activePreset: "custom",
      customWeights: {
        ...effectiveWeights,
        [deskKey]: snapped,
      },
    }));
  }

  function handleSaveDeskWeights() {
    const normalized: DeskWeights = {
      supply_chain: clampWeight(effectiveWeights.supply_chain),
      momentum: clampWeight(effectiveWeights.momentum),
      value: clampWeight(effectiveWeights.value),
      risk: clampWeight(effectiveWeights.risk),
    };
    const persistedPreset: WeightPresetId =
      activePreset === "equal" || activePreset === "risk_first"
        ? activePreset
        : "custom";
    const wrote = writeSavedDeskWeights(normalized, persistedPreset);
    playDeskSound("complete");
    if (!isMountedRef.current) return;
    setWeightState((prev) => ({
      ...prev,
      customWeights: normalized,
      hasSavedWeights: wrote || prev.hasSavedWeights,
    }));
    setSavedWeightsFeedback(true);
    if (saveWeightsTimerRef.current !== null) {
      window.clearTimeout(saveWeightsTimerRef.current);
    }
    saveWeightsTimerRef.current = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setSavedWeightsFeedback(false);
      saveWeightsTimerRef.current = null;
    }, 2000);
  }

  function handleResetSavedWeights() {
    clearSavedDeskWeights();
    playDeskSound("tick");
    if (saveWeightsTimerRef.current !== null) {
      window.clearTimeout(saveWeightsTimerRef.current);
      saveWeightsTimerRef.current = null;
    }
    setSavedWeightsFeedback(false);
    setWeightState({
      activePreset: "equal",
      customWeights: EQUAL_WEIGHTS,
      hasSavedWeights: false,
    });
  }

  const createSkill = useMutation({
    mutationFn: () => {
      const cleanName = name.trim();
      return api.createAgentSkill({
        name: cleanName,
        description: description.trim() || null,
        skill_name: `${cleanName} Skill`,
        skill_type: "domain",
        skill_content: skillContent.trim(),
      });
    },
    onSuccess: () => {
      setName("");
      setDescription("");
      setSkillContent("");
      queryClient.invalidateQueries({ queryKey: ["agents"] });
    },
  });

  const removeAgent = useMutation({
    mutationFn: (agentId: number) => api.deleteAgent(agentId),
    onSettled: () => {
      setPendingDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["agents"] });
    },
  });

  const trimmedSkillLen = skillContent.trim().length;
  const canCreate =
    name.trim().length >= 3 &&
    trimmedSkillLen >= MIN_INSTRUCTIONS_CHARS &&
    !createSkill.isPending;

  function handleApplyStarterTemplate(template: AgentMakerStarterTemplate) {
    setName(template.name);
    setDescription(template.description);
    setSkillContent(template.skillContent);
    playDeskSound("tick");
  }

  function submitSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreate) return;
    createSkill.mutate();
  }

  function handleDelete(agentId: number, agentName: string) {
    if (removeAgent.isPending) return;
    const confirmed = window.confirm(
      `Delete "${agentName}"? This removes your custom analyst and its skill. This can't be undone.`,
    );
    if (!confirmed) return;
    setPendingDeleteId(agentId);
    removeAgent.mutate(agentId);
  }

  const activePresetLabel = weightPresetLabel(activePreset);
  const activeTickerCanonicalKey = activeTickerEntry
    ? normalizeTickerKey(activeTickerEntry.ticker)
    : "";
  const matchedPinnedSymbol = useMemo(() => {
    if (!activeTickerCanonicalKey) return null;
    return (
      pinnedTickers.find(
        (sym) => normalizeTickerKey(sym) === activeTickerCanonicalKey,
      ) ?? null
    );
  }, [pinnedTickers, activeTickerCanonicalKey]);
  const isActiveTickerPinned = matchedPinnedSymbol !== null;
  const isRegimeNoteSaved =
    activeTickerEntry !== null &&
    savedRegimeNoteTicker !== null &&
    savedRegimeNoteTicker === activeTickerEntry.ticker;

  const printDateStamp = new Date().toISOString().slice(0, 10);
  const printMarketLabel =
    market === "hk" ? "Hong Kong (HKEX)" : "US Equities";

  function handleTogglePinActiveTicker() {
    if (!activeTickerEntry) return;
    togglePinnedTicker(matchedPinnedSymbol ?? activeTickerEntry.ticker);
    playDeskSound("tick");
  }

  function handleSaveRegimeNote() {
    if (!activeTickerEntry || !sandboxVerdicts || !regimeMatrix) return;
    const summary = buildAgentRegimeNoteSummary({
      ticker: activeTickerEntry.ticker,
      presetLabel: activePresetLabel,
      posture: sandboxVerdicts.weighted.posture,
      score: sandboxVerdicts.weighted.score,
      isUnanimous: regimeMatrix.isUnanimous,
      scoreSpread: regimeMatrix.scoreSpread,
      weights: effectiveWeights,
    });
    if (!summary) return;
    const saved = saveTickerNote(activeTickerEntry.ticker, summary);
    if (!saved) return;
    playDeskSound("complete");
    if (!isMountedRef.current) return;
    const savedForTicker = activeTickerEntry.ticker;
    setSavedRegimeNoteTicker(savedForTicker);
    if (saveRegimeNoteTimerRef.current !== null) {
      window.clearTimeout(saveRegimeNoteTimerRef.current);
    }
    saveRegimeNoteTimerRef.current = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setSavedRegimeNoteTicker((current) =>
        current === savedForTicker ? null : current,
      );
      saveRegimeNoteTimerRef.current = null;
    }, 2000);
  }

  async function handleCopyDeskWeights() {
    if (!activeTickerEntry || !sandboxVerdicts) return;
    const markdown = buildAgentSandboxMarkdown({
      ticker: activeTickerEntry.ticker,
      presetLabel: activePresetLabel,
      weights: effectiveWeights,
      cardsByDesk: activeTickerEntry.cardsByDesk,
      verdict: sandboxVerdicts.weighted,
      equalVerdict: sandboxVerdicts.equal,
    });
    if (!markdown) return;
    playDeskSound("tick");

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
    setCopiedWeights(true);
    if (copyWeightsTimerRef.current !== null) {
      window.clearTimeout(copyWeightsTimerRef.current);
    }
    copyWeightsTimerRef.current = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setCopiedWeights(false);
      copyWeightsTimerRef.current = null;
    }, 2000);
  }

  function handlePrintSheet() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  const inputClass = cn(
    "h-10 w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 text-sm",
    "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
    "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]",
  );

  return (
    <div className="min-w-0 max-w-full space-y-6">
      {/* Print-Only Institutional Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="agents-print-masthead"
        aria-label="Specialist analyst board and weight sandbox print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Specialist Analyst Board &amp; Weight Sandbox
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
              Market:
            </strong>{" "}
            {printMarketLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Ticker:
            </strong>{" "}
            {activeTickerEntry ? activeTickerEntry.ticker : "All Covered"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Preset:
            </strong>{" "}
            {activePresetLabel}
          </span>
          {sandboxVerdicts ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-[var(--al-on-surface)]">
                  Composite:
                </strong>{" "}
                {sandboxVerdicts.weighted.posture} (
                {formatSignedScore(sandboxVerdicts.weighted.score)})
              </span>
            </>
          ) : null}
        </div>
      </section>

      <header className="flex min-w-0 max-w-full flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 max-w-full">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <span className="al-eyebrow">Analyst gallery</span>
            {rosterSummary ? (
              <span
                data-testid="agents-roster-summary-pill"
                className="inline-flex min-w-0 max-w-full shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
              >
                {rosterSummary}
              </span>
            ) : null}
            {items.length > 0 ? (
              <>
                <Pill variant="gold" className="normal-case tabular-nums">
                  {counts.builtin} Built-in
                </Pill>
                {counts.custom > 0 ? (
                  <Pill variant="green" className="normal-case tabular-nums">
                    {counts.custom} Custom
                  </Pill>
                ) : null}
              </>
            ) : null}
          </div>
          <h1 className="mt-1 text-3xl md:text-4xl">Agents</h1>
          <p
            data-testid="agents-header-subtitle"
            className="mt-1.5 max-w-xl text-sm leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            4 AI specialist desks and custom analyst prompts.
          </p>
        </div>
        <Link
          href="/tickers"
          className={cn(
            buttonVariants({ size: "lg" }),
            "al-gold-gradient self-start rounded-full border-0 px-5 font-semibold text-[var(--al-gold-on)] transition-shadow hover:text-[var(--al-gold-on)] active:scale-[0.985] md:self-auto",
          )}
        >
          <PlayCircle data-icon="inline-start" className="size-4" aria-hidden />
          Test on ticker
        </Link>
      </header>

      {/* 2-Tab Analyst Workspace Navigation */}
      <div
        data-testid="agents-workspace-tabs"
        role="tablist"
        aria-label="Analyst workspace sections"
        onKeyDown={handleWorkspaceTabKeyDown}
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-1.5 shadow-[var(--al-shadow-premium)]"
      >
        {AGENT_WORKSPACE_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabButtonRefs.current[tab.id] = node;
              }}
              id={`agents-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`agents-tabpanel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              data-testid={tab.testId}
              data-active={isActive ? "true" : "false"}
              onClick={() => handleSelectWorkspaceTab(tab.id)}
              className={cn(
                "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:text-sm",
                isActive
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-transparent bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
              )}
            >
              {tab.id === "analysts" ? (
                <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <SlidersHorizontal
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Workspace Tab Panel */}
      <div
        role="tabpanel"
        id={`agents-tabpanel-${activeTab}`}
        aria-labelledby={`agents-tab-${activeTab}`}
        data-testid={`agents-tabpanel-${activeTab}`}
        data-active-tab={activeTab}
        className="min-w-0 max-w-full space-y-6"
      >
        {activeTab === "analysts" ? (
          <>
      {agents.isLoading ? (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : agents.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-8 text-center shadow-[var(--al-shadow-premium)]">
          <p className="text-sm font-semibold">Couldn&apos;t load analysts.</p>
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Backend offline. Retry when ready.
          </p>
          <Button
            variant="outline"
            className="rounded-full px-4 active:scale-[0.985]"
            onClick={() => agents.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-8 text-center shadow-[var(--al-shadow-premium)]">
          <Sparkles className="size-6" style={{ color: "var(--al-gold)" }} aria-hidden />
          <p className="text-sm font-semibold">No analysts yet.</p>
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Create a custom analyst below.
          </p>
        </div>
      ) : (
        <div className="min-w-0 max-w-full space-y-3">
          {items.length >= 2 ? (
            <div
              data-testid="agent-directory-controls"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2"
            >
              {counts.custom > 0 ? (
                <div
                  data-testid="agent-filter-group"
                  role="group"
                  aria-label="Filter specialist analysts"
                  className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      { id: "all", label: `All (${items.length})` },
                      { id: "builtin", label: `Built-in (${counts.builtin})` },
                      { id: "custom", label: `Custom (${counts.custom})` },
                    ] as const
                  ).map((option) => {
                    const isActive = effectiveAgentFilter === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        data-testid={`agent-filter-${option.id}`}
                        data-active={isActive ? "true" : "false"}
                        aria-pressed={isActive}
                        onClick={() => handleSelectAgentFilter(option.id)}
                        className={cn(
                          "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums transition-colors duration-150 active:scale-[0.98]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                          isActive
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span
                  data-testid="agent-directory-count"
                  className="font-mono text-[11px] font-medium tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {items.length} specialist desks
                </span>
              )}

              <div
                data-testid="agent-sort-group"
                role="group"
                aria-label="Sort specialist analysts"
                className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                <span
                  className="al-eyebrow mr-0.5 shrink-0"
                  aria-hidden="true"
                >
                  Sort
                </span>
                {AGENT_DIRECTORY_SORT_OPTIONS.map((option) => {
                  const isActive = agentSort === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-testid={`agent-sort-${option.id}`}
                      data-active={isActive ? "true" : "false"}
                      aria-pressed={isActive}
                      onClick={() => handleSelectAgentSort(option.id)}
                      className={cn(
                        "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.98]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div
            data-testid="agent-cards-grid"
            className="grid grid-cols-1 items-start gap-4 md:grid-cols-2"
          >
            {displayedAgents.map((agent) => {
            const role = agentRoleMeta(agent.name, agent.is_builtin);
            const RoleIcon = role.icon;
            const isDeleting = removeAgent.isPending && pendingDeleteId === agent.id;
            const stat = statsByAgent.get(agent.name.trim().toLowerCase());
            const hitRate = resolveHitRate(stat);
            const hasScoredCalls = stat != null && stat.n > 0 && hitRate != null;
            const hitPct = hitRate != null ? hitRate * 100 : 0;
            const palette = hitRate != null ? hitRatePalette(hitRate) : null;
            const isTopDesk = topDesks.ids.has(agent.id);
            const topBadgeMode: TopDeskBadgeMode = isTopDesk ? topDesks.mode : "none";
            const isUniqueTopDesk = topBadgeMode === "unique";
            const isPartialTieTopDesk = topBadgeMode === "partial_tie";
            const isEvenlyMatched = topBadgeMode === "evenly_matched";
            const isPlaybookOpen = Boolean(expandedPlaybooks[agent.id]);
            const playbook = agent.is_builtin ? resolvePlaybook(agent.name) : null;
            const slug = agentSlug(agent);
            const builtinDeskKey = agent.is_builtin ? classifyDeskKey(agent.name) : null;
            const stanceProfile = stanceProfilesByAgentId.get(agent.id) ?? null;
            const stanceProfileTestId = builtinDeskKey
              ? `desk-stance-profile-${builtinDeskKey}`
              : `desk-stance-profile-agent-${agent.id}`;

            const bullWidthPct =
              stanceProfile && stanceProfile.total > 0
                ? (stanceProfile.bullCount / stanceProfile.total) * 100
                : 0;
            const neutralWidthPct =
              stanceProfile && stanceProfile.total > 0
                ? (stanceProfile.neutralCount / stanceProfile.total) * 100
                : 0;
            const bearWidthPct =
              stanceProfile && stanceProfile.total > 0
                ? (stanceProfile.bearCount / stanceProfile.total) * 100
                : 0;
            const bullPct = Math.round(bullWidthPct);
            const neutralPct = Math.round(neutralWidthPct);
            const bearPct = Math.round(bearWidthPct);

            const stanceLegendSegments: Array<{
              key: string;
              text: string;
              color: string;
              bold?: boolean;
            }> = [];
            if (stanceProfile && stanceProfile.total > 0) {
              if (bullPct > 0) {
                stanceLegendSegments.push({
                  key: "bull",
                  text: `${bullPct}% Bull`,
                  color: "var(--al-green-fg)",
                  bold: true,
                });
              }
              if (neutralPct > 0) {
                stanceLegendSegments.push({
                  key: "neut",
                  text: `${neutralPct}% Neut`,
                  color: "var(--al-on-surface-muted)",
                });
              }
              if (bearPct > 0) {
                stanceLegendSegments.push({
                  key: "bear",
                  text: `${bearPct}% Bear`,
                  color: "var(--al-red-fg)",
                  bold: true,
                });
              }
              if (stanceProfile.avgConviction != null) {
                stanceLegendSegments.push({
                  key: "conv",
                  text: `avg ${stanceProfile.avgConviction.toFixed(1)}/5`,
                  color: "var(--al-on-surface-muted)",
                });
              }
            }
            const stanceLegendSummary = stanceLegendSegments
              .map((seg) => seg.text)
              .join(" · ");

            return (
              <article
                key={agent.id}
                data-testid={`agent-card-${agent.id}`}
                {...magneticCardProps}
                className={cn(
                  "al-magnetic-card al-card-interactive group relative flex min-h-[228px] min-w-0 flex-col overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]",
                  isUniqueTopDesk && "border-[var(--al-gold)]",
                  isPartialTieTopDesk && "border-amber-300 dark:border-amber-800",
                )}
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-[2px] opacity-80 transition-opacity duration-150 group-hover:opacity-100"
                  style={{ background: isUniqueTopDesk ? "var(--al-gold)" : role.accent }}
                />

                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] shadow-2xs transition-transform duration-150 group-hover:scale-[1.03]"
                      style={{ color: role.accent }}
                    >
                      <RoleIcon className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <div className="al-section-title truncate text-base">{agent.name}</div>
                      <div
                        className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {role.roleLabel}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {isUniqueTopDesk ? (
                      <span
                        data-testid="top-performing-desk-badge"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      >
                        <Crown className="size-3 shrink-0" aria-hidden />
                        Top Performing Desk
                      </span>
                    ) : isPartialTieTopDesk ? (
                      <span
                        data-testid="top-performing-desk-badge"
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-[#fef9eb] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#7c5a00] dark:border-amber-800 dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      >
                        <Crown className="size-3 shrink-0 opacity-80" aria-hidden />
                        Tied #1
                      </span>
                    ) : isEvenlyMatched ? (
                      <Pill
                        variant="gray"
                        data-testid="evenly-matched-desk-badge"
                        className="shrink-0 normal-case"
                      >
                        Evenly Matched
                      </Pill>
                    ) : null}
                    <Pill variant={agent.is_builtin ? "gold" : "green"} className="shrink-0 normal-case">
                      {agent.is_builtin ? "Built-in" : "Custom"}
                    </Pill>
                  </div>
                </div>

                <p className="mt-3.5 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
                  {agent.description ?? "Specialist MarketPulse analyst."}
                </p>

                {/* Desk Track-Record Strip */}
                <div
                  data-testid="agent-track-record-strip"
                  className={cn(
                    "mt-4 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-2.5",
                    stanceProfile && stanceProfile.total > 0 ? "mb-2.5" : "mb-3.5",
                  )}
                >
                  {hasScoredCalls && palette ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                          5d track record
                        </span>
                        <div className="flex items-baseline gap-1.5 tabular-nums font-mono text-[11px]">
                          <span className="font-bold" style={{ color: palette.fg }}>
                            {`${hitPct.toFixed(1)}% hit`}
                          </span>
                          <span className="text-[var(--al-on-surface-muted)]" aria-hidden>
                            ·
                          </span>
                          <span className="text-[var(--al-on-surface-muted)]">
                            {`${stat.correct}/${stat.n} scored`}
                          </span>
                        </div>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`${agent.name} 5d hit rate`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(hitPct)}
                        className="h-1 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                      >
                        <div
                          className="al-bar-fill-smooth h-full rounded-full"
                          style={{
                            width: `${hitPct.toFixed(1)}%`,
                            backgroundColor: palette.bar,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                          5d track record
                        </span>
                        <span
                          className="inline-flex items-center rounded-full border border-[var(--al-outline)] px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: "var(--al-gray-bg)",
                            color: "var(--al-gray-fg)",
                          }}
                        >
                          Awaiting 5d scored calls
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="h-1 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                      />
                    </div>
                  )}
                </div>

                {/* Live Desk Stance Profile Strip */}
                {stanceProfile && stanceProfile.total > 0 ? (
                  <div
                    data-testid={stanceProfileTestId}
                    className="mb-3.5 space-y-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                        Stance profile
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[var(--al-on-surface-muted)]">
                        {stanceProfile.total} {stanceProfile.total === 1 ? "call" : "calls"}
                      </span>
                    </div>
                    <div
                      role="img"
                      aria-label={`${agent.name} stance profile: ${stanceLegendSummary}`}
                      className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                    >
                      {stanceProfile.bullCount > 0 ? (
                        <div
                          className="al-bar-fill-smooth h-full"
                          style={{
                            width: `${bullWidthPct.toFixed(1)}%`,
                            backgroundColor: "var(--al-bullish)",
                          }}
                        />
                      ) : null}
                      {stanceProfile.neutralCount > 0 ? (
                        <div
                          className="al-bar-fill-smooth h-full"
                          style={{
                            width: `${neutralWidthPct.toFixed(1)}%`,
                            backgroundColor: "var(--al-on-surface-muted)",
                            opacity: 0.45,
                          }}
                        />
                      ) : null}
                      {stanceProfile.bearCount > 0 ? (
                        <div
                          className="al-bar-fill-smooth h-full"
                          style={{
                            width: `${bearWidthPct.toFixed(1)}%`,
                            backgroundColor: "var(--al-bearish)",
                          }}
                        />
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center font-mono text-[11px] leading-tight tabular-nums">
                      {stanceLegendSegments.map((seg, idx) => (
                        <span key={seg.key} className="inline-flex items-center whitespace-pre">
                          {idx > 0 ? (
                            <span className="text-[var(--al-on-surface-muted)]" aria-hidden>
                              {" · "}
                            </span>
                          ) : null}
                          <span
                            className={seg.bold ? "font-semibold" : "font-medium"}
                            style={{ color: seg.color }}
                          >
                            {seg.text}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* Expandable Built-in Specialist Playbook Mandate Drawer */}
                {playbook && isPlaybookOpen ? (
                  <div
                    id={`agent-playbook-${agent.id}`}
                    data-testid={`agent-playbook-${agent.id}`}
                    className="mb-3.5 space-y-2.5 rounded-xl border border-[var(--al-gold)] bg-[var(--al-surface-elevated)] px-3 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--al-gold)]">
                        Retrieval Priority & Mandate
                      </span>
                      <span
                        className="text-[10px] font-medium"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {playbook.horizonLens}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {playbook.retrievalBadges.map((badge) => {
                        const isPrimary = badge === playbook.primaryBadge;
                        return (
                          <span
                            key={badge}
                            className={cn(
                              "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-tight",
                              isPrimary
                                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                            )}
                          >
                            {badge}
                          </span>
                        );
                      })}
                    </div>
                    <p className="text-xs leading-5 text-[var(--al-on-surface)]">
                      {playbook.decisionFocus}
                    </p>
                  </div>
                ) : null}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--al-outline)] pt-3.5">
                  <span className="font-mono text-xs tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
                    Agent #{agent.id}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {playbook ? (
                      <button
                        type="button"
                        onClick={() => togglePlaybook(agent.id)}
                        aria-expanded={isPlaybookOpen}
                        aria-controls={`agent-playbook-${agent.id}`}
                        aria-label={
                          isPlaybookOpen
                            ? `Hide ${agent.name} playbook`
                            : `View ${agent.name} playbook`
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 active:scale-[0.98]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                          isPlaybookOpen
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                        )}
                      >
                        <BookOpen className="size-3.5 shrink-0" aria-hidden />
                        <span>Playbook</span>
                        <ChevronDown
                          className={cn(
                            "size-3 shrink-0 transition-transform duration-150",
                            isPlaybookOpen && "rotate-180",
                          )}
                          aria-hidden
                        />
                      </button>
                    ) : null}
                    {!agent.is_builtin ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(agent.id, agent.name)}
                        disabled={isDeleting}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-full border border-transparent px-2.5 py-1 text-xs font-semibold text-destructive",
                          "transition-colors duration-150 hover:border-rose-300 hover:bg-rose-50 dark:hover:border-rose-800 dark:hover:bg-[#2a1219] active:scale-[0.985]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive disabled:pointer-events-none disabled:opacity-50",
                        )}
                        aria-label={`Delete ${agent.name}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                        {isDeleting ? "Deleting" : "Delete"}
                      </button>
                    ) : null}
                    <Link
                      href={`/performance?analyst=${encodeURIComponent(agent.name)}`}
                      data-testid={`agent-track-record-link-${slug}`}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold",
                        "text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      )}
                    >
                      Track Record →
                    </Link>
                    <Link
                      href="/tickers"
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
                        "transition-all duration-150 hover:bg-[#fef9eb] dark:hover:bg-[#241d0c]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      )}
                      style={{ color: "var(--al-gold)" }}
                    >
                      Open board
                      <ArrowRight
                        className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
          </div>
        </div>
      )}

      {removeAgent.isError ? (
        <p
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300"
        >
          {removeAgent.error instanceof Error ? removeAgent.error.message : "Could not delete agent."}
        </p>
      ) : null}

      <section
        {...magneticCardProps}
        className="al-magnetic-card relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 pb-16 shadow-[var(--al-shadow-premium)] sm:p-6 sm:pb-6"
      >
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ background: "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)" }}
        />

        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="flex items-center gap-3">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
            >
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div>
              <div className="al-section-title text-base">Agent maker</div>
              <p
                data-testid="agents-maker-subtitle"
                className="text-sm"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Build a custom Decision Desk analyst.
              </p>
            </div>
          </div>
          <Pill variant="green" className="normal-case">Custom agent</Pill>
        </div>

        <div
          data-testid="agent-maker-templates"
          role="group"
          aria-label="Starter specialist templates"
          className="al-print-hide mt-4 flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden"
        >
          <span
            className="text-[11px] font-semibold tracking-wide"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Quick Templates:
          </span>
          {AGENT_MAKER_STARTER_TEMPLATES.map((tpl) => {
            const isActive =
              name === tpl.name && skillContent === tpl.skillContent;
            return (
              <button
                key={tpl.id}
                type="button"
                data-testid={`agent-template-${tpl.id}`}
                data-active={isActive ? "true" : "false"}
                aria-pressed={isActive}
                title={`Pre-fill ${tpl.name}`}
                onClick={() => handleApplyStarterTemplate(tpl)}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.98]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isActive
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                )}
              >
                <Sparkles className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{tpl.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={submitSkill} className="mt-5 grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold" htmlFor="agent-name">
                Agent name
              </label>
              <input
                id="agent-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
                placeholder="Options Flow Analyst"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold" htmlFor="agent-description">
                Description
              </label>
              <input
                id="agent-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className={inputClass}
                placeholder="Tracks volatility, flow, and positioning."
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-sm font-semibold" htmlFor="skill-content">
                  Agent instructions
                </label>
                <span
                  className="font-mono text-[11px] tabular-nums"
                  style={{
                    color:
                      trimmedSkillLen >= MIN_INSTRUCTIONS_CHARS
                        ? "var(--al-bullish)"
                        : "var(--al-on-surface-muted)",
                  }}
                >
                  {trimmedSkillLen}/{MIN_INSTRUCTIONS_CHARS} min
                </span>
              </div>
              <textarea
                id="skill-content"
                value={skillContent}
                onChange={(event) => setSkillContent(event.target.value)}
                className={cn(
                  "min-h-32 w-full resize-y rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 py-2.5 text-sm leading-6",
                  "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
                  "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]",
                )}
                placeholder="Describe focus signals, catalysts, and invalidation rules."
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p
                className="text-xs font-medium"
                style={{
                  color: createSkill.isSuccess ? "var(--al-bullish)" : "var(--al-on-surface-muted)",
                }}
              >
                {createSkill.isSuccess
                  ? "Agent created. It will join the next board run."
                  : "Minimum 40 characters."}
              </p>
              <Button
                type="submit"
                size="lg"
                className="al-gold-gradient self-start rounded-full border-0 px-5 font-semibold text-[var(--al-gold-on)] transition-shadow hover:text-[var(--al-gold-on)] active:scale-[0.985] sm:self-auto"
                disabled={!canCreate}
              >
                <FilePenLine data-icon="inline-start" className="size-4" aria-hidden />
                {createSkill.isPending ? "Creating…" : "Create agent"}
              </Button>
            </div>
            {createSkill.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {createSkill.error instanceof Error ? createSkill.error.message : "Could not create skill."}
              </p>
            ) : null}
          </div>
        </form>
      </section>
          </>
        ) : signals.isLoading ? (
          <div
            data-testid="agents-sandbox-loading"
            className="min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] sm:p-6"
          >
            <Skeleton className="h-6 w-56 rounded-lg" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
            </div>
          </div>
        ) : activeTickerEntry && sandboxVerdicts ? (
        <section
          aria-label="Specialist desk weighting sandbox"
          data-testid="desk-weighting-sandbox"
          {...magneticCardProps}
          className="al-magnetic-card relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] sm:p-6"
        >
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-[2px]"
            style={{
              background:
                "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
            }}
          />

          {/* Sandbox Header + Covered Ticker Search & Selector Chips */}
          <div className="flex flex-col gap-3.5 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                <SlidersHorizontal className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <div className="al-eyebrow">Consensus simulator</div>
                <h2 className="al-section-title mt-0.5 text-base sm:text-lg">
                  Desk Weighting &amp; Consensus Sandbox
                </h2>
                <p
                  data-testid="agents-sandbox-subtitle"
                  className="mt-0.5 text-xs leading-5 sm:text-sm"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Re-weight specialist desks to stress-test consensus.
                </p>
              </div>
            </div>

            <div
              data-testid="agent-sandbox-ticker-controls"
              className="flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end"
            >
              {showSandboxTickerSearch ? (
                <div
                  data-testid="agent-sandbox-search-wrapper"
                  className="al-print-hide relative w-full min-w-0 max-w-full sm:w-44 print:hidden"
                >
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    data-testid="agent-sandbox-search-input"
                    value={effectiveSandboxQuery}
                    onChange={(event) => {
                      clearSavedRegimeNoteFeedback();
                      setSandboxSearchState({
                        market,
                        query: event.target.value,
                      });
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Escape" &&
                        effectiveSandboxQuery.length > 0
                      ) {
                        event.preventDefault();
                        handleClearSandboxSearch();
                      }
                    }}
                    placeholder={
                      market === "hk"
                        ? "Filter ticker, 700…"
                        : "Filter ticker, NVDA…"
                    }
                    aria-label="Filter covered sandbox tickers"
                    autoComplete="off"
                    spellCheck={false}
                    className={cn(
                      "h-8 w-full min-w-0 max-w-full rounded-full border border-[var(--al-outline)] bg-slate-50 pl-8 text-xs font-medium text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] transition-colors focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)] dark:bg-[#1e293b]",
                      effectiveSandboxQuery.length > 0 ? "pr-7" : "pr-3",
                    )}
                  />
                  {effectiveSandboxQuery.length > 0 ? (
                    <button
                      type="button"
                      data-testid="agent-sandbox-search-clear"
                      aria-label="Clear covered ticker search"
                      onClick={handleClearSandboxSearch}
                      className="absolute right-1.5 top-1/2 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:hover:bg-slate-700"
                    >
                      <X className="size-3 shrink-0" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ) : null}

              {showSandboxTickerSearch &&
              effectiveSandboxQuery.trim().length > 0 &&
              visibleCoveredTickers.length === 0 ? (
                <div
                  data-testid="agent-sandbox-search-empty"
                  className="al-print-hide inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-full border border-dashed border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-[var(--al-on-surface-muted)] dark:bg-[#1e293b] print:hidden"
                >
                  <span>
                    No ticker matches &ldquo;{effectiveSandboxQuery.trim()}&rdquo;
                  </span>
                  <button
                    type="button"
                    data-testid="agent-sandbox-search-reset-btn"
                    onClick={handleClearSandboxSearch}
                    className="inline-flex shrink-0 cursor-pointer items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 text-[10px] font-bold text-[#7c5a00] transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  >
                    Reset
                  </button>
                </div>
              ) : null}

              <div
                role="group"
                aria-label="Covered tickers"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
              {hasMixedCoveredBook ? (
                <button
                  type="button"
                  data-testid="agent-sandbox-inbook-filter"
                  aria-pressed={effectiveSandboxInBookOnly}
                  data-active={effectiveSandboxInBookOnly ? "true" : "false"}
                  title={
                    effectiveSandboxInBookOnly
                      ? "Showing held portfolio tickers only — click to show all covered tickers"
                      : `Filter covered tickers to the ${inBookCoveredCount} held in your portfolio`
                  }
                  onClick={() => {
                    playDeskSound("tick");
                    clearSavedRegimeNoteFeedback();
                    setSandboxInBookOnly(!effectiveSandboxInBookOnly);
                  }}
                  className={cn(
                    "al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.98] print:hidden",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    effectiveSandboxInBookOnly
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-block size-1.5 shrink-0 rounded-full",
                      effectiveSandboxInBookOnly
                        ? "bg-[var(--al-gold)]"
                        : "bg-[var(--al-gold)]",
                    )}
                  />
                  <span>In Book ({inBookCoveredCount})</span>
                </button>
              ) : null}
              {visibleCoveredTickers.map((entry) => {
                const isSelected = entry.ticker === activeTickerEntry.ticker;
                const normKey = normalizeTickerKey(entry.ticker);
                const isInBook = normKey
                  ? ownedHoldingsByTicker.has(normKey)
                  : false;
                return (
                  <button
                    key={entry.ticker}
                    type="button"
                    aria-pressed={isSelected}
                    data-active={isSelected}
                    data-in-book={isInBook ? "true" : undefined}
                    onClick={() => {
                      playDeskSound("tick");
                      clearSavedRegimeNoteFeedback();
                      setTickerSelection({ market, ticker: entry.ticker });
                    }}
                    className="al-chip-btn max-w-full shrink-0 font-mono transition-shadow duration-150"
                  >
                    <span className="font-bold">{entry.ticker}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                        isSelected
                          ? "bg-[#f5e7be] text-[#7c5a00] dark:bg-[#382d12] dark:text-[#f5d57a]"
                          : "bg-[var(--al-bar-track)] text-[var(--al-on-surface-muted)]",
                      )}
                    >
                      {entry.coveredCount}/4
                    </span>
                    {isInBook ? (
                      <span
                        data-testid={`agents-ticker-in-book-${entry.ticker}`}
                        title="Held in portfolio"
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      >
                        <span
                          aria-hidden="true"
                          className="inline-block size-1.5 shrink-0 rounded-full bg-[var(--al-gold)]"
                        />
                        <span>In Book</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
              </div>
            </div>
          </div>

          {/* 3 One-Click Weight Presets + Copy / Print Export Actions */}
          <div className="mt-4 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 border-y border-[var(--al-outline)] py-3">
            <div
              role="group"
              aria-label="Weight presets"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              <span className="al-eyebrow mr-1 shrink-0">Presets</span>
              {([
                { id: "equal", label: "Equal Weight", hint: "1.0× across all desks" },
                { id: "risk_first", label: "Risk-First", hint: "2.0× Risk desk, 1.0× others" },
                {
                  id: "accuracy",
                  label: "Accuracy-Weighted",
                  hint: "Scales weights from live 5d hit rates (0.5×–2.0×)",
                },
              ] as const).map((preset) => {
                const isActive = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.hint}
                    aria-pressed={isActive}
                    data-active={isActive}
                    onClick={() => handlePresetSelect(preset.id)}
                    className="al-chip-btn transition-shadow duration-150"
                  >
                    {preset.label}
                  </button>
                );
              })}
              {activePreset === "custom" ? (
                <Pill variant="gold" className="normal-case">
                  Custom mix
                </Pill>
              ) : null}
            </div>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <span
                className="font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {activeTickerEntry.ticker} · {activeTickerEntry.coveredCount}/4 desks active
              </span>
              <div
                role="group"
                aria-label="Export desk weighting snapshot"
                className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden"
              >
                <button
                  type="button"
                  data-testid="agents-save-weights-btn"
                  onClick={handleSaveDeskWeights}
                  title="Save current 4-desk weights to this browser for future sessions"
                  className={cn(
                    "al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap transition-shadow duration-150 print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    savedWeightsFeedback &&
                      "border-emerald-300 dark:border-emerald-800",
                  )}
                  style={
                    savedWeightsFeedback
                      ? {
                          backgroundColor: "var(--al-green-bg)",
                          color: "var(--al-green-fg)",
                        }
                      : undefined
                  }
                >
                  {savedWeightsFeedback ? (
                    <>
                      <Check className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Save className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Save Weights</span>
                    </>
                  )}
                </button>
                {hasSavedWeights ? (
                  <button
                    type="button"
                    data-testid="agents-reset-weights-btn"
                    onClick={handleResetSavedWeights}
                    title="Clear saved desk weights and restore balanced 1.00× defaults"
                    className="al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap transition-shadow duration-150 print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  >
                    <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Reset Saved</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="agents-copy-sandbox-btn"
                  onClick={handleCopyDeskWeights}
                  title={`Copy ${activeTickerEntry.ticker} ${activePresetLabel} desk weighting snapshot as Markdown`}
                  className={cn(
                    "al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap transition-shadow duration-150 print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    copiedWeights &&
                      "border-emerald-300 dark:border-emerald-800",
                  )}
                  style={
                    copiedWeights
                      ? {
                          backgroundColor: "var(--al-green-bg)",
                          color: "var(--al-green-fg)",
                        }
                      : undefined
                  }
                >
                  {copiedWeights ? (
                    <span>✓ Copied weights</span>
                  ) : (
                    <>
                      <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Copy Desk Weights</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="agents-print-btn"
                  onClick={handlePrintSheet}
                  title="Print or save Specialist Analyst Board & Weight Sandbox as PDF"
                  className="al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap transition-shadow duration-150 print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                >
                  <Printer className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Print / PDF</span>
                </button>
              </div>
            </div>
          </div>

          {/* Sandbox Body: 4 Compact Sliders + Live Weighted Verdict Output */}
          <div className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
            {/* Left: 4 Desk Weight Sliders */}
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              {SANDBOX_DESKS.map((desk) => {
                const DeskIcon = desk.icon;
                const card = activeTickerEntry.cardsByDesk[desk.key];
                const stance = card ? normalizeSignalStance(card.signal) : null;
                const conv =
                  card &&
                  typeof card.conviction === "number" &&
                  Number.isFinite(card.conviction)
                    ? Math.max(0, Math.min(5, Math.round(card.conviction)))
                    : null;
                const weight = effectiveWeights[desk.key];
                const normalizedWeightPct =
                  totalDeskWeight > 0 ? (weight / totalDeskWeight) * 100 : 25;
                const deskRate = deskHitRates[desk.key];

                return (
                  <div
                    key={desk.key}
                    data-testid={`sandbox-desk-${desk.key}`}
                    className={cn(
                      "flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3.5 transition-colors",
                      !card && "opacity-70",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
                          style={{ color: desk.accent }}
                        >
                          <DeskIcon className="size-3.5" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[var(--al-on-surface)]">
                            {desk.shortLabel}
                          </div>
                          <div
                            className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            <span>{conv != null ? `Conv ${conv}/5` : "No call"}</span>
                            {deskRate != null ? (
                              <>
                                <span aria-hidden>·</span>
                                <span>5d {Math.round(deskRate * 100)}%</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      {stance ? (
                        <Pill
                          variant={stancePillVariant(stance)}
                          className="shrink-0 uppercase tracking-wider"
                        >
                          {stance}
                        </Pill>
                      ) : (
                        <Pill variant="gray" className="shrink-0 normal-case">
                          Unassigned
                        </Pill>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <label
                          htmlFor={`weight-slider-${desk.key}`}
                          className="font-medium"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Weight multiplier
                        </label>
                        <div className="inline-flex items-baseline gap-1.5 font-mono tabular-nums">
                          <AnimatedNumber
                            testId={`sandbox-weight-${desk.key}`}
                            value={weight}
                            format={(n) => `${n.toFixed(2)}×`}
                            className="font-bold text-[var(--al-on-surface)]"
                          />
                          <span
                            className="text-[var(--al-on-surface-muted)]"
                            aria-hidden="true"
                          >
                            ·
                          </span>
                          <AnimatedNumber
                            testId={`sandbox-weight-pct-${desk.key}`}
                            value={normalizedWeightPct}
                            format={(n) => `${Math.round(n)}%`}
                            className="text-[10px] font-semibold text-[var(--al-gold)]"
                          />
                        </div>
                      </div>
                      <input
                        id={`weight-slider-${desk.key}`}
                        type="range"
                        min={0.5}
                        max={2.0}
                        step={0.25}
                        value={weight}
                        onChange={(event) =>
                          handleSliderChange(desk.key, Number(event.target.value))
                        }
                        aria-label={`${desk.shortLabel} weight`}
                        aria-valuetext={`${weight.toFixed(2)}x`}
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--al-bar-track)] accent-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                      />
                      <div
                        aria-hidden="true"
                        className="flex justify-between font-mono text-[9px] tabular-nums"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        <span>0.5×</span>
                        <span>1.0×</span>
                        <span>2.0×</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right: Live Weighted Verdict Output */}
            <div className="flex min-w-0 flex-col items-center justify-between gap-3.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-4 text-center">
              <div className="flex w-full flex-wrap items-center justify-between gap-1.5">
                <span className="al-eyebrow">Weighted Verdict</span>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <Pill
                    data-testid="sandbox-posture-pill"
                    variant={stancePillVariant(sandboxVerdicts.weighted.posture)}
                    className="uppercase tracking-wider"
                  >
                    {sandboxVerdicts.weighted.posture}
                  </Pill>
                  {sandboxVerdicts.hasVerdictShift ? (
                    <span
                      data-testid="sandbox-verdict-shift-badge"
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 text-[10px] font-bold tracking-tight text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    >
                      <ArrowLeftRight className="size-2.5 shrink-0" aria-hidden />
                      Verdict shift
                    </span>
                  ) : null}
                </div>
              </div>

              <SignalCompassGauge
                compact
                signal={sandboxVerdicts.weighted.compassSignal}
                conviction={sandboxVerdicts.weighted.weightedAvgConviction}
                confidencePct={sandboxVerdicts.weighted.avgConfidencePct}
                label={sandboxVerdicts.weighted.gaugeLabel}
              />

              {/* Weighted Score Readout & Bipolar Meter */}
              <div className="w-full space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    Weighted score
                  </span>
                  <AnimatedNumber
                    testId="sandbox-weighted-score"
                    value={sandboxVerdicts.weighted.score}
                    format={(n) => formatSignedScore(Math.round(n))}
                    className="font-mono text-sm font-extrabold"
                    style={{
                      color:
                        sandboxVerdicts.weighted.score >= 15
                          ? "var(--al-green-fg)"
                          : sandboxVerdicts.weighted.score <= -15
                            ? "var(--al-red-fg)"
                            : "var(--al-amber-fg)",
                    }}
                  />
                </div>

                {/* Bipolar -100 to +100 center-anchored meter */}
                <div
                  role="meter"
                  aria-label="Weighted directional score"
                  aria-valuemin={-100}
                  aria-valuemax={100}
                  aria-valuenow={sandboxVerdicts.weighted.score}
                  className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--al-outline)]"
                  />
                  {sandboxVerdicts.weighted.score !== 0 ? (
                    <div
                      className="al-bar-fill-smooth absolute inset-y-0 rounded-full"
                      style={{
                        left:
                          sandboxVerdicts.weighted.score > 0
                            ? "50%"
                            : `${50 - Math.abs(sandboxVerdicts.weighted.score) / 2}%`,
                        width: `${Math.abs(sandboxVerdicts.weighted.score) / 2}%`,
                        backgroundColor:
                          sandboxVerdicts.weighted.score > 0
                            ? "var(--al-bullish)"
                            : "var(--al-bearish)",
                      }}
                    />
                  ) : null}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span>
                    Equal baseline: {formatSignedScore(sandboxVerdicts.equal.score)} (
                    {sandboxVerdicts.equal.posture})
                  </span>
                  {sandboxVerdicts.scoreDelta !== 0 ? (
                    <span className="font-bold text-[var(--al-gold)]">
                      {sandboxVerdicts.scoreDelta > 0 ? "+" : ""}
                      {sandboxVerdicts.scoreDelta} pts
                    </span>
                  ) : null}
                </div>
              </div>

              <Link
                href={`/tickers?ticker=${encodeURIComponent(activeTickerEntry.ticker)}`}
                className={cn(
                  "al-gold-gradient inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                )}
              >
                <span>Open on Decision Desk</span>
                <ArrowRight className="size-3.5 shrink-0" aria-hidden />
              </Link>
            </div>
          </div>

          {/* 4-Philosophy Regime Sensitivity Matrix */}
          {regimeMatrix ? (
            <div
              data-testid="agents-preset-comparison"
              className="mt-4 min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#1e293b]"
            >
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="al-eyebrow">REGIME SENSITIVITY MATRIX</span>
                  <span
                    className="font-mono text-[10px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {activeTickerEntry.ticker} · Click to apply
                  </span>
                </div>
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                  <Pill
                    data-testid="agents-sensitivity-badge"
                    variant={regimeMatrix.isUnanimous ? "green" : "amber"}
                    title={regimeMatrix.stabilityLabel}
                    className="shrink-0 normal-case font-mono tabular-nums"
                  >
                    {regimeMatrix.isUnanimous
                      ? "Unanimous across regimes"
                      : `Weight-Sensitive · Δ${regimeMatrix.scoreSpread}`}
                  </Pill>
                  <button
                    type="button"
                    data-testid="agents-pin-ticker-btn"
                    aria-pressed={isActiveTickerPinned}
                    data-pinned={isActiveTickerPinned ? "true" : "false"}
                    onClick={handleTogglePinActiveTicker}
                    title={
                      isActiveTickerPinned
                        ? `Unpin ${activeTickerEntry.ticker} from pinned watchlist`
                        : `Pin ${activeTickerEntry.ticker} to pinned watchlist`
                    }
                    className={cn(
                      "al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.97] print:hidden",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      isActiveTickerPinned
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    <Star
                      className={cn(
                        "size-3.5 shrink-0",
                        isActiveTickerPinned && "fill-current",
                      )}
                      fill={isActiveTickerPinned ? "currentColor" : "none"}
                      style={
                        isActiveTickerPinned
                          ? undefined
                          : { color: "var(--al-gold)" }
                      }
                      aria-hidden="true"
                    />
                    <span>{isActiveTickerPinned ? "Pinned" : "Pin"}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="agents-save-regime-note-btn"
                    data-saved={isRegimeNoteSaved ? "true" : "false"}
                    onClick={handleSaveRegimeNote}
                    title={`Save ${activeTickerEntry.ticker} ${activePresetLabel} regime summary to private ticker notebook`}
                    className={cn(
                      "al-print-hide inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.97] print:hidden",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      isRegimeNoteSaved
                        ? "border-emerald-300 dark:border-emerald-800"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                    style={
                      isRegimeNoteSaved
                        ? {
                            backgroundColor: "var(--al-green-bg)",
                            color: "var(--al-green-fg)",
                          }
                        : undefined
                    }
                  >
                    {isRegimeNoteSaved ? (
                      <>
                        <Check className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <NotebookPen
                          className="size-3.5 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                        <span>Save to Note</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {regimeMatrix.rows.map((row) => {
                  const sharesText = formatNormalizedShares(row.normalizedWeights);
                  const activeHighlightClasses =
                    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";
                  const inactiveCardClasses =
                    "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)]";
                  const scoreStyle = row.isMatched
                    ? undefined
                    : {
                        color:
                          row.score >= 15
                            ? "var(--al-green-fg)"
                            : row.score <= -15
                              ? "var(--al-red-fg)"
                              : "var(--al-amber-fg)",
                      };

                  const cardBody = (
                    <>
                      <div className="flex min-w-0 items-center justify-between gap-1.5">
                        <span className="truncate text-xs font-bold">
                          {row.label}
                        </span>
                        {row.isMatched ? (
                          <span className="shrink-0 font-mono text-[9px] font-bold uppercase tracking-wider opacity-85">
                            {row.id === "active" ? "Custom" : "Selected"}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span
                          data-testid={`agents-regime-score-${row.id}`}
                          className="font-mono text-base font-extrabold tabular-nums"
                          style={scoreStyle}
                        >
                          {formatSignedScore(row.score)}
                        </span>
                        <Pill
                          data-testid={`agents-regime-posture-${row.id}`}
                          variant={stancePillVariant(row.posture)}
                          className="shrink-0 uppercase tracking-wider"
                        >
                          {row.posture}
                        </Pill>
                      </div>
                      <span className="truncate font-mono text-[10px] tabular-nums opacity-80">
                        {sharesText}
                      </span>
                    </>
                  );

                  if (row.presetId !== null) {
                    const targetPreset = row.presetId;
                    return (
                      <button
                        key={row.id}
                        type="button"
                        data-testid={`agents-regime-row-${row.id}`}
                        data-active={row.isMatched ? "true" : "false"}
                        aria-pressed={row.isMatched}
                        title={`Apply ${row.label} preset (${sharesText})`}
                        onClick={() => handlePresetSelect(targetPreset)}
                        className={cn(
                          "flex min-w-0 max-w-full cursor-pointer flex-col justify-between gap-2 rounded-lg border p-2.5 text-left transition-colors duration-150",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                          row.isMatched
                            ? activeHighlightClasses
                            : cn(
                                inactiveCardClasses,
                                "hover:border-[var(--al-gold)]",
                              ),
                        )}
                      >
                        {cardBody}
                      </button>
                    );
                  }

                  return (
                    <div
                      key={row.id}
                      data-testid={`agents-regime-row-${row.id}`}
                      data-active={row.isMatched ? "true" : "false"}
                      title={`Current active weights (${sharesText})`}
                      className={cn(
                        "flex min-w-0 max-w-full flex-col justify-between gap-2 rounded-lg border p-2.5 text-left transition-colors duration-150",
                        row.isMatched
                          ? activeHighlightClasses
                          : inactiveCardClasses,
                      )}
                    >
                      {cardBody}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
        ) : (
          <section
            data-testid="agents-sandbox-empty"
            aria-label="Conviction sandbox empty state"
            className="flex min-w-0 max-w-full flex-col items-center gap-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-8 text-center shadow-[var(--al-shadow-premium)]"
          >
            <SlidersHorizontal
              className="size-6"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <p className="text-sm font-semibold">No live signals to weight.</p>
            <p
              className="text-sm"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Run the board to test weights.
            </p>
            <Link
              href="/tickers"
              className={cn(
                buttonVariants({ size: "sm" }),
                "al-gold-gradient rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] transition-shadow hover:text-[var(--al-gold-on)]",
              )}
            >
              Open Decision Desk
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
