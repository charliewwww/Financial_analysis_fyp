"use client";

import * as React from "react";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Layers } from "lucide-react";

import { openEvidenceChat } from "@/lib/chat-events";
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
}

export interface ComputedFactorMatrix {
  compositeScore: number;
  compositeGrade: FactorGrade;
  rows: FactorAngleRow[];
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

function gradePillStyle(grade: FactorGrade): React.CSSProperties {
  if (grade === "A" || grade === "A-") {
    return {
      backgroundColor: "var(--al-gold-container)",
      color: "var(--al-gold)",
      borderColor: "color-mix(in srgb, var(--al-gold) 36%, transparent)",
    };
  }
  if (grade === "B+" || grade === "B") {
    return {
      backgroundColor: "var(--al-gray-bg)",
      color: "var(--al-on-surface)",
      borderColor: "var(--al-outline)",
    };
  }
  return {
    backgroundColor: "var(--al-surface)",
    color: "var(--al-on-surface-muted)",
    borderColor: "var(--al-outline)",
  };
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
  const ripples: Array<{ ticker: string; direction: string }> = [];
  for (const card of cards) {
    for (const imp of card.supply_chain_impact ?? []) {
      const cleanTicker = (imp.ticker ?? "").trim().toUpperCase();
      if (!cleanTicker || cleanTicker === symbol) continue;
      const key = `${cleanTicker}|${imp.direction}`.toUpperCase();
      if (seenRipples.has(key)) continue;
      seenRipples.add(key);
      ripples.push({ ticker: cleanTicker, direction: imp.direction });
    }
  }
  const explicitPeerTickers = Array.from(new Set(ripples.map((r) => r.ticker)));
  const propPeers = (input.ecosystemPeers ?? [])
    .map((peer) => peer.trim().toUpperCase())
    .filter((peer) => Boolean(peer) && peer !== symbol);
  const fallbackPeers =
    explicitPeerTickers.length === 0 && propPeers.length === 0
      ? (CURATED_ECOSYSTEM_PEERS[symbol] ?? []).filter((peer) => peer !== symbol)
      : [];
  const mergedPeers = Array.from(
    new Set<string>([...explicitPeerTickers, ...propPeers, ...fallbackPeers]),
  );

  const tailwindCount = ripples.filter((r) => r.direction === "▲").length;
  const headwindCount = ripples.filter((r) => r.direction === "▼").length;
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
    },
    {
      id: "technical-momentum",
      label: "Technical Momentum",
      grade: scoreToGrade(momScore),
      score: momScore,
      read: momRead,
      targetIds: ["price-level-ruler", "trade-discipline-planner", "specialist-debate-matrix"],
      cardId: momentumCard?.id ?? leadCardId,
    },
    {
      id: "valuation-margin",
      label: "Valuation Margin",
      grade: scoreToGrade(valScore),
      score: valScore,
      read: valRead,
      targetIds: ["research-dossier-panel", "specialist-debate-matrix"],
      cardId: valueCard?.id ?? leadCardId,
    },
    {
      id: "risk-invalidation",
      label: "Risk & Invalidation",
      grade: scoreToGrade(riskScore),
      score: riskScore,
      read: riskRead,
      targetIds: ["trade-discipline-planner", "specialist-debate-matrix"],
      cardId: riskCard?.id ?? leadCardId,
    },
    {
      id: "filing-citations",
      label: "Filing & Citation Depth",
      grade: scoreToGrade(filingScore),
      score: filingScore,
      read: filingRead,
      targetIds: ["research-dossier-panel", "trust-checklist"],
      cardId: leadCardId,
    },
    {
      id: "evidence-audit",
      label: "Evidence & Audit Rigor",
      grade: scoreToGrade(auditScore),
      score: auditScore,
      read: auditRead,
      targetIds: ["trust-checklist", "research-dossier-panel"],
      cardId: leadCardId,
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
  const [activeAngleId, setActiveAngleId] = useState<FactorAngleId | null>(null);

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

  if (!matrix) return null;

  const symbol = ticker.trim().toUpperCase();

  function handleInspectRow(row: FactorAngleRow) {
    setActiveAngleId(row.id);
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

  return (
    <section
      id="factor-angle-matrix"
      data-testid="factor-angle-matrix"
      aria-label={`6-Angle Institutional Factor Matrix for ${symbol}`}
      className="al-glass al-print-block scroll-mt-24 max-w-full overflow-hidden p-4 md:p-5 space-y-3.5"
    >
      {/* Header */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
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
            3-second cross-desk scan across {cards.length} specialist{" "}
            {cards.length === 1 ? "lens" : "lenses"} — click any axis to jump or interrogate.
          </p>
        </div>

        <span
          data-testid="factor-composite-grade"
          className="inline-block shrink-0 rounded-full border px-3 py-1 font-mono text-xs font-bold tabular-nums"
          style={gradePillStyle(matrix.compositeGrade)}
        >
          <span>Composite {matrix.compositeGrade}</span>
          <span className="opacity-75">{" · "}{matrix.compositeScore}/100</span>
        </span>
      </div>

      {/* 6-Row Matrix */}
      <div
        className="overflow-hidden rounded-2xl border"
        style={{
          borderColor: "var(--al-outline)",
          background: "var(--al-surface-elevated)",
        }}
      >
        {/* Desktop Column Labels */}
        <div
          className="hidden border-b px-4 py-2 text-[10px] font-bold uppercase tracking-wider sm:grid sm:grid-cols-[180px_92px_108px_1fr_auto] sm:items-center sm:gap-3"
          style={{
            borderColor: "var(--al-outline)",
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

        <div className="divide-y" style={{ borderColor: "var(--al-outline)" }}>
          {matrix.rows.map((row) => {
            const highlighted = activeAngleId === row.id;
            return (
              <div
                key={row.id}
                data-testid={`factor-row-${row.id}`}
                data-grade={row.grade}
                data-score={row.score}
                className={cn(
                  "flex flex-col gap-2 px-3.5 py-2.5 transition-colors sm:grid sm:grid-cols-[180px_92px_108px_1fr_auto] sm:items-center sm:gap-3 sm:px-4",
                  highlighted && "bg-[var(--al-surface)]",
                )}
              >
                {/* Row top line on mobile / Angle column on desktop */}
                <div className="flex items-center justify-between gap-2 sm:contents">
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
                      className="inline-flex min-w-[28px] justify-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                      style={gradePillStyle(row.grade)}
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
      </div>
    </section>
  );
}
