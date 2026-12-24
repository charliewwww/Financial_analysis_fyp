import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildSupplyChainGraphMarkdown,
  computeSupplyChainNodeImpact,
  SupplyChainGraph,
  type GraphFlow,
  type GraphLayer,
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
];

const HKEX_FLOWS: GraphFlow[] = [
  { from: "0981.HK", to: "0700.HK", label: "Domestic AI inference silicon", value: 6 },
];

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. computeSupplyChainNodeImpact Pure Helper ───────────────────────────────

describe("computeSupplyChainNodeImpact", () => {
  it("returns null for null, undefined, empty, or whitespace-only tickers", () => {
    expect(computeSupplyChainNodeImpact(AI_FLOWS, null)).toBeNull();
    expect(computeSupplyChainNodeImpact(AI_FLOWS, undefined)).toBeNull();
    expect(computeSupplyChainNodeImpact(AI_FLOWS, "")).toBeNull();
    expect(computeSupplyChainNodeImpact(AI_FLOWS, "   ")).toBeNull();
  });

  it("computes upstream-only node impact accurately", () => {
    const flows: GraphFlow[] = [
      { from: "NVDA", to: "MSFT", label: "GPUs", value: 10 },
      { from: "ANET", to: "MSFT", label: "800G Ethernet switches", value: 7 },
    ];
    const impact = computeSupplyChainNodeImpact(flows, "MSFT");

    expect(impact).toEqual({
      ticker: "MSFT",
      upstreamSuppliers: ["NVDA", "ANET"],
      downstreamCustomers: [],
      totalConnections: 2,
      summaryLabel: "2 upstream · 0 downstream",
    });
  });

  it("computes downstream-only node impact accurately", () => {
    const flows: GraphFlow[] = [
      { from: "ASML", to: "TSM", label: "EUV tools", value: 9 },
      { from: "ASML", to: "INTC", label: "High-NA EUV", value: 6 },
    ];
    const impact = computeSupplyChainNodeImpact(flows, "ASML");

    expect(impact).toEqual({
      ticker: "ASML",
      upstreamSuppliers: [],
      downstreamCustomers: ["TSM", "INTC"],
      totalConnections: 2,
      summaryLabel: "0 upstream · 2 downstream",
    });
  });

  it("computes bidirectional node impact with exact upstream & downstream counts", () => {
    const flows: GraphFlow[] = [
      { from: "TSM", to: "NVDA", label: "CoWoS", value: 10 },
      { from: "MU", to: "NVDA", label: "HBM3E", value: 8 },
      { from: "NVDA", to: "MSFT", label: "Blackwell", value: 10 },
      { from: "NVDA", to: "GOOGL", label: "GPUs", value: 8 },
      { from: "NVDA", to: "META", label: "Training clusters", value: 8 },
    ];
    const impact = computeSupplyChainNodeImpact(flows, "NVDA");

    expect(impact).toEqual({
      ticker: "NVDA",
      upstreamSuppliers: ["TSM", "MU"],
      downstreamCustomers: ["MSFT", "GOOGL", "META"],
      totalConnections: 5,
      summaryLabel: "2 upstream · 3 downstream",
    });
  });

  it("deduplicates repeated supplier and customer edges and ignores self-loops", () => {
    const duplicateFlows: GraphFlow[] = [
      { from: "TSM", to: "NVDA", label: "4nm wafer", value: 10 },
      { from: "TSM", to: "NVDA", label: "CoWoS packaging", value: 9 },
      { from: "NVDA", to: "MSFT", label: "H200", value: 8 },
      { from: "NVDA", to: "MSFT", label: "GB200 NVL72", value: 10 },
      { from: "NVDA", to: "NVDA", label: "self loop", value: 1 },
    ];
    const impact = computeSupplyChainNodeImpact(duplicateFlows, "NVDA");

    expect(impact).toEqual({
      ticker: "NVDA",
      upstreamSuppliers: ["TSM"],
      downstreamCustomers: ["MSFT"],
      totalConnections: 2,
      summaryLabel: "1 upstream · 1 downstream",
    });
  });

  it("returns 0 upstream · 0 downstream for isolated nodes and supports HKEX tickers", () => {
    const isolated = computeSupplyChainNodeImpact(AI_FLOWS, "ORCL_ISO");
    expect(isolated).toEqual({
      ticker: "ORCL_ISO",
      upstreamSuppliers: [],
      downstreamCustomers: [],
      totalConnections: 0,
      summaryLabel: "0 upstream · 0 downstream",
    });

    const hkex = computeSupplyChainNodeImpact(HKEX_FLOWS, "0700.HK");
    expect(hkex).toEqual({
      ticker: "0700.HK",
      upstreamSuppliers: ["0981.HK"],
      downstreamCustomers: [],
      totalConnections: 1,
      summaryLabel: "1 upstream · 0 downstream",
    });
  });
});

