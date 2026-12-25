"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

/**
 * SupplyChainGraph — a real node-and-edge visualisation of a sector's supply
 * chain. Companies are laid out in columns by chain layer (upstream → down-
 * stream) and the `flows` are drawn as directed curves between them, so the
 * second-order relationships are *visible* rather than implied by "in/out"
 * counts.
 *
 * Interactions:
 *  - Click or press Enter/Space on a company node → selects it (drives the
 *    detail panel on the page) with subtle tactile audio when opted in.
 *  - Hover or keyboard-focus a node → focuses its supply chain (its links +
 *    neighbours light up, everything else dims) and updates the live Ripple
 *    Inspector HUD beneath the graph.
 *
 * Layout is computed deterministically (no DOM measurement) and rendered in a
 * single SVG with a viewBox, so it scales cleanly and never mis-aligns edges.
 */

export interface GraphNode {
  id: string;
  name: string;
  /** false = an external raw-material / IP input with no tracked ticker. */
  hasCompany: boolean;
}

export interface GraphLayer {
  name: string;
  color: string;
  nodes: GraphNode[];
}

export interface GraphFlow {
  from: string;
  to: string;
  label?: string;
  value: number;
}

export interface SupplyChainNodeImpact {
  ticker: string;
  upstreamSuppliers: string[];
  downstreamCustomers: string[];
  totalConnections: number;
  summaryLabel: string;
}

export type SupplyChainRippleDirection = "all" | "upstream" | "downstream";

// ── Layout constants (SVG user units) ──────────────────────────────
const NODE_W = 132;
const NODE_H = 48;
const COL_GAP = 40;
const ROW_GAP = 22;
const ROW_H = NODE_H + ROW_GAP;
const PAD_X = 22;
const PAD_TOP = 40; // room for the layer label row
const PAD_BOTTOM = 22;
const FEEDBACK_RESET_MS = 2000;
const MAX_NEIGHBOR_CHIPS = 4;

interface Placed {
  id: string;
  name: string;
  hasCompany: boolean;
  x: number;
  y: number;
  cx: number;
  cy: number;
  inX: number;
  outX: number;
  layerName: string;
}

function truncate(text: string, max = 18): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function escapeMarkdownTableCell(text: string): string {
  return collapseWhitespace(text).replaceAll("|", "\\|");
}

/**
 * Computes deduplicated upstream suppliers and downstream customers for a given
 * ticker across mapped supply-chain flows.
 */
export function computeSupplyChainNodeImpact(
  flows: readonly GraphFlow[],
  ticker: string | null | undefined,
): SupplyChainNodeImpact | null {
  const cleanTicker = (ticker ?? "").trim();
  if (!cleanTicker) return null;

  const targetLower = cleanTicker.toLowerCase();
  let canonicalTicker = cleanTicker;
  const upstreamSet = new Set<string>();
  const downstreamSet = new Set<string>();

  for (const f of flows) {
    const from = f.from.trim();
    const to = f.to.trim();
    if (!from || !to || from.toLowerCase() === to.toLowerCase()) continue;

    if (to.toLowerCase() === targetLower) {
      canonicalTicker = to;
      upstreamSet.add(from);
    }
    if (from.toLowerCase() === targetLower) {
      canonicalTicker = from;
      downstreamSet.add(to);
    }
  }

  const upstreamSuppliers = Array.from(upstreamSet);
  const downstreamCustomers = Array.from(downstreamSet);
  const totalConnections =
    upstreamSuppliers.length + downstreamCustomers.length;
  const summaryLabel = `${upstreamSuppliers.length} upstream · ${downstreamCustomers.length} downstream`;

  return {
    ticker: canonicalTicker,
    upstreamSuppliers,
    downstreamCustomers,
    totalConnections,
    summaryLabel,
  };
}

/**
 * Filters mapped supply-chain flows relative to `focusTicker` by ripple
 * direction:
 *  - `"all"` (or empty `focusTicker`): flows touching `focusTicker`, or all
 *    `flows` when `focusTicker` is empty.
 *  - `"upstream"`: only supplier flows feeding into `focusTicker`.
 *  - `"downstream"`: only customer flows fed by `focusTicker`.
 */
