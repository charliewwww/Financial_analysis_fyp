"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, Layers, MessageSquare, MessageSquareText, NotebookPen } from "lucide-react";

import { openEvidenceChat, type OpenEvidenceChatDetail } from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  normalizeSupplyChainRipple,
  type SupplyChainRippleDirection,
} from "@/lib/citations";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { NOISY_SUPPLY_CHAIN_ENTITIES } from "@/components/SignalCard";
import type { ExtractedPriceLevels } from "@/lib/price-levels";
import {
  isMeaningfulText,
  normalizeConfidenceToPct,
  sourceIdentity,
  validationSummary,
} from "@/lib/trust";
import { cn } from "@/lib/utils";
import type { AgentSummary, Signal, SignalCard, SignalSource } from "@/types/api";

export type FactorGrade = "A" | "A-" | "B+" | "B" | "C+" | "C" | "D";

export type FactorAngleId =
  | "supply-chain"
  | "technical-momentum"
  | "valuation-margin"
  | "risk-invalidation"
  | "filing-citations"
  | "evidence-audit";

export interface FactorAngleRow {
  id: FactorAngleId;
  label: string;
  grade: FactorGrade;
  score: number;
  read: string;
  targetIds: string[];
  cardId: number | null;
  signal?: Signal | null;
}

export type FactorTensionMode = "split" | "aligned" | "caution";

export interface FactorTensionSummary {
  mode: FactorTensionMode;
  badge: string;
  comparison: string;
  headline: string;
  strongest: FactorAngleRow;
  weakest: FactorAngleRow;
  constructiveCount: number;
  bearishCount: number;
  prompt: string;
}

export interface ComputedFactorMatrix {
  compositeScore: number;
  compositeGrade: FactorGrade;
  rows: FactorAngleRow[];
}

export type FactorAxisFilter = "all" | "strengths" | "watch";

export function filterFactorAngleRows(
  rows: readonly FactorAngleRow[],
  filter: FactorAxisFilter,
): FactorAngleRow[] {
  if (filter === "strengths") {
    return rows.filter((row) => row.score >= 75);
  }
  if (filter === "watch") {
    return rows.filter((row) => row.score < 65);
  }
  return [...rows];
}

export type FactorAxisSortMode = "default" | "strongest" | "weakest";

export type FactorGradeBucket = "A" | "B" | "C" | "D";

export interface FactorGradeDistribution {
  total: number;
  counts: Record<FactorGradeBucket, number>;
  strongestAxis: FactorAngleRow | null;
  weakestAxis: FactorAngleRow | null;
}

function normalizeFactorGradeBucket(grade: FactorGrade): FactorGradeBucket {
  if (grade === "A" || grade === "A-") return "A";
  if (grade === "B+" || grade === "B") return "B";
  if (grade === "C+" || grade === "C") return "C";
  return "D";
}

/**
 * Pure helper computing normalized 4-bucket (A/B/C/D) grade counts alongside
 * deterministic strongest and weakest axes (first-item tie-break).
 */
export function computeFactorGradeDistribution(
  rows: readonly FactorAngleRow[],
): FactorGradeDistribution {
  const counts: Record<FactorGradeBucket, number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
  };
  if (rows.length === 0) {
    return {
      total: 0,
      counts,
      strongestAxis: null,
      weakestAxis: null,
    };
  }

  let strongestAxis: FactorAngleRow | null = null;
  let weakestAxis: FactorAngleRow | null = null;

  for (const row of rows) {
    counts[normalizeFactorGradeBucket(row.grade)] += 1;
    if (strongestAxis === null || row.score > strongestAxis.score) {
      strongestAxis = row;
    }
    if (weakestAxis === null || row.score < weakestAxis.score) {
      weakestAxis = row;
    }
  }

  return {
    total: rows.length,
    counts,
    strongestAxis,
    weakestAxis,
  };
}

/**
 * Builds a crisp, single-line, privacy-safe Evidence Chat interrogation prompt
 * covering every watch-risk factor axis (< 65) for the normalized ticker.
 */
export function buildFactorWatchRisksPrompt(
  ticker: string,
  watchRows: readonly FactorAngleRow[],
): string {
  if (watchRows.length === 0) return "";
  const activeWatchRows = watchRows.filter((row) => row.score < 65);
  if (activeWatchRows.length === 0) return "";

  const cleanSymbol = collapseWhitespace(ticker).toUpperCase() || "this ticker";
  const axisSummaries = activeWatchRows.map((row) => {
    const label = collapseWhitespace(row.label);
    const grade = collapseWhitespace(row.grade);
    const read = collapseWhitespace(row.read);
    return read
      ? `${label} (${grade}, ${row.score}/100 — ${read})`
      : `${label} (${grade}, ${row.score}/100)`;
  });

  const axisNoun = activeWatchRows.length === 1 ? "axis" : "axes";
  const dragNoun = activeWatchRows.length === 1 ? "this drag factor" : "these drag factors";

  return collapseWhitespace(
    `Audit the ${activeWatchRows.length} watch-risk factor ${axisNoun} (<65) on ${cleanSymbol}: ${axisSummaries.join("; ")}. What verified evidence or catalyst resolves ${dragNoun} before sizing?`,
  );
}

const GRADE_SPECTRUM_BUCKETS: ReadonlyArray<{
  bucket: FactorGradeBucket;
  tierLabel: string;
  barClass: string;
  dotClass: string;
  activePillClass: string;
}> = [
  {
    bucket: "A",
    tierLabel: "A-tier (80-100)",
    barClass: "bg-emerald-600 dark:bg-emerald-400",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
    activePillClass:
      "border-emerald-600/35 bg-emerald-50 text-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
  },
  {
    bucket: "B",
    tierLabel: "B-tier (65-79)",
    barClass: "bg-[var(--al-gold)]",
    dotClass: "bg-[var(--al-gold)]",
    activePillClass:
      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
  },
  {
    bucket: "C",
    tierLabel: "C-tier (48-64)",
    barClass: "bg-amber-500 dark:bg-amber-400",
    dotClass: "bg-amber-500 dark:bg-amber-400",
    activePillClass:
      "border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-[#241d0c] dark:text-amber-300",
  },
  {
    bucket: "D",
    tierLabel: "D-tier (<48)",
    barClass: "bg-rose-600 dark:bg-rose-400",
    dotClass: "bg-rose-600 dark:bg-rose-400",
    activePillClass:
      "border-rose-500/35 bg-rose-50 text-rose-800 dark:bg-[#2a1219] dark:text-rose-300",
  },
];

export function sortFactorAngleRows(
  rows: readonly FactorAngleRow[],
  sortBy: FactorAxisSortMode = "default",
): FactorAngleRow[] {
  if (sortBy === "default" || rows.length <= 1) {
    return [...rows];
  }
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const scoreDelta =
        sortBy === "strongest"
          ? b.row.score - a.row.score
          : a.row.score - b.row.score;
      return scoreDelta !== 0 ? scoreDelta : a.index - b.index;
    })
    .map(({ row }) => row);
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function escapeMarkdownCell(text: string): string {
  return collapseWhitespace(text).replaceAll("|", "\\|");
}

function truncateToNoteLimit(
  raw: string,
  maxLength = TICKER_NOTE_MAX_LENGTH,
): string {
  const collapsed = collapseWhitespace(raw);
  if (collapsed.length <= maxLength) return collapsed;
  const budget = Math.max(1, maxLength - 1);
  return `${collapsed.slice(0, budget).trimEnd()}…`;
}

/**
 * Builds a clean institutional Markdown scorecard covering all computed factor axes
 * and optional cross-desk tension spotlight.
 */
