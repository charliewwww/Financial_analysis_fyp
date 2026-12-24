"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Check,
  Copy,
  Factory,
  Globe,
  Layers,
  LinkIcon,
  Network,
  NotebookPen,
  PackageOpen,
  Printer,
  RotateCcw,
  Search,
  Star,
  Workflow,
  X,
  Zap,
} from "lucide-react";

import {
  fetchSignals,
  fetchSupplyChain,
  fetchSupplyChainSectors,
  type SupplyChainCompany,
  type SupplyChainData,
  type SupplyChainFlow,
} from "@/lib/api";
import type { Signal, SignalCard } from "@/types/api";
import { Skeleton } from "@/components/ui/skeleton";
import { SupplyChainGraph } from "@/components/SupplyChainGraph";
import { InstantThesisPulseModal } from "@/components/InstantThesisPulseModal";
import { TickerHoverPeek } from "@/components/TickerHoverPeek";
import { ErrorState, EmptyState } from "@/components/StateMessage";
import { MetricChip, Pill, type PillVariant } from "@/components/primitives";
import { HubSubNav } from "@/components/HubSubNav";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { playDeskSound } from "@/lib/desk-audio";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { cn } from "@/lib/utils";
import {
  marketForTicker,
  useMarket,
  MARKET_LABELS,
  type MarketId,
} from "@/lib/market-context";

const NODE_COLORS = ["#64748b", "#5a7ea6", "#b8860b", "#7d72a1", "#5c8a72", "#94a3b8"];
const SEGMENT_COLORS = ["#b8860b", "#64748b", "#475569", "#94a3b8", "#7c6f5b", "#526378"];

interface LiveSignalSummary {
  signal: Signal;
  desks: number;
  bullish: number;
  neutral: number;
  bearish: number;
  avgConviction: number | null;
  avgEvidencePct: number | null;
  latestThesis: string | null;
  deskSummary: string | null;
}

const SIGNAL_DOT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-neutral)",
};

const SIGNAL_PILL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

function normalizeSignal(raw: string | null | undefined): Signal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function buildSignalConsensusMap(
  items: SignalCard[] | undefined,
): Map<string, LiveSignalSummary> {
  const grouped = new Map<string, SignalCard[]>();
  for (const card of items ?? []) {
    const key = card.ticker.trim().toUpperCase();
    if (!key) continue;
    const bucket = grouped.get(key);
    if (bucket) bucket.push(card);
    else grouped.set(key, [card]);
  }

  const map = new Map<string, LiveSignalSummary>();
  for (const [ticker, cards] of grouped.entries()) {
    const sorted = [...cards].sort((a, b) => {
      const tA = Date.parse(a.created_at);
      const tB = Date.parse(b.created_at);
      if (Number.isFinite(tA) && Number.isFinite(tB) && tA !== tB) {
        return tB - tA;
      }
      return b.id - a.id;
    });

    const seenAgents = new Set<number>();
    const deskCards: SignalCard[] = [];
    for (const card of sorted) {
      if (card.agent_id != null) {
        if (seenAgents.has(card.agent_id)) continue;
        seenAgents.add(card.agent_id);
      }
      deskCards.push(card);
    }

    let bullish = 0;
    let neutral = 0;
    let bearish = 0;
    let convictionSum = 0;
    let convictionCount = 0;
    let evidenceSum = 0;
    let evidenceCount = 0;
    let latestThesis: string | null = null;
    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;

      if (
        card.conviction_stated !== false &&
        typeof card.conviction === "number" &&
        Number.isFinite(card.conviction) &&
        card.conviction > 0
      ) {
        convictionSum += card.conviction;
        convictionCount += 1;
      }

      if (typeof card.confidence === "number" && Number.isFinite(card.confidence)) {
        const scaled = card.confidence <= 1 ? card.confidence * 100 : card.confidence;
        evidenceSum += Math.max(0, Math.min(100, scaled));
        evidenceCount += 1;
      }

      if (!latestThesis) {
        const candidate = card.one_line?.trim() || card.key_catalyst?.trim() || "";
        if (candidate) latestThesis = candidate;
      }
    }

    const signal: Signal =
      bullish > bearish && bullish >= neutral
        ? "BULLISH"
        : bearish > bullish && bearish >= neutral
          ? "BEARISH"
          : "NEUTRAL";

    const avgConviction =
      convictionCount > 0 ? convictionSum / convictionCount : null;
    const avgEvidencePct =
      evidenceCount > 0 ? Math.round(evidenceSum / evidenceCount) : null;
    const summaryParts: string[] = [];
    if (bullish > 0) summaryParts.push(`${bullish} Bull`);
    if (neutral > 0) summaryParts.push(`${neutral} Hold`);
    if (bearish > 0) summaryParts.push(`${bearish} Bear`);
    const deskSummary =
      summaryParts.length > 0 ? summaryParts.join(" · ") : null;

    map.set(ticker, {
      signal,
      desks: deskCards.length,
      bullish,
      neutral,
      bearish,
      avgConviction,
      avgEvidencePct,
      latestThesis,
      deskSummary,
    });
  }

  return map;
}

function getSignalForTicker(
  signalMap: Map<string, LiveSignalSummary>,
  ticker: string,
): LiveSignalSummary | null {
  const key = ticker.trim().toUpperCase();
  return key ? (signalMap.get(key) ?? null) : null;
}

function formatSignalTooltip(ticker: string, summary: LiveSignalSummary): string {
  const parts: string[] = [];
  if (summary.bullish > 0) parts.push(`${summary.bullish} Bull`);
  if (summary.neutral > 0) parts.push(`${summary.neutral} Neutral`);
  if (summary.bearish > 0) parts.push(`${summary.bearish} Bear`);
  return `${ticker} live consensus: ${summary.signal}${parts.length ? ` (${parts.join(" · ")})` : ""}`;
}

function LiveSignalDot({
  ticker,
  summary,
  size = "sm",
}: {
  ticker: string;
  summary: LiveSignalSummary;
  size?: "xs" | "sm";
}) {
  const color = SIGNAL_DOT_COLOR[summary.signal];
  const label = formatSignalTooltip(ticker, summary);
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "inline-block shrink-0 rounded-full",
        size === "xs" ? "size-2" : "size-2.5",
      )}
      style={{
        background: color,
        boxShadow: `0 0 0 2px color-mix(in srgb, ${color} 16%, transparent)`,
      }}
    />
  );
}

interface FlowMapNode {
  id: string;
  layerName: string;
  company?: SupplyChainCompany;
  incoming: number;
  outgoing: number;
}

interface FlowMapLayer {
  name: string;
  color: string;
  nodes: FlowMapNode[];
}

function buildFlowMap(data: SupplyChainData): { layers: FlowMapLayer[]; topFlows: SupplyChainFlow[] } {
  const companies = new Map(data.companies.map((company) => [company.ticker, company] as const));
  const layerMeta = data.chain_layers.map((layer, index) => ({
    name: layer.name,
    color: layer.color ?? NODE_COLORS[index % NODE_COLORS.length],
  }));
  const layerNames = layerMeta.map((layer) => layer.name);
  const demandLayerName = "End demand";

  function ensureDemandLayer() {
    if (!layerNames.includes(demandLayerName)) {
      layerNames.push(demandLayerName);
      layerMeta.push({ name: demandLayerName, color: "#64748b" });
    }
  }

  function layerIndex(name: string | null | undefined): number | null {
    if (!name) return null;
    const index = layerNames.indexOf(name);
    return index >= 0 ? index : null;
  }

  function inferLayerName(name: string): string {
    const company = companies.get(name);
    const companyLayerIndex = layerIndex(company?.layer);
    if (companyLayerIndex != null) return layerNames[companyLayerIndex];

    const outgoingTarget = data.key_flows
      .map((flow) => (flow.from === name ? companies.get(flow.to) : undefined))
      .find((item): item is SupplyChainCompany => Boolean(item?.layer));
    const outgoingIndex = layerIndex(outgoingTarget?.layer);
    if (outgoingIndex != null) return layerNames[Math.max(0, outgoingIndex - 1)];

    const incomingSource = data.key_flows
      .map((flow) => (flow.to === name ? companies.get(flow.from) : undefined))
      .find((item): item is SupplyChainCompany => Boolean(item?.layer));
    const incomingIndex = layerIndex(incomingSource?.layer);
    if (incomingIndex != null) {
      const nextIndex = incomingIndex + 1;
      if (nextIndex < layerNames.length) return layerNames[nextIndex];
      ensureDemandLayer();
      return demandLayerName;
    }

    return layerNames[0] ?? "Supply inputs";
  }

  const nodeNames = new Set<string>();
  for (const company of data.companies) nodeNames.add(company.ticker);
  for (const flow of data.key_flows) {
    nodeNames.add(flow.from);
    nodeNames.add(flow.to);
  }

  const nodes = Array.from(nodeNames).map((name) => ({
    id: name,
    layerName: inferLayerName(name),
    company: companies.get(name),
    incoming: data.key_flows.filter((flow) => flow.to === name).length,
    outgoing: data.key_flows.filter((flow) => flow.from === name).length,
  }));

  const layers = layerMeta.map((layer) => ({
    ...layer,
    nodes: nodes
      .filter((node) => node.layerName === layer.name)
      .sort((a, b) => Number(Boolean(b.company)) - Number(Boolean(a.company)) || (b.incoming + b.outgoing) - (a.incoming + a.outgoing) || a.id.localeCompare(b.id)),
  }));

  return {
    layers,
    topFlows: [...data.key_flows].sort((a, b) => b.value - a.value).slice(0, 8),
  };
}

function firstCompany(chain: SupplyChainData | undefined): string | null {
  return chain?.companies[0]?.ticker ?? null;
}

type ShockScenarioId =
  | "baseline"
  | "upstream_bottleneck"
  | "capex_surge"
  | "export_tariff";

type ChainTier = "upstream" | "midstream" | "downstream";

type RippleTone =
  | "pricing_power"
  | "high_beta_tailwind"
  | "volume_tailwind"
  | "amber_warning"
  | "crimson_risk";

interface RippleImpact {
  label:
    | "Pricing Power"
    | "Margin Squeeze"
    | "Supply Constrained"
    | "High-Beta Tailwind"
    | "Volume Tailwind"
    | "Policy Risk"
    | "Substitution Watch";
  tone: RippleTone;
  polarity: "positive" | "caution" | "negative";
  rationale: string;
}

interface RippleStyleSpec {
  badgeBg: string;
  badgeFg: string;
  badgeBorder: string;
  accentBorder: string;
  surfaceTint: string;
}

const RIPPLE_STYLES: Record<RippleTone, RippleStyleSpec> = {
  pricing_power: {
    badgeBg: "var(--al-green-bg)",
    badgeFg: "var(--al-green-fg)",
    badgeBorder: "color-mix(in srgb, var(--al-bullish) 28%, var(--al-outline))",
    accentBorder: "color-mix(in srgb, var(--al-bullish) 36%, var(--al-outline))",
    surfaceTint:
      "color-mix(in srgb, var(--al-green-bg) 32%, var(--al-surface-elevated))",
  },
  high_beta_tailwind: {
    badgeBg: "var(--al-green-bg)",
    badgeFg: "var(--al-green-fg)",
    badgeBorder: "color-mix(in srgb, var(--al-bullish) 34%, transparent)",
    accentBorder: "color-mix(in srgb, var(--al-bullish) 44%, var(--al-outline))",
    surfaceTint:
      "color-mix(in srgb, var(--al-green-bg) 42%, var(--al-surface-elevated))",
  },
  volume_tailwind: {
    badgeBg: "var(--al-surface-elevated)",
    badgeFg: "var(--al-on-surface-muted)",
    badgeBorder: "var(--al-outline)",
    accentBorder: "var(--al-outline)",
    surfaceTint: "var(--al-surface-elevated)",
  },
  amber_warning: {
    badgeBg: "var(--al-surface-elevated)",
    badgeFg: "var(--al-amber-fg)",
    badgeBorder: "color-mix(in srgb, var(--al-amber-bold) 32%, var(--al-outline))",
    accentBorder: "color-mix(in srgb, var(--al-amber-bold) 30%, var(--al-outline))",
    surfaceTint: "var(--al-surface-elevated)",
  },
  crimson_risk: {
    badgeBg: "var(--al-red-bg)",
    badgeFg: "var(--al-red-fg)",
    badgeBorder: "color-mix(in srgb, var(--al-bearish) 34%, transparent)",
    accentBorder: "color-mix(in srgb, var(--al-bearish) 46%, var(--al-outline))",
    surfaceTint:
      "color-mix(in srgb, var(--al-red-bg) 42%, var(--al-surface-elevated))",
  },
};

interface ShockScenarioMeta {
  id: ShockScenarioId;
  label: string;
  accentColor: string;
  shortHint: string;
}

const SHOCK_SCENARIOS: ShockScenarioMeta[] = [
  {
    id: "baseline",
    label: "Baseline",
    accentColor: "var(--al-gold)",
    shortHint: "Live MarketPulse desk consensus only.",
  },
  {
    id: "upstream_bottleneck",
    label: "Upstream Bottleneck",
    accentColor: "var(--al-amber-bold)",
    shortHint:
      "Tight upstream capacity lifts supplier pricing power while squeezing midstream margins and constraining downstream fulfillment.",
  },
  {
    id: "capex_surge",
    label: "Capex Surge (+15%)",
    accentColor: "var(--al-bullish)",
    shortHint:
      "Accelerated infrastructure capex creates high-beta upside for upstream & bottleneck enablers and volume tailwinds downstream.",
  },
  {
    id: "export_tariff",
    label: "Export / Tariff Shock",
    accentColor: "var(--al-bearish)",
    shortHint:
      "Trade controls and tariff barriers pressure cross-border & concentration-heavy nodes while putting domestic/upstream alternatives on substitution watch.",
  },
];

const CROSS_BORDER_REGEX =
  /taiwan|netherlands|japan|china|thailand|continents|international|global|tsmc|asml|sk hynix|kazatomprom|vsmpo/i;

