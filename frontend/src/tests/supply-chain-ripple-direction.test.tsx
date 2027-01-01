import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildSupplyChainGraphMarkdown,
  filterSupplyChainFlowsByDirection,
  SupplyChainGraph,
  type GraphFlow,
  type GraphLayer,
  type SupplyChainRippleDirection,
} from "@/components/SupplyChainGraph";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

const AI_LAYERS: GraphLayer[] = [
  {
    name: "Raw & Lithography",
    color: "#64748b",
    nodes: [
      { id: "SILICON", name: "Ultra-Pure Silicon", hasCompany: false },
      { id: "ASML", name: "ASML Holding", hasCompany: true },
    ],
  },
  {
    name: "Foundry & Memory",
    color: "#5a7ea6",
    nodes: [
      { id: "TSM", name: "TSMC", hasCompany: true },
      { id: "MU", name: "Micron Technology", hasCompany: true },
    ],
  },
  {
    name: "AI Silicon",
    color: "#b8860b",
    nodes: [
      { id: "NVDA", name: "NVIDIA", hasCompany: true },
      { id: "ORCL_ISO", name: "Isolated Node", hasCompany: true },
    ],
  },
  {
    name: "Hyperscalers",
    color: "#5c8a72",
    nodes: [
      { id: "MSFT", name: "Microsoft", hasCompany: true },
      { id: "GOOGL", name: "Alphabet", hasCompany: true },
      { id: "META", name: "Meta Platforms", hasCompany: true },
      { id: "AMZN", name: "Amazon", hasCompany: true },
    ],
  },
];

const AI_FLOWS: GraphFlow[] = [
  { from: "SILICON", to: "TSM", label: "300mm silicon wafers", value: 4 },
  { from: "ASML", to: "TSM", label: "EUV lithography systems", value: 9 },
  { from: "SILICON", to: "NVDA", label: "Substrate raw input", value: 2 },
  { from: "TSM", to: "NVDA", label: "4nm/3nm foundry & CoWoS", value: 10 },
  { from: "MU", to: "NVDA", label: "HBM3E high-bandwidth memory", value: 8 },
  { from: "NVDA", to: "MSFT", label: "Blackwell & Hopper GPU clusters", value: 10 },
  { from: "NVDA", to: "GOOGL", label: "AI training & inference GPUs", value: 8 },
  { from: "NVDA", to: "META", label: "Llama training clusters", value: 8 },
  { from: "NVDA", to: "AMZN", label: "AWS GPU instances", value: 7 },
];

const HKEX_LAYERS: GraphLayer[] = [
  {
    name: "Foundry",
    color: "#5a7ea6",
    nodes: [{ id: "0981.HK", name: "SMIC", hasCompany: true }],
  },
  {
    name: "Platform",
    color: "#b8860b",
    nodes: [{ id: "0700.HK", name: "Tencent Holdings", hasCompany: true }],
  },
  {
    name: "Ecosystem",
    color: "#5c8a72",
    nodes: [{ id: "9988.HK", name: "Alibaba Group", hasCompany: true }],
  },
];

const HKEX_FLOWS: GraphFlow[] = [
  { from: "0981.HK", to: "0700.HK", label: "Domestic AI inference silicon", value: 6 },
  { from: "0700.HK", to: "9988.HK", label: "Cross-platform cloud APIs", value: 5 },
];

function getEdgePaths(container: HTMLElement): SVGPathElement[] {
  return Array.from(
    container.querySelectorAll<SVGPathElement>("svg path[data-hot]"),
  );
}

