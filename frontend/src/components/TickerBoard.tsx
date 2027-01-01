"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  FileText,
  Gavel,
  Lock,
  MessageSquareText,
  Minus,
  Moon,
  Newspaper,
  NotebookPen,
  Printer,
  RefreshCw,
  Scale,
  Search,
  ShieldCheck,
  Square,
  Star,
  TrendingDown,
  TrendingUp,
  Unlock,
  Users,
} from "lucide-react";

import * as api from "@/lib/api";
import {
  fetchAgents,
  fetchMarkets,
  fetchMarketSectorCatalog,
  fetchMe,
  fetchModelCatalog,
  fetchRun,
  fetchRuns,
  fetchSignalCard,
  fetchSignals,
  fetchChiefVerdict,
  fetchVectorDbStats,
  fetchWatchlist,
  addToWatchlist,
  removeFromWatchlist,
  createBatch,
  triggerBoardRun,
  triggerSectorSynthesis,
  type ChiefVerdictWithOverlay,
  type MarketSectorCatalogItem,
} from "@/lib/api";
import { RiskOverlayGatePill } from "@/components/BacktestProofStrip";
import { BatchProgress, useActiveBatch } from "@/components/BatchProgress";
import { useOvernight, OVERNIGHT_DEFAULT_CYCLE_DELAY_MS } from "@/components/overnight/OvernightContext";
import { sortAgents } from "@/lib/agent-catalog";
import { openEvidenceChat, type OpenEvidenceChatDetail } from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import { isAdminRole } from "@/lib/admin";
import {
  normalizeSupplyChainRipple,
  stripInlineMarkupAndSourceTags,
  type SupplyChainRippleDirection,
} from "@/lib/citations";
import { NOISY_SUPPLY_CHAIN_ENTITIES } from "@/components/SignalCard";
import { extractPriceLevels, hasRenderablePriceLevels } from "@/lib/price-levels";
import {
  buildDeskTearSheetMarkdown,
  copyTextToClipboard,
  deskTearSheetFilename,
  downloadMarkdownFile,
  type DeskTearSheetInput,
} from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { useMarket, marketForTicker } from "@/lib/market-context";
import { hasHorizonCall, HorizonBadges, HorizonCard } from "@/components/HorizonCalls";
import { AnalystDebateStrip } from "@/components/AnalystDebateStrip";
import { FactorAngleMatrix, getCuratedEcosystemPeers } from "@/components/FactorAngleMatrix";
import { FullResearchDossierPanel } from "@/components/FullResearchDossierPanel";
import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import { QuickPortfolioBadge } from "@/components/QuickPortfolioBadge";
import { TickerComparePanel } from "@/components/TickerComparePanel";
import {
  TickerDeskJumpBar,
  scrollToDeskSection,
} from "@/components/TickerDeskJumpBar";
import { TickerLogo } from "@/components/TickerLogo";
import { TradeDisciplinePlanner } from "@/components/TradeDisciplinePlanner";
import {
  CatalystRiskBalance,
  ConvictionPips,
  PriceLevelRuler,
  ReadinessGateStrip,
  SignalCompassGauge,
} from "@/components/IntuitionSignals";
import { SectorPulse } from "@/components/SectorPulse";
import {
  PIPELINE_STAGES,
  aggregatePipelineStageStates,
  classifyPipelineError,
  currentStageLabel,
  estimateRemainingSeconds,
  formatDuration,
  getPipelineStage,
  runProgressPct,
  runTimingLabel,
  type PipelineStageId,
} from "@/lib/pipeline-progress";
import { PipelineTopology, type TopologyNodeState } from "@/components/PipelineTopology";
import { formatBatchSpend, formatLiveSpend } from "@/lib/token-cost";
import {
  buildTickerTrustSummary,
  consensusLabel,
  evaluateSignalCard,
  isMeaningfulText,
  normalizeConfidenceToPct,
  sourceIdentity,
  type CardTrustEvaluation,
  type ConsensusSignal,
  type EvidenceQuality,
  type TrustState,
} from "@/lib/trust";
import type { AgentSummary, ChiefVerdict, PipelineHealthResponse, PipelineRun, RunFanoutResponse, RunStatus, RunSummary, Signal, SignalCard, SignalSource, SupplyChainImpact } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MetricChip, Pill, type PillVariant } from "@/components/primitives";
import { cn } from "@/lib/utils";

const QUICK_TICKERS_FALLBACK: Record<"us" | "hk", string[]> = {
  us: ["NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA", "AMD"],
  hk: ["0700.HK", "9988.HK", "1299.HK", "3690.HK", "9618.HK", "1810.HK", "1398.HK", "0005.HK"],
};
const DEFAULT_TICKER_BY_MARKET: Record<"us" | "hk", string> = {
  us: "NVDA",
  hk: "0700.HK",
};
const DEFAULT_SECTOR_ID = "us_technology";
const DISABLED_AGENTS_KEY = "marketpulse-disabled-agents";
const DISABLED_AGENTS_EVENT = "marketpulse-disabled-agents-change";

function subscribeDisabledAgents(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(DISABLED_AGENTS_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(DISABLED_AGENTS_EVENT, handler);
  };
}

function getDisabledAgentsSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return localStorage.getItem(DISABLED_AGENTS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getDisabledAgentsServerSnapshot(): string {
  return "[]";
}

function subscribeLocationHash(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("hashchange", onStoreChange);
  window.addEventListener("popstate", onStoreChange);
  return () => {
    window.removeEventListener("hashchange", onStoreChange);
    window.removeEventListener("popstate", onStoreChange);
  };
}

function getLocationHashSnapshot(): string {
  if (typeof window === "undefined") return "";
  return window.location.hash ?? "";
}

function getLocationHashServerSnapshot(): string {
  return "";
}

export type DeskWorkspaceTab = "overview" | "dossier" | "plan";

const DESK_WORKSPACE_TABS: readonly {
  id: DeskWorkspaceTab;
  label: string;
  testId: string;
}[] = [
  { id: "overview", label: "Overview", testId: "desk-tab-overview" },
  { id: "dossier", label: "Full Dossier", testId: "desk-tab-dossier" },
  { id: "plan", label: "Trade Plan & Factors", testId: "desk-tab-plan" },
] as const;

export function resolveDeskTabFromHash(
  hash: string | null | undefined,
): DeskWorkspaceTab | null {
  const clean = (hash ?? "").trim().replace(/^#/, "").toLowerCase();
  if (!clean) return null;
  if (
    clean === "trade-discipline-planner" ||
    clean === "factor-angle-matrix"
  ) {
    return "plan";
  }
  if (
    clean === "full-research-dossier" ||
    clean === "research-dossier-panel" ||
    clean === "trust-checklist"
  ) {
    return "dossier";
  }
  if (
    clean === "desk-specialist-cards" ||
    clean === "specialist-debate-matrix" ||
    clean === "desk-verdict-hero"
  ) {
    return "overview";
  }
  return null;
}

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

const POSTURE_VARIANT: Record<ConsensusSignal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
  MIXED: "amber",
  NONE: "gray",
};

const TRUST_VARIANT: Record<TrustState, PillVariant> = {
  actionable: "green",
  watchlist: "amber",
  insufficient_evidence: "red",
  stale: "amber",
};

const EVIDENCE_VARIANT: Record<EvidenceQuality, PillVariant> = {
  strong: "green",
  medium: "amber",
  weak: "red",
};

const SIGNAL_ICON = {
  BULLISH: TrendingUp,
  BEARISH: TrendingDown,
  NEUTRAL: Minus,
};

type DecisionMode = "support" | "recommendation";

function normalizeTicker(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

const DEFAULT_COMPARE_PEERS = [
  "NVDA",
  "MSFT",
  "LLY",
  "0700.HK",
  "9988.HK",
  "1299.HK",
] as const;

export const HKEX_BILINGUAL_NAMES: Record<string, string> = {
  "0700.HK": "Tencent 騰訊",
  "9988.HK": "Alibaba 阿里巴巴",
  "1299.HK": "AIA 友邦",
  "0005.HK": "HSBC 滙豐",
  "3690.HK": "Meituan 美團",
  "1810.HK": "Xiaomi 小米",
  "9618.HK": "JD.com 京東",
  "0981.HK": "SMIC 中芯國際",
  "1211.HK": "BYD 比亞迪",
  "9888.HK": "Baidu 百度",
  "0388.HK": "HKEX 港交所",
  "0941.HK": "China Mobile 中移動",
  "2318.HK": "Ping An 中國平安",
  "9999.HK": "NetEase 網易",
  "1398.HK": "ICBC 工商銀行",
  "2020.HK": "ANTA 安踏",
};

const DESK_COMPANY_NAMES: Record<string, string> = {
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  LLY: "Eli Lilly",
  AAPL: "Apple",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  META: "Meta Platforms",
  TSLA: "Tesla",
  AMD: "AMD",
  TSM: "TSMC",
  AVGO: "Broadcom",
  ASML: "ASML",
  ...HKEX_BILINGUAL_NAMES,
};

function deskPostureLabel(posture: ConsensusSignal): string {
  if (posture === "BULLISH") return "Bullish consensus";
  if (posture === "BEARISH") return "Bearish consensus";
  if (posture === "NEUTRAL") return "Neutral consensus";
  return consensusLabel(posture);
}

function resolveComparePeer(primary: string, candidate?: string | null): string {
  const normPrimary = normalizeTicker(primary);
  const normCandidate = candidate ? normalizeTicker(candidate) : "";
  if (normCandidate && normCandidate !== normPrimary) {
    return normCandidate;
  }
  return (
    DEFAULT_COMPARE_PEERS.find((symbol) => symbol !== normPrimary) ??
    (normPrimary === "NVDA" ? "MSFT" : "NVDA")
  );
}

function readCompareFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("compare");
  if (!raw) return null;
  const normalized = normalizeTicker(raw);
  return normalized.length > 0 ? normalized : null;
}

function syncBoardUrlParams(params: {
  ticker?: string | null;
  compare?: string | null;
}) {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (params.ticker !== undefined) {
      const cleanTicker = params.ticker ? normalizeTicker(params.ticker) : "";
      if (cleanTicker) url.searchParams.set("ticker", cleanTicker);
      else url.searchParams.delete("ticker");
    }
    if (params.compare !== undefined) {
      const cleanCompare = params.compare ? normalizeTicker(params.compare) : "";
      if (cleanCompare) url.searchParams.set("compare", cleanCompare);
      else url.searchParams.delete("compare");
    }
    const nextRelative = `${url.pathname}${url.search}${url.hash}`;
    const currentRelative = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextRelative !== currentRelative) {
      window.history.replaceState(null, "", nextRelative);
    }
  } catch {
    /* ignore restricted history environments */
  }
}

function pickFocusTicker(sector: MarketSectorCatalogItem | undefined): string {
  if (!sector?.constituents?.length) return "NVDA";
  return normalizeTicker(sector.constituents[0]);
}

type StanceDriftState = "upgraded" | "downgraded" | "steady" | "initial" | "none";

interface DeskRosterEntry {
  agentId: number;
  label: string;
  agentName: string;
  signal: Signal | null;
  conviction: number | null;
  drift: StanceDriftState;
  previousSignal: Signal | null;
}

const SIGNAL_STANCE_RANK: Record<Signal, number> = {
  BEARISH: -1,
  NEUTRAL: 0,
  BULLISH: 1,
};

const ROSTER_DESK_ORDER: Record<string, number> = {
  "Supply Chain": 0,
  Momentum: 1,
  Value: 2,
  Risk: 3,
};

function shortDeskName(agentName: string): string {
  const lower = agentName.toLowerCase();
  if (lower.includes("supply")) return "Supply Chain";
  if (lower.includes("momentum")) return "Momentum";
  if (lower.includes("value")) return "Value";
  if (lower.includes("risk")) return "Risk";
  return agentName.replace(/\s+analyst$/i, "").trim() || agentName;
}

function compareCardsNewestFirst(a: SignalCard, b: SignalCard): number {
  const tA = Date.parse(a.created_at);
  const tB = Date.parse(b.created_at);
  if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
    return tB - tA;
  }
  if (a.created_at !== b.created_at) {
    return a.created_at < b.created_at ? 1 : -1;
  }
  return b.id - a.id;
}

function latestCardsByAgent(cards: SignalCard[], agents: AgentSummary[]): Map<number, SignalCard> {
  const byAgent = new Map<number, SignalCard>();
  const knownAgents = new Set(agents.map((agent) => agent.id));

  for (const card of cards) {
    const agentId = card.agent_id;
    if (agentId == null || !knownAgents.has(agentId)) continue;
    const existing = byAgent.get(agentId);
    if (!existing || compareCardsNewestFirst(card, existing) < 0) {
      byAgent.set(agentId, card);
    }
  }

  return byAgent;
}

export type BoardCoverageTier = "complete" | "partial" | "empty";

export interface BoardCoverageSummary {
  coveredDesks: number;
  totalDesks: number;
  avgEvidencePct: number | null;
  totalCitedSources: number;
  tier: BoardCoverageTier;
}

export function summarizeBoardCoverage(
  cards: readonly SignalCard[] | null | undefined,
  totalDesks?: number,
): BoardCoverageSummary {
  const byDesk = new Map<string, SignalCard>();

  for (let i = 0; i < (cards?.length ?? 0); i += 1) {
    const card = cards?.[i];
    if (!card) continue;
    const rawStatus =
      typeof card.status === "string" ? card.status.trim().toLowerCase() : "";
    if (rawStatus && rawStatus !== "active") continue;

    const deskKey =
      card.agent_id != null ? `agent:${card.agent_id}` : `card:${card.id ?? i}`;
    const existing = byDesk.get(deskKey);
    if (!existing || compareCardsNewestFirst(card, existing) < 0) {
      byDesk.set(deskKey, card);
    }
  }

  const activeCards = Array.from(byDesk.values());
  const coveredDesks = activeCards.length;
  const resolvedTotalDesks =
    typeof totalDesks === "number" &&
    Number.isFinite(totalDesks) &&
    totalDesks > 0
      ? Math.max(Math.round(totalDesks), coveredDesks)
      : Math.max(4, coveredDesks);

  const evidenceSamples: number[] = [];
  let totalCitedSources = 0;

  for (const card of activeCards) {
    if (
      typeof card.confidence === "number" &&
      Number.isFinite(card.confidence)
    ) {
      const scaled =
        card.confidence <= 1
          ? card.confidence * 100
          : card.confidence <= 10
            ? card.confidence * 10
            : card.confidence;
      evidenceSamples.push(Math.max(0, Math.min(100, scaled)));
    }
    if (Array.isArray(card.sources)) {
      totalCitedSources += card.sources.length;
    }
  }

  const avgEvidencePct =
    evidenceSamples.length > 0
      ? Math.round(
          evidenceSamples.reduce((sum, pct) => sum + pct, 0) /
            evidenceSamples.length,
        )
      : null;

  const tier: BoardCoverageTier =
    coveredDesks === 0
      ? "empty"
      : coveredDesks >= resolvedTotalDesks && (avgEvidencePct ?? 0) >= 75
        ? "complete"
        : "partial";

  return {
    coveredDesks,
    totalDesks: resolvedTotalDesks,
    avgEvidencePct,
    totalCitedSources,
    tier,
  };
}

function formatBoardCoverageLabel(summary: BoardCoverageSummary): string {
  const parts = [`${summary.coveredDesks}/${summary.totalDesks} desks`];
  if (summary.avgEvidencePct !== null) {
    parts.push(`${summary.avgEvidencePct}% avg evid.`);
  }
  if (summary.totalCitedSources > 0) {
    parts.push(`${summary.totalCitedSources} sources`);
  }
  return parts.join(" · ");
}

function buildDeskRoster(
  allCards: SignalCard[],
  agents: AgentSummary[],
  ticker: string,
): DeskRosterEntry[] {
  const normalizedTarget = normalizeTicker(ticker);
  const cardsByAgent = new Map<number, SignalCard[]>();
  const knownAgents = new Set(agents.map((agent) => agent.id));

  for (const card of allCards) {
    const agentId = card.agent_id;
    if (agentId == null || !knownAgents.has(agentId)) continue;
    const cardTicker = card.ticker ? normalizeTicker(card.ticker) : "";
    if (normalizedTarget && cardTicker && cardTicker !== normalizedTarget) continue;
    const list = cardsByAgent.get(agentId);
    if (list) list.push(card);
    else cardsByAgent.set(agentId, [card]);
  }

  const entries: DeskRosterEntry[] = agents.map((agent) => {
    const history = cardsByAgent.get(agent.id);
    const label = shortDeskName(agent.name);
    if (!history || history.length === 0) {
      return {
        agentId: agent.id,
        label,
        agentName: agent.name,
        signal: null,
        conviction: null,
        drift: "none",
        previousSignal: null,
      };
    }

    const sorted = [...history].sort(compareCardsNewestFirst);
    const latest = sorted[0];
    const previous = sorted.find((candidate) => candidate.id !== latest.id) ?? null;

    let drift: StanceDriftState = "initial";
    if (previous) {
      const delta = SIGNAL_STANCE_RANK[latest.signal] - SIGNAL_STANCE_RANK[previous.signal];
      if (delta > 0) drift = "upgraded";
      else if (delta < 0) drift = "downgraded";
      else drift = "steady";
    }

    const conviction =
      latest.conviction_stated !== false &&
      typeof latest.conviction === "number" &&
      Number.isFinite(latest.conviction)
        ? Math.max(1, Math.min(5, Math.round(latest.conviction)))
        : null;

    return {
      agentId: agent.id,
      label,
      agentName: agent.name,
      signal: latest.signal,
      conviction,
      drift,
      previousSignal: previous?.signal ?? null,
    };
  });

  return entries.sort((a, b) => {
    const orderA = ROSTER_DESK_ORDER[a.label] ?? 99;
    const orderB = ROSTER_DESK_ORDER[b.label] ?? 99;
    if (orderA !== orderB) return orderA - orderB;
    return a.label.localeCompare(b.label);
  });
}

function rosterStanceDotColor(signal: Signal | null): string {
  if (signal === "BULLISH") return "var(--al-bullish)";
  if (signal === "BEARISH") return "var(--al-bearish)";
  if (signal === "NEUTRAL") return "var(--al-amber-bold)";
  return "var(--al-on-surface-muted)";
}

function rosterStanceTextColor(signal: Signal | null): string {
  if (signal === "BULLISH") return "var(--al-green-fg)";
  if (signal === "BEARISH") return "var(--al-red-fg)";
  if (signal === "NEUTRAL") return "var(--al-amber-fg)";
  return "var(--al-on-surface-muted)";
}

function formatDeskTooltip(entry: DeskRosterEntry): string {
  if (!entry.signal) {
    return `${entry.label} · Awaiting run — Jump to specialist debate`;
  }
  const convictionText = entry.conviction != null ? ` ${entry.conviction}/5` : "";
  if (entry.drift === "upgraded" && entry.previousSignal) {
    return `${entry.label} · ${entry.signal}${convictionText} · Upgraded (${entry.previousSignal} → ${entry.signal}) — Jump to specialist debate`;
  }
  if (entry.drift === "downgraded" && entry.previousSignal) {
    return `${entry.label} · ${entry.signal}${convictionText} · Downgraded (${entry.previousSignal} → ${entry.signal}) — Jump to specialist debate`;
  }
  if (entry.drift === "steady") {
    return `${entry.label} · ${entry.signal}${convictionText} · Steady (unchanged from prior run) — Jump to specialist debate`;
  }
  return `${entry.label} · ${entry.signal}${convictionText} — Jump to specialist debate`;
}

function scrollToDebateMatrix() {
  if (typeof document === "undefined") return;
  const target = document.getElementById("specialist-debate-matrix");
  if (!target) return;
  if (typeof target.scrollIntoView === "function") {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""]'));
}

function scrollToTradeDisciplinePlanner() {
  scrollToDeskSection("trade-discipline-planner");
}

const TICKER_HERO_CATALYST_TTL_MS = 10 * 60 * 1000;
const HERO_IMMINENT_EARNINGS_DAYS = 14;
const HERO_IMMINENT_DIVIDEND_DAYS = 14;
const HERO_UPCOMING_EARNINGS_DAYS = 90;

const HERO_SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

type TickerHeroCatalystItem = api.MarketCatalystItem & {
  upcoming_dividend_date?: string | null;
  upcoming_dividend_label?: string | null;
};

interface TickerHeroCatalystCacheEntry {
  item: TickerHeroCatalystItem | null;
  asOf: Date | null;
  fetchedAt: number;
}

const tickerHeroCatalystCache = new Map<string, TickerHeroCatalystCacheEntry>();

export function clearTickerHeroCatalystCache(): void {
  tickerHeroCatalystCache.clear();
}

function getFreshTickerHeroCatalystEntry(
  ticker: string,
): TickerHeroCatalystCacheEntry | undefined {
  const key = normalizeTicker(ticker);
  if (!key) return undefined;
  const entry = tickerHeroCatalystCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > TICKER_HERO_CATALYST_TTL_MS) {
    tickerHeroCatalystCache.delete(key);
    return undefined;
  }
  return entry;
}

