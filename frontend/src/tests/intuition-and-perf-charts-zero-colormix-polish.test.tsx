/**
 * Cycle 217 — Track 217C (`284th` Vitest Suite, 20 focused tests):
 * Zero `color-mix(` Complete Sweep & Solid Light/Dark Editorial Polish across
 * `IntuitionSignals.tsx` (18 eliminated) and `PerformanceCharts.tsx` (8 eliminated):
 *
 * - Block 1: `IntuitionSignals` Behavioral RTL Tests (8 tests):
 *   1. `SignalCompassGauge` solid semantic Light/Dark borders (`border-emerald-300`,
 *      `border-rose-300`, `border-[var(--al-outline)]`), needle angles & zero `color-mix`
 *   2. `ConvictionPips` solid semantic rings (emerald/rose/amber/gold/outline) & zero `color-mix`
 *   3. `ReadinessGateStrip` solid passed/amber-unmet gate borders, mobile wrap & zero `color-mix`
 *   4. `CatalystRiskBalance` solid emerald/rose icon borders, citation stripping & zero `color-mix`
 *   5. `PriceLevelRuler` (US `NVDA`) solid R:R/SMA50/Invalidation/Resistance borders,
 *      Spot `ring-2 ring-[var(--al-gold)]` pin & brushed-gold Spot legend tile
 *   6. `PriceLevelRuler` R:R simulator states (asymmetric/balanced/tight/below-stop/above-target/
 *      wide-invalidation cushion) with solid Light/Dark borders & rings
 *   7. `PriceLevelRuler` HKEX `0700.HK` (`HK$`) parity, below-SMA50 rose border & brushed-gold chips
 *   8. `IntuitionSignals` mobile `390×844` wrap hygiene, zero glass/blur/color-mix & zero nested interactives
 * - Block 2: `PerformanceCharts` Behavioral RTL Tests (8 tests):
 *   9. `EquityCurveChart` brushed-gold active capital pills (`1.00×`/`$10k`/`$25k`/`HK$100k`/`HK$250k`)
 *      & solid gold hovered `equity-floating-readout` with zero `color-mix`
 *  10. `EquityCurveChart` `Hide $` privacy mask across US & HKEX (DOM, SVG, Markdown) & zero `color-mix`
 *  11. `EquityCurveChart` `Copy Curve` solid emerald single-SVG `<Check />` confirmation & 2000ms reset
 *  12. `BaselineComparisonChart` solid `50%` coin-flip guide (`border-slate-400 dark:border-slate-500`),
 *      solid semantic delta/significance pill borders & zero `color-mix`
 *  13. `CalibrationPlot` solid `border-[var(--al-gold)]` hovered legend row & zero `color-mix`
 *  14. `OutcomeStreakRibbon` solid HIT/MISS/PENDING borders, brushed-gold `streak-filter-badge`
 *      & active outcome filter pills with zero `color-mix`
 *  15. `OutcomeStreakRibbon` `Copy Streak` solid emerald single-SVG `<Check />`, HKEX `0700.HK`
 *      shorthand search & brushed-gold `Reset Filters` empty state
 *  16. `PerformanceCharts` mobile `390×844` wrap hygiene, zero glass/blur/color-mix & zero nested interactives
 * - Block 3: Static Source Hygiene Guards on BOTH Components (4 tests):
 *  17. Zero `color-mix(` across BOTH `IntuitionSignals.tsx` and `PerformanceCharts.tsx`
 *  18. Zero `.al-glass`, zero `backdrop-blur`, zero `/10|/15|/20`, zero `dark:bg-*-950/` across BOTH files
 *  19. Explicit solid Light/Dark editorial border, brushed-gold & gold-ring token wiring across BOTH files
 *  20. Zero private host paths, zero raw/duplicate checkmarks, zero `useEffect` in `IntuitionSignals.tsx`,
 *      and zero `setState` inside `useEffect` in `PerformanceCharts.tsx`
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CatalystRiskBalance,
  ConvictionPips,
  PriceLevelRuler,
  ReadinessGateStrip,
  SignalCompassGauge,
  type ReadinessGateItem,
} from "@/components/IntuitionSignals";
import {
  BaselineComparisonChart,
  buildEquityCurveMarkdown,
  buildOutcomeStreakMarkdown,
  CalibrationPlot,
  EquityCurveChart,
  OutcomeStreakRibbon,
  type CalibrationBucket,
  type EquityCurvePoint,
} from "@/components/PerformanceCharts";
import type { PerformanceCall } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

const INTUITION_SIGNALS_PATH = path.resolve(
  __dirname,
  "../components/IntuitionSignals.tsx",
);
const PERFORMANCE_CHARTS_PATH = path.resolve(
  __dirname,
  "../components/PerformanceCharts.tsx",
);

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const AL_GLASS_RE = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
const DARK_950_TRANSLUCENT_RE =
  /\bdark:bg-(?:emerald|rose|red|amber|green)-950\/\d+\b/;
const SLASH_ALPHA_10_15_20_RE =
  /\b(?:hover:|group-hover:|dark:|focus-visible:)?(?:bg|border|ring|text|from|to|via)-[a-z0-9[\]()_-]+\/(?:10|15|20)\b/;

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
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

function assertDomZeroColorMixAndGlass(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    expect(cls).not.toContain("color-mix");
    expect(styleAttr).not.toContain("color-mix");
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(SLASH_ALPHA_10_15_20_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  const interactiveSelector = "a, button, input, select, textarea";
  const nodes = Array.from(root.querySelectorAll(interactiveSelector));
  for (const node of nodes) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

const RISING_POINTS: EquityCurvePoint[] = [
  { date: null, equity: 1.0 },
  { date: "2026-12-04", equity: 1.032 },
  { date: "2026-12-11", equity: 1.084 },
];

const SAMPLE_BUCKETS: CalibrationBucket[] = [
  { bucket: "0.2-0.4", n: 5, avg_predicted: 0.31, actual_up_rate: 0.25 },
  { bucket: "0.6-0.8", n: 14, avg_predicted: 0.72, actual_up_rate: 0.78 },
  { bucket: "0.8-1.0", n: 8, avg_predicted: 0.88, actual_up_rate: 0.85 },
];

function makeCall(overrides: Partial<PerformanceCall> = {}): PerformanceCall {
  return {
    id: 1,
    source: "house",
    ticker: "NVDA",
    agent_name: null,
    direction: "BULLISH",
    conviction: 4,
    change_pct: 4.3,
    excess_return_pct: 2.1,
    correct: true,
    created_at: "2026-12-11",
    signal_card_id: 42,
    market: "us",
    ...overrides,
  };
}

const MIXED_CALLS: PerformanceCall[] = [
  makeCall({
    id: 10,
    ticker: "AAPL",
    direction: "BUY",
    change_pct: null,
    correct: null,
    signal_card_id: 100,
    created_at: "2026-12-12",
  }),
  makeCall({
    id: 9,
    ticker: "NVDA",
    direction: "BULLISH",
    change_pct: 4.3,
    correct: true,
    signal_card_id: 99,
    created_at: "2026-12-11",
  }),
  makeCall({
    id: 8,
    ticker: "MSFT",
    direction: "BUY",
    change_pct: 2.1,
    correct: true,
    signal_card_id: 98,
    created_at: "2026-12-10",
  }),
  makeCall({
    id: 7,
    ticker: "0700.HK",
    direction: "BEARISH",
    change_pct: 1.8,
    correct: false,
    signal_card_id: null,
    created_at: "2026-12-09",
    market: "hk",
  }),
];

const SAMPLE_GATES: ReadinessGateItem[] = [
  { id: "fresh", label: "Fresh run", passed: true, detail: "Updated 10m ago" },
  { id: "cited", label: "Cited claims", passed: true, detail: "4 verified sources" },
  { id: "risk", label: "Risk review", passed: false, detail: "Export control flag active" },
];

beforeEach(() => {
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── Block 1: IntuitionSignals Behavioral RTL Tests (8 tests) ──────────────────

describe("IntuitionSignals — Zero color-mix & Solid Light/Dark Editorial Polish", () => {
  it("1. renders SignalCompassGauge with solid Light/Dark semantic borders across BULLISH, BEARISH, and NEUTRAL with zero color-mix", () => {
    const { container } = render(
      <div>
        <SignalCompassGauge signal="BULLISH" conviction={5} confidencePct={84} />
        <SignalCompassGauge signal="BEARISH" conviction={4} confidencePct={76} compact />
        <SignalCompassGauge signal="NEUTRAL" conviction={2} />
      </div>,
    );

    const gauges = Array.from(container.querySelectorAll("svg[role='img']"));
    expect(gauges).toHaveLength(3);

    const bullCard = gauges[0].parentElement as HTMLElement;
    const bearCard = gauges[1].parentElement as HTMLElement;
    const neutralCard = gauges[2].parentElement as HTMLElement;

    expect(bullCard).toHaveClass(
      "max-w-full",
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(bearCard).toHaveClass(
      "max-w-full",
      "border-rose-300",
      "dark:border-rose-800",
    );
    expect(neutralCard).toHaveClass("max-w-full", "border-[var(--al-outline)]");

    const needles = screen.getAllByTestId("signal-compass-needle");
    expect(needles[0]).toHaveAttribute("data-angle", "72");
    expect(needles[1]).toHaveAttribute("data-angle", "-62");
    expect(needles[2]).toHaveAttribute("data-angle", "0");

    assertDomZeroColorMixAndGlass(container);
  });

  it("2. renders ConvictionPips with solid Light/Dark semantic rings and zero boxShadow color-mix across all signal polarities", () => {
    const { container } = render(
      <div>
        <ConvictionPips conviction={4} signal="BULLISH" />
        <ConvictionPips conviction={3} signal="BEARISH" />
        <ConvictionPips conviction={2} signal="NEUTRAL" />
        <ConvictionPips conviction={5} size="md" />
      </div>,
    );

    const meters = screen.getAllByRole("meter");
    expect(meters).toHaveLength(4);

    const bullActive = meters[0].querySelector('[data-pip-active="true"]') as HTMLElement;
    const bullInactive = meters[0].querySelector('[data-pip-active="false"]') as HTMLElement;
    const bearActive = meters[1].querySelector('[data-pip-active="true"]') as HTMLElement;
    const neutralActive = meters[2].querySelector('[data-pip-active="true"]') as HTMLElement;
    const goldActive = meters[3].querySelector('[data-pip-active="true"]') as HTMLElement;

    expect(bullActive).toHaveClass("ring-1", "ring-emerald-300", "dark:ring-emerald-800");
    expect(bullInactive).toHaveClass("ring-1", "ring-inset", "ring-[var(--al-outline)]");
    expect(bearActive).toHaveClass("ring-1", "ring-rose-300", "dark:ring-rose-800");
    expect(neutralActive).toHaveClass("ring-1", "ring-amber-300", "dark:ring-amber-800");
    expect(goldActive).toHaveClass("ring-1", "ring-[var(--al-gold)]");

    for (const pip of [bullActive, bullInactive, bearActive, neutralActive, goldActive]) {
      expect(pip.style.boxShadow).toBe("");
    }
    assertDomZeroColorMixAndGlass(container);
  });

  it("3. renders ReadinessGateStrip with solid neutral passed chips, solid amber unmet chip borders, mobile wrap, and zero color-mix", () => {
    const { container } = render(<ReadinessGateStrip items={SAMPLE_GATES} />);

    expect(screen.getByText("2/3 readiness checks passed")).toBeInTheDocument();
    const passedChip = container.querySelector('[data-gate-passed="true"]') as HTMLElement;
    const failedChip = container.querySelector('[data-gate-passed="false"]') as HTMLElement;

    expect(passedChip).toHaveClass("border-[var(--al-outline)]", "max-w-full");
    expect(failedChip).toHaveClass(
      "border-amber-300",
      "dark:border-amber-800",
      "max-w-full",
    );
    expect(failedChip.getAttribute("style") ?? "").not.toContain("border-color");

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass("min-w-0", "max-w-full");
    assertDomZeroColorMixAndGlass(container);
  });

  it("4. renders CatalystRiskBalance with solid emerald/rose icon borders, stripped citations, mobile grid, and zero color-mix", () => {
    const { container } = render(
      <CatalystRiskBalance
        catalyst="Blackwell rack shipments accelerate into Q4 [SOURCE: SEC 10-Q]."
        risk="Daily close below $184.00 breaks channel [SOURCE: Tape]."
      />,
    );

    expect(
      screen.getByText("Blackwell rack shipments accelerate into Q4."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Daily close below $184.00 breaks channel."),
    ).toBeInTheDocument();

    const articles = container.querySelectorAll("article");
    expect(articles).toHaveLength(2);
    expect(articles[0]).toHaveClass("min-w-0");
    expect(articles[1]).toHaveClass("min-w-0");

    const catalystIconBox = articles[0].querySelector("svg")?.parentElement as HTMLElement;
    const riskIconBox = articles[1].querySelector("svg")?.parentElement as HTMLElement;
    expect(catalystIconBox).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(riskIconBox).toHaveClass("border-rose-300", "dark:border-rose-800");

    assertDomZeroColorMixAndGlass(container);
  });

  it("5. renders PriceLevelRuler (US NVDA) with solid semantic pill borders, gold Spot ring, brushed-gold Spot legend, and zero color-mix", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
        week52Low={118.0}
        week52High={218.0}
        signal="BULLISH"
      />,
    );

    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveClass(
      "border-[var(--al-gold)]",
    );
    expect(screen.getByTestId("price-ruler-sma50-pill")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(screen.getByTestId("price-ruler-invalidation-pill")).toHaveClass(
      "border-rose-300",
      "dark:border-rose-800",
    );
    expect(screen.getByTestId("price-ruler-resistance-pill")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );

    const spotPin = container.querySelector(
      '[data-level-marker="spot"] > span',
    ) as HTMLElement;
    expect(spotPin).toHaveClass("ring-2", "ring-[var(--al-gold)]");
    expect(spotPin.style.boxShadow).toBe("");

    const spotLegend = container.querySelector(
      '[data-level-legend="spot"]',
    ) as HTMLElement;
    expect(spotLegend).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );
    expect(spotLegend.getAttribute("style")).toBeNull();

    assertDomZeroColorMixAndGlass(container);
  });

  it("6. transitions PriceLevelRuler R:R simulator badges, simulated pin rings, and wide-cushion invalidation border cleanly with zero color-mix", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={200.0}
        sma20={194.0}
        sma50={188.0}
        invalidationPrice={180.0}
        resistancePrice={220.0}
        signal="BULLISH"
      />,
    );

    // -10% cushion (> 5%) uses crisp solid amber invalidation border
    expect(screen.getByTestId("price-ruler-invalidation-pill")).toHaveClass(
      "border-amber-300",
      "dark:border-amber-800",
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");

    // 20d SMA ($194 -> 1.9:1 Balanced) -> gold border + gold ring on Sim pin
    fireEvent.click(within(simBar).getByRole("button", { name: "20d SMA" }));
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveClass(
      "border-[var(--al-gold)]",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveClass(
      "border-[var(--al-gold)]",
    );
    const simDotBalanced = screen
      .getByTestId("price-ruler-simulated-marker")
      .querySelector("span[aria-hidden='true']") as HTMLElement;
    expect(simDotBalanced).toHaveClass("ring-2", "ring-[var(--al-gold)]");
    assertDomZeroColorMixAndGlass(container);

    // 50d SMA ($188 -> 4.0:1 Asymmetric) -> emerald border + emerald ring on Sim pin
    fireEvent.click(within(simBar).getByRole("button", { name: "50d SMA" }));
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    const simDotAsym = screen
      .getByTestId("price-ruler-simulated-marker")
      .querySelector("span[aria-hidden='true']") as HTMLElement;
    expect(simDotAsym).toHaveClass("ring-2", "ring-emerald-300", "dark:ring-emerald-800");
    assertDomZeroColorMixAndGlass(container);

    // Custom entry -> Tight R:R (rose), Below stop (rose), Above target (amber)
    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    const input = screen.getByLabelText("Custom entry price");

    fireEvent.change(input, { target: { value: "212.00" } });
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveClass(
      "border-rose-300",
      "dark:border-rose-800",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveClass(
      "border-rose-300",
      "dark:border-rose-800",
    );
    assertDomZeroColorMixAndGlass(container);

    fireEvent.change(input, { target: { value: "178.00" } });
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Below stop",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveClass(
      "border-rose-300",
      "dark:border-rose-800",
    );
    const simDotStop = screen
      .getByTestId("price-ruler-simulated-marker")
      .querySelector("span[aria-hidden='true']") as HTMLElement;
    expect(simDotStop).toHaveClass("ring-2", "ring-rose-300", "dark:ring-rose-800");
    assertDomZeroColorMixAndGlass(container);

    fireEvent.change(input, { target: { value: "225.00" } });
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent(
      "Above target",
    );
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveClass(
      "border-amber-300",
      "dark:border-amber-800",
    );
    const simDotAbove = screen
      .getByTestId("price-ruler-simulated-marker")
      .querySelector("span[aria-hidden='true']") as HTMLElement;
    expect(simDotAbove).toHaveClass("ring-2", "ring-amber-300", "dark:ring-amber-800");
    assertDomZeroColorMixAndGlass(container);
  });

  it("7. maintains HKEX 0700.HK parity on PriceLevelRuler with HK$ formatting, rose below-SMA50 border, brushed-gold chips, and zero color-mix", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="0700.HK"
        currency="HKD"
        spotPrice={388.4}
        sma20={380.0}
        sma50={400.0}
        supportPrice={372.0}
        resistancePrice={418.5}
        week52Low={295.0}
        week52High={445.0}
        signal="BEARISH"
      />,
    );

    expect(screen.getAllByText("HK$388.40").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId("price-ruler-sma50-pill")).toHaveTextContent(
      "-2.9% vs SMA50",
    );
    expect(screen.getByTestId("price-ruler-sma50-pill")).toHaveClass(
      "border-rose-300",
      "dark:border-rose-800",
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    const sma20Btn = within(simBar).getByRole("button", { name: "20d SMA" });
    fireEvent.click(sma20Btn);
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(sma20Btn.className).toContain(token);
    }
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent(
      "Entry HK$380.00",
    );

    assertDomZeroColorMixAndGlass(container);
  });

  it("8. upholds mobile 390×844 wrap classes and zero nested interactive controls across all 5 IntuitionSignals components", () => {
    const { container } = render(
      <div>
        <SignalCompassGauge signal="BULLISH" conviction={4} confidencePct={88} />
        <ConvictionPips conviction={4} signal="BULLISH" />
        <ReadinessGateStrip items={SAMPLE_GATES} />
        <CatalystRiskBalance
          catalyst="Supply ramp beats consensus."
          risk="Break below support invalidates thesis."
        />
        <PriceLevelRuler
          ticker="NVDA"
          currency="USD"
          spotPrice={196.4}
          sma20={194.2}
          sma50={192.1}
          invalidationPrice={190.0}
          resistancePrice={207.2}
          week52Low={118.0}
          week52High={218.0}
        />
      </div>,
    );

    const ruler = screen.getByRole("region", { name: "NVDA price level geometry" });
    expect(ruler).toHaveClass("max-w-full", "overflow-hidden");
    expect(
      within(screen.getByTestId("price-ruler-entry-simulator")).getByRole("group", {
        name: "Entry scenario",
      }),
    ).toHaveClass("flex-wrap", "min-w-0");

    assertZeroNestedInteractives(container);
    assertDomZeroColorMixAndGlass(container);

    fireEvent.click(
      within(screen.getByTestId("price-ruler-entry-simulator")).getByRole("button", {
        name: "Custom",
      }),
    );
    assertZeroNestedInteractives(container);
    assertDomZeroColorMixAndGlass(container);
  });
});

// ── Block 2: PerformanceCharts Behavioral RTL Tests (8 tests) ─────────────────

describe("PerformanceCharts — Zero color-mix, Brushed-Gold Active Pills & Copy/Privacy Polish", () => {
  it("9. renders EquityCurveChart active capital pills in solid brushed-gold and hovered floating readout with border-[var(--al-gold)] and zero color-mix", () => {
    const { container, rerender } = render(
      <EquityCurveChart points={RISING_POINTS} maxDrawdownPct={2.4} market="us" />,
    );

    const multBtn = screen.getByTestId("equity-capital-multiplier");
    const btn10k = screen.getByTestId("equity-capital-10000");

    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(multBtn.className).toContain(token);
    }
    expect(multBtn.getAttribute("style")).toBeNull();

    fireEvent.click(btn10k);
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(btn10k.className).toContain(token);
    }
    expect(btn10k.getAttribute("style")).toBeNull();
    expect(multBtn.className).not.toContain("bg-[#fef9eb]");

    fireEvent.mouseEnter(screen.getByTestId("equity-point-1"));
    const floating = screen.getByTestId("equity-floating-readout");
    expect(floating).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[var(--al-surface-elevated)]",
    );
    expect(floating.getAttribute("style") ?? "").not.toContain("color-mix");
    assertDomZeroColorMixAndGlass(container);

    // HKEX mode capital preset parity
    rerender(
      <EquityCurveChart points={RISING_POINTS} maxDrawdownPct={2.4} market="hk" />,
    );
    const btn100k = screen.getByTestId("equity-capital-100000");
    fireEvent.click(btn100k);
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(btn100k.className).toContain(token);
    }
    assertDomZeroColorMixAndGlass(container);
  });

  it("10. activates EquityCurveChart Hide $ privacy mask across US & HKEX with brushed-gold state and zero $ / HK$ or color-mix leaks", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container, rerender } = render(
      <EquityCurveChart points={RISING_POINTS} maxDrawdownPct={2.4} market="us" />,
    );

    fireEvent.click(screen.getByTestId("equity-capital-10000"));
    const privacyBtn = screen.getByTestId("equity-privacy-toggle-btn");
    expect(privacyBtn).toHaveTextContent("Hide $");
    fireEvent.click(privacyBtn);

    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(privacyBtn.className).toContain(token);
    }
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "•••• (+8.4%)",
    );
    expect(screen.getByRole("img").textContent ?? "").not.toMatch(/HK\$|\$/);

    await act(async () => {
      fireEvent.click(screen.getByTestId("equity-copy-curve-btn"));
      await Promise.resolve();
    });
    expect(String(copySpy.mock.calls[0]?.[0] ?? "")).not.toMatch(/HK\$|\$/);
    assertDomZeroColorMixAndGlass(container);

    rerender(
      <EquityCurveChart points={RISING_POINTS} maxDrawdownPct={2.4} market="hk" />,
    );
    fireEvent.click(screen.getByTestId("equity-capital-100000"));
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "•••• (+8.4%)",
    );
    assertDomZeroColorMixAndGlass(container);
  });

  it("11. flips EquityCurveChart Copy Curve to solid emerald single-SVG <Check /> (zero raw ✓) and resets at 2000ms", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.useFakeTimers();

    const { container } = render(
      <EquityCurveChart points={RISING_POINTS} maxDrawdownPct={2.4} market="us" />,
    );

    const copyBtn = screen.getByTestId("equity-copy-curve-btn");
    expect(copyBtn).toHaveClass("print:hidden");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildEquityCurveMarkdown(RISING_POINTS, {
        maxDrawdownPct: 2.4,
        startingCapital: null,
        market: "us",
        hideMoney: false,
      }),
    );
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveClass(
      "border-emerald-600",
      "bg-emerald-600",
      "text-white",
    );
    assertDomZeroColorMixAndGlass(container);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copy Curve");
  });

  it("12. renders BaselineComparisonChart solid 50% coin-flip guide and solid semantic pill borders across all statistical states with zero color-mix", () => {
    const { container, rerender } = render(
      <BaselineComparisonChart
        activeHitRate={0.75}
        overallHitRate={0.68}
        wilsonLow={0.58}
        wilsonHigh={0.87}
        baselines={{ coin_flip: 0.5, always_up: 0.56, momentum: 0.52 }}
        significant
        meaningful
      />,
    );

    const guide = screen.getByTestId("coin-flip-guide");
    expect(guide).toHaveClass("border-slate-400", "dark:border-slate-500");
    expect(guide.style.left).toBe("50%");
    expect(guide.getAttribute("style") ?? "").not.toContain("color-mix");

    expect(screen.getByTestId("baseline-delta-badge")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(screen.getByTestId("baseline-significance-pill")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    assertDomZeroColorMixAndGlass(container);

    rerender(
      <BaselineComparisonChart
        activeHitRate={0.42}
        overallHitRate={0.42}
        baselines={{ coin_flip: 0.5, always_up: 0.51, momentum: 0.49 }}
        significant={false}
        meaningful
      />,
    );
    expect(screen.getByTestId("baseline-delta-badge")).toHaveClass(
      "border-rose-300",
      "dark:border-rose-800",
    );
    expect(screen.getByTestId("baseline-significance-pill")).toHaveClass(
      "border-amber-300",
      "dark:border-amber-800",
    );
    assertDomZeroColorMixAndGlass(container);

    rerender(
      <BaselineComparisonChart
        activeHitRate={null}
        overallHitRate={null}
        baselines={{ coin_flip: 0.5, always_up: null, momentum: null }}
        significant={false}
        meaningful={false}
      />,
    );
    expect(screen.getByTestId("baseline-significance-pill")).toHaveClass(
      "border-[var(--al-gold)]",
    );
    assertDomZeroColorMixAndGlass(container);
  });

  it("13. renders CalibrationPlot hovered legend row with solid border-[var(--al-gold)] and zero color-mix in DOM", () => {
    const { container } = render(
      <CalibrationPlot buckets={SAMPLE_BUCKETS} brierScore={0.184} />,
    );

    const rowLabel = screen.getByText("0.6-0.8");
    const legendRow = rowLabel.closest("div.rounded-lg") as HTMLElement;
    expect(legendRow).toHaveClass("border-[var(--al-outline)]");

    fireEvent.mouseEnter(legendRow);
    expect(legendRow).toHaveClass("border-[var(--al-gold)]", "bg-[var(--al-hover)]");
    expect(legendRow.getAttribute("style")).toBeNull();
    assertDomZeroColorMixAndGlass(container);
  });

  it("14. renders OutcomeStreakRibbon solid HIT/MISS/PENDING borders, brushed-gold streak-filter-badge, and brushed-gold active outcome pills with zero color-mix", () => {
    const { container } = render(
      <OutcomeStreakRibbon calls={MIXED_CALLS} activeFilterLabel="Core Desk" />,
    );

    const filterBadge = screen.getByTestId("streak-filter-badge");
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(filterBadge.className).toContain(token);
    }
    expect(filterBadge.getAttribute("style")).toBeNull();

    expect(screen.getByTestId("current-streak-badge")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );

    const hitTile = container.querySelector('[data-outcome="hit"]') as HTMLElement;
    const missTile = container.querySelector('[data-outcome="miss"]') as HTMLElement;
    const pendingTile = container.querySelector('[data-outcome="pending"]') as HTMLElement;

    expect(hitTile).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(missTile).toHaveClass("border-rose-300", "dark:border-rose-800");
    expect(pendingTile).toHaveClass("border-[var(--al-outline)]");

    const hitsBtn = screen.getByTestId("streak-filter-hit");
    fireEvent.click(hitsBtn);
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(hitsBtn.className).toContain(token);
    }

    assertDomZeroColorMixAndGlass(container);
  });

  it("15. supports HKEX 0700.HK shorthand search, Copy Streak solid emerald single-SVG <Check /> confirmation, and brushed-gold Reset Filters with zero color-mix", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.useFakeTimers();

    const { container } = render(
      <OutcomeStreakRibbon calls={MIXED_CALLS} activeFilterLabel="HKEX + US" />,
    );

    const searchInput = screen.getByTestId("streak-ticker-search-input");
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("0700.HK");

    const copyBtn = screen.getByTestId("streak-copy-btn");
    expect(copyBtn).toHaveClass("print:hidden");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildOutcomeStreakMarkdown({
        calls: [MIXED_CALLS[3]],
        streakText: "2 Hit streak",
        activeFilterLabel: "HKEX + US",
        outcomeFilter: "all",
        query: "700",
      }),
    );
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied Streak");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveClass(
      "border-emerald-600",
      "bg-emerald-600",
      "text-white",
      "dark:border-emerald-500",
      "dark:bg-emerald-500",
      "dark:text-slate-950",
    );
    assertDomZeroColorMixAndGlass(container);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Streak");

    // Empty state + brushed-gold Reset Filters
    fireEvent.change(searchInput, { target: { value: "ZZZZ" } });
    const resetBtn = screen.getByTestId("streak-search-reset-btn");
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(resetBtn.className).toContain(token);
    }
    assertDomZeroColorMixAndGlass(container);

    fireEvent.click(resetBtn);
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("16. enforces mobile 390×844 wrap hygiene and zero nested interactive elements across all 4 PerformanceCharts components", () => {
    const { container } = render(
      <div>
        <EquityCurveChart points={RISING_POINTS} maxDrawdownPct={2.4} market="us" />
        <BaselineComparisonChart
          activeHitRate={0.75}
          overallHitRate={0.68}
          wilsonLow={0.58}
          wilsonHigh={0.87}
          baselines={{ coin_flip: 0.5, always_up: 0.56, momentum: 0.52 }}
          significant
          meaningful
        />
        <CalibrationPlot buckets={SAMPLE_BUCKETS} brierScore={0.184} />
        <OutcomeStreakRibbon calls={MIXED_CALLS} activeFilterLabel="US + HKEX" />
      </div>,
    );

    expect(screen.getByTestId("equity-curve-chart")).toHaveClass("min-w-0", "max-w-full");
    expect(screen.getByTestId("baseline-comparison-chart")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    expect(screen.getByTestId("calibration-plot")).toHaveClass("min-w-0", "max-w-full");
    expect(screen.getByTestId("outcome-streak-ribbon")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    expect(screen.getByTestId("streak-controls-bar")).toHaveClass(
      "flex-col",
      "sm:flex-row",
      "min-w-0",
      "max-w-full",
    );

    assertZeroNestedInteractives(container);
    assertDomZeroColorMixAndGlass(container);
  });
});

// ── Block 3: Static Source Hygiene Guards on BOTH Components (4 tests) ────────

describe("Static Source Hygiene Guards — IntuitionSignals.tsx & PerformanceCharts.tsx", () => {
  const intuitionRaw = fs.readFileSync(INTUITION_SIGNALS_PATH, "utf8");
  const perfRaw = fs.readFileSync(PERFORMANCE_CHARTS_PATH, "utf8");
  const intuitionCode = stripTsxComments(intuitionRaw);
  const perfCode = stripTsxComments(perfRaw);

  it("17. enforces ZERO color-mix( occurrences anywhere in IntuitionSignals.tsx and PerformanceCharts.tsx", () => {
    expect(intuitionCode).not.toMatch(/color-mix\s*\(/i);
    expect(perfCode).not.toMatch(/color-mix\s*\(/i);
    expect(intuitionRaw).not.toMatch(/color-mix\s*\(/i);
    expect(perfRaw).not.toMatch(/color-mix\s*\(/i);
  });

  it("18. enforces ZERO .al-glass, ZERO backdrop-blur, ZERO /10|/15|/20 opacity fills, and ZERO dark:bg-*-950/ across BOTH files", () => {
    for (const [label, code] of [
      ["IntuitionSignals.tsx", intuitionCode],
      ["PerformanceCharts.tsx", perfCode],
    ] as const) {
      expect(code, `${label} must have 0 .al-glass`).not.toMatch(AL_GLASS_RE);
      expect(code, `${label} must have 0 backdrop-blur`).not.toMatch(
        BACKDROP_BLUR_RE,
      );
      expect(code, `${label} must have 0 /10|/15|/20`).not.toMatch(
        SLASH_ALPHA_10_15_20_RE,
      );
      expect(code, `${label} must have 0 dark:bg-*-950/`).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
    }
  });

  it("19. verifies solid Light/Dark editorial border, brushed-gold, and gold-ring classes are wired into BOTH files", () => {
    const sharedEditorialTokens = [
      "border-emerald-300",
      "dark:border-emerald-800",
      "border-rose-300",
      "dark:border-rose-800",
      "border-amber-300",
      "dark:border-amber-800",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    ] as const;

    for (const token of sharedEditorialTokens) {
      expect(intuitionCode).toContain(token);
      expect(perfCode).toContain(token);
    }
    expect(intuitionCode).toContain("ring-2 ring-[var(--al-gold)]");
  });

  it("20. enforces ZERO private host paths, ZERO raw/duplicate checkmarks, ZERO useEffect in IntuitionSignals.tsx, and ZERO setState in useEffect in PerformanceCharts.tsx", () => {
    for (const [label, raw] of [
      ["IntuitionSignals.tsx", intuitionRaw],
      ["PerformanceCharts.tsx", perfRaw],
    ] as const) {
      expect(raw, `${label} must not leak Windows user path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${label} must not leak macOS user path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${label} must not leak Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${label} must not leak private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} must not contain double checkmarks`).not.toContain(
        DOUBLE_CHECK,
      );
      expect(raw, `${label} must not contain raw literal checkmarks`).not.toContain(
        "✓",
      );
    }

    expect(intuitionCode).not.toMatch(/\buseEffect\s*\(/);

    const perfEffectBodies = extractUseEffectBodies(perfCode);
    for (const body of perfEffectBodies) {
      expect(body).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });
});