function getJumpChipTestIds(hud: HTMLElement): string[] {
  return within(hud)
    .getAllByRole("button")
    .map((btn) => btn.getAttribute("data-testid"))
    .filter((id): id is string => Boolean(id && id.startsWith("sc-jump-")));
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. filterSupplyChainFlowsByDirection Pure Helper ──────────────────────────

describe("filterSupplyChainFlowsByDirection", () => {
  it("returns all flows as a fresh copy when focusTicker is null, undefined, empty, or whitespace", () => {
    const directions: SupplyChainRippleDirection[] = [
      "all",
      "upstream",
      "downstream",
    ];
    for (const emptyFocus of [null, undefined, "", "   "]) {
      for (const dir of directions) {
        const result = filterSupplyChainFlowsByDirection(
          AI_FLOWS,
          emptyFocus,
          dir,
        );
        expect(result).toEqual(AI_FLOWS);
        expect(result).not.toBe(AI_FLOWS);
      }
    }
  });

  it("filters all touching links, upstream suppliers only, and downstream customers only for a bidirectional node", () => {
    const allNvda = filterSupplyChainFlowsByDirection(AI_FLOWS, "NVDA", "all");
    expect(allNvda).toHaveLength(7);
    expect(allNvda.every((f) => f.from === "NVDA" || f.to === "NVDA")).toBe(
      true,
    );

    const upstreamNvda = filterSupplyChainFlowsByDirection(
      AI_FLOWS,
      "NVDA",
      "upstream",
    );
    expect(upstreamNvda.map((f) => `${f.from}->${f.to}`)).toEqual([
      "SILICON->NVDA",
      "TSM->NVDA",
      "MU->NVDA",
    ]);

    const downstreamNvda = filterSupplyChainFlowsByDirection(
      AI_FLOWS,
      "NVDA",
      "downstream",
    );
    expect(downstreamNvda.map((f) => `${f.from}->${f.to}`)).toEqual([
      "NVDA->MSFT",
      "NVDA->GOOGL",
      "NVDA->META",
      "NVDA->AMZN",
    ]);
  });

  it("matches tickers case-insensitively with whitespace trimming and supports HKEX tickers", () => {
    const upstreamLower = filterSupplyChainFlowsByDirection(
      AI_FLOWS,
      "  nvda  ",
      "upstream",
    );
    expect(upstreamLower.map((f) => f.from)).toEqual(["SILICON", "TSM", "MU"]);

    const hkexUp = filterSupplyChainFlowsByDirection(
      HKEX_FLOWS,
      "0700.hk",
      "upstream",
    );
    expect(hkexUp).toEqual([HKEX_FLOWS[0]]);

    const hkexDown = filterSupplyChainFlowsByDirection(
      HKEX_FLOWS,
      "0700.HK",
      "downstream",
    );
    expect(hkexDown).toEqual([HKEX_FLOWS[1]]);
  });

  it("returns empty array for unknown or isolated tickers and ignores flows with empty endpoints", () => {
    const messyFlows: GraphFlow[] = [
      ...AI_FLOWS,
      { from: "   ", to: "NVDA", label: "Blank supplier", value: 1 },
      { from: "NVDA", to: "", label: "Blank customer", value: 1 },
    ];

    expect(
      filterSupplyChainFlowsByDirection(messyFlows, "ORCL_ISO", "all"),
    ).toEqual([]);
    expect(
      filterSupplyChainFlowsByDirection(messyFlows, "UNKNOWN", "upstream"),
    ).toEqual([]);
    expect(
      filterSupplyChainFlowsByDirection(messyFlows, "UNKNOWN", "downstream"),
    ).toEqual([]);
    expect(
      filterSupplyChainFlowsByDirection(messyFlows, "NVDA", "upstream"),
    ).toHaveLength(3);
    expect(
      filterSupplyChainFlowsByDirection(messyFlows, "NVDA", "downstream"),
    ).toHaveLength(4);
  });
});

// ── 2. buildSupplyChainGraphMarkdown Backward-Compatible Direction Param ──────

describe("buildSupplyChainGraphMarkdown direction support", () => {
  it("preserves exact byte-for-byte parity between 3-arg call and explicit direction='all'", () => {
    const legacyFocused = buildSupplyChainGraphMarkdown(
      AI_LAYERS,
      AI_FLOWS,
      "NVDA",
    );
    const explicitAllFocused = buildSupplyChainGraphMarkdown(
      AI_LAYERS,
      AI_FLOWS,
      "NVDA",
      "all",
    );
    expect(explicitAllFocused).toBe(legacyFocused);
    expect(explicitAllFocused).toContain(
      "> Focus: NVDA (3 upstream · 4 downstream)",
    );
    expect(explicitAllFocused).not.toContain("Upstream Suppliers Only");
    expect(explicitAllFocused).not.toContain("Downstream Customers Only");

    const legacyOverview = buildSupplyChainGraphMarkdown(AI_LAYERS, AI_FLOWS);
    const explicitAllOverview = buildSupplyChainGraphMarkdown(
      AI_LAYERS,
      AI_FLOWS,
      null,
      "all",
    );
    expect(explicitAllOverview).toBe(legacyOverview);
  });

  it("filters Markdown ripple table strictly to upstream suppliers and annotates the focus callout", () => {
    const md = buildSupplyChainGraphMarkdown(
      AI_LAYERS,
      AI_FLOWS,
      "NVDA",
      "upstream",
    );

    expect(md).toContain("# NVDA — Supply Chain Ripple Map");
    expect(md).toContain(
      "> Focus: NVDA (3 upstream · 4 downstream · Upstream Suppliers Only)",
    );
    expect(md).toContain("## NVDA Ripple Links");
    expect(md).toContain("| SILICON | NVDA | Substrate raw input |");
    expect(md).toContain("| TSM | NVDA | 4nm/3nm foundry & CoWoS |");
    expect(md).toContain("| MU | NVDA | HBM3E high-bandwidth memory |");
    expect(md).not.toContain("| NVDA | MSFT |");
    expect(md).not.toContain("| NVDA | GOOGL |");
    expect(md).not.toContain("| ASML | TSM |");
  });

  it("filters Markdown ripple table strictly to downstream customers and annotates the focus callout", () => {
    const md = buildSupplyChainGraphMarkdown(
      AI_LAYERS,
      AI_FLOWS,
      "NVDA",
      "downstream",
    );

    expect(md).toContain("# NVDA — Supply Chain Ripple Map");
    expect(md).toContain(
      "> Focus: NVDA (3 upstream · 4 downstream · Downstream Customers Only)",
    );
    expect(md).toContain("## NVDA Ripple Links");
    expect(md).toContain("| NVDA | MSFT | Blackwell & Hopper GPU clusters |");
    expect(md).toContain("| NVDA | GOOGL | AI training & inference GPUs |");
    expect(md).toContain("| NVDA | META | Llama training clusters |");
    expect(md).toContain("| NVDA | AMZN | AWS GPU instances |");
    expect(md).not.toContain("| TSM | NVDA |");
    expect(md).not.toContain("| MU | NVDA |");
    expect(md).not.toContain("| SILICON | NVDA |");
  });

  it("handles zero-match direction on a connected node gracefully and keeps full-map fallback for isolated tickers", () => {
    const asmlUpstream = buildSupplyChainGraphMarkdown(
      AI_LAYERS,
      AI_FLOWS,
      "ASML",
      "upstream",
    );
    expect(asmlUpstream).toContain("# ASML — Supply Chain Ripple Map");
    expect(asmlUpstream).toContain(
      "> Focus: ASML (0 upstream · 1 downstream · Upstream Suppliers Only)",
    );
    expect(asmlUpstream).toContain("_No mapped supply links._");
    expect(asmlUpstream).not.toContain("| ASML | TSM |");

    const isolatedFallback = buildSupplyChainGraphMarkdown(
      AI_LAYERS,
      AI_FLOWS,
      "ORCL_ISO",
      "upstream",
    );
    expect(isolatedFallback).toContain("# Supply Chain Relationship Map");
    expect(isolatedFallback).toContain("| ASML | TSM | EUV lithography systems |");
  });
});

// ── 3. Conditional Direction Filter Rendering & Zero-Count Disabling ──────────

describe("SupplyChainGraph direction filter visibility & accessibility", () => {
  it("hides supply-chain-direction-filter when activeTicker is null (even during node hover) or disconnected", () => {
    const { rerender } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    expect(
      screen.queryByTestId("supply-chain-direction-filter"),
    ).not.toBeInTheDocument();

    // Hovering a connected node while unselected still keeps filter hidden
    fireEvent.mouseEnter(screen.getByTestId("sc-node-NVDA"));
    expect(
      screen.queryByTestId("supply-chain-direction-filter"),
    ).not.toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByTestId("sc-node-NVDA"));

    // Selecting an isolated node with 0 connections also keeps filter hidden
    rerender(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="ORCL_ISO"
        onSelect={vi.fn()}
      />,
    );
    expect(
      screen.queryByTestId("supply-chain-direction-filter"),
    ).not.toBeInTheDocument();
  });

  it("renders 3 accessible direction pills with accurate counts and brushed-gold active styling on All by default", () => {
    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    const group = within(hud).getByTestId("supply-chain-direction-filter");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute(
      "aria-label",
      "Filter supply chain ripple direction",
    );

    const allBtn = within(group).getByTestId("supply-chain-dir-all");
    const upBtn = within(group).getByTestId("supply-chain-dir-upstream");
    const downBtn = within(group).getByTestId("supply-chain-dir-downstream");

    expect(allBtn).toHaveTextContent("All (7)");
    expect(upBtn).toHaveTextContent("← Suppliers (3)");
    expect(downBtn).toHaveTextContent("Customers → (4)");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(upBtn).toHaveAttribute("aria-pressed", "false");
    expect(downBtn).toHaveAttribute("aria-pressed", "false");

    expect(allBtn).toBeEnabled();
    expect(upBtn).toBeEnabled();
    expect(downBtn).toBeEnabled();

    // Exact brushed-gold Light/Dark active styling on All pill
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");

    // Solid inactive styling on unselected pills
    expect(upBtn.className).toContain("border-[var(--al-outline)]");
    expect(upBtn.className).toContain("bg-[var(--al-surface-elevated)]");
  });

  it("disables zero-count direction buttons cleanly for downstream-only (ASML) and upstream-only (MSFT) nodes", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { rerender } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="ASML"
        onSelect={vi.fn()}
      />,
    );

    const asmlAll = screen.getByTestId("supply-chain-dir-all");
    const asmlUp = screen.getByTestId("supply-chain-dir-upstream");
    const asmlDown = screen.getByTestId("supply-chain-dir-downstream");

    expect(asmlAll).toHaveTextContent("All (1)");
    expect(asmlUp).toHaveTextContent("← Suppliers (0)");
    expect(asmlDown).toHaveTextContent("Customers → (1)");
    expect(asmlUp).toBeDisabled();
    expect(asmlDown).toBeEnabled();

    fireEvent.click(asmlUp);
    expect(asmlAll).toHaveAttribute("aria-pressed", "true");
    expect(soundSpy).not.toHaveBeenCalled();

    // Upstream-only node (MSFT: 1 upstream, 0 downstream)
    rerender(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="MSFT"
        onSelect={vi.fn()}
      />,
    );

    const msftUp = screen.getByTestId("supply-chain-dir-upstream");
    const msftDown = screen.getByTestId("supply-chain-dir-downstream");
    expect(msftUp).toHaveTextContent("← Suppliers (1)");
    expect(msftDown).toHaveTextContent("Customers → (0)");
    expect(msftUp).toBeEnabled();
    expect(msftDown).toBeDisabled();
  });
});

