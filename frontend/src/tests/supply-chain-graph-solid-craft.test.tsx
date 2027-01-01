/**
 * Cycle 228 — Track 228A (`313th` Vitest Suite, EXACTLY `20` tests):
 * `SupplyChainGraph` Solid Museum-Editorial Craft & Full 9-Layer CI Hygiene Fortress.
 *
 * - Block 1 (4 static hygiene tests on `SupplyChainGraph.tsx`):
 *   1. Enforces ALL 9 permanent CI Hygiene Fortress layers (`color-mix(`, `.al-glass`,
 *      `backdrop-blur`, `backdrop-filter`, `/10|/15|/20`, `dark:bg-*-950/`, non-scrim
 *      translucent `bg-<color>/[3-9][05]`, `ring-foreground/\d+`, and semantic translucent
 *      `bg-(background|muted|card|popover|secondary|accent|primary|destructive|input)/\d+`)
 *      PLUS zero translucent border/ring opacity modifiers (`border-<token>/\d+`, `ring-<token>/\d+`).
 *   2. Enforces zero `setState` calls inside `useEffect` hooks in `SupplyChainGraph.tsx`.
 *   3. Enforces zero private host paths, personal handles, and duplicate checkmarks
 *      across `SupplyChainGraph.tsx` and this test suite.
 *   4. Enforces crisp solid Light/Dark editorial tokens, solid brushed-gold focus/hover
 *      classes, `min-w-0 max-w-full`, `tabular-nums`, and `al-print-hide print:hidden`.
 *
 * - Block 2 (16 behavioral RTL tests on `SupplyChainGraph` & pure helpers):
 *   5. `computeSupplyChainNodeImpact` upstream/downstream, deduplication, self-loops,
 *      case-insensitive canonicalization, null/blank guards, US & HKEX tickers.
 *   6. `filterSupplyChainFlowsByDirection` & `buildSupplyChainGraphMarkdown` filtering,
 *      pipe/newline escaping, direction notes, and empty-graph guard.
 *   7. Node selection via click + Enter + Space (`preventDefault`) + `playDeskSound('tick')`.
 *   8. Hover (`mouseEnter`/`mouseLeave`) & focus (`focus`/`blur`) Ripple Inspector HUD,
 *      active layer badge, SVG `data-active-layer`, and `0.28` unconnected dimming.
 *   9. Upstream / Downstream / All direction filters: solid brushed-gold Light/Dark
 *      classes, solid focus/hover rings (`0` `/55` or `/60`), SVG `data-hot`, & jump chips.
 *  10. Zero-count direction pill disabling (`ASML` upstream=0, `MSFT` downstream=0).
 *  11. Automatic direction reset on `activeTicker` change & transient sibling hover preview.
 *  12. US AI Semiconductors graph (`NVDA` / `TSM`) with 4-chip cap & quick-jump selection.
 *  13. HKEX ecosystem graph (`0981.HK` -> `0700.HK` -> `9988.HK` / `3690.HK`) parity.
 *  14. External non-company nodes (`hasCompany: false`): non-tabbable, dashed stroke,
 *      click/keyboard inert, excluded from chips, still hover-traceable.
 *  15. Copy Map Markdown export: solid emerald single-SVG `Copied`, `2000ms` reset,
 *      resting solid hover classes, & timer cleanup on unmount.
 *  16. Copy Map clipboard failure safety (`false` / rejected) & instant `Copied` reset on
 *      direction/ticker scope switch.
 *  17. Empty graph (`role="status"` solid card + disabled Copy) & minimal 1-layer graph.
 *  18. Unplaced-endpoint flow filtering, SVG arrow markers, & long label truncation.
 *  19. Mobile `390×844` wrap safety (`min-w-0 max-w-full`, `overflow-x-auto`, `flex-wrap`,
 *      `break-words`) & print-hidden controls (`al-print-hide print:hidden`).
 *  20. Full 9-layer DOM hygiene & zero nested interactives (`a button, button a`) across
 *      US, HKEX, filtered, copied, and empty states.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildSupplyChainGraphMarkdown,
  computeSupplyChainNodeImpact,
  filterSupplyChainFlowsByDirection,
  SupplyChainGraph,
  type GraphFlow,
  type GraphLayer,
} from "@/components/SupplyChainGraph";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

// ── Static 9-Layer CI Hygiene Fortress Constants & Scanners ──────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const GRAPH_COMPONENT_PATH = path.join(
  SRC_ROOT,
  "components",
  "SupplyChainGraph.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "supply-chain-graph-solid-craft.test.tsx",
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const TRANSLUCENT_BORDER_OR_RING_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:border|ring)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECKMARK_GLYPH = "\u2713";
const DOUBLE_CHECK = [CHECKMARK_GLYPH, CHECKMARK_GLYPH].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanLines(filePath: string, pattern: RegExp): string[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = stripCommentsPreserveLines(raw).split(/\r?\n/);
  const base = path.basename(filePath);
  const hits: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (pattern.test(line)) {
      hits.push(`${base}:${i + 1}: ${line.trim()}`);
    }
  }
  return hits;
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let body = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      if (depth > 0) body += ch;
      idx += 1;
    }
    bodies.push(body);
  }
  return bodies;
}

function assertDomNineLayerSolid(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const elements = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of elements) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);
  }
}

// ── Shared Graph Fixtures (US + HKEX) ────────────────────────────────────────

const US_LAYERS: GraphLayer[] = [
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
      { id: "TSM", name: "Taiwan Semiconductor", hasCompany: true },
      { id: "MU", name: "Micron Technology", hasCompany: true },
    ],
  },
  {
    name: "AI Silicon",
    color: "#b8860b",
    nodes: [
      { id: "NVDA", name: "NVIDIA", hasCompany: true },
      { id: "ISO_US", name: "Isolated US Node", hasCompany: true },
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

const US_FLOWS: GraphFlow[] = [
  { from: "SILICON", to: "TSM", label: "300mm wafers", value: 4 },
  { from: "ASML", to: "TSM", label: "EUV lithography", value: 9 },
  { from: "SILICON", to: "NVDA", label: "Substrate input", value: 2 },
  { from: "TSM", to: "NVDA", label: "CoWoS & 3nm foundry", value: 10 },
  { from: "MU", to: "NVDA", label: "HBM3E memory", value: 8 },
  { from: "NVDA", to: "MSFT", label: "Blackwell GPUs", value: 10 },
  { from: "NVDA", to: "GOOGL", label: "Inference GPUs", value: 8 },
  { from: "NVDA", to: "META", label: "Llama clusters", value: 8 },
  { from: "NVDA", to: "AMZN", label: "AWS GPU racks", value: 7 },
];

const HKEX_LAYERS: GraphLayer[] = [
  {
    name: "Domestic Foundry",
    color: "#5a7ea6",
    nodes: [
      { id: "PHOTO_RES", name: "Photoresist Feedstock", hasCompany: false },
      { id: "0981.HK", name: "SMIC", hasCompany: true },
    ],
  },
  {
    name: "AI Platform Core",
    color: "#b8860b",
    nodes: [{ id: "0700.HK", name: "Tencent Holdings", hasCompany: true }],
  },
  {
    name: "Ecosystem & Cloud",
    color: "#5c8a72",
    nodes: [
      { id: "9988.HK", name: "Alibaba Group", hasCompany: true },
      { id: "3690.HK", name: "Meituan", hasCompany: true },
    ],
  },
];

const HKEX_FLOWS: GraphFlow[] = [
  { from: "PHOTO_RES", to: "0981.HK", label: "Lithography chemicals", value: 4 },
  { from: "0981.HK", to: "0700.HK", label: "Domestic AI inference silicon", value: 7 },
  { from: "0700.HK", to: "9988.HK", label: "Cross-cloud inference APIs", value: 6 },
  { from: "0700.HK", to: "3690.HK", label: "WeChat Mini-Program traffic", value: 8 },
];

function getJumpChipIds(hud: HTMLElement): string[] {
  return within(hud)
    .getAllByRole("button")
    .map((btn) => btn.getAttribute("data-testid"))
    .filter((id): id is string => Boolean(id && id.startsWith("sc-jump-")));
}

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static 9-Layer CI Hygiene Fortress on SupplyChainGraph.tsx (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — SupplyChainGraph 9-Layer CI Hygiene Fortress (4 tests)", () => {
  it("1. enforces 0 violations across all 9 CI Hygiene Fortress layers and 0 translucent border/ring opacity modifiers", () => {
    // Non-vacuous positive & negative fixtures
    const cm = ["color", "mix"].join("-");
    expect(COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(AL_GLASS_RE.test(`panel ${["al", "glass"].join("-")}`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`)).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-amber-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-slate-950/70")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/20")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/60")).toBe(true);
    expect(
      TRANSLUCENT_BORDER_OR_RING_RE.test(
        "hover:border-[var(--al-gold)]/55 focus-visible:ring-[var(--al-gold)]/60",
      ),
    ).toBe(true);
    expect(
      TRANSLUCENT_BORDER_OR_RING_RE.test(
        "border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]",
      ),
    ).toBe(false);

    expect(scanLines(GRAPH_COMPONENT_PATH, COLOR_MIX_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, AL_GLASS_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, BACKDROP_BLUR_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, BACKDROP_FILTER_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, TRANSLUCENT_10_15_20_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, DARK_950_TRANSLUCENT_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, NON_SCRIM_TRANSLUCENT_BG_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, RING_FOREGROUND_ALPHA_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, SEMANTIC_TRANSLUCENT_BG_RE)).toEqual([]);
    expect(scanLines(GRAPH_COMPONENT_PATH, TRANSLUCENT_BORDER_OR_RING_RE)).toEqual([]);
  });

  it("2. enforces 0 setState calls inside useEffect hooks in SupplyChainGraph.tsx", () => {
    const badSnippet = extractUseEffectBodies(
      "useEffect(() => { setHovered('NVDA'); }, []);",
    );
    expect(badSnippet).toHaveLength(1);
    expect(badSnippet[0]).toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);

    const code = stripCommentsPreserveLines(
      fs.readFileSync(GRAPH_COMPONENT_PATH, "utf8"),
    );
    const effectBodies = extractUseEffectBodies(code);
    expect(effectBodies.length).toBeGreaterThanOrEqual(1);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("3. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across SupplyChainGraph.tsx and this suite", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\workspace`).toContain(FORBIDDEN_WIN_PATH);
    expect(`glyph ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [GRAPH_COMPONENT_PATH, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });

  it("4. enforces solid Light/Dark editorial tokens, solid brushed-gold focus/hover classes, min-w-0 max-w-full, tabular-nums, and print hiding", () => {
    const raw = fs.readFileSync(GRAPH_COMPONENT_PATH, "utf8");

    expect(raw).toContain("bg-white");
    expect(raw).toContain("dark:bg-[#161e2e]");
    expect(raw).toContain("bg-slate-50");
    expect(raw).toContain("dark:bg-[#0f172a]");
    expect(raw).toContain("bg-[#fef9eb]");
    expect(raw).toContain("dark:bg-[#241d0c]");
    expect(raw).toContain("text-[#7c5a00]");
    expect(raw).toContain("dark:text-[#f5d57a]");
    expect(raw).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(raw).toContain("hover:border-[var(--al-gold)]");
    expect(raw).toContain("min-w-0 max-w-full");
    expect(raw).toContain("tabular-nums");
    expect(raw).toContain("al-print-hide print:hidden");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification on SupplyChainGraph & Helpers (16 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SupplyChainGraph & Helpers Behavioral RTL Verification (16 tests)", () => {
  it("5. computeSupplyChainNodeImpact deduplicates edges, excludes self-loops, canonicalizes case, and supports US & HKEX tickers", () => {
    expect(computeSupplyChainNodeImpact(US_FLOWS, null)).toBeNull();
    expect(computeSupplyChainNodeImpact(US_FLOWS, undefined)).toBeNull();
    expect(computeSupplyChainNodeImpact(US_FLOWS, "   ")).toBeNull();

    const noisyFlows: GraphFlow[] = [
      ...US_FLOWS,
      { from: "TSM", to: "NVDA", label: "Duplicate foundry edge", value: 9 },
      { from: "NVDA", to: "NVDA", label: "Self loop ignored", value: 1 },
      { from: "   ", to: "NVDA", label: "Blank supplier ignored", value: 1 },
    ];

    expect(computeSupplyChainNodeImpact(noisyFlows, " nvda ")).toEqual({
      ticker: "NVDA",
      upstreamSuppliers: ["SILICON", "TSM", "MU"],
      downstreamCustomers: ["MSFT", "GOOGL", "META", "AMZN"],
      totalConnections: 7,
      summaryLabel: "3 upstream · 4 downstream",
    });

    expect(computeSupplyChainNodeImpact(HKEX_FLOWS, "0700.hk")).toEqual({
      ticker: "0700.HK",
      upstreamSuppliers: ["0981.HK"],
      downstreamCustomers: ["9988.HK", "3690.HK"],
      totalConnections: 3,
      summaryLabel: "1 upstream · 2 downstream",
    });

    expect(computeSupplyChainNodeImpact(US_FLOWS, "ISO_US")).toEqual({
      ticker: "ISO_US",
      upstreamSuppliers: [],
      downstreamCustomers: [],
      totalConnections: 0,
      summaryLabel: "0 upstream · 0 downstream",
    });
  });

  it("6. filterSupplyChainFlowsByDirection and buildSupplyChainGraphMarkdown handle direction scopes, pipe escaping, and empty inputs", () => {
    expect(buildSupplyChainGraphMarkdown([], [])).toBe("");
    expect(filterSupplyChainFlowsByDirection(US_FLOWS, "   ", "upstream")).toHaveLength(
      US_FLOWS.length,
    );

    const upFlows = filterSupplyChainFlowsByDirection(US_FLOWS, "NVDA", "upstream");
    expect(upFlows.map((f) => f.from)).toEqual(["SILICON", "TSM", "MU"]);

    const downFlows = filterSupplyChainFlowsByDirection(
      HKEX_FLOWS,
      "0700.HK",
      "downstream",
    );
    expect(downFlows.map((f) => f.to)).toEqual(["9988.HK", "3690.HK"]);

    const pipedFlows: GraphFlow[] = [
      { from: "TSM | Fab18", to: "NVDA", label: "3nm | CoWoS\npackaging", value: 10 },
      { from: "NVDA", to: "MSFT | Azure", value: 9 },
    ];
    const md = buildSupplyChainGraphMarkdown([], pipedFlows, "NVDA", "upstream");
    expect(md).toContain("# NVDA — Supply Chain Ripple Map");
    expect(md).toContain("Upstream Suppliers Only");
    expect(md).toContain("| TSM \\| Fab18 | NVDA | 3nm \\| CoWoS packaging |");
    expect(md).not.toContain("MSFT \\| Azure");
  });

  it("7. selects company nodes via mouse click, Enter, and Space (preventDefault) with tactile audio and ignores unrelated keys", () => {
    const onSelect = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="NVDA"
        onSelect={onSelect}
      />,
    );

    const nvdaNode = screen.getByTestId("sc-node-NVDA");
    const tsmNode = screen.getByTestId("sc-node-TSM");

    expect(nvdaNode).toHaveAttribute("aria-pressed", "true");
    expect(nvdaNode).toHaveAttribute("data-active", "true");
    expect(tsmNode).toHaveAttribute("role", "button");
    expect(tsmNode).toHaveAttribute("tabindex", "0");
    expect(tsmNode).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(tsmNode);
    expect(onSelect).toHaveBeenLastCalledWith("TSM");

    fireEvent.keyDown(tsmNode, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledTimes(2);

    const spaceEvt = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    const allowed = tsmNode.dispatchEvent(spaceEvt);
    expect(allowed).toBe(false);
    expect(spaceEvt.defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalledTimes(3);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    fireEvent.keyDown(tsmNode, { key: "Escape" });
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it("8. updates live Ripple Inspector HUD, active layer badge, SVG data-active-layer, and unconnected node dimming on hover and focus", () => {
    const { container } = render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    const connections = screen.getByTestId("supply-chain-graph-connections");
    const tsmNode = screen.getByTestId("sc-node-TSM");
    const isoNode = screen.getByTestId("sc-node-ISO_US");

    expect(connections).toHaveTextContent("4 layers · 9 mapped links");
    expect(isoNode.style.opacity).toBe("1");

    fireEvent.mouseEnter(tsmNode);
    expect(connections).toHaveTextContent("TSM: 2 upstream · 1 downstream");
    expect(screen.getByTestId("supply-chain-active-layer")).toHaveTextContent(
      "Foundry & Memory",
    );
    const foundryLayerGroup = Array.from(
      container.querySelectorAll("g[data-layer-name]"),
    ).find((el) => el.getAttribute("data-layer-name") === "Foundry & Memory");
    expect(foundryLayerGroup).toHaveAttribute("data-active-layer", "true");
    expect(isoNode.style.opacity).toBe("0.28");

    fireEvent.mouseLeave(tsmNode);
    expect(connections).toHaveTextContent("4 layers · 9 mapped links");
    expect(isoNode.style.opacity).toBe("1");

    // Keyboard focus / blur mirrors hover behavior
    fireEvent.focus(tsmNode);
    expect(connections).toHaveTextContent("TSM: 2 upstream · 1 downstream");
    expect(isoNode.style.opacity).toBe("0.28");

    fireEvent.blur(tsmNode);
    expect(connections).toHaveTextContent("4 layers · 9 mapped links");
    expect(isoNode.style.opacity).toBe("1");
  });

  it("9. toggles All, ← Suppliers, and Customers → direction filters with crisp solid focus/hover classes, SVG edge filtering, and chip sync", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    const allBtn = screen.getByTestId("supply-chain-dir-all");
    const upBtn = screen.getByTestId("supply-chain-dir-upstream");
    const downBtn = screen.getByTestId("supply-chain-dir-downstream");

    // Solid focus & hover classes (0 translucent /55 or /60)
    expect(upBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(upBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(upBtn.className).not.toContain("/55");
    expect(upBtn.className).not.toContain("/60");

    fireEvent.click(upBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(upBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(upBtn.className).toContain("bg-[#fef9eb]");
    expect(upBtn.className).toContain("dark:bg-[#241d0c]");

    const upHotEdges = Array.from(
      container.querySelectorAll<SVGPathElement>('svg path[data-hot="true"]'),
    ).map((p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`);
    expect(upHotEdges).toEqual(["SILICON->NVDA", "TSM->NVDA", "MU->NVDA"]);
    expect(getJumpChipIds(hud)).toEqual(["sc-jump-TSM", "sc-jump-MU"]);

    fireEvent.click(downBtn);
    expect(downBtn).toHaveAttribute("aria-pressed", "true");
    const downHotEdges = Array.from(
      container.querySelectorAll<SVGPathElement>('svg path[data-hot="true"]'),
    ).map((p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`);
    expect(downHotEdges).toEqual([
      "NVDA->MSFT",
      "NVDA->GOOGL",
      "NVDA->META",
      "NVDA->AMZN",
    ]);
    expect(getJumpChipIds(hud)).toEqual([
      "sc-jump-MSFT",
      "sc-jump-GOOGL",
      "sc-jump-META",
      "sc-jump-AMZN",
    ]);

    fireEvent.click(allBtn);
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      container.querySelectorAll('svg path[data-hot="true"]'),
    ).toHaveLength(7);
  });

  it("10. disables zero-count direction buttons on leaf nodes (ASML upstream=0, MSFT downstream=0) and suppresses click sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="ASML"
        onSelect={vi.fn()}
      />,
    );

    const asmlUp = screen.getByTestId("supply-chain-dir-upstream");
    const asmlDown = screen.getByTestId("supply-chain-dir-downstream");
    expect(asmlUp).toBeDisabled();
    expect(asmlUp).toHaveTextContent("← Suppliers (0)");
    expect(asmlDown).toBeEnabled();

    fireEvent.click(asmlUp);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("supply-chain-dir-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    rerender(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="MSFT"
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByTestId("supply-chain-dir-upstream")).toBeEnabled();
    expect(screen.getByTestId("supply-chain-dir-downstream")).toBeDisabled();
    expect(screen.getByTestId("supply-chain-dir-downstream")).toHaveTextContent(
      "Customers → (0)",
    );
  });

  it("11. resets ripple direction to All when activeTicker switches and previews sibling hover without clobbering active direction", () => {
    const { container, rerender } = render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));
    expect(getJumpChipIds(hud)).toEqual(["sc-jump-TSM", "sc-jump-MU"]);

    // Hovering TSM transiently previews all 3 TSM edges
    fireEvent.mouseEnter(screen.getByTestId("sc-node-TSM"));
    expect(
      container.querySelectorAll('svg path[data-hot="true"]'),
    ).toHaveLength(3);
    expect(getJumpChipIds(hud)).toEqual(["sc-jump-ASML", "sc-jump-NVDA"]);

    // Leaving TSM restores NVDA's upstream filter cleanly
    fireEvent.mouseLeave(screen.getByTestId("sc-node-TSM"));
    expect(screen.getByTestId("supply-chain-dir-upstream")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getJumpChipIds(hud)).toEqual(["sc-jump-TSM", "sc-jump-MU"]);

    // Switching activeTicker to TSM resets direction to All automatically
    rerender(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="TSM"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByTestId("supply-chain-dir-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("supply-chain-dir-all")).toHaveTextContent(
      "All (3)",
    );
  });

  it("12. renders US AI Semiconductors graph (NVDA / TSM) with 4-chip cap, excludes external SILICON, and wires chip jump selection", () => {
    const onSelect = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="NVDA"
        onSelect={onSelect}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    expect(within(hud).queryByTestId("sc-jump-SILICON")).not.toBeInTheDocument();
    expect(getJumpChipIds(hud)).toEqual([
      "sc-jump-TSM",
      "sc-jump-MU",
      "sc-jump-MSFT",
      "sc-jump-GOOGL",
    ]);

    const tsmJump = within(hud).getByTestId("sc-jump-TSM");
    expect(tsmJump.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(tsmJump.className).not.toContain("/60");

    fireEvent.click(tsmJump);
    expect(onSelect).toHaveBeenCalledWith("TSM");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("13. renders HKEX ecosystem graph (0700.HK / 0981.HK / 9988.HK / 3690.HK) with accurate HUD counts, direction filters, and Markdown copy", async () => {
    const onSelect = vi.fn();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={HKEX_LAYERS}
        flows={HKEX_FLOWS}
        activeTicker="0700.HK"
        onSelect={onSelect}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    expect(
      within(hud).getByTestId("supply-chain-graph-connections"),
    ).toHaveTextContent("0700.HK: 1 upstream · 2 downstream");
    expect(screen.getByTestId("supply-chain-active-layer")).toHaveTextContent(
      "AI Platform Core",
    );
    expect(screen.getByTestId("supply-chain-dir-all")).toHaveTextContent("All (3)");
    expect(screen.getByTestId("supply-chain-dir-upstream")).toHaveTextContent(
      "← Suppliers (1)",
    );
    expect(screen.getByTestId("supply-chain-dir-downstream")).toHaveTextContent(
      "Customers → (2)",
    );

    fireEvent.click(within(hud).getByTestId("sc-jump-0981.HK"));
    expect(onSelect).toHaveBeenCalledWith("0981.HK");

    fireEvent.click(screen.getByTestId("supply-chain-dir-downstream"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("supply-chain-graph-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedMd).toContain("# 0700.HK — Supply Chain Ripple Map");
    expect(copiedMd).toContain("Downstream Customers Only");
    expect(copiedMd).toContain("| 0700.HK | 9988.HK |");
    expect(copiedMd).toContain("| 0700.HK | 3690.HK |");
    expect(copiedMd).not.toContain("| 0981.HK | 0700.HK |");
  });

  it("14. renders external non-company nodes with dashed border, non-tabbable inert interactions, and hover ripple tracing", () => {
    const onSelect = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={HKEX_LAYERS}
        flows={HKEX_FLOWS}
        activeTicker="0981.HK"
        onSelect={onSelect}
      />,
    );

    const extNode = screen.getByTestId("sc-node-PHOTO_RES");
    expect(extNode).toHaveAttribute("data-company", "false");
    expect(extNode).not.toHaveAttribute("tabindex");
    expect(extNode).not.toHaveAttribute("role");
    expect(extNode).not.toHaveAttribute("aria-pressed");
    expect(extNode).toHaveTextContent("External input");
    expect(extNode.querySelector("rect")).toHaveAttribute(
      "stroke-dasharray",
      "4 3",
    );

    fireEvent.click(extNode);
    fireEvent.keyDown(extNode, { key: "Enter" });
    fireEvent.keyDown(extNode, { key: " " });
    expect(onSelect).not.toHaveBeenCalled();
    expect(soundSpy).not.toHaveBeenCalled();

    // Hovering external node still updates Ripple Inspector HUD cleanly
    fireEvent.mouseEnter(extNode);
    expect(screen.getByTestId("supply-chain-graph-connections")).toHaveTextContent(
      "PHOTO_RES: 0 upstream · 1 downstream",
    );
    fireEvent.mouseLeave(extNode);
    expect(screen.getByTestId("supply-chain-graph-connections")).toHaveTextContent(
      "0981.HK: 1 upstream · 1 downstream",
    );
  });

  it("15. exports Markdown via Copy Map with solid resting hover, solid emerald single-SVG Copied feedback, 2000ms reset, and unmount cleanup", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { unmount } = render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Map");
    expect(copyBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(copyBtn.className).toContain("hover:bg-[#fef9eb]");
    expect(copyBtn.className).toContain("dark:hover:bg-[#241d0c]");
    expect(copyBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(copyBtn.className).not.toContain("/60");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildSupplyChainGraphMarkdown(US_LAYERS, US_FLOWS, "NVDA", "all"),
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain(CHECKMARK_GLYPH);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("dark:bg-emerald-500");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Map");

    // Re-trigger and unmount early to verify timer cleanup
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("16. handles Copy Map clipboard failure safely and immediately clears Copied badge when switching direction or ticker scope", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard denied"))
      .mockResolvedValueOnce(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");

    // 1st click returns false -> stays resting
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(soundSpy).not.toHaveBeenCalled();

    // 2nd click rejects -> stays resting safely without throwing
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(soundSpy).not.toHaveBeenCalled();

    // 3rd click succeeds -> flips Copied, then direction switch clears Copied immediately
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(3);
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Map");
  });

  it("17. handles empty graph with solid status card + disabled Copy Map and minimal single-layer graph with singular grammar", () => {
    const { rerender } = render(
      <SupplyChainGraph
        layers={[]}
        flows={[]}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    const emptyCard = screen.getByTestId("supply-chain-graph-empty");
    expect(emptyCard).toHaveAttribute("role", "status");
    expect(emptyCard).toHaveTextContent("No supply chain layers mapped yet.");
    expect(emptyCard.className).toContain("bg-white");
    expect(emptyCard.className).toContain("dark:bg-[#161e2e]");
    expect(screen.getByTestId("supply-chain-graph-copy-btn")).toBeDisabled();

    const singleLayer: GraphLayer[] = [
      {
        name: "Solo Stage",
        color: "#b8860b",
        nodes: [{ id: "NVDA", name: "NVIDIA", hasCompany: true }],
      },
    ];
    rerender(
      <SupplyChainGraph
        layers={singleLayer}
        flows={[]}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    expect(
      screen.queryByTestId("supply-chain-graph-empty"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("supply-chain-graph-connections")).toHaveTextContent(
      "1 layer · 0 mapped links",
    );
    expect(screen.getByTestId("supply-chain-graph-copy-btn")).toBeEnabled();
  });

  it("18. ignores flows with unplaced endpoints, renders SVG arrow markers cleanly, and truncates long layer/node labels", () => {
    const longLayers: GraphLayer[] = [
      {
        name: "VeryLongUpstreamSemiconductorLayer",
        color: "#5a7ea6",
        nodes: [
          {
            id: "SUPERLONGTICKER01",
            name: "Extraordinary Institutional Foundry Corp",
            hasCompany: true,
          },
        ],
      },
      {
        name: "Downstream",
        color: "#5c8a72",
        nodes: [{ id: "NVDA", name: "NVIDIA", hasCompany: true }],
      },
    ];
    const mixedFlows: GraphFlow[] = [
      { from: "SUPERLONGTICKER01", to: "NVDA", label: "Valid link", value: 9 },
      { from: "GHOST_SRC", to: "NVDA", label: "Missing source", value: 5 },
      { from: "NVDA", to: "GHOST_DST", label: "Missing target", value: 5 },
    ];

    const { container } = render(
      <SupplyChainGraph
        layers={longLayers}
        flows={mixedFlows}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const edges = container.querySelectorAll<SVGPathElement>("svg path[data-hot]");
    expect(edges).toHaveLength(1);
    expect(edges[0]).toHaveAttribute("data-from", "SUPERLONGTICKER01");
    expect(edges[0]).toHaveAttribute("data-to", "NVDA");
    expect(edges[0]).toHaveAttribute("marker-end", "url(#sc-arrow-hot)");

    // Long layer & ticker names truncate cleanly with ellipsis
    const svgText = container.querySelector("svg")?.textContent ?? "";
    expect(svgText).toContain("VeryLongUpstrea…");
    expect(svgText).toContain("SUPERLONGTI…");
  });

  it("19. enforces mobile 390×844 wrap safety, tabular-nums readouts, and print-hidden interactive chrome", () => {
    render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const root = screen.getByTestId("supply-chain-graph");
    const canvas = screen.getByTestId("supply-chain-graph-canvas");
    const hud = screen.getByTestId("supply-chain-graph-hud");
    const connections = screen.getByTestId("supply-chain-graph-connections");
    const dirFilter = screen.getByTestId("supply-chain-direction-filter");
    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");
    const legend = screen.getByTestId("supply-chain-graph-legend");

    for (const el of [root, canvas, hud, connections, dirFilter, legend]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }
    expect(canvas.className).toContain("overflow-x-auto");
    expect(hud.className).toContain("flex-wrap");
    expect(dirFilter.className).toContain("flex-wrap");
    expect(legend.className).toContain("break-words");
    expect(connections.className).toContain("tabular-nums");

    expect(dirFilter.className).toContain("al-print-hide");
    expect(dirFilter.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");
    expect(screen.getByTestId("sc-jump-TSM").className).toContain("print:hidden");
  });

  it("20. passes full 9-layer DOM hygiene & 0 nested interactives across US, HKEX, filtered, copied, and empty graph states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // State 1: Active US graph + upstream filter + emerald Copied state
    const { container, rerender } = render(
      <SupplyChainGraph
        layers={US_LAYERS}
        flows={US_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("supply-chain-graph-copy-btn"));
      await Promise.resolve();
    });
    assertDomNineLayerSolid(container);

    // State 2: Active HKEX graph + downstream filter
    rerender(
      <SupplyChainGraph
        layers={HKEX_LAYERS}
        flows={HKEX_FLOWS}
        activeTicker="0700.HK"
        onSelect={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("supply-chain-dir-downstream"));
    assertDomNineLayerSolid(container);

    // State 3: Idle empty graph
    rerender(
      <SupplyChainGraph
        layers={[]}
        flows={[]}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );
    assertDomNineLayerSolid(container);
  });
});