export function filterSupplyChainFlowsByDirection(
  flows: readonly GraphFlow[],
  focusTicker: string | null | undefined,
  direction: SupplyChainRippleDirection,
): GraphFlow[] {
  const cleanFocus = (focusTicker ?? "").trim();
  if (!cleanFocus) {
    return [...flows];
  }

  const focusLower = cleanFocus.toLowerCase();
  return flows.filter((f) => {
    const from = f.from.trim().toLowerCase();
    const to = f.to.trim().toLowerCase();
    if (!from || !to) return false;
    if (direction === "upstream") {
      return to === focusLower;
    }
    if (direction === "downstream") {
      return from === focusLower;
    }
    return from === focusLower || to === focusLower;
  });
}

/**
 * Builds an institutional Markdown supply-chain relationship or ripple map.
 * When `focusTicker` matches at least one edge, scopes the relationship table
 * strictly to edges touching `focusTicker` (optionally narrowed by `direction`);
 * otherwise includes all mapped flows.
 * Returns `""` when both `layers` and `flows` are empty.
 */
export function buildSupplyChainGraphMarkdown(
  layers: readonly GraphLayer[],
  flows: readonly GraphFlow[],
  focusTicker?: string | null,
  direction: SupplyChainRippleDirection = "all",
): string {
  if (layers.length === 0 && flows.length === 0) return "";

  const cleanFocus = (focusTicker ?? "").trim();
  const allFocusedFlows = cleanFocus
    ? filterSupplyChainFlowsByDirection(flows, cleanFocus, "all")
    : [];
  const hasFocusedFlows = allFocusedFlows.length > 0;
  const directedFocusedFlows = hasFocusedFlows
    ? direction === "all"
      ? allFocusedFlows
      : filterSupplyChainFlowsByDirection(flows, cleanFocus, direction)
    : [];

  const focusImpact = hasFocusedFlows
    ? computeSupplyChainNodeImpact(flows, cleanFocus)
    : null;
  const displayTicker = focusImpact?.ticker ?? cleanFocus;

  const title = hasFocusedFlows
    ? `# ${displayTicker} — Supply Chain Ripple Map`
    : "# Supply Chain Relationship Map";

  const lines: string[] = [title, ""];

  if (hasFocusedFlows && focusImpact) {
    const directionNote =
      direction === "upstream"
        ? " · Upstream Suppliers Only"
        : direction === "downstream"
          ? " · Downstream Customers Only"
          : "";
    lines.push(
      `> Focus: ${displayTicker} (${focusImpact.summaryLabel}${directionNote})`,
    );
    lines.push("");
  } else {
    const layerWord = layers.length === 1 ? "layer" : "layers";
    const linkWord = flows.length === 1 ? "link" : "links";
    lines.push(
      `> Overview: ${layers.length} ${layerWord} · ${flows.length} mapped ${linkWord}`,
    );
    lines.push("");
  }

  if (layers.length > 0) {
    lines.push("## Chain Layers");
    lines.push("");
    for (const layer of layers) {
      const layerName = collapseWhitespace(layer.name) || "Layer";
      if (layer.nodes.length === 0) {
        lines.push(`- **${layerName}:** —`);
        continue;
      }
      const nodeSummary = layer.nodes
        .map((node) => {
          const id = collapseWhitespace(node.id);
          const name = collapseWhitespace(node.name);
          if (!node.hasCompany) {
            return `${id} (External input)`;
          }
          if (name && name.toLowerCase() !== id.toLowerCase()) {
            return `${id} (${name})`;
          }
          return id;
        })
        .join(", ");
      lines.push(`- **${layerName}:** ${nodeSummary}`);
    }
    lines.push("");
  }

  const selectedFlows = hasFocusedFlows ? directedFocusedFlows : flows;
  lines.push(
    hasFocusedFlows
      ? `## ${displayTicker} Ripple Links`
      : "## Mapped Supply Links",
  );
  lines.push("");
  if (selectedFlows.length > 0) {
    lines.push("| Supplier | Customer | Relationship |");
    lines.push("| --- | --- | --- |");
    for (const f of selectedFlows) {
      const supplier = escapeMarkdownTableCell(f.from) || "—";
      const customer = escapeMarkdownTableCell(f.to) || "—";
      const relationship = escapeMarkdownTableCell(f.label ?? "") || "—";
      lines.push(`| ${supplier} | ${customer} | ${relationship} |`);
    }
  } else {
    lines.push("_No mapped supply links._");
  }

  return lines.join("\n");
}