// ── 4. Interactive Direction Switching, SVG Highlighting & Neighbor Chips ─────

describe("SupplyChainGraph interactive ripple direction filtering", () => {
  it("activates ← Suppliers: updates aria-pressed & gold classes, plays tick, lights ONLY upstream SVG paths while dimming others to 0.14, and filters sc-jump chips", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { container } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    const upBtn = screen.getByTestId("supply-chain-dir-upstream");
    const allBtn = screen.getByTestId("supply-chain-dir-all");

    // Baseline All: 7 hot paths (3 upstream + 4 downstream)
    expect(
      getEdgePaths(container).filter(
        (p) => p.getAttribute("data-hot") === "true",
      ),
    ).toHaveLength(7);

    fireEvent.click(upBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(upBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(upBtn.className).toContain("bg-[#fef9eb]");
    expect(upBtn.className).toContain("text-[#7c5a00]");
    expect(upBtn.className).toContain("dark:bg-[#241d0c]");
    expect(upBtn.className).toContain("dark:text-[#f5d57a]");
    expect(allBtn.className).toContain("bg-[var(--al-surface-elevated)]");

    const paths = getEdgePaths(container);
    const hotPaths = paths.filter((p) => p.getAttribute("data-hot") === "true");
    const coldPaths = paths.filter(
      (p) => p.getAttribute("data-hot") === "false",
    );

    // ONLY edges where to === "NVDA" are hot
    expect(hotPaths.map((p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`)).toEqual([
      "SILICON->NVDA",
      "TSM->NVDA",
      "MU->NVDA",
    ]);
    for (const p of hotPaths) {
      expect(p).toHaveAttribute("data-direction-match", "true");
      expect(p).toHaveAttribute("stroke-opacity", "0.95");
    }

    // All non-matching edges (including downstream NVDA edges & unrelated edges) dim to 0.14
    expect(coldPaths).toHaveLength(6);
    for (const p of coldPaths) {
      expect(p).toHaveAttribute("data-direction-match", "false");
      expect(p).toHaveAttribute("stroke-opacity", "0.14");
    }

    // Neighbor jump chips strictly limited to upstream company nodes (excludes external SILICON)
    expect(getJumpChipTestIds(hud)).toEqual(["sc-jump-TSM", "sc-jump-MU"]);
  });

  it("activates Customers →: updates aria-pressed & gold classes, plays tick, lights ONLY downstream SVG paths, dims others to 0.14, and shows all 4 downstream chips", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { container } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    const downBtn = screen.getByTestId("supply-chain-dir-downstream");

    fireEvent.click(downBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(downBtn).toHaveAttribute("aria-pressed", "true");
    expect(downBtn.className).toContain("border-[var(--al-gold)]");
    expect(downBtn.className).toContain("bg-[#fef9eb]");
    expect(downBtn.className).toContain("text-[#7c5a00]");
    expect(downBtn.className).toContain("dark:bg-[#241d0c]");
    expect(downBtn.className).toContain("dark:text-[#f5d57a]");

    const paths = getEdgePaths(container);
    const hotPaths = paths.filter((p) => p.getAttribute("data-hot") === "true");
    const coldPaths = paths.filter(
      (p) => p.getAttribute("data-hot") === "false",
    );

    expect(hotPaths.map((p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`)).toEqual([
      "NVDA->MSFT",
      "NVDA->GOOGL",
      "NVDA->META",
      "NVDA->AMZN",
    ]);
    for (const p of hotPaths) {
      expect(p).toHaveAttribute("data-direction-match", "true");
      expect(p).toHaveAttribute("stroke-opacity", "0.95");
    }

    expect(coldPaths).toHaveLength(5);
    for (const p of coldPaths) {
      expect(p).toHaveAttribute("data-direction-match", "false");
      expect(p).toHaveAttribute("stroke-opacity", "0.14");
    }

    // All 4 downstream company customers now surface cleanly in the HUD
    expect(getJumpChipTestIds(hud)).toEqual([
      "sc-jump-MSFT",
      "sc-jump-GOOGL",
      "sc-jump-META",
      "sc-jump-AMZN",
    ]);
  });

  it("applies transient 'all' preview while hovering a different node and restores the active ticker's direction filter on mouseLeave", () => {
    const { container } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));
    expect(getJumpChipTestIds(hud)).toEqual(["sc-jump-TSM", "sc-jump-MU"]);

    // Hover a different node (TSM: 2 upstream [SILICON, ASML], 1 downstream [NVDA])
    const tsmNode = screen.getByTestId("sc-node-TSM");
    fireEvent.mouseEnter(tsmNode);

    const hoverHotPaths = getEdgePaths(container).filter(
      (p) => p.getAttribute("data-hot") === "true",
    );
    expect(hoverHotPaths.map((p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`)).toEqual([
      "SILICON->TSM",
      "ASML->TSM",
      "TSM->NVDA",
    ]);
    expect(getJumpChipTestIds(hud)).toEqual(["sc-jump-ASML", "sc-jump-NVDA"]);

    // Leave TSM -> NVDA's selected "upstream" direction filter is seamlessly preserved
    fireEvent.mouseLeave(tsmNode);
    expect(screen.getByTestId("supply-chain-dir-upstream")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const restoredHotPaths = getEdgePaths(container).filter(
      (p) => p.getAttribute("data-hot") === "true",
    );
    expect(restoredHotPaths.map((p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`)).toEqual([
      "SILICON->NVDA",
      "TSM->NVDA",
      "MU->NVDA",
    ]);
    expect(getJumpChipTestIds(hud)).toEqual(["sc-jump-TSM", "sc-jump-MU"]);
  });

  it("automatically resets the ripple direction filter to 'all' when activeTicker changes to another company", () => {
    const { container, rerender } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("supply-chain-dir-downstream"));
    expect(screen.getByTestId("supply-chain-dir-downstream")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Switch activeTicker to TSM -> direction resets cleanly to "all"
    rerender(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="TSM"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByTestId("supply-chain-dir-all")).toHaveTextContent(
      "All (3)",
    );
    expect(screen.getByTestId("supply-chain-dir-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("supply-chain-dir-upstream")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("supply-chain-dir-downstream")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    const tsmHotPaths = getEdgePaths(container).filter(
      (p) => p.getAttribute("data-hot") === "true",
    );
    expect(tsmHotPaths).toHaveLength(3);
  });
});

// ── 5. Copy Map Direction Sync & Static UI Craft Guards ───────────────────────

describe("SupplyChainGraph Copy Map direction sync & static guards", () => {
  it("syncs Copy Map to export upstream-only and downstream-only Markdown when direction filters are active", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={HKEX_LAYERS}
        flows={HKEX_FLOWS}
        activeTicker="0700.HK"
        onSelect={vi.fn()}
      />,
    );

    // Select ← Suppliers and copy
    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("supply-chain-graph-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenLastCalledWith(
      buildSupplyChainGraphMarkdown(
        HKEX_LAYERS,
        HKEX_FLOWS,
        "0700.HK",
        "upstream",
      ),
    );
    expect(copySpy.mock.calls[0]?.[0]).toContain("Upstream Suppliers Only");
    expect(copySpy.mock.calls[0]?.[0]).toContain("| 0981.HK | 0700.HK |");
    expect(copySpy.mock.calls[0]?.[0]).not.toContain("| 0700.HK | 9988.HK |");

    // Select Customers → and copy
    fireEvent.click(screen.getByTestId("supply-chain-dir-downstream"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("supply-chain-graph-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenLastCalledWith(
      buildSupplyChainGraphMarkdown(
        HKEX_LAYERS,
        HKEX_FLOWS,
        "0700.HK",
        "downstream",
      ),
    );
    expect(copySpy.mock.calls[1]?.[0]).toContain("Downstream Customers Only");
    expect(copySpy.mock.calls[1]?.[0]).toContain("| 0700.HK | 9988.HK |");
    expect(copySpy.mock.calls[1]?.[0]).not.toContain("| 0981.HK | 0700.HK |");
  });

  it("resets the emerald Copied badge immediately when switching direction pills without useEffect", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");

    // Copy under "All" -> flips to solid emerald Copied
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.className).toContain("bg-emerald-600");

    // Switching direction resets emerald Copied immediately (before 2000ms timer expires)
    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Map");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero setState-in-useEffect, and mobile-safe wrapping in SupplyChainGraph source and DOM", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/SupplyChainGraph.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    // Ensure useEffect does not invoke React setState setters
    const useEffectBlocks =
      source.match(/useEffect\s*\(\s*\(\)\s*=>\s*\{[\s\S]*?\},\s*\[[^\]]*\]\s*\)/g) ??
      [];
    expect(useEffectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bsetDirectionState\b/);
      expect(block).not.toMatch(/\bsetHovered\b/);
    }

    const { container } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));

    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    const filterGroup = screen.getByTestId("supply-chain-direction-filter");
    expect(filterGroup.className).toContain("min-w-0");
    expect(filterGroup.className).toContain("max-w-full");
    expect(filterGroup.className).toContain("flex-wrap");
  });
});
