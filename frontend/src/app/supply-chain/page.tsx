"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Factory,
  Layers,
  LinkIcon,
  Network,
  PackageOpen,
  Star,
  Workflow,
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
import { ErrorState, EmptyState } from "@/components/StateMessage";
import { MetricChip, Pill, type PillVariant } from "@/components/primitives";
import { HubSubNav } from "@/components/HubSubNav";
import { RESEARCH_SUB_NAV } from "@/lib/hub-nav";
import { cn } from "@/lib/utils";
import { useMarket, MARKET_LABELS } from "@/lib/market-context";

const NODE_COLORS = ["#5C9CE6", "#81C784", "#FFB74D", "#CE93D8", "#F06292", "#94a3b8"];
const SEGMENT_COLORS = ["#5C9CE6", "#C8A951", "#81C784", "#F06292", "#CE93D8", "#FFB74D"];

interface LiveSignalSummary {
  signal: Signal;
  desks: number;
  bullish: number;
  neutral: number;
  bearish: number;
}

const SIGNAL_DOT_COLOR: Record<Signal, string> = {
  BULLISH: "var(--al-bullish)",
  BEARISH: "var(--al-bearish)",
  NEUTRAL: "var(--al-amber-bold)",
};

const SIGNAL_PILL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "amber",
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
    for (const card of deskCards) {
      const sig = normalizeSignal(card.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;
    }

    const signal: Signal =
      bullish > bearish && bullish >= neutral
        ? "BULLISH"
        : bearish > bullish && bearish >= neutral
          ? "BEARISH"
          : "NEUTRAL";

    map.set(ticker, {
      signal,
      desks: deskCards.length,
      bullish,
      neutral,
      bearish,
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
        boxShadow: `0 0 0 2.5px color-mix(in srgb, ${color} 22%, transparent)`,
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
    <section className="al-glass min-w-0 p-4 sm:p-5 space-y-4">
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
                className={cn("bar-fill", tone === "cost" && "bar-bearish")}
                style={{
                  width: `${Math.min(100, Math.max(4, item.pct))}%`,
                  background: tone === "revenue" ? SEGMENT_COLORS[index % SEGMENT_COLORS.length] : undefined,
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
  activeLayer,
  companyTicker,
}: {
  layers: SupplyChainData["chain_layers"];
  activeLayer: string | null | undefined;
  companyTicker: string;
}) {
  if (layers.length === 0) return null;

  const normalizedActive = (activeLayer ?? "").trim().toLowerCase();
  const activeIndex = normalizedActive
    ? layers.findIndex((layer) => layer.name.trim().toLowerCase() === normalizedActive)
    : -1;

  return (
    <div
      aria-label="Value-chain position rail"
      className="rounded-xl border p-3.5 sm:p-4 space-y-2.5"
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

      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
        {layers.map((layer, index) => {
          const isActive = index === activeIndex;
          const isUpstream = activeIndex >= 0 && index < activeIndex;
          const isDownstream = activeIndex >= 0 && index > activeIndex;
          const isGoldConnector = index === activeIndex - 1 || index === activeIndex;
          const stageColor = layer.color ?? NODE_COLORS[index % NODE_COLORS.length];

          return (
            <li key={layer.name} className="inline-flex max-w-full items-center gap-1.5">
              <div
                aria-current={isActive ? "step" : undefined}
                title={
                  isActive
                    ? `${companyTicker} operates in ${layer.name}`
                    : isUpstream
                      ? `Upstream layer: ${layer.name}`
                      : isDownstream
                        ? `Downstream layer: ${layer.name}`
                        : layer.name
                }
                className={cn(
                  "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all",
                  isActive ? "font-bold" : "font-medium",
                )}
                style={
                  isActive
                    ? {
                        borderColor: "var(--al-gold)",
                        color: "var(--al-on-surface)",
                        background:
                          "linear-gradient(135deg, color-mix(in srgb, var(--al-gold) 18%, var(--al-surface-elevated)) 0%, color-mix(in srgb, var(--al-gold-light) 10%, var(--al-surface-elevated)) 100%)",
                        boxShadow:
                          "0 0 0 2px color-mix(in srgb, var(--al-gold) 16%, transparent), var(--al-shadow-gold)",
                      }
                    : {
                        borderColor: "var(--al-outline)",
                        color: "var(--al-on-surface-muted)",
                        background: "var(--al-surface-card)",
                      }
                }
              >
                {isActive ? (
                  <Star
                    className="size-3 shrink-0 fill-current"
                    aria-hidden
                    style={{ color: "var(--al-gold)" }}
                  />
                ) : (
                  <span
                    aria-hidden
                    className="inline-block size-2 shrink-0 rounded-full"
                    style={{ background: stageColor, opacity: 0.8 }}
                  />
                )}
                <span className="whitespace-normal text-left leading-snug">{layer.name}</span>
                {isActive ? (
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none"
                    style={{ background: "var(--al-gold)", color: "var(--al-gold-on)" }}
                  >
                    {companyTicker}
                  </span>
                ) : null}
              </div>

              {index < layers.length - 1 ? (
                <ArrowRight
                  className="size-3.5 shrink-0"
                  aria-hidden
                  style={{
                    color: isGoldConnector ? "var(--al-gold)" : "var(--al-on-surface-muted)",
                    opacity: isGoldConnector ? 1 : 0.45,
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function CompanyAtGlance({
  company,
  chain,
  signalMap,
  onSelectCompany,
}: {
  company: SupplyChainCompany;
  chain: SupplyChainData;
  signalMap: Map<string, LiveSignalSummary>;
  onSelectCompany: (ticker: string) => void;
}) {
  const companyLookup = useMemo(
    () =>
      new Map(
        chain.companies.map((c) => [c.ticker.trim().toUpperCase(), c.ticker] as const),
      ),
    [chain.companies],
  );

  const companySignal = getSignalForTicker(signalMap, company.ticker);

  return (
    <section className="al-glass relative min-w-0 overflow-hidden p-4 sm:p-5 space-y-5">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background: companySignal
            ? SIGNAL_DOT_COLOR[companySignal.signal]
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
          </div>
          {company.layer ? (
            <p className="mt-1 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
              {company.layer}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
          <Link
            href={`/tickers?ticker=${encodeURIComponent(company.ticker)}`}
            className="al-gold-gradient inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
          >
            Open Decision Desk →
          </Link>
          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            <MetricChip label="Upstream" value={company.receives_from.length} className="min-w-0 sm:min-w-[92px]" />
            <MetricChip label="Downstream" value={company.supplies_to.length} className="min-w-0 sm:min-w-[92px]" />
            <MetricChip label="Products" value={company.products.length} className="min-w-0 sm:min-w-[92px]" />
          </div>
        </div>
      </div>

      <ValueChainPositionRail
        layers={chain.chain_layers}
        activeLayer={company.layer}
        companyTicker={company.ticker}
      />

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
                      data-variant="gold"
                      className="al-pill normal-case cursor-pointer transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--al-shadow-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                    >
                      {peerSignal ? (
                        <LiveSignalDot ticker={matchedTicker} summary={peerSignal} size="xs" />
                      ) : null}
                      <span className="font-mono font-bold">{peer}</span>
                      <ArrowUpRight className="size-3 opacity-75" aria-hidden />
                    </button>
                  );
                }

                return (
                  <Pill key={peer} variant="gold" className="normal-case opacity-85">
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
                      data-variant="green"
                      className="al-pill normal-case cursor-pointer border border-transparent transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--al-bullish)]/45 hover:shadow-[0_4px_12px_rgba(22,163,74,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                    >
                      {peerSignal ? (
                        <LiveSignalDot ticker={matchedTicker} summary={peerSignal} size="xs" />
                      ) : null}
                      <span className="font-mono font-bold">{peer}</span>
                      <ArrowUpRight className="size-3 opacity-75" aria-hidden />
                    </button>
                  );
                }

                return (
                  <Pill key={peer} variant="green" className="normal-case opacity-85">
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
    <section className="al-glass min-w-0 p-4 sm:p-5 space-y-4">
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
    <section className="al-glass min-w-0 p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Research overlay</div>
          <h2 className="mt-1 text-lg">Curated topology scope</h2>
        </div>
        <Pill variant="gray">static map</Pill>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 py-4">
        {chain.companies.slice(0, 12).map((company, index) => {
          return (
            <div
              key={company.ticker}
              className="flex size-16 items-center justify-center rounded-full border text-center font-mono text-sm font-bold"
              style={{
                borderColor: "var(--al-outline)",
                background: index % 2 ? "rgba(92,156,230,0.10)" : "rgba(200,169,81,0.10)",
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
    <section className="al-glass min-w-0 p-4 sm:p-5 space-y-5">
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
  const activeTicker = selectedCompany ?? firstCompany(chain);
  const activeCompany = chain?.companies.find((company) => company.ticker === activeTicker) ?? chain?.companies[0] ?? null;

  const hasSectors = (sectors?.length ?? 0) > 0;
  const coveredInChain = useMemo(() => {
    if (!chain || signalMap.size === 0) return 0;
    return chain.companies.filter((c) => getSignalForTicker(signalMap, c.ticker) != null).length;
  }, [chain, signalMap]);

  return (
    <div className="min-w-0 space-y-5">
      <HubSubNav items={RESEARCH_SUB_NAV} ariaLabel="Research navigation" />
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
        <EmptyState
          title={`No ${MARKET_LABELS[market].name} supply-chain coverage yet`}
          detail={`Curated supply-chain topology currently covers ${MARKET_LABELS.us.name} sectors only (AI & Semiconductors, Space & Rocket, Optical). Switch the market toggle back to ${MARKET_LABELS.us.short} to explore them.`}
        />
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

          {chain.key_flows.length ? (
            <SupplyChainMap chain={chain} activeTicker={activeCompany?.ticker ?? null} onSelectCompany={setSelectedCompany} />
          ) : null}

          <NewsPulsePlaceholder chain={chain} />

          <section className="al-glass min-w-0 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="al-eyebrow">Company deep dive</div>
                <h2 className="mt-1 text-lg">Revenue, costs, and relationships</h2>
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
                        style={{ background: "var(--al-amber-bold)" }}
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
                  </div>
                ) : null}
                <Network className="size-5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
              </div>
            </div>
            <div className="al-no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {chain.companies.map((company) => {
                const companySignal = getSignalForTicker(signalMap, company.ticker);
                const isSelected = activeCompany?.ticker === company.ticker;
                return (
                  <button
                    key={company.ticker}
                    type="button"
                    onClick={() => setSelectedCompany(company.ticker)}
                    aria-pressed={isSelected}
                    className={cn(
                      "al-card-interactive min-w-[160px] shrink-0 rounded-xl border px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                      isSelected && "shadow-sm",
                    )}
                    style={{
                      borderColor: isSelected ? "var(--al-gold)" : "var(--al-outline)",
                      background: isSelected ? "rgba(200,169,81,0.10)" : "transparent",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold">{company.ticker}</span>
                      {companySignal ? (
                        <LiveSignalDot ticker={company.ticker} summary={companySignal} size="xs" />
                      ) : null}
                    </div>
                    <div className="truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      {company.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {activeCompany ? (
            <>
              <CompanyAtGlance
                company={activeCompany}
                chain={chain}
                signalMap={signalMap}
                onSelectCompany={setSelectedCompany}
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

          <SectorComparison chain={chain} />

          <section className="al-glass min-w-0 p-4 sm:p-5">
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
    </div>
  );
}