// ── 2. buildSupplyChainGraphMarkdown Pure Helper ──────────────────────────────

describe("buildSupplyChainGraphMarkdown", () => {
  it("builds a full institutional Markdown relationship map when focusTicker is absent or unmatched", () => {
    const md = buildSupplyChainGraphMarkdown(AI_LAYERS, AI_FLOWS);

    expect(md).toContain("# Supply Chain Relationship Map");
    expect(md).toContain("> Overview: 4 layers · 9 mapped links");
    expect(md).toContain("## Chain Layers");
    expect(md).toContain(
      "- **Raw & Lithography:** SILICON (External input), ASML (ASML Holding)",
    );
    expect(md).toContain(
      "- **Foundry & Memory:** TSM (TSMC), MU (Micron Technology)",
    );
    expect(md).toContain("| Supplier | Customer | Relationship |");
    expect(md).toContain("| --- | --- | --- |");
    expect(md).toContain("| ASML | TSM | EUV lithography systems |");
    expect(md).toContain("| TSM | NVDA | 4nm/3nm foundry & CoWoS |");
    expect(md).toContain("| NVDA | AMZN | AWS GPU instances |");

    // Unmatched focusTicker falls back to full relationship map
    const fallbackMd = buildSupplyChainGraphMarkdown(
      AI_LAYERS,
      AI_FLOWS,
      "ORCL_ISO",
    );
    expect(fallbackMd).toContain("# Supply Chain Relationship Map");
    expect(fallbackMd).toContain("| ASML | TSM | EUV lithography systems |");
  });

  it("scopes the ripple table strictly to edges touching focusTicker when matched", () => {
    const md = buildSupplyChainGraphMarkdown(AI_LAYERS, AI_FLOWS, "NVDA");

    expect(md).toContain("# NVDA — Supply Chain Ripple Map");
    expect(md).toContain("> Focus: NVDA (3 upstream · 4 downstream)");
    expect(md).toContain("| Supplier | Customer | Relationship |");
    expect(md).toContain("| TSM | NVDA | 4nm/3nm foundry & CoWoS |");
    expect(md).toContain("| MU | NVDA | HBM3E high-bandwidth memory |");
    expect(md).toContain("| NVDA | MSFT | Blackwell & Hopper GPU clusters |");
    // Unrelated upstream edge must NOT appear in NVDA's ripple table
    expect(md).not.toContain("| ASML | TSM |");
    expect(md).not.toContain("| SILICON | TSM |");
  });

  it("escapes pipe characters and collapses newlines in table cells, using em-dash for missing labels", () => {
    const pipedFlows: GraphFlow[] = [
      {
        from: "TSM | Fab18",
        to: "NVDA",
        label: "CoWoS-L | 3nm\npackaging",
        value: 10,
      },
      {
        from: "NVDA",
        to: "MSFT | Azure",
        value: 8,
      },
    ];
    const md = buildSupplyChainGraphMarkdown([], pipedFlows, "NVDA");

    expect(md).toContain("# NVDA — Supply Chain Ripple Map");
    expect(md).toContain(
      "| TSM \\| Fab18 | NVDA | CoWoS-L \\| 3nm packaging |",
    );
    expect(md).toContain("| NVDA | MSFT \\| Azure | — |");
  });

  it("returns empty string when both layers and flows are empty, and handles layers-only input", () => {
    expect(buildSupplyChainGraphMarkdown([], [])).toBe("");
    expect(buildSupplyChainGraphMarkdown([], [], "NVDA")).toBe("");

    const layersOnly = buildSupplyChainGraphMarkdown(HKEX_LAYERS, []);
    expect(layersOnly).toContain("# Supply Chain Relationship Map");
    expect(layersOnly).toContain("> Overview: 2 layers · 0 mapped links");
    expect(layersOnly).toContain("- **Platform:** 0700.HK (Tencent Holdings)");
    expect(layersOnly).toContain("_No mapped supply links._");
  });

  it("supports HKEX tickers cleanly in focused Markdown ripple maps", () => {
    const md = buildSupplyChainGraphMarkdown(HKEX_LAYERS, HKEX_FLOWS, "0700.HK");

    expect(md).toContain("# 0700.HK — Supply Chain Ripple Map");
    expect(md).toContain("> Focus: 0700.HK (1 upstream · 0 downstream)");
    expect(md).toContain(
      "| 0981.HK | 0700.HK | Domestic AI inference silicon |",
    );
  });
});

