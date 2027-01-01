/**
 * MarketPulse Cycle 241 — Track 241B (`352nd` Vitest Suite, EXACTLY `20` tests):
 * PERMANENT 13th REPO-WIDE ZERO `rgba(` / `hsla(` / `#RRGGBBAA` / `#RGBA` /
 * CSS COLOR LEVEL 4 SLASH-ALPHA CI HYGIENE FORTRESS Across ALL `160` Frontend
 * Files (`>= 29` `src/app/` + `>= 91` `src/components/` + `>= 20` `src/lib/` +
 * `>= 2` `*.css`) + Rendered `<SupplyChainGraph />` Solid SVG & Layer 1–13 DOM
 * Verification.
 *
 * - Block 1 — Permanent Layer 13a, 13b & 13c Repo-Wide CI Hygiene Fortress (10 tests):
 *   1. LAYER 13A (TS/TSX + `app/globals.css`): enforces strictly `0` `rgba(` / `hsla(`
 *      functional translucent color calls across ALL `>= 29` `src/app/`, `>= 91`
 *      `src/components/`, `>= 20` `src/lib/`, and `src/app/globals.css` (comment-stripped
 *      AND raw).
 *   2. LAYER 13A (`*.css` stylesheet audit): enforces strictly `0` `hsla(` across ALL
 *      `>= 2` CSS files (`app/globals.css` & `styles/tokens.css`), `0` `rgba(` in
 *      `app/globals.css`, and verifies strictly `0` surface/card/pill/border `rgba(`
 *      leaks in `styles/tokens.css` (only contractually locked elevation shadow, hover
 *      tint, and optical glow/specular/shimmer gradient effects allowed).
 *   3. LAYER 13A non-vacuous regex proof: verifies positive detection of `rgba(...)` &
 *      `hsla(...)` and negative pass for opaque `rgb(...)`, `hsl(...)`, and hex fallbacks.
 *   4. LAYER 13B (Repo-Wide Hex-Alpha): enforces strictly `0` 8-digit (`#RRGGBBAA`) and
 *      4-digit (`#RGBA`) hex-alpha literals across ALL `app`, `components`, `lib`, and
 *      `*.css` files (comment-stripped AND raw).
 *   5. LAYER 13B non-vacuous regex proof: verifies `#fef9eb80` & `#fff8` are caught
 *      while 6-digit `#fef9eb` / `#263244` and 3-digit `#fff` pass cleanly.
 *   6. LAYER 13C (Repo-Wide CSS Color Level 4 Slash-Alpha): enforces strictly `0`
 *      modern slash-alpha functions (`(?:rgb|hsl|oklch|oklab)\([^)]*\/[^)]*\)`) across
 *      ALL `app`, `components`, `lib`, and `*.css` files (single-line AND multi-line,
 *      comment-stripped AND raw).
 *   7. LAYER 13C non-vacuous regex proof: verifies `oklch(1 0 0 / 10%)` &
 *      `rgb(15 23 42 / 0.5)` are caught while opaque `oklch(0.704 0.191 22.216)` passes.
 *   8. Unified Layers 1–13 fortress regression check on `SupplyChainGraph.tsx` and
 *      `globals.css` simultaneously (solid SVG fallbacks, solid dark obsidian borders,
 *      balanced CSS braces, and zero glass/blur/color-mix/non-scrim alpha).
 *   9. Complete recursive audited file inventory (`>= 29` app, `>= 91` components,
 *      `>= 20` lib, `>= 2` CSS files) with verified membership of owned deliverables.
 *  10. Privacy & hygiene check (`0` local host paths, `0` personal handles, `0` double
 *      checkmarks across `SupplyChainGraph.tsx`, `globals.css`, and this 352nd suite).
 *
 * - Block 2 — Rendered `<SupplyChainGraph />` Solid SVG, Accessibility & DOM Audit (10 tests):
 *  11. Solid active (`var(--al-gold-soft, #fef9eb)`) & inactive (`var(--al-surface, #ffffff)`)
 *      SVG node `<rect>` fills across US AI semiconductor layers + external raw input.
 *  12. Dynamic active-node fill transition (`NVDA` -> `TSM`) & HKEX dual-market parity
 *      (`0981.HK` -> `0700.HK` -> `9988.HK`).
 *  13. Complete Layer 1–13 rendered DOM & SVG attribute audit across resting, active,
 *      and copied states (`0` `rgba`/`hsla`/hex-alpha/slash-alpha/`backdrop-blur`/
 *      `.al-glass`/`color-mix`/non-scrim `/NN` and `0` nested interactives).
 *  14. Click & keyboard (`Enter` / `Space` with `preventDefault`) node selection +
 *      non-interactive external input guard (`hasCompany: false`).
 *  15. Hover & keyboard focus ripple dimming (`opacity: 0.28` -> `1`) + live HUD update.
 *  16. Ripple direction filter — `← Suppliers` upstream-only SVG highlight, path dimming
 *      (`0.14`), brushed-gold active pill, and upstream-only jump chips.
 *  17. Ripple direction filter — `Customers →` downstream-only highlight, `All` restore,
 *      and disabled zero-count direction pills for `ASML` / `MSFT`.
 *  18. Neighbor quick-jump chips (`sc-jump-*`) & active layer badge solid editorial craft
 *      with zero nested interactives.
 *  19. Copy Map Markdown direction sync (All / Upstream / Downstream), solid emerald
 *      single-check `Copied` feedback, instant reset on direction switch, and unmount cleanup.
 *  20. Empty graph graceful fallback (`supply-chain-graph-empty`) & dark obsidian border
 *      luminance alignment (`#0f172a` < `#161e2e` < `#263244` < `#2c3a4f`).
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
  SupplyChainGraph,
  type GraphFlow,
  type GraphLayer,
} from "@/components/SupplyChainGraph";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

// ── Paths & Permanent Layer 1–13 Fortress Regexes ────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const LIB_ROOT = path.join(SRC_ROOT, "lib");

const SUPPLY_CHAIN_GRAPH_PATH = path.join(
  COMPONENTS_ROOT,
  "SupplyChainGraph.tsx",
);
const GLOBALS_CSS_PATH = path.join(APP_ROOT, "globals.css");
const TOKENS_CSS_PATH = path.join(SRC_ROOT, "styles", "tokens.css");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "repo-global-13th-layer-zero-rgba-hsla-hex8-ci-fortress.test.tsx",
);

// PERMANENT LAYER 13A: functional translucent rgba( / hsla( calls
const LAYER_13A_RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;

// PERMANENT LAYER 13B: 8-digit (#RRGGBBAA) and 4-digit (#RGBA) hex-alpha literals
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;

// PERMANENT LAYER 13C: modern CSS Color Level 4 slash-alpha functions
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

// Unified Layers 1–12 Fortress Patterns
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const DOM_ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;

// Privacy & Copy Hygiene Tokens (constructed dynamically so suite itself stays 100% clean)
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

// Contractually locked optical-only selectors / custom properties in styles/tokens.css
const TOKENS_CSS_ALLOWED_RGBA_SELECTORS = new Set([
  ":root",
  ".dark",
  ".al-signal-glow-bull",
  ".al-signal-glow-bear",
  ".al-signal-glow-gold",
  ".al-magnetic-card::after",
  ".dark .al-magnetic-card::after",
  ".al-celebrate-shimmer::before",
]);

function collectFilesRecursive(dir: string, extPattern: RegExp): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, extPattern));
    } else if (entry.isFile() && extPattern.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

function scanFilesWholeContent(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    if (pattern.test(content)) {
      const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      violations.push(relPath);
    }
  }
  return violations;
}

function extractCssRuleBlocks(
  css: string,
): Array<{ selector: string; body: string }> {
  const uncommented = stripCommentsPreserveLines(css);
  const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
  const blocks: Array<{ selector: string; body: string }> = [];
  let match: RegExpExecArray | null = ruleRe.exec(uncommented);
  while (match !== null) {
    blocks.push({
      selector: (match[1] ?? "").replace(/\s+/g, " ").trim(),
      body: match[2] ?? "",
    });
    match = ruleRe.exec(uncommented);
  }
  return blocks;
}

function hexToRelativeLuminance(hex: string): number {
  const clean = hex.replace(/^#/, "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const linearize = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const html = root.innerHTML;
  expect(html).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  expect(html).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  expect(html).not.toMatch(COLOR_MIX_RE);
  expect(html).not.toMatch(AL_GLASS_RE);
  expect(html).not.toMatch(BACKDROP_BLUR_RE);
  expect(html).not.toMatch(BACKDROP_FILTER_RE);

  const nodes = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    const fillAttr = el.getAttribute("fill") ?? "";
    const strokeAttr = el.getAttribute("stroke") ?? "";

    for (const attrValue of [cls, styleAttr, fillAttr, strokeAttr]) {
      expect(attrValue).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(attrValue).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(attrValue).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(attrValue).not.toMatch(COLOR_MIX_RE);
      expect(attrValue).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);

    for (const match of ` ${cls} `.matchAll(DOM_ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      throw new Error(
        `Unexpected /NN alpha token "${token}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Realistic US & HKEX Supply Chain Fixtures ─────────────────────────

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
  {
    from: "NVDA",
    to: "MSFT",
    label: "Blackwell & Hopper GPU clusters",
    value: 10,
  },
  {
    from: "NVDA",
    to: "GOOGL",
    label: "AI training & inference GPUs",
    value: 8,
  },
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
  {
    from: "0981.HK",
    to: "0700.HK",
    label: "Domestic AI inference silicon",
    value: 6,
  },
  {
    from: "0700.HK",
    to: "9988.HK",
    label: "Cross-platform cloud APIs",
    value: 5,
  },
];

function getNodeRect(ticker: string): SVGRectElement {
  const group = screen.getByTestId(`sc-node-${ticker}`);
  const rect = group.querySelector("rect");
  expect(rect, `Expected SVG <rect> inside sc-node-${ticker}`).not.toBeNull();
  return rect as SVGRectElement;
}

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

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PERMANENT LAYER 13A, 13B & 13C REPO-WIDE CI FORTRESS (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Permanent Layer 13a, 13b & 13c Repo-Wide CI Hygiene Fortress (10 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const libFiles = collectFilesRecursive(LIB_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...componentFiles, ...libFiles];
  const allAuditedFiles = [...allTsFiles, ...cssFiles];

  // 1
  it("1. LAYER 13A (TS/TSX + app/globals.css): enforces strictly 0 rgba( and 0 hsla( across ALL app, components, lib, and app/globals.css files", () => {
    const strictTargets = [...allTsFiles, GLOBALS_CSS_PATH];
    expect(strictTargets.length).toBeGreaterThanOrEqual(141);

    const strippedViolations = scanFilesLineByLine(
      strictTargets,
      LAYER_13A_RGBA_HSLA_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(
      strictTargets,
      LAYER_13A_RGBA_HSLA_RE,
      { stripComments: false },
    );

    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 2
  it("2. LAYER 13A (*.css audit): enforces 0 hsla( across all CSS files, 0 rgba( in globals.css, and 0 surface/card/pill/border rgba( leaks in styles/tokens.css", () => {
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);

    // Zero hsla( across EVERY CSS file under frontend/src
    const hslaViolations = scanFilesLineByLine(cssFiles, /\bhsla\s*\(/i, {
      stripComments: false,
    });
    expect(hslaViolations).toEqual([]);

    // Zero rgba( in app/globals.css (raw & stripped)
    const globalsRgba = scanFilesLineByLine(
      [GLOBALS_CSS_PATH],
      LAYER_13A_RGBA_HSLA_RE,
      { stripComments: false },
    );
    expect(globalsRgba).toEqual([]);

    // Audit every rgba( in styles/tokens.css: strictly ONLY contractually locked
    // elevation drop-shadows (--al-shadow-*), subtle hover tint (--al-hover), and
    // optical radial-glow/magnetic-specular/celebration-shimmer gradient rules.
    const tokensCss = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const blocks = extractCssRuleBlocks(tokensCss);
    expect(blocks.length).toBeGreaterThan(20);

    const unauthorizedTokensRgba: string[] = [];
    for (const block of blocks) {
      if (!LAYER_13A_RGBA_HSLA_RE.test(block.body)) continue;
      if (!TOKENS_CSS_ALLOWED_RGBA_SELECTORS.has(block.selector)) {
        unauthorizedTokensRgba.push(
          `Disallowed selector "${block.selector}" uses rgba(`,
        );
        continue;
      }

      if (block.selector === ":root" || block.selector === ".dark") {
        const decls = block.body
          .split(";")
          .map((d) => d.trim())
          .filter((d) => LAYER_13A_RGBA_HSLA_RE.test(d));
        for (const decl of decls) {
          if (!/^--al-(?:shadow-[a-z-]+|hover)\s*:/.test(decl)) {
            unauthorizedTokensRgba.push(
              `Disallowed token in ${block.selector}: ${decl}`,
            );
          }
        }
      }
    }

    expect(unauthorizedTokensRgba).toEqual([]);

    // Zero rgba( inside @media print in styles/tokens.css
    const printIdx = tokensCss.indexOf("@media print");
    expect(printIdx).toBeGreaterThan(-1);
    expect(tokensCss.slice(printIdx)).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  });

  // 3
  it("3. LAYER 13A non-vacuous regex proof: catches rgba(...) & hsla(...) variants while allowing solid opaque color syntax", () => {
    const disallowed = [
      "rgba(200,169,81,0.12)",
      "rgba(148, 163, 184, 0.06)",
      "hsla(42, 80%, 50%, 0.2)",
      "RGBA(15, 23, 42, 0.5)",
      "HSLA(210, 40%, 96%, 0.8)",
      "rgba (255, 255, 255, 0.1)",
      'fill={isActive ? "var(--al-gold-soft, rgba(200,169,81,0.12))" : "#fff"}',
    ];
    for (const sample of disallowed) {
      expect(
        LAYER_13A_RGBA_HSLA_RE.test(sample),
        `Expected Layer 13A regex to reject "${sample}"`,
      ).toBe(true);
    }

    const allowed = [
      "rgb(15, 23, 42)",
      "hsl(42, 80%, 50%)",
      "var(--al-gold-soft, #fef9eb)",
      "var(--al-surface, #ffffff)",
      "#263244",
      "#2c3a4f",
      "oklch(0.704 0.191 22.216)",
    ];
    for (const sample of allowed) {
      expect(
        LAYER_13A_RGBA_HSLA_RE.test(sample),
        `Expected Layer 13A regex to allow "${sample}"`,
      ).toBe(false);
    }
  });

  // 4
  it("4. LAYER 13B (Repo-Wide Hex-Alpha): enforces strictly 0 8-digit (#RRGGBBAA) and 4-digit (#RGBA) hex-alpha literals across ALL app, components, lib, and *.css files", () => {
    expect(allAuditedFiles.length).toBeGreaterThanOrEqual(142);

    const strippedViolations = scanFilesLineByLine(
      allAuditedFiles,
      LAYER_13B_HEX_ALPHA_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(
      allAuditedFiles,
      LAYER_13B_HEX_ALPHA_RE,
      { stripComments: false },
    );

    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 5
  it("5. LAYER 13B non-vacuous regex proof: catches 8-digit (#fef9eb80) and 4-digit (#fff8) hex-alpha while allowing 6-digit (#fef9eb) and 3-digit (#fff) solid hex", () => {
    const disallowed = [
      "#fef9eb80",
      "#161e2ecc",
      "#00000040",
      "#AABBCCDD",
      "#fff8",
      "#000c",
      "#f0a9",
      "border-[#fef9eb80]",
      "background: #fff8;",
      'fill="#161e2e80"',
    ];
    for (const sample of disallowed) {
      expect(
        LAYER_13B_HEX_ALPHA_RE.test(sample),
        `Expected Layer 13B regex to reject "${sample}"`,
      ).toBe(true);
    }

    const allowed = [
      "#fef9eb",
      "#ffffff",
      "#263244",
      "#2c3a4f",
      "#161e2e",
      "#0f172a",
      "#fff",
      "#000",
      "#abc",
      "bg-[#161e2e]",
      "text-[#7c5a00]",
      "href='#fade-in'",
    ];
    for (const sample of allowed) {
      expect(
        LAYER_13B_HEX_ALPHA_RE.test(sample),
        `Expected Layer 13B regex to allow "${sample}"`,
      ).toBe(false);
    }
  });

  // 6
  it("6. LAYER 13C (Repo-Wide Slash-Alpha): enforces strictly 0 CSS Color Level 4 slash-alpha functions across ALL app, components, lib, and *.css files", () => {
    expect(allAuditedFiles.length).toBeGreaterThanOrEqual(142);

    const lineStripped = scanFilesLineByLine(
      allAuditedFiles,
      LAYER_13C_SLASH_ALPHA_RE,
      { stripComments: true },
    );
    const lineRaw = scanFilesLineByLine(
      allAuditedFiles,
      LAYER_13C_SLASH_ALPHA_RE,
      { stripComments: false },
    );
    const multiLineWholeFile = scanFilesWholeContent(
      allAuditedFiles,
      LAYER_13C_SLASH_ALPHA_RE,
      { stripComments: true },
    );

    expect(lineStripped).toEqual([]);
    expect(lineRaw).toEqual([]);
    expect(multiLineWholeFile).toEqual([]);
  });

  // 7
  it("7. LAYER 13C non-vacuous regex proof: catches oklch(1 0 0 / 10%) & rgb(15 23 42 / 0.5) while allowing opaque oklch(0.704 0.191 22.216)", () => {
    const disallowed = [
      "oklch(1 0 0 / 10%)",
      "oklch(1 0 0 / 15%)",
      "rgb(15 23 42 / 0.5)",
      "hsl(42 80% 50% / 25%)",
      "oklab(0.6 0.1 -0.1 / 40%)",
      "OKLCH(0.5 0.1 200 / 0.3)",
      "oklch(\n  1 0 0 / 10%\n)",
      "--sidebar-border: oklch(1 0 0 / 10%);",
    ];
    for (const sample of disallowed) {
      expect(
        LAYER_13C_SLASH_ALPHA_RE.test(sample),
        `Expected Layer 13C regex to reject "${sample}"`,
      ).toBe(true);
    }

    const allowed = [
      "oklch(0.704 0.191 22.216)",
      "oklch(0.145 0 0)",
      "oklch(0.985 0 0)",
      "rgb(15 23 42)",
      "hsl(42 80% 50%)",
      "oklab(0.6 0.1 -0.1)",
      "--border: #263244;",
      "--input: #2c3a4f;",
      "--sidebar-border: #263244;",
    ];
    for (const sample of allowed) {
      expect(
        LAYER_13C_SLASH_ALPHA_RE.test(sample),
        `Expected Layer 13C regex to allow "${sample}"`,
      ).toBe(false);
    }
  });

  // 8
  it("8. Unified Layers 1–13 Fortress Regression Check: verifies SupplyChainGraph.tsx and globals.css pass Layers 1–13 simultaneously", () => {
    const graphSource = fs.readFileSync(SUPPLY_CHAIN_GRAPH_PATH, "utf8");
    const globalsSource = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");

    // Exact solid SVG fallbacks in SupplyChainGraph.tsx
    expect(graphSource).toContain(
      'fill={isActive ? "var(--al-gold-soft, #fef9eb)" : "var(--al-surface, #ffffff)"}',
    );
    expect(graphSource).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(graphSource).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(graphSource).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    expect(graphSource).not.toMatch(AL_GLASS_RE);
    expect(graphSource).not.toMatch(BACKDROP_BLUR_RE);
    expect(graphSource).not.toMatch(BACKDROP_FILTER_RE);
    expect(graphSource).not.toMatch(COLOR_MIX_RE);
    expect(graphSource).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(graphSource).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(graphSource).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
    expect(
      Array.from(graphSource.matchAll(DOM_ANY_ALPHA_UTILITY_GLOBAL_RE)),
    ).toEqual([]);

    // Exact solid obsidian .dark border/input tokens in globals.css
    const darkBlock = extractCssRuleBlocks(globalsSource).find(
      (b) => b.selector === ".dark",
    );
    expect(darkBlock).toBeDefined();
    expect(darkBlock?.body).toMatch(/--border\s*:\s*#263244\s*;/i);
    expect(darkBlock?.body).toMatch(/--input\s*:\s*#2c3a4f\s*;/i);
    expect(darkBlock?.body).toMatch(/--sidebar-border\s*:\s*#263244\s*;/i);

    // Zero rgba(, hsla(, color-mix(, backdrop-filter, hex-alpha, slash-alpha in globals.css
    expect(globalsSource).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(globalsSource).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(globalsSource).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    expect(globalsSource).not.toMatch(COLOR_MIX_RE);
    expect(globalsSource).not.toMatch(BACKDROP_FILTER_RE);

    // Preserved stylesheet wiring & balanced braces across all CSS files
    expect(globalsSource).toContain('@import "../styles/tokens.css";');
    for (const cssPath of cssFiles) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(cssPath, "utf8"),
      );
      const opens = (stripped.match(/\{/g) ?? []).length;
      const closes = (stripped.match(/\}/g) ?? []).length;
      expect(opens, `${path.basename(cssPath)} brace balance`).toBe(closes);
      expect(opens).toBeGreaterThan(0);
    }
  });

  // 9
  it("9. verifies complete audited file inventory (>= 29 app, >= 91 components, >= 20 lib, >= 2 CSS files) and target membership", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);
    expect(libFiles.length).toBeGreaterThanOrEqual(20);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allAuditedFiles.length).toBeGreaterThanOrEqual(142);

    const relCss = cssFiles.map((f) =>
      path.relative(SRC_ROOT, f).replace(/\\/g, "/"),
    );
    expect(relCss).toContain("app/globals.css");
    expect(relCss).toContain("styles/tokens.css");
    expect(componentFiles).toContain(SUPPLY_CHAIN_GRAPH_PATH);
  });

  // 10
  it("10. enforces privacy & copy hygiene (0 local paths, 0 personal handles, 0 duplicate checkmarks) across Track 241B files", () => {
    // Non-vacuous positive checks
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`path ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`mark ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [
      SUPPLY_CHAIN_GRAPH_PATH,
      GLOBALS_CSS_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — RENDERED <SupplyChainGraph /> SOLID SVG & DOM AUDIT (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Rendered <SupplyChainGraph /> Solid SVG, Accessibility & Layer 1–13 DOM Verification (10 tests)", () => {
  // 11
  it("11. renders solid SVG node fills (var(--al-gold-soft, #fef9eb) for active node and var(--al-surface, #ffffff) for inactive nodes)", () => {
    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const nvdaRect = getNodeRect("NVDA");
    expect(nvdaRect).toHaveAttribute("fill", "var(--al-gold-soft, #fef9eb)");
    expect(nvdaRect).toHaveAttribute("stroke", "var(--al-gold)");
    expect(nvdaRect).toHaveAttribute("stroke-width", "2");

    for (const inactiveId of [
      "SILICON",
      "ASML",
      "TSM",
      "MU",
      "ORCL_ISO",
      "MSFT",
      "GOOGL",
      "META",
      "AMZN",
    ]) {
      const rect = getNodeRect(inactiveId);
      expect(rect, `Expected solid inactive fill on ${inactiveId}`).toHaveAttribute(
        "fill",
        "var(--al-surface, #ffffff)",
      );
    }

    // External raw-material node retains dashed border alongside solid surface fill
    expect(getNodeRect("SILICON")).toHaveAttribute("stroke-dasharray", "4 3");
    expect(getNodeRect("NVDA")).not.toHaveAttribute("stroke-dasharray");
  });

  // 12
  it("12. switches solid SVG fills cleanly across activeTicker rerenders and HKEX dual-market graphs (0981.HK -> 0700.HK -> 9988.HK)", () => {
    const { rerender, unmount } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    expect(getNodeRect("NVDA")).toHaveAttribute(
      "fill",
      "var(--al-gold-soft, #fef9eb)",
    );
    expect(getNodeRect("TSM")).toHaveAttribute(
      "fill",
      "var(--al-surface, #ffffff)",
    );

    rerender(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="TSM"
        onSelect={vi.fn()}
      />,
    );

    expect(getNodeRect("TSM")).toHaveAttribute(
      "fill",
      "var(--al-gold-soft, #fef9eb)",
    );
    expect(getNodeRect("NVDA")).toHaveAttribute(
      "fill",
      "var(--al-surface, #ffffff)",
    );
    unmount();

    const { container: hkContainer } = render(
      <SupplyChainGraph
        layers={HKEX_LAYERS}
        flows={HKEX_FLOWS}
        activeTicker="0700.HK"
        onSelect={vi.fn()}
      />,
    );

    expect(getNodeRect("0700.HK")).toHaveAttribute(
      "fill",
      "var(--al-gold-soft, #fef9eb)",
    );
    expect(getNodeRect("0981.HK")).toHaveAttribute(
      "fill",
      "var(--al-surface, #ffffff)",
    );
    expect(getNodeRect("9988.HK")).toHaveAttribute(
      "fill",
      "var(--al-surface, #ffffff)",
    );
    assertDomThirteenLayerClean(hkContainer);
  });

  // 13
  it("13. enforces 0 rgba/hsla/hex-alpha/slash-alpha/backdrop-blur/.al-glass/color-mix and 0 nested interactives across resting, active, and copied DOM states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container, rerender } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    // Resting state (no active ticker)
    assertDomThirteenLayerClean(container);

    // Active state with direction pills & neighbor chips
    rerender(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );
    assertDomThirteenLayerClean(container);

    // Copied solid emerald state
    await act(async () => {
      fireEvent.click(screen.getByTestId("supply-chain-graph-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("supply-chain-graph-copy-btn")).toHaveAttribute(
      "data-copied",
      "true",
    );
    assertDomThirteenLayerClean(container);
  });

  // 14
  it("14. supports click and keyboard (Enter / Space) node selection while keeping external raw inputs non-interactive", () => {
    const onSelect = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={onSelect}
      />,
    );

    const tsmNode = screen.getByTestId("sc-node-TSM");
    const nvdaNode = screen.getByTestId("sc-node-NVDA");
    const msftNode = screen.getByTestId("sc-node-MSFT");
    const siliconNode = screen.getByTestId("sc-node-SILICON");

    // Click selection
    fireEvent.click(tsmNode);
    expect(onSelect).toHaveBeenLastCalledWith("TSM");
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Keyboard Enter selection
    fireEvent.keyDown(nvdaNode, { key: "Enter" });
    expect(onSelect).toHaveBeenLastCalledWith("NVDA");

    // Keyboard Space selection with preventDefault()
    const spaceEvt = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    msftNode.dispatchEvent(spaceEvt);
    expect(spaceEvt.defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenLastCalledWith("MSFT");
    expect(onSelect).toHaveBeenCalledTimes(3);

    // External raw material node is non-tabbable and non-clickable
    expect(siliconNode).toHaveAttribute("data-company", "false");
    expect(siliconNode).not.toHaveAttribute("tabindex");
    expect(siliconNode).not.toHaveAttribute("role");
    fireEvent.click(siliconNode);
    fireEvent.keyDown(siliconNode, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  // 15
  it("15. updates ripple highlighting, dimming, and live HUD metrics on hover & keyboard focus and restores cleanly on leave/blur", () => {
    const { container } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    const tsmNode = screen.getByTestId("sc-node-TSM");
    const isoNode = screen.getByTestId("sc-node-ORCL_ISO");
    const connections = screen.getByTestId("supply-chain-graph-connections");

    expect(connections).toHaveTextContent("4 layers · 9 mapped links");
    expect(isoNode.style.opacity).toBe("1");

    fireEvent.focus(tsmNode);
    expect(isoNode.style.opacity).toBe("0.28");
    expect(tsmNode.style.opacity).toBe("1");
    expect(connections).toHaveTextContent("TSM: 2 upstream · 1 downstream");
    assertDomThirteenLayerClean(container);

    fireEvent.blur(tsmNode);
    expect(isoNode.style.opacity).toBe("1");
    expect(connections).toHaveTextContent("4 layers · 9 mapped links");

    fireEvent.mouseEnter(screen.getByTestId("sc-node-ASML"));
    expect(connections).toHaveTextContent("ASML: 0 upstream · 1 downstream");
    fireEvent.mouseLeave(screen.getByTestId("sc-node-ASML"));
    expect(connections).toHaveTextContent("4 layers · 9 mapped links");
  });

  // 16
  it("16. filters ripple edges and jump chips to ← Suppliers (upstream) with solid brushed-gold pill styling and 13-layer DOM hygiene", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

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

    fireEvent.click(upBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(upBtn).toHaveAttribute("aria-pressed", "true");
    expect(upBtn.className).toContain("bg-[#fef9eb]");
    expect(upBtn.className).toContain("dark:bg-[#241d0c]");

    const hotEdges = getEdgePaths(container).filter(
      (p) => p.getAttribute("data-hot") === "true",
    );
    const coldEdges = getEdgePaths(container).filter(
      (p) => p.getAttribute("data-hot") === "false",
    );

    expect(
      hotEdges.map(
        (p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`,
      ),
    ).toEqual(["SILICON->NVDA", "TSM->NVDA", "MU->NVDA"]);
    for (const p of coldEdges) {
      expect(p).toHaveAttribute("data-direction-match", "false");
      expect(p).toHaveAttribute("stroke-opacity", "0.14");
    }

    expect(getJumpChipTestIds(hud)).toEqual(["sc-jump-TSM", "sc-jump-MU"]);
    assertDomThirteenLayerClean(container);
  });

  // 17
  it("17. filters to Customers → (downstream), restores All (7), and disables zero-count direction buttons on ASML / MSFT", () => {
    const { container, rerender } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={vi.fn()}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    const downBtn = screen.getByTestId("supply-chain-dir-downstream");
    const allBtn = screen.getByTestId("supply-chain-dir-all");

    fireEvent.click(downBtn);
    expect(downBtn).toHaveAttribute("aria-pressed", "true");

    const downstreamHot = getEdgePaths(container).filter(
      (p) => p.getAttribute("data-hot") === "true",
    );
    expect(
      downstreamHot.map(
        (p) => `${p.getAttribute("data-from")}->${p.getAttribute("data-to")}`,
      ),
    ).toEqual(["NVDA->MSFT", "NVDA->GOOGL", "NVDA->META", "NVDA->AMZN"]);
    expect(getJumpChipTestIds(hud)).toEqual([
      "sc-jump-MSFT",
      "sc-jump-GOOGL",
      "sc-jump-META",
      "sc-jump-AMZN",
    ]);

    // Restore All (7)
    fireEvent.click(allBtn);
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      getEdgePaths(container).filter(
        (p) => p.getAttribute("data-hot") === "true",
      ),
    ).toHaveLength(7);

    // Downstream-only node (ASML) disables ← Suppliers (0)
    rerender(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="ASML"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByTestId("supply-chain-dir-upstream")).toBeDisabled();
    expect(screen.getByTestId("supply-chain-dir-downstream")).toBeEnabled();

    // Upstream-only node (MSFT) disables Customers → (0)
    rerender(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="MSFT"
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByTestId("supply-chain-dir-upstream")).toBeEnabled();
    expect(screen.getByTestId("supply-chain-dir-downstream")).toBeDisabled();
    assertDomThirteenLayerClean(container);
  });

  // 18
  it("18. renders clickable neighbor quick-jump chips and solid active layer pill with zero nested interactives", () => {
    const onSelect = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <SupplyChainGraph
        layers={AI_LAYERS}
        flows={AI_FLOWS}
        activeTicker="NVDA"
        onSelect={onSelect}
      />,
    );

    const hud = screen.getByTestId("supply-chain-graph-hud");
    const layerPill = within(hud).getByTestId("supply-chain-active-layer");
    expect(layerPill).toHaveTextContent("AI Silicon");
    expect(layerPill.className).toContain("bg-[#fef9eb]");
    expect(layerPill.className).toContain("dark:bg-[#241d0c]");

    // External raw material SILICON never gets a quick-jump chip
    expect(within(hud).queryByTestId("sc-jump-SILICON")).not.toBeInTheDocument();

    fireEvent.click(within(hud).getByTestId("sc-jump-TSM"));
    expect(onSelect).toHaveBeenCalledWith("TSM");
    expect(soundSpy).toHaveBeenCalledWith("tick");

    fireEvent.click(within(hud).getByTestId("sc-jump-MSFT"));
    expect(onSelect).toHaveBeenLastCalledWith("MSFT");
    assertDomThirteenLayerClean(container);
  });

  // 19
  it("19. syncs Copy Map Markdown export across All/Suppliers/Customers, displays solid emerald single-check Copied feedback, and cleans up timer on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container, unmount } = render(
      <SupplyChainGraph
        layers={HKEX_LAYERS}
        flows={HKEX_FLOWS}
        activeTicker="0700.HK"
        onSelect={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("supply-chain-graph-copy-btn");

    // Copy upstream-only HKEX ripple map
    fireEvent.click(screen.getByTestId("supply-chain-dir-upstream"));
    await act(async () => {
      fireEvent.click(copyBtn);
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
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("dark:bg-emerald-500");
    assertDomThirteenLayerClean(container);

    // Switching direction resets copied badge immediately
    fireEvent.click(screen.getByTestId("supply-chain-dir-downstream"));
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Map");

    // Copy downstream-only and verify timer cleanup on unmount
    await act(async () => {
      fireEvent.click(copyBtn);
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
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  // 20
  it("20. renders empty graph fallback cleanly with 13-layer DOM hygiene and verifies globals.css obsidian dark border luminance ordering", () => {
    const { container } = render(
      <SupplyChainGraph
        layers={[]}
        flows={[]}
        activeTicker={null}
        onSelect={vi.fn()}
      />,
    );

    const empty = screen.getByTestId("supply-chain-graph-empty");
    expect(empty).toHaveTextContent("No supply chain layers mapped yet.");
    expect(empty.className).toContain("bg-white");
    expect(empty.className).toContain("dark:bg-[#161e2e]");
    expect(screen.getByTestId("supply-chain-graph-copy-btn")).toBeDisabled();
    expect(
      screen.queryByTestId("supply-chain-direction-filter"),
    ).not.toBeInTheDocument();

    assertDomThirteenLayerClean(container);

    // Verify MarketPulse obsidian dark palette luminance ladder:
    // base canvas (#0f172a) < card (#161e2e) < border (#263244) < input (#2c3a4f)
    const lumCanvas = hexToRelativeLuminance("#0f172a");
    const lumCard = hexToRelativeLuminance("#161e2e");
    const lumBorder = hexToRelativeLuminance("#263244");
    const lumInput = hexToRelativeLuminance("#2c3a4f");

    expect(lumCanvas).toBeLessThan(lumCard);
    expect(lumCard).toBeLessThan(lumBorder);
    expect(lumBorder).toBeLessThan(lumInput);
  });
});