function hasCrossBorderExposure(company: SupplyChainCompany): boolean {
  const parts: string[] = [company.name];
  for (const input of Object.values(company.cost_inputs)) {
    if (input.source) parts.push(input.source);
  }
  for (const seg of Object.values(company.revenue_segments)) {
    if (seg.description) parts.push(seg.description);
  }
  return CROSS_BORDER_REGEX.test(parts.join(" "));
}

function topRevenueShare(company: SupplyChainCompany): number {
  let maxPct = 0;
  for (const seg of Object.values(company.revenue_segments)) {
    if (typeof seg.pct === "number" && Number.isFinite(seg.pct) && seg.pct > maxPct) {
      maxPct = seg.pct;
    }
  }
  return maxPct;
}

interface ChainTopologyProfile {
  tierByTicker: Map<string, ChainTier>;
  trackedInByTicker: Map<string, number>;
  trackedOutByTicker: Map<string, number>;
  inFlowWeightByTicker: Map<string, number>;
  outFlowWeightByTicker: Map<string, number>;
}

function buildChainTopologyProfile(chain: SupplyChainData): ChainTopologyProfile {
  const trackedSet = new Set(
    chain.companies.map((c) => c.ticker.trim().toUpperCase()),
  );
  const inNeighbors = new Map<string, Set<string>>();
  const outNeighbors = new Map<string, Set<string>>();
  const inFlowWeight = new Map<string, number>();
  const outFlowWeight = new Map<string, number>();

  for (const c of chain.companies) {
    const key = c.ticker.trim().toUpperCase();
    inNeighbors.set(key, new Set());
    outNeighbors.set(key, new Set());
    inFlowWeight.set(key, 0);
    outFlowWeight.set(key, 0);
  }

  for (const c of chain.companies) {
    const key = c.ticker.trim().toUpperCase();
    for (const sup of c.receives_from) {
      const supKey = sup.trim().toUpperCase();
      if (supKey !== key && trackedSet.has(supKey)) {
        inNeighbors.get(key)?.add(supKey);
        outNeighbors.get(supKey)?.add(key);
      }
    }
    for (const cust of c.supplies_to) {
      const custKey = cust.trim().toUpperCase();
      if (custKey !== key && trackedSet.has(custKey)) {
        outNeighbors.get(key)?.add(custKey);
        inNeighbors.get(custKey)?.add(key);
      }
    }
  }

  for (const flow of chain.key_flows) {
    const fromKey = flow.from.trim().toUpperCase();
    const toKey = flow.to.trim().toUpperCase();
    const w = Number.isFinite(flow.value) ? Math.max(0, flow.value) : 0;
    if (trackedSet.has(fromKey)) {
      outFlowWeight.set(fromKey, (outFlowWeight.get(fromKey) ?? 0) + w);
    }
    if (trackedSet.has(toKey)) {
      inFlowWeight.set(toKey, (inFlowWeight.get(toKey) ?? 0) + w);
    }
    if (fromKey !== toKey && trackedSet.has(fromKey) && trackedSet.has(toKey)) {
      outNeighbors.get(fromKey)?.add(toKey);
      inNeighbors.get(toKey)?.add(fromKey);
    }
  }

  const layerIndexByName = new Map<string, number>();
  chain.chain_layers.forEach((layer, idx) => {
    layerIndexByName.set(layer.name.trim().toLowerCase(), idx);
  });

  const companyLayerIndices = new Map<string, number>();
  const occupiedSet = new Set<number>();
  for (const c of chain.companies) {
    const key = c.ticker.trim().toUpperCase();
    const idx = c.layer
      ? (layerIndexByName.get(c.layer.trim().toLowerCase()) ?? -1)
      : -1;
    companyLayerIndices.set(key, idx);
    if (idx >= 0) occupiedSet.add(idx);
  }

  const occupiedSorted = Array.from(occupiedSet).sort((a, b) => a - b);
  const minOccupied = occupiedSorted[0] ?? -1;
  const maxOccupied = occupiedSorted[occupiedSorted.length - 1] ?? -1;
  const secondToLastOccupied =
    occupiedSorted.length >= 2
      ? occupiedSorted[occupiedSorted.length - 2]
      : maxOccupied;

  const tierByTicker = new Map<string, ChainTier>();
  const trackedInByTicker = new Map<string, number>();
  const trackedOutByTicker = new Map<string, number>();

  chain.companies.forEach((c, idx) => {
    const key = c.ticker.trim().toUpperCase();
    const tIn = inNeighbors.get(key)?.size ?? 0;
    const tOut = outNeighbors.get(key)?.size ?? 0;
    trackedInByTicker.set(key, tIn);
    trackedOutByTicker.set(key, tOut);

    const layerIdx = companyLayerIndices.get(key) ?? -1;
    let tier: ChainTier;

    if (tIn === 0 && tOut > 0) {
      tier = "upstream";
    } else if (occupiedSorted.length >= 2 && layerIdx >= 0) {
      if (layerIdx === minOccupied) {
        tier = "upstream";
      } else if (
        tOut === 0 &&
        (layerIdx === maxOccupied ||
          (tIn >= 2 && layerIdx >= secondToLastOccupied))
      ) {
        tier = "downstream";
      } else if (layerIdx === maxOccupied) {
        tier = "downstream";
      } else {
        tier = "midstream";
      }
    } else if (tOut === 0 && tIn > 0) {
      tier = "downstream";
    } else if (chain.companies.length >= 2) {
      const ratio = idx / (chain.companies.length - 1);
      tier = ratio <= 0.33 ? "upstream" : ratio >= 0.67 ? "downstream" : "midstream";
    } else {
      tier = "upstream";
    }

    tierByTicker.set(key, tier);
  });

  return {
    tierByTicker,
    trackedInByTicker,
    trackedOutByTicker,
    inFlowWeightByTicker: inFlowWeight,
    outFlowWeightByTicker: outFlowWeight,
  };
}

interface RippleSimulationResult {
  scenario: ShockScenarioId;
  impactsByTicker: Map<string, RippleImpact>;
  readoutText: string;
  comparePair: { upstream: string; downstream: string } | null;
}

function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

function normalizeTickerKey(raw: string): string {
  const norm = normalizePortfolioTicker(raw);
  if (!norm) return "";
  const hkShort = /^(\d{1,3})\.HK$/.exec(norm);
  return hkShort ? `${hkShort[1].padStart(4, "0")}.HK` : norm;
}

function formatSharesLabel(shares: number): string {
  const formatted = Number.isInteger(shares)
    ? shares.toLocaleString("en-US")
    : shares.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return `${formatted} sh`;
}

function getExposureShockSpec(impact: RippleImpact): {
  label: string;
  direction: "tailwind" | "at_risk" | "headwind";
  bg: string;
  fg: string;
  border: string;
} {
  if (impact.polarity === "positive") {
    const label = impact.label.toLowerCase().includes("tailwind")
      ? impact.label
      : `Tailwind · ${impact.label}`;
    return {
      label,
      direction: "tailwind",
      bg: "var(--al-green-bg)",
      fg: "var(--al-green-fg)",
      border: "color-mix(in srgb, var(--al-bullish) 34%, transparent)",
    };
  }
  if (impact.polarity === "negative") {
    return {
      label: `Headwind · ${impact.label}`,
      direction: "headwind",
      bg: "var(--al-red-bg)",
      fg: "var(--al-red-fg)",
      border: "color-mix(in srgb, var(--al-bearish) 34%, transparent)",
    };
  }
  return {
    label: `At Risk · ${impact.label}`,
    direction: "at_risk",
    bg: "var(--al-amber-bg)",
    fg: "var(--al-amber-fg)",
    border: "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
  };
}

function buildRippleSimulation(
  chain: SupplyChainData,
  scenario: ShockScenarioId,
  signalMap: Map<string, LiveSignalSummary>,
): RippleSimulationResult {
  const profile = buildChainTopologyProfile(chain);
  const impactsByTicker = new Map<string, RippleImpact>();

  // Select highest-relevance upstream and downstream tickers for 1-click compare.
  const upstreamCandidates = chain.companies.filter(
    (c) => profile.tierByTicker.get(c.ticker.trim().toUpperCase()) === "upstream",
  );
  const downstreamCandidates = chain.companies.filter(
    (c) => profile.tierByTicker.get(c.ticker.trim().toUpperCase()) === "downstream",
  );

  const scoreUpstream = (c: SupplyChainCompany): number => {
    const key = c.ticker.trim().toUpperCase();
    const outW = profile.outFlowWeightByTicker.get(key) ?? 0;
    const tOut = profile.trackedOutByTicker.get(key) ?? 0;
    const coveredBonus = getSignalForTicker(signalMap, c.ticker) ? 25 : 0;
    return outW + tOut * 18 + coveredBonus;
  };

  const scoreDownstream = (c: SupplyChainCompany): number => {
    const key = c.ticker.trim().toUpperCase();
    const inW = profile.inFlowWeightByTicker.get(key) ?? 0;
    const tIn = profile.trackedInByTicker.get(key) ?? 0;
    const coveredBonus = getSignalForTicker(signalMap, c.ticker) ? 25 : 0;
    return inW + tIn * 18 + coveredBonus;
  };

  const bestUpstream =
    [...(upstreamCandidates.length ? upstreamCandidates : chain.companies)].sort(
      (a, b) => scoreUpstream(b) - scoreUpstream(a),
    )[0]?.ticker ?? null;

  const downstreamPool = (
    downstreamCandidates.length ? downstreamCandidates : [...chain.companies].reverse()
  ).filter(
    (c) =>
      !bestUpstream ||
      c.ticker.trim().toUpperCase() !== bestUpstream.trim().toUpperCase(),
  );

  const bestDownstream =
    [...downstreamPool].sort(
      (a, b) => scoreDownstream(b) - scoreDownstream(a),
    )[0]?.ticker ?? null;

  const comparePair =
    bestUpstream &&
    bestDownstream &&
    bestUpstream.trim().toUpperCase() !== bestDownstream.trim().toUpperCase()
      ? { upstream: bestUpstream, downstream: bestDownstream }
      : null;

  if (scenario === "baseline") {
    return {
      scenario,
      impactsByTicker,
      readoutText: "",
      comparePair,
    };
  }

  for (const company of chain.companies) {
    const key = company.ticker.trim().toUpperCase();
    const tier = profile.tierByTicker.get(key) ?? "midstream";
    const tOut = profile.trackedOutByTicker.get(key) ?? 0;

    if (scenario === "upstream_bottleneck") {
      if (tier === "upstream") {
        impactsByTicker.set(key, {
          label: "Pricing Power",
          tone: "pricing_power",
          polarity: "positive",
          rationale:
            "Earliest bottleneck supplier tier captures scarcity pricing and backlog leverage.",
        });
      } else if (tier === "midstream") {
        impactsByTicker.set(key, {
          label: "Margin Squeeze",
          tone: "amber_warning",
          polarity: "caution",
          rationale:
            "Midstream node absorbs elevated input costs while managing allocation bottlenecks.",
        });
      } else {
        impactsByTicker.set(key, {
          label: "Supply Constrained",
          tone: "crimson_risk",
          polarity: "negative",
          rationale:
            "Downstream platform faces extended lead times and delayed capacity deployment.",
        });
      }
    } else if (scenario === "capex_surge") {
      const isBottleneckEnabler = tier === "upstream" || (tier === "midstream" && tOut >= 2);
      if (isBottleneckEnabler) {
        impactsByTicker.set(key, {
          label: "High-Beta Tailwind",
          tone: "high_beta_tailwind",
          polarity: "positive",
          rationale:
            "Upstream & bottleneck enabler captures outsized incremental order velocity from a +15% capex surge.",
        });
      } else {
        impactsByTicker.set(key, {
          label: "Volume Tailwind",
          tone: "volume_tailwind",
          polarity: "positive",
          rationale:
            "Midstream/downstream participant benefits from expanding ecosystem throughput and adoption.",
        });
      }
    } else if (scenario === "export_tariff") {
      const crossBorder = hasCrossBorderExposure(company);
      const concentrated = topRevenueShare(company) >= 65;
      const isPolicyRisk =
        tier === "downstream" ||
        (concentrated && crossBorder) ||
        (tier === "midstream" && crossBorder && company.receives_from.length >= 2);

      if (isPolicyRisk) {
        impactsByTicker.set(key, {
          label: "Policy Risk",
          tone: "crimson_risk",
          polarity: "negative",
          rationale:
            "Cross-border supply dependency, downstream exposure, or concentrated revenue elevates tariff & export-control sensitivity.",
        });
      } else {
        impactsByTicker.set(key, {
          label: "Substitution Watch",
          tone: "amber_warning",
          polarity: "caution",
          rationale:
            "Domestic or alternative upstream supplier stands to benefit from supply-chain re-routing and qualification.",
        });
      }
    }
  }

  // Compute exact live counts from chain.companies & signalMap
  let coveredInChain = 0;
  for (const company of chain.companies) {
    if (getSignalForTicker(signalMap, company.ticker)) {
      coveredInChain += 1;
    }
  }

  let readoutText = "";

  if (scenario === "upstream_bottleneck") {
    let pricingPower = 0;
    let marginSqueeze = 0;
    let constrained = 0;
    let alignedBullish = 0;

    for (const company of chain.companies) {
      const key = company.ticker.trim().toUpperCase();
      const impact = impactsByTicker.get(key);
      const sig = getSignalForTicker(signalMap, company.ticker);
      if (impact?.label === "Pricing Power") {
        pricingPower += 1;
        if (sig?.signal === "BULLISH") alignedBullish += 1;
      } else if (impact?.label === "Margin Squeeze") {
        marginSqueeze += 1;
      } else if (impact?.label === "Supply Constrained") {
        constrained += 1;
      }
    }

    const deskClause =
      alignedBullish > 0
        ? `${alignedBullish} bullish ${pluralize(alignedBullish, "desk")} aligned`
        : coveredInChain > 0
          ? `${coveredInChain} live ${pluralize(coveredInChain, "desk")} tracked`
          : "0 live desks covered";

    const segments = [
      `${pricingPower} ${pluralize(pricingPower, "supplier")} gain pricing power`,
      ...(marginSqueeze > 0 ? [`${marginSqueeze} midstream squeeze`] : []),
      `${constrained} downstream ${pluralize(constrained, "node")} face lead-time pressure`,
      deskClause,
    ];
    readoutText = `Upstream Bottleneck: ${segments.join(" · ")}`;
  } else if (scenario === "capex_surge") {
    let highBeta = 0;
    let volume = 0;
    let alignedBullish = 0;

    for (const company of chain.companies) {
      const key = company.ticker.trim().toUpperCase();
      const impact = impactsByTicker.get(key);
      const sig = getSignalForTicker(signalMap, company.ticker);
      if (impact?.label === "High-Beta Tailwind") {
        highBeta += 1;
        if (sig?.signal === "BULLISH") alignedBullish += 1;
      } else if (impact?.label === "Volume Tailwind") {
        volume += 1;
        if (sig?.signal === "BULLISH") alignedBullish += 1;
      }
    }

    const deskClause =
      alignedBullish > 0
        ? `${alignedBullish} bullish ${pluralize(alignedBullish, "desk")} aligned`
        : coveredInChain > 0
          ? `${coveredInChain} live ${pluralize(coveredInChain, "desk")} tracked`
          : "0 live desks covered";

    readoutText = `Capex Surge (+15%): ${highBeta} high-beta ${pluralize(highBeta, "enabler")} · ${volume} volume tailwind ${pluralize(volume, "node")} · ${deskClause}`;
  } else if (scenario === "export_tariff") {
    let policyRisk = 0;
    let subWatch = 0;
    let alignedBearish = 0;
    let bullishAtRisk = 0;

    for (const company of chain.companies) {
      const key = company.ticker.trim().toUpperCase();
      const impact = impactsByTicker.get(key);
      const sig = getSignalForTicker(signalMap, company.ticker);
      if (impact?.label === "Policy Risk") {
        policyRisk += 1;
        if (sig?.signal === "BEARISH") alignedBearish += 1;
        else if (sig?.signal === "BULLISH") bullishAtRisk += 1;
      } else if (impact?.label === "Substitution Watch") {
        subWatch += 1;
      }
    }

    const deskClause =
      alignedBearish > 0
        ? `${alignedBearish} bearish ${pluralize(alignedBearish, "desk")} aligned`
        : bullishAtRisk > 0
          ? `${bullishAtRisk} bullish ${pluralize(bullishAtRisk, "desk")} in policy-risk zone`
          : coveredInChain > 0
            ? `${coveredInChain} live ${pluralize(coveredInChain, "desk")} tracked`
            : "0 live desks covered";

    readoutText = `Export / Tariff Shock: ${policyRisk} ${pluralize(policyRisk, "node")} flagged for policy risk · ${subWatch} substitution watch · ${deskClause}`;
  }

  return {
    scenario,
    impactsByTicker,
    readoutText,
    comparePair,
  };
}

