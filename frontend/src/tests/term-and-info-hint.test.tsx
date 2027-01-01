/**
 * Track 154A — Unit & component tests for `Term`, `resolveTermHref`, and `InfoHint`:
 * - `resolveTermHref`: US ticker deep-linking, lowercase HKEX normalization,
 *   product href preservation, and concept null handling
 * - `Term`: US & HKEX ticker deep-links (`Open 0700.HK Desk`), product link (`Explore`),
 *   `noLink` button mode, concept tooltips, case-insensitive lookups, unknown-term
 *   plain `<span>`, unique React `useId()` `aria-describedby` bindings, and custom `children`
 * - `InfoHint`: default/custom `srLabel`, unique `useId()` `aria-describedby` bindings,
 *   `print:hidden` wrapper, and crisp solid Light/Dark editorial tooltip surface
 * - Static source + rendered DOM zero `.al-glass` and zero `backdrop-blur` guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InfoHint, computeInfoHintCoords } from "@/components/primitives/InfoHint";
import {
  Term,
  computeTermTooltipCoords,
  resolveTermHref,
} from "@/components/primitives/Term";
import { TERMS, type TermDefinition } from "@/lib/terms";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const originalInnerWidth = window.innerWidth;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: originalInnerWidth,
  });
});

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

// ── 1. resolveTermHref ───────────────────────────────────────────────────────

describe("resolveTermHref", () => {
  it("deep-links US ticker terms pointing at /tickers to /tickers?ticker=<SYMBOL>", () => {
    expect(resolveTermHref("NVDA", TERMS.NVDA)).toBe("/tickers?ticker=NVDA");
    expect(resolveTermHref("  nvda  ", TERMS.NVDA)).toBe("/tickers?ticker=NVDA");
  });

  it("normalizes lowercase HKEX ticker symbols and URL-encodes special ticker characters", () => {
    expect(resolveTermHref("0700.hk", TERMS["0700.HK"])).toBe("/tickers?ticker=0700.HK");
    expect(resolveTermHref("  9988.hk ", TERMS["9988.HK"])).toBe("/tickers?ticker=9988.HK");

    const slashTicker: TermDefinition = {
      definition: "Berkshire Hathaway Class B.",
      kind: "ticker",
      href: "/tickers",
    };
    expect(resolveTermHref("brk/b", slashTicker)).toBe("/tickers?ticker=BRK%2FB");
  });

  it("preserves non-ticker product links unchanged (including /supply-chain and /tickers)", () => {
    expect(resolveTermHref("Supply Chain Map", TERMS["Supply Chain Map"])).toBe(
      "/supply-chain",
    );
    expect(resolveTermHref("Decision Desk", TERMS["Decision Desk"])).toBe("/tickers");
    expect(resolveTermHref("Track Record", TERMS["Track Record"])).toBe("/accuracy");
  });

  it("returns null for concept terms without an href", () => {
    expect(resolveTermHref("signal", TERMS.signal)).toBeNull();
    expect(resolveTermHref("Rule 501", TERMS["Rule 501"])).toBeNull();
  });
});

// ── 2. Term ──────────────────────────────────────────────────────────────────

describe("Term", () => {
  it("renders US and HKEX ticker deep-links with al-term-ticker styling and contextual Open <TICKER> Desk CTA", () => {
    const { unmount } = render(<Term name="NVDA" />);

    const nvdaLink = screen.getByRole("link", { name: /NVDA:/i });
    expect(nvdaLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaLink).toHaveClass("al-term", "al-term-ticker");
    expect(nvdaLink).toHaveTextContent("NVDA");

    const nvdaTooltip = screen.getByRole("tooltip");
    expect(nvdaTooltip).toHaveTextContent("Nvidia");
    expect(nvdaTooltip).toHaveTextContent("Open NVDA Desk");
    expect(nvdaTooltip).not.toHaveTextContent("Explore");
    unmount();

    render(<Term name="0700.HK" />);
    const tencentLink = screen.getByRole("link", { name: /0700\.HK:/i });
    expect(tencentLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(tencentLink).toHaveClass("al-term", "al-term-ticker");

    const tencentTooltip = screen.getByRole("tooltip");
    expect(tencentTooltip).toHaveTextContent("Tencent");
    expect(tencentTooltip).toHaveTextContent("Open 0700.HK Desk");
  });

  it("renders non-ticker product links with their original href and generic Explore CTA", () => {
    render(<Term name="Supply Chain Map" />);

    const link = screen.getByRole("link", { name: /Supply Chain Map:/i });
    expect(link).toHaveAttribute("href", "/supply-chain");
    expect(link).toHaveClass("al-term");
    expect(link).not.toHaveClass("al-term-ticker");

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent("Explore");
    expect(tooltip).not.toHaveTextContent("Desk");
  });

  it("renders a keyboard-accessible <button> with no <a> tag and no CTA when noLink is true", () => {
    render(<Term name="NVDA" noLink />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    const button = screen.getByRole("button", { name: /NVDA:/i });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("al-term", "al-term-ticker");

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent("Nvidia");
    expect(tooltip).not.toHaveTextContent("Open NVDA Desk");
    expect(tooltip).not.toHaveTextContent("Explore");
  });

  it("renders concept terms as <button> with role='tooltip' and supports case-insensitive lookups ('rule 501', '0700.hk')", () => {
    const { unmount } = render(<Term name="rule 501" />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    const conceptButton = screen.getByRole("button", { name: /rule 501:/i });
    expect(conceptButton).toHaveClass("al-term");
    expect(conceptButton).not.toHaveClass("al-term-ticker");

    const conceptTooltip = screen.getByRole("tooltip");
    expect(conceptTooltip).toHaveTextContent("Official HKEX spread table");
    unmount();

    render(<Term name="0700.hk" />);
    const hkLink = screen.getByRole("link", { name: /0700\.hk:/i });
    expect(hkLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(hkLink).toHaveClass("al-term", "al-term-ticker");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Open 0700.HK Desk");
  });

  it("renders unknown terms as a plain <span> with zero tooltip, zero button, and zero link", () => {
    const { container } = render(
      <Term name="UNKNOWN_GLOSSARY_TERM" className="custom-plain" />,
    );

    const plainSpan = screen.getByText("UNKNOWN_GLOSSARY_TERM");
    expect(plainSpan.tagName).toBe("SPAN");
    expect(plainSpan).toHaveClass("custom-plain");
    expect(plainSpan).not.toHaveClass("al-term");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container.querySelector("[aria-describedby]")).toBeNull();
  });

  it("binds unique React useId() aria-describedby to each role='tooltip' id across simultaneous instances", () => {
    render(
      <div>
        <Term name="NVDA" />
        <Term name="0700.HK" />
        <Term name="Rule 501" />
      </div>,
    );

    const nvdaLink = screen.getByRole("link", { name: /NVDA:/i });
    const hkLink = screen.getByRole("link", { name: /0700\.HK:/i });
    const ruleButton = screen.getByRole("button", { name: /Rule 501:/i });
    const tooltips = screen.getAllByRole("tooltip");

    expect(tooltips).toHaveLength(3);

    const triggers = [nvdaLink, hkLink, ruleButton];
    const ids = triggers.map((trigger, index) => {
      const describedBy = trigger.getAttribute("aria-describedby");
      expect(describedBy).toBeTruthy();
      expect(tooltips[index]).toHaveAttribute("id", describedBy);
      return describedBy;
    });

    expect(new Set(ids).size).toBe(3);
  });

  it("supports custom children override while preserving deep-link, classes, and solid Light/Dark print:hidden tooltip surface", () => {
    render(
      <Term name="0700.HK" className="tracking-wide">
        Tencent Holdings
      </Term>,
    );

    const link = screen.getByRole("link", { name: /0700\.HK:/i });
    expect(link).toHaveTextContent("Tencent Holdings");
    expect(link).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(link).toHaveClass("al-term", "al-term-ticker", "tracking-wide");

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-white",
      "text-[var(--al-on-surface-muted)]",
      "dark:bg-[#161e2e]",
      "print:hidden",
    );
    expect(tooltip).toHaveTextContent("Open 0700.HK Desk");
  });

  it("clamps computeTermTooltipCoords strictly inside [12px, viewportWidth - 256 - 12px], flips below near top edge, and handles fallback viewport widths", () => {
    const leftEdgeMobile = computeTermTooltipCoords(
      { left: 8, top: 200, bottom: 218, width: 36 },
      390,
    );
    expect(leftEdgeMobile).toEqual({ left: 12, top: 192, placement: "top" });

    const rightTopEdgeMobile = computeTermTooltipCoords(
      { left: 340, top: 64, bottom: 82, width: 42 },
      390,
    );
    expect(rightTopEdgeMobile).toEqual({
      left: 390 - 256 - 12,
      top: 90,
      placement: "bottom",
    });

    const centeredDesktop = computeTermTooltipCoords(
      { left: 600, top: 300, bottom: 320, width: 60 },
      1280,
    );
    expect(centeredDesktop).toEqual({ left: 502, top: 292, placement: "top" });

    const fallbackViewport = computeTermTooltipCoords(
      { left: 960, top: 112, bottom: 130, width: 48 },
      0,
    );
    expect(fallbackViewport).toEqual({
      left: 1024 - 256 - 12,
      top: 104,
      placement: "top",
    });
  });

  it("portals visible normal-case solid tooltip to document.body on hover for linked tickers with zero duplicate IDs and closes on mouseLeave", () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 390,
    });

    render(
      <div className="overflow-hidden uppercase">
        <Term name="0700.HK" />
      </div>,
    );

    const link = screen.getByRole("link", { name: /0700\.HK:/i });
    const describedBy = link.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();

    vi.spyOn(link, "getBoundingClientRect").mockReturnValue({
      left: 16,
      top: 180,
      bottom: 198,
      right: 68,
      width: 52,
      height: 18,
      x: 16,
      y: 180,
      toJSON: () => ({}),
    });

    fireEvent.mouseEnter(link);

    const portalTooltip = screen.getByTestId("term-portal-tooltip");
    expect(portalTooltip.parentElement).toBe(document.body);
    expect(portalTooltip).toHaveAttribute("id", describedBy);
    expect(portalTooltip).toHaveAttribute("data-placement", "top");
    expect(portalTooltip.style.position).toBe("fixed");
    expect(portalTooltip.style.left).toBe("12px");
    expect(portalTooltip.style.top).toBe("172px");
    expect(portalTooltip.style.transform).toBe("translateY(-100%)");
    expect(portalTooltip).toHaveClass(
      "z-[120]",
      "normal-case",
      "tracking-normal",
      "font-normal",
      "text-left",
      "border-[var(--al-outline)]",
      "bg-white",
      "text-[var(--al-on-surface-muted)]",
      "shadow-lg",
      "dark:bg-[#161e2e]",
      "print:hidden",
    );
    expect(portalTooltip).toHaveTextContent("Tencent");
    expect(portalTooltip).toHaveTextContent("Open 0700.HK Desk");
    expect(screen.getAllByRole("tooltip")).toHaveLength(1);
    assertDomHasZeroGlassOrBackdropBlur(portalTooltip);

    fireEvent.mouseLeave(link);
    expect(screen.queryByTestId("term-portal-tooltip")).not.toBeInTheDocument();
    const inlineFallback = screen.getByRole("tooltip");
    expect(inlineFallback).toHaveAttribute("id", describedBy);
    expect(inlineFallback).toHaveClass("sr-only");
  });

  it("portals bottom-placed tooltip on focus near top edge for button triggers and closes on Escape and blur", () => {
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 390,
    });

    render(<Term name="Rule 501" />);

    const btn = screen.getByRole("button", { name: /Rule 501:/i });
    const describedBy = btn.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();

    vi.spyOn(btn, "getBoundingClientRect").mockReturnValue({
      left: 340,
      top: 48,
      bottom: 66,
      right: 384,
      width: 44,
      height: 18,
      x: 340,
      y: 48,
      toJSON: () => ({}),
    });

    fireEvent.focus(btn);

    const portalTooltip = screen.getByTestId("term-portal-tooltip");
    expect(portalTooltip.parentElement).toBe(document.body);
    expect(portalTooltip).toHaveAttribute("id", describedBy);
    expect(portalTooltip).toHaveAttribute("data-placement", "bottom");
    expect(portalTooltip.style.left).toBe(`${390 - 256 - 12}px`);
    expect(portalTooltip.style.top).toBe("74px");
    expect(portalTooltip.style.transform).toBe("");
    expect(screen.getAllByRole("tooltip")).toHaveLength(1);

    fireEvent.keyDown(btn, { key: "Escape" });
    expect(screen.queryByTestId("term-portal-tooltip")).not.toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveAttribute("id", describedBy);

    fireEvent.focus(btn);
    expect(screen.getByTestId("term-portal-tooltip")).toBeInTheDocument();
    fireEvent.blur(btn);
    expect(screen.queryByTestId("term-portal-tooltip")).not.toBeInTheDocument();
  });

  it("closes an open portaled Term tooltip on captured window scroll and resize events and cleans up listeners", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");

    render(<Term name="NVDA" />);
    const link = screen.getByRole("link", { name: /NVDA:/i });

    vi.spyOn(link, "getBoundingClientRect").mockReturnValue({
      left: 200,
      top: 220,
      bottom: 238,
      right: 244,
      width: 44,
      height: 18,
      x: 200,
      y: 220,
      toJSON: () => ({}),
    });

    fireEvent.mouseEnter(link);
    expect(screen.getByTestId("term-portal-tooltip")).toBeInTheDocument();
    const scrollAddCall = addSpy.mock.calls.find(([type]) => type === "scroll");
    expect(scrollAddCall?.[2]).toEqual({ passive: true, capture: true });

    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(screen.queryByTestId("term-portal-tooltip")).not.toBeInTheDocument();
    expect(
      removeSpy.mock.calls.some(
        ([type, , capture]) => type === "scroll" && capture === true,
      ),
    ).toBe(true);

    fireEvent.mouseEnter(link);
    expect(screen.getByTestId("term-portal-tooltip")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(screen.queryByTestId("term-portal-tooltip")).not.toBeInTheDocument();
    expect(removeSpy.mock.calls.some(([type]) => type === "resize")).toBe(true);
  });
});

// ── 3. InfoHint ──────────────────────────────────────────────────────────────

describe("InfoHint", () => {
  it("renders default srLabel ('More information') and supports custom srLabel and className", () => {
    const { unmount } = render(<InfoHint label="Verified against primary SEC filings." />);

    const defaultBtn = screen.getByRole("button", { name: "More information" });
    expect(defaultBtn).toHaveAttribute("type", "button");
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Verified against primary SEC filings.",
    );
    unmount();

    const { container } = render(
      <InfoHint
        label="HKEX minimum tradable share block."
        srLabel="What board lot means"
        className="ml-1.5"
      />,
    );
    expect(
      screen.getByRole("button", { name: "What board lot means" }),
    ).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("ml-1.5");
  });

  it("connects unique useId() aria-describedby to role='tooltip' id across simultaneous instances", () => {
    render(
      <div>
        <InfoHint label="First explanation." srLabel="First hint" />
        <InfoHint label="Second explanation." srLabel="Second hint" />
        <InfoHint label="Third explanation." srLabel="Third hint" />
      </div>,
    );

    const buttons = screen.getAllByRole("button");
    const tooltips = screen.getAllByRole("tooltip");
    expect(buttons).toHaveLength(3);
    expect(tooltips).toHaveLength(3);

    const ids = buttons.map((button, index) => {
      const describedBy = button.getAttribute("aria-describedby");
      expect(describedBy).toBeTruthy();
      expect(tooltips[index]).toHaveAttribute("id", describedBy);
      return describedBy;
    });

    expect(new Set(ids).size).toBe(3);
  });

  it("applies print:hidden on the outer wrapper and crisp solid Light/Dark editorial styling on the tooltip", () => {
    const { container } = render(
      <InfoHint label="Checked against live closing prices 7 days later." />,
    );

    const wrapper = container.firstElementChild;
    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveClass("print:hidden");

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-white",
      "text-[var(--al-on-surface-muted)]",
      "dark:bg-[#161e2e]",
    );
  });

  it("clamps viewport-aware coordinates inside 390px mobile and flips below near top edge", () => {
    const leftEdgeMobile = computeInfoHintCoords(
      { left: 20, top: 200, bottom: 216, width: 16 },
      390,
    );
    expect(leftEdgeMobile.left).toBe(12);
    expect(leftEdgeMobile.placement).toBe("top");
    expect(leftEdgeMobile.top).toBe(192);

    const rightEdgeMobile = computeInfoHintCoords(
      { left: 360, top: 40, bottom: 56, width: 16 },
      390,
    );
    expect(rightEdgeMobile.left).toBe(390 - 224 - 12);
    expect(rightEdgeMobile.placement).toBe("bottom");
    expect(rightEdgeMobile.top).toBe(64);
  });

  it("portals visible normal-case tooltip to document.body on hover/focus with zero duplicate IDs and closes on Escape", () => {
    render(
      <div className="overflow-hidden uppercase">
        <InfoHint
          label="The board's overall lean across desks."
          srLabel='What "Posture" means'
        />
      </div>,
    );

    const btn = screen.getByRole("button", { name: 'What "Posture" means' });
    const describedBy = btn.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();

    vi.spyOn(btn, "getBoundingClientRect").mockReturnValue({
      left: 24,
      top: 180,
      bottom: 196,
      right: 40,
      width: 16,
      height: 16,
      x: 24,
      y: 180,
      toJSON: () => ({}),
    });

    fireEvent.mouseEnter(btn);

    const portalTooltip = screen.getByTestId("info-hint-portal-tooltip");
    expect(portalTooltip.parentElement).toBe(document.body);
    expect(portalTooltip).toHaveAttribute("id", describedBy);
    expect(portalTooltip).toHaveClass("normal-case", "tracking-normal", "font-normal");
    expect(screen.getAllByRole("tooltip")).toHaveLength(1);
    expect(portalTooltip.style.left).toBe("12px");

    fireEvent.keyDown(btn, { key: "Escape" });
    expect(screen.queryByTestId("info-hint-portal-tooltip")).not.toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveAttribute("id", describedBy);
  });
});

// ── 4. Static & DOM Zero-.al-glass / Zero-backdrop-blur Guards ───────────────

describe("Static and DOM zero .al-glass and zero backdrop-blur guards", () => {
  it("enforces zero .al-glass and zero backdrop-blur tokens in Term.tsx and InfoHint.tsx sources", () => {
    const primitiveFiles = [
      "../components/primitives/Term.tsx",
      "../components/primitives/InfoHint.tsx",
    ] as const;

    for (const relPath of primitiveFiles) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      const codeOnly = stripTsxComments(raw);

      expect(codeOnly, `${relPath} must have zero .al-glass`).not.toMatch(/\bal-glass\b/);
      expect(codeOnly, `${relPath} must have zero backdrop-blur`).not.toMatch(
        /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i,
      );
      expect(codeOnly, `${relPath} must use crisp solid editorial surface`).toContain(
        "border-[var(--al-outline)] bg-white",
      );
      expect(codeOnly, `${relPath} must use solid dark tooltip surface`).toContain(
        "dark:bg-[#161e2e]",
      );
      expect(codeOnly, `${relPath} must wire React useId()`).toContain("useId()");
      expect(codeOnly, `${relPath} must wire aria-describedby`).toContain(
        "aria-describedby",
      );
    }
  });

  it("renders zero .al-glass and zero backdrop-blur classes anywhere in the DOM for Term and InfoHint variants", () => {
    const { container } = render(
      <div>
        <Term name="NVDA" />
        <Term name="0700.HK" />
        <Term name="NVDA" noLink />
        <Term name="Supply Chain Map" />
        <Term name="Rule 501" />
        <Term name="UNKNOWN_PLAIN_TEXT" />
        <InfoHint label="Solid editorial info hint." />
      </div>,
    );

    assertDomHasZeroGlassOrBackdropBlur(container);
  });
});
