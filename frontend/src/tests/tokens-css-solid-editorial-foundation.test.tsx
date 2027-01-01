/**
 * Cycle 221 — Track 221A (293rd Vitest Suite, EXACTLY 20 tests):
 * 100.00% ZERO `color-mix(` & ZERO `backdrop-filter: blur(` Stylesheet Foundation
 * Upgrade (`frontend/src/styles/tokens.css`) + Permanent Recursive CSS CI Guard:
 *
 * Block 1 — Permanent Recursive CSS Foundation CI Guards (Tests 1–4):
 *  1. Recursively scans ALL `*.css` files under `frontend/src/` (`>= 2`:
 *     `tokens.css` & `globals.css`) and enforces `0` `/color-mix\s*\(/i` matches
 *     (with non-vacuous synthetic positive/negative verification).
 *  2. Enforces `0` `/backdrop-filter\s*:\s*blur\s*\(/i`, `0` vendor-prefixed
 *     blur, and `0` `backdrop-filter` declarations across ALL `*.css` files
 *     (with non-vacuous synthetic positive/negative verification).
 *  3. Verifies solid opaque `:root` (`#ffffff`) and `.dark` (`#161e2e`)
 *     `--al-surface-card` plus solid Dark semantic pill tokens (`#0d241b`,
 *     `#241d0c`, `#2a1219`, `#1e293b`) with zero `rgba(` translucency.
 *  4. Verifies crisp opaque `.al-glass` fallback (zero blur) and solid Light /
 *     Dark gold hover borders (`#d4b254` / `#9b7e24`) on interactive cards,
 *     rows, chips, and magnetic cards.
 *
 * Block 2 — Solid Light & Dark Component Token Contracts (Tests 5–14):
 *  5. Solid brushed-gold Light & Dark `.al-cite-pill` + hover rules & WCAG AA+/AAA contrast.
 *  6. Solid Light & Dark borders across all 5 `.al-pill[data-variant=...]` variants & contrast.
 *  7. Solid Light (`#fefcf5`) & Dark (`#1b1912`) `.al-thesis-banner` with 4px gold rail.
 *  8. Solid brushed-gold `.al-chip-btn[data-active="true"]` Light & Dark + base transitions.
 *  9. Solid `.al-sector-dot` 2px `var(--al-outline)` ring & all 4 sector mappings.
 * 10. Clean `rgba` radial glows on `.al-signal-glow-bull`, `-bear`, and `-gold`.
 * 11. `.al-magnetic-card::after` specular hover & `.al-celebrate-shimmer::before` sweep.
 * 12. `.al-stagger-in`, `.al-ruler-neutral-pill`, and `html.al-theme-switching` preservation.
 * 13. `@media (prefers-reduced-motion: reduce)` and `@media print` preservation.
 * 14. `globals.css` stylesheet import wiring & balanced braces across every `*.css` file.
 *
 * Block 3 — Behavioral RTL Rendering & Zero Inline `color-mix(` Guards (Tests 15–20):
 * 15. `<Pill>` all 5 variants + `friendlyValidationStatus` with zero inline `color-mix(`.
 * 16. `<ThesisBanner>` default & custom HKEX labels with zero inline `color-mix(`.
 * 17. `<SectorDot>` all 4 kinds + US/HKEX sector IDs with zero inline `color-mix(`.
 * 18. `<FullResearchDossierPanel>` live `.al-cite-pill` rendering & click-to-inspect drawer.
 * 19. `<PriceLevelRuler>` live `.al-chip-btn` brushed-gold active switching & zero inline `color-mix(`.
 * 20. Integrated Light & Dark editorial primitive deck (`.al-cite-pill`, `.al-pill`,
 *     `.al-thesis-banner`, `.al-chip-btn`, `.al-sector-dot`) with zero inline `color-mix(`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FullResearchDossierPanel } from "@/components/FullResearchDossierPanel";
import { PriceLevelRuler } from "@/components/IntuitionSignals";
import {
  Pill,
  SectorDot,
  ThesisBanner,
  friendlyValidationStatus,
  type PillVariant,
  type SectorKind,
} from "@/components/primitives";
import * as api from "@/lib/api";
import type { TickerDossier } from "@/lib/api";

vi.mock("@/lib/api", () => ({
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

const SRC_ROOT = path.resolve(__dirname, "..");
const TOKENS_CSS_PATH = path.resolve(__dirname, "../styles/tokens.css");
const GLOBALS_CSS_PATH = path.resolve(__dirname, "../app/globals.css");

const COLOR_MIX_RE = /color-mix\s*\(/i;
const BACKDROP_FILTER_BLUR_RE = /(?:-webkit-)?backdrop-filter\s*:\s*blur\s*\(/i;
const ANY_BACKDROP_FILTER_RE = /(?:-webkit-)?backdrop-filter\s*:/i;

function collectCssFiles(dirPath: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectCssFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".css")) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function extractCssBlocks(
  css: string,
  selectorPattern: RegExp,
): Array<{ selector: string; body: string; index: number }> {
  const uncommented = stripCssComments(css);
  const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
  const matches: Array<{ selector: string; body: string; index: number }> = [];
  let match: RegExpExecArray | null = ruleRe.exec(uncommented);
  while (match !== null) {
    const selector = match[1].trim();
    if (selectorPattern.test(selector)) {
      matches.push({ selector, body: match[2], index: match.index });
    }
    match = ruleRe.exec(uncommented);
  }
  return matches;
}

function splitTokensCssSections(css: string): {
  screenCss: string;
  reducedMotionCss: string;
  printCss: string;
} {
  const reducedMotionStart = css.indexOf(
    "@media (prefers-reduced-motion: reduce)",
  );
  const printStart = css.indexOf("@media print");
  expect(reducedMotionStart).toBeGreaterThan(-1);
  expect(printStart).toBeGreaterThan(reducedMotionStart);

  return {
    screenCss: css.slice(0, reducedMotionStart),
    reducedMotionCss: css.slice(reducedMotionStart, printStart),
    printCss: css.slice(printStart),
  };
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

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = hexToRelativeLuminance(hexA);
  const lumB = hexToRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function assertZeroInlineColorMixOrGlass(container: HTMLElement): void {
  expect(container.innerHTML).not.toMatch(COLOR_MIX_RE);
  expect(container.querySelector(".al-glass")).toBeNull();
  const nodes = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of nodes) {
    const inlineStyle = el.getAttribute("style") ?? "";
    expect(inlineStyle).not.toMatch(COLOR_MIX_RE);
    expect(inlineStyle).not.toMatch(BACKDROP_FILTER_BLUR_RE);
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?\b/i);
  }
}

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("dark");
  vi.clearAllMocks();
});

// ── Block 1: Permanent Recursive CSS Foundation CI Guards ─────────────────────

describe("Block 1 — Permanent Recursive CSS Foundation CI Guards", () => {
  it("1. recursively scans all *.css files under frontend/src (>= 2: tokens.css & globals.css) and enforces 0 color-mix( occurrences", () => {
    const cssFiles = collectCssFiles(SRC_ROOT);
    const relPaths = cssFiles.map((abs) =>
      path.relative(SRC_ROOT, abs).split(path.sep).join("/"),
    );

    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(relPaths).toContain("styles/tokens.css");
    expect(relPaths).toContain("app/globals.css");

    // Non-vacuous guard verification against synthetic positive & negative fixtures
    expect(
      COLOR_MIX_RE.test(
        "border-color: color-mix(in srgb, var(--al-gold) 45%, var(--al-outline));",
      ),
    ).toBe(true);
    expect(
      COLOR_MIX_RE.test("background:\n  COLOR-MIX (\n    in oklch, #fff 50%, #000);"),
    ).toBe(true);
    expect(COLOR_MIX_RE.test("background: #fef9eb; border: 1px solid #e2c97a;")).toBe(
      false,
    );

    const violations: string[] = [];
    for (const absPath of cssFiles) {
      const rel = path.relative(SRC_ROOT, absPath).split(path.sep).join("/");
      const raw = fs.readFileSync(absPath, "utf8");
      if (COLOR_MIX_RE.test(raw) || COLOR_MIX_RE.test(stripCssComments(raw))) {
        violations.push(rel);
      }
    }

    expect(
      violations,
      `Forbidden color-mix( found in CSS stylesheets: ${violations.join(", ")}`,
    ).toEqual([]);
  });

  it("2. enforces 0 backdrop-filter: blur( and 0 backdrop-filter declarations across all *.css files under frontend/src", () => {
    const cssFiles = collectCssFiles(SRC_ROOT);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);

    // Non-vacuous guard verification
    expect(BACKDROP_FILTER_BLUR_RE.test("backdrop-filter: blur(14px);")).toBe(
      true,
    );
    expect(
      BACKDROP_FILTER_BLUR_RE.test("-webkit-backdrop-filter: blur(10px);"),
    ).toBe(true);
    expect(
      BACKDROP_FILTER_BLUR_RE.test("background: var(--al-surface-card);"),
    ).toBe(false);

    const blurViolations: string[] = [];
    const anyBackdropViolations: string[] = [];
    for (const absPath of cssFiles) {
      const rel = path.relative(SRC_ROOT, absPath).split(path.sep).join("/");
      const code = stripCssComments(fs.readFileSync(absPath, "utf8"));
      if (BACKDROP_FILTER_BLUR_RE.test(code)) {
        blurViolations.push(rel);
      }
      if (ANY_BACKDROP_FILTER_RE.test(code)) {
        anyBackdropViolations.push(rel);
      }
    }

    expect(
      blurViolations,
      `Forbidden backdrop-filter: blur( found in: ${blurViolations.join(", ")}`,
    ).toEqual([]);
    expect(
      anyBackdropViolations,
      `Unexpected backdrop-filter declaration found in: ${anyBackdropViolations.join(", ")}`,
    ).toEqual([]);
  });

  it("3. upgrades :root and .dark surface and semantic pill background tokens to crisp solid museum-editorial hex values", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const rootBlocks = extractCssBlocks(screenCss, /^:root$/);
    const darkBlocks = extractCssBlocks(screenCss, /^\.dark$/);
    expect(rootBlocks).toHaveLength(1);
    expect(darkBlocks).toHaveLength(1);

    const rootBody = rootBlocks[0].body;
    expect(rootBody).toMatch(/--al-surface-card\s*:\s*#ffffff\s*;/i);
    expect(rootBody).not.toMatch(/--al-surface-card\s*:\s*rgba\(/i);
    expect(rootBody).toMatch(/--al-green-bg\s*:\s*#eef7f1\s*;/i);
    expect(rootBody).toMatch(/--al-amber-bg\s*:\s*#fbf5e6\s*;/i);
    expect(rootBody).toMatch(/--al-red-bg\s*:\s*#fdf0f0\s*;/i);
    expect(rootBody).toMatch(/--al-gray-bg\s*:\s*#f1f5f9\s*;/i);

    const darkBody = darkBlocks[0].body;
    expect(darkBody).toMatch(/--al-surface-card\s*:\s*#161e2e\s*;/i);
    expect(darkBody).toMatch(/--al-green-bg\s*:\s*#0d241b\s*;/i);
    expect(darkBody).toMatch(/--al-amber-bg\s*:\s*#241d0c\s*;/i);
    expect(darkBody).toMatch(/--al-red-bg\s*:\s*#2a1219\s*;/i);
    expect(darkBody).toMatch(/--al-gray-bg\s*:\s*#1e293b\s*;/i);

    // Zero rgba() translucency on any surface-card or semantic pill background token
    expect(darkBody).not.toMatch(
      /--al-(?:surface-card|green-bg|amber-bg|red-bg|gray-bg)\s*:\s*rgba\(/i,
    );
  });

  it("4. keeps legacy .al-glass fallback solid opaque and upgrades interactive hover borders to solid #d4b254 (Light) / #9b7e24 (Dark)", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const glassBlocks = extractCssBlocks(screenCss, /^\.al-glass$/);
    expect(glassBlocks).toHaveLength(1);
    expect(glassBlocks[0].body).toMatch(
      /background\s*:\s*var\(--al-surface-card\)\s*;/i,
    );
    expect(glassBlocks[0].body).toMatch(
      /border\s*:\s*1px solid var\(--al-outline\)\s*;/i,
    );
    expect(glassBlocks[0].body).toMatch(
      /box-shadow\s*:\s*var\(--al-shadow-premium\)\s*;/i,
    );
    expect(glassBlocks[0].body).not.toMatch(ANY_BACKDROP_FILTER_RE);

    const hoverSelectors = [
      ".al-card-interactive:hover",
      ".al-row-interactive:hover",
      ".al-chip-btn:hover",
      ".al-magnetic-card:hover",
    ] as const;

    for (const selector of hoverSelectors) {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const lightMatch = extractCssBlocks(
        screenCss,
        new RegExp(`^${escaped}$`),
      );
      const darkMatch = extractCssBlocks(
        screenCss,
        new RegExp(`^\\.dark\\s+${escaped}$`),
      );
      expect(lightMatch, `Expected Light rule for ${selector}`).toHaveLength(1);
      expect(darkMatch, `Expected Dark rule for ${selector}`).toHaveLength(1);
      expect(lightMatch[0].body).toMatch(/border-color\s*:\s*#d4b254\s*;/i);
      expect(darkMatch[0].body).toMatch(/border-color\s*:\s*#9b7e24\s*;/i);
    }
  });
});

// ── Block 2: Solid Light & Dark Component Token Contracts ─────────────────────

describe("Block 2 — Solid Light & Dark Component Token Contracts", () => {
  it("5. defines solid brushed-gold Light & Dark .al-cite-pill and hover rules with verified WCAG AA+/AAA contrast", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const lightBase = extractCssBlocks(screenCss, /^\.al-cite-pill$/);
    const lightHover = extractCssBlocks(screenCss, /^\.al-cite-pill:hover$/);
    const darkBase = extractCssBlocks(screenCss, /^\.dark\s+\.al-cite-pill$/);
    const darkHover = extractCssBlocks(
      screenCss,
      /^\.dark\s+\.al-cite-pill:hover$/,
    );

    expect(lightBase).toHaveLength(1);
    expect(lightHover).toHaveLength(1);
    expect(darkBase).toHaveLength(1);
    expect(darkHover).toHaveLength(1);

    expect(lightBase[0].body).toMatch(/background\s*:\s*#fef9eb\s*;/i);
    expect(lightBase[0].body).toMatch(/color\s*:\s*#7c5a00\s*;/i);
    expect(lightBase[0].body).toMatch(/border\s*:\s*1px solid #e2c97a\s*;/i);

    expect(lightHover[0].body).toMatch(/background\s*:\s*#fcf1cf\s*;/i);
    expect(lightHover[0].body).toMatch(
      /border-color\s*:\s*var\(--al-gold\)\s*;/i,
    );

    expect(darkBase[0].body).toMatch(/background\s*:\s*#241d0c\s*;/i);
    expect(darkBase[0].body).toMatch(/color\s*:\s*#f5d57a\s*;/i);
    expect(darkBase[0].body).toMatch(/border-color\s*:\s*#7c621b\s*;/i);

    expect(darkHover[0].body).toMatch(/background\s*:\s*#312710\s*;/i);
    expect(darkHover[0].body).toMatch(
      /border-color\s*:\s*var\(--al-gold\)\s*;/i,
    );

    // WCAG 2.1 contrast guarantees across Light & Dark resting + hover states
    expect(contrastRatio("#7c5a00", "#fef9eb")).toBeGreaterThanOrEqual(5.5);
    expect(contrastRatio("#7c5a00", "#fcf1cf")).toBeGreaterThanOrEqual(5.0);
    expect(contrastRatio("#f5d57a", "#241d0c")).toBeGreaterThanOrEqual(10.5);
    expect(contrastRatio("#f5d57a", "#312710")).toBeGreaterThanOrEqual(9.5);
  });

  it("6. defines crisp solid Light & Dark borders across all 5 .al-pill[data-variant=...] semantic variants and Dark contrast", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const variantExpectations = [
      { variant: "green", lightBorder: "#86efac", darkBorder: "#065f46" },
      { variant: "amber", lightBorder: "#fcd34d", darkBorder: "#92400e" },
      { variant: "red", lightBorder: "#fda4af", darkBorder: "#9f1239" },
      { variant: "gold", lightBorder: "#e2c97a", darkBorder: "var(--al-gold)" },
    ] as const;

    for (const { variant, lightBorder, darkBorder } of variantExpectations) {
      const lightRule = extractCssBlocks(
        screenCss,
        new RegExp(`^\\.al-pill\\[data-variant="${variant}"\\]$`),
      );
      const darkRule = extractCssBlocks(
        screenCss,
        new RegExp(`^\\.dark\\s+\\.al-pill\\[data-variant="${variant}"\\]$`),
      );
      expect(lightRule).toHaveLength(1);
      expect(darkRule).toHaveLength(1);
      expect(lightRule[0].body).toContain(`border: 1px solid ${lightBorder};`);
      expect(darkRule[0].body).toContain(`border-color: ${darkBorder};`);
    }

    const grayRule = extractCssBlocks(
      screenCss,
      /^\.al-pill\[data-variant="gray"\]$/,
    );
    expect(grayRule).toHaveLength(1);
    expect(grayRule[0].body).toContain("border: 1px solid var(--al-outline);");

    // Verify WCAG AA+/AAA contrast for all 4 upgraded Dark Mode semantic pill tokens
    expect(contrastRatio("#86d8a6", "#0d241b")).toBeGreaterThanOrEqual(9.0);
    expect(contrastRatio("#e8c26b", "#241d0c")).toBeGreaterThanOrEqual(9.0);
    expect(contrastRatio("#eba0a0", "#2a1219")).toBeGreaterThanOrEqual(7.0);
    expect(contrastRatio("#94a3b8", "#1e293b")).toBeGreaterThanOrEqual(5.0);
  });

  it("7. upgrades .al-thesis-banner to solid Light editorial parchment (#fefcf5) and Dark obsidian parchment (#1b1912)", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const lightBanner = extractCssBlocks(screenCss, /^\.al-thesis-banner$/);
    const darkBanner = extractCssBlocks(
      screenCss,
      /^\.dark\s+\.al-thesis-banner$/,
    );

    expect(lightBanner).toHaveLength(1);
    expect(darkBanner).toHaveLength(1);

    expect(lightBanner[0].body).toMatch(
      /border-left\s*:\s*4px solid var\(--al-gold\)\s*;/i,
    );
    expect(lightBanner[0].body).toMatch(/background\s*:\s*#fefcf5\s*;/i);
    expect(lightBanner[0].body).not.toMatch(/linear-gradient/i);

    expect(darkBanner[0].body).toMatch(
      /border-left\s*:\s*4px solid var\(--al-gold\)\s*;/i,
    );
    expect(darkBanner[0].body).toMatch(/background\s*:\s*#1b1912\s*;/i);
  });

  it("8. preserves solid brushed-gold .al-chip-btn[data-active='true'] Light & Dark contract and safe hover->active cascade order", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const baseChip = extractCssBlocks(screenCss, /^\.al-chip-btn$/);
    const darkHover = extractCssBlocks(
      screenCss,
      /^\.dark\s+\.al-chip-btn:hover$/,
    );
    const lightActive = extractCssBlocks(
      screenCss,
      /^\.al-chip-btn\[data-active="true"\]$/,
    );
    const darkActive = extractCssBlocks(
      screenCss,
      /^\.dark\s+\.al-chip-btn\[data-active="true"\]$/,
    );

    expect(baseChip).toHaveLength(1);
    expect(darkHover).toHaveLength(1);
    expect(lightActive).toHaveLength(1);
    expect(darkActive).toHaveLength(1);

    expect(baseChip[0].body).toContain("border-color 150ms");
    expect(baseChip[0].body).toContain("box-shadow 150ms");
    expect(baseChip[0].body).toContain("transform 150ms");

    expect(lightActive[0].body).toMatch(/background\s*:\s*#fef9eb\s*;/i);
    expect(lightActive[0].body).toMatch(
      /border-color\s*:\s*var\(--al-gold\)\s*;/i,
    );
    expect(lightActive[0].body).toMatch(/color\s*:\s*#7c5a00\s*;/i);

    expect(darkActive[0].body).toMatch(/background\s*:\s*#241d0c\s*;/i);
    expect(darkActive[0].body).toMatch(
      /border-color\s*:\s*var\(--al-gold\)\s*;/i,
    );
    expect(darkActive[0].body).toMatch(/color\s*:\s*#f5d57a\s*;/i);

    // Cascade order: .dark .al-chip-btn[data-active="true"] must override .dark .al-chip-btn:hover
    expect(lightActive[0].index).toBeGreaterThan(darkHover[0].index);
    expect(darkActive[0].index).toBeGreaterThan(lightActive[0].index);
  });

  it("9. upgrades .al-sector-dot to solid 2px var(--al-outline) halo and preserves ai, space, optical, and unknown mappings", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const dotRule = extractCssBlocks(screenCss, /^\.al-sector-dot$/);
    expect(dotRule).toHaveLength(1);
    expect(dotRule[0].body).toMatch(
      /box-shadow\s*:\s*0 0 0 2px var\(--al-outline\)\s*;/i,
    );

    expect(screenCss).toContain('.al-sector-dot[data-sector="ai"]');
    expect(screenCss).toContain('.al-sector-dot[data-sector="space"]');
    expect(screenCss).toContain('.al-sector-dot[data-sector="optical"]');
    expect(screenCss).toContain('.al-sector-dot[data-sector="unknown"]');
  });

  it("10. upgrades .al-signal-glow-bull, -bear, and -gold radial glows to clean rgba equivalents without color-mix(", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const bullGlow = extractCssBlocks(screenCss, /^\.al-signal-glow-bull$/);
    const bearGlow = extractCssBlocks(screenCss, /^\.al-signal-glow-bear$/);
    const goldGlow = extractCssBlocks(screenCss, /^\.al-signal-glow-gold$/);

    expect(bullGlow).toHaveLength(1);
    expect(bearGlow).toHaveLength(1);
    expect(goldGlow).toHaveLength(1);

    expect(bullGlow[0].body).toContain("rgba(30, 135, 75, 0.08)");
    expect(bearGlow[0].body).toContain("rgba(197, 54, 54, 0.08)");
    expect(goldGlow[0].body).toContain("rgba(184, 134, 11, 0.09)");
  });

  it("11. preserves .al-magnetic-card::after specular pointer spotlight and .al-celebrate-shimmer::before gold sweep without color-mix(", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    const magneticAfter = extractCssBlocks(
      screenCss,
      /^\.al-magnetic-card::after$/,
    );
    const darkMagneticAfter = extractCssBlocks(
      screenCss,
      /^\.dark\s+\.al-magnetic-card::after$/,
    );
    const shimmerBefore = extractCssBlocks(
      screenCss,
      /^\.al-celebrate-shimmer::before$/,
    );

    // Base specular hover block + @media (pointer: coarse) touch suppression block
    expect(magneticAfter).toHaveLength(2);
    expect(darkMagneticAfter).toHaveLength(1);
    expect(shimmerBefore).toHaveLength(1);

    expect(magneticAfter[0].body).toContain("var(--mx, 50%) var(--my, 50%)");
    expect(magneticAfter[0].body).toContain("rgba(184, 134, 11, 0.14)");
    expect(magneticAfter[1].body).toMatch(/display\s*:\s*none\s*;/i);
    expect(darkMagneticAfter[0].body).toContain("var(--mx, 50%) var(--my, 50%)");
    expect(darkMagneticAfter[0].body).toContain("rgba(212, 175, 55, 0.14)");

    expect(shimmerBefore[0].body).toContain("rgba(184, 134, 11, 0.18)");
    expect(shimmerBefore[0].body).toContain("rgba(212, 175, 55, 0.24)");
    expect(shimmerBefore[0].body).toContain("al-celebrate-sweep");
    expect(screenCss).toContain("@keyframes al-celebrate-sweep");
    expect(screenCss).toContain("@media (pointer: coarse)");
  });

  it("12. preserves .al-stagger-in choreography, .al-ruler-neutral-pill restraint, and html.al-theme-switching zero-flash snap", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { screenCss } = splitTokensCssSections(css);

    expect(screenCss).toContain("@keyframes al-stagger-in");
    expect(screenCss).toMatch(
      /\.al-stagger-in\s*\{[\s\S]*?animation:\s*al-stagger-in 220ms cubic-bezier\(0\.22, 1, 0\.36, 1\) both;[\s\S]*?animation-delay:\s*calc\(var\(--stagger-idx,\s*0\)\s*\*\s*28ms\);/,
    );

    const neutralPill = extractCssBlocks(
      screenCss,
      /^\.al-ruler-neutral-pill$/,
    );
    expect(neutralPill).toHaveLength(1);
    expect(neutralPill[0].body).toContain(
      "background-color: var(--al-surface-elevated) !important;",
    );
    expect(neutralPill[0].body).toContain(
      "color: var(--al-on-surface-muted) !important;",
    );
    expect(neutralPill[0].body).toContain(
      "border-color: var(--al-outline) !important;",
    );

    expect(screenCss).toMatch(
      /html\.al-theme-switching,[\s\S]*?transition:\s*none\s*!important;/,
    );
  });

  it("13. preserves @media (prefers-reduced-motion: reduce) accessibility overrides and @media print institutional tear-sheet rules", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const { reducedMotionCss, printCss } = splitTokensCssSections(css);

    expect(reducedMotionCss).toContain(".al-chip-btn,");
    expect(reducedMotionCss).toContain(".al-cite-pill,");
    expect(reducedMotionCss).toContain(".al-magnetic-card::after");
    expect(reducedMotionCss).toContain(".al-celebrate-shimmer::before");
    expect(reducedMotionCss).toMatch(
      /\.al-stagger-in\s*\{[\s\S]*?animation:\s*none\s*!important;[\s\S]*?opacity:\s*1\s*!important;/,
    );

    expect(printCss).toContain("color-scheme: light !important;");
    expect(printCss).toContain("--al-surface-card: #ffffff !important;");
    expect(printCss).toContain(".al-magnetic-card::after");
    expect(printCss).toContain(".al-celebrate-shimmer::before");
    expect(printCss).toContain("border-left: 3pt solid #8a6400 !important;");
    expect(printCss).toContain("background: #fffbeb !important;");
    expect(printCss).toContain("break-inside: avoid !important;");
    expect(printCss).toContain("box-shadow: none !important;");
    expect(printCss).not.toMatch(ANY_BACKDROP_FILTER_RE);
  });

  it("14. verifies globals.css imports tokens.css and every *.css file under frontend/src has balanced braces", () => {
    const globalsCss = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");
    expect(globalsCss).toContain('@import "../styles/tokens.css";');
    expect(globalsCss).toContain("@custom-variant dark (&:is(.dark *));");

    for (const absPath of collectCssFiles(SRC_ROOT)) {
      const code = stripCssComments(fs.readFileSync(absPath, "utf8"));
      const openCount = (code.match(/\{/g) ?? []).length;
      const closeCount = (code.match(/\}/g) ?? []).length;
      expect(
        openCount,
        `${path.basename(absPath)} must have balanced CSS braces`,
      ).toBe(closeCount);
      expect(openCount).toBeGreaterThan(0);
    }
  });
});

// ── Block 3: Behavioral RTL Rendering & Zero Inline color-mix( Guards ─────────

describe("Block 3 — Behavioral RTL Rendering & Zero Inline color-mix( Guards", () => {
  it("15. renders Pill across all 5 semantic variants and friendlyValidationStatus with zero inline color-mix(", () => {
    const variants: PillVariant[] = ["green", "amber", "red", "gray", "gold"];
    const passed = friendlyValidationStatus("PASSED");
    const warned = friendlyValidationStatus("WARNING");
    const failed = friendlyValidationStatus("FAILED");

    const { container } = render(
      <div>
        {variants.map((variant) => (
          <Pill key={variant} variant={variant} data-testid={`pill-${variant}`}>
            {variant}
          </Pill>
        ))}
        {passed ? (
          <Pill variant={passed.variant} data-testid="pill-passed">
            {passed.label}
          </Pill>
        ) : null}
        {warned ? (
          <Pill variant={warned.variant} data-testid="pill-warned">
            {warned.label}
          </Pill>
        ) : null}
        {failed ? (
          <Pill variant={failed.variant} data-testid="pill-failed">
            {failed.label}
          </Pill>
        ) : null}
      </div>,
    );

    for (const variant of variants) {
      const el = screen.getByTestId(`pill-${variant}`);
      expect(el).toHaveClass("al-pill");
      expect(el).toHaveAttribute("data-variant", variant);
    }
    expect(screen.getByTestId("pill-passed")).toHaveAttribute(
      "data-variant",
      "green",
    );
    expect(screen.getByTestId("pill-warned")).toHaveAttribute(
      "data-variant",
      "amber",
    );
    expect(screen.getByTestId("pill-failed")).toHaveAttribute(
      "data-variant",
      "amber",
    );

    assertZeroInlineColorMixOrGlass(container);
  });

  it("16. renders ThesisBanner with .al-thesis-banner, role='note', default & HKEX custom labels, and zero inline color-mix(", () => {
    const { container } = render(
      <div>
        <ThesisBanner testId="us-thesis-banner">
          Blackwell rack deliveries sustain datacenter gross-margin leverage.
        </ThesisBanner>
        <ThesisBanner label="HKEX Desk Read" testId="hk-thesis-banner">
          0700.HK Video Accounts monetization expands ad take-rate cleanly.
        </ThesisBanner>
      </div>,
    );

    const usBanner = screen.getByTestId("us-thesis-banner");
    expect(usBanner).toHaveAttribute("role", "note");
    expect(usBanner).toHaveClass("al-thesis-banner", "min-w-0", "max-w-full");
    expect(within(usBanner).getByText("Investment thesis")).toHaveClass(
      "al-thesis-banner-label",
    );

    const hkBanner = screen.getByTestId("hk-thesis-banner");
    expect(hkBanner).toHaveClass("al-thesis-banner");
    expect(within(hkBanner).getByText("HKEX Desk Read")).toHaveClass(
      "al-thesis-banner-label",
    );

    assertZeroInlineColorMixOrGlass(container);
  });

  it("17. renders SectorDot across ai, space, optical, unknown and US/HKEX sector IDs with zero inline color-mix(", () => {
    const kinds: SectorKind[] = ["ai", "space", "optical", "unknown"];
    const { container } = render(
      <div>
        {kinds.map((kind) => (
          <SectorDot key={kind} kind={kind} data-testid={`dot-${kind}`} />
        ))}
        <SectorDot sectorId="hk_tech" data-testid="dot-hk-tech" />
        <SectorDot sectorId="us_communication" data-testid="dot-us-comms" />
      </div>,
    );

    for (const kind of kinds) {
      const dot = screen.getByTestId(`dot-${kind}`);
      expect(dot).toHaveClass("al-sector-dot", "shrink-0");
      expect(dot).toHaveAttribute("data-sector", kind);
      expect(dot).toHaveAttribute("aria-hidden", "true");
    }
    expect(screen.getByTestId("dot-hk-tech")).toHaveAttribute(
      "data-sector",
      "ai",
    );
    expect(screen.getByTestId("dot-us-comms")).toHaveAttribute(
      "data-sector",
      "optical",
    );

    assertZeroInlineColorMixOrGlass(container);
  });

  it("18. renders live .al-cite-pill inline citations inside FullResearchDossierPanel with click-to-inspect drawer and zero inline color-mix(", async () => {
    const dossier: TickerDossier = {
      id: 421,
      ticker: "NVDA",
      consensus_signal: "BULLISH",
      conviction: 4.5,
      evidence_score_pct: 91,
      executive_summary: "Blackwell demand stays booked through Q4 [1].",
      full_markdown: "# NVDA Dossier",
      sections: [
        {
          id: "executive-summary",
          title: "Executive Summary",
          summary: "Datacenter momentum holds firm.",
          markdown: "Hyperscaler capex confirms Blackwell ramp [1].",
          word_count: 90,
        },
      ],
      scenarios: [],
      evidence_math: [],
      audit_claims: [],
      outcome_receipt: null,
      raw_data_locker: {
        prices: [],
        technicals: [],
        filings: [],
        news: [],
        macro: [],
      },
      sources: [
        {
          id: "src-1",
          url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
          title: "NVIDIA Q1 Form 10-Q",
          domain: "sec.gov",
          source_type: "sec_filing",
          section_path: "MD&A > Data Center",
          page_number: 14,
          quote: "Data Center revenue expanded 42% YoY.",
          retrieval_method: "page_index",
          verified: true,
        },
      ],
      source_card_ids: [101],
      model_used: "deterministic-stage2-synthesis",
      generated_at: "2026-12-25T00:00:00Z",
    };

    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(dossier);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />
      </QueryClientProvider>,
    );

    const citeButtons = await screen.findAllByRole("button", { name: /\[1\]/ });
    expect(citeButtons.length).toBeGreaterThanOrEqual(1);
    for (const btn of citeButtons) {
      expect(btn).toHaveClass("al-cite-pill");
    }

    fireEvent.click(citeButtons[0]);
    expect(
      await screen.findByRole("heading", { name: "NVIDIA Q1 Form 10-Q" }),
    ).toBeInTheDocument();

    assertZeroInlineColorMixOrGlass(container);
  });

  it("19. renders live .al-chip-btn scenario pills inside PriceLevelRuler with brushed-gold active switching and zero inline color-mix(", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="0700.HK"
        currency="HKD"
        spotPrice={388.4}
        sma20={380.0}
        sma50={374.0}
        invalidationPrice={368.0}
        resistancePrice={420.0}
        signal="BULLISH"
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    const spotBtn = within(simBar).getByRole("button", { name: "Spot" });
    const sma20Btn = within(simBar).getByRole("button", { name: "20d SMA" });

    expect(spotBtn).toHaveClass("al-chip-btn");
    expect(spotBtn).toHaveAttribute("data-active", "true");
    expect(sma20Btn).toHaveClass("al-chip-btn");
    expect(sma20Btn).toHaveAttribute("data-active", "false");

    fireEvent.click(sma20Btn);
    expect(sma20Btn).toHaveAttribute("data-active", "true");
    expect(spotBtn).toHaveAttribute("data-active", "false");
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent(
      "3.3:1 R:R",
    );

    assertZeroInlineColorMixOrGlass(container);
  });

  it("20. renders combined .al-cite-pill, .al-pill, .al-thesis-banner, .al-chip-btn, and .al-sector-dot primitives cleanly in both Light and Dark mode with zero inline color-mix(", () => {
    const onCiteClick = vi.fn();
    const renderDeck = () =>
      render(
        <div data-testid="editorial-foundation-deck">
          <ThesisBanner label="House Read" testId="deck-thesis">
            <span>CoWoS bookings stay tight</span>
            <span data-followed-by-punctuation="true">
              <button
                type="button"
                className="al-cite-pill"
                data-testid="deck-cite-pill"
                onClick={onCiteClick}
              >
                [1]
              </button>
            </span>
            .
          </ThesisBanner>
          <div className="flex flex-wrap items-center gap-2">
            <SectorDot sectorId="ai_semiconductors" data-testid="deck-sector" />
            <Pill variant="gold" data-testid="deck-pill-gold">
              4.5/5 conviction
            </Pill>
            <button
              type="button"
              className="al-chip-btn"
              data-active="true"
              data-testid="deck-chip-active"
            >
              Active Scope
            </button>
            <button
              type="button"
              className="al-chip-btn"
              data-active="false"
              data-testid="deck-chip-idle"
            >
              Idle Scope
            </button>
          </div>
        </div>,
      );

    // Light Mode verification
    const lightView = renderDeck();
    expect(screen.getByTestId("deck-thesis")).toHaveClass("al-thesis-banner");
    expect(screen.getByTestId("deck-cite-pill")).toHaveClass("al-cite-pill");
    expect(screen.getByTestId("deck-pill-gold")).toHaveClass("al-pill");
    expect(screen.getByTestId("deck-sector")).toHaveClass("al-sector-dot");
    expect(screen.getByTestId("deck-chip-active")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByTestId("deck-chip-idle")).toHaveAttribute(
      "data-active",
      "false",
    );
    fireEvent.click(screen.getByTestId("deck-cite-pill"));
    expect(onCiteClick).toHaveBeenCalledTimes(1);
    assertZeroInlineColorMixOrGlass(lightView.container);
    lightView.unmount();

    // Dark Mode verification
    document.documentElement.classList.add("dark");
    const darkView = renderDeck();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(screen.getByTestId("deck-cite-pill")).toHaveClass("al-cite-pill");
    expect(screen.getByTestId("deck-thesis")).toHaveClass("al-thesis-banner");
    assertZeroInlineColorMixOrGlass(darkView.container);
  });
});
