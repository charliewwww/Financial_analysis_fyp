/**
 * Cycle 216 — Track 216A (`279th` Vitest Suite, 20 focused tests):
 * `TradeDisciplinePlanner` & `ScaledEntryTrancheCard` Zero `color-mix(` Solid
 * Light/Dark Editorial Polish:
 *
 * - Block 1: `TradeDisciplinePlanner` Behavioral RTL Tests (8 tests):
 *   1. Solid opaque Light/Dark root card, solid emerald verdict/guardrail/flight-check
 *      borders (`border-emerald-300 dark:border-emerald-800`), and zero `color-mix` in DOM.
 *   2. Solid brushed-gold active contrast across Account Size, Max Risk %, Entry Anchor,
 *      `Hide $`, and `Est. Fees` controls.
 *   3. Solid emerald confirmation (`border-emerald-300 dark:border-emerald-800`, zero
 *      `color-mix`) on `Copy Ticket`, `Copy Broker Order Plan`, `Copy Bracket`, and
 *      `Log to Journal`, with zero duplicate checkmarks.
 *   4. Solid emerald confirmation on `Save Note` & `Save as Default`, plus solid gold
 *      `border-[var(--al-gold)]` (zero `color-mix`) on 1R/2R/3R `Arm` & `Arm All (1R–3R)`.
 *   5. Solid opaque amber (`border-amber-300 dark:border-amber-800`) and rose
 *      (`border-rose-300 dark:border-rose-800`) semantic surfaces across earnings guard,
 *      risk-off regime pill, flight check caution strip, and invalid stop warning.
 *   6. HKEX `0700.HK` (`HK$`, `100 sh/lot`) board-lot parity, solid amber 1-lot minimum
 *      warning on `HK$100k`, and 1-click recovery clearing back to `100 sh (1 lot)`.
 *   7. Mobile `390×844` wrap/clamp safety (`min-w-0 max-w-full flex-wrap`) and
 *      `al-print-hide print:hidden` hygiene across interactive controls.
 *   8. Zero nested interactive controls (`a button, button a, a a, button button`) and
 *      zero `.al-glass` / `backdrop-blur` across planner, journal link, and mounted card.
 * - Block 2: `ScaledEntryTrancheCard` Behavioral RTL Tests (8 tests):
 *   9. Solid opaque summary tiles (`scaled-entry-max-loss-tile` with `border-emerald-300
 *      dark:border-emerald-800 bg-white dark:bg-[#161e2e]`) and solid brushed-gold
 *      tranche badges (`T1`–`T3` with `border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]`).
 *  10. Solid brushed-gold active contrast across all 3 pill bars: tranche split presets
 *      (`50 / 50`, `40 / 35 / 25`, `25 / 35 / 40`), ladder spacing (`Tight 0.7×`, `Std 1.0×`,
 *      `Deep 1.35×`), and partial-fill (`T1 Only`, `T1+T2`, `All Filled`).
 *  11. Solid brushed-gold armed feedback on `Arm All Tranches` and solid emerald
 *      confirmation (`border-emerald-300 dark:border-emerald-800`, zero `color-mix`) on
 *      `Arm Pullback Entry` with level-alerts persistence.
 *  12. Solid emerald confirmation (`border-emerald-300 dark:border-emerald-800`, zero
 *      `color-mix`, zero duplicate checkmarks) on `Copy Broker Ladder`, `Copy Limit Sheet`,
 *      `Save Ladder to Note`, and `Log Plan` / `Log Fill`.
 *  13. `Hide $` privacy mode with solid brushed-gold toggle and zero dollar leaks on
 *      screen or in copied Broker Ladder / Limit Sheet.
 *  14. HKEX `0700.HK` board-lot parity (`100 sh/lot`), Rule 501 tick-snap hints across
 *      `Tight` / `Std` / `Deep`, and solid amber `scaled-entry-hkex-lot-note` (`border-amber-300
 *      bg-amber-50 dark:border-amber-800 dark:bg-[#241d0c]`) when below 1 lot.
 *  15. Mobile `390×844` wrap/clamp safety (`min-w-0 max-w-full flex-wrap`) and
 *      `al-print-hide print:hidden` across spacing bar, partial-fill bar, and footer.
 *  16. Zero nested interactives, zero `.al-glass` / `backdrop-blur`, zero duplicate
 *      checkmarks, and zero `color-mix` across US LONG, US SHORT, and HKEX expanded states.
 * - Block 3: Static Source Hygiene Guards on BOTH Components (4 tests):
 *  17. Zero `color-mix(` occurrences across BOTH `TradeDisciplinePlanner.tsx` and
 *      `ScaledEntryTrancheCard.tsx`.
 *  18. Zero `.al-glass` and zero `backdrop-blur` across BOTH components.
 *  19. Zero translucent `/10`, `/15`, `/20` Tailwind opacity utilities and zero
 *      `dark:bg-*-950/` across BOTH components.
 *  20. Zero private host paths, zero duplicate checkmarks (`✓✓`), and presence of solid
 *      Light/Dark editorial border tokens across BOTH components.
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
  ScaledEntryTrancheCard,
  type ScaledEntryTrancheCardProps,
} from "@/components/ScaledEntryTrancheCard";
import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";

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

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const PLANNER_PATH = path.join(COMPONENTS_ROOT, "TradeDisciplinePlanner.tsx");
const TRANCHE_PATH = path.join(COMPONENTS_ROOT, "ScaledEntryTrancheCard.tsx");
const OWNED_PATHS = [PLANNER_PATH, TRANCHE_PATH] as const;

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const FORBIDDEN_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const COLOR_MIX_RE = /color-mix\s*\(/i;
const TRANSLUCENT_SLASH_OPACITY_RE =
  /(?:bg|border|text|ring|from|to|via)-[a-z0-9-]+\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertGoldActive(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of GOLD_ACTIVE_CLASSES) {
    expect(cls).toContain(token);
  }
}

function assertZeroColorMixGlassBlurInDom(root: HTMLElement): void {
  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(cls).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SLASH_OPACITY_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertNoDuplicateCheckmarkInButtons(root: HTMLElement): void {
  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const text = btn.textContent ?? "";
    expect(text).not.toContain(DOUBLE_CHECK);
    if (text.includes("✓")) {
      const svgs = Array.from(btn.querySelectorAll("svg"));
      const hasCheckSvg = svgs.some((svg) =>
        (svg.getAttribute("class") ?? "").includes("lucide-check"),
      );
      expect(hasCheckSvg).toBe(false);
    }
  }
}

function readStoredAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as LevelAlertRule[]) : [];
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

function renderUsTrancheCard(
  overrides: Partial<ScaledEntryTrancheCardProps> = {},
) {
  const props: ScaledEntryTrancheCardProps = {
    ticker: "NVDA",
    companyName: "NVIDIA",
    currencyPrefix: "$",
    entryPrice: 200,
    stopPrice: 190,
    targetPrice: 220,
    maxRiskDollars: 250,
    maxPositionDollars: 25_000,
    isHkex: false,
    direction: "LONG",
    preferredBroker: "IBKR",
    ...overrides,
  };
  return render(<ScaledEntryTrancheCard {...props} />);
}

function renderHkTrancheCard(
  overrides: Partial<ScaledEntryTrancheCardProps> = {},
) {
  const props: ScaledEntryTrancheCardProps = {
    ticker: "0700.HK",
    currencyPrefix: "HK$",
    entryPrice: 341,
    stopPrice: 334.4,
    targetPrice: 359.2,
    maxRiskDollars: 2_500,
    maxPositionDollars: 250_000,
    isHkex: true,
    boardLot: 100,
    direction: "LONG",
    preferredBroker: "Futu / Moomoo",
    ...overrides,
  };
  return render(<ScaledEntryTrancheCard {...props} />);
}

function resetStores(): void {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
}

beforeEach(() => {
  resetStores();
  vi.mocked(api.fetchMarketCatalysts).mockReset();
  vi.mocked(api.fetchMarketFx).mockReset();
  vi.mocked(api.fetchMarketRegime).mockReset();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetStores();
});

// ── Block 1: TradeDisciplinePlanner Behavioral RTL Tests (8 tests) ───────────

describe("TradeDisciplinePlanner zero color-mix solid editorial polish", () => {
  it("1. renders solid opaque Light/Dark root card, solid emerald verdict/guardrail/flight-check borders, and zero color-mix in planner + tranche DOM", () => {
    renderPlanner();

    const root = screen.getByTestId("trade-discipline-planner");
    expect(root.className).toContain("bg-white");
    expect(root.className).toContain("dark:bg-[#161e2e]");

    const verdict = screen.getByTestId("trade-planner-verdict");
    expect(verdict).toHaveAttribute("data-verdict-status", "pass");
    expect(verdict.className).toContain("border-emerald-300");
    expect(verdict.className).toContain("dark:border-emerald-800");
    expect(verdict.className).toContain("bg-emerald-50");
    expect(verdict.className).toContain("dark:bg-[#0d241b]");

    const flightCheck = screen.getByTestId("planner-flight-check");
    expect(flightCheck).toHaveAttribute("data-verdict", "clear");
    expect(flightCheck.className).toContain("border-emerald-300");
    expect(flightCheck.className).toContain("dark:border-emerald-800");
    expect(flightCheck.className).toContain("bg-emerald-50");
    expect(flightCheck.className).toContain("dark:bg-[#0d241b]");

    // Expand mounted ScaledEntryTrancheCard too so both are checked in DOM
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    assertZeroColorMixGlassBlurInDom(root);
  });

  it("2. applies solid brushed-gold active contrast across Account Size, Max Risk %, Entry Anchor, Hide $, and Est. Fees controls", () => {
    renderPlanner();

    const accountGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    const riskGroup = screen.getByRole("group", {
      name: /max risk per trade/i,
    });
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });

    assertGoldActive(within(accountGroup).getByRole("button", { name: "$25k" }));
    assertGoldActive(within(riskGroup).getByRole("button", { name: /1\.0%/i }));
    assertGoldActive(within(anchorGroup).getByRole("button", { name: "Spot" }));

    const btn50k = within(accountGroup).getByRole("button", { name: "$50k" });
    const btn2Pct = within(riskGroup).getByRole("button", { name: /2\.0%/i });
    const btnSma20 = within(anchorGroup).getByRole("button", {
      name: "20d SMA",
    });
    const privacyBtn = screen.getByTestId("planner-privacy-toggle-btn");
    const feeBtn = screen.getByTestId("planner-fee-toggle");

    fireEvent.click(btn50k);
    fireEvent.click(btn2Pct);
    fireEvent.click(btnSma20);
    fireEvent.click(privacyBtn);
    fireEvent.click(feeBtn);

    for (const activeControl of [
      btn50k,
      btn2Pct,
      btnSma20,
      privacyBtn,
      feeBtn,
    ]) {
      assertGoldActive(activeControl);
      expect(activeControl.getAttribute("style") ?? "").not.toMatch(
        COLOR_MIX_RE,
      );
    }
  });

  it("3. renders solid emerald confirmation borders with zero color-mix on Copy Ticket, Copy Broker Order Plan, Copy Bracket, and Log to Journal", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderPlanner();
    const root = screen.getByTestId("trade-discipline-planner");

    const copyTicketBtn = screen.getByTestId("planner-copy-ticket-btn");
    const copyPlanBtn = screen.getByRole("button", {
      name: /copy broker order plan/i,
    });
    const copyBracketBtn = screen.getByTestId("planner-copy-bracket-btn");
    const logBtn = screen.getByTestId("planner-log-journal-btn");

    await act(async () => {
      fireEvent.click(copyTicketBtn);
      fireEvent.click(copyPlanBtn);
      fireEvent.click(copyBracketBtn);
      fireEvent.click(logBtn);
    });

    expect(copyTicketBtn).toHaveTextContent("✓ Copied ticket");
    expect(copyTicketBtn.className).toContain("border-emerald-300");
    expect(copyTicketBtn.className).toContain("dark:border-emerald-800");
    expect(copyTicketBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    for (const solidBtn of [copyPlanBtn, copyBracketBtn, logBtn]) {
      expect(solidBtn.className).toContain("border-emerald-300");
      expect(solidBtn.className).toContain("dark:border-emerald-800");
      expect(solidBtn.className).toContain("bg-emerald-50");
      expect(solidBtn.className).toContain("dark:bg-[#0d241b]");
      expect(solidBtn.getAttribute("style")).toBeNull();
    }

    expect(readTradeJournal()).toHaveLength(1);
    assertNoDuplicateCheckmarkInButtons(root);
    assertZeroColorMixGlassBlurInDom(root);
  });

  it("4. renders solid emerald borders on Save Note & Save as Default and solid gold border on 1R/2R/3R Arm & Arm All with zero color-mix", () => {
    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.0,
      preferredBroker: "IBKR",
    });

    renderPlanner();
    const root = screen.getByTestId("trade-discipline-planner");

    // Trigger Save as Default button by changing account size preset
    const accountGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    fireEvent.click(within(accountGroup).getByRole("button", { name: "$50k" }));

    const saveDefaultBtn = screen.getByTestId("planner-save-default-btn");
    const saveNoteBtn = screen.getByTestId("planner-save-note-btn");
    const arm1rBtn = screen.getByTestId("planner-r-ladder-arm-1r");
    const armAllBtn = screen.getByTestId("planner-r-ladder-arm-all-btn");

    fireEvent.click(saveDefaultBtn);
    fireEvent.click(saveNoteBtn);
    fireEvent.click(arm1rBtn);

    expect(saveDefaultBtn).toHaveTextContent("✓ Saved Default");
    expect(saveDefaultBtn.className).toContain("border-emerald-300");
    expect(saveDefaultBtn.className).toContain("dark:border-emerald-800");
    expect(saveDefaultBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    expect(saveNoteBtn).toHaveTextContent("Saved");
    expect(saveNoteBtn.className).toContain("border-emerald-300");
    expect(saveNoteBtn.className).toContain("dark:border-emerald-800");
    expect(saveNoteBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    expect(arm1rBtn).toHaveAttribute("data-armed", "true");
    expect(arm1rBtn.className).toContain("border-[var(--al-gold)]");
    expect(arm1rBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    fireEvent.click(armAllBtn);
    expect(armAllBtn).toHaveAttribute("data-armed", "true");
    expect(armAllBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
    assertNoDuplicateCheckmarkInButtons(root);
  });

  it("5. renders solid opaque amber and rose editorial borders across earnings guard, risk-off regime pill, flight caution strip, and stop warning", async () => {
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

    const earningsGuard = await screen.findByTestId("planner-earnings-guard");
    expect(earningsGuard.className).toContain("border-amber-300");
    expect(earningsGuard.className).toContain("dark:border-amber-800");
    expect(earningsGuard.className).toContain("bg-amber-50");
    expect(earningsGuard.className).toContain("dark:bg-[#241d0c]");

    const regimePill = await screen.findByTestId("planner-regime-pill");
    expect(regimePill.className).toContain("border-rose-300");
    expect(regimePill.className).toContain("dark:border-rose-800");
    expect(regimePill.className).toContain("bg-rose-50");
    expect(regimePill.className).toContain("dark:bg-[#2a1219]");

    const flightCheck = screen.getByTestId("planner-flight-check");
    expect(flightCheck.className).toContain("border-amber-300");
    expect(flightCheck.className).toContain("dark:border-amber-800");

    // Invalid entry (spot <= stop) -> solid rose stop warning & verdict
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
    expect(stopWarning.className).toContain("border-rose-300");
    expect(stopWarning.className).toContain("dark:border-rose-800");
    expect(stopWarning.className).toContain("bg-rose-50");
    expect(stopWarning.className).toContain("dark:bg-[#2a1219]");
  });

  it("6. preserves HKEX 0700.HK board-lot parity, solid amber 1-lot warning on HK$100k, and 1-click recovery back to 100 sh (1 lot)", () => {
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

    const root = screen.getByTestId("trade-discipline-planner");
    expect(screen.getByTestId("trade-planner-hkex-lot-pill")).toHaveTextContent(
      "HKEX Board Lot · 100 sh/lot · ~HK$52,000/lot",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "100 sh (1 lot) · 20.8%",
    );

    // Switch to HK$100k -> solid amber min-lot warning with 1-click capital recovery
    const presetGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    fireEvent.click(
      within(presetGroup).getByRole("button", { name: "HK$100k" }),
    );

    const minLotWarning = screen.getByTestId(
      "trade-planner-hkex-min-lot-warning",
    );
    expect(minLotWarning.className).toContain("border-amber-300");
    expect(minLotWarning.className).toContain("dark:border-amber-800");
    expect(minLotWarning.className).toContain("bg-amber-50");
    expect(minLotWarning.className).toContain("dark:bg-[#241d0c]");

    fireEvent.click(screen.getByTestId("hkex-recover-capital"));
    expect(
      screen.queryByTestId("trade-planner-hkex-min-lot-warning"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "100 sh (1 lot)",
    );

    assertZeroColorMixGlassBlurInDom(root);
  });

  it("7. enforces 390×844 mobile wrap/clamp classes and al-print-hide print:hidden across interactive TradeDisciplinePlanner controls", () => {
    renderPlanner();

    const root = screen.getByTestId("trade-discipline-planner");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");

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

    const flightCheck = screen.getByTestId("planner-flight-check");
    expect(flightCheck.className).toContain("min-w-0");
    expect(flightCheck.className).toContain("max-w-full");
    expect(flightCheck.className).toContain("flex-wrap");

    for (const testId of [
      "planner-privacy-toggle-btn",
      "planner-fee-toggle",
      "planner-copy-bracket-btn",
      "planner-r-ladder-arm-all-btn",
      "planner-log-journal-btn",
      "trade-planner-arm-alerts-btn",
      "planner-save-note-btn",
      "planner-ask-chat-btn",
      "planner-copy-ticket-btn",
      "planner-share-card-btn",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("al-print-hide");
      expect(btn.className).toContain("print:hidden");
    }
  });

  it("8. enforces zero nested interactive controls and zero .al-glass / backdrop-blur across planner, journal link, and mounted scaled entry card", () => {
    renderPlanner();
    const root = screen.getByTestId("trade-discipline-planner");

    // Surface journal link + expanded scaled entry panel
    fireEvent.click(screen.getByTestId("planner-log-journal-btn"));
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const journalLink = screen.getByTestId("planner-journal-link");
    expect(journalLink.tagName).toBe("A");
    expect(journalLink).toHaveAttribute("href", "/profile#trade-journal");

    assertZeroNestedInteractives(root);
    assertZeroColorMixGlassBlurInDom(root);
  });
});

// ── Block 2: ScaledEntryTrancheCard Behavioral RTL Tests (8 tests) ───────────

describe("ScaledEntryTrancheCard zero color-mix solid editorial polish", () => {
  it("9. renders solid opaque summary tiles and brushed-gold tranche badges with zero color-mix in DOM", () => {
    renderUsTrancheCard();
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    const maxLossTile = screen.getByTestId("scaled-entry-max-loss-tile");
    expect(maxLossTile.className).toContain("border-emerald-300");
    expect(maxLossTile.className).toContain("dark:border-emerald-800");
    expect(maxLossTile.className).toContain("bg-white");
    expect(maxLossTile.className).toContain("dark:bg-[#161e2e]");
    expect(maxLossTile.getAttribute("style")).toBeNull();

    for (const idx of [1, 2, 3]) {
      const badge = screen.getByTestId(`scaled-entry-tranche-badge-${idx}`);
      assertGoldActive(badge);
      expect(badge.getAttribute("style")).toBeNull();
    }

    assertZeroColorMixGlassBlurInDom(card);
  });

  it("10. applies solid brushed-gold active contrast across tranche split, ladder spacing, and partial-fill pill bars", () => {
    renderUsTrancheCard();

    // Default All-In pill is brushed gold
    assertGoldActive(screen.getByTestId("scaled-entry-preset-single"));

    // Split presets: 50/50, 40/35/25, 25/35/40
    for (const presetId of [
      "split_50_50",
      "pyramid_40_35_25",
      "dip_25_35_40",
    ] as const) {
      const pill = screen.getByTestId(`scaled-entry-preset-${presetId}`);
      fireEvent.click(pill);
      assertGoldActive(pill);
      expect(pill).toHaveAttribute("aria-pressed", "true");
    }

    // Ladder spacing: Tight 0.7× / Std 1.0× / Deep 1.35×
    assertGoldActive(screen.getByTestId("tranche-spacing-standard"));
    for (const mode of ["tight", "deep", "standard"] as const) {
      const spacingPill = screen.getByTestId(`tranche-spacing-${mode}`);
      fireEvent.click(spacingPill);
      assertGoldActive(spacingPill);
      expect(spacingPill).toHaveAttribute("aria-pressed", "true");
    }

    // Partial-fill: T1 Only / T1+T2 / All Filled
    assertGoldActive(screen.getByTestId("tranche-fill-sim-all"));
    const fill1 = screen.getByTestId("tranche-fill-sim-1");
    const fill2 = screen.getByTestId("tranche-fill-sim-2");
    const fillAll = screen.getByTestId("tranche-fill-sim-all");

    fireEvent.click(fill1);
    assertGoldActive(fill1);
    fireEvent.click(fill2);
    assertGoldActive(fill2);
    fireEvent.click(fillAll);
    assertGoldActive(fillAll);
  });

  it("11. styles armed Arm All Tranches in solid brushed-gold and armed Arm Pullback Entry in solid emerald with zero color-mix", () => {
    renderUsTrancheCard();
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    const armAllBtn = screen.getByTestId("tranche-arm-all-btn");
    const armPullbackBtn = screen.getByTestId("scaled-entry-arm-alerts-btn");

    fireEvent.click(armPullbackBtn);
    expect(armPullbackBtn).toHaveAttribute("data-armed", "true");
    expect(armPullbackBtn).toHaveTextContent("✓ Entry Alert Armed");
    expect(armPullbackBtn.className).toContain("border-emerald-300");
    expect(armPullbackBtn.className).toContain("dark:border-emerald-800");
    expect(armPullbackBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    fireEvent.click(armAllBtn);
    expect(armAllBtn).toHaveAttribute("data-armed", "true");
    expect(armAllBtn).toHaveTextContent("All 3 Armed");
    assertGoldActive(armAllBtn);
    expect(readStoredAlerts().length).toBeGreaterThanOrEqual(3);

    assertZeroColorMixGlassBlurInDom(card);
    assertNoDuplicateCheckmarkInButtons(card);
  });

  it("12. renders solid emerald confirmation with zero color-mix and zero duplicate checkmarks on Copy Broker Ladder, Copy Limit Sheet, Save Note, and Log Plan", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderUsTrancheCard();
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    const ladderBtn = screen.getByTestId("tranche-copy-broker-ladder-btn");
    const copySheetBtn = screen.getByTestId("scaled-entry-copy-btn");
    const saveNoteBtn = screen.getByTestId("tranche-save-note-btn");
    const logBtn = screen.getByTestId("tranche-log-journal-btn");

    await act(async () => {
      fireEvent.click(ladderBtn);
      fireEvent.click(copySheetBtn);
      fireEvent.click(saveNoteBtn);
      fireEvent.click(logBtn);
    });

    expect(ladderBtn).toHaveTextContent("Ladder Copied");
    expect(ladderBtn.className).toContain("border-emerald-300");
    expect(ladderBtn.className).toContain("dark:border-emerald-800");
    expect(ladderBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    expect(copySheetBtn).toHaveTextContent("✓ Copied Tranches");
    expect(copySheetBtn.className).toContain("border-emerald-300");
    expect(copySheetBtn.className).toContain("dark:border-emerald-800");
    expect(copySheetBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    expect(saveNoteBtn).toHaveTextContent("Saved to Note");
    expect(saveNoteBtn.className).toContain("border-emerald-300");
    expect(saveNoteBtn.className).toContain("dark:border-emerald-800");
    expect(saveNoteBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    expect(logBtn).toHaveTextContent("Logged");
    expect(logBtn.className).toContain("bg-emerald-50");
    expect(logBtn.className).toContain("dark:bg-[#0d241b]");
    expect(logBtn.getAttribute("style")).toBeNull();

    expect(readTradeJournal()).toHaveLength(1);
    assertNoDuplicateCheckmarkInButtons(card);
    assertZeroColorMixGlassBlurInDom(card);
  });

  it("13. enforces Hide $ privacy mode with solid brushed-gold toggle and zero dollar leaks on screen or copied outputs", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderUsTrancheCard();
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    const privacyBtn = screen.getByTestId("tranche-privacy-toggle-btn");
    fireEvent.click(privacyBtn);

    assertGoldActive(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(screen.getByTestId("scaled-entry-total-capital")).toHaveTextContent(
      "Capital ••••",
    );
    expect(screen.getByTestId("scaled-entry-max-loss")).toHaveTextContent(
      "-••••",
    );

    for (const leaked of ["$7,274", "$244", "$250", "$2,000"]) {
      expect(card.textContent).not.toContain(leaked);
    }

    await act(async () => {
      fireEvent.click(screen.getByTestId("tranche-copy-broker-ladder-btn"));
      fireEvent.click(screen.getByTestId("scaled-entry-copy-btn"));
    });

    expect(writeText.mock.calls[0][0] as string).toContain("MAX LOSS ≤ [Hidden]");
    expect(writeText.mock.calls[1][0] as string).toContain(
      "Total Capital: [Hidden]",
    );
    assertZeroColorMixGlassBlurInDom(card);
  });

  it("14. preserves HKEX 0700.HK board-lot parity, Rule 501 tick-snap hints, and solid amber below-1-lot notice with zero color-mix", () => {
    const view = renderHkTrancheCard({ snapHkexTicks: true });
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    expect(screen.getByTestId("scaled-entry-total-size")).toHaveTextContent(
      "400 sh (4 lots)",
    );

    for (const mode of ["tight", "standard", "deep"] as const) {
      fireEvent.click(screen.getByTestId(`tranche-spacing-${mode}`));
      for (const idx of [1, 2, 3]) {
        const row = screen.getByTestId(`scaled-entry-tranche-${idx}`);
        const snapped = Number(row.getAttribute("data-hkex-snapped-price"));
        expect(isValidHkexTick(snapped)).toBe(true);
      }
    }
    assertZeroColorMixGlassBlurInDom(card);
    view.unmount();

    // Below 1 board lot -> solid opaque amber notice with zero color-mix inline style
    renderHkTrancheCard({
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      maxRiskDollars: 1_000,
      maxPositionDollars: 100_000,
    });
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const lotNote = screen.getByTestId("scaled-entry-hkex-lot-note");
    expect(lotNote.className).toContain("border-amber-300");
    expect(lotNote.className).toContain("dark:border-amber-800");
    expect(lotNote.className).toContain("bg-amber-50");
    expect(lotNote.className).toContain("dark:bg-[#241d0c]");
    expect(lotNote.getAttribute("style")).toBeNull();
    assertZeroColorMixGlassBlurInDom(
      screen.getByTestId("scaled-entry-tranche-card"),
    );
  });

  it("15. enforces 390×844 mobile wrap/clamp safety and al-print-hide print:hidden across ScaledEntryTrancheCard", () => {
    renderUsTrancheCard();
    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    expect(card).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "bg-white",
      "dark:bg-[#161e2e]",
    );

    const spacingBar = screen.getByTestId("tranche-spacing-bar");
    expect(spacingBar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    const partialBar = screen.getByTestId("tranche-partial-fill-bar");
    expect(partialBar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
    );

    for (const testId of [
      "tranche-privacy-toggle-btn",
      "tranche-arm-all-btn",
      "scaled-entry-arm-alerts-btn",
      "tranche-log-journal-btn",
      "tranche-save-note-btn",
      "tranche-copy-broker-ladder-btn",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("al-print-hide");
      expect(btn.className).toContain("print:hidden");
    }
  });

  it("16. enforces zero nested interactives, zero .al-glass / backdrop-blur, zero duplicate checkmarks, and zero color-mix across US LONG, US SHORT, and HKEX", () => {
    const scenarios: Array<Partial<ScaledEntryTrancheCardProps>> = [
      { ticker: "NVDA", direction: "LONG" },
      {
        ticker: "TSLA",
        entryPrice: 200,
        stopPrice: 210,
        targetPrice: 180,
        direction: "SHORT",
      },
      {
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        entryPrice: 341,
        stopPrice: 334.4,
        targetPrice: 359.2,
        maxRiskDollars: 2_500,
        maxPositionDollars: 250_000,
        isHkex: true,
        boardLot: 100,
        direction: "LONG",
      },
    ];

    for (const scenario of scenarios) {
      const view = renderUsTrancheCard(scenario);
      fireEvent.click(
        screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
      );
      fireEvent.click(screen.getByTestId("tranche-fill-sim-2"));
      fireEvent.click(screen.getByTestId("tranche-arm-all-btn"));
      fireEvent.click(screen.getByTestId("tranche-log-journal-btn"));

      const card = screen.getByTestId("scaled-entry-tranche-card");
      assertZeroNestedInteractives(card);
      assertNoDuplicateCheckmarkInButtons(card);
      assertZeroColorMixGlassBlurInDom(card);
      view.unmount();
    }
  });
});

// ── Block 3: Static Source Hygiene Guards on BOTH Components (4 tests) ───────

describe("Static source hygiene guards for TradeDisciplinePlanner & ScaledEntryTrancheCard", () => {
  it("17. enforces ZERO color-mix( occurrences across BOTH TradeDisciplinePlanner.tsx and ScaledEntryTrancheCard.tsx", () => {
    for (const filePath of OWNED_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      const name = path.basename(filePath);
      expect(raw, `${name} raw source must contain 0 color-mix(`).not.toMatch(
        COLOR_MIX_RE,
      );
      expect(
        stripped,
        `${name} code must contain 0 color-mix(`,
      ).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("18. enforces ZERO .al-glass and ZERO backdrop-blur across BOTH components", () => {
    for (const filePath of OWNED_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const name = path.basename(filePath);
      expect(stripped, `${name} must contain 0 al-glass`).not.toMatch(
        FORBIDDEN_GLASS_RE,
      );
      expect(stripped, `${name} must contain 0 backdrop-blur`).not.toMatch(
        FORBIDDEN_BLUR_RE,
      );
    }
  });

  it("19. enforces ZERO translucent /10, /15, /20 Tailwind opacity classes and ZERO dark:bg-*-950/ across BOTH components", () => {
    for (const filePath of OWNED_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const name = path.basename(filePath);
      expect(
        stripped,
        `${name} must contain 0 /10, /15, or /20 opacity utilities`,
      ).not.toMatch(TRANSLUCENT_SLASH_OPACITY_RE);
      expect(
        stripped,
        `${name} must contain 0 dark:bg-*-950/ translucent dark surfaces`,
      ).not.toMatch(DARK_950_TRANSLUCENT_RE);
    }
  });

  it("20. enforces ZERO private host paths, ZERO duplicate checkmarks, and verifies solid Light/Dark editorial border tokens in BOTH components", () => {
    for (const filePath of OWNED_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      const name = path.basename(filePath);

      expect(raw, `${name} must not leak Windows user path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${name} must not leak macOS user path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} must not leak Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(
        raw.toLowerCase(),
        `${name} must not leak private handle`,
      ).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name} must not contain double checkmarks`).not.toContain(
        DOUBLE_CHECK,
      );

      expect(stripped).toContain("border-emerald-300");
      expect(stripped).toContain("dark:border-emerald-800");
      expect(stripped).toContain("border-amber-300");
      expect(stripped).toContain("dark:border-amber-800");
      expect(stripped).toContain("border-[var(--al-gold)]");
    }

    const plannerCode = stripTsxCommentsPreserveLines(
      fs.readFileSync(PLANNER_PATH, "utf8"),
    );
    expect(plannerCode).toContain("border-rose-300");
    expect(plannerCode).toContain("dark:border-rose-800");
  });
});