export function SupplyChainGraph({
  layers,
  flows,
  activeTicker,
  onSelect,
}: {
  layers: GraphLayer[];
  flows: GraphFlow[];
  activeTicker: string | null;
  onSelect: (ticker: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [directionState, setDirectionState] = useState<{
    ticker: string;
    direction: SupplyChainRippleDirection;
  }>({ ticker: "", direction: "all" });
  const cleanActiveTicker = (activeTicker ?? "").trim();
  const activeImpact = useMemo(
    () => computeSupplyChainNodeImpact(flows, activeTicker),
    [flows, activeTicker],
  );
  const showDirectionFilter = Boolean(
    cleanActiveTicker && activeImpact && activeImpact.totalConnections > 0,
  );
  const rawDirection: SupplyChainRippleDirection =
    cleanActiveTicker && directionState.ticker === cleanActiveTicker
      ? directionState.direction
      : "all";
  const effectiveDirection: SupplyChainRippleDirection =
    !showDirectionFilter || !activeImpact
      ? "all"
      : rawDirection === "upstream" && activeImpact.upstreamSuppliers.length === 0
        ? "all"
        : rawDirection === "downstream" &&
            activeImpact.downstreamCustomers.length === 0
          ? "all"
          : rawDirection;

  const copyScopeKey = `${cleanActiveTicker || "__ALL__"}::${effectiveDirection}`;
  const [copiedScopeKey, setCopiedScopeKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  // Gold highlight follows the selected company (persistent) or the hovered/focused one.
  const edgeFocus = hovered ?? activeTicker;
  // Dimming only kicks in while hovering/focusing, so the default view shows the whole map.
  const dimFocus = hovered;
  const isHoveringOtherNode =
    hovered !== null &&
    hovered.trim().toLowerCase() !== cleanActiveTicker.toLowerCase();
  const activeEdgeDirection: SupplyChainRippleDirection =
    !isHoveringOtherNode &&
    edgeFocus !== null &&
    edgeFocus.trim().toLowerCase() === cleanActiveTicker.toLowerCase()
      ? effectiveDirection
      : "all";
  const isCopied = copiedScopeKey === copyScopeKey;
  const canCopyMap = layers.length > 0 || flows.length > 0;

  const { placed, width, height, layerLabels } = useMemo(() => {
    const columns = layers.length;
    const maxRows = Math.max(1, ...layers.map((l) => l.nodes.length));
    const w = PAD_X * 2 + columns * NODE_W + Math.max(0, columns - 1) * COL_GAP;
    const h = PAD_TOP + maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP + PAD_BOTTOM;

    const map = new Map<string, Placed>();
    const labels: { name: string; color: string; x: number }[] = [];

    layers.forEach((layer, i) => {
      const colLeftX = PAD_X + i * (NODE_W + COL_GAP);
      labels.push({ name: layer.name, color: layer.color, x: colLeftX });
      const startY = PAD_TOP + ((maxRows - layer.nodes.length) / 2) * ROW_H;
      layer.nodes.forEach((node, j) => {
        const y = startY + j * ROW_H;
        map.set(node.id, {
          id: node.id,
          name: node.name,
          hasCompany: node.hasCompany,
          x: colLeftX,
          y,
          cx: colLeftX + NODE_W / 2,
          cy: y + NODE_H / 2,
          inX: colLeftX,
          outX: colLeftX + NODE_W,
          layerName: layer.name,
        });
      });
    });

    return { placed: map, width: w, height: h, layerLabels: labels };
  }, [layers]);

  // Tickers directly connected to the focused node (for the highlight effect).
  const connected = useMemo(() => {
    if (!dimFocus) return null;
    const set = new Set<string>([dimFocus]);
    for (const f of flows) {
      if (activeEdgeDirection === "upstream") {
        if (f.to === dimFocus) set.add(f.from);
      } else if (activeEdgeDirection === "downstream") {
        if (f.from === dimFocus) set.add(f.to);
      } else {
        if (f.from === dimFocus) set.add(f.to);
        if (f.to === dimFocus) set.add(f.from);
      }
    }
    return set;
  }, [dimFocus, flows, activeEdgeDirection]);

  const focusImpact = useMemo(
    () => computeSupplyChainNodeImpact(flows, edgeFocus),
    [flows, edgeFocus],
  );

  const focusedNode = useMemo(() => {
    const cleanFocus = (edgeFocus ?? "").trim();
    if (!cleanFocus) return null;
    const exact = placed.get(cleanFocus);
    if (exact) return exact;
    const lower = cleanFocus.toLowerCase();
    for (const node of placed.values()) {
      if (node.id.toLowerCase() === lower) return node;
    }
    return null;
  }, [edgeFocus, placed]);

  const activeLayerName = focusedNode?.layerName ?? null;

  const neighborChips = useMemo(() => {
    if (!focusImpact) return [];
    const seen = new Set<string>();
    const chips: {
      id: string;
      name: string;
      direction: "upstream" | "downstream";
    }[] = [];

    if (activeEdgeDirection !== "downstream") {
      for (const id of focusImpact.upstreamSuppliers) {
        if (seen.has(id)) continue;
        const node = placed.get(id);
        if (!node?.hasCompany) continue;
        seen.add(id);
        chips.push({ id: node.id, name: node.name, direction: "upstream" });
      }
    }
    if (activeEdgeDirection !== "upstream") {
      for (const id of focusImpact.downstreamCustomers) {
        if (seen.has(id)) continue;
        const node = placed.get(id);
        if (!node?.hasCompany) continue;
        seen.add(id);
        chips.push({ id: node.id, name: node.name, direction: "downstream" });
      }
    }

    return chips.slice(0, MAX_NEIGHBOR_CHIPS);
  }, [focusImpact, placed, activeEdgeDirection]);

  const drawnFlows = flows.filter((f) => placed.has(f.from) && placed.has(f.to));

  function handleSelectNode(id: string) {
    playDeskSound("tick");
    onSelect(id);
  }

  function handleSelectDirection(nextDirection: SupplyChainRippleDirection) {
    if (!cleanActiveTicker) return;
    playDeskSound("tick");
    setDirectionState({ ticker: cleanActiveTicker, direction: nextDirection });
  }

  async function handleCopyMap() {
    const markdown = buildSupplyChainGraphMarkdown(
      layers,
      flows,
      activeTicker,
      effectiveDirection,
    );
    if (!markdown) return;
    let copiedOk = false;
    try {
      copiedOk = await copyTextToClipboard(markdown);
    } catch {
      copiedOk = false;
    }
    if (!copiedOk || !mountedRef.current) return;
    playDeskSound("tick");
    const targetScope = copyScopeKey;
    setCopiedScopeKey(targetScope);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedScopeKey((current) =>
          current === targetScope ? null : current,
        );
      }
      copyTimerRef.current = null;
    }, FEEDBACK_RESET_MS);
  }

  return (
    <div data-testid="supply-chain-graph" className="min-w-0 max-w-full space-y-2.5">
      {layers.length > 0 ? (
        <div
          data-testid="supply-chain-graph-canvas"
          className="min-w-0 max-w-full overflow-x-auto rounded-xl border border-[var(--al-outline)] bg-white p-2 pb-2.5 dark:bg-[#161e2e]"
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            width="100%"
            role="img"
            aria-label="Supply chain relationship graph"
            style={{ minWidth: Math.min(width, 900), color: "var(--al-on-surface)", display: "block" }}
          >
            <defs>
              <marker id="sc-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.2" orient="auto">
                <path d="M0,0 L7,3.2 L0,6.4 Z" fill="var(--al-on-surface-muted)" opacity="0.55" />
              </marker>
              <marker id="sc-arrow-hot" markerWidth="8" markerHeight="8" refX="6.5" refY="3.6" orient="auto">
                <path d="M0,0 L8,3.6 L0,7.2 Z" fill="var(--al-gold)" />
              </marker>
            </defs>

            {/* Layer labels + column tint */}
            {layerLabels.map((label) => {
              const isLayerActive = activeLayerName === label.name;
              return (
                <g
                  key={label.name}
                  data-layer-name={label.name}
                  data-active-layer={isLayerActive ? "true" : "false"}
                >
                  <rect
                    x={label.x}
                    y={14}
                    width={22}
                    height={5}
                    rx={2.5}
                    fill={isLayerActive ? "var(--al-gold)" : label.color}
                  />
                  <text
                    x={label.x}
                    y={32}
                    fontSize={10.5}
                    fontWeight={700}
                    letterSpacing={0.4}
                    fill={isLayerActive ? "var(--al-gold)" : "var(--al-on-surface-muted)"}
                    style={{ textTransform: "uppercase" }}
                  >
                    {truncate(label.name, 16)}
                  </text>
                </g>
              );
            })}

            {/* Edges */}
            {drawnFlows.map((f, idx) => {
              const a = placed.get(f.from)!;
              const b = placed.get(f.to)!;
              const x1 = a.outX;
              const y1 = a.cy;
              const x2 = b.inX;
              const y2 = b.cy;
              const dx = Math.max(34, Math.abs(x2 - x1) * 0.45);
              const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
              const edgeFocusLower = (edgeFocus ?? "").trim().toLowerCase();
              const isDirectionFiltered =
                edgeFocusLower.length > 0 && activeEdgeDirection !== "all";
              const fromLower = f.from.trim().toLowerCase();
              const toLower = f.to.trim().toLowerCase();
              const matchesFocus =
                edgeFocusLower.length > 0 &&
                (activeEdgeDirection === "upstream"
                  ? toLower === edgeFocusLower
                  : activeEdgeDirection === "downstream"
                    ? fromLower === edgeFocusLower
                    : fromLower === edgeFocusLower || toLower === edgeFocusLower);
              const hot = matchesFocus;
              const directionMatch = !isDirectionFiltered || matchesFocus;
              const dimByHover = dimFocus != null && !matchesFocus;
              const dimByDirection = isDirectionFiltered && !matchesFocus;
              const strokeOpacity = dimByHover
                ? 0.12
                : dimByDirection
                  ? 0.14
                  : hot
                    ? 0.95
                    : 0.4;
              return (
                <path
                  key={`${f.from}-${f.to}-${idx}`}
                  d={path}
                  data-from={f.from}
                  data-to={f.to}
                  data-hot={hot ? "true" : "false"}
                  data-direction-match={directionMatch ? "true" : "false"}
                  fill="none"
                  stroke={hot ? "var(--al-gold)" : "var(--al-on-surface-muted)"}
                  strokeWidth={hot ? 2.4 : 1.3}
                  strokeOpacity={strokeOpacity}
                  markerEnd={hot ? "url(#sc-arrow-hot)" : "url(#sc-arrow)"}
                />
              );
            })}

            {/* Nodes */}
            {Array.from(placed.values()).map((n) => {
              const isActive = n.id === activeTicker;
              const isFocused = hovered === n.id;
              const inFocus = !connected || connected.has(n.id);
              const dim = !inFocus;
              const stroke =
                isActive || isFocused
                  ? "var(--al-gold)"
                  : "var(--al-outline)";
              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x} ${n.y})`}
                  data-testid={`sc-node-${n.id}`}
                  data-company={n.hasCompany ? "true" : "false"}
                  data-active={isActive ? "true" : "false"}
                  tabIndex={n.hasCompany ? 0 : undefined}
                  role={n.hasCompany ? "button" : undefined}
                  aria-pressed={n.hasCompany ? isActive : undefined}
                  aria-label={n.hasCompany ? `Select ${n.id} (${n.name})` : undefined}
                  className={n.hasCompany ? "outline-none" : undefined}
                  style={{
                    cursor: n.hasCompany ? "pointer" : "default",
                    opacity: dim ? 0.28 : 1,
                    transition: "opacity 120ms",
                  }}
                  onClick={n.hasCompany ? () => handleSelectNode(n.id) : undefined}
                  onKeyDown={
                    n.hasCompany
                      ? (event) => {
                          if (
                            event.key === "Enter" ||
                            event.key === " " ||
                            event.key === "Spacebar"
                          ) {
                            event.preventDefault();
                            handleSelectNode(n.id);
                          }
                        }
                      : undefined
                  }
                  onFocus={n.hasCompany ? () => setHovered(n.id) : undefined}
                  onBlur={n.hasCompany ? () => setHovered(null) : undefined}
                  onMouseEnter={() => setHovered(n.id)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    width={NODE_W}
                    height={NODE_H}
                    rx={11}
                    fill={isActive ? "var(--al-gold-soft, rgba(200,169,81,0.12))" : "var(--al-surface, rgba(148,163,184,0.06))"}
                    stroke={stroke}
                    strokeWidth={isActive ? 2 : isFocused ? 1.6 : 1}
                    strokeDasharray={n.hasCompany ? undefined : "4 3"}
                  />
                  <text x={11} y={20} fontSize={13} fontWeight={800} fill="currentColor" style={{ fontFamily: "var(--font-mono, monospace)" }}>
                    {truncate(n.id, 12)}
                  </text>
                  <text x={11} y={36} fontSize={9.5} fill="var(--al-on-surface-muted)">
                    {truncate(n.hasCompany ? n.name : "External input", 17)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div
          role="status"
          data-testid="supply-chain-graph-empty"
          className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white px-4 py-6 text-center text-xs dark:bg-[#161e2e]"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          No supply chain layers mapped yet.
        </div>
      )}

      {/* Solid Museum-Editorial Ripple Inspector Bar */}
      <div
        data-testid="supply-chain-graph-hud"
        className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-2 text-xs dark:bg-[#0f172a]"
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {focusImpact ? (
            <>
              <span
                data-testid="supply-chain-graph-connections"
                className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 tabular-nums text-[var(--al-on-surface-muted)]"
              >
                <span className="font-mono font-bold text-[var(--al-on-surface)]">
                  {focusImpact.ticker}:
                </span>{" "}
                <span>{focusImpact.summaryLabel}</span>
              </span>

              {activeLayerName ? (
                <span
                  data-testid="supply-chain-active-layer"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center truncate rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 text-[11px] font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  {activeLayerName}
                </span>
              ) : null}

              {showDirectionFilter && activeImpact ? (
                <div
                  data-testid="supply-chain-direction-filter"
                  role="group"
                  aria-label="Filter supply chain ripple direction"
                  className="al-print-hide print:hidden inline-flex min-w-0 max-w-full flex-wrap items-center gap-1"
                >
                  {(
                    [
                      {
                        id: "all",
                        testId: "supply-chain-dir-all",
                        label: `All (${activeImpact.totalConnections})`,
                        disabled: false,
                      },
                      {
                        id: "upstream",
                        testId: "supply-chain-dir-upstream",
                        label: `← Suppliers (${activeImpact.upstreamSuppliers.length})`,
                        disabled: activeImpact.upstreamSuppliers.length === 0,
                      },
                      {
                        id: "downstream",
                        testId: "supply-chain-dir-downstream",
                        label: `Customers → (${activeImpact.downstreamCustomers.length})`,
                        disabled: activeImpact.downstreamCustomers.length === 0,
                      },
                    ] as const
                  ).map((option) => {
                    const isSelected = effectiveDirection === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        data-testid={option.testId}
                        aria-pressed={isSelected}
                        disabled={option.disabled}
                        onClick={() => handleSelectDirection(option.id)}
                        className={cn(
                          "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors duration-150",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] active:scale-[0.98]",
                          "disabled:cursor-not-allowed disabled:opacity-45",
                          isSelected
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {neighborChips.length > 0 ? (
                <div
                  className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                  aria-label={`Connected companies for ${focusImpact.ticker}`}
                >
                  {neighborChips.map((chip) => (
                    <button
                      key={`${chip.direction}-${chip.id}`}
                      type="button"
                      data-testid={`sc-jump-${chip.id}`}
                      onClick={() => handleSelectNode(chip.id)}
                      title={`Select ${chip.direction} ${chip.id} (${chip.name})`}
                      aria-label={`Jump to ${chip.direction} ${chip.id} (${chip.name})`}
                      className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors duration-150 hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] active:scale-[0.98] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                    >
                      <span
                        aria-hidden="true"
                        className="text-[#7c5a00] dark:text-[#f5d57a]"
                      >
                        {chip.direction === "upstream" ? "←" : "→"}
                      </span>
                      <span>{chip.id}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <span
              data-testid="supply-chain-graph-connections"
              className="min-w-0 max-w-full break-words tabular-nums text-[var(--al-on-surface-muted)]"
            >
              {layers.length} {layers.length === 1 ? "layer" : "layers"} ·{" "}
              {flows.length} mapped {flows.length === 1 ? "link" : "links"}
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="supply-chain-graph-copy-btn"
          data-copied={isCopied ? "true" : "false"}
          disabled={!canCopyMap}
          onClick={() => void handleCopyMap()}
          title={
            activeTicker
              ? `Copy ${activeTicker} ripple map Markdown`
              : "Copy supply chain map Markdown"
          }
          className={cn(
            "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.98]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
            "disabled:cursor-not-allowed disabled:opacity-50",
            isCopied
              ? "border-emerald-600 bg-emerald-600 text-white hover:border-emerald-600 hover:bg-emerald-600 hover:text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:border-emerald-500 dark:hover:bg-emerald-500 dark:hover:text-slate-950"
              : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
          )}
        >
          {isCopied ? (
            <Check className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{isCopied ? "Copied" : "Copy Map"}</span>
        </button>
      </div>

      <p
        data-testid="supply-chain-graph-legend"
        className="min-w-0 max-w-full break-words px-1 text-xs leading-5"
        style={{ color: "var(--al-on-surface-muted)" }}
      >
        Hover or select nodes to trace{" "}
        <span className="font-semibold text-[#7c5a00] dark:text-[#f5d57a]">
          gold
        </span>{" "}
        links.
      </p>
    </div>
  );
}