// ── 3. SupplyChainGraph SVG Nodes, Keyboard Navigation & Tactile Audio ────────

describe("SupplyChainGraph SVG node accessibility & interactions", () => {
  it("renders accessible company SVG nodes and fires onSelect + playDeskSound('tick') on mouse click", () => {
    const onSelect = vi.fn();
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={onSelect}
      />,
    );

    const nvdaNode = screen.getByTestId("sc-node-NVDA");
    const tsmNode = screen.getByTestId("sc-node-TSM");

    expect(nvdaNode).toHaveAttribute("tabindex", "0");
    expect(nvdaNode).toHaveAttribute("role", "button");
    expect(nvdaNode).toHaveAttribute("aria-pressed", "true");
    expect(nvdaNode).toHaveAttribute("aria-label", "Select NVDA (NVIDIA)");

    expect(tsmNode).toHaveAttribute("tabindex", "0");
    expect(tsmNode).toHaveAttribute("role", "button");
    expect(tsmNode).toHaveAttribute("aria-pressed", "false");
    expect(tsmNode).toHaveAttribute("aria-label", "Select TSM (TSMC)");

    fireEvent.click(tsmNode);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("TSM");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("triggers selection and playDeskSound('tick') on keyboard Enter and Space (preventing Space default)", () => {
    const onSelect = vi.fn();
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker={null}
        onSelect={onSelect}
      />,
    );

    const nvdaNode = screen.getByTestId("sc-node-NVDA");

    // Enter selects node + plays tick
    fireEvent.keyDown(nvdaNode, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenLastCalledWith("NVDA");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Space calls preventDefault() + selects node + plays tick
    const spaceEvent = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    const dispatched = nvdaNode.dispatchEvent(spaceEvent);
    expect(dispatched).toBe(false);
    expect(spaceEvent.defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith("NVDA");
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Unrelated key does not select
    fireEvent.keyDown(nvdaNode, { key: "Escape" });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("renders external raw-material node (hasCompany: false) as non-clickable and non-tabbable", () => {
    const onSelect = vi.fn();
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker={null}
        onSelect={onSelect}
      />,
    );

    const externalNode = screen.getByTestId("sc-node-SILICON");

    expect(externalNode).toHaveAttribute("data-company", "false");
    expect(externalNode).not.toHaveAttribute("tabindex");
    expect(externalNode).not.toHaveAttribute("role");
    expect(externalNode).not.toHaveAttribute("aria-pressed");
    expect(externalNode).not.toHaveAttribute("aria-label");

    fireEvent.click(externalNode);
    fireEvent.keyDown(externalNode, { key: "Enter" });
    fireEvent.keyDown(externalNode, { key: " " });

    expect(onSelect).not.toHaveBeenCalled();
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("focuses ripple paths on keyboard focus/blur and mouse hover, dimming unconnected nodes", () => {
    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    const tsmNode = screen.getByTestId("sc-node-TSM");
    const isolatedNode = screen.getByTestId("sc-node-ORCL_ISO");

    // Initially full opacity
    expect(isolatedNode.style.opacity).toBe("1");

    // Keyboard focus on TSM dims isolated node and updates HUD
    fireEvent.focus(tsmNode);
    expect(isolatedNode.style.opacity).toBe("0.28");
    expect(
      screen.getByTestId("supply-chain-graph-connections"),
    ).toHaveTextContent("TSM: 2 upstream · 1 downstream");

    // Blur restores idle state
    fireEvent.blur(tsmNode);
    expect(isolatedNode.style.opacity).toBe("1");
    expect(
      screen.getByTestId("supply-chain-graph-connections"),
    ).toHaveTextContent("4 layers · 9 mapped links");
  });
});

// ── 4. Live Ripple Connection Inspector HUD ───────────────────────────────────

describe("SupplyChainGraph Ripple Inspector HUD", () => {
  it("shows total mapped layers & links when idle, and live ticker connections when active or hovered", () => {
    const { rerender } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    const connections = screen.getByTestId("supply-chain-graph-connections");
    expect(connections).toHaveTextContent("4 layers · 9 mapped links");
    expect(connections.className).toContain("tabular-nums");

    // Hovering previews hovered node impact even when activeTicker is null
    fireEvent.mouseEnter(screen.getByTestId("sc-node-ASML"));
    expect(
      screen.getByTestId("supply-chain-graph-connections"),
    ).toHaveTextContent("ASML: 0 upstream · 1 downstream");
    fireEvent.mouseLeave(screen.getByTestId("sc-node-ASML"));
    expect(
      screen.getByTestId("supply-chain-graph-connections"),
    ).toHaveTextContent("4 layers · 9 mapped links");

    // Active ticker persists connection summary in HUD
    rerender(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );
    expect(
      within(hud).getByTestId("supply-chain-graph-connections"),
    ).toHaveTextContent("NVDA: 3 upstream · 4 downstream");
  });

  it("renders clickable neighbor quick-jump chips only for hasCompany neighbors, capped at 4, calling onSelect + playDeskSound('tick')", () => {
    const onSelect = vi.fn();
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={onSelect}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    // NVDA touches: upstream [SILICON (external), TSM, MU] + downstream [MSFT, GOOGL, META, AMZN]
    // External SILICON must NOT get a chip; total company neighbors = 6 -> capped at 4!
    expect(within(hud).queryByTestId("sc-jump-SILICON")).not.toBeInTheDocument();

    const jumpButtons = within(hud)
      .getAllByRole("button")
      .filter((btn) =>
        btn.getAttribute("data-testid")?.startsWith("sc-jump-"),
      );
    expect(jumpButtons).toHaveLength(4);
    expect(jumpButtons.map((b) => b.getAttribute("data-testid"))).toEqual([
      "sc-jump-TSM",
      "sc-jump-MU",
      "sc-jump-MSFT",
      "sc-jump-GOOGL",
    ]);

    fireEvent.click(within(hud).getByTestId("sc-jump-TSM"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("TSM");
    expect(soundSpy).toHaveBeenCalledWith("tick");

    fireEvent.click(within(hud).getByTestId("sc-jump-MSFT"));
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith("MSFT");
  });

  it("handles an isolated active ticker in HUD with 0 connections and zero jump chips", () => {
    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="ORCL_ISO"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    expect(
      within(hud).getByTestId("supply-chain-graph-connections"),
    ).toHaveTextContent("ORCL_ISO: 0 upstream · 0 downstream");

    const jumpButtons = within(hud)
      .getAllByRole("button")
      .filter((btn) =>
        btn.getAttribute("data-testid")?.startsWith("sc-jump-"),
      );
    expect(jumpButtons).toHaveLength(0);
  });
});

// ── 5. Copy Map (.md) Button & UI Craft / CI Guards ───────────────────────────

describe("SupplyChainGraph Copy Map button & UI craft guards", () => {
  it("copies Markdown map, plays tick, flips to solid emerald single-check Copied for 2000ms, and cleans up timer on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { unmount } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Map");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.className).toContain("print:hidden");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      buildSupplyChainGraphMarkdown(AI_LAYERS, AI_FLOWS, "NVDA"),
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Solid emerald single-check <Check /> + "Copied" (ZERO duplicate "✓ ")
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelector("svg")).not.toBeNull();
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("dark:bg-emerald-500");

    // Still Copied at 1999ms, resets cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Map");

    // Re-trigger and unmount early -> timer cleaned up cleanly
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("stays in resting state when clipboard copy fails and disables Copy Map on empty graph", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(false);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { rerender } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Map");

    // Empty graph disables Copy Map button gracefully
    rerender(
      <SupplyChainGraph
        layers={[]}
        flows={[]}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByTestId("supply-chain-graph-copy-btn")).toBeDisabled();
  });

  it("enforces zero .al-glass, zero backdrop-blur, solid museum-editorial HUD styling, and mobile-safe flex-wrap", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");

    // Trigger active emerald copied state too
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.querySelectorAll("[class*='al-glass']")).toHaveLength(0);
    expect(container.querySelectorAll("[class*='backdrop-blur']")).toHaveLength(
      0,
    );

    expect(hud.className).toContain("bg-slate-50");
    expect(hud.className).toContain("dark:bg-[#0f172a]");
    expect(hud.className).toContain("min-w-0");
    expect(hud.className).toContain("max-w-full");
    expect(hud.className).toContain("flex-wrap");
    expect(copyBtn.className).toContain("print:hidden");
  });
});