function RippleBadge({
  impact,
  compact = false,
}: {
  impact: RippleImpact;
  compact?: boolean;
}) {
  const styleSpec = RIPPLE_STYLES[impact.tone];
  return (
    <span
      title={impact.rationale}
      className={cn(
        "inline-flex max-w-full items-center rounded-full border font-semibold leading-tight tracking-tight",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]",
      )}
      style={{
        background: styleSpec.badgeBg,
        color: styleSpec.badgeFg,
        borderColor: styleSpec.badgeBorder,
      }}
    >
      <span className="truncate">{impact.label}</span>
    </span>
  );
}

interface CoveredExposureItem {
  ticker: string;
  name: string;
  impact: RippleImpact;
  signal: LiveSignalSummary;
}

interface CrossMarketCounterpart {
  ticker: string;
  name: string;
  role: string;
}

interface CrossMarketBridgeSpec {
  eyebrow: string;
  note: string;
  counterparts: CrossMarketCounterpart[];
}

const HKEX_AI_SEMI_COUNTERPARTS: CrossMarketCounterpart[] = [
  { ticker: "0700.HK", name: "Tencent", role: "Cloud & AI apps" },
  { ticker: "9988.HK", name: "Alibaba", role: "Hyperscale cloud" },
  { ticker: "0981.HK", name: "SMIC", role: "Domestic foundry" },
];

const HKEX_OPTICAL_COUNTERPARTS: CrossMarketCounterpart[] = [
  { ticker: "0700.HK", name: "Tencent", role: "DC demand" },
  { ticker: "9988.HK", name: "Alibaba", role: "Cloud networking" },
  { ticker: "1810.HK", name: "Xiaomi", role: "Connected hardware" },
];

const US_TECH_COUNTERPARTS: CrossMarketCounterpart[] = [
  { ticker: "NVDA", name: "NVIDIA", role: "AI compute" },
  { ticker: "TSM", name: "TSMC", role: "Foundry node" },
  { ticker: "MSFT", name: "Microsoft", role: "Hyperscale cloud" },
];

function buildCrossMarketBridge(
  market: MarketId,
  chain: SupplyChainData | null | undefined,
  scenario: ShockScenarioId,
): CrossMarketBridgeSpec | null {
  if (market === "hk") {
    const noteByScenario: Record<ShockScenarioId, string> = {
      baseline:
        "US semiconductor & hyperscale bellwethers shaping HKEX tech positioning.",
      upstream_bottleneck:
        "US foundry & packaging constraints transmit into HKEX cloud capex and hardware margins.",
      capex_surge:
        "US hyperscale capex acceleration typically lifts Asia supply-chain orders and cloud multiples.",
      export_tariff:
        "Export & tariff controls drive divergence between US silicon leaders and HKEX domestic alternatives.",
    };
    return {
      eyebrow: "Cross-market US bridge",
      note: noteByScenario[scenario],
      counterparts: US_TECH_COUNTERPARTS,
    };
  }

  if (!chain) return null;
  const fingerprint = `${chain.id} ${chain.name}`.toLowerCase();

  if (/ai|semi|chip|tech|cloud/.test(fingerprint)) {
    const noteByScenario: Record<ShockScenarioId, string> = {
      baseline:
        "HKEX counterparts exposed to US AI compute & semiconductor cycles.",
      upstream_bottleneck:
        "Upstream US foundry tightness ripples into HKEX cloud capex (0700.HK, 9988.HK) and domestic foundry demand (0981.HK).",
      capex_surge:
        "US AI infrastructure capex acceleration read-through for HKEX cloud platforms and domestic chip supply.",
      export_tariff:
        "US export & tariff shocks put HKEX cloud resilience and domestic foundry substitution (0981.HK) in focus.",
    };
    return {
      eyebrow: "Cross-market HKEX bridge",
      note: noteByScenario[scenario],
      counterparts: HKEX_AI_SEMI_COUNTERPARTS,
    };
  }

  if (/optical|network|comm/.test(fingerprint)) {
    const noteByScenario: Record<ShockScenarioId, string> = {
      baseline:
        "HKEX cloud & hardware counterparts linked to optical datacenter buildouts.",
      upstream_bottleneck:
        "Optical transceiver bottlenecks extend lead times across HKEX cloud & networking deployments.",
      capex_surge:
        "Accelerated 800G/1.6T buildouts carry positive read-through for HKEX hyperscale & hardware leaders.",
      export_tariff:
        "Cross-border optical tariff pressure highlights Asia datacenter & hardware supply routing.",
    };
    return {
      eyebrow: "Cross-market HKEX bridge",
      note: noteByScenario[scenario],
      counterparts: HKEX_OPTICAL_COUNTERPARTS,
    };
  }

  return null;
}

