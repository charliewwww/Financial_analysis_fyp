/**
 * Cycle 208 — Track 208C (`259th` Vitest Suite, 20 focused tests):
 * `BuyRealityCheckModal` & `TradeDisciplinePlanner` Concise Copy,
 * Solid Brushed-Gold Contrast & Mobile `390×844` Polish:
 * - `BuyRealityCheckModal`: solid opaque Light/Dark modal, verdict banners, status badges,
 *   Your Book Impact tiles & warning chips (US + HKEX `0700.HK` board-lot check), brushed-gold
 *   active sizing/limit/privacy/pin/trap/flags controls, concise disclaimer, mobile `390×844`
 *   width & wrap safety (`min-w-0 max-w-[calc(100vw-1.5rem)]`), and `al-print-hide print:hidden`
 * - `TradeDisciplinePlanner`: concise subtitle, solid opaque Light/Dark root & sub-cards,
 *   solid semantic verdict/guardrail/warning/regime/flight-check surfaces, USD & HKEX `0700.HK`
 *   board-lot math, brushed-gold active sizing/risk/anchor/fees/privacy/alert/cautions pills,
 *   solid gap-stress & profit-ladder strips, and mobile `390×844` wrap + print hygiene
 * - Combined DOM + source guards: zero translucent semantic backgrounds
 *   (`bg-(?:red|rose|amber|emerald)-500/10`, `dark:bg-(?:emerald|amber|rose)-950/60`,
 *   `bg-[var(--al-surface-card)]/65`), zero `.al-glass`, zero `backdrop-blur`, zero nested
 *   interactive controls (`a button, button a`), zero synchronous `setState` in `useEffect`,
 *   zero duplicate checkmarks, and zero private paths/handles
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";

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

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

const GOLD_ACTIVE_PILL_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const COMPONENT_FILES = [
  "../components/BuyRealityCheckModal.tsx",
  "../components/TradeDisciplinePlanner.tsx",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const TRANSLUCENT_SEMANTIC_RE =
  /\b(?:dark:)?bg-(?:red|rose|amber|emerald)-(?:500\/10|950\/60)\b/;
const TRANSLUCENT_SURFACE_RE = /\bbg-\[var\(--al-surface-card\)\]\/65\b/;

function countWords(text: string | null | undefined): number {
  const cleaned = (text ?? "").replace(/[—–·→←↗]/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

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

function stripAsyncThenCallbacks(code: string): string {
  let out = "";
  let i = 0;
  while (i < code.length) {
    const match = /^\.then\s*\(/.exec(code.slice(i));
    if (match) {
      let idx = i + match[0].length;
      let depth = 1;
      while (idx < code.length && depth > 0) {
        const ch = code[idx];
        if (ch === "(") depth += 1;
        else if (ch === ")") depth -= 1;
        idx += 1;
      }
      i = idx;
      continue;
    }
    out += code[i];
    i += 1;
  }
  return out;
}

function assertGoldActiveClasses(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of GOLD_ACTIVE_PILL_CLASSES) {
    expect(cls).toContain(token);
  }
}

function assertZeroGlassBlurOrTranslucentInDom(root: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  expect(root.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
    expect(cls).not.toMatch(TRANSLUCENT_SEMANTIC_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SURFACE_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertNoDuplicateCheckmarkInButtons(root: HTMLElement): void {
  const doubleGlyph = ["✓", "✓"].join("");
  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const text = btn.textContent ?? "";
    expect(text).not.toContain(doubleGlyph);
    if (text.includes("✓")) {
      const svgs = Array.from(btn.querySelectorAll("svg"));
      const hasCheckSvg = svgs.some((svg) =>
        (svg.getAttribute("class") ?? "").includes("lucide-check"),
      );
      expect(hasCheckSvg).toBe(false);
    }
  }
}

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    spot: 200,
    sma20: 195,
    sma50: 192,
    support: 190,
    resistance: 220,
    rsi14: 54.2,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

function resetAllStores(): void {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  document.body.style.overflow = "";
}

beforeEach(() => {
  resetAllStores();
  vi.mocked(api.fetchMarketCatalysts).mockReset();
  vi.mocked(api.fetchMarketFx).mockReset();
  vi.mocked(api.fetchMarketRegime).mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  resetAllStores();
});

// ── 1. BuyRealityCheckModal Solid Surfaces, Brushed Gold & Mobile Polish (8 tests) ─

describe("BuyRealityCheckModal concise copy, solid surfaces, brushed-gold contrast & mobile/print polish", () => {
  it("1. renders solid opaque Light/Dark modal, GO emerald verdict surface, solid PASS badges, and concise disclaimer", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal.className).toContain("bg-white");
    expect(modal.className).toContain("dark:bg-[#161e2e]");

    const verdict = screen.getByTestId("buy-check-verdict");
    expect(verdict).toHaveAttribute("data-verdict", "GO");
    expect(verdict.className).toContain("bg-emerald-50");
    expect(verdict.className).toContain("dark:bg-[#0d241b]");

    for (const id of ["chase", "rr", "event", "lot", "desk"] as const) {
      const badge = screen.getByTestId(`buy-check-status-${id}`);
      expect(badge.className).toContain("bg-emerald-50");
      expect(badge.className).toContain("dark:bg-[#0d241b]");
      expect(badge.className).not.toContain("dark:bg-emerald-950/60");
    }

    const disclaimer = screen.getByTestId("buy-check-disclaimer");
    expect(disclaimer).toHaveTextContent(
      "Math-only discipline gate — not financial advice.",
    );
    expect(countWords(disclaimer.textContent)).toBeLessThanOrEqual(8);
  });

  it("2. renders solid opaque amber WAIT_PULLBACK and rose DO_NOT_CHASE banners plus solid caution/fail status badges", () => {
    const { rerender } = render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={144}
        sma20={138}
        sma50={130}
        stop={130}
        target={175}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    const waitBanner = screen.getByTestId("buy-check-verdict");
    expect(waitBanner).toHaveAttribute("data-verdict", "WAIT_PULLBACK");
    expect(waitBanner.className).toContain("bg-amber-50");
    expect(waitBanner.className).toContain("dark:bg-[#241d0c]");

    const cautionBadge = screen.getByTestId("buy-check-status-chase");
    expect(cautionBadge.className).toContain("bg-amber-50");
    expect(cautionBadge.className).toContain("dark:bg-[#241d0c]");
    expect(cautionBadge.className).not.toContain("dark:bg-amber-950/60");

    rerender(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    const chaseBanner = screen.getByTestId("buy-check-verdict");
    expect(chaseBanner).toHaveAttribute("data-verdict", "DO_NOT_CHASE");
    expect(chaseBanner.className).toContain("bg-rose-50");
    expect(chaseBanner.className).toContain("dark:bg-[#2a1219]");

    const failBadge = screen.getByTestId("buy-check-status-chase");
    expect(failBadge.className).toContain("bg-rose-50");
    expect(failBadge.className).toContain("dark:bg-[#2a1219]");
    expect(failBadge.className).not.toContain("dark:bg-rose-950/60");
  });

  it("3. verifies HKEX 0700.HK board-lot check across solid PASS (HK$20k) and GO (HK$50k) verdicts", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent Holdings"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );

    expect(screen.getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "GO",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "100 sh (1 lot)",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "HK$15,900 buffer",
    );

    // Switch to HK$20k preset (< 1 lot HK$34,100) -> solid rose PASS banner & solid rose lot badge
    const hk20kBtn = screen.getByTestId("buy-check-preset-20000");
    fireEvent.click(hk20kBtn);
    assertGoldActiveClasses(hk20kBtn);

    const passBanner = screen.getByTestId("buy-check-verdict");
    expect(passBanner).toHaveAttribute("data-verdict", "PASS");
    expect(passBanner.className).toContain("bg-rose-50");
    expect(passBanner.className).toContain("dark:bg-[#2a1219]");
    expect(screen.getByTestId("buy-check-status-lot").className).toContain(
      "dark:bg-[#2a1219]",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "Need HK$34,100 for 1 min lot (100 sh)",
    );
  });

  it("4. applies exact solid brushed-gold active contrast to budget preset, limit preset, Hide $, Pin to Stalk, and Flags Only pills", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    // Active budget preset ($5k default) and active limit preset (Recommended)
    assertGoldActiveClasses(screen.getByTestId("buy-check-preset-5000"));
    assertGoldActiveClasses(
      screen.getByTestId("buy-check-limit-preset-recommended"),
    );

    // Activate $10k preset, -2% Dip preset, Hide $, Pin to Stalk, and Flags Only
    const preset10k = screen.getByTestId("buy-check-preset-10000");
    const dip2Btn = screen.getByTestId("buy-check-limit-preset-dip-2pct");
    const privacyBtn = screen.getByTestId("buy-check-privacy-btn");
    const pinBtn = screen.getByTestId("buy-check-pin-btn");
    const flagsBtn = screen.getByTestId("buy-check-flags-only-btn");

    fireEvent.click(preset10k);
    fireEvent.click(dip2Btn);
    fireEvent.click(privacyBtn);
    fireEvent.click(pinBtn);
    fireEvent.click(flagsBtn);

    for (const activePill of [
      preset10k,
      dip2Btn,
      privacyBtn,
      pinBtn,
      flagsBtn,
    ]) {
      assertGoldActiveClasses(activePill);
    }
    expect(pinBtn.className).not.toContain("bg-[var(--al-gold-container)]");
  });

  it("5. styles armed Set Pullback Alert with solid brushed-gold contrast and Log Plan with solid emerald and zero duplicate checkmarks", () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    const armBtn = screen.getByTestId("buy-check-arm-trap-btn");
    const logBtn = screen.getByTestId("buy-check-log-plan-btn");

    fireEvent.click(armBtn);
    assertGoldActiveClasses(armBtn);
    expect(armBtn).toHaveTextContent("✓ Trap Armed (3)");
    expect(armBtn.className).not.toContain("bg-[var(--al-gold-container)]");

    fireEvent.click(logBtn);
    expect(logBtn).toHaveTextContent("✓ Logged");
    expect(logBtn.className).toContain("bg-emerald-50");
    expect(logBtn.className).toContain("dark:bg-[#0d241b]");
    expect(logBtn.className).not.toContain("dark:bg-emerald-950/60");
    // Single checkmark only: no <Check /> SVG alongside literal ✓
    expect(logBtn.querySelectorAll("svg")).toHaveLength(0);
    assertNoDuplicateCheckmarkInButtons(
      screen.getByTestId("buy-reality-check-modal"),
    );
  });

  it("6. renders solid opaque Your Book Impact tiles and amber cap/tech-cluster warning chips with non-nested Portfolio link", () => {
    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 140,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 40,
      avgCost: 400,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 2_000 });

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    const impactSection = screen.getByTestId("buy-check-portfolio-impact");
    expect(impactSection.className).toContain("bg-slate-50");
    expect(impactSection.className).toContain("dark:bg-[#0f172a]");

    const capWarning = screen.getByTestId("buy-check-impact-cap-warning");
    const techWarning = screen.getByTestId("buy-check-impact-tech-warning");
    for (const chip of [capWarning, techWarning]) {
      expect(chip.className).toContain("bg-amber-50");
      expect(chip.className).toContain("dark:bg-[#241d0c]");
      expect(chip.className).not.toContain("dark:bg-amber-950/60");
    }

    const portfolioLink = screen.getByTestId("buy-check-portfolio-link");
    expect(portfolioLink.tagName).toBe("A");
    expect(portfolioLink).toHaveAttribute("href", "/portfolio");
    expect(portfolioLink.closest("button")).toBeNull();
    assertZeroNestedInteractives(impactSection);
  });

  it("7. enforces 390×844 mobile width clamp and wrap safety across modal container, toolbar, and action rows", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal.className).toContain("min-w-0");
    expect(modal.className).toContain("max-w-[calc(100vw-1.5rem)]");
    expect(modal.className).toContain("w-[calc(100vw-24px)]");
    expect(modal.className).toContain("sm:max-w-2xl");

    for (const testId of [
      "buy-check-limit-presets",
      "buy-check-criteria-toolbar",
      "buy-check-footer-actions",
      "buy-check-utility-actions",
    ]) {
      const container = screen.getByTestId(testId);
      expect(container.className).toContain("min-w-0");
      expect(container.className).toContain("max-w-full");
      expect(container.className).toContain("flex-wrap");
    }
  });

  it("8. enforces al-print-hide print:hidden across portal wrapper, modal container, and interactive buttons", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    const portalOverlay = modal.parentElement!;
    expect(portalOverlay.className).toContain("al-print-hide");
    expect(portalOverlay.className).toContain("print:hidden");

    const printHiddenEls = [
      modal,
      screen.getByTestId("buy-check-privacy-btn"),
      screen.getByTestId("buy-check-pin-btn"),
      screen.getByTestId("buy-check-flags-only-btn"),
      screen.getByTestId("buy-check-footer-actions"),
      screen.getByTestId("buy-check-arm-trap-btn"),
      screen.getByTestId("buy-check-log-plan-btn"),
      screen.getByTestId("buy-check-share-card-btn"),
      screen.getByTestId("buy-check-utility-actions"),
      screen.getByTestId("buy-check-save-note-btn"),
      screen.getByTestId("buy-check-copy-btn"),
      screen.getByTestId("buy-check-ask-flags-btn"),
    ];

    for (const el of printHiddenEls) {
      expect(el.className).toContain("al-print-hide");
      expect(el.className).toContain("print:hidden");
    }
  });
});

// ── 2. TradeDisciplinePlanner Solid Surfaces, Brushed Gold & Dual-Market Polish (8 tests) ─

describe("TradeDisciplinePlanner concise copy, solid surfaces, brushed-gold active pills & mobile safety", () => {
  it("9. renders solid opaque Light/Dark root card, concise subtitle, solid sub-cards, and exact USD risk/stop/target metrics", () => {
    renderPlanner();

    const root = screen.getByTestId("trade-discipline-planner");
    expect(root.className).toContain("bg-white");
    expect(root.className).toContain("dark:bg-[#161e2e]");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");

    const subtitle = screen.getByTestId("trade-planner-subtitle");
    expect(subtitle).toHaveTextContent(
      "Limit entry, hard stop, and sizing math.",
    );
    expect(countWords(subtitle.textContent)).toBeLessThanOrEqual(8);

    // Exact USD risk/stop/target metrics ($25k × 1% = $250 ÷ $10 = 25 sh)
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "25 shares (20.0%)",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -$250 (-1.0%)",
    );
    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent(
      "+$500 (2.0:1 R)",
    );

    const guardrail = screen.getByTestId("guardrail-evidence");
    expect(guardrail.className).toContain("bg-slate-50");
    expect(guardrail.className).toContain("dark:bg-[#0f172a]");
  });

  it("10. calculates HKEX 0700.HK board-lot sizing with solid HKEX pills and solid amber min-lot recovery warning", () => {
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 56,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    const lotPill = screen.getByTestId("trade-planner-hkex-lot-pill");
    const tickBadge = screen.getByTestId("planner-hkex-tick-badge");
    expect(lotPill).toHaveTextContent(
      "HKEX Board Lot · 100 sh/lot · ~HK$52,000/lot",
    );
    expect(lotPill.className).toContain("bg-slate-50");
    expect(lotPill.className).toContain("dark:bg-[#0f172a]");
    expect(tickBadge.className).toContain("bg-slate-50");
    expect(tickBadge.className).toContain("dark:bg-[#0f172a]");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "100 sh (1 lot) · 20.8%",
    );

    // Switch to HK$100k preset -> solid amber 1-lot minimum warning
    const presetGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    const hk100kBtn = within(presetGroup).getByRole("button", {
      name: "HK$100k",
    });
    fireEvent.click(hk100kBtn);
    assertGoldActiveClasses(hk100kBtn);

    const minLotWarning = screen.getByTestId(
      "trade-planner-hkex-min-lot-warning",
    );
    expect(minLotWarning.className).toContain("bg-amber-50");
    expect(minLotWarning.className).toContain("dark:bg-[#241d0c]");
    expect(minLotWarning.className).toContain("min-w-0");
    expect(minLotWarning.className).toContain("max-w-full");
  });

  it("11. renders solid opaque emerald, amber, and rose semantic surfaces across verdict, earnings guard, regime pill, stop warning, and flight check", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-25",
          days_to_earnings: 5,
          is_earnings_estimate: true,
          eps_estimate_avg: 2.5,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "Elevated volatility.",
      vix_level: 28.4,
      indices: [],
    });

    const { rerender } = renderPlanner();

    // Solid emerald verdict badge
    const verdict = screen.getByTestId("trade-planner-verdict");
    expect(verdict.className).toContain("bg-emerald-50");
    expect(verdict.className).toContain("dark:bg-[#0d241b]");

    // Solid amber earnings guard & flight check caution strip + solid rose risk_off regime pill
    const earningsGuard = await screen.findByTestId("planner-earnings-guard");
    expect(earningsGuard.className).toContain("bg-amber-50");
    expect(earningsGuard.className).toContain("dark:bg-[#241d0c]");

    const regimePill = await screen.findByTestId("planner-regime-pill");
    expect(regimePill.className).toContain("bg-rose-50");
    expect(regimePill.className).toContain("dark:bg-[#2a1219]");

    const flightCheck = screen.getByTestId("planner-flight-check");
    expect(flightCheck).toHaveAttribute("data-verdict", "caution");
    expect(flightCheck.className).toContain("bg-amber-50");
    expect(flightCheck.className).toContain("dark:bg-[#241d0c]");

    // Invalid entry (spot <= stop) -> solid rose stop warning & Hold Off verdict
    rerender(
      <TradeDisciplinePlanner
        ticker="NVDA"
        currencyPrefix="$"
        spot={185}
        sma20={190}
        sma50={192}
        support={190}
        resistance={220}
        rsi14={54.2}
        consensusSignal="BULLISH"
        evidenceScorePct={88}
      />,
    );
    const stopWarning = screen.getByTestId("trade-planner-stop-warning");
    expect(stopWarning.className).toContain("bg-rose-50");
    expect(stopWarning.className).toContain("dark:bg-[#2a1219]");
    expect(screen.getByTestId("trade-planner-verdict").className).toContain(
      "bg-rose-50",
    );
    expect(screen.getByTestId("trade-planner-verdict").className).toContain(
      "dark:bg-[#2a1219]",
    );
  });

  it("12. applies exact solid brushed-gold active contrast to Account Size, Max Risk %, and Entry Anchor preset pills", () => {
    renderPlanner();

    const accountGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    const riskGroup = screen.getByRole("group", {
      name: /max risk per trade/i,
    });
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });

    const btn25k = within(accountGroup).getByRole("button", { name: "$25k" });
    const btn50k = within(accountGroup).getByRole("button", { name: "$50k" });
    const btnRisk1 = within(riskGroup).getByRole("button", { name: /1\.0%/i });
    const btnRisk2 = within(riskGroup).getByRole("button", { name: /2\.0%/i });
    const btnSpot = within(anchorGroup).getByRole("button", { name: "Spot" });
    const btnSma20 = within(anchorGroup).getByRole("button", {
      name: "20d SMA",
    });

    // Initial active defaults use solid brushed gold; inactive use solid opaque white/navy
    for (const activeBtn of [btn25k, btnRisk1, btnSpot]) {
      assertGoldActiveClasses(activeBtn);
    }
    for (const inactiveBtn of [btn50k, btnRisk2, btnSma20]) {
      expect(inactiveBtn.className).toContain("bg-white");
      expect(inactiveBtn.className).toContain("dark:bg-[#161e2e]");
      expect(inactiveBtn.className).not.toContain("bg-[#fef9eb]");
    }

    // Switching presets transfers exact brushed-gold contrast cleanly
    fireEvent.click(btn50k);
    fireEvent.click(btnRisk2);
    fireEvent.click(btnSma20);

    for (const activeBtn of [btn50k, btnRisk2, btnSma20]) {
      assertGoldActiveClasses(activeBtn);
    }
    expect(btn25k.className).not.toContain("bg-[#fef9eb]");
    expect(btnRisk1.className).not.toContain("bg-[#fef9eb]");
    expect(btnSpot.className).not.toContain("bg-[#fef9eb]");
  });

  it("13. applies exact solid brushed-gold active contrast to Hide $, Est. Fees, Cautions Only, and armed Arm Level Alerts controls", async () => {
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "Elevated VIX.",
      vix_level: 27.1,
      indices: [],
    });

    renderPlanner();

    const privacyBtn = screen.getByTestId("planner-privacy-toggle-btn");
    const feeBtn = screen.getByTestId("planner-fee-toggle");
    const armBtn = screen.getByTestId("trade-planner-arm-alerts-btn");
    const cautionsBtn = await screen.findByTestId(
      "planner-flight-cautions-btn",
    );

    fireEvent.click(privacyBtn);
    fireEvent.click(feeBtn);
    fireEvent.click(armBtn);
    fireEvent.click(cautionsBtn);

    for (const activeBtn of [privacyBtn, feeBtn, armBtn, cautionsBtn]) {
      assertGoldActiveClasses(activeBtn);
    }
    expect(armBtn.getAttribute("style")).toBeNull();
  });

  it("14. renders solid opaque gap-stress strip (zero /65 translucency), fee-reality tiles, and profit-ladder cards", () => {
    renderPlanner();

    const gapStrip = screen.getByTestId("planner-gap-stress-strip");
    expect(gapStrip.className).toContain("bg-slate-50");
    expect(gapStrip.className).toContain("dark:bg-[#0f172a]");
    expect(gapStrip.className).not.toMatch(TRANSLUCENT_SURFACE_RE);

    fireEvent.click(screen.getByTestId("planner-fee-toggle"));
    const feeStrip = screen.getByTestId("planner-fee-reality-strip");
    expect(feeStrip.className).toContain("bg-white");
    expect(feeStrip.className).toContain("dark:bg-[#161e2e]");

    for (const tileId of [
      "planner-fee-roundtrip",
      "planner-fee-breakeven",
      "planner-fee-net-loss",
      "planner-fee-net-rr",
    ]) {
      const tile = screen.getByTestId(tileId);
      expect(tile.className).toContain("bg-slate-50");
      expect(tile.className).toContain("dark:bg-[#0f172a]");
    }

    for (const rungId of [
      "planner-r-ladder-1r",
      "planner-r-ladder-2r",
      "planner-r-ladder-3r",
    ]) {
      const rung = screen.getByTestId(rungId);
      expect(rung.className).toContain("bg-slate-50");
      expect(rung.className).toContain("dark:bg-[#0f172a]");
    }
  });

  it("15. preserves BEARISH defensive reference labeling, zero NaN/Infinity safety, and solid opaque collapsed ribbon", () => {
    renderPlanner({
      consensusSignal: "BEARISH",
      direction: "SHORT",
    });

    const root = screen.getByTestId("trade-discipline-planner");
    expect(root).toHaveTextContent(
      "Defensive Reference Math (Avoid Long Until Turn)",
    );
    expect(screen.getByTestId("guardrail-direction")).toHaveAttribute(
      "data-status",
      "flag",
    );
    expect(root.textContent).not.toMatch(/NaN|Infinity/);

    fireEvent.click(screen.getByRole("button", { name: /hide/i }));
    const collapsed = screen.getByTestId("trade-planner-collapsed-summary");
    expect(collapsed.className).toContain("bg-slate-50");
    expect(collapsed.className).toContain("dark:bg-[#0f172a]");
    expect(collapsed.className).toContain("min-w-0");
    expect(collapsed.className).toContain("max-w-full");
    expect(collapsed.className).toContain("flex-wrap");
  });

  it("16. enforces 390×844 mobile wrap/clamp classes and al-print-hide print:hidden across interactive TradeDisciplinePlanner controls", async () => {
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "Elevated VIX.",
      vix_level: 26.5,
      indices: [],
    });

    renderPlanner();
    const defensiveBtn = await screen.findByTestId(
      "planner-regime-defensive-btn",
    );
    const cautionsBtn = screen.getByTestId("planner-flight-cautions-btn");

    for (const groupName of [
      /account size presets/i,
      /max risk per trade/i,
      /entry anchor/i,
    ]) {
      const group = screen.getByRole("group", { name: groupName });
      expect(group.className).toContain("min-w-0");
      expect(group.className).toContain("max-w-full");
      expect(group.className).toContain("flex-wrap");
    }

    const printHiddenButtons = [
      screen.getByTestId("planner-privacy-toggle-btn"),
      screen.getByTestId("planner-fee-toggle"),
      defensiveBtn,
      cautionsBtn,
      screen.getByTestId("planner-log-journal-btn"),
      screen.getByTestId("trade-planner-arm-alerts-btn"),
      screen.getByTestId("planner-save-note-btn"),
      screen.getByTestId("planner-ask-chat-btn"),
      screen.getByTestId("planner-copy-ticket-btn"),
      screen.getByTestId("planner-share-card-btn"),
    ];

    for (const btn of printHiddenButtons) {
      expect(btn.className).toContain("al-print-hide");
      expect(btn.className).toContain("print:hidden");
    }
  });
});

// ── 3. Combined Cross-Component DOM & Source Craft / Effect / Privacy Guards (4 tests) ─

describe("Combined BuyRealityCheckModal + TradeDisciplinePlanner DOM & source craft guards", () => {
  it("17. enforces zero translucent semantic backgrounds (bg-*-500/10, dark:bg-*-950/60, surface-card/65) across source files and rendered DOMs", async () => {
    for (const relPath of COMPONENT_FILES) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(code, `${relPath} must have zero translucent semantic bg`).not.toMatch(
        TRANSLUCENT_SEMANTIC_RE,
      );
      expect(code, `${relPath} must have zero translucent card bg`).not.toMatch(
        TRANSLUCENT_SURFACE_RE,
      );
    }

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 140,
      currency: "USD",
    });

    const { container } = render(
      <>
        <BuyRealityCheckModal
          open
          onClose={vi.fn()}
          ticker="NVDA"
          companyName="NVIDIA"
          spot={150}
          sma20={139.31}
          sma50={130}
          stop={130}
          target={178}
          consensusSignal="BULLISH"
          evidencePct={86}
          daysToEarnings={9}
        />
        <TradeDisciplinePlanner
          ticker="NVDA"
          currencyPrefix="$"
          spot={200}
          sma20={195}
          sma50={192}
          support={190}
          resistance={220}
          rsi14={54.2}
          consensusSignal="BULLISH"
          evidenceScorePct={88}
        />
      </>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("planner-flight-check")).toBeInTheDocument();
    });

    assertZeroGlassBlurOrTranslucentInDom(container);
    assertZeroGlassBlurOrTranslucentInDom(
      screen.getByTestId("buy-reality-check-modal"),
    );
  });

  it("18. enforces 100% zero .al-glass, zero backdrop-blur, and zero nested interactive controls across both components", () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const relPath of COMPONENT_FILES) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(code).not.toMatch(glassRe);
      expect(code).not.toMatch(blurRe);
    }

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 50,
      avgCost: 140,
      currency: "USD",
    });

    const { container } = render(
      <>
        <BuyRealityCheckModal
          open
          onClose={vi.fn()}
          ticker="NVDA"
          companyName="NVIDIA"
          spot={140}
          sma20={138}
          sma50={130}
          stop={130}
          target={165}
          consensusSignal="BULLISH"
          evidencePct={86}
          daysToEarnings={35}
        />
        <TradeDisciplinePlanner
          ticker="NVDA"
          currencyPrefix="$"
          spot={200}
          sma20={195}
          sma50={192}
          support={190}
          resistance={220}
          rsi14={54.2}
          consensusSignal="BULLISH"
          evidenceScorePct={88}
        />
      </>,
    );

    // Log a trade so the Journal link renders inside TradeDisciplinePlanner too
    fireEvent.click(screen.getByTestId("planner-log-journal-btn"));

    const modal = screen.getByTestId("buy-reality-check-modal");
    assertZeroGlassBlurOrTranslucentInDom(container);
    assertZeroGlassBlurOrTranslucentInDom(modal);
    assertZeroNestedInteractives(container);
    assertZeroNestedInteractives(modal);
  });

  it("19. enforces zero setState in BuyRealityCheckModal useEffect hooks and zero synchronous top-level setState inside TradeDisciplinePlanner useEffect hooks", () => {
    const modalCode = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/BuyRealityCheckModal.tsx"),
        "utf8",
      ),
    );
    const modalEffects = extractUseEffectBodies(modalCode);
    expect(modalEffects.length).toBeGreaterThanOrEqual(1);
    for (const body of modalEffects) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    const plannerCode = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/TradeDisciplinePlanner.tsx"),
        "utf8",
      ),
    );
    const plannerEffects = extractUseEffectBodies(plannerCode);
    expect(plannerEffects.length).toBeGreaterThanOrEqual(1);
    for (const body of plannerEffects) {
      // Strip balanced .then(...) async promise callbacks and assert zero synchronous setState
      const withoutAsyncThen = stripAsyncThenCallbacks(body);
      expect(withoutAsyncThen).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("20. enforces zero duplicate checkmarks across rendered states and zero private paths or handles in source files", () => {
    const doubleCheck = ["✓", "✓"].join("");

    for (const relPath of COMPONENT_FILES) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(doubleCheck);
    }

    const { container } = render(
      <>
        <BuyRealityCheckModal
          open
          onClose={vi.fn()}
          ticker="NVDA"
          companyName="NVIDIA"
          spot={140}
          sma20={138}
          sma50={130}
          stop={130}
          target={165}
          consensusSignal="BULLISH"
          evidencePct={86}
          daysToEarnings={35}
        />
        <TradeDisciplinePlanner
          ticker="NVDA"
          currencyPrefix="$"
          spot={200}
          sma20={195}
          sma50={192}
          support={190}
          resistance={220}
          rsi14={54.2}
          consensusSignal="BULLISH"
          evidenceScorePct={88}
        />
      </>,
    );

    // Trigger logged/saved/armed button feedback states across both components
    fireEvent.click(screen.getByTestId("buy-check-arm-trap-btn"));
    fireEvent.click(screen.getByTestId("buy-check-log-plan-btn"));
    fireEvent.click(screen.getByTestId("buy-check-save-note-btn"));
    fireEvent.click(screen.getByTestId("planner-log-journal-btn"));
    fireEvent.click(screen.getByTestId("planner-save-note-btn"));
    fireEvent.click(screen.getByTestId("planner-r-ladder-arm-all-btn"));

    assertNoDuplicateCheckmarkInButtons(container);
    assertNoDuplicateCheckmarkInButtons(
      screen.getByTestId("buy-reality-check-modal"),
    );
  });
});