function parseHeroCatalystAsOf(raw: string | null | undefined): Date | null {
  if (!raw || typeof raw !== "string") return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function extractIsoDateKey(isoDate: string | null | undefined): string | null {
  if (!isoDate || typeof isoDate !== "string") return null;
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function formatHeroShortDate(isoDate: string | null | undefined): string | null {
  const key = extractIsoDateKey(isoDate);
  if (!key) return null;
  const monthIdx = Number(key.slice(5, 7)) - 1;
  const day = Number(key.slice(8, 10));
  if (
    monthIdx < 0 ||
    monthIdx > 11 ||
    !Number.isFinite(day) ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  return `${HERO_SHORT_MONTHS[monthIdx]} ${day}`;
}

function diffIsoDays(targetIso: string, todayIso: string): number | null {
  const targetMs = Date.parse(`${targetIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (!Number.isFinite(targetMs) || !Number.isFinite(todayMs)) return null;
  return Math.round((targetMs - todayMs) / (24 * 60 * 60 * 1000));
}

export type TickerHeroCatalystTone = "imminent" | "dividend" | "upcoming";

export interface TickerHeroCatalystPill {
  kind: "earnings" | "dividend";
  tone: TickerHeroCatalystTone;
  days: number;
  dateIso: string;
  label: string;
}

function resolveHeroUpcomingEarnings(
  item: TickerHeroCatalystItem,
  todayIso: string,
): { days: number; dateIso: string } | null {
  const earningsIso = extractIsoDateKey(item.earnings_date);
  if (!earningsIso || earningsIso < todayIso) return null;

  if (
    typeof item.days_to_earnings === "number" &&
    Number.isFinite(item.days_to_earnings)
  ) {
    if (item.days_to_earnings < 0) return null;
    return { days: Math.round(item.days_to_earnings), dateIso: earningsIso };
  }

  const computedDays = diffIsoDays(earningsIso, todayIso);
  if (computedDays == null || computedDays < 0) return null;
  return { days: computedDays, dateIso: earningsIso };
}

function resolveHeroUpcomingDividend(
  item: TickerHeroCatalystItem,
  todayIso: string,
): { prefix: "Ex-Div" | "Div"; days: number; dateIso: string } | null {
  const explicitUpcomingIso = extractIsoDateKey(item.upcoming_dividend_date);
  const exDivIso = extractIsoDateKey(item.ex_dividend_date);
  const divIso = extractIsoDateKey(item.dividend_date);

  let chosenDateIso: string | null = null;
  let chosenPrefix: "Ex-Div" | "Div" = "Div";

  if (explicitUpcomingIso && explicitUpcomingIso >= todayIso) {
    chosenDateIso = explicitUpcomingIso;
    const rawLabel = item.upcoming_dividend_label?.trim().toLowerCase() ?? "";
    if (rawLabel === "ex-dividend" || rawLabel === "ex-div") {
      chosenPrefix = "Ex-Div";
    } else if (rawLabel === "dividend" || rawLabel === "div") {
      chosenPrefix = "Div";
    } else if (exDivIso != null && explicitUpcomingIso === exDivIso) {
      chosenPrefix = "Ex-Div";
    } else {
      chosenPrefix = "Div";
    }
  } else {
    const exDivUpcoming = exDivIso != null && exDivIso >= todayIso;
    const divUpcoming = divIso != null && divIso >= todayIso;

    if (exDivUpcoming && divUpcoming) {
      if (exDivIso <= divIso) {
        chosenDateIso = exDivIso;
        chosenPrefix = "Ex-Div";
      } else {
        chosenDateIso = divIso;
        chosenPrefix = "Div";
      }
    } else if (divUpcoming) {
      chosenDateIso = divIso;
      chosenPrefix = "Div";
    } else if (exDivUpcoming) {
      chosenDateIso = exDivIso;
      chosenPrefix = "Ex-Div";
    }
  }

  if (!chosenDateIso) return null;

  if (
    typeof item.days_to_dividend === "number" &&
    Number.isFinite(item.days_to_dividend)
  ) {
    if (item.days_to_dividend < 0) return null;
    return {
      prefix: chosenPrefix,
      days: Math.round(item.days_to_dividend),
      dateIso: chosenDateIso,
    };
  }

  const computedDays = diffIsoDays(chosenDateIso, todayIso);
  if (computedDays == null || computedDays < 0) return null;
  return {
    prefix: chosenPrefix,
    days: computedDays,
    dateIso: chosenDateIso,
  };
}

export function buildTickerHeroCatalystPill(
  item: TickerHeroCatalystItem | null | undefined,
  now?: Date,
): TickerHeroCatalystPill | null {
  if (!item) return null;
  const refDate = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const todayIso = refDate.toISOString().slice(0, 10);

  const earnings = resolveHeroUpcomingEarnings(item, todayIso);
  const dividend = resolveHeroUpcomingDividend(item, todayIso);

  // Priority 1: Imminent Earnings (0 <= days <= 14)
  if (
    earnings &&
    earnings.days >= 0 &&
    earnings.days <= HERO_IMMINENT_EARNINGS_DAYS
  ) {
    const shortDate = formatHeroShortDate(earnings.dateIso);
    const label =
      earnings.days === 0
        ? "Earnings Today"
        : shortDate
          ? `Earnings in ${earnings.days}d · ${shortDate}`
          : `Earnings in ${earnings.days}d`;
    return {
      kind: "earnings",
      tone: "imminent",
      days: earnings.days,
      dateIso: earnings.dateIso,
      label,
    };
  }

  // Priority 2: Upcoming Dividend (0 <= days <= 14)
  if (
    dividend &&
    dividend.days >= 0 &&
    dividend.days <= HERO_IMMINENT_DIVIDEND_DAYS
  ) {
    const shortDate = formatHeroShortDate(dividend.dateIso);
    const label =
      dividend.days === 0
        ? shortDate
          ? `${dividend.prefix} ${shortDate} · Today`
          : `${dividend.prefix} Today`
        : shortDate
          ? `${dividend.prefix} ${shortDate} · ${dividend.days}d`
          : `${dividend.prefix} in ${dividend.days}d`;
    return {
      kind: "dividend",
      tone: "dividend",
      days: dividend.days,
      dateIso: dividend.dateIso,
      label,
    };
  }

  // Priority 3: Upcoming Earnings (15 <= days <= 90)
  if (
    earnings &&
    earnings.days > HERO_IMMINENT_EARNINGS_DAYS &&
    earnings.days <= HERO_UPCOMING_EARNINGS_DAYS
  ) {
    const shortDate = formatHeroShortDate(earnings.dateIso);
    const label = shortDate
      ? `Earnings ${shortDate} · ${earnings.days}d`
      : `Earnings in ${earnings.days}d`;
    return {
      kind: "earnings",
      tone: "upcoming",
      days: earnings.days,
      dateIso: earnings.dateIso,
      label,
    };
  }

  return null;
}

const TICKER_HERO_QUOTE_TTL_MS = 2 * 60 * 1000;
const TICKER_HERO_GAP_THRESHOLD_PCT = 3.0;

interface TickerHeroQuoteCacheEntry {
  quotesByTicker: Map<string, number | null>;
  pricesByTicker: Map<string, number>;
  fetchedAt: number;
}

const tickerHeroQuoteCache = new Map<string, TickerHeroQuoteCacheEntry>();

export function clearTickerHeroQuoteCache(): void {
  tickerHeroQuoteCache.clear();
}

function getFreshTickerHeroQuoteEntry(
  marketId: string,
): TickerHeroQuoteCacheEntry | undefined {
  const key = marketId.trim().toLowerCase();
  if (!key) return undefined;
  const entry = tickerHeroQuoteCache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > TICKER_HERO_QUOTE_TTL_MS) {
    tickerHeroQuoteCache.delete(key);
    return undefined;
  }
  return entry;
}

export type TickerHeroMove1dTone = "gap" | "up" | "down" | "flat";

export interface TickerHeroMove1dPill {
  roundedPct: number;
  isGap: boolean;
  tone: TickerHeroMove1dTone;
  label: string;
  title: string;
}

export function buildHeroMove1dPill(
  change1dPct: number | null | undefined,
): TickerHeroMove1dPill | null {
  if (change1dPct == null || !Number.isFinite(change1dPct)) return null;
  const rounded1 =
    (Math.sign(change1dPct) *
      Math.round((Math.abs(change1dPct) + Number.EPSILON) * 10)) /
    10;
  const normalized = Math.abs(rounded1) < 0.05 ? 0 : rounded1;
  const sign = normalized > 0 ? "+" : normalized < 0 ? "-" : "";
  const absFixed = Math.abs(normalized).toFixed(1);
  const isGap = Math.abs(normalized) >= TICKER_HERO_GAP_THRESHOLD_PCT;
  const tone: TickerHeroMove1dTone = isGap
    ? "gap"
    : normalized > 0
      ? "up"
      : normalized < 0
        ? "down"
        : "flat";
  const label = isGap ? `Gap ${sign}${absFixed}%` : `1D ${sign}${absFixed}%`;
  const title = isGap
    ? `Overnight gap ${sign}${absFixed}% (>=3.0% threshold)`
    : `1-day move ${sign}${absFixed}%`;
  return {
    roundedPct: normalized,
    isGap,
    tone,
    label,
    title,
  };
}

function extractFallbackSnapshotChange1dPct(
  cards: readonly SignalCard[],
  ticker: string,
): number | null {
  const target = normalizeTicker(ticker);
  if (!target || cards.length === 0) return null;
  const matchingCards = cards
    .filter((card) => !card.ticker || normalizeTicker(card.ticker) === target)
    .sort(compareCardsNewestFirst);
  for (const card of matchingCards) {
    const rows = card.price_snapshot;
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const exactRow = rows.find((row) => {
      if (!row || typeof row !== "object") return false;
      const rowTicker = normalizeTicker(
        asText(row.ticker) || asText(row.symbol),
      );
      return rowTicker === target;
    });
    const candidateRow =
      exactRow ??
      (() => {
        const first = rows[0];
        if (!first || typeof first !== "object") return null;
        const firstTicker = normalizeTicker(
          asText(first.ticker) || asText(first.symbol),
        );
        return !firstTicker || firstTicker === target ? first : null;
      })();
    if (candidateRow) {
      return asNumber(candidateRow.change_1d_pct);
    }
  }
  return null;
}

function latestRunsByAgent(runs: RunSummary[], agents: AgentSummary[]): Map<number, RunSummary> {
  const byAgent = new Map<number, RunSummary>();
  const knownAgents = new Set(agents.map((agent) => agent.id));

  for (const run of runs) {
    const agentId = run.agent_id;
    if (agentId == null || !knownAgents.has(agentId) || byAgent.has(agentId)) continue;
    byAgent.set(agentId, run);
  }

  return byAgent;
}

function isRunNewerThanCard(run: RunSummary | undefined, card: SignalCard): boolean {
  if (!run) return false;
  const runTime = new Date(run.finished_at ?? run.created_at).getTime();
  const cardTime = new Date(card.created_at).getTime();
  if (Number.isNaN(runTime) || Number.isNaN(cardTime)) return false;
  return runTime > cardTime && run.run_id !== card.run_id;
}

function SignalGlyph({ signal, className }: { signal: Signal; className?: string }) {
  const Icon = SIGNAL_ICON[signal];
  return <Icon className={className} aria-hidden />;
}

function PostureGlyph({ signal, className }: { signal: ConsensusSignal; className?: string }) {
  if (signal === "MIXED" || signal === "NONE") {
    return <Activity className={className} aria-hidden />;
  }
  return <SignalGlyph signal={signal} className={className} />;
}

function formatAge(hours: number | null): string {
  if (hours == null) return "-";
  if (hours < 1) return "<1h";
  if (hours < 48) return `${Math.round(hours)}h`;
  return `${Math.round(hours / 24)}d`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function stripTrailingSentencePunctuation(text: string): string {
  return text.trim().replace(/[.!?]+$/, "");
}

function compareLeadConsensus(a: SignalCard, b: SignalCard): number {
  const convA =
    a.conviction_stated !== false && typeof a.conviction === "number" && Number.isFinite(a.conviction)
      ? a.conviction
      : -1;
  const convB =
    b.conviction_stated !== false && typeof b.conviction === "number" && Number.isFinite(b.conviction)
      ? b.conviction
      : -1;
  if (convA !== convB) return convB - convA;

  const confA = normalizeConfidenceToPct(a.confidence) ?? -1;
  const confB = normalizeConfidenceToPct(b.confidence) ?? -1;
  if (confA !== confB) return confB - confA;

  const tA = Date.parse(a.created_at);
  const tB = Date.parse(b.created_at);
  if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) return tB - tA;
  return b.id - a.id;
}

function prioritizeConsensusCards(cards: SignalCard[], posture: ConsensusSignal): SignalCard[] {
  if (!cards.length) return [];
  const hasDirectionalOrNeutral =
    posture === "BULLISH" || posture === "BEARISH" || posture === "NEUTRAL";
  if (!hasDirectionalOrNeutral) {
    return [...cards].sort(compareLeadConsensus);
  }
  const matching = cards.filter((card) => card.signal === posture).sort(compareLeadConsensus);
  const others = cards.filter((card) => card.signal !== posture).sort(compareLeadConsensus);
  return [...matching, ...others];
}

function firstMeaningful(
  cards: SignalCard[],
  pick: (card: SignalCard) => string | null | undefined
): string | null {
  return cards.map(pick).find(isMeaningfulText) ?? null;
}

function sourceDomains(cards: SignalCard[]): string[] {
  const domains = new Set<string>();
  for (const card of cards) {
    for (const source of card.sources ?? []) {
      const label = sourceIdentity(source);
      if (label) domains.add(label);
    }
  }
  return Array.from(domains).slice(0, 4);
}

// ── Market & news snapshot helpers ────────────────────────────────
// These surface the price / technical / news that already ride along on
// each signal card so the user sees a broad picture on the Decision Desk
// without drilling into a signal sub-page.

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export function fmtMoney(
  value: unknown,
  currencyOrTicker?: string | null,
): string {
  const n = asNumber(value);
  if (n == null) return "-";
  const hint = asText(currencyOrTicker).toUpperCase();
  const prefix =
    hint === "HKD" || hint === "HK$" || hint.endsWith(".HK") ? "HK$" : "$";
  return `${prefix}${n.toFixed(2)}`;
}

function fmtCompact(value: unknown): string {
  const n = asNumber(value);
  if (n == null) return "-";
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** Signed percent with a colour cue, so direction isn't conveyed by sign alone. */
function ChangePct({ value }: { value: unknown }) {
  const n = asNumber(value);
  if (n == null) return <span>-</span>;
  const tone = n > 0 ? "var(--al-bullish)" : n < 0 ? "var(--al-bearish)" : "var(--al-on-surface-muted)";
  const sign = n > 0 ? "+" : "";
  return (
    <span style={{ color: tone }} className="inline-flex items-center gap-1">
      {n > 0 ? <TrendingUp className="size-3" aria-hidden /> : n < 0 ? <TrendingDown className="size-3" aria-hidden /> : null}
      {sign}{n.toFixed(2)}%
    </span>
  );
}

const SAME_RUN_SNAPSHOT_WINDOW_MS = 10 * 60 * 1000;
const SNAPSHOT_PRICE_COHERENCE_TOLERANCE = 0.02;

function positiveSnapshotNumber(value: unknown): number | null {
  const n = asNumber(value);
  return n != null && n > 0 ? n : null;
}

function snapshotRowPrice(row: Record<string, unknown>): number | null {
  return (
    positiveSnapshotNumber(row.price) ??
    positiveSnapshotNumber(row.current_price)
  );
}

function snapshotRowCompleteness(row: Record<string, unknown>): number {
  let score = 0;
  for (const key of [
    "price",
    "current_price",
    "market_cap",
    "52w_low",
    "week_52_low",
    "52w_high",
    "week_52_high",
    "sma_20",
    "sma20",
    "sma_50",
    "sma50",
    "support_level",
    "support",
    "resistance_level",
    "resistance",
  ]) {
    if (positiveSnapshotNumber(row[key]) != null) score += 1;
  }
  for (const key of [
    "change_1d_pct",
    "change_1w_pct",
    "volume",
    "pe_ratio",
    "rsi_14",
    "rsi",
    "rsi14",
  ]) {
    if (asNumber(row[key]) != null) score += 1;
  }
  for (const key of ["trend", "macd_signal"]) {
    if (asText(row[key]).length > 0) score += 1;
  }
  return score;
}

interface SnapshotCandidate {
  card: SignalCard;
  cardMs: number;
  row: Record<string, unknown>;
  score: number;
  price: number | null;
}

function pickNewestBestSnapshot(
  candidates: SnapshotCandidate[],
): Record<string, unknown> | null {
  if (candidates.length === 0) return null;
  const valid = candidates.filter((entry) => entry.score > 0);
  const pool = valid.length > 0 ? valid : candidates;

  // Prioritize the newest valid snapshot (created_at / id descending) so cross-run
  // cards never let an older seeded run overwrite a fresh live price snapshot.
  const newestFirst = [...pool].sort((a, b) =>
    compareCardsNewestFirst(a.card, b.card),
  );
  const freshest = newestFirst[0];

  const cohort = newestFirst.filter((entry) => {
    if (entry.card.id === freshest.card.id) return true;
    const withinRunWindow =
      Number.isFinite(freshest.cardMs) && Number.isFinite(entry.cardMs)
        ? Math.abs(freshest.cardMs - entry.cardMs) <= SAME_RUN_SNAPSHOT_WINDOW_MS
        : entry.card.created_at === freshest.card.created_at;
    if (!withinRunWindow) return false;
    if (freshest.price != null && entry.price != null) {
      if (
        Math.abs(entry.price - freshest.price) / freshest.price >
        SNAPSHOT_PRICE_COHERENCE_TOLERANCE
      ) {
        return false;
      }
    }
    return true;
  });

  // Break ties within the same fresh run by snapshot completeness, then newest card/id.
  cohort.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return compareCardsNewestFirst(a.card, b.card);
  });

  return cohort[0]?.row ?? null;
}

function snapshotRowForTicker(
  cards: SignalCard[],
  pick: (card: SignalCard) => Array<Record<string, unknown>> | undefined,
  ticker: string,
): Record<string, unknown> | null {
  const target = normalizeTicker(ticker);
  const exactCandidates: SnapshotCandidate[] = [];
  const fallbackCandidates: SnapshotCandidate[] = [];

  for (const card of cards) {
    const rows = pick(card) ?? [];
    const cardMs = Date.parse(card.created_at);
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const rowTicker = normalizeTicker(asText(row.ticker) || asText(row.symbol));
      const candidate: SnapshotCandidate = {
        card,
        cardMs,
        row,
        score: snapshotRowCompleteness(row),
        price: snapshotRowPrice(row),
      };
      if (rowTicker === target) {
        exactCandidates.push(candidate);
      } else {
        fallbackCandidates.push(candidate);
      }
    }
  }

  const exactValid = exactCandidates.filter((candidate) => candidate.score > 0);
  if (exactValid.length > 0) {
    return pickNewestBestSnapshot(exactValid);
  }
  const fallbackValid = fallbackCandidates.filter(
    (candidate) => candidate.score > 0,
  );
  if (fallbackValid.length > 0) {
    return pickNewestBestSnapshot(fallbackValid);
  }
  return (
    pickNewestBestSnapshot(exactCandidates) ??
    pickNewestBestSnapshot(fallbackCandidates)
  );
}

function selectSnapshotLeadCard(cards: readonly SignalCard[]): SignalCard | null {
  const leadCard = cards[0] ?? null;
  if (!leadCard) return null;

  let newestCard = leadCard;
  let newestMs = Date.parse(leadCard.created_at);

  for (const candidate of cards) {
    const candidateMs = Date.parse(candidate.created_at);
    const isNewer =
      Number.isFinite(candidateMs) && Number.isFinite(newestMs)
        ? candidateMs > newestMs ||
          (candidateMs === newestMs && candidate.id > newestCard.id)
        : compareCardsNewestFirst(candidate, newestCard) < 0;
    if (isNewer) {
      newestCard = candidate;
      newestMs = candidateMs;
    }
  }

  const leadMs = Date.parse(leadCard.created_at);
  if (
    newestCard.id !== leadCard.id &&
    Number.isFinite(newestMs) &&
    Number.isFinite(leadMs) &&
    newestMs - leadMs > SAME_RUN_SNAPSHOT_WINDOW_MS
  ) {
    return newestCard;
  }

  return leadCard;
}

function aggregateNews(cards: SignalCard[]): SignalSource[] {
  const seen = new Set<string>();
  const out: SignalSource[] = [];
  for (const card of cards) {
    for (const source of card.sources ?? []) {
      const key = (source.url || source.title || "").toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(source);
    }
  }
  return out.slice(0, 6);
}

function MarketNewsPanel({ ticker, cards }: { ticker: string; cards: SignalCard[] }) {
  const price = snapshotRowForTicker(cards, (card) => card.price_snapshot, ticker);
  const technical = snapshotRowForTicker(cards, (card) => card.technical_snapshot, ticker);
  const news = aggregateNews(cards);

  const hasPrice = Boolean(price);
  const hasTechnical = Boolean(technical);
  const hasNews = news.length > 0;

  if (!hasPrice && !hasTechnical && !hasNews) return null;

  const isHkCurrency =
    asText(price?.currency).toUpperCase() === "HKD" ||
    asText(technical?.currency).toUpperCase() === "HKD" ||
    normalizeTicker(ticker).endsWith(".HK");
  const moneyContext = isHkCurrency
    ? "HKD"
    : asText(price?.currency) || asText(technical?.currency) || ticker;
  const priceValue = price?.price ?? price?.current_price;
  const sma50Value = technical?.sma_50 ?? technical?.sma50;
  const rsiValue =
    asNumber(technical?.rsi) ??
    asNumber(technical?.rsi_14) ??
    asNumber(technical?.rsi14);
  const week52Low =
    asNumber(technical?.["52w_low"]) ??
    asNumber(technical?.week_52_low) ??
    asNumber(price?.["52w_low"]) ??
    asNumber(price?.week_52_low);
  const week52High =
    asNumber(technical?.["52w_high"]) ??
    asNumber(technical?.week_52_high) ??
    asNumber(price?.["52w_high"]) ??
    asNumber(price?.week_52_high);
  const hasWeek52Range =
    week52Low != null && week52High != null && week52High > week52Low;

  return (
    <section data-testid="market-news-snapshot" className="space-y-5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="al-eyebrow">Market &amp; news snapshot</div>
          <h2 className="mt-1 text-xl">Everything on {ticker}, at a glance</h2>
        </div>
        <Pill variant="gray">from latest analysis</Pill>
      </div>

      {hasPrice ? (
        <div className="space-y-2">
          <div className="al-eyebrow flex items-center gap-1.5">
            <TrendingUp className="size-3.5" aria-hidden /> Price action
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricChip
              label="Price"
              value={fmtMoney(priceValue, moneyContext)}
              sub={
                hasWeek52Range
                  ? `52w ${fmtMoney(week52Low, moneyContext)}–${fmtMoney(week52High, moneyContext)}`
                  : undefined
              }
              className="min-w-full"
            />
            <MetricChip label="1-day" value={<ChangePct value={price?.change_1d_pct} />} className="min-w-full" />
            <MetricChip label="1-week" value={<ChangePct value={price?.change_1w_pct} />} className="min-w-full" />
            <MetricChip
              label="Volume"
              value={fmtCompact(price?.volume)}
              sub={
                asNumber(price?.market_cap) != null
                  ? `${isHkCurrency ? "HK$" : "$"}${fmtCompact(price?.market_cap)} mkt cap`
                  : undefined
              }
              className="min-w-full"
            />
          </div>
        </div>
      ) : null}

      {hasTechnical ? (
        <div className="space-y-2">
          <div className="al-eyebrow flex items-center gap-1.5">
            <BarChart3 className="size-3.5" aria-hidden /> Technical setup
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricChip label="Trend" value={asText(technical?.trend) || "-"} className="min-w-full" />
            <MetricChip label="RSI" value={rsiValue != null ? rsiValue.toFixed(0) : "-"} sub="14-day" className="min-w-full" />
            <MetricChip label="MACD" value={asText(technical?.macd_signal) || "-"} className="min-w-full" />
            <MetricChip label="50-day SMA" value={fmtMoney(sma50Value, moneyContext)} className="min-w-full" />
          </div>
        </div>
      ) : null}

      {hasNews ? (
        <div className="space-y-2">
          <div className="al-eyebrow flex items-center gap-1.5">
            <Newspaper className="size-3.5" aria-hidden /> Latest news
          </div>
          <ul className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
            {news.map((source, index) => {
              const title = asText(source.title) || asText(source.domain) || `Source ${index + 1}`;
              const domain = asText(source.domain);
              const href = asText(source.url);
              return (
                <li key={`${title}-${index}`} className="py-2">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start justify-between gap-3 text-sm leading-6 hover:underline"
                    >
                      <span className="min-w-0">
                        <span className="line-clamp-2">{title}</span>
                        {domain ? (
                          <span className="mt-0.5 block text-xs" style={{ color: "var(--al-on-surface-muted)" }}>{domain}</span>
                        ) : null}
                      </span>
                      <ExternalLink className="mt-0.5 size-3.5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
                    </a>
                  ) : (
                    <span className="block text-sm leading-6">
                      {title}
                      {domain ? <span className="mt-0.5 block text-xs" style={{ color: "var(--al-on-surface-muted)" }}>{domain}</span> : null}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function formatReasonList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function evidenceScoreLimiters(evaluation: CardTrustEvaluation): string[] {
  const reasons: string[] = [];
  if (!evaluation.hasCatalyst) reasons.push("missing catalyst");
  if (!evaluation.hasRisk) reasons.push("missing risk");
  if (evaluation.sourceCount === 0) reasons.push("no article evidence");
  else if (evaluation.sourceDomainCount <= 1 && evaluation.sourceCount > 1) reasons.push("one publisher/feed");
  if (evaluation.validation.failed) reasons.push("failed validation");
  else if (evaluation.validation.total === 0) reasons.push("missing claim checks");
  if (evaluation.stale) reasons.push("stale timestamp");
  return reasons.slice(0, 3);
}

function latestRunBatch(runs: RunSummary[], totalAgents: number): RunSummary[] {
  if (!runs.length) return [];
  const newest = new Date(runs[0].created_at).getTime();
  if (Number.isNaN(newest)) return runs.slice(0, Math.max(1, totalAgents));
  const windowMs = 10 * 60 * 1000;
  return runs
    .filter((run) => {
      const ts = new Date(run.created_at).getTime();
      return !Number.isNaN(ts) && newest - ts <= windowMs;
    })
    .slice(0, Math.max(1, totalAgents));
}

function recommendationLabel(signal: ConsensusSignal): string {
  if (signal === "BULLISH") return "Constructive bias";
  if (signal === "BEARISH") return "Defensive bias";
  if (signal === "NEUTRAL") return "Stand aside";
  return "No directional call";
}

function decisionStatusLabel(trust: ReturnType<typeof buildTickerTrustSummary>): string {
  if (trust.recommendationAllowed) return recommendationLabel(trust.posture);
  if (trust.posture === "MIXED") return "Research mode: analyst split";
  if (trust.posture === "NONE") return "Awaiting analyst board";
  if (trust.state === "stale") return "Refresh before relying";
  if (trust.state === "insufficient_evidence") return "Evidence not strong enough";
  return "Watchlist only";
}

export interface BoardTrustBadge {
  label: string;
  variant: PillVariant;
  usableCount: number;
  thinCount: number;
}

export function resolveBoardTrustBadge(
  trust: ReturnType<typeof buildTickerTrustSummary>,
  cards: SignalCard[],
): BoardTrustBadge {
  let usableCount = 0;
  let thinCount = 0;

  for (const card of cards) {
    const evaluation = evaluateSignalCard(card);
    const isGrounded =
      evaluation.hasSummary &&
      evaluation.hasCatalyst &&
      evaluation.hasRisk &&
      evaluation.sourceCount > 0 &&
      !evaluation.validation.failed;
    if (isGrounded) usableCount += 1;
    else thinCount += 1;
  }

  if (trust.state === "insufficient_evidence" && usableCount > 0 && thinCount > 0) {
    return {
      label: `${thinCount} partial-evidence desk${thinCount === 1 ? "" : "s"}`,
      variant: "amber",
      usableCount,
      thinCount,
    };
  }

  return {
    label: trust.stateLabel,
    variant: TRUST_VARIANT[trust.state],
    usableCount,
    thinCount,
  };
}

function unlockActions(trust: ReturnType<typeof buildTickerTrustSummary>): string[] {
  const actions = trust.checks
    .filter((check) => !check.passed)
    .map((check) => {
      if (check.label === "Analyst agreement") return "Align specialist lane stances.";
      if (check.label === "Coverage") return "Run all specialist analyst lanes.";
      if (check.label === "Evidence completeness") return "Add thesis, catalyst, risk & sources.";
      if (check.label === "Freshness") return "Refresh stale market data.";
      if (check.label === "Validation") return "Attach verified claim checks.";
      return check.detail;
    });

  return actions.length ? actions.slice(0, 3) : ["Gate open — verify sources first."];
}

function DecisionDeskLoading() {
  return (
    <section className="rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] md:p-6">
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-20 w-full" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-20 rounded-xl" />)}
          </div>
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </section>
  );
}

function TrustChecklist({
  checks,
}: {
  checks: Array<{ label: string; passed: boolean; detail: string }>;
}) {
  return (
    <section className="rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Trust checklist</div>
          <h2 className="mt-1 text-lg">Decision quality</h2>
        </div>
        <ShieldCheck className="size-5" aria-hidden style={{ color: "var(--al-gold)" }} />
      </div>
      <div className="mt-4 space-y-3">
        {checks.map((check) => {
          const Icon = check.passed ? CheckCircle2 : AlertCircle;
          return (
            <div
              key={check.label}
              className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[24px_150px_1fr] sm:items-start"
              style={{ borderColor: "var(--al-outline)" }}
            >
              <Icon className={cn("mt-0.5 size-4", check.passed ? "text-emerald-500" : "text-amber-500")} aria-hidden />
              <div className="text-sm font-semibold">{check.label}</div>
              <div className="text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
                {check.detail}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function LatestRunNotice({
  runs,
  totalAgents,
}: {
  runs: RunSummary[];
  totalAgents: number;
}) {
  const batch = latestRunBatch(runs, totalAgents);
  if (!batch.length) return null;

  const failed = batch.filter((run) => run.error || run.status === "failed");
  if (!failed.length) return null;

  const published = batch.filter((run) => Boolean(run.signal_card_id)).length;
  const primaryIssue = classifyPipelineError(failed[0]?.error);
  const firstRunAt = formatDate(batch[batch.length - 1]?.created_at);

  return (
    <section
      role="status"
      data-testid="ticker-board-latest-run-notice"
      className="min-w-0 max-w-full break-words rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200"
    >
      <div className="flex min-w-0 max-w-full flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 max-w-full">
          <div className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">Latest board attempt</div>
          <h2 className="mt-1 break-words text-base font-semibold">
            {published}/{batch.length} analyst cards published, {failed.length} failed
          </h2>
          <p className="mt-1.5 max-w-3xl break-words text-sm leading-6 text-amber-900 dark:text-amber-200">
            Failed lanes show prior cards (started {firstRunAt}).
          </p>
        </div>
        <Pill variant="amber">not fully refreshed</Pill>
      </div>
      {primaryIssue ? (
        <div
          data-testid="ticker-board-latest-run-issue"
          className="mt-3 min-w-0 max-w-full break-words rounded-xl border border-amber-300 bg-white p-3 text-sm leading-6 text-amber-900 dark:border-amber-700 dark:bg-[#1b1508] dark:text-amber-200"
        >
          <span className="font-semibold">{primaryIssue.title}: </span>{primaryIssue.detail}
        </div>
      ) : null}
    </section>
  );
}

function ModeSwitch({
  mode,
  setMode,
  recommendationAllowed,
}: {
  mode: DecisionMode;
  setMode: (mode: DecisionMode) => void;
  recommendationAllowed: boolean;
}) {
  return (
    <div className="inline-flex rounded-full border border-border p-1">
      <button
        type="button"
        onClick={() => setMode("support")}
        className={cn(
          "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
          mode === "support" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
        )}
      >
        Decision support
      </button>
      <button
        type="button"
        onClick={() => recommendationAllowed && setMode("recommendation")}
        disabled={!recommendationAllowed}
        className={cn(
          "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
          mode === "recommendation" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
          !recommendationAllowed && "cursor-not-allowed opacity-50"
        )}
      >
        Recommendation
      </button>
    </div>
  );
}

const VERDICT_ACTION_VARIANT: Record<string, PillVariant> = {
  BUY: "green",
  SELL: "red",
  HOLD: "amber",
};

const VERDICT_AGREEMENT_LABEL: Record<string, string> = {
  aligned: "analysts aligned",
  mixed: "mixed views",
  split: "analysts split",
};

function ChiefVerdictPanel({
  ticker,
  totalAgents,
  data,
  isPending,
  error,
  onGenerate,
  showHorizons = true,
}: {
  ticker: string;
  totalAgents: number;
  data?: ChiefVerdictWithOverlay;
  isPending: boolean;
  error: Error | null;
  onGenerate: () => void;
  showHorizons?: boolean;
}) {
  const actionVariant = data ? VERDICT_ACTION_VARIANT[data.action] ?? "gray" : "gray";

  return (
    <section className="overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)] md:p-6" style={{ borderColor: "var(--al-gold)" }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--al-gold)] bg-[var(--al-gold-container)] text-[var(--al-gold)]">
            <Gavel className="size-5" aria-hidden />
          </span>
          <div>
            <div className="al-eyebrow">Chief Strategist</div>
            <h2 className="mt-0.5 text-xl">House verdict on {ticker}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              One decisive call that weighs every analyst lens against the others.
            </p>
          </div>
        </div>
        <Button
          onClick={onGenerate}
          disabled={isPending}
          className="shrink-0"
        >
          {isPending ? "Deliberating…" : data ? "Re-run verdict" : "Generate verdict"}
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          data-testid="chief-verdict-error"
          className="mt-4 min-w-0 max-w-full break-words rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-900 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200"
        >
          {error.message || "Could not generate verdict — run the board first."}
        </div>
      ) : null}

      {data ? (
        <div className="mt-5 space-y-4">
          {showHorizons ? (
            <HorizonCard horizons={data.horizons} title="House call by horizon" ticker={ticker} />
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Pill variant={actionVariant} className="text-sm">{data.action}</Pill>
            <Pill variant="gray">conviction {data.conviction}/5</Pill>
            <Pill variant="gray">{VERDICT_AGREEMENT_LABEL[data.agreement] ?? data.agreement}</Pill>
            <Pill variant="gray">{data.analysts.length}/{totalAgents} analysts</Pill>
            <RiskOverlayGatePill overlay={data.risk_overlay} />
            {!showHorizons && hasHorizonCall(data.horizons) ? (
              <HorizonBadges horizons={data.horizons} />
            ) : null}
          </div>
          <p
            className="flex items-start gap-1.5 text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>
              Research signal, <span className="font-semibold">not financial advice</span>. This is an
              AI synthesis of public data and can be wrong. Do your own research before trading.
            </span>
          </p>
          {data.deciding_reason ? (
            <div className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
              <div className="al-eyebrow">Deciding reason</div>
              <p className="mt-1 text-sm font-semibold leading-6">
                {stripInlineMarkupAndSourceTags(data.deciding_reason)}
              </p>
            </div>
          ) : null}
          {data.summary ? (
            <p className="text-sm leading-6" style={{ color: "var(--al-on-surface)" }}>
              {stripInlineMarkupAndSourceTags(data.summary)}
            </p>
          ) : null}
          {data.risk_assessment ? (
            <div className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)", background: "var(--al-surface-2)" }}>
              <div className="al-eyebrow">Probability-weighted risk</div>
              <p className="mt-1 text-sm leading-6" style={{ color: "var(--al-on-surface)" }}>
                {stripInlineMarkupAndSourceTags(data.risk_assessment)}
              </p>
            </div>
          ) : null}
          {data.dissent ? (
            <p className="text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              <span className="font-semibold text-foreground">Strongest dissent: </span>
              {stripInlineMarkupAndSourceTags(data.dissent)}
            </p>
          ) : null}
        </div>
      ) : !error ? (
        <p className="mt-4 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          Generate a single BUY / SELL / HOLD call with a conviction and the one factor that tipped the decision. Uses the
          latest published card from each analyst, so run the board first.
        </p>
      ) : null}
    </section>
  );
}

function averageStatedConviction(cards: SignalCard[]): number | null {
  const values = cards
    .filter(
      (card) =>
        card.conviction_stated !== false &&
        typeof card.conviction === "number" &&
        Number.isFinite(card.conviction)
    )
    .map((card) => card.conviction as number);
  if (!values.length) return null;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));
}

function DeskExportToolbar({ input }: { input: DeskTearSheetInput }) {
  const [copiedTicker, setCopiedTicker] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const copiedBrief = copiedTicker === input.ticker;
  const filename = deskTearSheetFilename(input.ticker);

  useEffect(
    () => () => {
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  async function handleCopyDeskBrief() {
    const markdown = buildDeskTearSheetMarkdown(input);
    const copied = await copyTextToClipboard(markdown);
    if (copied) {
      setCopiedTicker(input.ticker);
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTicker(null);
        copyTimerRef.current = null;
      }, 2000);
    }
  }

  function handleDownloadDeskBrief() {
    const markdown = buildDeskTearSheetMarkdown(input);
    downloadMarkdownFile(filename, markdown);
  }

  function handlePrintDeskBrief() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  return (
    <div
      role="group"
      aria-label="Export decision desk brief"
      className="al-print-hide flex min-w-0 flex-wrap items-center gap-1.5 print:hidden"
    >
      <button
        type="button"
        onClick={handleCopyDeskBrief}
        title="Copy full Decision Desk Markdown brief"
        className={
          copiedBrief
            ? "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 px-2.5 py-1 text-xs font-semibold transition-[border-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-bullish)] dark:border-emerald-800"
            : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-[border-color,box-shadow,transform] duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
        }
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
          <Check className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <Copy className="size-3.5 shrink-0" aria-hidden />
        )}
        <span>{copiedBrief ? "Copied brief" : "Copy Desk Brief"}</span>
      </button>

      <button
        type="button"
        onClick={handleDownloadDeskBrief}
        title={`Download ${filename}`}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-[border-color,box-shadow,transform] duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
      >
        <Download className="size-3.5 shrink-0" aria-hidden />
        <span>Download .md</span>
      </button>

      <button
        type="button"
        onClick={handlePrintDeskBrief}
        title="Print or save Decision Desk brief as PDF"
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-[border-color,box-shadow,transform] duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
      >
        <Printer className="size-3.5 shrink-0" aria-hidden />
        <span>Print / PDF</span>
      </button>
    </div>
  );
}

function DeskRosterDriftStrip({
  items,
  onJumpToDebate,
}: {
  items: DeskRosterEntry[];
  onJumpToDebate: () => void;
}) {
  if (items.length === 0) return null;
  const shiftedCount = items.filter(
    (item) => item.drift === "upgraded" || item.drift === "downgraded",
  ).length;

  return (
    <div
      data-testid="desk-roster-strip"
      className="min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="al-eyebrow">Desk roster</span>
          {shiftedCount > 0 ? (
            <span
              className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none"
              style={{
                backgroundColor: "var(--al-gold-container)",
                color: "var(--al-gold)",
              }}
            >
              {shiftedCount} {shiftedCount === 1 ? "stance shift" : "stance shifts"}
            </span>
          ) : null}
        </div>
        <span className="text-[11px] text-[var(--al-on-surface-muted)]">
          Jump to debate
        </span>
      </div>

      <div
        role="group"
        aria-label="Specialist desk roster and stance drift"
        className="flex min-w-0 flex-wrap items-center gap-1.5"
      >
        {items.map((item) => {
          const dotColor = rosterStanceDotColor(item.signal);
          const textColor = rosterStanceTextColor(item.signal);
          const tooltip = formatDeskTooltip(item);

          return (
            <button
              key={item.agentId}
              type="button"
              onClick={onJumpToDebate}
              data-desk={item.label}
              data-signal={item.signal ?? "PENDING"}
              data-drift={item.drift}
              title={tooltip}
              aria-label={tooltip}
              className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs transition-[border-color,box-shadow,transform] duration-150 hover:border-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              <span
                aria-hidden
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  item.signal === "BULLISH" &&
                    "ring-2 ring-emerald-200 dark:ring-emerald-900",
                  item.signal === "BEARISH" &&
                    "ring-2 ring-rose-200 dark:ring-rose-900",
                  item.signal === "NEUTRAL" &&
                    "ring-2 ring-amber-200 dark:ring-amber-900",
                )}
                style={{
                  backgroundColor: dotColor,
                  opacity: item.signal ? 1 : 0.45,
                }}
              />
              <span className="truncate font-semibold text-[var(--al-on-surface)]">
                {item.label}
              </span>
              <span
                className="shrink-0 font-mono text-[11px] font-bold tabular-nums"
                style={{ color: textColor }}
              >
                {item.signal
                  ? item.conviction != null
                    ? `${item.conviction}/5`
                    : "—/5"
                  : "—"}
              </span>
              {item.drift === "upgraded" ? (
                <span
                  className="inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none"
                  style={{
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }}
                >
                  ↑ Upgraded
                </span>
              ) : item.drift === "downgraded" ? (
                <span
                  className="inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none"
                  style={{
                    backgroundColor: "var(--al-red-bg)",
                    color: "var(--al-red-fg)",
                  }}
                >
                  ↓ Downgraded
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const DESK_QUICK_JUMP_ITEMS = [
  { id: "factor-angle-matrix", label: "6-Angle Matrix" },
  { id: "trade-discipline-planner", label: "Trade Plan & Sizer" },
  { id: "research-dossier-panel", label: "Full Tear-Sheet Dossier" },
  { id: "specialist-debate-matrix", label: "4-Desk Debate" },
] as const;

export function DeskQuickJumpBar({ ticker }: { ticker: string }) {
  const [activeTargetId, setActiveTargetId] = useState<string | null>(null);

  function handleJump(targetId: string) {
    setActiveTargetId(targetId);
    if (typeof document === "undefined") return;
    const target = document.getElementById(targetId);
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <nav
      data-testid="desk-quick-jump"
      aria-label={`Quick jump sections for ${ticker}`}
      className="al-print-hide al-no-scrollbar flex items-center gap-2 overflow-x-auto whitespace-nowrap rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2 shadow-[var(--al-shadow-premium)] print:hidden"
    >
      <span
        className="al-eyebrow shrink-0 pr-1"
        style={{ color: "var(--al-gold)" }}
      >
        Jump to
      </span>
      <div className="flex items-center gap-1.5">
        {DESK_QUICK_JUMP_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-active={activeTargetId === item.id}
            onClick={() => handleJump(item.id)}
            className="al-chip-btn shrink-0 whitespace-nowrap py-1 text-xs"
          >
            {item.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

function DecisionHero({
  ticker,
  displayName,
  spotPrice,
  mode,
  setMode,
  trust,
  liveCards,
  totalAgents,
  deskRoster,
  catalystPill,
  move1dPill,
  exportInput,
  onOpenBuyCheck,
  onRefreshNow,
  onJumpToTradePlan,
  onJumpToDebate,
  isLaunching = false,
  canRefresh = true,
}: {
  ticker: string;
  displayName?: string | null;
  spotPrice?: number | null;
  mode: DecisionMode;
  setMode: (mode: DecisionMode) => void;
  trust: ReturnType<typeof buildTickerTrustSummary>;
  liveCards: SignalCard[];
  totalAgents: number;
  deskRoster?: DeskRosterEntry[];
  catalystPill?: TickerHeroCatalystPill | null;
  move1dPill?: TickerHeroMove1dPill | null;
  exportInput?: DeskTearSheetInput | null;
  onOpenBuyCheck?: () => void;
  onRefreshNow?: () => void;
  onJumpToTradePlan?: () => void;
  onJumpToDebate?: () => void;
  isLaunching?: boolean;
  canRefresh?: boolean;
}) {
  const recommendationOpen = trust.recommendationAllowed;
  const bilingualName = HKEX_BILINGUAL_NAMES[normalizeTicker(ticker)] ?? null;
  const freshnessStale = trust.checks.some(
    (check) => check.label === "Freshness" && !check.passed,
  );
  const showInlineRefresh =
    Boolean(onRefreshNow) &&
    (trust.state !== "actionable" || !recommendationOpen || freshnessStale);
  const summary = stripInlineMarkupAndSourceTags(firstMeaningful(liveCards, (card) => card.one_line)) || null;
  const catalyst = stripInlineMarkupAndSourceTags(firstMeaningful(liveCards, (card) => card.key_catalyst)) || null;
  const risk = stripInlineMarkupAndSourceTags(firstMeaningful(liveCards, (card) => card.key_risk)) || null;
  const actions = unlockActions(trust);
  const decisionStatus = decisionStatusLabel(trust);
  const trustBadge = resolveBoardTrustBadge(trust, liveCards);
  const avgConviction = averageStatedConviction(liveCards);

  return (
    <section className="al-print-block overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]">
      {liveCards.length > 0 && exportInput ? (
        <div
          className="al-print-hide flex min-w-0 flex-wrap items-center justify-between gap-2 border-b bg-[var(--al-surface-elevated)] px-5 py-2.5 md:px-6 print:hidden"
          style={{
            borderColor: "var(--al-outline)",
          }}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <FileText
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden
            />
            <span className="al-eyebrow">Executive Tear Sheet</span>
            <span
              className="hidden text-xs sm:inline"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              · {liveCards.length} {liveCards.length === 1 ? "desk" : "desks"} ready
            </span>
          </div>
          <DeskExportToolbar input={exportInput} />
        </div>
      ) : null}
      <div className="grid gap-0 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0 space-y-5 p-5 md:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="al-eyebrow">Decision read</div>
              <div className="mt-1 flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <TickerLogo
                    ticker={ticker}
                    name={displayName ?? undefined}
                    size="md"
                    decorative
                  />
                  <h1 className="text-3xl md:text-4xl">{ticker}</h1>
                </div>
                {bilingualName ? (
                  <span
                    data-testid="decision-hero-bilingual-name"
                    className="min-w-0 truncate text-sm font-medium md:text-base"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {bilingualName}
                  </span>
                ) : null}
                <Pill variant={trustBadge.variant}>{trustBadge.label}</Pill>
                <Pill variant={POSTURE_VARIANT[trust.posture]}>
                  <PostureGlyph signal={trust.posture} className="size-3" />
                  {consensusLabel(trust.posture)}
                </Pill>
                {catalystPill ? (
                  <button
                    type="button"
                    data-testid="ticker-hero-catalyst-pill"
                    data-catalyst-kind={catalystPill.kind}
                    data-catalyst-tone={catalystPill.tone}
                    title="Jump to Trade Plan & Event-Risk Guard"
                    onClick={onJumpToTradePlan ?? scrollToTradeDisciplinePlanner}
                    className={cn(
                      "inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      catalystPill.tone === "imminent"
                        ? "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100 dark:bg-[#241d0c] dark:text-amber-200 dark:border-amber-700 dark:hover:bg-[#322810]"
                        : catalystPill.tone === "dividend"
                          ? "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    <Calendar
                      className="size-3 shrink-0"
                      style={
                        catalystPill.tone === "dividend"
                          ? { color: "var(--al-gold)" }
                          : undefined
                      }
                      aria-hidden="true"
                    />
                    <span className="truncate">{catalystPill.label}</span>
                  </button>
                ) : null}
                {move1dPill ? (
                  <span
                    data-testid="ticker-hero-move-1d-pill"
                    data-move-tone={move1dPill.tone}
                    data-gap={move1dPill.isGap ? "true" : "false"}
                    title={move1dPill.title}
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums",
                      move1dPill.tone === "gap"
                        ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200"
                        : move1dPill.tone === "up"
                          ? "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-green-fg)]"
                          : move1dPill.tone === "down"
                            ? "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-red-fg)]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                    )}
                    style={
                      move1dPill.tone === "up"
                        ? { color: "var(--al-green-fg)" }
                        : move1dPill.tone === "down"
                          ? { color: "var(--al-red-fg)" }
                          : move1dPill.tone === "flat"
                            ? { color: "var(--al-on-surface-muted)" }
                            : undefined
                    }
                  >
                    {move1dPill.label}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 max-w-xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
                {trust.reasons[0]
                  ? `${decisionStatus.trim()}. ${trust.reasons[0]}`
                  : `${decisionStatus.trim()}.`}
              </p>
            </div>
            <SignalCompassGauge
              signal={trust.posture}
              conviction={avgConviction}
              confidencePct={trust.evidenceScore}
              label={
                trust.posture === "MIXED" || trust.posture === "NONE"
                  ? consensusLabel(trust.posture)
                  : undefined
              }
              className="shrink-0 self-start sm:self-center"
            />
          </div>

          <div
            className="rounded-xl border border-l-[3px] bg-[#fef9eb] px-4 py-3 dark:bg-[#241d0c]"
            style={{
              borderColor: "var(--al-outline)",
              borderLeftColor: "var(--al-gold)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="al-eyebrow" style={{ color: "var(--al-gold)" }}>
                What changed
              </span>
            </div>
            <p
              className={cn(
                "mt-1.5 text-sm leading-6 md:text-[15px]",
                summary ? "font-semibold" : "italic"
              )}
              style={{ color: summary ? "var(--al-on-surface)" : "var(--al-on-surface-muted)" }}
            >
              {summary ?? "Run the board to create an investor-readable market read."}
            </p>
          </div>

          <CatalystRiskBalance
            catalyst={catalyst}
            risk={risk}
            catalystFallback="No verified catalyst yet."
            riskFallback="No invalidation risk attached yet."
          />

          {liveCards.length > 0 && deskRoster && deskRoster.length > 0 ? (
            <DeskRosterDriftStrip
              items={deskRoster}
              onJumpToDebate={onJumpToDebate ?? scrollToDebateMatrix}
            />
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricChip label="Analyst agreement" value={`${trust.analystAgreement.agreeing}/${totalAgents}`} sub={trust.analystAgreement.detail} />
            <MetricChip label="Evidence quality" value={trust.evidenceQuality} sub={`${trust.evidenceScore}% trust score`} />
            <MetricChip label="Coverage" value={`${liveCards.length}/${totalAgents}`} sub="analyst lanes" />
            <MetricChip label="Freshness" value={formatAge(trust.latestAgeHours)} sub={trust.latestCard ? formatDate(trust.latestCard.created_at) : "No card yet"} />
          </div>
        </div>

        <div className="min-w-0 border-t p-5 md:p-6 lg:border-l lg:border-t-0" style={{ borderColor: "var(--al-outline)" }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="al-eyebrow">Next action</div>
              <h2 className="mt-1 text-lg">{mode === "recommendation" && recommendationOpen ? "Recommendation" : decisionStatus}</h2>
            </div>
            <ModeSwitch mode={mode} setMode={setMode} recommendationAllowed={recommendationOpen} />
          </div>

          <div
            className={cn(
              "mt-5 rounded-xl border p-4",
              recommendationOpen
                ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]"
                : "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-[#241d0c]",
            )}
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              {recommendationOpen ? (
                <Unlock className="size-4 text-emerald-500" aria-hidden />
              ) : (
                <Lock className="size-4 text-amber-500" aria-hidden />
              )}
              {recommendationOpen ? "Recommendation unlocked" : "Recommendation locked"}
            </div>
            <p className="mt-2 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              {recommendationOpen
                ? `Posture: ${recommendationLabel(trust.posture)}. Review on new data.`
                : "Locked until all readiness gates pass."}
            </p>
            {showInlineRefresh || onOpenBuyCheck || normalizeTicker(ticker).length > 0 ? (
              <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
                {onOpenBuyCheck ? (
                  <button
                    type="button"
                    data-testid="ticker-buy-check-btn"
                    onClick={onOpenBuyCheck}
                    title={`Run 5-point anti-FOMO buy reality check on ${ticker}`}
                    className="al-chip-btn al-print-hide max-w-full px-3 py-1.5 text-xs font-semibold print:hidden"
                    style={{
                      borderColor: "var(--al-gold)",
                      backgroundColor: "var(--al-surface-card)",
                      color: "var(--al-on-surface)",
                    }}
                  >
                    <ShieldCheck
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden
                    />
                    <span className="truncate">Should I Buy Now?</span>
                  </button>
                ) : null}
                {normalizeTicker(ticker).length > 0 ? (
                  <QuickPortfolioBadge
                    ticker={ticker}
                    spotPrice={spotPrice}
                    displayName={displayName}
                  />
                ) : null}
                {showInlineRefresh ? (
                  <button
                    type="button"
                    data-testid="decision-hero-inline-refresh"
                    onClick={onRefreshNow}
                    disabled={isLaunching || !canRefresh}
                    className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810] al-print-hide print:hidden disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  >
                    <RefreshCw
                      className={cn("size-3.5 shrink-0", isLaunching && "animate-spin")}
                      aria-hidden
                    />
                    <span className="truncate">
                      {isLaunching ? `Refreshing ${ticker}…` : `Refresh ${ticker} Now →`}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="mt-4 space-y-2">
            <div className="al-eyebrow">Recommendation gate</div>
            <ReadinessGateStrip
              items={trust.checks.map((c, i) => ({
                id: `check-${i}`,
                label: c.label,
                passed: c.passed,
                detail: c.detail,
              }))}
            />
          </div>

          <div className="mt-4 space-y-2">
            <div className="al-eyebrow">Unlock path</div>
            {actions.map((action) => (
              <div key={action} className="flex gap-2 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
                {recommendationOpen ? (
                  <CheckCircle2 className="mt-1 size-3.5 shrink-0 text-emerald-500" aria-hidden />
                ) : (
                  <AlertCircle className="mt-1 size-3.5 shrink-0 text-amber-500" aria-hidden />
                )}
                <span>{action}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function DecisionBrief({
  cards,
  mode,
  trust,
}: {
  cards: SignalCard[];
  mode: DecisionMode;
  trust: ReturnType<typeof buildTickerTrustSummary>;
}) {
  const latest = trust.latestCard;
  const catalyst = stripInlineMarkupAndSourceTags(firstMeaningful(cards, (card) => card.key_catalyst)) || null;
  const risk = stripInlineMarkupAndSourceTags(firstMeaningful(cards, (card) => card.key_risk)) || null;
  const summary = stripInlineMarkupAndSourceTags(firstMeaningful(cards, (card) => card.one_line)) || null;
  const domains = sourceDomains(cards);
  const seenBriefRipples = new Set<string>();
  const ripple = (latest?.supply_chain_impact ?? [])
    .map((impact) => normalizeSupplyChainRipple(impact))
    .filter((impact) => {
      if (!impact.ticker || isNoisySupplyChainEntity(impact.ticker)) return false;
      const key = `${impact.ticker.toUpperCase()}|${impact.direction}`;
      if (seenBriefRipples.has(key)) return false;
      seenBriefRipples.add(key);
      return true;
    })
    .slice(0, 4);
  const trustBadge = resolveBoardTrustBadge(trust, cards);
  const headline = mode === "recommendation" && trust.recommendationAllowed
    ? recommendationLabel(trust.posture)
    : trustBadge.label;

  return (
    <section className="space-y-5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="al-eyebrow">Decision brief</div>
          <h2 className="mt-1 text-xl">{headline}</h2>
        </div>
        <Pill variant={mode === "recommendation" && trust.recommendationAllowed ? "green" : trustBadge.variant}>
          {mode === "recommendation" ? "recommendation mode" : "support mode"}
        </Pill>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
          <div className="al-eyebrow">What changed</div>
          <p className="mt-2 text-sm leading-6">{summary ?? "No investor-readable thesis has been published yet."}</p>
        </div>
        <div className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
          <div className="al-eyebrow">Primary catalyst</div>
          <p className="mt-2 text-sm leading-6">{catalyst ?? "Catalyst is not strong enough to present as evidence."}</p>
        </div>
        <div className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
          <div className="al-eyebrow">Invalidation risk</div>
          <p className="mt-2 text-sm leading-6">{risk ?? "Risk is missing, so the signal should not be treated as actionable."}</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
          <div className="al-eyebrow">Supply-chain ripple</div>
          {ripple.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {ripple.map((impact) => (
                <Pill key={`${latest?.id ?? latest?.run_id}-${impact.ticker}-${impact.direction}`} variant="gray">
                  {SUPPLY_CHAIN_DIRECTION_GLYPH[impact.direction]} {impact.ticker}
                </Pill>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              No verified ripple effect attached to the latest card.
            </p>
          )}
        </div>
        <div className="rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
          <div className="al-eyebrow">Source coverage</div>
          {domains.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {domains.map((domain) => <Pill key={domain} variant="gold">{domain}</Pill>)}
            </div>
          ) : (
            <p className="mt-2 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              No source domains attached yet.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

const SUPPLY_CHAIN_DIRECTION_GLYPH: Record<SupplyChainRippleDirection, string> = {
  positive: "▲",
  negative: "▼",
  neutral: "◆",
};

function isNoisySupplyChainEntity(ticker: string | null | undefined): boolean {
  const sym = ticker?.trim().toUpperCase() ?? "";
  if (!sym) return true;
  if (NOISY_SUPPLY_CHAIN_ENTITIES.has(sym)) return true;
  if (sym.includes(".") && NOISY_SUPPLY_CHAIN_ENTITIES.has(sym.replace(/\./g, ""))) {
    return true;
  }
  return false;
}

function SecondOrderTakeaway({ impacts }: { impacts?: SupplyChainImpact[] | null }) {
  const seen = new Set<string>();
  const items = (impacts ?? [])
    .map((impact) => normalizeSupplyChainRipple(impact))
    .filter((impact) => {
      if (!impact.ticker || isNoisySupplyChainEntity(impact.ticker)) return false;
      if (!isMeaningfulText(impact.reason)) return false;
      const key = `${impact.ticker.toUpperCase()}|${impact.direction}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 2);
  if (!items.length) return null;
  return (
    <div className="mt-4 rounded-xl border p-3" style={{ borderColor: "var(--al-outline)" }}>
      <div className="al-eyebrow">Second-order read</div>
      <ul className="mt-2 space-y-1.5">
        {items.map((impact) => (
          <li key={`${impact.ticker}-${impact.direction}`} className="text-xs leading-5">
            <span className="font-semibold">
              {SUPPLY_CHAIN_DIRECTION_GLYPH[impact.direction]} {impact.ticker}
            </span>
            <span style={{ color: "var(--al-on-surface-muted)" }}> — {impact.reason}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const PLACEHOLDER_TRIGGER_RE =
  /^(?:none(?:\s+verified\b.*)?|n\/a|na|tbd|unknown|not\s+(?:specified|available|verified|applicable))$/i;

function sanitizeDeskTriggerText(raw: string | null | undefined): string | null {
  const cleaned = stripInlineMarkupAndSourceTags(raw);
  if (!cleaned) return null;
  if (!isMeaningfulText(cleaned)) return null;
  if (PLACEHOLDER_TRIGGER_RE.test(cleaned.replace(/[.!?]+$/, "").trim())) {
    return null;
  }
  return cleaned;
}

function compactPromptClause(text: string, maxChars = 140): string {
  const normalized = stripTrailingSentencePunctuation(text).replace(/\s+/g, " ").trim();
  if (normalized.length <= maxChars) return normalized;
  return `${normalized.slice(0, maxChars - 1).trimEnd()}…`;
}

function buildDeskCardChallengePrompt({
  analystName,
  signal,
  ticker,
  catalyst,
  invalidation,
}: {
  analystName: string;
  signal: Signal;
  ticker: string;
  catalyst: string | null;
  invalidation: string | null;
}): string {
  const cleanAnalyst = analystName.trim() || "Specialist Analyst";
  if (invalidation) {
    return `Challenge the ${cleanAnalyst}'s ${signal} call on ${ticker} — what could break this setup (invalidation: ${compactPromptClause(invalidation)})?`;
  }
  if (catalyst) {
    return `Challenge the ${cleanAnalyst}'s ${signal} call on ${ticker} — what could break the catalyst (${compactPromptClause(catalyst)})?`;
  }
  return `Challenge the ${cleanAnalyst}'s ${signal} call on ${ticker} — what evidence or risk could break this call?`;
}

export type SpecialistLaneSortMode = "default" | "conviction" | "evidence";

function statedCardConviction(card: SignalCard | undefined): number | null {
  if (!card || card.conviction_stated === false) return null;
  if (typeof card.conviction !== "number" || !Number.isFinite(card.conviction)) {
    return null;
  }
  return card.conviction;
}

function cleanSpecialistCardText(raw: string | null | undefined): string | null {
  const cleaned = stripInlineMarkupAndSourceTags(raw)
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  if (PLACEHOLDER_TRIGGER_RE.test(cleaned.replace(/[.!?]+$/, "").trim())) {
    return null;
  }
  return cleaned;
}

function truncateNoteBudget(
  text: string,
  maxLength: number = TICKER_NOTE_MAX_LENGTH,
): string {
  const singleLine = text.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  if (singleLine.length <= maxLength) return singleLine;
  if (maxLength <= 1) return singleLine.slice(0, maxLength);
  return `${singleLine.slice(0, maxLength - 1).trimEnd()}…`;
}

export function sortSpecialistAgentLanes<A extends { id: number; name: string }>(
  agents: readonly A[],
  byAgent: ReadonlyMap<number, SignalCard>,
  sortBy: SpecialistLaneSortMode = "default",
): A[] {
  if (agents.length <= 1 || sortBy === "default") {
    return [...agents];
  }

  const decorated = agents.map((agent, index) => {
    const card = byAgent.get(agent.id);
    const conviction = statedCardConviction(card);
    const evidencePct = card ? evaluateSignalCard(card).confidencePct : null;
    return { agent, index, card, conviction, evidencePct };
  });

  decorated.sort((a, b) => {
    if (sortBy === "conviction") {
      const aRank = a.conviction != null ? 0 : a.card ? 1 : 2;
      const bRank = b.conviction != null ? 0 : b.card ? 1 : 2;
      if (aRank !== bRank) return aRank - bRank;
      if (
        a.conviction != null &&
        b.conviction != null &&
        a.conviction !== b.conviction
      ) {
        return b.conviction - a.conviction;
      }
      return a.index - b.index;
    }

    const aHasEvidence =
      typeof a.evidencePct === "number" && Number.isFinite(a.evidencePct);
    const bHasEvidence =
      typeof b.evidencePct === "number" && Number.isFinite(b.evidencePct);
    const aRank = aHasEvidence ? 0 : a.card ? 1 : 2;
    const bRank = bHasEvidence ? 0 : b.card ? 1 : 2;
    if (aRank !== bRank) return aRank - bRank;
    if (aHasEvidence && bHasEvidence && a.evidencePct !== b.evidencePct) {
      return (b.evidencePct as number) - (a.evidencePct as number);
    }
    return a.index - b.index;
  });

  return decorated.map((item) => item.agent);
}

export function buildSpecialistCardMarkdown(input: {
  ticker: string;
  analystName: string;
  card: SignalCard;
  evidencePct: number | null;
}): string {
  const ticker =
    normalizeTicker(input.ticker) ||
    normalizeTicker(input.card.ticker ?? "") ||
    "TICKER";
  const analystName =
    stripInlineMarkupAndSourceTags(input.analystName).replace(/\s+/g, " ").trim() ||
    "Specialist Analyst";
  const signal =
    (input.card.signal ?? "NEUTRAL").toString().trim().toUpperCase() || "NEUTRAL";
  const conviction = statedCardConviction(input.card);
  const evidencePct =
    typeof input.evidencePct === "number" && Number.isFinite(input.evidencePct)
      ? Math.max(0, Math.min(100, Math.round(input.evidencePct)))
      : null;

  const metaParts: string[] = [signal];
  if (conviction != null) {
    metaParts.push(`${conviction}/5`);
  }
  if (evidencePct != null) {
    metaParts.push(`${evidencePct}% evidence`);
  }

  const lines: string[] = [
    `# ${ticker} · ${analystName} (${metaParts.join(" · ")})`,
  ];

  const cleanThesis = cleanSpecialistCardText(input.card.one_line);
  if (cleanThesis) {
    lines.push("", cleanThesis);
  }

  const cleanCatalyst = sanitizeDeskTriggerText(input.card.key_catalyst);
  const cleanInvalidation = sanitizeDeskTriggerText(input.card.key_risk);
  const bullets: string[] = [];
  if (cleanCatalyst) {
    bullets.push(`- Catalyst: ${cleanCatalyst}`);
  }
  if (cleanInvalidation) {
    bullets.push(`- Invalidation: ${cleanInvalidation}`);
  }
  if (bullets.length > 0) {
    lines.push("", ...bullets);
  }

  lines.push("", `Card #${input.card.id}`);
  return lines.join("\n");
}

export function buildSpecialistCardNoteText(input: {
  analystName: string;
  card: SignalCard;
  evidencePct: number | null;
}): string {
  const analystName =
    stripInlineMarkupAndSourceTags(input.analystName).replace(/\s+/g, " ").trim() ||
    "Specialist";
  const signal =
    (input.card.signal ?? "NEUTRAL").toString().trim().toUpperCase() || "NEUTRAL";
  const conviction = statedCardConviction(input.card);
  const evidencePct =
    typeof input.evidencePct === "number" && Number.isFinite(input.evidencePct)
      ? Math.max(0, Math.min(100, Math.round(input.evidencePct)))
      : null;

  const metrics: string[] = [];
  if (conviction != null) {
    metrics.push(`${conviction}/5`);
  }
  if (evidencePct != null) {
    metrics.push(`${evidencePct}%`);
  }

  const prefix =
    metrics.length > 0
      ? `[Desk · ${analystName}] ${signal} (${metrics.join(", ")})`
      : `[Desk · ${analystName}] ${signal}`;

  const body =
    cleanSpecialistCardText(input.card.one_line) ??
    sanitizeDeskTriggerText(input.card.key_catalyst) ??
    sanitizeDeskTriggerText(input.card.key_risk);

  const raw = body ? `${prefix}: ${body}` : prefix;
  return truncateNoteBudget(raw, TICKER_NOTE_MAX_LENGTH);
}

function AgentLane({
  agent,
  card,
  latestRun,
  ticker,
  loading,
  enabled,
  onToggleEnabled,
}: {
  agent: AgentSummary;
  card?: SignalCard;
  latestRun?: RunSummary;
  ticker: string;
  loading: boolean;
  enabled: boolean;
  onToggleEnabled: () => void;
}) {
  const [copiedCardId, setCopiedCardId] = useState<number | null>(null);
  const [savedNoteCardId, setSavedNoteCardId] = useState<number | null>(null);
  const mountedRef = useRef(true);
  const activeCardIdRef = useRef<number | null>(card?.id ?? null);
  const copyTimerRef = useRef<number | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeCardIdRef.current = card?.id ?? null;
  }, [card?.id]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current != null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  if (loading) return <Skeleton className="h-80 rounded-lg" />;

  const latestRunFailed = Boolean(latestRun?.error) || latestRun?.status === "failed";
  const latestRunPending = latestRun?.status === "pending" || latestRun?.status === "running";

  const toggle = (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`${enabled ? "Disable" : "Enable"} ${agent.name} for the next board run`}
      title={enabled ? "Analyst on — click to skip on next run" : "Analyst off — click to include"}
      onClick={onToggleEnabled}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
        enabled ? "bg-[var(--al-gold)]" : "bg-muted"
      )}
    >
      <span
        className={cn(
          "inline-block size-4 transform rounded-full bg-white shadow transition-transform",
          enabled ? "translate-x-4" : "translate-x-0.5"
        )}
      />
    </button>
  );

  if (!card) {
    return (
      <article
        data-testid={`desk-lane-card-${agent.id}`}
        data-agent-name={agent.name}
        className={cn("flex min-h-[190px] min-w-0 flex-col rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)]", !enabled && "opacity-55")}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="al-section-title text-base">{agent.name}</div>
            <p className="mt-1 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
              {agent.description ?? "Specialist analyst."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Pill variant={latestRunFailed ? "red" : latestRunPending ? "gold" : "gray"}>
              {latestRunFailed ? "latest run failed" : latestRunPending ? "running" : "no card"}
            </Pill>
            {toggle}
          </div>
        </div>
        <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
          <div className="space-y-2">
            <p className="text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              {latestRunFailed
                ? `Latest ${ticker} run failed before publishing.`
                : `No ${ticker} card published yet.`}
            </p>
            {latestRun?.error ? (
              <div
                role="alert"
                data-testid={`desk-lane-error-${agent.id}`}
                className="min-w-0 max-w-full break-words rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs leading-5 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
              >
                {classifyPipelineError(latestRun.error)?.detail ?? latestRun.error}
              </div>
            ) : null}
          </div>
          <Link href="/agents" className="inline-flex items-center gap-1 text-sm font-semibold hover:underline" style={{ color: "var(--al-gold)" }}>
            View agent <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </article>
    );
  }

  const evaluation = evaluateSignalCard(card);
  const evidenceLabel = evaluation.stale ? "stale" : `${evaluation.evidenceQuality} evidence`;
  const showingPreviousCard = latestRunFailed && isRunNewerThanCard(latestRun, card);
  const limiters = evidenceScoreLimiters(evaluation);
  const cleanCatalyst = sanitizeDeskTriggerText(card.key_catalyst);
  const cleanRisk = sanitizeDeskTriggerText(card.key_risk);
  const targetTicker = card.ticker?.trim() || normalizeTicker(ticker);
  const isCopied = copiedCardId === card.id;
  const isSavedNote = savedNoteCardId === card.id;

  const handleAskDesk = () => {
    if (!targetTicker) return;
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: targetTicker,
      cardId: card.id,
      prompt: buildDeskCardChallengePrompt({
        analystName: agent.name,
        signal: card.signal,
        ticker: targetTicker,
        catalyst: cleanCatalyst,
        invalidation: cleanRisk,
      }),
    };
    openEvidenceChat(detail);
  };

  const handleCopyCard = async () => {
    const requestedCardId = card.id;
    const markdown = buildSpecialistCardMarkdown({
      ticker: targetTicker,
      analystName: agent.name,
      card,
      evidencePct: evaluation.confidencePct,
    });
    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      return;
    }
    if (!copied || !mountedRef.current || activeCardIdRef.current !== requestedCardId) {
      return;
    }
    playDeskSound("complete");
    setCopiedCardId(requestedCardId);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedCardId((current) => (current === requestedCardId ? null : current));
      }
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleSaveNote = () => {
    if (!targetTicker) return;
    const noteText = buildSpecialistCardNoteText({
      analystName: agent.name,
      card,
      evidencePct: evaluation.confidencePct,
    });
    if (!noteText) return;
    const saved = saveTickerNote(targetTicker, noteText);
    if (!saved) return;
    const requestedCardId = card.id;
    playDeskSound("complete");
    setSavedNoteCardId(requestedCardId);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteCardId((current) =>
          current === requestedCardId ? null : current,
        );
      }
      saveNoteTimerRef.current = null;
    }, 2000);
  };

  return (
    <article
      data-testid={`desk-lane-card-${agent.id}`}
      data-agent-name={agent.name}
      className={cn("flex min-h-[210px] min-w-0 flex-col rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)]", !enabled && "opacity-55")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="al-section-title text-base">{agent.name}</div>
          <p className="mt-0.5 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
            {agent.description ?? "Specialist analyst."}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <div className="flex flex-wrap justify-end gap-1.5">
            <Pill variant={SIGNAL_VARIANT[card.signal]}>
              <SignalGlyph signal={card.signal} className="size-3" />
              {card.signal.toLowerCase()}
            </Pill>
            {showingPreviousCard ? <Pill variant="red">older card shown</Pill> : null}
            <Pill variant={evaluation.stale ? "amber" : EVIDENCE_VARIANT[evaluation.evidenceQuality]}>{evidenceLabel}</Pill>
          </div>
          {toggle}
        </div>
      </div>

      {showingPreviousCard ? (
        <div
          role="status"
          data-testid={`desk-lane-stale-notice-${agent.id}`}
          className="mt-3 min-w-0 max-w-full break-words rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs leading-5 text-amber-900 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200"
        >
          Latest run failed — showing card from {formatDate(card.created_at)}.
        </div>
      ) : null}

      <p className="mt-3.5 line-clamp-3 break-words text-sm leading-6">
        {evaluation.hasSummary
          ? stripInlineMarkupAndSourceTags(card.one_line) ||
            "No summary published yet."
          : "No summary published yet."}
      </p>

      {cleanCatalyst || cleanRisk ? (
        <div
          data-testid={`desk-card-triggers-${card.id}`}
          className="mt-3.5 min-w-0 max-w-full divide-y divide-[var(--al-outline)] overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]"
        >
          {cleanCatalyst ? (
            <div className="min-w-0 px-3 py-2">
              <p
                title={cleanCatalyst}
                className="line-clamp-2 break-words text-xs leading-5 text-[var(--al-on-surface)]"
              >
                <span
                  className="text-[10px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: "var(--al-gold)" }}
                >
                  Catalyst
                </span>
                <span
                  aria-hidden="true"
                  className="mx-1.5 text-[var(--al-on-surface-muted)]"
                >
                  ·
                </span>
                <span>{cleanCatalyst}</span>
              </p>
            </div>
          ) : null}
          {cleanRisk ? (
            <div className="min-w-0 px-3 py-2">
              <p
                title={cleanRisk}
                className="line-clamp-2 break-words text-xs leading-5 text-[var(--al-on-surface)]"
              >
                <span
                  className="text-[10px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Invalidation
                </span>
                <span
                  aria-hidden="true"
                  className="mx-1.5 text-[var(--al-on-surface-muted)]"
                >
                  ·
                </span>
                <span>{cleanRisk}</span>
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      <SecondOrderTakeaway impacts={card.supply_chain_impact} />

      <div className="mt-4 flex flex-wrap gap-2">
        <Pill variant="gray">{evaluation.confidencePct == null ? "evidence score -" : `${evaluation.confidencePct}% evidence score`}</Pill>
        <Pill variant={evaluation.validation.failed ? "red" : "gray"}>{evaluation.validation.label}</Pill>
        <Pill variant={evaluation.sourceCount ? "gold" : "amber"}>{evaluation.sourceCount} articles</Pill>
        {evaluation.sourceCount > 0 ? (
          <Pill variant={evaluation.sourceDomainCount > 1 ? "gold" : "amber"}>{evaluation.sourceDomainCount} publishers</Pill>
        ) : null}
      </div>

      {limiters.length ? (
        <div
          role="note"
          data-testid={`desk-lane-limiters-${card.id}`}
          className="mt-3 flex min-w-0 max-w-full items-start gap-2 break-words rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs leading-5 text-amber-900 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">Limited by {formatReasonList(limiters)}.</span>
        </div>
      ) : null}

      <div className="mt-auto space-y-3 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            <Clock className="size-3.5 shrink-0" aria-hidden />
            <span>{formatAge(evaluation.ageHours)} old</span>
          </div>
          <ConvictionPips
            conviction={card.conviction}
            stated={card.conviction_stated}
            signal={card.signal}
            size="sm"
            showLabel
          />
        </div>
        <div
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-2.5"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <span
            className="shrink-0 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Card #{card.id}
          </span>
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-x-2.5 gap-y-1.5">
            <button
              type="button"
              data-testid={`desk-card-copy-${card.id}`}
              data-copied={isCopied ? "true" : "false"}
              onClick={() => void handleCopyCard()}
              title={`Copy ${agent.name} card #${card.id} for ${targetTicker} as Markdown`}
              aria-label={
                isCopied
                  ? "Copied specialist card"
                  : `Copy ${agent.name} card #${card.id} for ${targetTicker} as Markdown`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight",
                "transition-[border-color,color,background-color,transform] duration-150 active:scale-[0.98]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                isCopied
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[var(--al-gold)] dark:bg-[#0f172a]",
              )}
            >
              {isCopied ? (
                <Check className="size-3 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="size-3 shrink-0" aria-hidden="true" />
              )}
              <span>{isCopied ? "Copied" : "Copy Card"}</span>
            </button>
            <button
              type="button"
              data-testid={`desk-card-note-${card.id}`}
              data-saved={isSavedNote ? "true" : "false"}
              onClick={handleSaveNote}
              title={`Save ${agent.name} thesis to private ${targetTicker} note`}
              aria-label={
                isSavedNote
                  ? "Saved specialist note"
                  : `Save ${agent.name} card #${card.id} to ${targetTicker} note`
              }
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight",
                "transition-[border-color,color,background-color,transform] duration-150 active:scale-[0.98]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                isSavedNote
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[var(--al-gold)] dark:bg-[#0f172a]",
              )}
            >
              {isSavedNote ? (
                <Check className="size-3 shrink-0" aria-hidden="true" />
              ) : (
                <NotebookPen className="size-3 shrink-0" aria-hidden="true" />
              )}
              <span>{isSavedNote ? "Saved" : "Save Note"}</span>
            </button>
            <button
              type="button"
              data-testid={`desk-card-ask-${card.id}`}
              onClick={handleAskDesk}
              title={`Challenge ${agent.name} on ${targetTicker} in Evidence Chat`}
              aria-label={`Ask Desk about ${agent.name} ${card.signal.toLowerCase()} card #${card.id} for ${targetTicker}`}
              className={cn(
                "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight print:hidden",
                "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)]",
                "transition-[border-color,color,background-color,transform] duration-150 active:scale-[0.98]",
                "hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)] hover:text-[var(--al-gold)]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              )}
            >
              <MessageSquareText className="size-3 shrink-0" aria-hidden />
              <span>Ask Desk</span>
            </button>
            <Link
              href={`/signals/${card.id}`}
              data-testid={`desk-card-open-${card.id}`}
              className="inline-flex max-w-full shrink-0 items-center gap-1 rounded text-xs font-semibold transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              style={{ color: "var(--al-gold)" }}
            >
              <span>Open Full Card →</span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

interface ActiveRunMeta {
  runId: string;
  agentId?: number | null;
  agentName: string;
  ticker: string;
}

function runStatusVariant(status: RunStatus | "syncing"): PillVariant {
  if (status === "completed") return "green";
  if (status === "failed") return "red";
  if (status === "running") return "gold";
  return "gray";
}

function ProgressPanel({
  runProgress,
  runs,
  activeRuns,
  isSyncing,
  justCompleted = false,
}: {
  runProgress: RunProgress;
  runs: PipelineRun[] | undefined;
  activeRuns: ActiveRunMeta[];
  isSyncing: boolean;
  justCompleted?: boolean;
}) {
  if (runProgress.total === 0) return null;
  const byRunId = new Map((runs ?? []).map((run) => [run.run_id, run] as const));
  const visibleRuns = activeRuns.slice(0, 6);
  const failedIssues = activeRuns
    .map((meta) => byRunId.get(meta.runId))
    .filter((run): run is PipelineRun => Boolean(run?.error))
    .map((run) => classifyPipelineError(run.error))
    .filter((issue): issue is NonNullable<typeof issue> => Boolean(issue));
  const primaryIssue = failedIssues[0];
  const issueCount = Math.max(runProgress.failed, failedIssues.length);

  return (
    <section className={cn("space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] transition-shadow duration-500", justCompleted && "ring-2 ring-emerald-500 dark:ring-emerald-400")}>
      {justCompleted ? (
        <div
          role="status"
          data-testid="progress-panel-complete"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-2 break-words rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-200"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">Analysis complete — results updated</span>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Analysis progress</div>
          <p className="text-sm font-semibold">
            {runProgress.completed + runProgress.failed}/{runProgress.total} analyst runs finished
          </p>
        </div>
        <Pill variant={runProgress.failed > 0 ? "amber" : runProgress.progressPct === 100 ? "green" : "gold"}>
          <Activity className="size-3" aria-hidden />
          {runProgress.progressPct}%
        </Pill>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <MetricChip label="Current node" value={runProgress.currentStageLabel} sub={runProgress.currentStageDetail} className="min-w-full" />
        <MetricChip label="ETA" value={runProgress.etaLabel} sub={runProgress.etaDetail} className="min-w-full" />
        <MetricChip label="Reports ready" value={`${runProgress.reportsReady}/${runProgress.total}`} sub="published signal cards" className="min-w-full" />
        <MetricChip
          label="API cost"
          value={formatBatchSpend(runs ?? []).label}
          sub={isSyncing ? "Refreshing usage" : formatBatchSpend(runs ?? []).detail}
          className="min-w-full"
        />
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-[var(--al-gold)] transition-all duration-500" style={{ width: `${runProgress.progressPct}%` }} />
      </div>

      {primaryIssue ? (
        <div
          role="alert"
          data-testid="progress-panel-error"
          className="flex min-w-0 max-w-full items-start gap-3 break-words rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden />
          <div className="min-w-0 max-w-full">
            <div className="break-words font-semibold">
              {issueCount} analyst {issueCount === 1 ? "run" : "runs"} failed: {primaryIssue.title}
            </div>
            <p className="mt-1 break-words text-xs leading-5 text-rose-800 dark:text-rose-200">{primaryIssue.detail}</p>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="al-eyebrow">Pipeline blueprint</div>
            <p className="text-sm font-semibold">Evidence intake to validated signal card</p>
          </div>
          <span className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            {runProgress.running} running, {runProgress.pending} pending, {runProgress.completed} completed, {runProgress.failed} failed
          </span>
        </div>
        <PipelineTopology states={runProgress.stageStates} compact />
      </div>

      <div className="grid gap-2 lg:grid-cols-2">
        {visibleRuns.map((meta) => {
          const run = byRunId.get(meta.runId);
          const status = run?.error ? "failed" : run?.status ?? "syncing";
          const stage = getPipelineStage(run?.current_node ?? null);
          const issue = classifyPipelineError(run?.error);
          const pct = run ? runProgressPct(run) : 0;
          return (
            <article key={meta.runId} className="rounded-xl border border-border bg-slate-50 p-3 dark:bg-[#0f172a]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{meta.agentName}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                    <span className="font-mono">{meta.ticker}</span>
                    <span>{run ? currentStageLabel(run) : "Syncing status"}</span>
                  </div>
                </div>
                <Pill variant={runStatusVariant(status)}>{status}</Pill>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-[var(--al-gold)] transition-all duration-500" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                <span>{issue?.title ?? stage?.output ?? "Waiting for backend tracker"}</span>
                <span className="font-medium tabular-nums" style={{ color: "var(--al-gold)" }}>
                  {run ? formatLiveSpend(run).label : "Pending"}
                </span>
                <span>{run ? runTimingLabel(run) : "Queued"}</span>
              </div>
            </article>
          );
        })}
      </div>

      {activeRuns.length > visibleRuns.length ? (
        <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
          {activeRuns.length - visibleRuns.length} more analyst runs are tracked in the background.
        </p>
      ) : null}
    </section>
  );
}

interface RunProgress {
  total: number;
  completed: number;
  failed: number;
  running: number;
  pending: number;
  progressPct: number;
  reportsReady: number;
  etaLabel: string;
  etaDetail: string;
  currentStageLabel: string;
  currentStageDetail: string;
  stageStates: TopologyNodeState[];
}

function buildRunProgress(activeRuns: ActiveRunMeta[], runs: PipelineRun[] | undefined): RunProgress {
  if (!activeRuns.length) {
    return {
      total: 0,
      completed: 0,
      failed: 0,
      running: 0,
      pending: 0,
      progressPct: 0,
      reportsReady: 0,
      etaLabel: "-",
      etaDetail: "No active runs",
      currentStageLabel: "Idle",
      currentStageDetail: "No active runs",
      stageStates: PIPELINE_STAGES.map((stage) => ({ node: stage.id as PipelineStageId, status: "pending" })),
    };
  }

  const statusCounts: Record<RunStatus, number> = {
    pending: 0,
    running: 0,
    completed: 0,
    failed: 0,
  };
  const byRunId = new Map((runs ?? []).map((run) => [run.run_id, run] as const));
  const trackedRuns = activeRuns.map((meta) => byRunId.get(meta.runId)).filter((run): run is PipelineRun => Boolean(run));
  let progressTotal = 0;
  let reportsReady = 0;
  const remaining: number[] = [];

  for (const meta of activeRuns) {
    const run = byRunId.get(meta.runId);
    if (!run) {
      statusCounts.pending += 1;
      continue;
    }
    const status = run.error ? "failed" : run.status;
    statusCounts[status] += 1;
    progressTotal += runProgressPct(run);
    if (run.signal_card_id) reportsReady += 1;
    const eta = estimateRemainingSeconds(run);
    if (eta != null && status !== "completed" && status !== "failed") remaining.push(eta);
  }
  const total = activeRuns.length;
  const runningStages = trackedRuns
    .filter((run) => run.status === "running")
    .map((run) => getPipelineStage(run.current_node))
    .filter((stage): stage is NonNullable<typeof stage> => Boolean(stage));
  const activeStage = runningStages[0];
  const done = statusCounts.completed + statusCounts.failed;
  return {
    total,
    completed: statusCounts.completed,
    failed: statusCounts.failed,
    running: statusCounts.running,
    pending: statusCounts.pending,
    progressPct: Math.round(progressTotal / total),
    reportsReady,
    etaLabel: done === total
      ? statusCounts.failed > 0 ? "Stopped" : "Ready"
      : remaining.length
        ? `About ${formatDuration(Math.max(...remaining))}`
        : "Queueing",
    etaDetail: done === total
      ? statusCounts.failed > 0 ? `${statusCounts.failed} failed before publishing` : "all reports packaged"
      : "slowest active analyst",
    currentStageLabel: activeStage?.label ?? (done === total ? "Complete" : statusCounts.pending ? "Queued" : "Syncing"),
    currentStageDetail: activeStage?.description ?? (done === total ? "All analyst lanes finished" : "Waiting for backend node update"),
    stageStates: aggregatePipelineStageStates(trackedRuns),
  };
}

function BoardControlPanel({
  models,
  defaultModelLabel,
  selectedModel,
  onSelectModel,
  isAdmin = false,
  newsCount,
  totalDocs,
  enabledCount,
  totalAgents,
  agentsLoading = false,
}: {
  models: { id: string; label: string; provider: string }[];
  defaultModelLabel: string | null;
  selectedModel: string;
  onSelectModel: (model: string) => void;
  isAdmin?: boolean;
  newsCount: number | null;
  totalDocs: number | null;
  enabledCount: number;
  totalAgents: number;
  agentsLoading?: boolean;
}) {
  const showLiveVectorStats = isAdmin && newsCount != null;

  return (
    <div className="grid gap-4 rounded-xl border border-border bg-slate-50 p-3 dark:bg-[#0f172a] md:grid-cols-3">
      <div className="space-y-2 rounded-xl border-2 border-[var(--al-gold)] bg-[#fef9eb] p-2 dark:bg-[#241d0c]">
        <div className="flex items-center gap-1.5 al-eyebrow" style={{ color: "var(--al-gold)" }}>
          <Cpu className="size-3.5" aria-hidden /> Model (next run)
        </div>
        <select
          value={selectedModel}
          onChange={(event) => onSelectModel(event.target.value)}
          className="h-10 w-full rounded-lg border-2 border-border bg-background px-2 text-sm font-semibold outline-none focus:ring-2 focus:ring-ring"
          aria-label="Model for next run"
        >
          <option value="">
            {defaultModelLabel ? `Default — ${defaultModelLabel}` : "Server default"}
          </option>
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {model.label}
            </option>
          ))}
        </select>
        <p className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
          Next run only
        </p>
      </div>

      {showLiveVectorStats ? (
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-1.5 al-eyebrow">
            <Database className="size-3.5 shrink-0" aria-hidden /> Vector store
          </div>
          <div className="rounded-lg border border-border p-2.5">
            <div className="text-2xl font-semibold tabular-nums">
              {newsCount.toLocaleString()}
            </div>
            <div className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
              news articles indexed
              {totalDocs != null ? ` · ${totalDocs.toLocaleString()} total docs` : ""}
            </div>
          </div>
        </div>
      ) : (
        <div className="min-w-0 space-y-2" data-testid="ticker-retrieval-engine-card">
          <div className="flex items-center gap-1.5 al-eyebrow">
            <Database className="size-3.5 shrink-0" aria-hidden /> Retrieval Engine
          </div>
          <div className="rounded-lg border border-border p-2.5">
            <div className="text-base font-semibold leading-snug tracking-tight text-foreground">
              Hybrid BM25 + PageIndex
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
              Grounded filings &amp; live news
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 al-eyebrow">
          <Users className="size-3.5" aria-hidden /> Analysts
        </div>
        <div className="rounded-lg border border-border p-2.5">
          <div className="text-2xl font-semibold tabular-nums">
            {agentsLoading ? (
              <span className="text-muted-foreground">—/—</span>
            ) : (
              <>
                {enabledCount}
                <span className="text-base text-muted-foreground">/{totalAgents}</span>
              </>
            )}
          </div>
          <div className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
            active · toggle on card
          </div>
        </div>
      </div>
    </div>
  );
}

function getPipelineHealthFetcher(): typeof api.fetchPipelineHealth | null {
  try {
    if (
      "fetchPipelineHealth" in api &&
      typeof api.fetchPipelineHealth === "function"
    ) {
      return api.fetchPipelineHealth;
    }
  } catch {
    /* ignore partial-mock property errors */
  }
  return null;
}

function formatEngineModelLabel(health: PipelineHealthResponse): string {
  const provider = (health.provider ?? "").trim();
  const model = (health.model ?? "").trim();
  if (provider && model) {
    if (model.toLowerCase().startsWith(`${provider.toLowerCase()}/`)) {
      return model;
    }
    return `${provider} / ${model}`;
  }
  return model || provider || "";
}

function concisePreflightHint(health: PipelineHealthResponse): string {
  const raw = (health.hint ?? "").trim() || (health.label ?? "").trim();
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned || /^engine\s+offline$/i.test(cleaned)) return "";
  const words = cleaned.split(" ");
  if (words.length <= 11) return cleaned;
  return `${words.slice(0, 11).join(" ")}…`;
}

function TickerBoardEnginePreflight() {
  const queryClient = useQueryClient();
  const isMountedRef = useRef(true);
  const checkingEngineRef = useRef(false);
  const [checkingEngine, setCheckingEngine] = useState(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const hasHealthFetcher = getPipelineHealthFetcher() !== null;

  const healthQuery = useQuery<PipelineHealthResponse | null>({
    queryKey: ["pipeline-health"],
    enabled: hasHealthFetcher,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      const fetcher = getPipelineHealthFetcher();
      if (!fetcher) return null;
      try {
        const res = await fetcher(false);
        return res ?? null;
      } catch {
        return null;
      }
    },
  });

  async function handleRecheckEngine() {
    const fetcher = getPipelineHealthFetcher();
    if (!fetcher || checkingEngineRef.current) return;
    playDeskSound("tick");
    checkingEngineRef.current = true;
    setCheckingEngine(true);
    try {
      const fresh = await fetcher(true);
      if (isMountedRef.current && fresh != null) {
        queryClient.setQueryData(["pipeline-health"], fresh);
      }
    } catch {
      // Preserve prior health snapshot without surfacing noisy alerts.
    } finally {
      checkingEngineRef.current = false;
      if (isMountedRef.current) {
        setCheckingEngine(false);
      }
    }
  }

  if (!hasHealthFetcher) return null;

  const health = healthQuery.data ?? null;

  if (!health && (healthQuery.isLoading || checkingEngine)) {
    return (
      <div
        data-testid="ticker-board-engine-preflight"
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2 text-xs text-muted-foreground"
      >
        <span
          data-testid="ticker-board-engine-checking"
          role="status"
          className="inline-flex min-w-0 max-w-full items-center gap-2 font-medium"
        >
          <RefreshCw
            className="size-3.5 shrink-0 animate-spin"
            style={{ color: "var(--al-gold)" }}
            aria-hidden
          />
          <span>Checking engine…</span>
        </span>
      </div>
    );
  }

  if (!health) return null;

  if (health.ok) {
    const modelLabel = formatEngineModelLabel(health);
    return (
      <div
        data-testid="ticker-board-engine-preflight"
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200"
      >
        <div
          data-testid="ticker-board-engine-status"
          data-state="ready"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1"
        >
          <span className="size-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />
          <span className="shrink-0 font-semibold">Engine Ready</span>
          {modelLabel ? (
            <>
              <span aria-hidden className="text-emerald-700 dark:text-emerald-300">
                ·
              </span>
              <span className="min-w-0 max-w-full truncate font-mono text-[11px] font-medium text-emerald-800 dark:text-emerald-200">
                {modelLabel}
              </span>
            </>
          ) : null}
        </div>
        <button
          type="button"
          data-testid="ticker-board-recheck-engine-btn"
          disabled={checkingEngine}
          onClick={() => void handleRecheckEngine()}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-900 transition-colors hover:border-[var(--al-gold)] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-emerald-700 dark:bg-[#0b1f1a] dark:text-emerald-200 dark:hover:text-white"
        >
          <RefreshCw
            className={cn("size-3 shrink-0", checkingEngine && "animate-spin")}
            aria-hidden
          />
          <span>{checkingEngine ? "Checking…" : "Recheck"}</span>
        </button>
      </div>
    );
  }

  const offlineHint = concisePreflightHint(health);

  return (
    <div
      data-testid="ticker-board-engine-preflight"
      className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 break-words rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
    >
      <div
        data-testid="ticker-board-engine-status"
        data-state="offline"
        className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1"
      >
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-900 dark:border-rose-800 dark:bg-[#3f1a22] dark:text-rose-200">
          <span className="size-1.5 shrink-0 rounded-full bg-rose-500" aria-hidden />
          Engine Offline
        </span>
        {offlineHint ? (
          <span className="min-w-0 max-w-full break-words text-rose-800 dark:text-rose-200">
            {offlineHint}
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Link
          href="/settings"
          data-testid="ticker-board-engine-settings-link"
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
        >
          Settings →
        </Link>
        <button
          type="button"
          data-testid="ticker-board-recheck-engine-btn"
          disabled={checkingEngine}
          onClick={() => void handleRecheckEngine()}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-900 transition-colors hover:border-[var(--al-gold)] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-rose-800 dark:bg-[#1f0f13] dark:text-rose-200 dark:hover:text-white"
        >
          <RefreshCw
            className={cn("size-3 shrink-0", checkingEngine && "animate-spin")}
            aria-hidden
          />
          <span>{checkingEngine ? "Checking…" : "Recheck"}</span>
        </button>
      </div>
    </div>
  );
}

export interface TickerBoardProps {
  initialTicker?: string;
  initialCompare?: string;
}

export function TickerBoard({ initialTicker, initialCompare }: TickerBoardProps = {}) {
  const queryClient = useQueryClient();
  const { market } = useMarket();
  const overnight = useOvernight();
  const [overnightDrawerOpen, setOvernightDrawerOpen] = useState(false);
  const showOvernightControls = overnightDrawerOpen || overnight.status.running;
  const [scope, setScope] = useState<"ticker" | "sector">("ticker");
  const [decisionMode, setDecisionMode] = useState<DecisionMode>("support");
  const normalizedInitialTicker = initialTicker ? normalizeTicker(initialTicker) : "";
  const normalizedInitialCompare = initialCompare ? normalizeTicker(initialCompare) : "";
  const initialActiveTicker = normalizedInitialTicker || "NVDA";
  const initialCompareActive =
    normalizedInitialCompare.length > 0 && normalizedInitialCompare !== initialActiveTicker;

  const [draftTicker, setDraftTicker] = useState(initialActiveTicker);
  const [ticker, setTicker] = useState(initialActiveTicker);
  const [compareOpen, setCompareOpen] = useState(initialCompareActive);
  const [comparePeer, setComparePeer] = useState<string | undefined>(
    initialCompareActive ? normalizedInitialCompare : undefined,
  );
  const [buyCheckOpen, setBuyCheckOpen] = useState(false);
  const [prevNavProps, setPrevNavProps] = useState({
    ticker: normalizedInitialTicker,
    compare: normalizedInitialCompare,
  });
  const lastSyncedCompareRef = useRef<string | null>(
    initialCompareActive ? normalizedInitialCompare : null,
  );
  const activeTickerRef = useRef(initialActiveTicker);

  // Sync incoming Server Component searchParams (?ticker=...&compare=...) across
  // Next.js client-side navigations (e.g. ⌘K pair compare while already on /tickers)
  // without re-opening compare mode after the user manually closes it.
  if (
    prevNavProps.ticker !== normalizedInitialTicker ||
    prevNavProps.compare !== normalizedInitialCompare
  ) {
    const tickerChanged = prevNavProps.ticker !== normalizedInitialTicker;
    const compareChanged = prevNavProps.compare !== normalizedInitialCompare;
    setPrevNavProps({
      ticker: normalizedInitialTicker,
      compare: normalizedInitialCompare,
    });

    const shouldSyncTicker =
      (tickerChanged && normalizedInitialTicker.length > 0) ||
      (compareChanged &&
        normalizedInitialCompare.length > 0 &&
        normalizedInitialTicker.length > 0 &&
        ticker !== normalizedInitialTicker);

    const nextActiveTicker = shouldSyncTicker ? normalizedInitialTicker : ticker;

    if (shouldSyncTicker) {
      setScope("ticker");
      setDraftTicker(normalizedInitialTicker);
      setTicker(normalizedInitialTicker);
    }

    if (
      normalizedInitialCompare.length > 0 &&
      normalizedInitialCompare !== nextActiveTicker
    ) {
      setScope("ticker");
      setComparePeer(normalizedInitialCompare);
      setCompareOpen(true);
    } else if (tickerChanged && compareOpen && comparePeer === nextActiveTicker) {
      setComparePeer(resolveComparePeer(nextActiveTicker, ticker));
    }
  }
  const [selectedSectorId, setSelectedSectorId] = useState(DEFAULT_SECTOR_ID);
  const [sectorFocusTicker, setSectorFocusTicker] = useState("NVDA");
  const [specialistLaneSort, setSpecialistLaneSort] =
    useState<SpecialistLaneSortMode>("default");
  const locationHash = useSyncExternalStore(
    subscribeLocationHash,
    getLocationHashSnapshot,
    getLocationHashServerSnapshot,
  );
  const [workspaceTabState, setWorkspaceTabState] = useState<{
    ticker: string;
    tab: DeskWorkspaceTab;
    hashAtSelection: string;
  } | null>(null);
  const pendingScrollTargetRef = useRef<string | null>(null);
  const [activeRunsState, setActiveRunsState] = useState<{
    key: string;
    runs: ActiveRunMeta[];
  }>({ key: "", runs: [] });
  const [selectedModel, setSelectedModel] = useState("");
  const disabledAgentsRaw = useSyncExternalStore(
    subscribeDisabledAgents,
    getDisabledAgentsSnapshot,
    getDisabledAgentsServerSnapshot,
  );
  const disabledAgentIds = useMemo(() => {
    try {
      const ids = JSON.parse(disabledAgentsRaw);
      if (Array.isArray(ids)) {
        return new Set<number>(ids.filter((id): id is number => typeof id === "number"));
      }
    } catch {
      /* ignore malformed storage */
    }
    return new Set<number>();
  }, [disabledAgentsRaw]);

  const toggleAgent = (agentId: number) => {
    const next = new Set(disabledAgentIds);
    if (next.has(agentId)) next.delete(agentId);
    else next.add(agentId);
    try {
      localStorage.setItem(DISABLED_AGENTS_KEY, JSON.stringify([...next]));
      window.dispatchEvent(new Event(DISABLED_AGENTS_EVENT));
    } catch {
      /* ignore persistence failures */
    }
  };

  const me = useQuery({
    queryKey: ["users", "me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });
  const isAdmin = isAdminRole(me.data?.role);

  const agents = useQuery({
    queryKey: ["agents"],
    queryFn: fetchAgents,
    retry: false,
    staleTime: 60_000,
  });
  const agentItems = useMemo(
    () => sortAgents(agents.data ?? []),
    [agents.data]
  );
  const modelCatalog = useQuery({
    queryKey: ["model-catalog"],
    queryFn: fetchModelCatalog,
    enabled: isAdmin,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const vectorStats = useQuery({
    queryKey: ["vectordb-stats"],
    queryFn: fetchVectorDbStats,
    enabled: isAdmin,
    retry: false,
    staleTime: 30_000,
    refetchInterval: isAdmin ? 60_000 : false,
  });
  const sectorCatalog = useQuery({
    queryKey: ["sector-catalog", market],
    queryFn: () => fetchMarketSectorCatalog(market),
    retry: false,
    staleTime: 5 * 60_000,
  });
  const catalogSectors = useMemo(
    () => sectorCatalog.data?.sectors ?? [],
    [sectorCatalog.data]
  );

  useEffect(() => {
    activeTickerRef.current = ticker;
  }, [ticker]);

  useEffect(() => {
    lastSyncedCompareRef.current = compareOpen ? (comparePeer ?? null) : null;
  }, [compareOpen, comparePeer]);

  // When the market switches (US ↔ HK), reset the active instrument so US
  // tickers never bleed into the HK view (and vice versa).
  const prevMarketRef = useRef(market);
  useEffect(() => {
    if (prevMarketRef.current === market) return;
    prevMarketRef.current = market;
    if (marketForTicker(activeTickerRef.current) === market) return;
    const next = DEFAULT_TICKER_BY_MARKET[market];
    setDraftTicker(next);
    setTicker(next);
    setSectorFocusTicker(next);
  }, [market]);

  // Auto-open Head-to-Head Compare mode when ?compare=PEER is in the URL
  // without relying on bare useSearchParams() (avoids static prerender issues).
  useEffect(() => {
    let cancelled = false;
    const syncCompareFromUrl = () => {
      if (cancelled) return;
      const urlCompare = readCompareFromLocation();
      if (
        urlCompare &&
        urlCompare !== lastSyncedCompareRef.current &&
        urlCompare !== activeTickerRef.current
      ) {
        lastSyncedCompareRef.current = urlCompare;
        setScope("ticker");
        setComparePeer(urlCompare);
        setCompareOpen(true);
      }
    };
    queueMicrotask(syncCompareFromUrl);
    window.addEventListener("popstate", syncCompareFromUrl);
    return () => {
      cancelled = true;
      window.removeEventListener("popstate", syncCompareFromUrl);
    };
  }, []);

  const markets = useQuery({
    queryKey: ["markets"],
    queryFn: fetchMarkets,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const normalizedActiveTicker = normalizeTicker(ticker);
  const effectiveMarket = normalizedActiveTicker ? marketForTicker(normalizedActiveTicker) : market;
  const quickPicks = useMemo(() => {
    const fromApi = markets.data?.find((m) => m.id === effectiveMarket)?.quick_picks;
    return (fromApi && fromApi.length ? fromApi : QUICK_TICKERS_FALLBACK[effectiveMarket]).slice(0, 8);
  }, [markets.data, effectiveMarket]);
  const selectedSector = useMemo(
    () =>
      catalogSectors.find((item) => item.id === selectedSectorId) ?? catalogSectors[0],
    [catalogSectors, selectedSectorId]
  );
  const sectorTickerOptions = useMemo(
    () => selectedSector?.constituents.map(normalizeTicker) ?? [],
    [selectedSector]
  );
  const effectiveSectorFocusTicker = sectorTickerOptions.includes(normalizeTicker(sectorFocusTicker))
    ? normalizeTicker(sectorFocusTicker)
    : pickFocusTicker(selectedSector);
  const visibleTicker = scope === "ticker" ? ticker : effectiveSectorFocusTicker;

  const activeTickerSymbol = normalizeTicker(visibleTicker);
  const activeTickerMarket = marketForTicker(activeTickerSymbol);

  const hashRequestedTab = resolveDeskTabFromHash(locationHash);
  const activeWorkspaceTab: DeskWorkspaceTab =
    workspaceTabState &&
    workspaceTabState.ticker === activeTickerSymbol &&
    workspaceTabState.hashAtSelection === locationHash
      ? workspaceTabState.tab
      : (hashRequestedTab ?? "overview");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onHashChange = () => {
      const rawHash = window.location.hash ?? "";
      const hashTab = resolveDeskTabFromHash(rawHash);
      if (!hashTab) return;
      const currentTicker = normalizeTicker(activeTickerRef.current);
      const targetId = rawHash.replace(/^#/, "");
      setWorkspaceTabState({
        ticker: currentTicker,
        tab: hashTab,
        hashAtSelection: rawHash,
      });
      if (targetId) {
        pendingScrollTargetRef.current = targetId;
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  const [heroCatalystState, setHeroCatalystState] = useState<{
    ticker: string;
    item: TickerHeroCatalystItem | null;
    asOf: Date | null;
  } | null>(() => {
    const cached = getFreshTickerHeroCatalystEntry(initialActiveTicker);
    return cached
      ? {
          ticker: initialActiveTicker,
          item: cached.item,
          asOf: cached.asOf,
        }
      : null;
  });

  useEffect(() => {
    if (scope !== "ticker" || !activeTickerSymbol) return;
    const cached = getFreshTickerHeroCatalystEntry(activeTickerSymbol);
    if (cached !== undefined) {
      let cancelled = false;
      void Promise.resolve(cached).then((entry) => {
        if (cancelled) return;
        setHeroCatalystState((prev) =>
          prev &&
          prev.ticker === activeTickerSymbol &&
          prev.item === entry.item &&
          prev.asOf === entry.asOf
            ? prev
            : {
                ticker: activeTickerSymbol,
                item: entry.item,
                asOf: entry.asOf,
              },
        );
      });
      return () => {
        cancelled = true;
      };
    }

    let fetcher: typeof api.fetchMarketCatalysts | undefined;
    try {
      if (
        "fetchMarketCatalysts" in api &&
        typeof api.fetchMarketCatalysts === "function"
      ) {
        fetcher = api.fetchMarketCatalysts;
      }
    } catch {
      return;
    }
    if (!fetcher) return;

    let cancelled = false;
    let request: Promise<api.MarketCatalystsResponse> | undefined;
    try {
      request = fetcher([activeTickerSymbol]);
    } catch {
      return;
    }
    if (!request || typeof request.then !== "function") return;

    void Promise.resolve(request)
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.items)) return;
        const parsedAsOf = parseHeroCatalystAsOf(res.as_of);
        const exactMatch = res.items.find(
          (item) =>
            item?.ticker != null &&
            normalizeTicker(item.ticker) === activeTickerSymbol,
        );
        const match: TickerHeroCatalystItem | null =
          (exactMatch as TickerHeroCatalystItem | undefined) ?? null;
        tickerHeroCatalystCache.set(activeTickerSymbol, {
          item: match,
          asOf: parsedAsOf,
          fetchedAt: Date.now(),
        });
        setHeroCatalystState({
          ticker: activeTickerSymbol,
          item: match,
          asOf: parsedAsOf,
        });
      })
      .catch(() => {
        /* fail silently — omit hero catalyst pill cleanly when unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [scope, activeTickerSymbol]);

  const heroCatalystItem =
    scope === "ticker" &&
    activeTickerSymbol.length > 0 &&
    heroCatalystState &&
    heroCatalystState.ticker === activeTickerSymbol
      ? heroCatalystState.item
      : null;

  const heroCatalystPill = useMemo(() => {
    if (scope !== "ticker" || !activeTickerSymbol) return null;
    if (!heroCatalystState || heroCatalystState.ticker !== activeTickerSymbol) {
      return null;
    }
    return buildTickerHeroCatalystPill(
      heroCatalystState.item,
      heroCatalystState.asOf ?? undefined,
    );
  }, [scope, activeTickerSymbol, heroCatalystState]);

  const buyCheckDaysToEarnings = useMemo(() => {
    if (
      heroCatalystItem != null &&
      typeof heroCatalystItem.days_to_earnings === "number" &&
      Number.isFinite(heroCatalystItem.days_to_earnings) &&
      heroCatalystItem.days_to_earnings >= 0
    ) {
      return Math.round(heroCatalystItem.days_to_earnings);
    }
    if (heroCatalystPill?.kind === "earnings") {
      return heroCatalystPill.days;
    }
    return null;
  }, [heroCatalystItem, heroCatalystPill]);

  const [heroQuoteState, setHeroQuoteState] = useState<{
    market: string;
    quotesByTicker: Map<string, number | null>;
    pricesByTicker: Map<string, number>;
  } | null>(() => {
    const initialMarket = marketForTicker(initialActiveTicker);
    const cached = getFreshTickerHeroQuoteEntry(initialMarket);
    return cached
      ? {
          market: initialMarket,
          quotesByTicker: cached.quotesByTicker,
          pricesByTicker: cached.pricesByTicker,
        }
      : null;
  });

  useEffect(() => {
    if (scope !== "ticker" || !activeTickerSymbol) return;
    const targetMarket = activeTickerMarket;
    const cached = getFreshTickerHeroQuoteEntry(targetMarket);
    if (cached !== undefined) {
      let cancelled = false;
      void Promise.resolve(cached).then((entry) => {
        if (cancelled) return;
        setHeroQuoteState((prev) =>
          prev &&
          prev.market === targetMarket &&
          prev.quotesByTicker === entry.quotesByTicker &&
          prev.pricesByTicker === entry.pricesByTicker
            ? prev
            : {
                market: targetMarket,
                quotesByTicker: entry.quotesByTicker,
                pricesByTicker: entry.pricesByTicker,
              },
        );
      });
      return () => {
        cancelled = true;
      };
    }

    let fetcher: typeof api.fetchMarketQuotes | undefined;
    try {
      if (
        "fetchMarketQuotes" in api &&
        typeof api.fetchMarketQuotes === "function"
      ) {
        fetcher = api.fetchMarketQuotes;
      }
    } catch {
      return;
    }
    if (!fetcher) return;

    let cancelled = false;
    let request: Promise<api.MarketQuotesResponse> | undefined;
    try {
      request = fetcher(targetMarket);
    } catch {
      return;
    }
    if (!request || typeof request.then !== "function") return;

    void Promise.resolve(request)
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.rows)) return;
        const quotesByTicker = new Map<string, number | null>();
        const pricesByTicker = new Map<string, number>();
        for (const row of res.rows) {
          if (!row || typeof row.ticker !== "string") continue;
          const sym = normalizeTicker(row.ticker);
          if (!sym) continue;
          const pct =
            typeof row.change_1d_pct === "number" &&
            Number.isFinite(row.change_1d_pct)
              ? row.change_1d_pct
              : null;
          quotesByTicker.set(sym, pct);
          if (
            typeof row.price === "number" &&
            Number.isFinite(row.price) &&
            row.price > 0
          ) {
            pricesByTicker.set(sym, row.price);
          }
        }
        tickerHeroQuoteCache.set(targetMarket, {
          quotesByTicker,
          pricesByTicker,
          fetchedAt: Date.now(),
        });
        setHeroQuoteState({
          market: targetMarket,
          quotesByTicker,
          pricesByTicker,
        });
      })
      .catch(() => {
        /* fail silently — fall back to card snapshot or omit hero move pill cleanly */
      });

    return () => {
      cancelled = true;
    };
  }, [scope, activeTickerSymbol, activeTickerMarket]);
  const activeTickerSectorCatalog = useQuery({
    queryKey: ["sector-catalog", activeTickerMarket],
    queryFn: () => fetchMarketSectorCatalog(activeTickerMarket),
    enabled:
      scope === "ticker" &&
      activeTickerSymbol.length > 0 &&
      activeTickerMarket !== market,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const activeTickerCatalogSectors = useMemo(
    () =>
      activeTickerMarket === market
        ? catalogSectors
        : (activeTickerSectorCatalog.data?.sectors ?? []),
    [activeTickerMarket, market, catalogSectors, activeTickerSectorCatalog.data]
  );

  // Curated coverage universe across the active market and the active ticker's
  // own market (including fallback flagship lists, API quick-picks, and sector
  // catalog constituents). We use this to warn the user — without blocking them
  // — when they analyse a name outside the desk's curated universe, without
  // falsely flagging valid HKEX names while transitioning from US → HK.
  const coveredTickers = useMemo(() => {
    const set = new Set<string>();
    for (const sector of catalogSectors) {
      for (const constituent of sector.constituents) set.add(normalizeTicker(constituent));
    }
    for (const sector of activeTickerCatalogSectors) {
      for (const constituent of sector.constituents) set.add(normalizeTicker(constituent));
    }
    for (const symbol of quickPicks) set.add(normalizeTicker(symbol));
    for (const symbol of QUICK_TICKERS_FALLBACK.us) set.add(normalizeTicker(symbol));
    for (const symbol of QUICK_TICKERS_FALLBACK.hk) set.add(normalizeTicker(symbol));
    for (const marketEntry of markets.data ?? []) {
      for (const symbol of marketEntry.quick_picks ?? []) {
        set.add(normalizeTicker(symbol));
      }
    }
    return set;
  }, [catalogSectors, activeTickerCatalogSectors, quickPicks, markets.data]);
  const coverageKnown = activeTickerCatalogSectors.length > 0;
  const isOutOfCoverage =
    scope === "ticker" &&
    coverageKnown &&
    activeTickerSymbol.length > 0 &&
    !coveredTickers.has(activeTickerSymbol);
  const factorEcosystemPeers = useMemo(() => {
    if (!activeTickerSymbol || getCuratedEcosystemPeers(activeTickerSymbol).length > 0) {
      return undefined;
    }
    const matchingSector = activeTickerCatalogSectors.find((sector) =>
      sector.constituents.some((symbol) => normalizeTicker(symbol) === activeTickerSymbol),
    );
    if (!matchingSector) return undefined;
    const peers = matchingSector.constituents
      .map(normalizeTicker)
      .filter((symbol) => symbol && symbol !== activeTickerSymbol)
      .slice(0, 4);
    return peers.length > 0 ? peers : undefined;
  }, [activeTickerCatalogSectors, activeTickerSymbol]);

  const signals = useQuery({
    queryKey: ["signals", "board", visibleTicker],
    queryFn: () => fetchSignals({ ticker: visibleTicker, page_size: 50 }),
    enabled: visibleTicker.length > 0,
    retry: false,
  });
  const runs = useQuery({
    queryKey: ["runs", "board", visibleTicker],
    queryFn: () => fetchRuns({ ticker: visibleTicker, page_size: 8 }),
    enabled: visibleTicker.length > 0,
    retry: false,
    refetchInterval: 15_000,
  });
  const recentRuns = useMemo(() => runs.data?.items ?? [], [runs.data?.items]);
  const recentActiveRuns = useMemo(
    () =>
      recentRuns
        .filter((run) => !run.error && (run.status === "pending" || run.status === "running"))
        .map((run) => ({
          runId: run.run_id,
          agentId: run.agent_id,
          agentName: run.agent_name ?? "Analyst run",
          ticker: run.ticker,
        })),
    [recentRuns]
  );
  const activeRunsKey = `${scope}:${visibleTicker}`;
  const activeRuns = useMemo(
    () => (activeRunsState.key === activeRunsKey ? activeRunsState.runs : []),
    [activeRunsKey, activeRunsState]
  );
  const progressRuns = activeRuns.length ? activeRuns : recentActiveRuns;
  const activeRunIds = useMemo(() => progressRuns.map((run) => run.runId), [progressRuns]);
  const trackedRuns = useQuery({
    queryKey: ["runs", "tracked", activeRunIds],
    queryFn: () => Promise.all(activeRunIds.map((runId) => fetchRun(runId))),
    enabled: activeRunIds.length > 0,
    retry: false,
    refetchInterval: 3000,
  });
  const runProgress = useMemo(
    () => buildRunProgress(progressRuns, trackedRuns.data),
    [progressRuns, trackedRuns.data]
  );

  // Auto-refresh cards + flash a completion effect the moment a board run
  // finishes. The signals query has no poll interval, so we invalidate it here
  // on the running → done transition instead of waiting for a manual reload.
  const [justCompleted, setJustCompleted] = useState(false);
  const prevActiveRunsRef = useRef(0);
  useEffect(() => {
    const activeNow = runProgress.running + runProgress.pending;
    let flashTimer: ReturnType<typeof setTimeout> | undefined;
    if (prevActiveRunsRef.current > 0 && activeNow === 0 && runProgress.total > 0) {
      queryClient.invalidateQueries({ queryKey: ["signals"] });
      queryClient.invalidateQueries({ queryKey: ["signal-detail-levels"] });
      queryClient.invalidateQueries({ queryKey: ["runs"] });
      flashTimer = setTimeout(() => setJustCompleted(true), 0);
    }
    prevActiveRunsRef.current = activeNow;
    return () => {
      if (flashTimer) clearTimeout(flashTimer);
    };
  }, [runProgress.running, runProgress.pending, runProgress.total, queryClient]);
  useEffect(() => {
    if (!justCompleted) return;
    const timer = setTimeout(() => setJustCompleted(false), 4500);
    return () => clearTimeout(timer);
  }, [justCompleted]);

  const boardRun = useMutation({
    onMutate: () => {
      setActiveRunsState({ key: activeRunsKey, runs: [] });
    },
    mutationFn: async (overrideTicker?: string) => {
      const model = selectedModel || undefined;

      if (scope === "ticker") {
        const enabledAgentIds = agentItems
          .filter((agent) => !disabledAgentIds.has(agent.id))
          .map((agent) => agent.id);
        if (!enabledAgentIds.length) throw new Error("Enable at least one analyst to run the board.");
        // Send agent_ids only when the user has narrowed the roster; omitting
        // it means "run every registered analyst" on the backend.
        const agentIds = disabledAgentIds.size ? enabledAgentIds : undefined;
        const targetTicker = normalizeTicker(overrideTicker || draftTicker || ticker);
        if (!targetTicker) throw new Error("Ticker is required.");
        return [await triggerBoardRun({ ticker: targetTicker, agent_ids: agentIds, model })];
      }

      // Sector scope → ONE board-level synthesis (macro → trend →
      // second-order effects) instead of a per-ticker fanout.
      if (!selectedSector?.id) throw new Error("Select a sector first.");
      const synthesis = await triggerSectorSynthesis({
        sector_id: selectedSector.id,
        model,
      });
      const adapted: RunFanoutResponse = {
        ticker: synthesis.sector_label,
        sector_id: synthesis.sector_id,
        dry_run: false,
        runs: [
          {
            run_id: synthesis.run_id,
            agent_id: -1,
            agent_name: "Sector Strategist",
            status: "pending",
          },
        ],
      };
      return [adapted];
    },
    onSuccess: (data) => {
      const launchedRuns = data.flatMap((item) =>
        item.runs.map((run) => ({
          runId: run.run_id,
          agentId: run.agent_id,
          agentName: run.agent_name,
          ticker: item.ticker,
        }))
      );
      setActiveRunsState({ key: activeRunsKey, runs: launchedRuns });
      queryClient.invalidateQueries({ queryKey: ["runs"] });
      queryClient.invalidateQueries({ queryKey: ["signals"] });
    },
    onError: () => {
      setActiveRunsState({ key: activeRunsKey, runs: [] });
    },
  });

  const byAgent = useMemo(
    () => latestCardsByAgent(signals.data?.items ?? [], agentItems),
    [agentItems, signals.data]
  );
  const deskRoster = useMemo(
    () => buildDeskRoster(signals.data?.items ?? [], agentItems, visibleTicker),
    [agentItems, signals.data, visibleTicker]
  );
  const runsByAgent = useMemo(
    () => latestRunsByAgent(recentRuns, agentItems),
    [agentItems, recentRuns]
  );
  const publishedAgentCount = useMemo(
    () =>
      agentItems.reduce(
        (count, agent) => count + (byAgent.has(agent.id) ? 1 : 0),
        0,
      ),
    [agentItems, byAgent],
  );
  const showSpecialistSortBar = publishedAgentCount >= 2;
  const effectiveSpecialistSort: SpecialistLaneSortMode = showSpecialistSortBar
    ? specialistLaneSort
    : "default";
  const sortedAgentItems = useMemo(
    () => sortSpecialistAgentLanes(agentItems, byAgent, effectiveSpecialistSort),
    [agentItems, byAgent, effectiveSpecialistSort],
  );
  const handleSelectSpecialistSort = (nextSort: SpecialistLaneSortMode) => {
    if (nextSort === effectiveSpecialistSort) return;
    setSpecialistLaneSort(nextSort);
    playDeskSound("tick");
  };
  const liveCards = useMemo(() => Array.from(byAgent.values()), [byAgent]);
  const boardCoverage = useMemo(
    () =>
      summarizeBoardCoverage(
        liveCards,
        agentItems.length > 0 ? agentItems.length : undefined,
      ),
    [liveCards, agentItems.length],
  );
  const trust = useMemo(
    () => buildTickerTrustSummary(liveCards, agentItems.length),
    [agentItems.length, liveCards]
  );
  const trustBadge = useMemo(
    () => resolveBoardTrustBadge(trust, liveCards),
    [trust, liveCards]
  );
  const prioritizedCards = useMemo(
    () => prioritizeConsensusCards(liveCards, trust.posture),
    [liveCards, trust.posture]
  );
  const snapshotLeadCard = useMemo(
    () => selectSnapshotLeadCard(prioritizedCards),
    [prioritizedCards]
  );
  const leadCardId = scope === "ticker" ? (snapshotLeadCard?.id ?? null) : null;
  const leadDetail = useQuery({
    queryKey: ["signal-detail-levels", leadCardId],
    queryFn: async () => (await fetchSignalCard(leadCardId!)) ?? null,
    enabled: leadCardId != null,
    retry: false,
    staleTime: 60_000,
  });
  const hydratedSnapshotLead =
    leadDetail.data && leadDetail.data.id === leadCardId
      ? leadDetail.data
      : snapshotLeadCard;
  const enrichedCards = useMemo(() => {
    if (!leadDetail.data) return prioritizedCards;
    if (!prioritizedCards.length) return [leadDetail.data];
    let matched = false;
    const merged = prioritizedCards.map((card) => {
      if (card.id === leadDetail.data?.id) {
        matched = true;
        return leadDetail.data;
      }
      return card;
    });
    return matched ? merged : prioritizedCards;
  }, [leadDetail.data, prioritizedCards]);
  const priceLevels = useMemo(() => {
    const primary = extractPriceLevels(hydratedSnapshotLead ?? null);
    if (primary.spotPrice != null) return primary;
    const newestFirst = [...enrichedCards].sort(compareCardsNewestFirst);
    for (const card of newestFirst) {
      if (hydratedSnapshotLead && card.id === hydratedSnapshotLead.id) continue;
      const candidate = extractPriceLevels(card);
      if (candidate.spotPrice != null) return candidate;
    }
    return primary;
  }, [enrichedCards, hydratedSnapshotLead]);
  const hasPriceLevels = hasRenderablePriceLevels(priceLevels);
  const buyCheckLevels = useMemo(() => {
    const spot = priceLevels.spotPrice;
    const rawSupport =
      priceLevels.supportPrice ??
      (priceLevels.invalidationPrice != null &&
      spot != null &&
      priceLevels.invalidationPrice < spot
        ? priceLevels.invalidationPrice
        : null);

    let stop: number | null = null;
    if (spot != null && spot > 0) {
      const validSupport =
        rawSupport != null && rawSupport > 0 && rawSupport < spot
          ? rawSupport
          : null;
      const validSma50 =
        priceLevels.sma50 != null &&
        priceLevels.sma50 > 0 &&
        priceLevels.sma50 < spot
          ? priceLevels.sma50
          : null;
      if (validSma50 != null && validSupport != null) {
        stop = Math.min(validSma50, validSupport);
      } else if (validSupport != null) {
        stop = validSupport;
      } else if (validSma50 != null) {
        stop = validSma50;
      } else {
        stop = Math.round(spot * 0.94 * 100) / 100;
      }
    }

    let target: number | null = null;
    if (
      priceLevels.resistancePrice != null &&
      priceLevels.resistancePrice > 0 &&
      (spot == null || priceLevels.resistancePrice > spot)
    ) {
      target = priceLevels.resistancePrice;
    } else if (spot != null && spot > 0) {
      target = Math.round(spot * 1.06 * 100) / 100;
    }

    return { stop, target };
  }, [priceLevels]);
  const plannerPriceRow = useMemo(
    () =>
      snapshotRowForTicker(
        enrichedCards,
        (card) => card.price_snapshot,
        visibleTicker
      ),
    [enrichedCards, visibleTicker]
  );
  const heroSpotPrice = useMemo(() => {
    if (scope !== "ticker" || !activeTickerSymbol) return null;
    const livePrices =
      heroQuoteState && heroQuoteState.market === activeTickerMarket
        ? heroQuoteState.pricesByTicker
        : null;
    const livePrice = livePrices?.get(activeTickerSymbol) ?? null;
    if (livePrice != null && Number.isFinite(livePrice) && livePrice > 0) {
      return livePrice;
    }
    if (
      priceLevels.spotPrice != null &&
      Number.isFinite(priceLevels.spotPrice) &&
      priceLevels.spotPrice > 0
    ) {
      return priceLevels.spotPrice;
    }
    return null;
  }, [
    scope,
    activeTickerSymbol,
    activeTickerMarket,
    heroQuoteState,
    priceLevels.spotPrice,
  ]);
  const activeCompanyName =
    DESK_COMPANY_NAMES[normalizeTicker(visibleTicker)] ?? null;
  const heroMove1dPill = useMemo(() => {
    if (scope !== "ticker" || !activeTickerSymbol) return null;
    const liveQuotes =
      heroQuoteState && heroQuoteState.market === activeTickerMarket
        ? heroQuoteState.quotesByTicker
        : null;
    if (liveQuotes && liveQuotes.has(activeTickerSymbol)) {
      return buildHeroMove1dPill(liveQuotes.get(activeTickerSymbol));
    }
    const fallbackChange1dPct = extractFallbackSnapshotChange1dPct(
      enrichedCards,
      activeTickerSymbol,
    );
    return buildHeroMove1dPill(fallbackChange1dPct);
  }, [
    scope,
    activeTickerSymbol,
    activeTickerMarket,
    heroQuoteState,
    enrichedCards,
  ]);
  const plannerTechnicalRow = useMemo(
    () =>
      snapshotRowForTicker(
        enrichedCards,
        (card) => card.technical_snapshot,
        visibleTicker
      ),
    [enrichedCards, visibleTicker]
  );
  const plannerRsi14 =
    asNumber(plannerTechnicalRow?.rsi_14) ??
    asNumber(plannerTechnicalRow?.rsi) ??
    asNumber(plannerTechnicalRow?.rsi14);
  const chiefVerdict = useMutation<ChiefVerdictWithOverlay, Error, string>({
    mutationFn: (targetTicker) => fetchChiefVerdict(targetTicker),
  });
  const activeVerdict = useMemo(() => {
    const data = chiefVerdict.data;
    if (!data) return undefined;
    return normalizeTicker(data.ticker) === normalizeTicker(visibleTicker) ? data : undefined;
  }, [chiefVerdict.data, visibleTicker]);
  const leadHorizons = useMemo(() => {
    const lead = prioritizedCards[0];
    if (hasHorizonCall(lead?.horizons)) return lead?.horizons ?? null;
    return prioritizedCards.find((card) => hasHorizonCall(card.horizons))?.horizons ?? null;
  }, [prioritizedCards]);
  const deskHorizons = hasHorizonCall(activeVerdict?.horizons)
    ? activeVerdict?.horizons
    : leadHorizons;
  const hasDeskHorizons = hasHorizonCall(deskHorizons);
  const activeRunCount = recentRuns.filter((run) => !run.error && (run.status === "pending" || run.status === "running")).length;
  const averageConfidence = liveCards.length
    ? Math.round(liveCards.reduce((sum, card) => sum + (normalizeConfidenceToPct(card.confidence) ?? 0), 0) / liveCards.length)
    : null;
  const agentNameById = useMemo(
    () => new Map(agentItems.map((agent) => [agent.id, agent.name] as const)),
    [agentItems]
  );
  const readinessPassed = useMemo(
    () => trust.checks.filter((check) => check.passed).length,
    [trust.checks]
  );
  const avgStatedConviction = useMemo(
    () => averageStatedConviction(liveCards),
    [liveCards]
  );
  const deskExportInput = useMemo<DeskTearSheetInput | null>(() => {
    if (liveCards.length === 0) return null;
    const symbol = normalizeTicker(visibleTicker);
    return {
      ticker: symbol || visibleTicker,
      companyName: DESK_COMPANY_NAMES[symbol] ?? null,
      postureLabel: deskPostureLabel(trust.posture),
      trustScorePct: trust.evidenceScore,
      avgEvidencePct: averageConfidence,
      avgConviction: avgStatedConviction,
      readinessPassed,
      readinessTotal: trust.checks.length,
      cards: enrichedCards.map((card) => ({
        agentName:
          (card.agent_id != null ? agentNameById.get(card.agent_id) : undefined) ??
          "Specialist Analyst",
        card,
      })),
      verdict: activeVerdict ?? null,
    };
  }, [
    activeVerdict,
    agentNameById,
    averageConfidence,
    avgStatedConviction,
    enrichedCards,
    liveCards.length,
    readinessPassed,
    trust.checks.length,
    trust.evidenceScore,
    trust.posture,
    visibleTicker,
  ]);
  const boardLoading = agents.isLoading || signals.isLoading;

  useEffect(() => {
    if (boardLoading) return;
    const targetId = pendingScrollTargetRef.current;
    if (!targetId) return;
    if (scrollToDeskSection(targetId)) {
      pendingScrollTargetRef.current = null;
    }
  }, [activeWorkspaceTab, activeTickerSymbol, boardLoading]);

  const handleSelectWorkspaceTab = (nextTab: DeskWorkspaceTab) => {
    if (nextTab === activeWorkspaceTab) return;
    setWorkspaceTabState({
      ticker: activeTickerSymbol,
      tab: nextTab,
      hashAtSelection: locationHash,
    });
    playDeskSound("tick");
  };

  const handleJumpToSection = (
    sectionId: string,
    options?: { silentSound?: boolean },
  ) => {
    const targetTab = resolveDeskTabFromHash(sectionId);
    if (targetTab && targetTab !== activeWorkspaceTab) {
      pendingScrollTargetRef.current = sectionId;
      setWorkspaceTabState({
        ticker: activeTickerSymbol,
        tab: targetTab,
        hashAtSelection: locationHash,
      });
      if (!options?.silentSound) {
        playDeskSound("tick");
      }
      return true;
    }
    const scrolled = scrollToDeskSection(sectionId);
    if (scrolled && !options?.silentSound) {
      playDeskSound("tick");
    }
    return scrolled;
  };

  // Power-user keyboard shortcuts on Decision Desk (/tickers):
  // - `b` / `B` opens the "Should I Buy Now?" BuyRealityCheckModal when available
  // - `p` / `P` switches to Trade Plan & Factors tab and smoothly scrolls to #trade-discipline-planner
  // Strictly ignored while typing in editable elements, holding Ctrl/Meta/Alt,
  // during a `G` navigation chord, or when any modal/dialog is already open.
  const lastGChordAtRef = useRef(0);
  const canUseBuyCheckShortcut =
    scope === "ticker" &&
    !boardLoading &&
    liveCards.length > 0 &&
    normalizeTicker(visibleTicker).length > 0;
  const canUseTradePlanShortcut = scope === "ticker" && !boardLoading;

  useEffect(() => {
    if (typeof window === "undefined") return;

    function handleDeskShortcutKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing ||
        event.repeat
      ) {
        return;
      }

      if (
        isEditableShortcutTarget(event.target) ||
        isEditableShortcutTarget(document.activeElement)
      ) {
        return;
      }

      if (buyCheckOpen || Boolean(document.querySelector('[role="dialog"]'))) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key === "escape") {
        lastGChordAtRef.current = 0;
        return;
      }

      if (key === "g" && !event.shiftKey) {
        lastGChordAtRef.current = Date.now();
        return;
      }

      const withinGChord =
        lastGChordAtRef.current > 0 && Date.now() - lastGChordAtRef.current <= 950;
      lastGChordAtRef.current = 0;
      if (withinGChord) {
        return;
      }

      if (key === "b" && canUseBuyCheckShortcut) {
        event.preventDefault();
        setBuyCheckOpen(true);
        playDeskSound("tick");
        return;
      }

      if (key === "p" && canUseTradePlanShortcut) {
        if (activeWorkspaceTab !== "plan") {
          event.preventDefault();
          pendingScrollTargetRef.current = "trade-discipline-planner";
          setWorkspaceTabState({
            ticker: activeTickerSymbol,
            tab: "plan",
            hashAtSelection: locationHash,
          });
          playDeskSound("tick");
          return;
        }
        if (scrollToDeskSection("trade-discipline-planner")) {
          event.preventDefault();
          playDeskSound("tick");
        }
      }
    }

    window.addEventListener("keydown", handleDeskShortcutKeyDown);
    return () => {
      window.removeEventListener("keydown", handleDeskShortcutKeyDown);
    };
  }, [
    activeTickerSymbol,
    activeWorkspaceTab,
    buyCheckOpen,
    canUseBuyCheckShortcut,
    canUseTradePlanShortcut,
    locationHash,
  ]);

  // (First-run guide removed — empty decision panels now render greyed-out
  // in place instead of a separate onboarding screen.)

  // ── My Favourites (watchlist) ──────────────────────────────────
  const favourites = useQuery({
    queryKey: ["watchlist"],
    queryFn: fetchWatchlist,
    retry: false,
    staleTime: 30_000,
  });
  const favouriteTickers = useMemo(
    () => (favourites.data ?? []).map((item) => item.ticker),
    [favourites.data]
  );
  // Favourites shown / run on this page are scoped to the active market so a
  // HK session never surfaces US names (and vice-versa).
  const visibleFavouriteTickers = useMemo(
    () => favouriteTickers.filter((symbol) => marketForTicker(symbol) === market),
    [favouriteTickers, market]
  );
  const isFavourite = favouriteTickers.includes(normalizeTicker(visibleTicker));

  const toggleFavourite = useMutation({
    mutationFn: async () => {
      const symbol = normalizeTicker(visibleTicker);
      if (!symbol) throw new Error("Pick a ticker first.");
      if (favouriteTickers.includes(symbol)) {
        await removeFromWatchlist(symbol);
      } else {
        await addToWatchlist({ ticker: symbol });
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  const removeFavourite = useMutation({
    mutationFn: (symbol: string) => removeFromWatchlist(symbol),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  const { batch, remember } = useActiveBatch();

  const runFavourites = useMutation({
    onMutate: () => setActiveRunsState({ key: activeRunsKey, runs: [] }),
    mutationFn: async () => {
      const tickers = visibleFavouriteTickers;
      if (!tickers.length) throw new Error("Add a ticker to My Favourites first.");
      const enabledAgentIds = agentItems
        .filter((agent) => !disabledAgentIds.has(agent.id))
        .map((agent) => agent.id);
      if (!enabledAgentIds.length) throw new Error("Enable at least one analyst to run the board.");
      const agentIds = disabledAgentIds.size ? enabledAgentIds : undefined;
      return createBatch({
        tickers,
        agent_ids: agentIds,
        skip_if_recent_hours: 0,
      });
    },
    onSuccess: (created) => {
      remember(created.id);
      queryClient.invalidateQueries({ queryKey: ["runs"] });
    },
    onError: () => setActiveRunsState({ key: activeRunsKey, runs: [] }),
  });

  function selectBoardTicker(rawTicker: string) {
    const next = normalizeTicker(rawTicker);
    if (!next) return;
    setScope("ticker");
    setDraftTicker(next);
    setTicker(next);
    if (compareOpen) {
      const nextPeer = resolveComparePeer(next, comparePeer);
      setComparePeer(nextPeer);
      lastSyncedCompareRef.current = nextPeer;
      syncBoardUrlParams({ ticker: next, compare: nextPeer });
    }
  }

  function toggleCompareMode() {
    if (compareOpen) {
      setCompareOpen(false);
      lastSyncedCompareRef.current = null;
      syncBoardUrlParams({ ticker: visibleTicker, compare: null });
      return;
    }
    const nextPeer = resolveComparePeer(visibleTicker, comparePeer);
    setComparePeer(nextPeer);
    setCompareOpen(true);
    lastSyncedCompareRef.current = nextPeer;
    syncBoardUrlParams({ ticker: visibleTicker, compare: nextPeer });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (scope === "sector") {
      setSectorFocusTicker(effectiveSectorFocusTicker);
      return;
    }
    selectBoardTicker(draftTicker);
  }

  function runBoard(overrideTicker?: string) {
    if (scope === "ticker") {
      const next = normalizeTicker(overrideTicker || draftTicker || ticker);
      if (!next) return;
      setDraftTicker(next);
      setTicker(next);
      boardRun.mutate(next);
      return;
    }
    boardRun.mutate(undefined);
  }

  function startOvernight(mode: "loop" | "once", tickers: string[]) {
    const cleaned = tickers.map(normalizeTicker).filter(Boolean);
    if (!cleaned.length) return;
    const enabledAgentIds = agentItems
      .filter((agent) => !disabledAgentIds.has(agent.id))
      .map((agent) => agent.id);
    const agentIds = disabledAgentIds.size ? enabledAgentIds : undefined;
    if (mode === "once" && cleaned.length > 1) {
      void createBatch({
        tickers: cleaned,
        agent_ids: agentIds,
        skip_if_recent_hours: 0,
      }).then((created) => {
        remember(created.id);
        void queryClient.invalidateQueries({ queryKey: ["runs"] });
      });
      return;
    }
    overnight.start({
      mode,
      tickers: cleaned,
      agentIds,
      model: selectedModel || undefined,
      cycleDelayMs: OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
    });
  }

  return (
    <div className="space-y-6 pb-14 sm:pb-0">
      <header className="al-print-hide flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between print:hidden">
        <div className="min-w-0">
          <div className="al-eyebrow">Single-stock desk</div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
            <h1 className="text-3xl md:text-4xl">Stocks</h1>
            {!boardLoading &&
            scope === "ticker" &&
            boardCoverage.coveredDesks > 0 ? (
              <span
                data-testid="ticker-board-coverage-pill"
                data-coverage-tier={boardCoverage.tier}
                className={cn(
                  "inline-flex min-w-0 max-w-full flex-wrap items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-tight tabular-nums",
                  boardCoverage.tier === "complete"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
                    : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                )}
              >
                {formatBoardCoverageLabel(boardCoverage)}
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 max-w-xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Evidence-gated verdict and specialist lenses.{" "}
            <Link href="/list" className="font-semibold underline underline-offset-2" style={{ color: "var(--al-gold)" }}>
              Full list
            </Link>
          </p>
        </div>

        <div className="flex w-full max-w-4xl flex-col gap-3 rounded-2xl border border-border bg-white p-3 dark:bg-[#161e2e]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border-2 p-1" style={{ borderColor: "var(--al-gold)" }}>
              <button type="button" className={cn("rounded-full px-4 py-1.5 text-sm font-semibold", scope === "ticker" ? "al-gold-gradient" : "text-muted-foreground hover:text-foreground")} onClick={() => setScope("ticker")}>Ticker</button>
              <button type="button" className={cn("rounded-full px-4 py-1.5 text-sm font-semibold", scope === "sector" ? "al-gold-gradient" : "text-muted-foreground hover:text-foreground")} onClick={() => setScope("sector")}>Sector</button>
            </div>
            <ModeSwitch mode={decisionMode} setMode={setDecisionMode} recommendationAllowed={trust.recommendationAllowed} />
          </div>

          <BoardControlPanel
            models={modelCatalog.data?.options ?? []}
            defaultModelLabel={modelCatalog.data?.default ?? null}
            selectedModel={selectedModel}
            onSelectModel={setSelectedModel}
            isAdmin={isAdmin}
            newsCount={vectorStats.data?.news_articles ?? null}
            totalDocs={vectorStats.data?.total_docs ?? null}
            enabledCount={agentItems.filter((agent) => !disabledAgentIds.has(agent.id)).length}
            totalAgents={agentItems.length}
            agentsLoading={agents.isLoading || (agentItems.length === 0 && agents.isPending)}
          />

          <div className="flex w-full flex-col gap-2 min-[560px]:flex-row min-[560px]:items-center">
            <form onSubmit={submit} className="flex min-w-0 flex-1 flex-col gap-2 min-[560px]:flex-row">
              {scope === "ticker" ? (
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" style={{ color: "var(--al-gold)" }} aria-hidden />
                  <input
                    value={draftTicker}
                    onChange={(event) => setDraftTicker(event.target.value)}
                    className="h-11 w-full rounded-xl border-2 bg-background pl-9 pr-3 font-mono text-base font-semibold outline-none focus:ring-2 focus:ring-ring"
                    style={{ borderColor: "var(--al-gold)" }}
                    aria-label="Search any ticker"
                    placeholder={
                      effectiveMarket === "hk"
                        ? "Search any HKEX or US ticker — e.g. 0700.HK"
                        : "Search any ticker — e.g. NVDA"
                    }
                  />
                </div>
              ) : (
                <select
                  value={selectedSector?.id ?? ""}
                  onChange={(event) => {
                    const nextSectorId = event.target.value;
                    const nextSector = catalogSectors.find((item) => item.id === nextSectorId);
                    setSelectedSectorId(nextSectorId);
                    setSectorFocusTicker(pickFocusTicker(nextSector));
                  }}
                  className="h-11 min-w-0 flex-1 rounded-xl border-2 bg-background px-3 text-base font-semibold outline-none focus:ring-2 focus:ring-ring"
                  style={{ borderColor: "var(--al-gold)" }}
                  aria-label="Sector"
                >
                  {catalogSectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
                </select>
              )}
              <Button type="submit" className="al-gold-gradient h-11 self-start rounded-full px-4 transition-[box-shadow,transform,filter] min-[560px]:self-auto">
                <Search data-icon="inline-start" className="size-4" aria-hidden />
                {scope === "ticker" ? "View" : "Focus"}
              </Button>
            </form>
            {scope === "ticker" ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  aria-pressed={isFavourite}
                  title={isFavourite ? "Remove from My Favourites" : "Add to My Favourites"}
                  className="self-start rounded-full px-3 min-[560px]:self-auto"
                  onClick={() => toggleFavourite.mutate()}
                  disabled={toggleFavourite.isPending || !normalizeTicker(visibleTicker)}
                >
                  <Star
                    data-icon="inline-start"
                    className={cn("size-4", isFavourite && "fill-[var(--al-gold)] text-[var(--al-gold)]")}
                    aria-hidden
                  />
                  {isFavourite ? "Saved" : "Save"}
                </Button>
                <Button
                  type="button"
                  variant={compareOpen ? "ghost" : "outline"}
                  aria-pressed={compareOpen}
                  title={compareOpen ? "Hide head-to-head comparison" : "Compare side by side with a peer ticker"}
                  className={cn(
                    "self-start rounded-full px-3 transition-[border-color,box-shadow,transform,filter] min-[560px]:self-auto",
                    compareOpen && "al-gold-gradient border-transparent font-semibold",
                  )}
                  style={compareOpen ? { color: "var(--al-gold-on)" } : undefined}
                  onClick={toggleCompareMode}
                  disabled={!normalizeTicker(visibleTicker)}
                >
                  <Scale data-icon="inline-start" className="size-4" aria-hidden />
                  {compareOpen ? "Comparing" : "Compare"}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="al-print-hide space-y-2.5 print:hidden">
        <Button
          type="button"
          onClick={() => runBoard()}
          disabled={boardRun.isPending || agents.isLoading || !agentItems.length || (scope === "sector" && !selectedSector?.constituents?.length)}
          className="al-gold-gradient al-print-hide h-14 w-full rounded-2xl text-base font-semibold transition-[box-shadow,transform,filter] print:hidden"
        >
          <Activity data-icon="inline-start" className="size-5" aria-hidden />
          {boardRun.isPending
            ? "Launching the analysis…"
            : scope === "ticker"
              ? `▶ Run board on ${normalizeTicker(visibleTicker) || "this ticker"}`
              : `▶ Run sector synthesis for ${selectedSector?.name ?? "the selected sector"}`}
        </Button>

        <TickerBoardEnginePreflight />
      </div>

      {scope === "ticker" && compareOpen ? (
        <TickerComparePanel
          primaryTicker={visibleTicker}
          primaryCards={enrichedCards}
          primaryLoading={signals.isLoading && !signals.data}
          agents={agentItems}
          initialPeerTicker={comparePeer}
          onPeerChange={(nextPeer) => {
            const cleaned = normalizeTicker(nextPeer);
            if (!cleaned) return;
            setComparePeer(cleaned);
            lastSyncedCompareRef.current = cleaned;
            syncBoardUrlParams({ ticker: visibleTicker, compare: cleaned });
          }}
          onSwapPrimary={(nextPeer) => {
            const nextPrimary = normalizeTicker(nextPeer);
            if (!nextPrimary) return;
            const prevPrimary = normalizeTicker(visibleTicker);
            setScope("ticker");
            setDraftTicker(nextPrimary);
            setTicker(nextPrimary);
            const swappedPeer = resolveComparePeer(nextPrimary, prevPrimary);
            setComparePeer(swappedPeer);
            lastSyncedCompareRef.current = swappedPeer;
            syncBoardUrlParams({ ticker: nextPrimary, compare: swappedPeer });
          }}
          onSelectPrimary={(nextTicker) => {
            const cleaned = normalizeTicker(nextTicker);
            if (!cleaned) return;
            setScope("ticker");
            setDraftTicker(cleaned);
            setTicker(cleaned);
            setCompareOpen(false);
            lastSyncedCompareRef.current = null;
            syncBoardUrlParams({ ticker: cleaned, compare: null });
          }}
          onClose={() => {
            setCompareOpen(false);
            lastSyncedCompareRef.current = null;
            syncBoardUrlParams({ ticker: visibleTicker, compare: null });
          }}
        />
      ) : null}

      {isOutOfCoverage ? (
        <section
          data-testid="ticker-board-coverage-notice"
          className="flex min-w-0 max-w-full items-start gap-3 break-words rounded-[var(--al-radius-card)] border border-amber-300 bg-amber-50 p-3 text-xs leading-5 text-amber-900 shadow-[var(--al-shadow-premium)] dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200"
          role="note"
          aria-label="Coverage notice"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
          <p className="min-w-0 max-w-full break-words">
            <span className="font-semibold">
              {`${activeTickerSymbol} is outside curated coverage.`}
            </span>{" "}
            Runs still work with lighter filings depth.
          </p>
        </section>
      ) : null}

      {scope === "ticker" && visibleFavouriteTickers.length ? (
        <section className="al-print-hide flex flex-wrap items-center gap-2 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3 shadow-[var(--al-shadow-premium)] print:hidden">
          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: "var(--al-gold)" }}>
            <Star className="size-3.5 fill-[var(--al-gold)]" aria-hidden /> My Favourites
          </div>
          {visibleFavouriteTickers.map((symbol) => (
            <span
              key={symbol}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border border-border py-1 pl-3 pr-1 text-xs font-semibold transition-colors",
                symbol === normalizeTicker(visibleTicker) && "bg-muted text-foreground"
              )}
            >
              <button
                type="button"
                onClick={() => selectBoardTicker(symbol)}
                className="font-mono hover:underline"
              >
                {symbol}
              </button>
              <button
                type="button"
                aria-label={`Remove ${symbol} from favourites`}
                title={`Remove ${symbol}`}
                onClick={() => removeFavourite.mutate(symbol)}
                disabled={removeFavourite.isPending}
                className="grid size-4 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Minus className="size-3" aria-hidden />
              </button>
            </span>
          ))}
          <Button
            type="button"
            variant="outline"
            className="ml-auto rounded-full px-4"
            onClick={() => runFavourites.mutate()}
            disabled={runFavourites.isPending || boardRun.isPending || agents.isLoading || !agentItems.length}
          >
            <Users data-icon="inline-start" className="size-4" aria-hidden />
            {runFavourites.isPending ? "Launching…" : `Run all ${visibleFavouriteTickers.length} at once`}
          </Button>
          {runFavourites.isError ? (
            <div
              role="alert"
              data-testid="ticker-board-favourites-error"
              className="w-full min-w-0 max-w-full break-words rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium leading-5 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
            >
              {runFavourites.error instanceof Error ? runFavourites.error.message : "Could not launch favourites."}
            </div>
          ) : null}
        </section>
      ) : null}

      {batch.data ? <BatchProgress batch={batch.data} /> : null}

      {scope === "ticker" ? (
        <section
          data-testid="ticker-board-overnight-section"
          data-expanded={showOvernightControls ? "true" : "false"}
          className={cn(
            "al-print-hide min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)] print:hidden",
            showOvernightControls ? "p-3" : "px-3 py-2",
          )}
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1">
              <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                <Moon className="size-3.5 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden="true" />
                <span>Overnight runs</span>
              </div>
              <span
                data-testid="ticker-board-overnight-cue"
                className="min-w-0 max-w-full text-xs leading-5"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {overnight.status.running
                  ? `${overnight.status.currentTicker ?? "Preparing next"} · ${overnight.status.completedRuns} done`
                  : "Background loop"}
              </span>
            </div>

            {overnight.status.running ? (
              <span
                data-testid="ticker-board-overnight-running-pill"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full bg-emerald-500 dark:bg-emerald-400"
                  aria-hidden="true"
                />
                Running
              </span>
            ) : (
              <button
                type="button"
                data-testid="ticker-board-overnight-toggle"
                aria-expanded={showOvernightControls}
                aria-controls="ticker-board-overnight-controls"
                onClick={() => {
                  setOvernightDrawerOpen((open) => !open);
                  playDeskSound("tick");
                }}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  showOvernightControls
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-100",
                )}
              >
                <span>{showOvernightControls ? "Hide" : "Expand"}</span>
                <ChevronDown
                  className={cn(
                    "size-3.5 shrink-0 transition-transform duration-150",
                    showOvernightControls && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {showOvernightControls ? (
            <div
              id="ticker-board-overnight-controls"
              data-testid="ticker-board-overnight-controls"
              className="al-print-hide mt-2.5 flex min-w-0 max-w-full flex-wrap items-center gap-3 border-t border-[var(--al-outline)] pt-2.5 print:hidden"
            >
              {overnight.status.running ? (
                <>
                  <span className="min-w-0 max-w-full text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                    {overnight.status.mode === "loop" ? "Looping" : "Running"}{" "}
                    {overnight.status.tickers.join(", ")} —{" "}
                    {overnight.status.currentTicker
                      ? `now on ${overnight.status.currentTicker}`
                      : "preparing next"}{" "}
                    · {overnight.status.completedRuns} done
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    className="ml-auto rounded-full px-4 text-red-600 dark:text-red-400"
                    onClick={overnight.stop}
                  >
                    <Square data-icon="inline-start" className="size-4" aria-hidden="true" /> Stop
                  </Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 max-w-full text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                    Loop until stopped or run once.
                  </span>
                  <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center gap-2">
                    {favouriteTickers.length ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="rounded-full px-4"
                        onClick={() => startOvernight("loop", favouriteTickers)}
                        disabled={!agentItems.length}
                        title={`Loop ${favouriteTickers.length} favourites until Stop`}
                      >
                        <Moon data-icon="inline-start" className="size-4" aria-hidden="true" />
                        Loop favourites
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-full px-4"
                      onClick={() => startOvernight("loop", [normalizeTicker(visibleTicker)])}
                      disabled={!agentItems.length || !normalizeTicker(visibleTicker)}
                      title={`Loop ${normalizeTicker(visibleTicker)} until Stop`}
                    >
                      <Moon data-icon="inline-start" className="size-4" aria-hidden="true" />
                      Loop {normalizeTicker(visibleTicker) || "ticker"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-full px-4"
                      onClick={() =>
                        startOvernight(
                          "once",
                          favouriteTickers.length ? favouriteTickers : [normalizeTicker(visibleTicker)]
                        )
                      }
                      disabled={!agentItems.length || (!favouriteTickers.length && !normalizeTicker(visibleTicker))}
                      title="Run the chosen tickers once"
                    >
                      Run once
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </section>
      ) : null}

      {scope === "ticker" ? (
        <div className="al-print-hide flex flex-wrap gap-2 print:hidden">
          {quickPicks.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => selectBoardTicker(item)}
              data-active={item === visibleTicker}
              className="al-chip-btn font-mono"
            >
              {item}
            </button>
          ))}
          <span
            data-testid="ticker-board-quick-pick-hint"
            className="w-full text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {effectiveMarket === "hk"
              ? "Search any HKEX or US ticker above."
              : "Search any US ticker above."}
          </span>
        </div>
      ) : (
        <div className="rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 text-sm shadow-[var(--al-shadow-premium)]" style={{ color: "var(--al-on-surface-muted)" }}>
          Sector synthesis runs one macro and constituent read for <span className="font-semibold text-foreground">{selectedSector?.name ?? "the selected sector"}</span>.
        </div>
      )}

      {/* 1 — Posture / evidence / trust / run-queue: per-ticker, ticker mode only */}
      {scope === "ticker" ? (
        <section className={cn("grid gap-3 md:grid-cols-4", liveCards.length === 0 && "opacity-45 grayscale transition-opacity")}>
          <MetricChip label="Posture" value={consensusLabel(trust.posture)} sub={trust.analystAgreement.detail} className="min-w-full" />
          <MetricChip label="Avg evidence" value={averageConfidence == null ? "-" : `${averageConfidence}%`} sub="source weighted" className="min-w-full" />
          <MetricChip label="Trust score" value={`${trust.evidenceScore}%`} sub={trust.evidenceQuality} className="min-w-full" />
          <div
            className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5 shadow-[var(--al-shadow-premium)]"
            data-testid="run-queue-tile"
          >
            <div className="min-w-0">
              <div className="al-eyebrow">Run queue</div>
              <div className="mt-1 text-sm font-semibold">
                {runs.isError ? "Offline" : activeRunCount ? `${activeRunCount} active` : `${recentRuns.length} recent`}
              </div>
            </div>
            <Pill
              data-testid="run-queue-status-pill"
              variant={runs.isError ? "amber" : activeRunCount ? "gold" : trustBadge.variant}
            >
              <Activity className="size-3 shrink-0" aria-hidden />
              {runs.isError ? "api issue" : activeRunCount ? "running" : trustBadge.label}
            </Pill>
          </div>
        </section>
      ) : null}

      {/* 2 — Analysis progress (pinned on top). Analyst lanes show in ticker mode only. */}
      <section className="space-y-4">
        <ProgressPanel runProgress={runProgress} runs={trackedRuns.data} activeRuns={progressRuns} isSyncing={trackedRuns.isFetching} justCompleted={justCompleted} />

        <LatestRunNotice runs={recentRuns} totalAgents={agentItems.length} />

        {boardRun.isSuccess ? (
          <section
            role="status"
            data-testid="ticker-board-run-success"
            className="flex min-w-0 max-w-full flex-col gap-2 break-words rounded-[var(--al-radius-card)] border border-emerald-300 bg-emerald-50 p-4 text-emerald-800 shadow-[var(--al-shadow-premium)] dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-200 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 max-w-full">
              <div className="al-eyebrow text-emerald-800 dark:text-emerald-200">Board run</div>
              <p className="break-words text-sm font-semibold">
                {scope === "ticker"
                  ? `Launched ${boardRun.data.reduce((sum, item) => sum + item.runs.length, 0)} analyst runs for ${boardRun.data[0]?.ticker ?? visibleTicker}.`
                  : `Launched a sector synthesis for ${selectedSector?.name ?? "the selected sector"} — track it in the progress dock.`}
              </p>
            </div>
            <Pill variant="green">queued</Pill>
          </section>
        ) : null}

        {boardRun.isError ? (
          <section
            role="alert"
            data-testid="ticker-board-run-error"
            className="flex min-w-0 max-w-full flex-col gap-3 break-words rounded-[var(--al-radius-card)] border border-rose-300 bg-rose-50 p-4 text-rose-800 shadow-[var(--al-shadow-premium)] dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 max-w-full">
              <div className="flex flex-wrap items-center gap-2">
                <div className="al-eyebrow">Board run</div>
                <Pill variant="amber">not launched</Pill>
              </div>
              <p className="mt-1 break-words text-sm font-semibold">
                {boardRun.error instanceof Error ? boardRun.error.message : "Could not launch board run."}
              </p>
            </div>
            <div className="al-print-hide print:hidden flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="ticker-board-retry-run-btn"
                disabled={
                  boardRun.isPending ||
                  agents.isLoading ||
                  !agentItems.length ||
                  (scope === "sector" && !selectedSector?.constituents?.length)
                }
                onClick={() => {
                  playDeskSound("tick");
                  runBoard();
                }}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                <RefreshCw className="size-3.5 shrink-0" aria-hidden />
                <span>Retry Run</span>
              </button>
              <Link
                href="/settings"
                data-testid="ticker-board-error-settings-link"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--al-outline)] bg-white px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a]"
              >
                Settings →
              </Link>
            </div>
          </section>
        ) : null}

        {scope === "ticker" ? (
          <>
            {/* Decision read — Compass Gauge + Readiness Gate + Catalyst/Risk */}
            {boardLoading ? (
              <DecisionDeskLoading />
            ) : (
              <div
                id="desk-verdict-hero"
                className={cn(
                  "scroll-mt-28",
                  liveCards.length === 0 && "opacity-45 grayscale transition-opacity",
                )}
              >
                <DecisionHero
                  ticker={visibleTicker}
                  displayName={activeCompanyName}
                  spotPrice={heroSpotPrice}
                  mode={decisionMode}
                  setMode={setDecisionMode}
                  trust={trust}
                  liveCards={prioritizedCards}
                  totalAgents={agentItems.length}
                  deskRoster={deskRoster}
                  catalystPill={heroCatalystPill}
                  move1dPill={heroMove1dPill}
                  exportInput={deskExportInput}
                  onOpenBuyCheck={() => setBuyCheckOpen(true)}
                  onRefreshNow={() => runBoard(visibleTicker)}
                  onJumpToTradePlan={() =>
                    handleJumpToSection("trade-discipline-planner")
                  }
                  onJumpToDebate={() =>
                    handleJumpToSection("specialist-debate-matrix")
                  }
                  isLaunching={boardRun.isPending}
                  canRefresh={!agents.isLoading && agentItems.length > 0}
                />
                <BuyRealityCheckModal
                  open={buyCheckOpen}
                  onClose={() => setBuyCheckOpen(false)}
                  ticker={visibleTicker}
                  companyName={activeCompanyName}
                  spot={priceLevels.spotPrice}
                  sma20={priceLevels.sma20}
                  sma50={priceLevels.sma50}
                  stop={buyCheckLevels.stop}
                  target={buyCheckLevels.target}
                  consensusSignal={trust.posture === "NONE" ? "NEUTRAL" : trust.posture}
                  evidencePct={
                    averageConfidence ??
                    (liveCards.length > 0 ? trust.evidenceScore : null)
                  }
                  daysToEarnings={buyCheckDaysToEarnings}
                />
              </div>
            )}

            {/* Sticky Single-Stock Section Quick-Jump Ribbon (synced with 3-tab workspace) */}
            {!boardLoading && liveCards.length > 0 ? (
              <div
                onClickCapture={(event) => {
                  const target =
                    event.target instanceof HTMLElement ? event.target : null;
                  if (!target) return;
                  const pill = target.closest<HTMLElement>("[data-section-id]");
                  const sectionId = pill?.getAttribute("data-section-id");
                  if (sectionId) {
                    handleJumpToSection(sectionId, { silentSound: true });
                    return;
                  }
                  if (target.closest('[data-testid="jumpbar-alerts-badge"]')) {
                    handleJumpToSection("trade-discipline-planner", {
                      silentSound: true,
                    });
                  }
                }}
              >
                <TickerDeskJumpBar
                  ticker={visibleTicker}
                  hasTradePlan={priceLevels.spotPrice != null}
                  hasDossier={!boardLoading}
                  leadCardId={snapshotLeadCard?.id ?? null}
                  onOpenBuyCheck={() => setBuyCheckOpen(true)}
                />
              </div>
            ) : null}

            {/* Spatial Price-Level Geometry directly beneath DecisionHero */}
            {!boardLoading && hasPriceLevels ? (
              <div id="price-level-ruler" className="scroll-mt-24">
                <PriceLevelRuler
                  ticker={visibleTicker}
                  signal={trust.posture}
                  {...priceLevels}
                />
              </div>
            ) : null}

            {/* Clean 3-Tab Single-Stock Workspace */}
            {!boardLoading ? (
              <div className="space-y-4">
                <div
                  data-testid="desk-workspace-tabs"
                  role="tablist"
                  aria-label="Single-stock workspace sections"
                  onKeyDown={(event) => {
                    const currentIdx = DESK_WORKSPACE_TABS.findIndex(
                      (tab) => tab.id === activeWorkspaceTab,
                    );
                    if (currentIdx === -1) return;
                    let nextIdx: number | null = null;
                    if (event.key === "ArrowRight") {
                      nextIdx = (currentIdx + 1) % DESK_WORKSPACE_TABS.length;
                    } else if (event.key === "ArrowLeft") {
                      nextIdx =
                        (currentIdx - 1 + DESK_WORKSPACE_TABS.length) %
                        DESK_WORKSPACE_TABS.length;
                    } else if (event.key === "Home") {
                      nextIdx = 0;
                    } else if (event.key === "End") {
                      nextIdx = DESK_WORKSPACE_TABS.length - 1;
                    }
                    if (nextIdx === null) return;
                    event.preventDefault();
                    const nextTab = DESK_WORKSPACE_TABS[nextIdx];
                    handleSelectWorkspaceTab(nextTab.id);
                    const nextEl = document.getElementById(
                      `desk-tab-${nextTab.id}`,
                    );
                    nextEl?.focus();
                  }}
                  className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--al-outline)] bg-white p-1.5 shadow-[var(--al-shadow-premium)] dark:border-slate-700 dark:bg-[#161e2e]"
                >
                  {DESK_WORKSPACE_TABS.map((tab) => {
                    const active = activeWorkspaceTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        id={`desk-tab-${tab.id}`}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-controls={`desk-workspace-panel-${tab.id}`}
                        tabIndex={active ? 0 : -1}
                        data-testid={tab.testId}
                        data-active={active ? "true" : "false"}
                        onClick={() => handleSelectWorkspaceTab(tab.id)}
                        className={cn(
                          "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:text-sm",
                          active
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-transparent bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a] dark:text-slate-200",
                        )}
                      >
                        {tab.id === "overview" ? (
                          <Users className="size-3.5 shrink-0" aria-hidden="true" />
                        ) : tab.id === "dossier" ? (
                          <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Scale className="size-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Inactive-tab zero-height anchors so TickerDeskJumpBar keeps all section links reachable with zero duplicate IDs */}
                {activeWorkspaceTab !== "overview" ? (
                  <div
                    id="desk-specialist-cards"
                    className="scroll-mt-28"
                    aria-hidden="true"
                  />
                ) : null}
                {activeWorkspaceTab !== "plan" &&
                priceLevels.spotPrice != null ? (
                  <div
                    id="trade-discipline-planner"
                    className="scroll-mt-28"
                    aria-hidden="true"
                  />
                ) : null}
                {activeWorkspaceTab !== "dossier" ? (
                  <div
                    id="full-research-dossier"
                    className="scroll-mt-28"
                    aria-hidden="true"
                  />
                ) : null}

                <div
                  role="tabpanel"
                  id={`desk-workspace-panel-${activeWorkspaceTab}`}
                  aria-labelledby={`desk-tab-${activeWorkspaceTab}`}
                  data-testid="desk-workspace-panel"
                  data-active-tab={activeWorkspaceTab}
                  className="space-y-4"
                >
                  {activeWorkspaceTab === "overview" ? (
                    <>
                      {liveCards.length > 0 ? (
                        <div
                          id="specialist-debate-matrix"
                          className="scroll-mt-24"
                        >
                          <AnalystDebateStrip
                            ticker={visibleTicker}
                            agreement={
                              trust.posture === "MIXED"
                                ? "mixed"
                                : trust.analystAgreement.total > 0 &&
                                    trust.analystAgreement.agreeing ===
                                      trust.analystAgreement.total
                                  ? "aligned"
                                  : undefined
                            }
                            dissent={
                              trust.posture === "MIXED"
                                ? `${stripTrailingSentencePunctuation(trust.analystAgreement.detail)} — weigh catalyst vs risk below.`
                                : undefined
                            }
                            analysts={agentItems
                              .map((agent) => {
                                const card = byAgent.get(agent.id);
                                if (!card) return null;
                                return {
                                  agent_id: agent.id,
                                  agent_name: agent.name,
                                  signal: card.signal,
                                  conviction:
                                    card.conviction_stated === false
                                      ? null
                                      : card.conviction,
                                  one_line: card.one_line
                                    ? stripInlineMarkupAndSourceTags(
                                        card.one_line,
                                      )
                                    : card.one_line,
                                  card_id: card.id,
                                };
                              })
                              .filter(
                                (item): item is NonNullable<typeof item> =>
                                  item !== null,
                              )}
                          />
                        </div>
                      ) : null}

                      <div
                        id="desk-specialist-cards"
                        className="scroll-mt-28 space-y-4"
                      >
                        <div className="flex flex-wrap items-end justify-between gap-3">
                          <div>
                            <div className="al-eyebrow">Analyst lanes</div>
                            <h2 className="mt-1 text-xl">
                              {agentItems.length} specialist lenses
                            </h2>
                          </div>
                          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
                            {showSpecialistSortBar ? (
                              <div
                                data-testid="desk-specialist-sort-bar"
                                role="group"
                                aria-label="Sort specialist analyst lanes"
                                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                              >
                                <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
                                  Sort:
                                </span>
                                {(
                                  [
                                    {
                                      mode: "default" as const,
                                      label: "Default",
                                      testId: "desk-specialist-sort-default",
                                      title:
                                        "Keep default specialist analyst lane order",
                                    },
                                    {
                                      mode: "conviction" as const,
                                      label: "Conviction",
                                      testId: "desk-specialist-sort-conviction",
                                      title:
                                        "Sort specialist analyst lanes by highest stated conviction",
                                    },
                                    {
                                      mode: "evidence" as const,
                                      label: "Evidence %",
                                      testId: "desk-specialist-sort-evidence",
                                      title:
                                        "Sort specialist analyst lanes by highest evidence score",
                                    },
                                  ] as const
                                ).map((option) => {
                                  const active =
                                    effectiveSpecialistSort === option.mode;
                                  return (
                                    <button
                                      key={option.mode}
                                      type="button"
                                      data-testid={option.testId}
                                      aria-pressed={active}
                                      data-active={active ? "true" : "false"}
                                      title={option.title}
                                      onClick={() =>
                                        handleSelectSpecialistSort(option.mode)
                                      }
                                      className={cn(
                                        "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                                        active
                                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                          : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#1e293b] dark:text-slate-200",
                                      )}
                                    >
                                      {option.label}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                            <Link
                              href="/agents"
                              className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:underline"
                              style={{ color: "var(--al-gold)" }}
                            >
                              Manage agents{" "}
                              <ArrowRight className="size-4" aria-hidden />
                            </Link>
                          </div>
                        </div>
                        <div className="grid gap-4 lg:grid-cols-2">
                          {sortedAgentItems.map((agent) => (
                            <AgentLane
                              key={agent.id}
                              agent={agent}
                              card={byAgent.get(agent.id)}
                              latestRun={runsByAgent.get(agent.id)}
                              ticker={visibleTicker}
                              loading={agents.isLoading || signals.isLoading}
                              enabled={!disabledAgentIds.has(agent.id)}
                              onToggleEnabled={() => toggleAgent(agent.id)}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Concise 1-click quick-switch footer for deeper tabs */}
                      <div
                        data-testid="desk-overview-quick-switch"
                        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-white px-4 py-3 shadow-[var(--al-shadow-premium)] dark:border-slate-700 dark:bg-[#161e2e]"
                      >
                        <span
                          className="text-xs font-semibold"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Go deeper on {activeTickerSymbol || visibleTicker}
                        </span>
                        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="desk-quick-open-dossier"
                            onClick={() => handleSelectWorkspaceTab("dossier")}
                            className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
                          >
                            <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>Open Full Dossier</span>
                            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            data-testid="desk-quick-open-plan"
                            onClick={() => handleSelectWorkspaceTab("plan")}
                            className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-200"
                          >
                            <Scale className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>Plan Trade &amp; Risk</span>
                            <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </>
                  ) : null}

                  {activeWorkspaceTab === "dossier" ? (
                    <>
                      {/* Stage 2 — On-demand Full Research Dossier & Audit Proof Ledger */}
                      <div id="full-research-dossier" className="scroll-mt-28">
                        <div
                          id="research-dossier-panel"
                          className="scroll-mt-28"
                        >
                          <FullResearchDossierPanel
                            ticker={visibleTicker}
                            hasStage1Cards={liveCards.length > 0}
                          />
                        </div>
                      </div>

                      <MarketNewsPanel
                        ticker={visibleTicker}
                        cards={enrichedCards}
                      />

                      <div
                        id="trust-checklist"
                        className={cn(
                          "scroll-mt-24",
                          liveCards.length === 0 &&
                            "opacity-45 grayscale transition-opacity",
                        )}
                      >
                        <TrustChecklist checks={trust.checks} />
                      </div>

                      <div
                        className={cn(
                          liveCards.length === 0 &&
                            "opacity-45 grayscale transition-opacity",
                        )}
                      >
                        <DecisionBrief
                          cards={prioritizedCards}
                          mode={decisionMode}
                          trust={trust}
                        />
                      </div>

                      <div
                        className={cn(
                          liveCards.length === 0 &&
                            "opacity-45 grayscale transition-opacity",
                        )}
                      >
                        <ChiefVerdictPanel
                          ticker={visibleTicker}
                          totalAgents={agentItems.length}
                          data={activeVerdict}
                          isPending={chiefVerdict.isPending}
                          error={
                            chiefVerdict.isError &&
                            chiefVerdict.variables != null &&
                            normalizeTicker(chiefVerdict.variables) ===
                              normalizeTicker(visibleTicker)
                              ? chiefVerdict.error
                              : null
                          }
                          onGenerate={() => chiefVerdict.mutate(visibleTicker)}
                          showHorizons={!hasDeskHorizons}
                        />
                      </div>
                    </>
                  ) : null}

                  {activeWorkspaceTab === "plan" ? (
                    <>
                      {/* Sleep-Well Trade Plan, Position Sizer & Anti-FOMO Guardrail */}
                      {priceLevels.spotPrice != null ? (
                        <TradeDisciplinePlanner
                          ticker={visibleTicker}
                          currencyPrefix={
                            priceLevels.currency === "HKD" ||
                            visibleTicker.toUpperCase().endsWith(".HK")
                              ? "HK$"
                              : "$"
                          }
                          spot={priceLevels.spotPrice}
                          sma20={priceLevels.sma20}
                          sma50={priceLevels.sma50}
                          support={
                            priceLevels.supportPrice ??
                            (priceLevels.invalidationPrice != null &&
                            priceLevels.invalidationPrice < priceLevels.spotPrice
                              ? priceLevels.invalidationPrice
                              : null)
                          }
                          resistance={priceLevels.resistancePrice}
                          rsi14={plannerRsi14}
                          consensusSignal={
                            trust.posture === "NONE" ? "NEUTRAL" : trust.posture
                          }
                          evidenceScorePct={
                            averageConfidence ??
                            (liveCards.length > 0 ? trust.evidenceScore : null)
                          }
                        />
                      ) : (
                        <section
                          id="trade-discipline-planner"
                          data-testid="trade-plan-empty-note"
                          className="scroll-mt-28 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 text-sm shadow-[var(--al-shadow-premium)]"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Run the board to unlock entry, stop, and position sizing for{" "}
                          <span className="font-mono font-semibold text-foreground">
                            {activeTickerSymbol || visibleTicker}
                          </span>
                          .
                        </section>
                      )}

                      {/* 6-Angle Institutional Factor Matrix */}
                      {liveCards.length > 0 ? (
                        <FactorAngleMatrix
                          ticker={visibleTicker}
                          cards={enrichedCards}
                          agents={agentItems}
                          priceLevels={priceLevels}
                          priceRow={plannerPriceRow}
                          technicalRow={plannerTechnicalRow}
                          ecosystemPeers={factorEcosystemPeers}
                          currencyPrefix={
                            priceLevels.currency === "HKD" ||
                            visibleTicker.toUpperCase().endsWith(".HK")
                              ? "HK$"
                              : "$"
                          }
                        />
                      ) : null}

                      {hasDeskHorizons ? (
                        <HorizonCard
                          horizons={deskHorizons}
                          title="Multi-horizon trajectory"
                          ticker={visibleTicker}
                        />
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      {/* Sector overview — sector mode only (the Sectors page, embedded here) */}
      {scope === "sector" ? (
        <section className="space-y-3">
          <div>
            <div className="al-eyebrow">Sector overview</div>
            <h2 className="mt-1 text-xl">Market structure · {selectedSector?.name ?? "sectors"}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              Run sector synthesis above for a macro and constituent read.
            </p>
          </div>
          <SectorPulse />
        </section>
      ) : null}
    </div>
  );
}