function CrossMarketBridgeStrip({
  bridge,
  signalMap,
}: {
  bridge: CrossMarketBridgeSpec;
  signalMap?: Map<string, LiveSignalSummary>;
}) {
  return (
    <div
      data-testid="supply-chain-hkex-bridge"
      className="flex min-w-0 flex-col gap-2.5 rounded-xl border px-3.5 py-2.5 lg:flex-row lg:items-center lg:justify-between"
      style={{
        borderColor: "var(--al-outline)",
        background: "color-mix(in srgb, var(--al-surface-card) 82%, transparent)",
      }}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="al-eyebrow inline-flex items-center gap-1.5">
          <Globe
            className="size-3 shrink-0"
            aria-hidden
            style={{ color: "var(--al-gold)" }}
          />
          <span>{bridge.eyebrow}</span>
        </div>
        <p
          className="text-xs leading-5"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          {bridge.note}
        </p>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-1.5 lg:shrink-0 lg:justify-end">
        {bridge.counterparts.map((item) => {
          const itemSignal = signalMap
            ? getSignalForTicker(signalMap, item.ticker)
            : null;
          return (
            <TickerHoverPeek
              key={item.ticker}
              ticker={item.ticker}
              displayName={item.name}
              market={marketForTicker(item.ticker)}
              signal={itemSignal?.signal ?? null}
              conviction={itemSignal?.avgConviction ?? null}
              evidenceScore={itemSignal?.avgEvidencePct ?? null}
              thesis={itemSignal?.latestThesis ?? null}
              deskSummary={itemSignal?.deskSummary ?? null}
            >
              <Link
                href={`/tickers?ticker=${encodeURIComponent(item.ticker)}`}
                title={`Open ${item.ticker} (${item.name} — ${item.role}) on Decision Desk`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              >
                <span className="font-mono font-bold text-[var(--al-on-surface)]">
                  {item.ticker}
                </span>
                <span
                  className="truncate text-[11px] font-medium"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {item.name}
                </span>
                <ArrowUpRight
                  className="size-3 shrink-0 opacity-70"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
              </Link>
            </TickerHoverPeek>
          );
        })}
      </div>
    </div>
  );
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function formatCrossMarketBridgeLine(
  market: MarketId,
  chain: SupplyChainData,
  bridge: CrossMarketBridgeSpec | null,
): string {
  const hkTickers =
    market === "hk"
      ? chain.companies.slice(0, 3).map((c) => c.ticker)
      : bridge
        ? bridge.counterparts.map((c) => c.ticker)
        : HKEX_AI_SEMI_COUNTERPARTS.map((c) => c.ticker);
  const usTickers =
    market === "hk"
      ? (bridge?.counterparts ?? US_TECH_COUNTERPARTS).map((c) => c.ticker)
      : (() => {
          const preferred = US_TECH_COUNTERPARTS.map((c) => c.ticker).filter(
            (sym) =>
              chain.companies.some(
                (c) => c.ticker.trim().toUpperCase() === sym,
              ),
          );
          const fallback = chain.companies.slice(0, 3).map((c) => c.ticker);
          return preferred.length >= 2 ? preferred : fallback;
        })();

  const left = (
    hkTickers.length > 0 ? hkTickers : ["0700.HK", "9988.HK", "0981.HK"]
  ).join(" / ");
  const right = (
    usTickers.length > 0 ? usTickers : ["NVDA", "TSM", "MSFT"]
  ).join(" / ");
  const noteSuffix = bridge?.note ? ` — ${bridge.note}` : "";
  return `Cross-Market Asia / HKEX Bridge: ${left} ↔ ${right}${noteSuffix}`;
}

function buildSupplyChainShockMarkdown(params: {
  scenario: ShockScenarioId;
  activeMeta: ShockScenarioMeta;
  chain: SupplyChainData;
  market: MarketId;
  signalMap: Map<string, LiveSignalSummary>;
  simulation: RippleSimulationResult;
  coveredPressured: CoveredExposureItem[];
  coveredBeneficiaries: CoveredExposureItem[];
  bridge: CrossMarketBridgeSpec | null;
  snapshotDate: string;
}): string {
  const {
    scenario,
    activeMeta,
    chain,
    market,
    signalMap,
    simulation,
    coveredPressured,
    coveredBeneficiaries,
    bridge,
    snapshotDate,
  } = params;

  const coveredCount = chain.companies.filter((company) =>
    Boolean(getSignalForTicker(signalMap, company.ticker)),
  ).length;

  const exposureSummary =
    scenario === "baseline"
      ? `Sector: ${chain.name} · Covered exposure: ${coveredCount}/${chain.companies.length} desk-covered · ${activeMeta.shortHint}`
      : `Sector: ${chain.name} · Covered exposure: ${coveredCount}/${chain.companies.length} desk-covered (${coveredPressured.length} pressured, ${coveredBeneficiaries.length} ${
          scenario === "export_tariff"
            ? "shielded"
            : pluralize(coveredBeneficiaries.length, "beneficiary", "beneficiaries")
        }) · ${activeMeta.shortHint}`;

  const groupedByLayer = new Map<string, SupplyChainCompany[]>();
  const layerNameSet = new Set(
    chain.chain_layers.map((l) => l.name.trim().toLowerCase()),
  );
  const unmappedCompanies: SupplyChainCompany[] = [];

  for (const company of chain.companies) {
    const key = (company.layer ?? "").trim().toLowerCase();
    if (key && layerNameSet.has(key)) {
      const list = groupedByLayer.get(key);
      if (list) list.push(company);
      else groupedByLayer.set(key, [company]);
    } else {
      unmappedCompanies.push(company);
    }
  }

  const allStages = [
    ...chain.chain_layers.map((layer) => ({
      name: layer.name,
      companies: groupedByLayer.get(layer.name.trim().toLowerCase()) ?? [],
    })),
    ...(unmappedCompanies.length > 0
      ? [{ name: "Other ecosystem nodes", companies: unmappedCompanies }]
      : []),
  ];

  const populatedStages = allStages.filter((stage) => stage.companies.length > 0);
  const stagesToRender =
    populatedStages.length > 0 ? populatedStages : allStages;

  const lines: string[] = [
    `# MarketPulse Supply-Chain Shock Matrix — ${activeMeta.label} (${snapshotDate})`,
    "",
    exposureSummary,
    "",
    "| Value-Chain Stage | Shock Direction | Key Equities & Covered Stance | Transmission Mechanism |",
    "| --- | --- | --- | --- |",
  ];

  for (const stage of stagesToRender) {
    const stageKeys = new Set(
      stage.companies.map((company) => company.ticker.trim().toUpperCase()),
    );

    const impacts = stage.companies
      .map((company) =>
        simulation.impactsByTicker.get(company.ticker.trim().toUpperCase()),
      )
      .filter((imp): imp is RippleImpact => Boolean(imp));

    const uniqueDirections = Array.from(
      new Set(impacts.map((imp) => imp.label)),
    );
    const directionCell =
      scenario === "baseline"
        ? "Baseline (Live Consensus)"
        : uniqueDirections.length > 0
          ? uniqueDirections.join(" / ")
          : "—";

    const equitiesCell =
      stage.companies.length > 0
        ? stage.companies
            .map((company) => {
              const sig = getSignalForTicker(signalMap, company.ticker);
              return sig
                ? `${company.ticker} (${sig.signal})`
                : `${company.ticker} (Uncovered)`;
            })
            .join(", ")
        : "External inputs";

    let mechanismCell: string;
    if (scenario !== "baseline" && impacts.length > 0) {
      mechanismCell = Array.from(new Set(impacts.map((imp) => imp.rationale))).join(
        " ",
      );
    } else {
      const stageFlows = chain.key_flows
        .filter(
          (flow) =>
            stageKeys.has(flow.from.trim().toUpperCase()) ||
            stageKeys.has(flow.to.trim().toUpperCase()),
        )
        .sort((a, b) => b.value - a.value)
        .slice(0, 2);
      if (stageFlows.length > 0) {
        mechanismCell = stageFlows
          .map((flow) =>
            flow.label
              ? `${flow.from} → ${flow.to} (${flow.label})`
              : `${flow.from} → ${flow.to}`,
          )
          .join("; ");
      } else {
        const products = stage.companies.flatMap((c) => c.products).slice(0, 3);
        mechanismCell =
          products.length > 0
            ? products.join(", ")
            : "Structural value-chain stage.";
      }
    }

    lines.push(
      `| ${escapeMarkdownCell(stage.name)} | ${escapeMarkdownCell(directionCell)} | ${escapeMarkdownCell(equitiesCell)} | ${escapeMarkdownCell(mechanismCell)} |`,
    );
  }

  lines.push("");
  lines.push(formatCrossMarketBridgeLine(market, chain, bridge));
  lines.push("");
  lines.push(
    "> Generated by MarketPulse · Supply-chain shock mapping · Not financial advice.",
  );

  return lines.join("\n");
}

function RippleImpactSimulator({
  scenario,
  onSelectScenario,
  simulation,
  chain,
  market,
  signalMap,
  reviewedTickers,
  onOpenQuickBrief,
  onStartShockBlitz,
}: {
  scenario: ShockScenarioId;
  onSelectScenario: (next: ShockScenarioId) => void;
  simulation: RippleSimulationResult;
  chain: SupplyChainData;
  market: MarketId;
  signalMap: Map<string, LiveSignalSummary>;
  reviewedTickers: ReadonlySet<string>;
  onOpenQuickBrief: (ticker: string, queue?: readonly string[]) => void;
  onStartShockBlitz?: (tickers: string[]) => void;
}) {
  const activeMeta =
    SHOCK_SCENARIOS.find((s) => s.id === scenario) ?? SHOCK_SCENARIOS[0];
  const isShockActive = scenario !== "baseline";
  const [copiedTable, setCopiedTable] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const { coveredPressured, coveredBeneficiaries } = useMemo(() => {
    if (!isShockActive) {
      return {
        coveredPressured: [] as CoveredExposureItem[],
        coveredBeneficiaries: [] as CoveredExposureItem[],
      };
    }
    const pressured: CoveredExposureItem[] = [];
    const beneficiaries: CoveredExposureItem[] = [];
    const seen = new Set<string>();

    for (const company of chain.companies) {
      const key = company.ticker.trim().toUpperCase();
      if (!key || seen.has(key)) continue;
      const sig = getSignalForTicker(signalMap, company.ticker);
      const impact = simulation.impactsByTicker.get(key);
      if (!sig || !impact) continue;
      seen.add(key);

      const entry: CoveredExposureItem = {
        ticker: key,
        name: company.name,
        impact,
        signal: sig,
      };

      if (impact.polarity === "negative" || impact.label === "Margin Squeeze") {
        pressured.push(entry);
      } else {
        beneficiaries.push(entry);
      }
    }

    return { coveredPressured: pressured, coveredBeneficiaries: beneficiaries };
  }, [isShockActive, chain.companies, signalMap, simulation.impactsByTicker]);

  const shockExposedTickers = useMemo(() => {
    if (!isShockActive) return [] as string[];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of [...coveredPressured, ...coveredBeneficiaries]) {
      const sym = item.ticker.trim().toUpperCase();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      out.push(sym);
    }
    return out;
  }, [isShockActive, coveredPressured, coveredBeneficiaries]);

  const crossMarketBridge = useMemo(
    () => buildCrossMarketBridge(market, chain, scenario),
    [market, chain, scenario],
  );

  const handleBlitzShock = () => {
    if (shockExposedTickers.length === 0) return;
    playDeskSound("tick");
    if (onStartShockBlitz) {
      onStartShockBlitz(shockExposedTickers);
    } else {
      onOpenQuickBrief(shockExposedTickers[0], shockExposedTickers);
    }
  };

  const handleSelectScenario = (next: ShockScenarioId) => {
    playDeskSound("tick");
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCopiedTable(false);
    onSelectScenario(next);
  };

  const handleCopyShockTable = async () => {
    playDeskSound("tick");
    const snapshotDate = new Date().toISOString().slice(0, 10);
    const markdown = buildSupplyChainShockMarkdown({
      scenario,
      activeMeta,
      chain,
      market,
      signalMap,
      simulation,
      coveredPressured,
      coveredBeneficiaries,
      bridge: crossMarketBridge,
      snapshotDate,
    });
    const copied = await copyTextToClipboard(markdown);
    if (copied) {
      setCopiedTable(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedTable(false);
        copyTimerRef.current = null;
      }, 2000);
    }
  };

  const handlePrint = () => {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  };

  return (
    <section
      aria-label="Supply chain shock simulator"
      className="relative min-w-0 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-3.5"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: isShockActive
            ? activeMeta.accentColor
            : "linear-gradient(90deg, var(--al-gold), var(--al-gold-light), transparent)",
        }}
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow inline-flex items-center gap-1.5">
            <Zap
              className="size-3.5 shrink-0"
              aria-hidden
              style={{ color: "var(--al-gold)" }}
            />
            Ripple impact simulator
          </div>
          <h2 className="mt-1 text-base sm:text-lg">
            Stress-test shocks across the value chain
          </h2>
          <p
            className="mt-0.5 text-xs leading-5"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {activeMeta.shortHint}
          </p>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Tactical shock scenarios"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {SHOCK_SCENARIOS.map((item) => {
              const isPressed = scenario === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={isPressed}
                  data-active={isPressed}
                  onClick={() => handleSelectScenario(item.id)}
                  className="al-chip-btn max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            data-testid="supply-chain-copy-shock-btn"
            onClick={handleCopyShockTable}
            title={`Copy ${activeMeta.label} supply-chain shock matrix as Markdown`}
            className="al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
            style={
              copiedTable
                ? {
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 40%, transparent)",
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : undefined
            }
          >
            {copiedTable ? (
              <span>✓ Copied table</span>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Shock Table</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="supply-chain-print-btn"
            onClick={handlePrint}
            title="Print or save Supply Chain & Shock Ripple Map as PDF"
            className="al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
          >
            <Printer className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {isShockActive ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="ripple-readout-banner"
          className="flex min-w-0 flex-col gap-3 rounded-xl border px-3.5 py-3"
          style={{
            borderColor: `color-mix(in srgb, ${activeMeta.accentColor} 30%, var(--al-outline))`,
            background: `color-mix(in srgb, ${activeMeta.accentColor} 5%, var(--al-surface-elevated))`,
          }}
        >
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 text-xs font-medium leading-5 text-[var(--al-on-surface)] sm:text-[13px]">
              {simulation.readoutText}
            </p>
            {simulation.comparePair ? (
              <Link
                href={`/tickers?ticker=${encodeURIComponent(simulation.comparePair.upstream)}&compare=${encodeURIComponent(simulation.comparePair.downstream)}`}
                title={`Compare ${simulation.comparePair.upstream} (Upstream) vs ${simulation.comparePair.downstream} (Downstream) in Head-to-Head Compare Cockpit`}
                className="al-gold-gradient inline-flex w-fit max-w-full shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold tracking-tight sm:whitespace-nowrap sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
              >
                <ArrowLeftRight className="size-3.5 shrink-0" aria-hidden />
                <span>Compare Upstream vs Downstream →</span>
              </Link>
            ) : null}
          </div>

          {coveredPressured.length > 0 || coveredBeneficiaries.length > 0 ? (
            <div
              data-testid="ripple-covered-exposure"
              className="min-w-0 space-y-2 border-t pt-2.5"
              style={{
                borderColor: "color-mix(in srgb, var(--al-outline) 80%, transparent)",
              }}
            >
              {isShockActive && shockExposedTickers.length > 0 ? (
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-bold uppercase tracking-[0.08em]"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Covered shock exposure
                  </span>
                  <button
                    type="button"
                    data-testid="supply-chain-blitz-shock-btn"
                    onClick={handleBlitzShock}
                    title={`Blitz ${shockExposedTickers.length} shock-exposed covered ${pluralize(shockExposedTickers.length, "stock")} in 30s pulse modal (pressured first)`}
                    className="al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70 dark:bg-[#241d0c] dark:text-[#f5d57a] print:hidden"
                  >
                    <Zap className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Blitz Shock ({shockExposedTickers.length})</span>
                  </button>
                </div>
              ) : null}
              {coveredPressured.length > 0 ? (
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span
                    className="mr-1 text-[10px] font-bold uppercase tracking-[0.08em]"
                    style={{ color: "var(--al-red-fg)" }}
                  >
                    Covered pressured
                  </span>
                  {coveredPressured.map((item) => {
                    const styleSpec = RIPPLE_STYLES[item.impact.tone];
                    const isReviewed = reviewedTickers.has(item.ticker);
                    return (
                      <button
                        key={item.ticker}
                        type="button"
                        data-testid={`ripple-exposure-chip-${item.ticker}`}
                        data-exposure-bucket="pressured"
                        onClick={() => onOpenQuickBrief(item.ticker)}
                        title={`Open 30s instant brief for ${item.ticker} (${item.impact.label})`}
                        className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--al-gold)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                        style={{
                          borderColor: styleSpec.badgeBorder,
                          background: "var(--al-surface-card)",
                        }}
                      >
                        <LiveSignalDot
                          ticker={item.ticker}
                          summary={item.signal}
                          size="xs"
                        />
                        <span className="font-mono font-bold text-[var(--al-on-surface)]">
                          {item.ticker}
                        </span>
                        <span
                          className="truncate text-[10px] font-semibold"
                          style={{ color: styleSpec.badgeFg }}
                        >
                          {item.impact.label}
                        </span>
                        {isReviewed ? (
                          <span
                            aria-label="Reviewed today"
                            title="Reviewed today"
                            className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[9px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                          >
                            ✓
                          </span>
                        ) : null}
                        <Zap
                          className="size-2.5 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {coveredBeneficiaries.length > 0 ? (
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span
                    className="mr-1 text-[10px] font-bold uppercase tracking-[0.08em]"
                    style={{ color: "var(--al-green-fg)" }}
                  >
                    {scenario === "export_tariff"
                      ? "Covered shielded"
                      : "Covered beneficiaries"}
                  </span>
                  {coveredBeneficiaries.map((item) => {
                    const styleSpec = RIPPLE_STYLES[item.impact.tone];
                    const isReviewed = reviewedTickers.has(item.ticker);
                    return (
                      <button
                        key={item.ticker}
                        type="button"
                        data-testid={`ripple-exposure-chip-${item.ticker}`}
                        data-exposure-bucket="beneficiary"
                        onClick={() => onOpenQuickBrief(item.ticker)}
                        title={`Open 30s instant brief for ${item.ticker} (${item.impact.label})`}
                        className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--al-gold)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                        style={{
                          borderColor: styleSpec.badgeBorder,
                          background: "var(--al-surface-card)",
                        }}
                      >
                        <LiveSignalDot
                          ticker={item.ticker}
                          summary={item.signal}
                          size="xs"
                        />
                        <span className="font-mono font-bold text-[var(--al-on-surface)]">
                          {item.ticker}
                        </span>
                        <span
                          className="truncate text-[10px] font-semibold"
                          style={{ color: styleSpec.badgeFg }}
                        >
                          {item.impact.label}
                        </span>
                        {isReviewed ? (
                          <span
                            aria-label="Reviewed today"
                            title="Reviewed today"
                            className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[9px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                          >
                            ✓
                          </span>
                        ) : null}
                        <Zap
                          className="size-2.5 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {crossMarketBridge ? (
        <CrossMarketBridgeStrip bridge={crossMarketBridge} signalMap={signalMap} />
      ) : null}
    </section>
  );
}

function SegmentBars({
  title,
  subtitle,
  data,
  tone,
}: {
  title: string;
  subtitle: string;
  data: Record<string, { pct: number; description?: string; source?: string }>;
  tone: "revenue" | "cost";
}) {
  const rows = Object.entries(data).sort((a, b) => b[1].pct - a[1].pct);

  return (
    <section className="min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-4">
      <div>
        <div className="al-eyebrow">{tone === "revenue" ? "Revenue breakdown" : "Cost structure"}</div>
        <h2 className="mt-1 text-lg">{title}</h2>
        <p className="mt-1 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>{subtitle}</p>
      </div>
      <div className="space-y-3">
        {rows.length ? rows.map(([label, item], index) => (
          <div key={label} className="space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate font-medium">{label}</span>
              <span className="font-mono tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>{item.pct}%</span>
            </div>
            <div className="bar-track h-2.5">
              <div
                className="bar-fill"
                style={{
                  width: `${Math.min(100, Math.max(4, item.pct))}%`,
                  background:
                    tone === "revenue"
                      ? SEGMENT_COLORS[index % SEGMENT_COLORS.length]
                      : "var(--al-on-surface-muted)",
                  opacity: tone === "cost" ? 0.72 : 1,
                }}
              />
            </div>
            {(item.description ?? item.source) ? (
              <p className="text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                {item.description ?? item.source}
              </p>
            ) : null}
          </div>
        )) : (
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>No segment data available.</p>
        )}
      </div>
    </section>
  );
}

function ValueChainPositionRail({
  layers,
  companies,
  activeLayer,
  activeTicker,
  signalMap,
  impactsByTicker,
  reviewedTickers,
  onSelectCompany,
  onOpenQuickBrief,
}: {
  layers: SupplyChainData["chain_layers"];
  companies: SupplyChainCompany[];
  activeLayer: string | null | undefined;
  activeTicker: string;
  signalMap: Map<string, LiveSignalSummary>;
  impactsByTicker: Map<string, RippleImpact>;
  reviewedTickers: ReadonlySet<string>;
  onSelectCompany: (ticker: string) => void;
  onOpenQuickBrief: (ticker: string) => void;
}) {
  if (layers.length === 0) return null;

  const normalizedActive = (activeLayer ?? "").trim().toLowerCase();
  const activeIndex = normalizedActive
    ? layers.findIndex(
        (layer) => layer.name.trim().toLowerCase() === normalizedActive,
      )
    : -1;

  const groupedByLayer = new Map<string, SupplyChainCompany[]>();
  const layerNameSet = new Set(layers.map((l) => l.name.trim().toLowerCase()));
  const unmappedCompanies: SupplyChainCompany[] = [];

  for (const company of companies) {
    const key = (company.layer ?? "").trim().toLowerCase();
    if (key && layerNameSet.has(key)) {
      const list = groupedByLayer.get(key);
      if (list) list.push(company);
      else groupedByLayer.set(key, [company]);
    } else {
      unmappedCompanies.push(company);
    }
  }

  const displayLayers = [
    ...layers.map((layer, index) => ({
      name: layer.name,
      color: layer.color ?? NODE_COLORS[index % NODE_COLORS.length],
      companies: groupedByLayer.get(layer.name.trim().toLowerCase()) ?? [],
      isStage: true,
    })),
    ...(unmappedCompanies.length > 0
      ? [
          {
            name: "Other ecosystem nodes",
            color: "#94a3b8",
            companies: unmappedCompanies,
            isStage: false,
          },
        ]
      : []),
  ];

  return (
    <div
      aria-label="Value-chain position rail"
      className="rounded-xl border p-3.5 sm:p-4 space-y-3"
      style={{
        borderColor: "var(--al-outline)",
        background: "color-mix(in srgb, var(--al-surface) 72%, transparent)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="al-eyebrow inline-flex items-center gap-1.5">
            <Layers className="size-3.5" aria-hidden style={{ color: "var(--al-gold)" }} />
            Value-chain position
          </span>
          {activeIndex >= 0 ? (
            <span
              className="rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums"
              style={{
                color: "var(--al-gold)",
                background: "color-mix(in srgb, var(--al-gold) 12%, transparent)",
                border: "1px solid color-mix(in srgb, var(--al-gold) 30%, transparent)",
              }}
            >
              Stage {activeIndex + 1} of {layers.length}
            </span>
          ) : null}
        </div>
        <span className="text-[11px] font-medium" style={{ color: "var(--al-on-surface-muted)" }}>
          Upstream → Downstream
        </span>
      </div>

      <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {displayLayers.map((layer, index) => {
          const isActiveLayer = index === activeIndex;
          const stageImpacts = layer.companies
            .map((c) => impactsByTicker.get(c.ticker.trim().toUpperCase()))
            .filter((imp): imp is RippleImpact => Boolean(imp));
          const stageDominantImpact = stageImpacts[0] ?? null;
          const stageStyleSpec = stageDominantImpact
            ? RIPPLE_STYLES[stageDominantImpact.tone]
            : null;

          return (
            <li
              key={layer.name}
              aria-current={isActiveLayer ? "step" : undefined}
              className="min-w-0 rounded-xl border p-3 space-y-2 transition-all"
              style={
                isActiveLayer
                  ? {
                      borderColor: stageStyleSpec
                        ? stageStyleSpec.accentBorder
                        : "var(--al-gold)",
                      background: stageStyleSpec
                        ? stageStyleSpec.surfaceTint
                        : "linear-gradient(135deg, color-mix(in srgb, var(--al-gold) 14%, var(--al-surface-elevated)) 0%, color-mix(in srgb, var(--al-gold-light) 8%, var(--al-surface-elevated)) 100%)",
                      boxShadow:
                        "0 0 0 1.5px color-mix(in srgb, var(--al-gold) 28%, transparent)",
                    }
                  : {
                      borderColor: stageStyleSpec
                        ? stageStyleSpec.accentBorder
                        : "var(--al-outline)",
                      background: stageStyleSpec
                        ? stageStyleSpec.surfaceTint
                        : "var(--al-surface-card)",
                    }
              }
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {isActiveLayer ? (
                    <Star
                      className="size-3 shrink-0 fill-current"
                      aria-hidden
                      style={{ color: "var(--al-gold)" }}
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="inline-block size-2 shrink-0 rounded-full"
                      style={{ background: "var(--al-on-surface-muted)", opacity: 0.55 }}
                    />
                  )}
                  <span
                    className={cn(
                      "truncate text-xs",
                      isActiveLayer
                        ? "font-bold text-[var(--al-on-surface)]"
                        : "font-semibold text-[var(--al-on-surface)]",
                    )}
                    title={layer.name}
                  >
                    {layer.name}
                  </span>
                </div>
                {layer.isStage ? (
                  <span
                    className="shrink-0 font-mono text-[10px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {index + 1}/{layers.length}
                  </span>
                ) : null}
              </div>

              {layer.companies.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {layer.companies.map((company) => {
                    const key = company.ticker.trim().toUpperCase();
                    const isSelectedCompany =
                      key === activeTicker.trim().toUpperCase();
                    const companySignal = getSignalForTicker(signalMap, company.ticker);
                    const impact = impactsByTicker.get(key) ?? null;
                    const impactStyle = impact ? RIPPLE_STYLES[impact.tone] : null;
                    const isReviewed = Boolean(companySignal && reviewedTickers.has(key));

                    return (
                      <div
                        key={company.ticker}
                        data-supply-chain-node={key}
                        className="inline-flex max-w-full flex-wrap items-center gap-1"
                      >
                        <TickerHoverPeek
                          ticker={company.ticker}
                          displayName={company.name}
                          market={marketForTicker(company.ticker)}
                          signal={companySignal?.signal ?? null}
                          conviction={companySignal?.avgConviction ?? null}
                          evidenceScore={companySignal?.avgEvidencePct ?? null}
                          thesis={companySignal?.latestThesis ?? null}
                          deskSummary={companySignal?.deskSummary ?? null}
                          footerHint="Click to inspect value-chain node →"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectCompany(company.ticker)}
                            aria-pressed={isSelectedCompany}
                            data-ripple-impact={impact?.label ?? "none"}
                            title={
                              impact
                                ? `${company.ticker} (${company.name}) · ${impact.label}: ${impact.rationale}`
                                : `${company.ticker} — ${company.name}`
                            }
                            className="inline-flex max-w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1 text-left text-xs transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
                            style={{
                              borderColor: impactStyle
                                ? impactStyle.accentBorder
                                : isSelectedCompany
                                  ? "var(--al-gold)"
                                  : "var(--al-outline)",
                              background: impactStyle
                                ? impactStyle.surfaceTint
                                : isSelectedCompany
                                  ? "color-mix(in srgb, var(--al-gold) 14%, var(--al-surface-elevated))"
                                  : "var(--al-surface-elevated)",
                              boxShadow: isSelectedCompany
                                ? "0 0 0 1.5px color-mix(in srgb, var(--al-gold) 55%, transparent)"
                                : undefined,
                            }}
                          >
                            {companySignal ? (
                              <LiveSignalDot
                                ticker={company.ticker}
                                summary={companySignal}
                                size="xs"
                              />
                            ) : null}
                            <span className="font-mono font-bold text-[var(--al-on-surface)]">
                              {company.ticker}
                            </span>
                            {isReviewed ? (
                              <span
                                data-testid={`supply-chain-reviewed-${key}`}
                                aria-label="Reviewed today"
                                title="Reviewed today"
                                className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[9px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                              >
                                ✓
                              </span>
                            ) : null}
                            {impact ? <RippleBadge impact={impact} compact /> : null}
                          </button>
                        </TickerHoverPeek>
                        {companySignal ? (
                          <button
                            type="button"
                            data-testid={`supply-chain-brief-${key}`}
                            data-surface="rail"
                            onClick={() => onOpenQuickBrief(key)}
                            title={`Open 30-second instant brief for ${company.ticker}`}
                            className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-lg border border-[var(--al-gold)]/45 bg-[var(--al-gold-container)]/35 px-1.5 font-mono text-[10px] font-bold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/65 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                          >
                            <Zap
                              className="size-2.5 shrink-0"
                              style={{ color: "var(--al-gold)" }}
                              aria-hidden
                            />
                            <span>30s</span>
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p
                  className="text-[11px] leading-4"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  External raw inputs &amp; IP
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function truncateNoteText(text: string, maxLength: number): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLength) return collapsed;
  if (maxLength <= 1) return collapsed.slice(0, maxLength);
  const limit = maxLength - 1;
  const slice = collapsed.slice(0, limit).trimEnd();
  const lastSpace = slice.lastIndexOf(" ");
  const cleanCut =
    lastSpace >= Math.floor(limit * 0.6)
      ? slice.slice(0, lastSpace).trimEnd()
      : slice;
  const base = cleanCut.replace(/[,;:\-·\s]+$/, "") || slice;
  return `${base}…`;
}

function buildSupplyChainCompanyNote(params: {
  company: SupplyChainCompany;
  chain: SupplyChainData;
  scenario: ShockScenarioId;
  scenarioLabel: string;
  impact: RippleImpact | null;
}): string {
  const { company, chain, scenario, scenarioLabel, impact } = params;
  const ticker = company.ticker.trim().toUpperCase();
  const layer = company.layer?.trim() || "Value Chain";

  const topSeg = Object.entries(company.revenue_segments).sort(
    (a, b) => b[1].pct - a[1].pct,
  )[0];
  const productSummary = company.products
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(", ");
  const segSummary = topSeg
    ? `${topSeg[0]} (${topSeg[1].pct}%${topSeg[1].description?.trim() ? ` — ${topSeg[1].description.trim()}` : ""})`
    : "";
  const baselineRole =
    [productSummary, segSummary ? `Top rev: ${segSummary}` : ""]
      .filter(Boolean)
      .join(" · ") ||
    chain.description?.trim() ||
    company.name;

  if (scenario !== "baseline" && impact) {
    const rationale = impact.rationale.trim() || baselineRole;
    const raw = `[Supply Chain · ${scenarioLabel} · ${impact.label}] ${ticker} (${layer}): ${rationale}`;
    return truncateNoteText(raw, TICKER_NOTE_MAX_LENGTH);
  }

  const raw = `[Supply Chain · ${chain.name}] ${ticker} (${layer}): ${baselineRole}`;
  return truncateNoteText(raw, TICKER_NOTE_MAX_LENGTH);
}

function CompanyAtGlance({
  company,
  chain,
  scenario,
  scenarioLabel,
  signalMap,
  impactsByTicker,
  reviewedTickers,
  onSelectCompany,
  onOpenQuickBrief,
}: {
  company: SupplyChainCompany;
  chain: SupplyChainData;
  scenario: ShockScenarioId;
  scenarioLabel: string;
  signalMap: Map<string, LiveSignalSummary>;
  impactsByTicker: Map<string, RippleImpact>;
  reviewedTickers: ReadonlySet<string>;
  onSelectCompany: (ticker: string) => void;
  onOpenQuickBrief: (ticker: string) => void;
}) {
  const companyLookup = useMemo(
    () =>
      new Map(
        chain.companies.map((c) => [c.ticker.trim().toUpperCase(), c.ticker] as const),
      ),
    [chain.companies],
  );

  const [savedNoteKey, setSavedNoteKey] = useState<string | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (saveNoteTimerRef.current !== null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  const companyKey = company.ticker.trim().toUpperCase();
  const companySignal = getSignalForTicker(signalMap, company.ticker);
  const companyImpact = impactsByTicker.get(companyKey) ?? null;
  const companyImpactStyle = companyImpact ? RIPPLE_STYLES[companyImpact.tone] : null;
  const isReviewed = Boolean(companySignal && reviewedTickers.has(companyKey));
  const pinnedTickers = usePinnedTickers();
  const normalizedPinKey = normalizePinnedTicker(company.ticker);
  const isActivePinned =
    normalizedPinKey.length > 0 && pinnedTickers.includes(normalizedPinKey);

  const noteScopeKey = `${companyKey}:${scenario === "baseline" ? "base" : scenario}`;
  const isSavedNote = savedNoteKey === noteScopeKey;

  const handleTogglePinActive = () => {
    if (!normalizedPinKey) return;
    togglePinnedTicker(company.ticker);
    playDeskSound("tick");
  };

  const handleSaveRiskNote = () => {
    const noteText = buildSupplyChainCompanyNote({
      company,
      chain,
      scenario,
      scenarioLabel,
      impact: companyImpact,
    });
    if (!noteText) return;
    const saved = saveTickerNote(company.ticker, noteText);
    if (!saved) return;
    playDeskSound("complete");
    const targetKey = noteScopeKey;
    setSavedNoteKey(targetKey);
    if (saveNoteTimerRef.current !== null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteKey((current) => (current === targetKey ? null : current));
      }
      saveNoteTimerRef.current = null;
    }, 1800);
  };

  return (
    <section
      className="relative min-w-0 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-5"
      style={
        companyImpactStyle
          ? { borderColor: companyImpactStyle.accentBorder }
          : undefined
      }
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: companyImpactStyle
            ? companyImpactStyle.accentBorder
            : "var(--al-gold)",
        }}
      />

      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">Company at a glance</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="text-xl">
              <span className="font-mono">{company.ticker}</span> — {company.name}
            </h2>
            {companySignal ? (
              <Pill
                variant={SIGNAL_PILL_VARIANT[companySignal.signal]}
                className="inline-flex items-center gap-1.5 uppercase tracking-wider"
              >
                <LiveSignalDot ticker={company.ticker} summary={companySignal} size="xs" />
                {companySignal.signal}
              </Pill>
            ) : null}
            {isReviewed ? (
              <span
                aria-label="Reviewed today"
                title="Reviewed today"
                className="inline-flex items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)]"
              >
                <span aria-hidden>✓</span>
                <span>Reviewed</span>
              </span>
            ) : null}
            {companyImpact ? <RippleBadge impact={companyImpact} /> : null}
          </div>
          {company.layer ? (
            <p className="mt-1 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
              {company.layer}
            </p>
          ) : null}
        </div>

        <div className="flex min-w-0 max-w-full flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {companySignal ? (
              <button
                type="button"
                data-testid="company-glance-brief-btn"
                onClick={() => onOpenQuickBrief(companyKey)}
                title={`Open 30-second instant brief for ${company.ticker}`}
                className="inline-flex w-fit cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)]/55 bg-[var(--al-gold-container)]/40 px-3.5 py-2 text-xs font-bold tracking-tight text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/70 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
              >
                <Zap
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span>30s Brief</span>
              </button>
            ) : null}
            <button
              type="button"
              data-testid="supply-chain-save-note-btn"
              data-saved={isSavedNote ? "true" : "false"}
              onClick={handleSaveRiskNote}
              title={
                scenario !== "baseline" && companyImpact
                  ? `Save ${company.ticker} ${scenarioLabel} risk exposure to private ticker note`
                  : `Save ${company.ticker} ${chain.name} supply-chain role to private ticker note`
              }
              className={cn(
                "al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70",
                isSavedNote &&
                  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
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
              <span>{isSavedNote ? "Saved" : "Save Risk to Note"}</span>
            </button>
            <button
              type="button"
              data-testid="supply-chain-pin-active-btn"
              aria-pressed={isActivePinned}
              data-pinned={isActivePinned ? "true" : "false"}
              onClick={handleTogglePinActive}
              title={
                isActivePinned
                  ? `Unpin ${company.ticker} from pinned ideas`
                  : `Pin ${company.ticker} to pinned ideas`
              }
              className={cn(
                "al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70",
                isActivePinned
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
              )}
            >
              <Star
                className={cn(
                  "size-3.5 shrink-0",
                  isActivePinned && "fill-current",
                )}
                fill={isActivePinned ? "currentColor" : "none"}
                aria-hidden="true"
              />
              <span>{isActivePinned ? "Pinned" : "Pin"}</span>
            </button>
            <TickerHoverPeek
              ticker={company.ticker}
              displayName={company.name}
              market={marketForTicker(company.ticker)}
              signal={companySignal?.signal ?? null}
              conviction={companySignal?.avgConviction ?? null}
              evidenceScore={companySignal?.avgEvidencePct ?? null}
              thesis={companySignal?.latestThesis ?? null}
              deskSummary={companySignal?.deskSummary ?? null}
            >
              <Link
                href={`/tickers?ticker=${encodeURIComponent(company.ticker)}`}
                className="al-gold-gradient inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
              >
                Open Decision Desk →
              </Link>
            </TickerHoverPeek>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            <MetricChip label="Upstream" value={company.receives_from.length} className="min-w-0 sm:min-w-[92px]" />
            <MetricChip label="Downstream" value={company.supplies_to.length} className="min-w-0 sm:min-w-[92px]" />
            <MetricChip label="Products" value={company.products.length} className="min-w-0 sm:min-w-[92px]" />
          </div>
        </div>
      </div>

      {companyImpact && companyImpactStyle ? (
        <div
          className="rounded-xl border px-3.5 py-2.5 text-xs leading-5"
          style={{
            borderColor: companyImpactStyle.badgeBorder,
            background: companyImpactStyle.surfaceTint,
            color: "var(--al-on-surface)",
          }}
        >
          <span className="font-semibold">{companyImpact.label}:</span>{" "}
          <span style={{ color: "var(--al-on-surface-muted)" }}>
            {companyImpact.rationale}
          </span>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="min-w-0">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <PackageOpen className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} /> Products
          </div>
          <div className="flex flex-wrap gap-2">
            {company.products.length ? (
              company.products.map((product) => (
                <Pill key={product} variant="gray" className="normal-case">
                  {product}
                </Pill>
              ))
            ) : (
              <span className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
                No product data.
              </span>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Factory className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} /> Receives from
          </div>
          <div className="flex flex-wrap gap-2">
            {company.receives_from.length ? (
              company.receives_from.map((peer) => {
                const matchedTicker = companyLookup.get(peer.trim().toUpperCase()) ?? null;
                const peerSignal = getSignalForTicker(signalMap, peer);

                if (matchedTicker) {
                  return (
                    <button
                      key={peer}
                      type="button"
                      onClick={() => onSelectCompany(matchedTicker)}
                      title={`Inspect ${matchedTicker} in Supply Chain${peerSignal ? ` · ${formatSignalTooltip(matchedTicker, peerSignal)}` : ""}`}
                      data-variant="gray"
                      className="al-pill normal-case cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                    >
                      {peerSignal ? (
                        <LiveSignalDot ticker={matchedTicker} summary={peerSignal} size="xs" />
                      ) : null}
                      <span className="font-mono font-bold text-[var(--al-on-surface)]">{peer}</span>
                      <ArrowUpRight className="size-3 opacity-75" aria-hidden />
                    </button>
                  );
                }

                return (
                  <Pill key={peer} variant="gray" className="normal-case opacity-90">
                    {peerSignal ? (
                      <LiveSignalDot ticker={peer} summary={peerSignal} size="xs" />
                    ) : null}
                    <span>{peer}</span>
                  </Pill>
                );
              })
            ) : (
              <span className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
                No upstream links.
              </span>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <LinkIcon className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} /> Supplies to
          </div>
          <div className="flex flex-wrap gap-2">
            {company.supplies_to.length ? (
              company.supplies_to.map((peer) => {
                const matchedTicker = companyLookup.get(peer.trim().toUpperCase()) ?? null;
                const peerSignal = getSignalForTicker(signalMap, peer);

                if (matchedTicker) {
                  return (
                    <button
                      key={peer}
                      type="button"
                      onClick={() => onSelectCompany(matchedTicker)}
                      title={`Inspect ${matchedTicker} in Supply Chain${peerSignal ? ` · ${formatSignalTooltip(matchedTicker, peerSignal)}` : ""}`}
                      data-variant="gray"
                      className="al-pill normal-case cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                    >
                      {peerSignal ? (
                        <LiveSignalDot ticker={matchedTicker} summary={peerSignal} size="xs" />
                      ) : null}
                      <span className="font-mono font-bold text-[var(--al-on-surface)]">{peer}</span>
                      <ArrowUpRight className="size-3 opacity-75" aria-hidden />
                    </button>
                  );
                }

                return (
                  <Pill key={peer} variant="gray" className="normal-case opacity-90">
                    {peerSignal ? (
                      <LiveSignalDot ticker={peer} summary={peerSignal} size="xs" />
                    ) : null}
                    <span>{peer}</span>
                  </Pill>
                );
              })
            ) : (
              <span className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
                No downstream links.
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border p-4 text-sm leading-6" style={{ borderColor: "var(--al-outline)", color: "var(--al-on-surface-muted)" }}>
        <strong className="font-mono text-[var(--al-on-surface)]">{company.ticker}</strong> sits inside {chain.name}. Click any linked peer badge with an arrow to jump across the chain and trace whether a catalyst is upstream input pressure, downstream demand, or company-specific execution.
      </div>
    </section>
  );
}

function SectorComparison({ chain }: { chain: SupplyChainData }) {
  const rows = chain.companies.map((company) => {
    const top = Object.entries(company.revenue_segments).sort((a, b) => b[1].pct - a[1].pct)[0];
    return { company, topLabel: top?.[0] ?? "No revenue segment", pct: top?.[1].pct ?? 0 };
  });

  return (
    <section className="min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Sector revenue comparison</div>
          <h2 className="mt-1 text-lg">Dominant revenue stream by company</h2>
        </div>
        <Pill variant="gray">{chain.companies.length} companies</Pill>
      </div>
      <div className="space-y-3">
        {rows.map(({ company, topLabel, pct }) => (
          <div key={company.ticker} className="grid gap-2 sm:grid-cols-[90px_1fr_56px] sm:items-center">
            <div className="font-mono text-sm font-bold">{company.ticker}</div>
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-3 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                <span className="truncate">{topLabel}</span>
              </div>
              <div className="bar-track mt-1 h-2.5">
                <div className="bar-fill" style={{ width: `${Math.min(100, Math.max(4, pct))}%` }} />
              </div>
            </div>
            <div className="text-right font-mono text-sm tabular-nums">{pct}%</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function NewsPulsePlaceholder({ chain }: { chain: SupplyChainData }) {
  return (
    <section className="min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Research overlay</div>
          <h2 className="mt-1 text-lg">Curated topology scope</h2>
        </div>
        <Pill variant="gray">static map</Pill>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 py-4">
        {chain.companies.slice(0, 12).map((company) => {
          return (
            <div
              key={company.ticker}
              className="flex size-16 items-center justify-center rounded-full border text-center font-mono text-sm font-bold text-[var(--al-on-surface)]"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface-elevated)",
              }}
            >
              {company.ticker}
            </div>
          );
        })}
      </div>
      <p className="text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
        These are the names in the curated map — sized equally, since the bubbles show membership, not weight. The map is built from known relationships and public disclosures. Use signal-card evidence to decide whether a new catalyst is actually moving through these suppliers, customers, or cost inputs.
      </p>
    </section>
  );
}

function SupplyChainMap({
  chain,
  activeTicker,
  onSelectCompany,
}: {
  chain: SupplyChainData;
  activeTicker: string | null;
  onSelectCompany: (ticker: string) => void;
}) {
  const flowMap = useMemo(() => buildFlowMap(chain), [chain]);

  return (
    <section className="min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Supply chain flow</div>
          <h2 className="mt-1 text-xl">{chain.name}</h2>
          <p className="mt-1 max-w-3xl text-sm" style={{ color: "var(--al-on-surface-muted)" }}>{chain.description}</p>
        </div>
        <Workflow className="size-6 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
      </div>

      <SupplyChainGraph
        layers={flowMap.layers.map((layer) => ({
          name: layer.name,
          color: layer.color,
          nodes: layer.nodes.map((node) => ({
            id: node.id,
            name: node.company?.name ?? "External input",
            hasCompany: Boolean(node.company),
          })),
        }))}
        flows={chain.key_flows}
        activeTicker={activeTicker}
        onSelect={onSelectCompany}
      />

      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        {flowMap.topFlows.map((flow) => (
          <div key={`${flow.from}-${flow.to}-${flow.label}`} className="rounded-xl border p-3" style={{ borderColor: "var(--al-outline)" }}>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="font-mono">{flow.from}</span>
              <ArrowRight className="size-3 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
              <span className="font-mono">{flow.to}</span>
            </div>
            <div className="mt-2 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
              {flow.label ?? "Mapped dependency"} · weight {flow.value}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function SupplyChainPage() {
  const { market } = useMarket();
  const { data: sectors } = useQuery({
    queryKey: ["supply-chain", "sectors", market],
    queryFn: () => fetchSupplyChainSectors(market),
    staleTime: 5 * 60 * 1000,
  });

  const { data: liveSignals } = useQuery({
    queryKey: ["supply-chain", "live-signals", market],
    queryFn: () => fetchSignals({ market, page: 1, page_size: 40 }),
    staleTime: 60_000,
    retry: false,
  });

  const signalMap = useMemo(
    () => buildSignalConsensusMap(liveSignals?.items),
    [liveSignals?.items],
  );

  const [selected, setSelected] = useState<string | null>(null);
  // Only honour the manual selection when it still belongs to the active market.
  const selectedInMarket = selected && (sectors ?? []).some((s) => s.id === selected);
  const sectorId = (selectedInMarket ? selected : null) ?? sectors?.[0]?.id ?? null;

  const { data: chain, isLoading, isError, refetch } = useQuery({
    queryKey: ["supply-chain", sectorId],
    queryFn: () => fetchSupplyChain(sectorId!),
    enabled: !!sectorId,
  });

  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [shockScenario, setShockScenario] = useState<ShockScenarioId>("baseline");
  const [quickBriefTicker, setQuickBriefTicker] = useState<string | null>(null);
  const [quickBriefQueue, setQuickBriefQueue] = useState<string[] | null>(null);
  const [myBookFilterScope, setMyBookFilterScope] = useState<string | null>(null);
  const [directorySearchState, setDirectorySearchState] = useState<{
    scope: string;
    query: string;
  } | null>(null);
  const [directoryLayerState, setDirectoryLayerState] = useState<{
    scope: string;
    layer: string;
  } | null>(null);
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const portfolioState = usePortfolioState();
  const magneticCardProps = useMagneticPointerProps<HTMLDivElement>();

  const ownedByTicker = useMemo(() => {
    const map = new Map<string, PortfolioHolding>();
    for (const holding of portfolioState.holdings) {
      const key = normalizeTickerKey(holding.ticker);
      if (key && !map.has(key)) {
        map.set(key, holding);
      }
    }
    return map;
  }, [portfolioState.holdings]);

  const activeTicker = selectedCompany ?? firstCompany(chain);
  const activeCompany = chain?.companies.find((company) => company.ticker === activeTicker) ?? chain?.companies[0] ?? null;

  const hasSectors = (sectors?.length ?? 0) > 0;
  const coveredChainTickers = useMemo(() => {
    if (!chain || signalMap.size === 0) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const company of chain.companies) {
      const key = company.ticker.trim().toUpperCase();
      if (!key || seen.has(key)) continue;
      if (getSignalForTicker(signalMap, key) != null) {
        seen.add(key);
        out.push(key);
      }
    }
    return out;
  }, [chain, signalMap]);

  const coveredInChain = coveredChainTickers.length;

  const reviewedInChain = useMemo(() => {
    if (coveredChainTickers.length === 0 || reviewedTickers.size === 0) return 0;
    return coveredChainTickers.filter((ticker) => reviewedTickers.has(ticker)).length;
  }, [coveredChainTickers, reviewedTickers]);

  const handleOpenQuickBrief = useCallback(
    (ticker: string, queue?: readonly string[]) => {
      const sym = ticker.trim().toUpperCase();
      if (!sym) return;
      if (queue && queue.length > 0) {
        const seen = new Set<string>();
        const normalizedQueue: string[] = [];
        for (const item of queue) {
          const key = item.trim().toUpperCase();
          if (!key || seen.has(key)) continue;
          seen.add(key);
          normalizedQueue.push(key);
        }
        setQuickBriefQueue(
          normalizedQueue.length > 0 ? normalizedQueue : null,
        );
      } else {
        setQuickBriefQueue(null);
      }
      setQuickBriefTicker(sym);
    },
    [],
  );

  const handleStartShockBlitz = useCallback(
    (tickers: string[]) => {
      if (tickers.length === 0) return;
      handleOpenQuickBrief(tickers[0], tickers);
    },
    [handleOpenQuickBrief],
  );

  const handleSelectShockScenario = useCallback((next: ShockScenarioId) => {
    setShockScenario(next);
    setQuickBriefQueue(null);
  }, []);

  const effectiveQuickBriefQueue = useMemo(() => {
    if (!quickBriefQueue || quickBriefQueue.length === 0) {
      return coveredChainTickers;
    }
    const coveredSet = new Set(coveredChainTickers);
    const filtered = quickBriefQueue.filter((sym) => coveredSet.has(sym));
    return filtered.length > 0 ? filtered : coveredChainTickers;
  }, [quickBriefQueue, coveredChainTickers]);

  const effectiveQuickBriefTicker =
    quickBriefTicker && coveredChainTickers.includes(quickBriefTicker)
      ? quickBriefTicker
      : null;

  const quickBriefCompanyName = useMemo(() => {
    if (!effectiveQuickBriefTicker || !chain) return null;
    return (
      chain.companies.find(
        (c) => c.ticker.trim().toUpperCase() === effectiveQuickBriefTicker,
      )?.name ?? null
    );
  }, [effectiveQuickBriefTicker, chain]);

  const emptyStateBridge = useMemo(
    () =>
      !hasSectors && sectors
        ? buildCrossMarketBridge(market, null, "baseline")
        : null,
    [hasSectors, sectors, market],
  );

  const simulation = useMemo<RippleSimulationResult>(() => {
    if (!chain) {
      return {
        scenario: shockScenario,
        impactsByTicker: new Map(),
        readoutText: "",
        comparePair: null,
      };
    }
    return buildRippleSimulation(chain, shockScenario, signalMap);
  }, [chain, shockScenario, signalMap]);

  const ownedChainMatches = useMemo(() => {
    if (!chain || ownedByTicker.size === 0) return [];
    const seen = new Set<string>();
    const matches: Array<{
      ticker: string;
      company: SupplyChainCompany;
      holding: PortfolioHolding;
      stage: string | null;
      impact: RippleImpact | null;
      signal: LiveSignalSummary | null;
    }> = [];

    for (const company of chain.companies) {
      const normKey = normalizeTickerKey(company.ticker);
      if (!normKey || seen.has(normKey)) continue;
      const holding = ownedByTicker.get(normKey);
      if (!holding) continue;
      seen.add(normKey);
      const displayTicker = company.ticker.trim().toUpperCase();
      const stage =
        company.layer?.trim() ||
        Object.keys(company.revenue_segments)[0] ||
        null;
      matches.push({
        ticker: displayTicker,
        company,
        holding,
        stage,
        impact: simulation.impactsByTicker.get(displayTicker) ?? null,
        signal: getSignalForTicker(signalMap, company.ticker),
      });
    }

    return matches;
  }, [chain, ownedByTicker, simulation.impactsByTicker, signalMap]);

  const directoryLayerOptions = useMemo(() => {
    if (!chain) return [];
    const counts = new Map<string, { name: string; count: number }>();

    for (const layer of chain.chain_layers) {
      const trimmed = layer.name.trim();
      if (!trimmed) continue;
      const norm = trimmed.toLowerCase();
      if (!counts.has(norm)) {
        counts.set(norm, { name: trimmed, count: 0 });
      }
    }

    for (const company of chain.companies) {
      const trimmed = (company.layer ?? "").trim();
      if (!trimmed) continue;
      const norm = trimmed.toLowerCase();
      const existing = counts.get(norm);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(norm, { name: trimmed, count: 1 });
      }
    }

    return Array.from(counts.values()).filter((entry) => entry.count > 0);
  }, [chain]);

  const myBookScopeKey = sectorId ? `${market}:${sectorId}` : null;
  const myBookOnly =
    ownedChainMatches.length > 0 &&
    myBookScopeKey !== null &&
    myBookFilterScope === myBookScopeKey;

  const directorySearch =
    myBookScopeKey !== null && directorySearchState?.scope === myBookScopeKey
      ? directorySearchState.query
      : "";
  const selectedLayer =
    myBookScopeKey !== null && directoryLayerState?.scope === myBookScopeKey
      ? directoryLayerState.layer
      : null;

  const trimmedDirectorySearch = directorySearch.trim().toLowerCase();
  const hasActiveDirectoryFilter =
    myBookOnly || selectedLayer !== null || trimmedDirectorySearch.length > 0;

  const visibleCompanies = useMemo(() => {
    if (!chain) return [];
    const normalizedLayer = selectedLayer?.trim().toLowerCase() ?? null;

    return chain.companies.filter((company) => {
      if (myBookOnly && !ownedByTicker.has(normalizeTickerKey(company.ticker))) {
        return false;
      }
      if (
        normalizedLayer !== null &&
        (company.layer ?? "").trim().toLowerCase() !== normalizedLayer
      ) {
        return false;
      }
      if (trimmedDirectorySearch.length > 0) {
        const haystack = [
          company.ticker,
          company.name,
          company.layer ?? "",
          ...(company.products ?? []),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(trimmedDirectorySearch)) {
          return false;
        }
      }
      return true;
    });
  }, [chain, myBookOnly, ownedByTicker, selectedLayer, trimmedDirectorySearch]);

  const handleToggleMyBookOnly = useCallback(() => {
    if (!myBookScopeKey || ownedChainMatches.length === 0) return;
    playDeskSound("tick");
    setMyBookFilterScope((current) =>
      current === myBookScopeKey ? null : myBookScopeKey,
    );
  }, [myBookScopeKey, ownedChainMatches.length]);

  const handleDirectorySearchChange = useCallback(
    (nextValue: string) => {
      if (!myBookScopeKey) return;
      setDirectorySearchState(
        nextValue.length > 0
          ? { scope: myBookScopeKey, query: nextValue }
          : null,
      );
    },
    [myBookScopeKey],
  );

  const handleClearDirectorySearch = useCallback(() => {
    playDeskSound("tick");
    setDirectorySearchState(null);
  }, []);

  const handleSelectLayer = useCallback(
    (layerName: string | null) => {
      if (!myBookScopeKey) return;
      playDeskSound("tick");
      if (layerName === null) {
        setDirectoryLayerState(null);
        return;
      }
      const nextNorm = layerName.trim().toLowerCase();
      setDirectoryLayerState((current) => {
        if (
          current?.scope === myBookScopeKey &&
          current.layer.trim().toLowerCase() === nextNorm
        ) {
          return null;
        }
        return { scope: myBookScopeKey, layer: layerName };
      });
    },
    [myBookScopeKey],
  );

  const handleResetDirectoryFilters = useCallback(() => {
    playDeskSound("tick");
    setDirectorySearchState(null);
    setDirectoryLayerState(null);
    setMyBookFilterScope(null);
  }, []);

  const printDateStamp = new Date().toISOString().slice(0, 10);
  const printMarketLabel =
    market === "hk" ? "Hong Kong (HKEX)" : "US Equities";
  const activeSectorName =
    chain?.name ??
    (sectors ?? []).find((s) => s.id === sectorId)?.name ??
    (emptyStateBridge ? "Cross-Market Bridge" : "All Sectors");
  const activeScenarioMeta =
    SHOCK_SCENARIOS.find((s) => s.id === shockScenario) ?? SHOCK_SCENARIOS[0];
  const printScenarioLabel =
    shockScenario === "baseline" ? "Baseline Map" : activeScenarioMeta.label;

  return (
    <div className="min-w-0 space-y-5">
      {/* Print-Only Institutional Supply-Chain Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="supply-chain-print-masthead"
        aria-label="Supply chain and shock ripple map print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Supply Chain &amp; Shock Ripple Map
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
              Sector:
            </strong>{" "}
            {activeSectorName}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Scenario:
            </strong>{" "}
            {printScenarioLabel}
          </span>
          {chain ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-[var(--al-on-surface)]">
                  Coverage:
                </strong>{" "}
                {coveredInChain}/{chain.companies.length} desk-covered
              </span>
            </>
          ) : null}
        </div>
        <p className="mt-1 text-[10px] leading-4 text-[var(--al-on-surface-muted)]">
          Curated value-chain topology &amp; tactical shock simulation · Not financial advice.
        </p>
      </section>

      <div className="al-print-hide print:hidden">
        <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
      </div>
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">Supply Chain Intelligence</div>
          <h1 className="mt-1 text-2xl sm:text-3xl md:text-4xl">Market structure, not just tickers</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Curated topology from public disclosures: revenue streams, cost inputs, company relationships, and sector flow.
          </p>
        </div>
        {hasSectors ? (
          <label className="flex w-full flex-col gap-1 text-sm md:w-auto md:min-w-60">
            <span className="al-eyebrow">Sector · {MARKET_LABELS[market].short}</span>
            <select
              className="rounded-xl border bg-background px-3 py-2 text-sm"
              style={{ borderColor: "var(--al-outline)" }}
              value={sectorId ?? ""}
              onChange={(event) => {
                setSelected(event.target.value);
                setSelectedCompany(null);
                setQuickBriefTicker(null);
                setQuickBriefQueue(null);
                setMyBookFilterScope(null);
                setDirectorySearchState(null);
                setDirectoryLayerState(null);
              }}
              disabled={!sectors}
            >
              {(sectors ?? []).map((sector) => (
                <option key={sector.id} value={sector.id}>{sector.name}</option>
              ))}
            </select>
          </label>
        ) : null}
      </header>

      {!hasSectors && sectors ? (
        <div className="space-y-4">
          <EmptyState
            title={`No ${MARKET_LABELS[market].name} supply-chain coverage yet`}
            detail={`Curated supply-chain topology currently covers ${MARKET_LABELS.us.name} sectors only (AI & Semiconductors, Space & Rocket, Optical). Switch the market toggle back to ${MARKET_LABELS.us.short} to explore them.`}
          />
          {emptyStateBridge ? (
            <section className="min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
              <CrossMarketBridgeStrip
                bridge={emptyStateBridge}
                signalMap={signalMap}
              />
            </section>
          ) : null}
        </div>
      ) : null}

      {hasSectors && isLoading ? <Skeleton className="h-96 w-full rounded-2xl" /> : null}
      {hasSectors && isError ? <ErrorState title="Failed to load supply chain" onRetry={() => refetch()} /> : null}

      {hasSectors && chain ? (
        <>
          <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MetricChip label="Companies" value={chain.companies.length} className="min-w-0" />
            <MetricChip label="Flows" value={chain.key_flows.length} className="min-w-0" />
            <MetricChip label="Layers" value={chain.chain_layers.length} className="min-w-0" />
            <MetricChip label="Selected" value={activeCompany?.ticker ?? "-"} className="min-w-0" />
          </section>

          <RippleImpactSimulator
            scenario={shockScenario}
            onSelectScenario={handleSelectShockScenario}
            simulation={simulation}
            chain={chain}
            market={market}
            signalMap={signalMap}
            reviewedTickers={reviewedTickers}
            onOpenQuickBrief={handleOpenQuickBrief}
            onStartShockBlitz={handleStartShockBlitz}
          />

          {ownedChainMatches.length > 0 ? (
            <section
              data-testid="supply-chain-portfolio-exposure"
              aria-label="Your portfolio exposure in this supply chain"
              className="relative min-w-0 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-3"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                style={{
                  background:
                    "linear-gradient(90deg, var(--al-gold), var(--al-gold-light), transparent)",
                }}
              />

              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="al-eyebrow inline-flex items-center gap-1.5">
                    <Briefcase
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                      style={{ color: "var(--al-gold)" }}
                    />
                    <span>Portfolio exposure</span>
                  </div>
                  <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
                    Your Book Exposure ({ownedChainMatches.length} held)
                  </h2>
                  <p
                    className="mt-0.5 text-xs leading-5"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {shockScenario === "baseline"
                      ? `Owned positions mapped inside ${chain.name} — tap any holding to inspect dependencies.`
                      : `${activeScenarioMeta.label} read-through across your ${ownedChainMatches.length} held ${pluralize(ownedChainMatches.length, "position")} in ${chain.name}.`}
                  </p>
                </div>

                <Link
                  href="/portfolio"
                  data-testid="supply-chain-portfolio-link"
                  className="al-chip-btn al-print-hide print:hidden shrink-0 whitespace-nowrap hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                  style={{
                    color: "var(--al-gold)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                    background:
                      "color-mix(in srgb, var(--al-gold) 9%, var(--al-surface-card))",
                  }}
                >
                  <span>Portfolio →</span>
                </Link>
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {ownedChainMatches.map((item) => {
                  const isFocused = activeCompany?.ticker === item.company.ticker;
                  const shockSpec = item.impact
                    ? getExposureShockSpec(item.impact)
                    : null;

                  return (
                    <div
                      key={item.ticker}
                      data-testid={`supply-chain-exposure-item-${item.ticker}`}
                      className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-xl border bg-[var(--al-surface-elevated)] px-2.5 py-1.5 text-xs transition-colors"
                      style={{
                        borderColor: isFocused
                          ? "color-mix(in srgb, var(--al-gold) 55%, var(--al-outline))"
                          : "var(--al-outline)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCompany(item.company.ticker)}
                        title={`Inspect ${item.ticker} (${item.company.name}) in ${chain.name}`}
                        className="inline-flex min-w-0 max-w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                      >
                        {item.signal ? (
                          <LiveSignalDot
                            ticker={item.ticker}
                            summary={item.signal}
                            size="xs"
                          />
                        ) : null}
                        <span className="font-mono font-bold text-[var(--al-on-surface)]">
                          {item.ticker}
                        </span>
                        <span
                          className="shrink-0 whitespace-nowrap font-mono text-[11px] tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {formatSharesLabel(item.holding.shares)}
                        </span>
                        {item.stage ? (
                          <span
                            className="truncate text-[11px]"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            · {item.stage}
                          </span>
                        ) : null}
                        {item.impact && shockSpec ? (
                          <span
                            data-testid={`supply-chain-exposure-impact-${item.ticker}`}
                            data-shock-polarity={item.impact.polarity}
                            data-shock-direction={shockSpec.direction}
                            title={item.impact.rationale}
                            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight"
                            style={{
                              background: shockSpec.bg,
                              color: shockSpec.fg,
                              borderColor: shockSpec.border,
                            }}
                          >
                            {shockSpec.label}
                          </span>
                        ) : null}
                      </button>

                      {item.signal ? (
                        <button
                          type="button"
                          data-testid={`supply-chain-exposure-brief-${item.ticker}`}
                          onClick={() => handleOpenQuickBrief(item.ticker)}
                          title={`Open 30-second instant brief for ${item.ticker}`}
                          className="al-print-hide print:hidden inline-flex h-6 shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--al-gold)]/45 bg-[var(--al-gold-container)]/35 px-2 font-mono text-[10px] font-bold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/65 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                        >
                          <Zap
                            className="size-2.5 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                          <span>30s</span>
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className="min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="al-eyebrow">Ecosystem overview &amp; company deep dive</div>
                <h2 className="mt-1 text-lg">Value-chain position, ripple exposure &amp; company cards</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {signalMap.size > 0 ? (
                  <div
                    className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    <span className="font-semibold uppercase tracking-wider text-[10px]">
                      Live signals{coveredInChain > 0 ? ` (${coveredInChain})` : ""}:
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="inline-block size-2 rounded-full"
                        style={{ background: "var(--al-bullish)" }}
                        aria-hidden
                      />
                      Bullish
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="inline-block size-2 rounded-full"
                        style={{ background: "var(--al-neutral)" }}
                        aria-hidden
                      />
                      Neutral
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="inline-block size-2 rounded-full"
                        style={{ background: "var(--al-bearish)" }}
                        aria-hidden
                      />
                      Bearish
                    </span>
                    {reviewedInChain > 0 ? (
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--al-on-surface)]">
                        · ✓ {reviewedInChain}/{coveredInChain}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                <Network className="size-5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
              </div>
            </div>

            <ValueChainPositionRail
              layers={chain.chain_layers}
              companies={chain.companies}
              activeLayer={activeCompany?.layer}
              activeTicker={activeCompany?.ticker ?? ""}
              signalMap={signalMap}
              impactsByTicker={simulation.impactsByTicker}
              reviewedTickers={reviewedTickers}
              onSelectCompany={setSelectedCompany}
              onOpenQuickBrief={handleOpenQuickBrief}
            />

            {chain.companies.length > 1 ? (
              <div
                data-testid="supply-chain-directory-filter"
                className="al-print-hide print:hidden min-w-0 max-w-full space-y-2.5"
              >
                <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                  <span
                    data-testid="supply-chain-directory-count"
                    className="text-xs font-medium tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {hasActiveDirectoryFilter
                      ? `Showing ${visibleCompanies.length} of ${chain.companies.length} ${pluralize(chain.companies.length, "company", "companies")}`
                      : `Company breakdown · ${chain.companies.length} ${pluralize(chain.companies.length, "company", "companies")}`}
                  </span>

                  <div className="flex min-w-0 max-w-full flex-1 flex-wrap items-center justify-end gap-2 sm:flex-initial">
                    <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-initial">
                      <Search
                        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--al-on-surface-muted)]"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        data-testid="supply-chain-directory-search"
                        aria-label="Filter supply chain companies"
                        placeholder="Filter ticker, company, or layer…"
                        value={directorySearch}
                        onChange={(event) =>
                          handleDirectorySearchChange(event.target.value)
                        }
                        className="h-8 w-full min-w-0 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] pl-8 pr-8 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/35 [&::-webkit-search-cancel-button]:appearance-none"
                      />
                      {directorySearch.length > 0 ? (
                        <button
                          type="button"
                          data-testid="supply-chain-directory-search-clear"
                          aria-label="Clear company search"
                          onClick={handleClearDirectorySearch}
                          className="absolute right-1.5 top-1/2 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:bg-[var(--al-surface-card)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                        >
                          <X className="size-3" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>

                    {ownedChainMatches.length > 0 ? (
                      <button
                        type="button"
                        data-testid="supply-chain-my-book-filter-btn"
                        aria-pressed={myBookOnly}
                        data-active={myBookOnly ? "true" : "false"}
                        onClick={handleToggleMyBookOnly}
                        title={
                          myBookOnly
                            ? "Show all companies in this supply chain"
                            : `Filter company cards to your ${ownedChainMatches.length} held ${pluralize(ownedChainMatches.length, "position")}`
                        }
                        className={cn(
                          "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 print:hidden",
                          myBookOnly
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                        )}
                      >
                        <Briefcase className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>My Book ({ownedChainMatches.length})</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {directoryLayerOptions.length >= 2 ? (
                  <div
                    data-testid="supply-chain-layer-filter"
                    role="group"
                    aria-label="Filter companies by value-chain layer"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                  >
                    <button
                      type="button"
                      data-testid="supply-chain-layer-pill-all"
                      aria-pressed={selectedLayer === null}
                      data-active={selectedLayer === null ? "true" : "false"}
                      onClick={() => handleSelectLayer(null)}
                      className={cn(
                        "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                        selectedLayer === null
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                      )}
                    >
                      <span>All Layers ({chain.companies.length})</span>
                    </button>

                    {directoryLayerOptions.map((layer, idx) => {
                      const active =
                        selectedLayer !== null &&
                        selectedLayer.trim().toLowerCase() ===
                          layer.name.trim().toLowerCase();
                      return (
                        <button
                          key={layer.name.toLowerCase()}
                          type="button"
                          data-testid={`supply-chain-layer-pill-${idx}`}
                          data-layer-name={layer.name}
                          aria-pressed={active}
                          data-active={active ? "true" : "false"}
                          onClick={() => handleSelectLayer(layer.name)}
                          className={cn(
                            "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                            active
                              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                              : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                          )}
                        >
                          <span className="truncate">{layer.name}</span>{" "}
                          <span className="shrink-0">({layer.count})</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}

            {chain.companies.length > 0 && visibleCompanies.length === 0 ? (
              <div
                data-testid="supply-chain-directory-empty"
                role="status"
                className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-6 text-center"
              >
                <p
                  className="text-xs font-medium"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  No companies match the active filters.
                </p>
                <button
                  type="button"
                  data-testid="supply-chain-directory-reset-btn"
                  onClick={handleResetDirectoryFilters}
                  className="al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] print:hidden"
                >
                  <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
                  <span>Reset filters</span>
                </button>
              </div>
            ) : (
              <div
                aria-label="Supply chain company cards"
                className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
              >
              {visibleCompanies.map((company, idx) => {
                const key = company.ticker.trim().toUpperCase();
                const companySignal = getSignalForTicker(signalMap, company.ticker);
                const isSelected = activeCompany?.ticker === company.ticker;
                const impact = simulation.impactsByTicker.get(key) ?? null;
                const impactStyle = impact ? RIPPLE_STYLES[impact.tone] : null;
                const isReviewed = Boolean(companySignal && reviewedTickers.has(key));
                const ownedHolding = ownedByTicker.get(normalizeTickerKey(company.ticker)) ?? null;
                const cappedStaggerIdx = Math.min(idx, 8);

                return (
                  <div
                    key={`${sectorId ?? "chain"}:${shockScenario}:${company.ticker}`}
                    data-testid="supply-chain-company-card"
                    data-supply-chain-card={key}
                    {...magneticCardProps}
                    className={cn(
                      "al-magnetic-card al-stagger-in al-card-interactive flex min-w-0 flex-col justify-between rounded-xl border bg-[var(--al-surface-elevated)] px-3 py-2.5 transition-all",
                      isSelected && "shadow-sm",
                    )}
                    style={
                      {
                        "--stagger-idx": cappedStaggerIdx,
                        borderColor: impactStyle
                          ? impactStyle.accentBorder
                          : isSelected
                            ? "var(--al-gold)"
                            : "var(--al-outline)",
                        background: impactStyle
                          ? impactStyle.surfaceTint
                          : isSelected
                            ? "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-elevated))"
                            : "var(--al-surface-elevated)",
                        boxShadow: isSelected
                          ? "0 0 0 1.5px color-mix(in srgb, var(--al-gold) 45%, transparent)"
                          : undefined,
                      } as CSSProperties
                    }
                  >
                    <TickerHoverPeek
                      ticker={company.ticker}
                      displayName={company.name}
                      market={marketForTicker(company.ticker)}
                      signal={companySignal?.signal ?? null}
                      conviction={companySignal?.avgConviction ?? null}
                      evidenceScore={companySignal?.avgEvidencePct ?? null}
                      thesis={companySignal?.latestThesis ?? null}
                      deskSummary={companySignal?.deskSummary ?? null}
                      className="block min-w-0 w-full flex-1"
                      footerHint="Click to inspect value-chain node →"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCompany(company.ticker)}
                        aria-pressed={isSelected}
                        data-ripple-impact={impact?.label ?? "none"}
                        className="min-w-0 w-full flex-1 cursor-pointer space-y-1.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                      >
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-mono text-sm font-bold text-[var(--al-on-surface)]">
                              {company.ticker}
                            </span>
                            {isReviewed ? (
                              <span
                                data-testid={`supply-chain-card-reviewed-${key}`}
                                aria-label="Reviewed today"
                                title="Reviewed today"
                                className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)]"
                              >
                                ✓
                              </span>
                            ) : null}
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {ownedHolding ? (
                              <span
                                data-testid={`supply-chain-in-book-${key}`}
                                title={`Held in portfolio (${formatSharesLabel(ownedHolding.shares)})`}
                                className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                                style={{
                                  color: "var(--al-gold)",
                                  borderColor:
                                    "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                                  background:
                                    "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                                }}
                              >
                                In Book
                              </span>
                            ) : null}
                            {companySignal ? (
                              <LiveSignalDot ticker={company.ticker} summary={companySignal} size="xs" />
                            ) : null}
                          </span>
                        </div>
                        <div className="truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                          {company.name}
                        </div>
                        {impact ? (
                          <div className="pt-0.5">
                            <RippleBadge impact={impact} compact />
                          </div>
                        ) : company.layer ? (
                          <div
                            className="truncate text-[10px] font-medium"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {company.layer}
                          </div>
                        ) : null}
                      </button>
                    </TickerHoverPeek>

                    {companySignal ? (
                      <div
                        className="mt-2 flex min-w-0 items-center justify-between gap-1.5 border-t pt-1.5"
                        style={{
                          borderColor: "color-mix(in srgb, var(--al-outline) 70%, transparent)",
                        }}
                      >
                        <span
                          className="truncate font-mono text-[10px] font-medium tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {companySignal.desks} {pluralize(companySignal.desks, "desk")}
                        </span>
                        <button
                          type="button"
                          data-testid={`supply-chain-brief-${key}`}
                          data-surface="card"
                          onClick={() => handleOpenQuickBrief(key)}
                          title={`Open 30-second instant brief for ${company.ticker}`}
                          className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--al-gold)]/45 bg-[var(--al-gold-container)]/35 px-2 font-mono text-[10px] font-bold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)] hover:bg-[var(--al-gold-container)]/65 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                        >
                          <Zap
                            className="size-2.5 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden
                          />
                          <span>30s</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
              </div>
            )}
          </section>

          {activeCompany ? (
            <>
              <CompanyAtGlance
                company={activeCompany}
                chain={chain}
                scenario={shockScenario}
                scenarioLabel={activeScenarioMeta.label}
                signalMap={signalMap}
                impactsByTicker={simulation.impactsByTicker}
                reviewedTickers={reviewedTickers}
                onSelectCompany={setSelectedCompany}
                onOpenQuickBrief={handleOpenQuickBrief}
              />
              <section className="grid gap-5 lg:grid-cols-2">
                <SegmentBars
                  title={`${activeCompany.ticker} revenue`}
                  subtitle={`How ${activeCompany.name} earns money`}
                  data={activeCompany.revenue_segments}
                  tone="revenue"
                />
                <SegmentBars
                  title={`${activeCompany.ticker} cost inputs`}
                  subtitle={`Where ${activeCompany.ticker}'s money and operational risk go`}
                  data={activeCompany.cost_inputs}
                  tone="cost"
                />
              </section>
            </>
          ) : null}

          {chain.key_flows.length ? (
            <SupplyChainMap chain={chain} activeTicker={activeCompany?.ticker ?? null} onSelectCompany={setSelectedCompany} />
          ) : null}

          <NewsPulsePlaceholder chain={chain} />

          <SectorComparison chain={chain} />

          <section className="min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
            <div className="flex items-center gap-2">
              <Activity className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
              <h2 className="text-lg">Research use</h2>
            </div>
            <p className="mt-3 text-sm leading-7" style={{ color: "var(--al-on-surface-muted)" }}>
              Treat this as the structural map behind the weekly analysis. A headline on one company should be checked against customers, suppliers, revenue concentration, and cost exposure before it becomes a thesis.
            </p>
          </section>
        </>
      ) : null}

      <InstantThesisPulseModal
        ticker={effectiveQuickBriefTicker}
        companyName={quickBriefCompanyName}
        cards={liveSignals?.items ?? []}
        tickerQueue={effectiveQuickBriefQueue}
        reviewedTickers={reviewedTickers}
        onToggleReviewed={toggleReviewed}
        onNavigateTicker={(next) => setQuickBriefTicker(next)}
        onClose={() => {
          setQuickBriefTicker(null);
          setQuickBriefQueue(null);
        }}
      />
    </div>
  );
}
