/**
 * Track 155A — Primitives NaN/Craft Hardening & 110th Vitest Suite:
 * - `RingSVG`: percent & score formats, custom `size`/`max`, warning hue below `warnBelow`
 *   vs gold at/above, `score > max` & negative score clamping, `NaN`/`Infinity`/`-Infinity`
 *   score and `max <= 0`/`NaN`/`Infinity` hardening (zero `NaN` in `strokeDashoffset`,
 *   `aria-label`, or displayed text), and `tabular-nums` SVG text craft
 * - `KpiCard`: label, `tabular-nums` value, optional sub/adornment/`testId`, mobile-safe
 *   `min-w-0 max-w-full`, and solid Light/Dark editorial surface CSS variables
 * - `MetricChip`: label, `tabular-nums` value, optional sub, optional `hint` -> `InfoHint`
 *   with unique `aria-describedby` tooltip ids, and mobile-safe `min-w-0`
 * - Static source + rendered DOM zero `.al-glass` and zero `backdrop-blur` guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { KpiCard } from "@/components/primitives/KpiCard";
import { MetricChip } from "@/components/primitives/MetricChip";
import { RingSVG } from "@/components/primitives/RingSVG";

afterEach(() => {
  cleanup();
});

const FULL_RING_CIRCUMFERENCE = (2 * Math.PI * 64).toFixed(1);

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function assertDomHasZeroGlassOrBackdropBlur(container: HTMLElement): void {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls, `Element <${el.tagName.toLowerCase()}> must have zero .al-glass`).not.toMatch(
      /\bal-glass\b/,
    );
    expect(
      cls,
      `Element <${el.tagName.toLowerCase()}> must have zero backdrop-blur`,
    ).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i);
  }
}

// ── 1. RingSVG ───────────────────────────────────────────────────────────────

describe("RingSVG — craft, formatting & non-finite hardening", () => {
  it("renders default percent format with accurate stroke metrics, aria-label, sub-caption, and tabular-nums SVG text", () => {
    const { container } = render(<RingSVG score={7.5} max={10} />);

    const svg = screen.getByRole("img", { name: "Score 7.5 of 10" });
    expect(svg).toHaveAttribute("width", "144");
    expect(svg).toHaveAttribute("height", "144");
    expect(svg).toHaveAttribute("viewBox", "0 0 144 144");

    const circles = container.querySelectorAll("circle");
    expect(circles).toHaveLength(2);
    expect(circles[0]).toHaveAttribute("stroke", "var(--al-bar-track)");
    expect(circles[1]).toHaveAttribute("stroke", "var(--al-gold)");
    expect(circles[1]).toHaveAttribute("stroke-dasharray", FULL_RING_CIRCUMFERENCE);
    expect(circles[1]).toHaveAttribute(
      "stroke-dashoffset",
      (2 * Math.PI * 64 * 0.25).toFixed(1),
    );

    const texts = container.querySelectorAll("text");
    expect(texts).toHaveLength(2);
    expect(texts[0]).toHaveTextContent("75%");
    expect(texts[0].querySelector("tspan")).toHaveTextContent("%");
    expect(texts[1]).toHaveTextContent("7.5/10");

    for (const textEl of Array.from(texts)) {
      expect(textEl).toHaveClass("tabular-nums");
      expect(textEl.style.fontVariantNumeric).toBe("tabular-nums");
    }
  });

  it("supports score format without percent tspan and respects custom size, max, and className", () => {
    const { container } = render(
      <RingSVG score={4.5} max={5} size={96} format="score" className="custom-ring" />,
    );

    expect(container.firstElementChild).toHaveClass("custom-ring");

    const svg = screen.getByRole("img", { name: "Score 4.5 of 5" });
    expect(svg).toHaveAttribute("width", "96");
    expect(svg).toHaveAttribute("height", "96");

    const circles = container.querySelectorAll("circle");
    expect(circles[1]).toHaveAttribute(
      "stroke-dashoffset",
      (2 * Math.PI * 64 * 0.1).toFixed(1),
    );

    const texts = container.querySelectorAll("text");
    expect(texts[0]).toHaveTextContent("4.5");
    expect(texts[0].querySelector("tspan")).toBeNull();
    expect(texts[1]).toHaveTextContent("4.5/5");
  });

  it("switches ring stroke between bearish below warnBelow and gold at or above warnBelow", () => {
    const cases: Array<{ score: number; warnBelow?: number; expectedStroke: string }> = [
      { score: 3.9, expectedStroke: "var(--al-bearish)" },
      { score: 4, expectedStroke: "var(--al-gold)" },
      { score: 6.5, warnBelow: 7, expectedStroke: "var(--al-bearish)" },
      { score: 7, warnBelow: 7, expectedStroke: "var(--al-gold)" },
    ];

    for (const { score, warnBelow, expectedStroke } of cases) {
      const { container, unmount } = render(
        <RingSVG score={score} max={10} warnBelow={warnBelow} />,
      );
      const circles = container.querySelectorAll("circle");
      expect(circles[1]).toHaveAttribute("stroke", expectedStroke);
      unmount();
    }
  });

  it("clamps ring arc to 100% (strokeDashoffset 0.0) when score exceeds max", () => {
    const { container } = render(<RingSVG score={15} max={10} />);

    const svg = screen.getByRole("img", { name: "Score 15 of 10" });
    expect(svg).toBeInTheDocument();

    const circles = container.querySelectorAll("circle");
    expect(circles[1]).toHaveAttribute("stroke", "var(--al-gold)");
    expect(circles[1]).toHaveAttribute("stroke-dashoffset", "0.0");

    const texts = container.querySelectorAll("text");
    expect(texts[0]).toHaveTextContent("100%");
    expect(texts[1]).toHaveTextContent("15/10");
  });

  it("clamps negative scores to 0 across arc offset, aria-label, displayed value, and sub-caption", () => {
    const { container, unmount } = render(<RingSVG score={-4.2} max={10} />);

    expect(screen.getByRole("img", { name: "Score 0 of 10" })).toBeInTheDocument();
    const circles = container.querySelectorAll("circle");
    expect(circles[1]).toHaveAttribute("stroke", "var(--al-bearish)");
    expect(circles[1]).toHaveAttribute("stroke-dashoffset", FULL_RING_CIRCUMFERENCE);

    const texts = container.querySelectorAll("text");
    expect(texts[0]).toHaveTextContent("0%");
    expect(texts[1]).toHaveTextContent("0/10");
    expect(container.innerHTML).not.toContain("-4.2");
    unmount();

    const scoreMode = render(<RingSVG score={-3} max={10} format="score" />);
    const scoreTexts = scoreMode.container.querySelectorAll("text");
    expect(scoreTexts[0]).toHaveTextContent("0");
    expect(scoreTexts[1]).toHaveTextContent("0/10");
  });

  it("hardens NaN, Infinity, and -Infinity scores so strokeDashoffset, aria-label, and text never emit NaN or Infinity", () => {
    const nonFiniteScores = [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    for (const badScore of nonFiniteScores) {
      for (const format of ["percent", "score"] as const) {
        const { container, unmount } = render(
          <RingSVG score={badScore} max={10} format={format} />,
        );

        const svg = screen.getByRole("img", { name: "Score 0 of 10" });
        expect(svg).toBeInTheDocument();

        const circles = container.querySelectorAll("circle");
        expect(circles[1]).toHaveAttribute("stroke", "var(--al-bearish)");
        expect(circles[1]).toHaveAttribute("stroke-dashoffset", FULL_RING_CIRCUMFERENCE);

        const texts = container.querySelectorAll("text");
        expect(texts[0]).toHaveTextContent(format === "percent" ? "0%" : "0");
        expect(texts[1]).toHaveTextContent("0/10");
        expect(container.innerHTML).not.toMatch(/\bNaN\b|Infinity/);

        unmount();
      }
    }
  });

  it("hardens max <= 0, NaN, and Infinity by falling back to safeMax = 1 with zero NaN output", () => {
    const invalidMaxValues = [
      0,
      -5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    for (const badMax of invalidMaxValues) {
      const { container, unmount } = render(<RingSVG score={0.5} max={badMax} />);

      expect(screen.getByRole("img", { name: "Score 0.5 of 1" })).toBeInTheDocument();
      const circles = container.querySelectorAll("circle");
      expect(circles[1]).toHaveAttribute(
        "stroke-dashoffset",
        (2 * Math.PI * 64 * 0.5).toFixed(1),
      );

      const texts = container.querySelectorAll("text");
      expect(texts[0]).toHaveTextContent("50%");
      expect(texts[1]).toHaveTextContent("0.5/1");
      expect(container.innerHTML).not.toMatch(/\bNaN\b|Infinity/);

      unmount();
    }
  });

  it("hardens simultaneous non-finite score, max, and size without emitting NaN in any SVG attribute", () => {
    const { container } = render(
      <RingSVG
        score={Number.NaN}
        max={Number.NaN}
        size={Number.NaN}
        format="score"
      />,
    );

    const svg = screen.getByRole("img", { name: "Score 0 of 1" });
    expect(svg).toHaveAttribute("width", "144");
    expect(svg).toHaveAttribute("height", "144");

    const circles = container.querySelectorAll("circle");
    expect(circles[1]).toHaveAttribute("stroke-dashoffset", FULL_RING_CIRCUMFERENCE);

    const texts = container.querySelectorAll("text");
    expect(texts[0]).toHaveTextContent("0");
    expect(texts[1]).toHaveTextContent("0/1");
    expect(container.innerHTML).not.toMatch(/\bNaN\b|Infinity/);
  });
});

// ── 2. KpiCard ───────────────────────────────────────────────────────────────

describe("KpiCard — calm-luxury solid editorial surface & props", () => {
  it("renders label, tabular-nums value, optional sub, and optional adornment", () => {
    render(
      <KpiCard
        label="Direction accuracy"
        value="72.4%"
        sub="18/25 checked"
        adornment={<span data-testid="kpi-pill">Verified</span>}
        testId="kpi-direction"
      />,
    );

    const card = screen.getByTestId("kpi-direction");
    expect(card).toBeInTheDocument();

    const labelEl = screen.getByText("Direction accuracy");
    expect(labelEl).toHaveClass("al-eyebrow");

    const valueEl = screen.getByText("72.4%");
    expect(valueEl).toHaveClass("tabular-nums", "font-heading", "font-extrabold");

    expect(screen.getByText("18/25 checked")).toBeInTheDocument();
    const adornment = screen.getByTestId("kpi-pill");
    expect(adornment.parentElement).toHaveClass("shrink-0");
  });

  it("supports optional testId and cleanly omits data-testid, sub, and adornment when unset", () => {
    const { container, unmount } = render(<KpiCard label="Open calls" value="14" />);

    const root = container.firstElementChild;
    expect(root).not.toBeNull();
    expect(root?.hasAttribute("data-testid")).toBe(false);
    expect(screen.getByText("Open calls")).toBeInTheDocument();
    expect(screen.getByText("14")).toBeInTheDocument();
    expect(root?.querySelector(".shrink-0")).toBeNull();
    expect(root?.children).toHaveLength(2);
    unmount();

    render(<KpiCard label="Open calls" value="14" testId="kpi-open-calls" />);
    expect(screen.getByTestId("kpi-open-calls")).toBeInTheDocument();
  });

  it("applies mobile-safe min-w-0 max-w-full and solid Light/Dark editorial surface tokens", () => {
    render(<KpiCard label="Hit rate" value="66.7%" testId="kpi-surface" />);

    const card = screen.getByTestId("kpi-surface");
    expect(card).toHaveClass(
      "min-w-0",
      "max-w-full",
      "rounded-[var(--al-radius-card)]",
      "border",
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-card)]",
      "[--al-surface-card:#ffffff]",
      "dark:[--al-surface-card:#161e2e]",
      "shadow-[var(--al-shadow-premium)]",
    );
  });

  it("merges custom className while preserving solid Light/Dark surface variables and mobile guards", () => {
    render(
      <KpiCard
        label="Portfolio beta"
        value="1.12"
        className="al-magnetic-card h-full"
        testId="kpi-custom-class"
      />,
    );

    const card = screen.getByTestId("kpi-custom-class");
    expect(card).toHaveClass(
      "al-magnetic-card",
      "h-full",
      "min-w-0",
      "max-w-full",
      "[--al-surface-card:#ffffff]",
      "dark:[--al-surface-card:#161e2e]",
    );
  });
});

// ── 3. MetricChip ────────────────────────────────────────────────────────────

describe("MetricChip — tabular & mobile craft with InfoHint", () => {
  it("renders label, tabular-nums value, optional sub, and mobile-safe min-w-0 container", () => {
    const { container } = render(
      <MetricChip label="P/E Ratio" value="31.4x" sub="Forward 12m" />,
    );

    const chip = container.firstElementChild;
    expect(chip).not.toBeNull();
    expect(chip).toHaveClass("al-metric-chip", "min-w-0");

    const label = screen.getByText("P/E Ratio");
    expect(label).toHaveClass("al-metric-chip-label");

    const value = screen.getByText("31.4x");
    expect(value).toHaveClass("al-metric-chip-value", "tabular-nums");

    const sub = screen.getByText("Forward 12m");
    expect(sub).toHaveClass("al-metric-chip-sub");
  });

  it("omits sub and InfoHint trigger when unset and forwards custom className", () => {
    const { container } = render(
      <MetricChip label="Coverage" value="94%" className="shrink-0" />,
    );

    const chip = container.firstElementChild;
    expect(chip).toHaveClass("al-metric-chip", "min-w-0", "shrink-0");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(container.querySelector(".al-metric-chip-sub")).toBeNull();
  });

  it("renders InfoHint with accessible srLabel and matching aria-describedby tooltip when hint is provided", () => {
    render(
      <MetricChip
        label="Win Rate"
        value="68.0%"
        hint="Share of directional calls verified right after 7 days."
      />,
    );

    const trigger = screen.getByRole("button", { name: 'What "Win Rate" means' });
    const tooltip = screen.getByRole("tooltip");
    const describedBy = trigger.getAttribute("aria-describedby");

    expect(describedBy).toBeTruthy();
    expect(tooltip).toHaveAttribute("id", describedBy);
    expect(tooltip).toHaveTextContent(
      "Share of directional calls verified right after 7 days.",
    );
  });

  it("generates unique aria-describedby tooltip ids across simultaneous MetricChip hints", () => {
    render(
      <div>
        <MetricChip label="RSI-14" value="58.2" hint="14-day relative strength index." />
        <MetricChip label="Beta" value="1.18" hint="Sensitivity vs S&P 500 benchmark." />
        <MetricChip label="Sharpe" value="1.64" hint="Excess return per unit of volatility." />
      </div>,
    );

    const triggers = screen.getAllByRole("button");
    const tooltips = screen.getAllByRole("tooltip");
    expect(triggers).toHaveLength(3);
    expect(tooltips).toHaveLength(3);

    const ids = triggers.map((trigger, index) => {
      const describedBy = trigger.getAttribute("aria-describedby");
      expect(describedBy).toBeTruthy();
      expect(tooltips[index]).toHaveAttribute("id", describedBy);
      return describedBy;
    });

    expect(new Set(ids).size).toBe(3);
  });
});

// ── 4. Static & DOM Zero-.al-glass / Zero-backdrop-blur Guards ───────────────

describe("Static & DOM zero .al-glass and zero backdrop-blur guards", () => {
  it("enforces zero .al-glass and zero backdrop-blur statically across RingSVG.tsx, KpiCard.tsx, and MetricChip.tsx", () => {
    const targets = [
      "../components/primitives/RingSVG.tsx",
      "../components/primitives/KpiCard.tsx",
      "../components/primitives/MetricChip.tsx",
    ] as const;

    for (const relPath of targets) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      const codeOnly = stripTsxComments(raw);

      expect(codeOnly, `${relPath} must have zero .al-glass`).not.toMatch(/\bal-glass\b/);
      expect(codeOnly, `${relPath} must have zero backdrop-blur`).not.toMatch(
        /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i,
      );
    }

    const ringSource = fs.readFileSync(
      path.resolve(__dirname, "../components/primitives/RingSVG.tsx"),
      "utf8",
    );
    expect(ringSource).toContain("Number.isFinite");
    expect(ringSource).toContain("tabular-nums");

    const kpiSource = fs.readFileSync(
      path.resolve(__dirname, "../components/primitives/KpiCard.tsx"),
      "utf8",
    );
    expect(kpiSource).toContain("min-w-0 max-w-full");
    expect(kpiSource).toContain("border border-[var(--al-outline)] bg-[var(--al-surface-card)]");
    expect(kpiSource).toContain("[--al-surface-card:#ffffff] dark:[--al-surface-card:#161e2e]");
    expect(kpiSource).toContain("shadow-[var(--al-shadow-premium)]");

    const chipSource = fs.readFileSync(
      path.resolve(__dirname, "../components/primitives/MetricChip.tsx"),
      "utf8",
    );
    expect(chipSource).toContain("min-w-0");
    expect(chipSource).toContain("tabular-nums");
  });

  it("renders zero .al-glass and zero backdrop-blur classes anywhere in the DOM across RingSVG, KpiCard, and MetricChip variants", () => {
    const { container } = render(
      <div>
        <RingSVG score={8.2} max={10} />
        <RingSVG score={2.5} max={10} format="score" />
        <RingSVG score={Number.NaN} max={0} />
        <KpiCard
          label="Accuracy"
          value="75.0%"
          sub="12/16 calls"
          adornment={<span>OK</span>}
          testId="guard-kpi"
        />
        <KpiCard label="Active" value="9" />
        <MetricChip
          label="Conviction"
          value="4.2/5"
          sub="High"
          hint="Weighted analyst conviction across active cards."
        />
        <MetricChip label="Signals" value="18" />
      </div>,
    );

    assertDomHasZeroGlassOrBackdropBlur(container);
  });
});