export function buildFactorMatrixMarkdown(
  symbol: string,
  matrix: ComputedFactorMatrix,
  tension?: FactorTensionSummary | null,
): string {
  const cleanSymbol = symbol.trim().toUpperCase() || "TICKER";
  const lines: string[] = [
    `# ${cleanSymbol} — 6-Axis Institutional Factor Matrix (Composite ${matrix.compositeGrade} · ${matrix.compositeScore}/100)`,
  ];

  if (tension) {
    lines.push("");
    lines.push(`> ${collapseWhitespace(tension.badge)}: ${collapseWhitespace(tension.headline)}`);
  }

  lines.push("");
  lines.push("| Angle | Grade | Score | Quantitative Read |");
  lines.push("| --- | --- | --- | --- |");
  for (const row of matrix.rows) {
    lines.push(
      `| ${escapeMarkdownCell(row.label)} | ${escapeMarkdownCell(row.grade)} | ${row.score}/100 | ${escapeMarkdownCell(row.read)} |`,
    );
  }

  return lines.join("\n");
}

/**
 * Builds a single-line private ticker notebook summary capped strictly at
 * `TICKER_NOTE_MAX_LENGTH` (200 chars), truncated cleanly with `…` if needed.
 */
export function buildFactorMatrixNoteSummary(
  symbol: string,
  matrix: ComputedFactorMatrix,
  tension?: FactorTensionSummary | null,
): string {
  const cleanSymbol = symbol.trim().toUpperCase();
  const prefix = `[6-Axis · ${matrix.compositeGrade} ${matrix.compositeScore}/100]`;
  if (!matrix.rows.length) {
    return truncateToNoteLimit(
      cleanSymbol ? `${prefix} ${cleanSymbol}` : prefix,
      TICKER_NOTE_MAX_LENGTH,
    );
  }

  const byScoreDesc = [...matrix.rows].sort((a, b) => b.score - a.score);
  const byScoreAsc = [...matrix.rows].sort((a, b) => a.score - b.score);
  const strongest = byScoreDesc[0];
  let weakest = byScoreAsc[0];
  if (weakest.id === strongest.id && byScoreAsc.length > 1) {
    weakest = byScoreAsc.find((row) => row.id !== strongest.id) ?? weakest;
  }

  const bodyParts: string[] = [];
  if (weakest.id !== strongest.id) {
    bodyParts.push(
      `Best: ${strongest.label} (${strongest.grade} ${strongest.score}) · Weakest: ${weakest.label} (${weakest.grade} ${weakest.score})`,
    );
  } else {
    bodyParts.push(`Top: ${strongest.label} (${strongest.grade} ${strongest.score})`);
  }

  if (tension?.headline) {
    const cleanHeadline = collapseWhitespace(tension.headline);
    if (cleanHeadline) {
      bodyParts.push(cleanHeadline);
    }
  }

  return truncateToNoteLimit(
    `${prefix} ${bodyParts.join(" · ")}`,
    TICKER_NOTE_MAX_LENGTH,
  );
}

export interface FactorAngleMatrixProps {
  ticker: string;
  cards: SignalCard[];
  agents: AgentSummary[];
  priceLevels?: ExtractedPriceLevels | null;
  priceRow?: Record<string, unknown> | null;
  technicalRow?: Record<string, unknown> | null;
  currencyPrefix?: string;
  ecosystemPeers?: string[];
}

export const CURATED_ECOSYSTEM_PEERS: Readonly<Record<string, readonly string[]>> = {
  NVDA: ["TSM", "AVGO", "MSFT", "AMZN"],
  TSM: ["ASML", "NVDA", "AAPL", "AMD"],
  MSFT: ["NVDA", "ANET", "VRT", "EQIX"],
  AAPL: ["TSM", "AVGO", "QCOM"],
  AMD: ["TSM", "NVDA", "AVGO", "MSFT"],
  AVGO: ["TSM", "NVDA", "META", "GOOGL"],
  ASML: ["TSM", "NVDA", "INTC", "MU"],
  AMZN: ["NVDA", "AVGO", "MRVL", "EQIX"],
  GOOGL: ["AVGO", "TSM", "NVDA", "ANET"],
  META: ["NVDA", "AVGO", "ANET", "TSM"],
  LLY: ["NVO", "TMO", "DHR"],
  "0700.HK": ["9988.HK", "3690.HK", "9618.HK"],
  "9988.HK": ["0700.HK", "9618.HK", "3690.HK"],
  "3690.HK": ["0700.HK", "9988.HK", "9618.HK"],
  "9618.HK": ["9988.HK", "0700.HK", "3690.HK"],
  "1810.HK": ["0981.HK", "TSM", "QCOM"],
  "0981.HK": ["1810.HK", "ASML", "TSM"],
  "1299.HK": ["2318.HK", "0005.HK", "0388.HK"],
};

export function getCuratedEcosystemPeers(ticker: string): string[] {
  const symbol = ticker.trim().toUpperCase();
  return [...(CURATED_ECOSYSTEM_PEERS[symbol] ?? [])];
}

type DeskRole = "supply_chain" | "momentum" | "value" | "risk";

const RIPPLE_DIRECTION_GLYPH: Record<SupplyChainRippleDirection, "▲" | "▼" | "◆"> = {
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

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(15, Math.min(98, Math.round(value)));
}

export function scoreToGrade(score: number): FactorGrade {
  if (score >= 88) return "A";
  if (score >= 80) return "A-";
  if (score >= 73) return "B+";
  if (score >= 65) return "B";
  if (score >= 57) return "C+";
  if (score >= 48) return "C";
  return "D";
}

function gradePillClass(grade: FactorGrade): string {
  if (grade === "A" || grade === "A-") {
    return "border-emerald-600/35 bg-emerald-50 text-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300";
  }
  if (grade === "B+" || grade === "B") {
    return "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";
  }
  if (grade === "C+" || grade === "C") {
    return "border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-[#241d0c] dark:text-amber-300";
  }
  return "border-rose-500/35 bg-rose-50 text-rose-800 dark:bg-[#2a1219] dark:text-rose-300";
}

function progressBarColor(score: number): string {
  if (score >= 80) return "var(--al-gold)";
  if (score >= 60) return "color-mix(in srgb, var(--al-on-surface) 60%, transparent)";
  return "var(--al-on-surface-muted)";
}

function asPositiveNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === "string") {
    const parsed = Number(value.replaceAll(",", "").trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replaceAll(",", "").trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function deskRoleForName(name: string): DeskRole | null {
  const lower = name.toLowerCase();
  if (lower.includes("supply")) return "supply_chain";
  if (lower.includes("momentum")) return "momentum";
  if (lower.includes("value")) return "value";
  if (lower.includes("risk")) return "risk";
  return null;
}

function findDeskCard(
  cards: SignalCard[],
  agents: AgentSummary[],
  role: DeskRole,
): SignalCard | null {
  const nameById = new Map(agents.map((agent) => [agent.id, agent.name] as const));
  for (const card of cards) {
    if (card.agent_id == null) continue;
    const name = nameById.get(card.agent_id) ?? "";
    if (deskRoleForName(name) === role) {
      return card;
    }
  }
  return null;
}

function statedConviction(card: SignalCard | null): number {
  if (!card) return 3;
  if (
    card.conviction_stated !== false &&
    typeof card.conviction === "number" &&
    Number.isFinite(card.conviction)
  ) {
    return Math.max(1, Math.min(5, Math.round(card.conviction)));
  }
  return 3;
}

function signalBaseScore(signal: Signal, conviction: number): number {
  if (signal === "BULLISH") return 60 + conviction * 6;
  if (signal === "NEUTRAL") return 54 + conviction * 3;
  return Math.max(24, 52 - conviction * 5);
}

function fmtSignedPct(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function fmtLevel(value: number, prefix: string): string {
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function isFilingSource(src: SignalSource): boolean {
  const blob = [
    src.source_type,
    src.domain,
    src.title,
    src.url,
    src.retrieval_method,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return (
    blob.includes("filing") ||
    blob.includes("10-q") ||
    blob.includes("10-k") ||
    blob.includes("8-k") ||
    blob.includes("edgar") ||
    blob.includes("hkex") ||
    blob.includes("page_index") ||
    blob.includes("pageindex")
  );
}

function isPageIndexSource(src: SignalSource): boolean {
  const method = (src.retrieval_method ?? "").toLowerCase();
  return (
    method.includes("page_index") ||
    method.includes("pageindex") ||
    src.page_number != null ||
    Boolean(src.section_path)
  );
}

function scanSnapshotField(
  cards: SignalCard[],
  primaryRow: Record<string, unknown> | null | undefined,
  snapshotKey: "price_snapshot" | "technical_snapshot",
  fields: string[],
  ticker: string,
): number | null {
  const normTicker = ticker.trim().toUpperCase();
  if (primaryRow) {
    for (const field of fields) {
      const val = asFiniteNumber(primaryRow[field]);
      if (val != null) return val;
    }
  }
  for (const card of cards) {
    const rows = card[snapshotKey] ?? [];
    const matching =
      rows.find(
        (r) =>
          String(r.ticker ?? r.symbol ?? "")
            .trim()
            .toUpperCase() === normTicker,
      ) ?? rows[0];
    if (!matching) continue;
    for (const field of fields) {
      const val = asFiniteNumber(matching[field]);
      if (val != null) return val;
    }
  }
  return null;
}

export function computeFactorAngleMatrix(input: {
  ticker: string;
  cards: SignalCard[];
  agents: AgentSummary[];
  priceLevels?: ExtractedPriceLevels | null;
  priceRow?: Record<string, unknown> | null;
  technicalRow?: Record<string, unknown> | null;
  currencyPrefix?: string;
  ecosystemPeers?: string[];
}): ComputedFactorMatrix | null {
  const { ticker, cards, agents, priceLevels, priceRow, technicalRow } = input;
  if (!cards.length) return null;

  const symbol = ticker.trim().toUpperCase();
  const isHk = input.currencyPrefix === "HK$" || symbol.endsWith(".HK");
  const prefix = isHk ? "HK$" : input.currencyPrefix || "$";
  const leadCardId = cards[0]?.id ?? null;

  const supplyCard = findDeskCard(cards, agents, "supply_chain");
  const momentumCard = findDeskCard(cards, agents, "momentum");
  const valueCard = findDeskCard(cards, agents, "value");
  const riskCard = findDeskCard(cards, agents, "risk");

  const spot =
    priceLevels?.spotPrice ??
    asPositiveNumber(priceRow?.price) ??
    asPositiveNumber(priceRow?.current_price) ??
    asPositiveNumber(technicalRow?.current_price) ??
    asPositiveNumber(
      scanSnapshotField(cards, priceRow, "price_snapshot", ["price", "current_price"], symbol),
    );
  const sma20 =
    priceLevels?.sma20 ??
    asPositiveNumber(
      scanSnapshotField(cards, technicalRow, "technical_snapshot", ["sma_20", "sma20"], symbol),
    );
  const sma50 =
    priceLevels?.sma50 ??
    asPositiveNumber(
      scanSnapshotField(cards, technicalRow, "technical_snapshot", ["sma_50", "sma50"], symbol),
    );
  const support =
    priceLevels?.supportPrice ??
    asPositiveNumber(
      scanSnapshotField(
        cards,
        technicalRow,
        "technical_snapshot",
        ["support_level", "support"],
        symbol,
      ),
    );
  const resistance =
    priceLevels?.resistancePrice ??
    asPositiveNumber(
      scanSnapshotField(
        cards,
        technicalRow,
        "technical_snapshot",
        ["resistance_level", "resistance"],
        symbol,
      ),
    );
  const rsi14 = scanSnapshotField(
    cards,
    technicalRow,
    "technical_snapshot",
    ["rsi_14", "rsi", "rsi14"],
    symbol,
  );
  const peRatio = asPositiveNumber(
    scanSnapshotField(cards, priceRow, "price_snapshot", ["pe_ratio", "pe"], symbol),
  );

  // 1. Supply Chain & Moat
  const seenRipples = new Set<string>();
  const ripples: Array<{
    ticker: string;
    direction: "▲" | "▼" | "◆";
    polarity: SupplyChainRippleDirection;
    reason: string;
  }> = [];
  for (const card of cards) {
    for (const imp of card.supply_chain_impact ?? []) {
      const normalized = normalizeSupplyChainRipple(imp);
      const rawTicker = normalized.ticker;
      const upperTicker = rawTicker.toUpperCase();
      if (!rawTicker || upperTicker === symbol || isNoisySupplyChainEntity(rawTicker)) {
        continue;
      }
      const displayTicker = /^[a-z0-9.-]+$/.test(rawTicker) ? upperTicker : rawTicker;
      const key = `${upperTicker}|${normalized.direction}`;
      if (seenRipples.has(key)) continue;
      seenRipples.add(key);
      ripples.push({
        ticker: displayTicker,
        direction: RIPPLE_DIRECTION_GLYPH[normalized.direction],
        polarity: normalized.direction,
        reason: normalized.reason,
      });
    }
  }
  const explicitPeerMap = new Map<string, string>();
  for (const r of ripples) {
    const upper = r.ticker.toUpperCase();
    if (!explicitPeerMap.has(upper)) explicitPeerMap.set(upper, r.ticker);
  }
  const explicitPeerTickers = Array.from(explicitPeerMap.values());
  const propPeers = (input.ecosystemPeers ?? [])
    .map((peer) => peer.trim().toUpperCase())
    .filter((peer) => Boolean(peer) && peer !== symbol);
  const fallbackPeers =
    explicitPeerTickers.length === 0 && propPeers.length === 0
      ? (CURATED_ECOSYSTEM_PEERS[symbol] ?? []).filter((peer) => peer !== symbol)
      : [];
  const mergedPeersMap = new Map<string, string>();
  for (const peer of [...explicitPeerTickers, ...propPeers, ...fallbackPeers]) {
    const upper = peer.toUpperCase();
    if (!mergedPeersMap.has(upper)) mergedPeersMap.set(upper, peer);
  }
  const mergedPeers = Array.from(mergedPeersMap.values());

  const tailwindCount = ripples.filter((r) => r.polarity === "positive").length;
  const headwindCount = ripples.filter((r) => r.polarity === "negative").length;
  const supplyConv = statedConviction(supplyCard);
  const supplyRaw = supplyCard
    ? signalBaseScore(supplyCard.signal, supplyConv) +
      (ripples.length > 0 ? 5 : mergedPeers.length > 0 ? 4 : 0) +
      (tailwindCount > headwindCount ? 3 : headwindCount > tailwindCount ? -3 : 0)
    : 56 + Math.min(16, (ripples.length > 0 ? ripples.length : mergedPeers.length) * 4);
  const supplyScore = clampScore(supplyRaw);
  const ripplePreview = ripples
    .slice(0, 2)
    .map((r) => `${r.direction} ${r.ticker}`)
    .join(", ");
  const peerPreview = mergedPeers.slice(0, 4).join(", ");
  const showExplicitRipples =
    ripples.length > 0 && propPeers.length === 0;
  const supplyRead = supplyCard
    ? `${supplyCard.signal} ${supplyConv}/5 · ${
        showExplicitRipples
          ? `${ripples.length} ripple${ripples.length === 1 ? "" : "s"} (${ripplePreview})`
          : mergedPeers.length > 0
            ? `${mergedPeers.length} ecosystem peer${mergedPeers.length === 1 ? "" : "s"} (${peerPreview})`
            : "Explore supply-chain map"
      }`
    : showExplicitRipples
      ? `${ripples.length} supply-chain ripple${ripples.length === 1 ? "" : "s"} (${ripplePreview})`
      : mergedPeers.length > 0
        ? `${mergedPeers.length} ecosystem peer${mergedPeers.length === 1 ? "" : "s"} (${peerPreview})`
        : "Awaiting Supply Chain specialist card";

  // 2. Technical Momentum
  const momConv = statedConviction(momentumCard);
  const sma20Spread =
    spot != null && sma20 != null && sma20 > 0 ? ((spot - sma20) / sma20) * 100 : null;
  const sma50Spread =
    spot != null && sma50 != null && sma50 > 0 ? ((spot - sma50) / sma50) * 100 : null;
  let momRaw = momentumCard ? signalBaseScore(momentumCard.signal, momConv) : 56;
  if (sma20Spread != null) momRaw += sma20Spread >= 0 ? 5 : -5;
  if (sma50Spread != null) momRaw += sma50Spread >= 0 ? 7 : -7;
  if (rsi14 != null) {
    if (rsi14 >= 45 && rsi14 <= 66) momRaw += 4;
    else if (rsi14 > 70) momRaw -= 6;
    else if (rsi14 < 32) momRaw -= 2;
  }
  const momScore = clampScore(momRaw);
  const rsiRegime =
    rsi14 == null
      ? null
      : rsi14 > 70
        ? "Overbought"
        : rsi14 < 35
          ? "Oversold"
          : rsi14 >= 48 && rsi14 <= 65
            ? "Calm"
            : "Neutral";
  const momParts: string[] = [];
  if (momentumCard) momParts.push(`${momentumCard.signal} ${momConv}/5`);
  if (sma20Spread != null && sma50Spread != null) {
    momParts.push(`${fmtSignedPct(sma20Spread)} vs 20d · ${fmtSignedPct(sma50Spread)} vs 50d SMA`);
  } else if (sma50Spread != null) {
    momParts.push(`${fmtSignedPct(sma50Spread)} vs 50d SMA`);
  } else if (sma20Spread != null) {
    momParts.push(`${fmtSignedPct(sma20Spread)} vs 20d SMA`);
  }
  if (rsi14 != null && rsiRegime) {
    momParts.push(`RSI ${rsi14.toFixed(1)} (${rsiRegime})`);
  }
  const momRead =
    momParts.length > 0 ? momParts.join(" · ") : "Awaiting moving-average & RSI telemetry";

  // 3. Valuation Margin
  const valConv = statedConviction(valueCard);
  const earningsYield = peRatio != null && peRatio > 0 ? 100 / peRatio : null;
  let valRaw = valueCard ? signalBaseScore(valueCard.signal, valConv) : 58;
  if (peRatio != null) {
    if (peRatio <= 18) valRaw += 10;
    else if (peRatio <= 28) valRaw += 4;
    else if (peRatio > 45) valRaw -= 8;
  }
  const valScore = clampScore(valRaw);
  const valParts: string[] = [];
  if (valueCard) valParts.push(`${valueCard.signal} ${valConv}/5`);
  if (peRatio != null && earningsYield != null) {
    valParts.push(`${peRatio.toFixed(1)}x trailing P/E (${earningsYield.toFixed(1)}% E/P yield)`);
  } else {
    valParts.push("Trailing P/E telemetry pending");
  }
  const valRead = valParts.join(" · ");

  // 4. Risk & Invalidation
  const riskConv = statedConviction(riskCard);
  const stopRef =
    support != null && sma50 != null
      ? Math.min(support, sma50)
      : (support ??
        (priceLevels?.invalidationPrice != null &&
        spot != null &&
        priceLevels.invalidationPrice < spot
          ? priceLevels.invalidationPrice
          : null) ??
        sma50);
  const stopDistPct =
    spot != null && stopRef != null && stopRef < spot
      ? ((spot - stopRef) / spot) * 100
      : null;
  const rrRatio =
    spot != null &&
    stopRef != null &&
    resistance != null &&
    stopRef < spot &&
    resistance > spot
      ? (resistance - spot) / (spot - stopRef)
      : null;
  let riskRaw = 56;
  if (riskCard) {
    if (isMeaningfulText(riskCard.key_risk)) riskRaw += 8;
    if (riskCard.signal === "BULLISH") riskRaw += 8;
    else if (riskCard.signal === "NEUTRAL") riskRaw += 4;
    else if (riskCard.signal === "BEARISH") riskRaw -= riskConv >= 4 ? 10 : 4;
  }
  if (rrRatio != null) {
    if (rrRatio >= 2.0) riskRaw += 16;
    else if (rrRatio >= 1.5) riskRaw += 10;
    else if (rrRatio >= 1.0) riskRaw += 4;
    else riskRaw -= 8;
  }
  if (stopDistPct != null) {
    if (stopDistPct <= 6.5) riskRaw += 8;
    else if (stopDistPct <= 11.0) riskRaw += 4;
    else if (stopDistPct > 16.0) riskRaw -= 6;
  }
  const riskScore = clampScore(riskRaw);
  const riskParts: string[] = [];
  if (riskCard) riskParts.push(`${riskCard.signal} ${riskConv}/5`);
  if (stopDistPct != null && stopRef != null) {
    riskParts.push(`Stop -${stopDistPct.toFixed(1)}% (${fmtLevel(stopRef, prefix)})`);
  }
  if (rrRatio != null) {
    riskParts.push(`${rrRatio.toFixed(1)}:1 R:R`);
  } else if (riskParts.length <= 1) {
    riskParts.push("Stop/R:R structure pending");
  }
  const riskRead = riskParts.join(" · ");

  // 5. Filing & Citation Depth
  const seenSources = new Set<string>();
  const uniqueSources: SignalSource[] = [];
  for (const card of cards) {
    for (const src of card.sources ?? []) {
      const key = `${(src.url ?? "").trim().toLowerCase()}|${(src.title ?? "").trim().toLowerCase()}`;
      if (!key.replace("|", "") || seenSources.has(key)) continue;
      seenSources.add(key);
      uniqueSources.push(src);
    }
  }
  const verifiedSources = uniqueSources.filter((s) => s.verified !== false).length;
  const domainCount = new Set(uniqueSources.map(sourceIdentity).filter(Boolean)).size;
  const filingSources = uniqueSources.filter(isFilingSource);
  const pageIndexCount = filingSources.filter(isPageIndexSource).length;
  const filingRaw =
    Math.min(45, verifiedSources * 10) +
    Math.min(25, domainCount * 8) +
    (filingSources.length > 0 ? 20 : 0) +
    (pageIndexCount > 0 ? 10 : 0);
  const filingScore = clampScore(filingRaw);
  const filingAuthority = isHk ? "HKEX" : "SEC";
  const filingRead =
    pageIndexCount > 0
      ? `${verifiedSources} verified source${verifiedSources === 1 ? "" : "s"} (${domainCount} domain${domainCount === 1 ? "" : "s"}) · ${pageIndexCount} ${filingAuthority} PageIndex citation${pageIndexCount === 1 ? "" : "s"}`
      : filingSources.length > 0
        ? `${verifiedSources} verified source${verifiedSources === 1 ? "" : "s"} (${domainCount} domain${domainCount === 1 ? "" : "s"}) · ${filingSources.length} ${filingAuthority} filing${filingSources.length === 1 ? "" : "s"}`
        : `${verifiedSources} verified source${verifiedSources === 1 ? "" : "s"} (${domainCount} domain${domainCount === 1 ? "" : "s"}) · 0 ${filingAuthority} filings attached`;

  // 6. Evidence & Audit Rigor
  const confValues = cards
    .map((c) => normalizeConfidenceToPct(c.confidence))
    .filter((v): v is number => v != null);
  const avgEvidencePct = confValues.length
    ? Math.round(confValues.reduce((sum, v) => sum + v, 0) / confValues.length)
    : null;
  let passedDesks = 0;
  const dedupClaims = new Map<string, boolean>();
  let fallbackTotalClaims = 0;
  let fallbackVerifiedClaims = 0;
  for (const card of cards) {
    const val = validationSummary(card);
    const rawScore = (card.validation_score ?? "").toUpperCase();
    const deskPassed =
      !val.failed &&
      (rawScore.includes("PASS") ||
        (val.total > 0 && val.verified >= Math.ceil(val.total * 0.5)));
    if (deskPassed) passedDesks += 1;

    const claims = card.numerical_claims ?? [];
    if (claims.length > 0) {
      for (const item of claims) {
        const normalized = (item.claim ?? "").trim().replace(/\s+/g, " ").toLowerCase();
        if (!normalized) continue;
        const prevVerified = dedupClaims.get(normalized) ?? false;
        dedupClaims.set(normalized, prevVerified || Boolean(item.verified));
      }
    } else if (val.total > 0) {
      fallbackTotalClaims = Math.max(fallbackTotalClaims, val.total);
      fallbackVerifiedClaims = Math.max(fallbackVerifiedClaims, val.verified);
    }
  }
  const totalClaims = dedupClaims.size > 0 ? dedupClaims.size : fallbackTotalClaims;
  const verifiedClaims =
    dedupClaims.size > 0
      ? Array.from(dedupClaims.values()).filter(Boolean).length
      : Math.min(fallbackVerifiedClaims, fallbackTotalClaims);
  const passRatioPct = Math.round((passedDesks / cards.length) * 100);
  const auditRaw =
    avgEvidencePct != null
      ? avgEvidencePct * 0.65 + passRatioPct * 0.35
      : passRatioPct;
  const auditScore = clampScore(auditRaw);
  const auditParts: string[] = [];
  if (avgEvidencePct != null) auditParts.push(`${avgEvidencePct}% avg evidence`);
  auditParts.push(`${passedDesks}/${cards.length} desks passed`);
  if (totalClaims > 0) auditParts.push(`${verifiedClaims}/${totalClaims} claims audited`);
  const auditRead = auditParts.join(" · ");

  const rows: FactorAngleRow[] = [
    {
      id: "supply-chain",
      label: "Supply Chain & Moat",
      grade: scoreToGrade(supplyScore),
      score: supplyScore,
      read: supplyRead,
      targetIds: ["specialist-debate-matrix", "research-dossier-panel"],
      cardId: supplyCard?.id ?? leadCardId,
      signal: supplyCard?.signal ?? null,
    },
    {
      id: "technical-momentum",
      label: "Technical Momentum",
      grade: scoreToGrade(momScore),
      score: momScore,
      read: momRead,
      targetIds: ["price-level-ruler", "trade-discipline-planner", "specialist-debate-matrix"],
      cardId: momentumCard?.id ?? leadCardId,
      signal: momentumCard?.signal ?? null,
    },
    {
      id: "valuation-margin",
      label: "Valuation Margin",
      grade: scoreToGrade(valScore),
      score: valScore,
      read: valRead,
      targetIds: ["research-dossier-panel", "specialist-debate-matrix"],
      cardId: valueCard?.id ?? leadCardId,
      signal: valueCard?.signal ?? null,
    },
    {
      id: "risk-invalidation",
      label: "Risk & Invalidation",
      grade: scoreToGrade(riskScore),
      score: riskScore,
      read: riskRead,
      targetIds: ["trade-discipline-planner", "specialist-debate-matrix"],
      cardId: riskCard?.id ?? leadCardId,
      signal: riskCard?.signal ?? null,
    },
    {
      id: "filing-citations",
      label: "Filing & Citation Depth",
      grade: scoreToGrade(filingScore),
      score: filingScore,
      read: filingRead,
      targetIds: ["research-dossier-panel", "trust-checklist"],
      cardId: leadCardId,
      signal: null,
    },
    {
      id: "evidence-audit",
      label: "Evidence & Audit Rigor",
      grade: scoreToGrade(auditScore),
      score: auditScore,
      read: auditRead,
      targetIds: ["trust-checklist", "research-dossier-panel"],
      cardId: leadCardId,
      signal: null,
    },
  ];

  const compositeScore = Math.round(
    rows.reduce((sum, row) => sum + row.score, 0) / rows.length,
  );
  const compositeGrade = scoreToGrade(compositeScore);

  return {
    compositeScore,
    compositeGrade,
    rows,
  };
}

const SHORT_ANGLE_LABEL: Record<FactorAngleId, string> = {
  "supply-chain": "Supply Chain",
  "technical-momentum": "Momentum",
  "valuation-margin": "Valuation",
  "risk-invalidation": "Risk",
  "filing-citations": "Filings",
  "evidence-audit": "Evidence",
};

function shortAngleName(row: FactorAngleRow): string {
  return SHORT_ANGLE_LABEL[row.id] ?? row.label;
}

function inferRowSignal(row: FactorAngleRow): Signal | null {
  if (row.signal) return row.signal;
  const upper = row.read.trim().toUpperCase();
  if (upper.startsWith("BULLISH")) return "BULLISH";
  if (upper.startsWith("BEARISH")) return "BEARISH";
  if (upper.startsWith("NEUTRAL")) return "NEUTRAL";
  return null;
}

function dragActionCue(angleId: FactorAngleId): string {
  switch (angleId) {
    case "risk-invalidation":
      return "verify stop discipline before sizing.";
    case "valuation-margin":
      return "stress-test multiple & margin-of-safety before sizing.";
    case "technical-momentum":
      return "confirm trend reclaim before adding exposure.";
    case "supply-chain":
      return "verify supply-chain ripple exposure before sizing.";
    case "filing-citations":
    case "evidence-audit":
      return "verify primary filing & claim evidence before sizing.";
  }
}

function joinAnglePair(rows: FactorAngleRow[]): string {
  if (rows.length >= 2) {
    return `${shortAngleName(rows[0])} & ${shortAngleName(rows[1])}`;
  }
  return rows[0] ? shortAngleName(rows[0]) : "";
}

/**
 * Pure helper summarizing the sharpest cross-desk edge or tension across the
 * 6 computed factor angles, plus a tailored Co-Pilot debate prompt.
 */
export function summarizeFactorTension(
  angles: FactorAngleRow[],
  ticker?: string,
): FactorTensionSummary | null {
  if (!angles.length) return null;

  const symbol = (ticker ?? "").trim().toUpperCase();
  const targetLabel = symbol || "this ticker";

  const bullish = angles
    .filter((row) => inferRowSignal(row) === "BULLISH")
    .sort((a, b) => b.score - a.score);
  const bearish = angles
    .filter((row) => inferRowSignal(row) === "BEARISH")
    .sort((a, b) => a.score - b.score);
  const constructive = angles
    .filter((row) => {
      const stance = inferRowSignal(row);
      if (stance === "BULLISH") return true;
      if (stance === "BEARISH") return false;
      if (stance === "NEUTRAL") return row.score >= 78;
      return row.score >= 73;
    })
    .sort((a, b) => b.score - a.score);
  const weak = angles
    .filter((row) => row.score < 57)
    .sort((a, b) => a.score - b.score);

  const byScoreDesc = [...angles].sort((a, b) => b.score - a.score);
  const byScoreAsc = [...angles].sort((a, b) => a.score - b.score);

  const strongest = bullish[0] ?? constructive[0] ?? byScoreDesc[0];
  let weakest = bearish[0] ?? byScoreAsc[0];
  if (weakest.id === strongest.id && byScoreAsc.length > 1) {
    weakest = byScoreAsc.find((row) => row.id !== strongest.id) ?? weakest;
  }

  // 1. Explicit directional clash (Bullish vs Bearish)
  if (bullish.length > 0 && bearish.length > 0) {
    const bullPair = joinAnglePair(bullish);
    const bearPair = joinAnglePair(bearish);
    const cue = dragActionCue(weakest.id);
    return {
      mode: "split",
      badge: "Desk Tension",
      comparison: `${shortAngleName(strongest)} vs ${shortAngleName(weakest)}`,
      headline: `Sharpest tension: Bullish ${bullPair} vs Bearish ${bearPair} — ${cue}`,
      strongest,
      weakest,
      constructiveCount: constructive.length,
      bearishCount: bearish.length,
      prompt: `Reconcile the sharpest desk tension on ${targetLabel}: Bullish ${bullPair} vs Bearish ${bearPair} (${weakest.read}). Which side carries stronger verified evidence, and what invalidation stop settles the debate?`,
    };
  }

  // 2. Constructive thesis vs material factor drag (C/D score divergence >= 20 pts)
  if (
    constructive.length > 0 &&
    weak.length > 0 &&
    strongest.score - weakest.score >= 20 &&
    bearish.length === 0
  ) {
    const cue = dragActionCue(weakest.id);
    return {
      mode: "split",
      badge: "Factor Tension",
      comparison: `${shortAngleName(strongest)} vs ${shortAngleName(weakest)}`,
      headline: `Sharpest tension: Constructive ${shortAngleName(strongest)} (${strongest.grade}) vs weak ${shortAngleName(weakest)} (${weakest.grade}) — ${cue}`,
      strongest,
      weakest,
      constructiveCount: constructive.length,
      bearishCount: 0,
      prompt: `Stress-test the tension on ${targetLabel} between strong ${strongest.label} (${strongest.grade}, ${strongest.score}/100) and weaker ${weakest.label} (${weakest.grade}, ${weakest.score}/100). What verified evidence resolves this drag before sizing?`,
    };
  }

  // 3. Bearish / defensive consensus without bullish desk offset
  if (bearish.length > 0 && bullish.length === 0) {
    const bearPair = joinAnglePair(bearish);
    return {
      mode: "caution",
      badge: "Risk Caution",
      comparison: `${bearPair} drag`,
      headline: `Defensive setup: Bearish ${bearPair} (${weakest.grade}) with no bullish desk offset — defend stop levels before sizing.`,
      strongest,
      weakest,
      constructiveCount: constructive.length,
      bearishCount: bearish.length,
      prompt: `Audit the bearish setup on ${targetLabel} (${bearPair}, ${weakest.read}). What concrete catalyst or technical reclaim would invalidate the bear case?`,
    };
  }

  // 4. High-alignment constructive setup (4+ constructive angles, zero bearish, no weak drag)
  if (constructive.length >= 4 && bearish.length === 0 && weak.length === 0) {
    const momRow = angles.find((row) => row.id === "technical-momentum");
    const filingRow = angles.find((row) => row.id === "filing-citations");
    const auditRow = angles.find((row) => row.id === "evidence-audit");
    const cleanTechAndEvidence =
      (momRow?.score ?? 0) >= 73 &&
      ((filingRow?.score ?? 0) >= 73 || (auditRow?.score ?? 0) >= 73);

    const headline = cleanTechAndEvidence
      ? `High-alignment setup: ${constructive.length}/${angles.length} angles constructive with clean technical & evidence backing.`
      : `High-alignment setup: ${constructive.length}/${angles.length} angles constructive, led by ${shortAngleName(strongest)} (${strongest.grade}) with ${shortAngleName(weakest)} (${weakest.grade}) as watchpoint.`;

    return {
      mode: "aligned",
      badge: "High Alignment",
      comparison: `${shortAngleName(strongest)} leads · ${shortAngleName(weakest)} watch`,
      headline,
      strongest,
      weakest,
      constructiveCount: constructive.length,
      bearishCount: 0,
      prompt: `Challenge the high-alignment setup on ${targetLabel} (${constructive.length}/${angles.length} constructive angles, led by ${strongest.label} ${strongest.grade}). What hidden risk in ${weakest.label} (${weakest.grade}) could still break the thesis?`,
    };
  }

  // 5. Balanced / neutral read
  return {
    mode: "aligned",
    badge: "Balanced Read",
    comparison: `${shortAngleName(strongest)} vs ${shortAngleName(weakest)}`,
    headline: `Balanced setup: ${shortAngleName(strongest)} (${strongest.grade}) leads while ${shortAngleName(weakest)} (${weakest.grade}) lags — await a decisive catalyst.`,
    strongest,
    weakest,
    constructiveCount: constructive.length,
    bearishCount: bearish.length,
    prompt: `Evaluate the balanced setup on ${targetLabel} where ${strongest.label} (${strongest.grade}) leads and ${weakest.label} (${weakest.grade}) lags. What catalyst would create clear directional edge?`,
  };
}

export function FactorAngleMatrix({
  ticker,
  cards,
  agents,
  priceLevels,
  priceRow,
  technicalRow,
  currencyPrefix,
  ecosystemPeers,
}: FactorAngleMatrixProps) {
  const symbol = ticker.trim().toUpperCase();
  const [activeAngleState, setActiveAngleState] = useState<{
    symbol: string;
    angleId: FactorAngleId | null;
  }>({ symbol, angleId: null });
  const [axisFilterState, setAxisFilterState] = useState<{
    symbol: string;
    filter: FactorAxisFilter;
  }>({ symbol, filter: "all" });
  const [sortState, setSortState] = useState<{
    symbol: string;
    sortBy: FactorAxisSortMode;
  }>({ symbol, sortBy: "default" });
  const [copiedSymbol, setCopiedSymbol] = useState<string | null>(null);
  const [savedNoteSymbol, setSavedNoteSymbol] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const magneticAngleProps = useMagneticPointerProps<HTMLDivElement>();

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

  const activeAngleId =
    activeAngleState.symbol === symbol ? activeAngleState.angleId : null;
  const axisFilter: FactorAxisFilter =
    axisFilterState.symbol === symbol ? axisFilterState.filter : "all";
  const axisSort: FactorAxisSortMode =
    sortState.symbol === symbol ? sortState.sortBy : "default";
  const isCopied = copiedSymbol === symbol;
  const isSavedNote = savedNoteSymbol === symbol;

  const matrix = useMemo(
    () =>
      computeFactorAngleMatrix({
        ticker,
        cards,
        agents,
        priceLevels,
        priceRow,
        technicalRow,
        currencyPrefix,
        ecosystemPeers,
      }),
    [ticker, cards, agents, priceLevels, priceRow, technicalRow, currencyPrefix, ecosystemPeers],
  );

  const tension = useMemo(
    () => (matrix ? summarizeFactorTension(matrix.rows, symbol) : null),
    [matrix, symbol],
  );

  const strengthsCount = useMemo(
    () => (matrix ? filterFactorAngleRows(matrix.rows, "strengths").length : 0),
    [matrix],
  );

  const watchRows = useMemo(
    () => (matrix ? filterFactorAngleRows(matrix.rows, "watch") : []),
    [matrix],
  );

  const watchCount = watchRows.length;

  const gradeDistribution = useMemo(
    () => computeFactorGradeDistribution(matrix ? matrix.rows : []),
    [matrix],
  );

  const visibleRows = useMemo(
    () =>
      matrix
        ? sortFactorAngleRows(
            filterFactorAngleRows(matrix.rows, axisFilter),
            axisSort,
          )
        : [],
    [matrix, axisFilter, axisSort],
  );

  if (!matrix) return null;

  function handleSelectFilter(nextFilter: FactorAxisFilter) {
    setAxisFilterState({ symbol, filter: nextFilter });
    playDeskSound("tick");
  }

  function handleSelectSort(nextSort: FactorAxisSortMode) {
    if (axisSort === nextSort) return;
    setSortState({ symbol, sortBy: nextSort });
    playDeskSound("tick");
  }

  async function handleCopyScorecard() {
    if (!matrix) return;
    const markdown = buildFactorMatrixMarkdown(symbol, matrix, tension);
    const copiedOk = await copyTextToClipboard(markdown);
    if (!copiedOk || !mountedRef.current) return;
    playDeskSound("tick");
    const targetSymbol = symbol;
    setCopiedSymbol(targetSymbol);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedSymbol((current) => (current === targetSymbol ? null : current));
      }
      copyTimerRef.current = null;
    }, 1800);
  }

  function handleSaveToNote() {
    if (!matrix || !symbol) return;
    const noteSummary = buildFactorMatrixNoteSummary(symbol, matrix, tension);
    const saved = saveTickerNote(symbol, noteSummary);
    if (!saved) return;
    playDeskSound("complete");
    const targetSymbol = symbol;
    setSavedNoteSymbol(targetSymbol);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteSymbol((current) => (current === targetSymbol ? null : current));
      }
      saveNoteTimerRef.current = null;
    }, 1800);
  }

  function handleAskTension() {
    if (!tension) return;
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: symbol,
      prompt: tension.prompt,
    };
    openEvidenceChat(detail);
  }

  function handleAskWatchRisks() {
    if (watchRows.length === 0) return;
    const prompt = buildFactorWatchRisksPrompt(symbol, watchRows);
    if (!prompt) return;
    playDeskSound("tick");
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: symbol,
      prompt,
    };
    openEvidenceChat(detail);
  }

  function handleInspectRow(row: FactorAngleRow) {
    setActiveAngleState({ symbol, angleId: row.id });
    if (typeof document !== "undefined") {
      for (const targetId of row.targetIds) {
        const target = document.getElementById(targetId);
        if (target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
      }
    }
    openEvidenceChat({ ticker: symbol, cardId: row.cardId });
  }

  const filterOptions: ReadonlyArray<{
    id: FactorAxisFilter;
    testId: string;
    label: string;
    title: string;
  }> = [
    {
      id: "all",
      testId: "factor-filter-all",
      label: `All (${matrix.rows.length})`,
      title: `Show all ${matrix.rows.length} institutional factor axes`,
    },
    {
      id: "strengths",
      testId: "factor-filter-strengths",
      label: `Strengths (${strengthsCount})`,
      title: "Focus on high-conviction axes scoring 75 or higher",
    },
    {
      id: "watch",
      testId: "factor-filter-watch",
      label: `Watchlist Risks (${watchCount})`,
      title: "Focus on watchlist risk axes scoring below 65",
    },
  ];

  const sortOptions: ReadonlyArray<{
    id: FactorAxisSortMode;
    testId: string;
    label: string;
    title: string;
  }> = [
    {
      id: "default",
      testId: "factor-sort-default",
      label: "Default",
      title: "Show factor axes in canonical institutional order",
    },
    {
      id: "strongest",
      testId: "factor-sort-strongest",
      label: "Strongest",
      title: "Sort factor axes from highest score to lowest",
    },
    {
      id: "weakest",
      testId: "factor-sort-weakest",
      label: "Weakest",
      title: "Sort factor axes from lowest score to highest",
    },
  ];

  const showSortGroup = visibleRows.length >= 2 || axisSort !== "default";

  return (
    <section
      id="factor-angle-matrix"
      data-testid="factor-angle-matrix"
      aria-label={`6-Angle Institutional Factor Matrix for ${symbol}`}
      className="al-print-block scroll-mt-24 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] md:p-5 space-y-3.5"
    >
      {/* Header */}
      <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow flex items-center gap-1.5">
            <Layers
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>MULTI-ANGLE SCORECARD · 6-Axis Institutional Check</span>
          </div>
          <h2 className="mt-1 text-base font-bold tracking-tight text-foreground md:text-lg">
            {symbol} Institutional Factor Matrix
          </h2>
          <p
            className="mt-0.5 text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Cross-desk scan across {cards.length} specialist{" "}
            {cards.length === 1 ? "lens" : "lenses"} — click any axis to inspect.
          </p>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span
            data-testid="factor-composite-grade"
            className={cn(
              "inline-block max-w-full shrink-0 rounded-full border px-3 py-1 font-mono text-xs font-bold tabular-nums",
              gradePillClass(matrix.compositeGrade),
            )}
          >
            <span>Composite {matrix.compositeGrade}</span>
            <span className="opacity-75">{" · "}{matrix.compositeScore}/100</span>
          </span>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 print:hidden">
            {watchRows.length > 0 ? (
              <button
                type="button"
                data-testid="factor-ask-watch-btn"
                data-watch-count={watchRows.length}
                onClick={handleAskWatchRisks}
                title={`Ask Evidence Chat about ${watchRows.length} ${symbol} watch-risk ${watchRows.length === 1 ? "axis" : "axes"} scoring below 65`}
                className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[var(--al-gold-container)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710]"
              >
                <MessageSquareText className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Ask Watch Risks ({watchRows.length})</span>
              </button>
            ) : null}

            <button
              type="button"
              data-testid="factor-matrix-copy-btn"
              data-copied={isCopied ? "true" : "false"}
              onClick={() => void handleCopyScorecard()}
              title={`Copy ${symbol} 6-axis institutional factor matrix as Markdown`}
              className={cn(
                "max-w-full shrink-0 whitespace-nowrap text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                isCopied
                  ? "inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-emerald-600/35 bg-emerald-50 px-2.5 py-1 text-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                  : "al-chip-btn",
              )}
            >
              {isCopied ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isCopied ? "Copied" : "Copy Scorecard"}</span>
            </button>

            <button
              type="button"
              data-testid="factor-matrix-save-note-btn"
              data-saved={isSavedNote ? "true" : "false"}
              onClick={handleSaveToNote}
              title={`Save ${symbol} 6-axis factor summary to private ticker notebook`}
              className={cn(
                "max-w-full shrink-0 whitespace-nowrap text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                isSavedNote
                  ? "inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "al-chip-btn",
              )}
            >
              {isSavedNote ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <NotebookPen
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
              )}
              <span>{isSavedNote ? "Saved" : "Save to Note"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cross-Desk Disagreement Spotlight + 1-Click Co-Pilot Debate Launch */}
      {tension ? (
        <div
          data-testid="factor-matrix-tension-strip"
          data-tension-mode={tension.mode}
          className="flex min-w-0 max-w-full flex-col gap-2.5 rounded-xl border border-l-[3px] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
          style={
            tension.mode === "split"
              ? {
                  borderTopColor: "color-mix(in srgb, var(--al-gold) 30%, var(--al-outline))",
                  borderRightColor: "color-mix(in srgb, var(--al-gold) 30%, var(--al-outline))",
                  borderBottomColor: "color-mix(in srgb, var(--al-gold) 30%, var(--al-outline))",
                  borderLeftColor: "var(--al-gold)",
                  background: "color-mix(in srgb, var(--al-gold) 6%, var(--al-surface-elevated))",
                }
              : {
                  borderTopColor: "var(--al-outline)",
                  borderRightColor: "var(--al-outline)",
                  borderBottomColor: "var(--al-outline)",
                  borderLeftColor:
                    tension.mode === "caution"
                      ? "var(--al-on-surface-muted)"
                      : "var(--al-gold)",
                  background: "var(--al-surface-elevated)",
                }
          }
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="font-mono text-[10px] font-bold uppercase tracking-wider"
                style={{
                  color:
                    tension.mode === "caution"
                      ? "var(--al-on-surface-muted)"
                      : "var(--al-gold)",
                }}
              >
                {tension.badge}
              </span>
              <span
                className="text-[10px]"
                style={{ color: "var(--al-on-surface-muted)" }}
                aria-hidden="true"
              >
                ·
              </span>
              <span
                data-testid="factor-matrix-tension-comparison"
                className="font-mono text-[10px] font-medium"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {tension.comparison}
              </span>
            </div>
            <p className="min-w-0 break-words text-xs font-medium leading-5 text-foreground [overflow-wrap:anywhere]">
              {tension.headline}
            </p>
          </div>

          <button
            type="button"
            data-testid="factor-matrix-ask-debate-btn"
            onClick={handleAskTension}
            className="al-chip-btn max-w-full shrink-0 self-start text-left text-[11px] font-semibold sm:self-center print:hidden"
            style={{
              borderColor: "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
              color: "var(--al-on-surface)",
            }}
          >
            <MessageSquare
              className="size-3 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Ask Co-Pilot About This Tension →</span>
          </button>
        </div>
      ) : null}

      {/* Axis Grade Distribution Mini-Strip */}
      {gradeDistribution.total > 0 ? (
        <div
          data-testid="factor-grade-spectrum"
          aria-label={`${symbol} axis grade distribution: ${gradeDistribution.counts.A} A, ${gradeDistribution.counts.B} B, ${gradeDistribution.counts.C} C, ${gradeDistribution.counts.D} D`}
          className="flex min-w-0 max-w-full flex-col gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-2"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              <span
                className="font-mono text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Grade Mix
              </span>
              {GRADE_SPECTRUM_BUCKETS.map((item, idx) => {
                const count = gradeDistribution.counts[item.bucket];
                return (
                  <React.Fragment key={item.bucket}>
                    {idx > 0 ? (
                      <span
                        className="text-[10px]"
                        style={{ color: "var(--al-on-surface-muted)" }}
                        aria-hidden="true"
                      >
                        ·
                      </span>
                    ) : null}
                    <span
                      data-testid={`factor-spectrum-bucket-${item.bucket}`}
                      data-count={count}
                      title={`${item.tierLabel}: ${count} of ${gradeDistribution.total} axes`}
                      className={cn(
                        "inline-flex max-w-full shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                        count > 0
                          ? item.activePillClass
                          : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] opacity-60",
                      )}
                    >
                      <span
                        className={cn("size-1.5 shrink-0 rounded-full", item.dotClass)}
                        aria-hidden="true"
                      />
                      <span>
                        {count}
                        {item.bucket}
                      </span>
                    </span>
                  </React.Fragment>
                );
              })}
            </div>

            {gradeDistribution.strongestAxis && gradeDistribution.weakestAxis ? (
              <div
                className="flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                <span
                  data-testid="factor-spectrum-lead"
                  className="min-w-0 break-words font-medium text-foreground tabular-nums"
                >
                  Lead: {gradeDistribution.strongestAxis.label} ({gradeDistribution.strongestAxis.score})
                </span>
                <span aria-hidden="true">·</span>
                <span
                  data-testid="factor-spectrum-watch"
                  className="min-w-0 break-words font-medium tabular-nums"
                >
                  Watch: {gradeDistribution.weakestAxis.label} ({gradeDistribution.weakestAxis.score})
                </span>
              </div>
            ) : null}
          </div>

          <div
            data-testid="factor-grade-spectrum-bar"
            aria-hidden="true"
            className="flex h-1.5 w-full min-w-0 overflow-hidden rounded-full"
            style={{ background: "var(--al-bar-track)" }}
          >
            {GRADE_SPECTRUM_BUCKETS.map((item) => {
              const count = gradeDistribution.counts[item.bucket];
              if (count === 0) return null;
              const widthPct = (count / gradeDistribution.total) * 100;
              return (
                <div
                  key={item.bucket}
                  data-testid={`factor-spectrum-segment-${item.bucket}`}
                  data-count={count}
                  className={cn("h-full transition-all duration-300", item.barClass)}
                  style={{ width: `${widthPct}%` }}
                />
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 1-Click Axis Focus Filter & 3-Lens Axis Sort */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 print:hidden">
        <div
          data-testid="factor-matrix-filter-group"
          role="group"
          aria-label="Filter factor axes"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          {filterOptions.map((option) => {
            const active = axisFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                data-testid={option.testId}
                data-active={active ? "true" : "false"}
                aria-pressed={active}
                title={option.title}
                onClick={() => handleSelectFilter(option.id)}
                className={cn(
                  "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  active
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
                )}
              >
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>

        {axisFilter !== "all" || showSortGroup ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {axisFilter !== "all" ? (
              <span
                className="font-mono text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Showing {visibleRows.length} of {matrix.rows.length} axes
              </span>
            ) : null}

            {showSortGroup ? (
              <div
                data-testid="factor-matrix-sort-group"
                role="group"
                aria-label="Sort factor axes"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1 print:hidden"
              >
                <span
                  className="font-mono text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Sort:
                </span>
                {sortOptions.map((option) => {
                  const active = axisSort === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-testid={option.testId}
                      data-active={active ? "true" : "false"}
                      aria-pressed={active}
                      title={option.title}
                      onClick={() => handleSelectSort(option.id)}
                      className={cn(
                        "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                        active
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
                      )}
                    >
                      <span>{option.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 6-Row Matrix */}
      <div
        className="overflow-hidden rounded-2xl border p-1.5 sm:p-2"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        {visibleRows.length === 0 ? (
          <div
            data-testid="factor-filter-empty-state"
            className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-6 text-center"
          >
            <p className="text-xs font-semibold text-foreground">
              {axisFilter === "watch"
                ? `No watchlist risk axes scoring below 65 for ${symbol}.`
                : `No strength axes scoring 75 or higher for ${symbol}.`}
            </p>
            <p
              className="max-w-md text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {axisFilter === "watch"
                ? `All ${matrix.rows.length} axes score 65/100 or higher.`
                : `No axes currently reach the ≥75 strength threshold.`}
            </p>
            <button
              type="button"
              data-testid="factor-filter-reset-btn"
              onClick={() => handleSelectFilter("all")}
              className="mt-1 inline-flex max-w-full shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[var(--al-gold-container)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a]"
            >
              Show all {matrix.rows.length} axes
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Column Labels */}
            <div
              className="hidden px-4 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider sm:grid sm:grid-cols-[180px_92px_108px_1fr_auto] sm:items-center sm:gap-3"
              style={{
                color: "var(--al-on-surface-muted)",
              }}
              aria-hidden="true"
            >
              <span>Angle</span>
              <span>Grade &amp; Score</span>
              <span>Strength</span>
              <span>Quantitative Read</span>
              <span className="text-right print:hidden">Action</span>
            </div>

            <div className="space-y-1.5">
              {visibleRows.map((row) => {
                const highlighted = activeAngleId === row.id;
                return (
                  <div
                    key={row.id}
                    data-testid={`factor-row-${row.id}`}
                    data-grade={row.grade}
                    data-score={row.score}
                    {...magneticAngleProps}
                    className={cn(
                      "al-magnetic-card flex min-w-0 max-w-full flex-col gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3.5 py-2.5 transition-colors sm:grid sm:grid-cols-[180px_92px_108px_1fr_auto] sm:items-center sm:gap-3 sm:px-4",
                      highlighted && "border-[var(--al-gold)]/55 bg-[var(--al-surface)]",
                    )}
                  >
                    {/* Row top line on mobile / Angle column on desktop */}
                    <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 sm:contents">
                      <button
                        type="button"
                        onClick={() => handleInspectRow(row)}
                        className="min-w-0 cursor-pointer text-left text-xs font-semibold text-foreground transition-colors hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:underline"
                        title={`Inspect ${row.label} section`}
                      >
                        {row.label}
                      </button>

                      {/* Grade & Score */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          data-testid={`factor-grade-${row.id}`}
                          className={cn(
                            "inline-flex min-w-[28px] justify-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums",
                            gradePillClass(row.grade),
                          )}
                        >
                          {row.grade}
                        </span>
                        <span
                          className="font-mono text-[11px] font-semibold tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {row.score}
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full"
                      style={{ background: "var(--al-bar-track)" }}
                      role="progressbar"
                      aria-label={`${row.label} score`}
                      aria-valuenow={row.score}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${row.score}%`,
                          backgroundColor: progressBarColor(row.score),
                        }}
                      />
                    </div>

                    {/* 1-Line Quantitative Read + Action triggers */}
                    <div className="flex min-w-0 items-center justify-between gap-2 sm:contents">
                      <button
                        type="button"
                        onClick={() => handleInspectRow(row)}
                        className="min-w-0 flex-1 cursor-pointer truncate text-left text-xs leading-5 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:underline print:whitespace-normal print:overflow-visible"
                        style={{ color: "var(--al-on-surface-muted)" }}
                        title={row.read}
                      >
                        {row.read}
                      </button>

                      <div className="flex shrink-0 items-center justify-end gap-1.5 print:hidden">
                        {row.id === "supply-chain" ? (
                          <Link
                            href="/supply-chain"
                            data-testid="factor-supply-chain-map-link"
                            title={`Simulate ${symbol} shock in Supply Chain Map`}
                            className="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)] hover:text-foreground print:hidden"
                            style={{
                              borderColor: "color-mix(in srgb, var(--al-gold) 36%, var(--al-outline))",
                              background: "var(--al-surface)",
                              color: "var(--al-gold)",
                            }}
                          >
                            Map →
                          </Link>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => openEvidenceChat({ ticker: symbol, cardId: row.cardId })}
                          aria-label={`Ask Evidence Chat about ${row.label} for ${symbol}`}
                          className="inline-flex shrink-0 cursor-pointer items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)] hover:text-foreground print:hidden"
                          style={{
                            borderColor: "var(--al-outline)",
                            background: "var(--al-surface)",
                            color: "var(--al-on-surface-muted)",
                          }}
                        >
                          Ask →
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
