/**
 * Cycle 211 — Track 211C (`267th` Vitest Suite, 20 focused tests):
 * Global `.al-chip-btn[data-active="true"]` Museum-Editorial Solid Brushed-Gold
 * Upgrade (`tokens.css`) + `PriceLevelRuler` Entry Scenario & R:R Simulator Polish:
 * - Static CSS contract guards on `frontend/src/styles/tokens.css`:
 *   - Light Mode `.al-chip-btn[data-active="true"]` uses solid `#fef9eb` bg,
 *     `var(--al-gold)` border, `#7c5a00` text, `box-shadow: none`, and zero
 *     legacy `linear-gradient` mustard clash
 *   - Dark Mode `.dark .al-chip-btn[data-active="true"]` uses solid `#241d0c` bg,
 *     `var(--al-gold)` border, `#f5d57a` text, `box-shadow: none`, and zero
 *     `linear-gradient`
 *   - Cascade order safety, WCAG 2.1 contrast ratio verification, base chip
 *     transitions, `@media (prefers-reduced-motion: reduce)` & `@media print`
 *     integrity
 * - Static source hygiene & brushed-gold contract on `IntuitionSignals.tsx`
 * - Behavioral RTL tests on `PriceLevelRuler` Entry Scenario & R:R Simulator:
 *   - `Spot` / `20d SMA` / `50d SMA` / `Custom` switching & exclusive brushed-gold
 *     active styling
 *   - Concise baseline helper copy (spot valid + outside-band fallback)
 *   - Live R:R recalculation across Asymmetric / Balanced / Tight tiers +
 *     `Below stop` / `Above target` / empty-blur / negative-clamp boundary guards
 *   - HKEX (`0700.HK` / `HKD`) currency formatting, Support fallback stop anchor,
 *     seed reset on ticker change, mobile-safe wrapping, zero nested interactives,
 *     and zero glass/blur/translucent DOM classes
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { PriceLevelRuler } from "@/components/IntuitionSignals";

const TOKENS_CSS_PATH = path.resolve(__dirname, "../styles/tokens.css");
const INTUITION_SIGNALS_PATH = path.resolve(
  __dirname,
  "../components/IntuitionSignals.tsx",
);

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "shadow-none",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DARK_TRANSLUCENT_SEMANTIC_RE =
  /\bdark:bg-(?:emerald|rose|red|amber|green)-950\/\d+\b/;
const SEMANTIC_ALPHA_FILL_RE =
  /\b(?:bg|border|ring)-[^\s"'`]+\/(?:10|15|20)\b/;
const LEGACY_LEGEND_TRANSLUCENT_RE =
  /bg-\[var\(--al-(?:gold-container|surface-elevated)\)\]\/\d+/;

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

function extractCssBlocks(
  css: string,
  selectorPattern: RegExp,
): Array<{ selector: string; body: string; index: number }> {
  const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
  const matches: Array<{ selector: string; body: string; index: number }> = [];
  let match: RegExpExecArray | null = ruleRe.exec(css);
  while (match !== null) {
    const selector = match[1].trim();
    if (selectorPattern.test(selector)) {
      matches.push({ selector, body: match[2], index: match.index });
    }
    match = ruleRe.exec(css);
  }
  return matches;
}

function assertActiveBrushedGold(button: HTMLElement) {
  expect(button).toHaveAttribute("aria-pressed", "true");
  expect(button).toHaveAttribute("data-active", "true");
  expect(button.className).toContain("al-chip-btn");
  for (const token of GOLD_ACTIVE_CLASSES) {
    expect(button.className).toContain(token);
  }
}

function assertInactiveNeutral(button: HTMLElement) {
  expect(button).toHaveAttribute("aria-pressed", "false");
  expect(button).toHaveAttribute("data-active", "false");
  expect(button.className).toContain("al-chip-btn");
  expect(button.className).toContain("border-[var(--al-outline)]");
  expect(button.className).toContain("bg-[var(--al-surface-elevated)]");
  expect(button.className).not.toContain("bg-[#fef9eb]");
  expect(button.className).not.toContain("dark:bg-[#241d0c]");
}

afterEach(() => {
  cleanup();
});

// ── 1. Static CSS Contract Guards on tokens.css & IntuitionSignals.tsx ────────

describe("tokens.css .al-chip-btn[data-active='true'] solid brushed-gold contract", () => {
  it("1. upgrades Light Mode .al-chip-btn[data-active='true'] to solid #fef9eb / #7c5a00 with var(--al-gold) border and no linear-gradient", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const lightBlocks = extractCssBlocks(
      css,
      /^\.al-chip-btn\[data-active="true"\]$/,
    );

    expect(lightBlocks).toHaveLength(1);
    const body = lightBlocks[0].body;
    expect(body).toMatch(/background\s*:\s*#fef9eb\s*;/i);
    expect(body).toMatch(/border-color\s*:\s*var\(--al-gold\)\s*;/i);
    expect(body).toMatch(/color\s*:\s*#7c5a00\s*;/i);
    expect(body).toMatch(/box-shadow\s*:\s*none\s*;/i);
    expect(body).not.toMatch(/linear-gradient/i);
    expect(body).not.toMatch(/border-color\s*:\s*transparent/i);
    expect(body).not.toMatch(/var\(--al-gold-on\)/i);
    expect(body).not.toMatch(/var\(--al-shadow-gold\)/i);
  });

  it("2. defines Dark Mode .dark .al-chip-btn[data-active='true'] with solid #241d0c / #f5d57a, var(--al-gold) border, and no linear-gradient", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const darkBlocks = extractCssBlocks(
      css,
      /^\.dark\s+\.al-chip-btn\[data-active="true"\]$/,
    );

    expect(darkBlocks).toHaveLength(1);
    const body = darkBlocks[0].body;
    expect(body).toMatch(/background\s*:\s*#241d0c\s*;/i);
    expect(body).toMatch(/border-color\s*:\s*var\(--al-gold\)\s*;/i);
    expect(body).toMatch(/color\s*:\s*#f5d57a\s*;/i);
    expect(body).toMatch(/box-shadow\s*:\s*none\s*;/i);
    expect(body).not.toMatch(/linear-gradient/i);
  });

  it("3. orders active rules after .al-chip-btn:hover with Dark override after Light inside @layer components", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const hoverIdx = css.indexOf(".al-chip-btn:hover");
    const lightIdx = css.indexOf('.al-chip-btn[data-active="true"]');
    const darkIdx = css.indexOf('.dark .al-chip-btn[data-active="true"]');
    const componentsIdx = css.indexOf("@layer components");
    const keyframesIdx = css.indexOf("@keyframes al-stagger-in");

    expect(componentsIdx).toBeGreaterThan(-1);
    expect(hoverIdx).toBeGreaterThan(componentsIdx);
    expect(lightIdx).toBeGreaterThan(hoverIdx);
    expect(darkIdx).toBeGreaterThan(lightIdx);
    expect(darkIdx).toBeLessThan(keyframesIdx);

    const allActiveBlocks = extractCssBlocks(
      css,
      /\.al-chip-btn\[data-active="true"\]/,
    );
    expect(allActiveBlocks).toHaveLength(2);
  });

  it("4. guarantees WCAG 2.1 AA+ Light contrast and AAA Dark contrast for brushed-gold active chips", () => {
    const lightContrast = contrastRatio("#7c5a00", "#fef9eb");
    const darkContrast = contrastRatio("#f5d57a", "#241d0c");

    // #7c5a00 on #fef9eb ≈ 5.7:1 (exceeds WCAG AA 4.5:1 normal-text threshold)
    expect(lightContrast).toBeGreaterThanOrEqual(5.5);
    // #f5d57a on #241d0c ≈ 11.4:1 (exceeds WCAG AAA 7.0:1 threshold)
    expect(darkContrast).toBeGreaterThanOrEqual(10.5);
  });

  it("5. preserves .al-chip-btn transition properties, reduced-motion suppression, and print box-shadow reset", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");

    const baseChip = css.match(/\.al-chip-btn\s*\{[^}]*\}/);
    expect(baseChip).not.toBeNull();
    expect(baseChip![0]).toContain("border-color 150ms");
    expect(baseChip![0]).toContain("box-shadow 150ms");
    expect(baseChip![0]).toContain("transform 150ms");
    expect(baseChip![0]).not.toMatch(/transition\s*:\s*all/i);

    const reducedMotionStart = css.indexOf("@media (prefers-reduced-motion: reduce)");
    const printStart = css.indexOf("@media print");
    expect(reducedMotionStart).toBeGreaterThan(-1);
    expect(printStart).toBeGreaterThan(reducedMotionStart);

    const reducedMotionBlock = css.slice(reducedMotionStart, printStart);
    expect(reducedMotionBlock).toContain(".al-chip-btn,");
    expect(reducedMotionBlock).toContain(".al-chip-btn:active");

    const printBlock = css.slice(printStart);
    expect(printBlock).toContain("color-scheme: light !important");
    expect(printBlock).toContain("box-shadow: none !important");
  });

  it("6. eliminates linear-gradient from every .al-chip-btn rule in tokens.css", () => {
    const css = fs.readFileSync(TOKENS_CSS_PATH, "utf8");
    const chipBlocks = extractCssBlocks(css, /\.al-chip-btn\b/);

    expect(chipBlocks.length).toBeGreaterThanOrEqual(5);
    for (const block of chipBlocks) {
      expect(block.body).not.toMatch(/linear-gradient/i);
    }
  });

  it("7. enforces static source hygiene on IntuitionSignals.tsx (0 glass/blur, 0 /10|/15|/20 fills, 0 dark translucent semantic bgs, 0 private paths)", () => {
    const source = fs.readFileSync(INTUITION_SIGNALS_PATH, "utf8");

    expect(source).not.toMatch(new RegExp(`\\b${FORBIDDEN_GLASS}\\b`));
    expect(source).not.toMatch(new RegExp(`\\b${FORBIDDEN_BLUR}\\b`));
    expect(source).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
    expect(source).not.toMatch(SEMANTIC_ALPHA_FILL_RE);
    expect(source).not.toMatch(LEGACY_LEGEND_TRANSLUCENT_RE);
    expect(source).not.toContain(FORBIDDEN_WIN_PATH);
    expect(source).not.toContain(FORBIDDEN_MAC_PATH);
    expect(source).not.toContain(FORBIDDEN_HOME_PATH);
    expect(source).not.toContain(FORBIDDEN_HANDLE);
    expect(source).not.toMatch(/\buseEffect\b/);
  });

  it("8. wires explicit solid brushed-gold Light & Dark tokens onto PriceLevelRuler active scenario pills and Spot legend tile", () => {
    const source = fs.readFileSync(INTUITION_SIGNALS_PATH, "utf8");

    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(source).toContain(token);
    }
    expect(source).toContain('"bg-[#fef9eb] dark:bg-[#241d0c]"');
    expect(source).not.toContain("Pick a pullback or custom price to test R:R asymmetry.");
    expect(source).not.toContain(
      "Select a pullback level or enter a custom price between",
    );
  });
});

// ── 2. Behavioral RTL Tests on PriceLevelRuler Entry Scenario & R:R Simulator ─

describe("PriceLevelRuler Entry Scenario & R:R Simulator brushed-gold polish & behavior", () => {
  it("9. renders Spot as the exclusive brushed-gold active chip with concise baseline copy and solid neutral inactive pills", () => {
    render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
        signal="BULLISH"
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    const spotBtn = within(simBar).getByRole("button", { name: "Spot" });
    const sma20Btn = within(simBar).getByRole("button", { name: "20d SMA" });
    const sma50Btn = within(simBar).getByRole("button", { name: "50d SMA" });
    const customBtn = within(simBar).getByRole("button", { name: "Custom" });

    assertActiveBrushedGold(spotBtn);
    assertInactiveNeutral(sma20Btn);
    assertInactiveNeutral(sma50Btn);
    assertInactiveNeutral(customBtn);

    const baseline = screen.getByTestId("price-ruler-scenario-baseline");
    expect(baseline).toHaveTextContent(
      "Spot: +5.5% to Resistance · -3.3% to Invalidation.",
    );
    expect(baseline.textContent!.split(/\s+/).length).toBeLessThanOrEqual(10);
  });

  it("10. switches brushed-gold active state to 20d SMA, updates R:R to 3.1:1, and adds simulated pin beside Spot diamond", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
        signal="BULLISH"
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    const spotBtn = within(simBar).getByRole("button", { name: "Spot" });
    const sma20Btn = within(simBar).getByRole("button", { name: "20d SMA" });

    fireEvent.click(sma20Btn);

    assertActiveBrushedGold(sma20Btn);
    assertInactiveNeutral(spotBtn);

    const rrPill = screen.getByTestId("price-ruler-rr-pill");
    expect(rrPill).toHaveTextContent("3.1:1 R:R");
    expect(rrPill).toHaveAttribute("data-rr-tier", "asymmetric");
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent(
      "Entry $194.20 · Upside +6.7% · Risk -2.2% · 3.1:1 R:R",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Asymmetric setup",
    );
    expect(container.querySelector('[data-level-marker="spot"]')).not.toBeNull();
    expect(screen.getByTestId("price-ruler-simulated-marker")).toBeInTheDocument();
  });

  it("11. switches to 50d SMA (7.2:1 R:R) and restores brushed-gold Spot baseline via Reset button", () => {
    render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    const spotBtn = within(simBar).getByRole("button", { name: "Spot" });
    const sma50Btn = within(simBar).getByRole("button", { name: "50d SMA" });

    fireEvent.click(sma50Btn);
    assertActiveBrushedGold(sma50Btn);
    assertInactiveNeutral(spotBtn);
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("7.2:1 R:R");

    const resetBtn = within(simBar).getByRole("button", { name: /reset/i });
    expect(resetBtn.className).toContain("bg-[var(--al-surface)]");
    fireEvent.click(resetBtn);

    assertActiveBrushedGold(spotBtn);
    assertInactiveNeutral(sma50Btn);
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("1.7:1 R:R");
    expect(screen.queryByTestId("price-ruler-simulated-marker")).not.toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-scenario-baseline")).toHaveTextContent(
      "Spot: +5.5% to Resistance · -3.3% to Invalidation.",
    );
  });

  it("12. activates Custom entry with brushed-gold pill and recalculates R:R across Asymmetric, Balanced, and Tight tiers", () => {
    render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        invalidationPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    const customBtn = within(simBar).getByRole("button", { name: "Custom" });

    fireEvent.click(customBtn);
    assertActiveBrushedGold(customBtn);

    const input = screen.getByLabelText("Custom entry price") as HTMLInputElement;
    expect(input.value).toBe("196.40");
    expect(input.className).toContain("bg-[var(--al-surface)]");

    // Asymmetric (>= 2.0:1)
    fireEvent.change(input, { target: { value: "191.50" } });
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("10.5:1 R:R");
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveAttribute(
      "data-rr-tier",
      "asymmetric",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Asymmetric setup",
    );

    // Balanced (1.2:1 <= R:R < 2.0:1)
    fireEvent.change(input, { target: { value: "196.80" } });
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("1.5:1 R:R");
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveAttribute(
      "data-rr-tier",
      "balanced",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Balanced R:R",
    );

    // Tight (< 1.2:1)
    fireEvent.change(input, { target: { value: "200.00" } });
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("0.7:1 R:R");
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveAttribute(
      "data-rr-tier",
      "unfavorable",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Tight R:R",
    );
  });

  it("13. handles Custom boundary states (Below stop, Above target, empty prompt, blur recovery, negative clamp)", () => {
    render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        invalidationPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    const input = screen.getByLabelText("Custom entry price") as HTMLInputElement;

    // Below stop
    fireEvent.change(input, { target: { value: "188.00" } });
    expect(screen.queryByTestId("price-ruler-rr-pill")).not.toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Below stop",
    );

    // Above resistance
    fireEvent.change(input, { target: { value: "210.00" } });
    expect(screen.queryByTestId("price-ruler-rr-pill")).not.toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Above target",
    );

    // Empty input concise prompt + blur restores Spot price cleanly
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent(
      "Enter a price above zero to compute R:R.",
    );
    fireEvent.blur(input);
    expect(input.value).toBe("196.40");
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("1.7:1 R:R");

    // Negative value clamps to 0.01 without NaN/Infinity
    fireEvent.change(input, { target: { value: "-50" } });
    expect(input.value).toBe("0.01");
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Below stop",
    );
    expect(screen.getByTestId("price-ruler-scenario-readout").textContent).not.toMatch(
      /NaN|Infinity/,
    );
  });

  it("14. formats HKEX (.HK & HKD) currency prefixes across Spot, 20d SMA, and Custom entry simulator views", () => {
    render(
      <PriceLevelRuler
        ticker="0700.HK"
        currency="HKD"
        spotPrice={388.4}
        sma20={380.0}
        supportPrice={372.0}
        resistancePrice={418.5}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    expect(screen.getAllByText("HK$388.40").length).toBeGreaterThanOrEqual(1);

    // Simulate 20d SMA in HK$
    fireEvent.click(within(simBar).getByRole("button", { name: "20d SMA" }));
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("4.8:1 R:R");
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent(
      "Entry HK$380.00 · Upside +10.1% · Risk -2.1% · 4.8:1 R:R",
    );

    // Switch to Custom and verify Entry (HK$) label and Stop/Target HK$ hint
    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    expect(within(simBar).getByText("Entry (HK$)")).toBeInTheDocument();
    expect(
      within(simBar).getByText("Stop HK$372.00 · Target HK$418.50"),
    ).toBeInTheDocument();
  });

  it("15. uses Support fallback stop anchor in baseline copy & R:R tooltip and hides ineligible SMA pills", () => {
    render(
      <PriceLevelRuler
        ticker="9988.HK"
        spotPrice={202.0}
        sma20={206.0}
        sma50={186.0}
        supportPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    expect(within(simBar).queryByRole("button", { name: "20d SMA" })).not.toBeInTheDocument();
    expect(within(simBar).queryByRole("button", { name: "50d SMA" })).not.toBeInTheDocument();

    expect(screen.getByTestId("price-ruler-scenario-baseline")).toHaveTextContent(
      "Spot: +2.6% to Resistance · -5.9% to Support.",
    );
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveAttribute(
      "title",
      expect.stringMatching(/Support\/Stop \(HK\$190\.00\)/),
    );
  });

  it("16. renders concise fallback baseline copy when Spot sits above Resistance while still allowing pullback R:R simulation", () => {
    render(
      <PriceLevelRuler
        ticker="MSFT"
        currency="USD"
        spotPrice={430.0}
        sma20={412.0}
        invalidationPrice={400.0}
        resistancePrice={425.0}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    expect(screen.queryByTestId("price-ruler-rr-pill")).not.toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-scenario-baseline")).toHaveTextContent(
      "Test an entry between Invalidation and Resistance.",
    );

    fireEvent.click(within(simBar).getByRole("button", { name: "20d SMA" }));
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("1.1:1 R:R");
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent(
      "Entry $412.00",
    );
  });

  it("17. resets simulated scenario state cleanly back to brushed-gold Spot when ticker prop changes", () => {
    const { rerender } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        invalidationPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    assertActiveBrushedGold(within(simBar).getByRole("button", { name: "Custom" }));
    expect(screen.getByLabelText("Custom entry price")).toBeInTheDocument();

    rerender(
      <PriceLevelRuler
        ticker="AAPL"
        currency="USD"
        spotPrice={228.0}
        sma20={222.0}
        invalidationPrice={215.0}
        resistancePrice={245.0}
      />,
    );

    const updatedSimBar = screen.getByTestId("price-ruler-entry-simulator");
    assertActiveBrushedGold(within(updatedSimBar).getByRole("button", { name: "Spot" }));
    expect(screen.queryByLabelText("Custom entry price")).not.toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-scenario-baseline")).toHaveTextContent(
      "Spot: +7.5% to Resistance · -5.7% to Invalidation.",
    );
  });

  it("18. maintains mobile-safe flex-wrap, overflow guards, and solid brushed-gold Spot legend surface", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
        week52Low={120.0}
        week52High={212.0}
      />,
    );

    const section = screen.getByRole("region", { name: "NVDA price level geometry" });
    expect(section.className).toContain("max-w-full");
    expect(section.className).toContain("overflow-hidden");

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    expect(simBar.className).toContain("max-w-full");
    expect(simBar.className).toContain("overflow-hidden");

    const scenarioGroup = within(simBar).getByRole("group", {
      name: "Entry scenario",
    });
    expect(scenarioGroup.className).toContain("flex-wrap");
    expect(scenarioGroup.className).toContain("min-w-0");

    const spotLegend = container.querySelector('[data-level-legend="spot"]') as HTMLElement;
    expect(spotLegend).not.toBeNull();
    expect(spotLegend.className).toContain("bg-[#fef9eb]");
    expect(spotLegend.className).toContain("dark:bg-[#241d0c]");
    expect(spotLegend.className).not.toContain("/35");
  });

  it("19. renders zero nested interactive elements across Spot, 20d SMA, and Custom states", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    const checkNoNestedInteractives = () => {
      const interactives = container.querySelectorAll("button, a, input, select, textarea");
      expect(interactives.length).toBeGreaterThanOrEqual(4);
      interactives.forEach((node) => {
        expect(node.querySelector("button, a, input, select, textarea")).toBeNull();
      });
    };

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    checkNoNestedInteractives();

    fireEvent.click(within(simBar).getByRole("button", { name: "20d SMA" }));
    checkNoNestedInteractives();

    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    checkNoNestedInteractives();
  });

  it("20. upholds zero glass, zero backdrop-blur, zero /10|/15|/20 fills, and zero dark translucent semantic classes in live DOM across all states", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="0700.HK"
        currency="HKD"
        spotPrice={388.4}
        sma20={380.0}
        sma50={376.0}
        invalidationPrice={370.0}
        resistancePrice={418.5}
        week52Low={280.0}
        week52High={435.0}
      />,
    );

    const assertDomHygiene = () => {
      const allClasses = Array.from(container.querySelectorAll("*"))
        .map((el) => (typeof el.className === "string" ? el.className : ""))
        .join(" ");
      expect(allClasses).not.toMatch(new RegExp(`\\b${FORBIDDEN_GLASS}\\b`));
      expect(allClasses).not.toMatch(new RegExp(`\\b${FORBIDDEN_BLUR}\\b`));
      expect(allClasses).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
      expect(allClasses).not.toMatch(SEMANTIC_ALPHA_FILL_RE);
      expect(allClasses).not.toMatch(LEGACY_LEGEND_TRANSLUCENT_RE);
    };

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    assertDomHygiene();

    fireEvent.click(within(simBar).getByRole("button", { name: "20d SMA" }));
    assertDomHygiene();

    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    assertDomHygiene();
  });
});
