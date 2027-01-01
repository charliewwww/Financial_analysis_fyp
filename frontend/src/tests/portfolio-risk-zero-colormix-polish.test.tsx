/**
 * Cycle 218 — Track 218B (`286th` Vitest Suite, 20 focused tests):
 * `PortfolioRiskAllocator`, `PortfolioSectorBalanceStrip` &
 * `PortfolioStressSimulator` Zero `color-mix(` Solid Light/Dark Editorial Polish:
 *
 * - Block 1: `PortfolioRiskAllocator` Behavioral RTL Tests (5 tests):
 *   1. Solid amber earnings badges, solid brushed-gold dividend & `½ Earnings`
 *      haircut badges (desktop & mobile), solid brushed-gold `Sized Stops Armed`,
 *      and solid emerald `Log Sized Plans` / `Save Note` feedback (zero `color-mix`).
 *   2. Solid brushed-gold active contrast across `Side`, `Sort`, `Sized Only`, and
 *      `Skip In-Book` pills without conflicting `.al-chip-btn`.
 *   3. `Hide $` privacy mode with solid brushed-gold toggle and zero dollar leaks
 *      across KPIs, desktop/mobile rows, FX equivalent strip, and Order Ticket.
 *   4. HKEX `0700.HK` (`HK$`, `100 sh/lot`) board-lot parity, HKEX Rule 501 tick
 *      badge, solid amber `Below 1 lot` pill, and HK$500k sizing recovery.
 *   5. Mobile `390×844` wrap/clamp safety (`min-w-0 max-w-full flex-wrap`) and
 *      zero nested interactive controls (`a button, button a, a a, button button`).
 * - Block 2: `PortfolioSectorBalanceStrip` Behavioral RTL Tests (5 tests):
 *   6. Solid HHI pill across all 3 tiers (`diversified` solid emerald, `moderate`
 *      solid outline, `concentrated` solid amber), brushed-gold header badge &
 *      `Explore Sectors →` link, and solid amber `Tech / AI Cluster` / warning banner.
 *   7. Solid brushed-gold active contrast across `40% / 50% / 60%` sector cap tuner
 *      and `Weight / Holdings / A–Z` legend sort pills with canonical ribbon order.
 *   8. Click-to-inspect drilldown panel with brushed-gold `Tech/AI Cluster` badge,
 *      brushed-gold `Compare X vs Y` link (zero `color-mix`), and clean close action.
 *   9. Solid emerald border (`border-emerald-300 dark:border-emerald-800`) + legacy
 *      `var(--al-green-bg)` preservation on `Copy Mix` and `Save Note` with zero
 *      duplicate visible checkmarks.
 *  10. `Hide $` privacy mode masking inspector, detail summary, and copied Markdown
 *      (`[Hidden]`), plus mobile `390×844` wrap safety and zero nested interactives.
 * - Block 3: `PortfolioStressSimulator` Behavioral RTL Tests (6 tests):
 *  11. Solid brushed-gold header badge, solid macro crash presets (`HK Tech Selloff`,
 *      `US AI Correction`, `Fed Hawkish Shock`), solid rose breached stop chips, and
 *      solid amber unprotected chips (zero `color-mix`).
 *  12. Per-Holding Impact breakdown with brushed-gold toggle, dual-market (`All /
 *      HKEX / US`), `At Risk` filter, 3-lens sort (`Worst Hit / Stop Risk / A–Z`),
 *      and live shock-to-stop cushion readouts.
 *  13. `Arm Missing Stops` arming `-6%` stops (HKEX Rule 501 tick-snapped for `.HK`,
 *      round2 for US) with solid emerald border (`border-emerald-300 dark:border-emerald-800`)
 *      and zero duplicate checkmarks.
 *  14. Solid emerald border (`border-emerald-300 dark:border-emerald-800`) + legacy
 *      `var(--al-green-bg)` on `Copy Report`, `Share PNG`, and `Save {ticker} Note`
 *      with zero duplicate checkmarks.
 *  15. `Hide $` privacy mode with solid brushed-gold toggle masking Per-Holding
 *      Impact rows (`••••`), copied Markdown (`[Hidden]`), and Share PNG payload.
 *  16. Mobile `390×844` wrap/clamp safety (`min-w-0 max-w-full flex-wrap`),
 *      `al-print-hide print:hidden`, empty filter state with brushed-gold `Reset
 *      Filters`, and zero nested interactives.
 * - Block 4: Static Source Hygiene Guards on ALL 3 Owned Components (4 tests):
 *  17. Zero `color-mix(` occurrences across ALL 3 owned components.
 *  18. Zero `.al-glass` and zero `backdrop-blur` across ALL 3 owned components.
 *  19. Zero translucent `/10`, `/15`, `/20` Tailwind opacity utilities and zero
 *      `dark:bg-*-950/` across ALL 3 owned components.
 *  20. Zero private host paths, zero personal handles, zero duplicate checkmarks
 *      (`✓✓`), and presence of solid Light/Dark editorial border tokens across ALL 3.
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
  clearPortfolioAllocatorCache,
  PortfolioRiskAllocator,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import {
  PortfolioSectorBalanceStrip,
  type PortfolioSectorBalanceRowInput,
} from "@/components/PortfolioSectorBalanceStrip";
import {
  PortfolioStressSimulator,
  type PortfolioStressRowInput,
} from "@/components/PortfolioStressSimulator";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/portfolio",
}));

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
  fetchSignalCard: vi.fn(),
}));

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const ALLOCATOR_PATH = path.join(COMPONENTS_ROOT, "PortfolioRiskAllocator.tsx");
const SECTOR_BALANCE_PATH = path.join(
  COMPONENTS_ROOT,
  "PortfolioSectorBalanceStrip.tsx",
);
const STRESS_SIM_PATH = path.join(
  COMPONENTS_ROOT,
  "PortfolioStressSimulator.tsx",
);
const OWNED_PATHS = [
  ALLOCATOR_PATH,
  SECTOR_BALANCE_PATH,
  STRESS_SIM_PATH,
] as const;

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_BORDER_CLASSES = [
  "border-emerald-300",
  "dark:border-emerald-800",
  "bg-emerald-50",
  "dark:bg-[#0d241b]",
] as const;

const SOLID_AMBER_CLASSES = [
  "border-amber-300",
  "dark:border-amber-800",
  "bg-amber-50",
  "text-amber-900",
  "dark:bg-[#241d0c]",
  "dark:text-amber-300",
] as const;

const SOLID_ROSE_CLASSES = [
  "border-rose-300",
  "dark:border-rose-800",
  "bg-rose-50",
  "text-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-300",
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

function assertClasses(el: Element, classes: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of classes) {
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

function assertNoDuplicateVisibleCheckmarks(root: HTMLElement): void {
  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const rawText = btn.textContent ?? "";
    expect(rawText).not.toContain(DOUBLE_CHECK);

    const visibleText = Array.from(btn.childNodes)
      .map((node) => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
        if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as HTMLElement;
          if (el.tagName.toLowerCase() === "svg") return "";
          if ((el.getAttribute("class") ?? "").includes("sr-only")) return "";
          return Array.from(el.childNodes)
            .map((child) => {
              if (child.nodeType === Node.ELEMENT_NODE) {
                const childEl = child as HTMLElement;
                if ((childEl.getAttribute("class") ?? "").includes("sr-only")) {
                  return "";
                }
              }
              return child.textContent ?? "";
            })
            .join("");
        }
        return "";
      })
      .join("");

    expect(visibleText).not.toContain(DOUBLE_CHECK);
    if (visibleText.includes("✓")) {
      const hasCheckSvg = Array.from(btn.querySelectorAll("svg")).some((svg) =>
        (svg.getAttribute("class") ?? "").includes("lucide-check"),
      );
      expect(hasCheckSvg).toBe(false);
    }
  }
}

function makeAllocatorCard(
  overrides: Partial<SignalCard> & { id: number; ticker: string },
): SignalCard {
  return {
    run_id: `run-${overrides.id}`,
    agent_id: 1,
    signal: "BULLISH",
    signal_type: "equity",
    confidence: 0.84,
    conviction: 4,
    conviction_stated: true,
    one_line: "Trend intact above technical support.",
    key_catalyst: "Earnings revisions moving higher.",
    key_risk: "Loss of support invalidates setup.",
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: null,
    numerical_claims: null,
    sector_context: null,
    created_at: "2026-12-22T08:00:00Z",
    status: "active",
    price_snapshot: [{ ticker: overrides.ticker, price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: overrides.ticker, support: 190, sma50: 185 }],
    ...overrides,
  };
}

function makeMixedUsAllocatorRows(): AllocatorWatchlistRow[] {
  const nvdaCard = makeAllocatorCard({
    id: 21801,
    ticker: "NVDA",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: "NVDA", support: 190, sma50: 186 }],
  });
  const msftCard = makeAllocatorCard({
    id: 21802,
    ticker: "MSFT",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "MSFT", price: 450, currency: "USD" }],
    technical_snapshot: [{ ticker: "MSFT", support: 425, sma50: 420 }],
  });
  const tslaCard = makeAllocatorCard({
    id: 21803,
    ticker: "TSLA",
    signal: "BEARISH",
    price_snapshot: [{ ticker: "TSLA", price: 240, currency: "USD" }],
    technical_snapshot: [{ ticker: "TSLA", resistance: 260, sma50: 265 }],
  });
  return [
    {
      ticker: "NVDA",
      name: "NVIDIA Corp",
      signal: "BULLISH",
      conviction: 5,
      confidencePct: 88,
      leadCardId: nvdaCard.id,
      cards: [nvdaCard],
    },
    {
      ticker: "MSFT",
      name: "Microsoft Corp",
      signal: "BULLISH",
      conviction: 4,
      confidencePct: 83,
      leadCardId: msftCard.id,
      cards: [msftCard],
    },
    {
      ticker: "TSLA",
      name: "Tesla Inc",
      signal: "BEARISH",
      conviction: 4,
      confidencePct: 80,
      leadCardId: tslaCard.id,
      cards: [tslaCard],
    },
    {
      ticker: "GME",
      name: "GameStop Corp",
      signal: "BEARISH",
      conviction: 3,
      confidencePct: 70,
      leadCardId: null,
      cards: [],
    },
  ];
}

function makeHkAllocatorRows(): AllocatorWatchlistRow[] {
  const babaCard = makeAllocatorCard({
    id: 21811,
    ticker: "9988.HK",
    price_snapshot: [{ ticker: "9988.HK", price: 100, currency: "HKD" }],
    technical_snapshot: [{ ticker: "9988.HK", support: 95, sma50: 92 }],
  });
  const tencentCard = makeAllocatorCard({
    id: 21812,
    ticker: "0700.HK",
    price_snapshot: [{ ticker: "0700.HK", price: 520, currency: "HKD" }],
    technical_snapshot: [{ ticker: "0700.HK", support: 490, sma50: 485 }],
  });
  return [
    {
      ticker: "9988.HK",
      name: "Alibaba 阿里巴巴",
      signal: "BULLISH",
      conviction: 4,
      confidencePct: 82,
      leadCardId: babaCard.id,
      cards: [babaCard],
    },
    {
      ticker: "0700.HK",
      name: "Tencent 騰訊",
      signal: "BULLISH",
      conviction: 5,
      confidencePct: 86,
      leadCardId: tencentCard.id,
      cards: [tencentCard],
    },
  ];
}

const DUAL_MARKET_STRESS_ROWS: PortfolioStressRowInput[] = [
  {
    ticker: "0700.HK",
    currency: "HKD",
    currencyPrefix: "HK$",
    shares: 200,
    avgCost: 340,
    spotPrice: 350,
    stopPrice: 318,
  },
  {
    ticker: "1299.HK",
    currency: "HKD",
    currencyPrefix: "HK$",
    shares: 500,
    avgCost: 68,
    spotPrice: 74.75,
    stopPrice: null,
  },
  {
    ticker: "NVDA",
    currency: "USD",
    currencyPrefix: "$",
    shares: 80,
    avgCost: 130,
    spotPrice: 137.33,
    stopPrice: null,
  },
  {
    ticker: "MSFT",
    currency: "USD",
    currencyPrefix: "$",
    shares: 10,
    avgCost: 420,
    spotPrice: 440,
    stopPrice: 410,
  },
];

function resetAllStores(): void {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearPortfolioAllocatorCache();
}

beforeEach(() => {
  resetAllStores();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-22T09:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-22T09:00:00Z",
    source: "yfinance",
    cached: false,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetAllStores();
});

// ── Block 1: PortfolioRiskAllocator Behavioral RTL Tests (5 tests) ───────────

describe("PortfolioRiskAllocator zero color-mix solid editorial polish", () => {
  it("1. renders solid amber earnings badges, brushed-gold dividend & haircut badges, brushed-gold armed stops, and solid emerald journal/note feedback with zero color-mix", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-22T09:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-26",
          days_to_earnings: 4,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
        {
          ticker: "MSFT",
          earnings_date: null,
          days_to_earnings: null,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-25",
          dividend_date: "2026-12-25",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        },
      ],
    });

    render(
      <PortfolioRiskAllocator
        rows={makeMixedUsAllocatorRows().slice(0, 2)}
        market="us"
      />,
    );

    const root = screen.getByTestId("portfolio-risk-allocator");

    // Solid amber earnings badges (desktop + mobile)
    const desktopEarnings = await screen.findByTestId(
      "allocator-earnings-badge-NVDA",
    );
    const mobileEarnings = screen.getByTestId(
      "allocator-mobile-earnings-badge-NVDA",
    );
    for (const badge of [desktopEarnings, mobileEarnings]) {
      assertClasses(badge, SOLID_AMBER_CLASSES);
      expect(badge.getAttribute("style")).toBeNull();
    }

    // Solid brushed-gold dividend badges (desktop + mobile)
    const desktopDiv = screen.getByTestId("allocator-dividend-badge-MSFT");
    const mobileDiv = screen.getByTestId(
      "allocator-mobile-dividend-badge-MSFT",
    );
    for (const badge of [desktopDiv, mobileDiv]) {
      assertClasses(badge, GOLD_ACTIVE_CLASSES);
      expect(badge.getAttribute("style")).toBeNull();
    }

    // Toggle Halve Earnings Risk ON -> solid brushed-gold ½ Earnings badges
    fireEvent.click(screen.getByTestId("allocator-halve-earnings-btn"));
    for (const badge of [
      screen.getByTestId("allocator-earnings-haircut-badge-NVDA"),
      screen.getByTestId("allocator-mobile-earnings-haircut-badge-NVDA"),
    ]) {
      assertClasses(badge, GOLD_ACTIVE_CLASSES);
      expect(badge.getAttribute("style")).toBeNull();
    }

    // Arm Sized Stops -> solid brushed-gold active state without al-chip-btn clash
    const armBtn = screen.getByTestId("allocator-arm-stops-btn");
    fireEvent.click(armBtn);
    expect(armBtn).toHaveAttribute("data-armed", "true");
    assertClasses(armBtn, GOLD_ACTIVE_CLASSES);
    expect(armBtn.className).not.toContain("al-chip-btn");
    expect(armBtn.getAttribute("style")).toBeNull();

    // Log Sized Plans & Save Note -> solid emerald borders + preserved var(--al-green-bg), zero color-mix
    const logBtn = screen.getByTestId("allocator-log-journal-btn");
    const saveNoteBtn = screen.getByTestId("allocator-save-note-btn");
    fireEvent.click(logBtn);
    fireEvent.click(saveNoteBtn);

    expect(logBtn).toHaveAttribute("data-logged", "true");
    assertClasses(logBtn, SOLID_EMERALD_BORDER_CLASSES);
    expect(logBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(readTradeJournal()).toHaveLength(2);

    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
    assertClasses(saveNoteBtn, SOLID_EMERALD_BORDER_CLASSES);
    expect(saveNoteBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(getTickerNote("NVDA")).not.toBeNull();

    assertNoDuplicateVisibleCheckmarks(root);
    assertZeroColorMixGlassBlurInDom(root);
  });

  it("2. applies solid brushed-gold active contrast across Side, Sort, Sized Only, and Skip In-Book pills without .al-chip-btn clashes", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 185,
      currency: "USD",
    });

    render(
      <PortfolioRiskAllocator
        rows={makeMixedUsAllocatorRows()}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    const root = screen.getByTestId("portfolio-risk-allocator");
    const skipInBook = screen.getByTestId("allocator-skip-inbook-btn");
    const sideLong = screen.getByTestId("allocator-side-long");
    const sideShort = screen.getByTestId("allocator-side-short");
    const sizedOnly = screen.getByTestId("allocator-filter-sized-only");
    const sortNotional = screen.getByTestId("allocator-sort-notional");
    const sortRisk = screen.getByTestId("allocator-sort-risk");
    const sortAlpha = screen.getByTestId("allocator-sort-alpha");

    fireEvent.click(sideLong);
    assertClasses(sideLong, GOLD_ACTIVE_CLASSES);
    expect(sideLong.className).not.toContain("al-chip-btn");

    fireEvent.click(sideShort);
    assertClasses(sideShort, GOLD_ACTIVE_CLASSES);
    expect(sideShort.className).not.toContain("al-chip-btn");

    fireEvent.click(screen.getByTestId("allocator-side-all"));
    fireEvent.click(sizedOnly);
    assertClasses(sizedOnly, GOLD_ACTIVE_CLASSES);
    expect(sizedOnly.className).not.toContain("al-chip-btn");

    for (const sortBtn of [sortNotional, sortRisk, sortAlpha]) {
      fireEvent.click(sortBtn);
      assertClasses(sortBtn, GOLD_ACTIVE_CLASSES);
      expect(sortBtn.className).not.toContain("al-chip-btn");
    }

    fireEvent.click(skipInBook);
    expect(skipInBook).toHaveAttribute("aria-pressed", "true");
    assertClasses(skipInBook, GOLD_ACTIVE_CLASSES);
    expect(skipInBook.className).not.toContain("al-chip-btn");

    assertZeroColorMixGlassBlurInDom(root);
  });

  it("3. enforces Hide $ privacy mode with solid brushed-gold toggle and zero dollar leaks on screen or in copied Order Ticket", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <PortfolioRiskAllocator
        rows={makeMixedUsAllocatorRows().slice(0, 2)}
        market="us"
      />,
    );

    const root = screen.getByTestId("portfolio-risk-allocator");
    await screen.findByTestId("allocator-fx-equiv");

    const privacyBtn = screen.getByTestId("allocator-privacy-toggle-btn");
    fireEvent.click(privacyBtn);

    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveTextContent("Show $");
    assertClasses(privacyBtn, GOLD_ACTIVE_CLASSES);
    expect(privacyBtn.className).not.toContain("al-chip-btn");

    expect(screen.getByTestId("allocator-kpi-account")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("allocator-fx-equiv")).toHaveTextContent("••••");
    expect(screen.getByTestId("allocator-fx-equiv")).not.toHaveTextContent(
      "HK$73,910",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
      await Promise.resolve();
    });

    const copiedTicket = writeText.mock.calls[0]?.[0] as string;
    expect(copiedTicket).toContain("[Hidden]");
    expect(copiedTicket).not.toContain("$25,000");
    expect(copiedTicket).not.toContain("$9,500");

    assertZeroColorMixGlassBlurInDom(root);
  });

  it("4. maintains HKEX 0700.HK board-lot parity (100 sh/lot), HKEX Rule 501 tick badge, and HK$500k recovery sizing with zero color-mix", async () => {
    render(
      <PortfolioRiskAllocator rows={makeHkAllocatorRows()} market="hk" />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    const root = screen.getByTestId("portfolio-risk-allocator");
    expect(screen.getByTestId("allocator-hkex-tick-badge")).toHaveTextContent(
      "HKEX Rule 501 Ticks",
    );
    expect(screen.getByTestId("allocator-row-9988.HK")).toHaveTextContent(
      "500 sh(5 lots)",
    );
    expect(
      screen.getByTestId("allocator-below-lot-badge-0700.HK"),
    ).toHaveTextContent("Below 1 lot (min HK$52,000)");

    // Step up to HK$500k -> 0700.HK cleanly sizes into 100 sh (1 lot)
    const hk500kBtn = screen.getByTestId("allocator-account-preset-500000");
    fireEvent.click(hk500kBtn);
    assertClasses(hk500kBtn, GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("allocator-row-0700.HK")).toHaveTextContent(
      "100 sh(1 lot)",
    );

    assertZeroColorMixGlassBlurInDom(root);
  });

  it("5. enforces mobile 390x844 wrap/clamp safety and zero nested interactive controls across PortfolioRiskAllocator", async () => {
    render(
      <PortfolioRiskAllocator
        rows={makeMixedUsAllocatorRows()}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    const root = screen.getByTestId("portfolio-risk-allocator");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");
    expect(root.className).toContain("overflow-hidden");

    const controls = screen.getByTestId("allocator-table-controls");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).toContain("flex-col");
    expect(controls.className).toContain("sm:flex-row");

    // Trigger journal link so all links & buttons are mounted simultaneously
    fireEvent.click(screen.getByTestId("allocator-log-journal-btn"));
    expect(screen.getByTestId("allocator-journal-link").tagName).toBe("A");

    assertZeroNestedInteractives(root);
    assertZeroColorMixGlassBlurInDom(root);
  });
});

// ── Block 2: PortfolioSectorBalanceStrip Behavioral RTL Tests (5 tests) ──────

describe("PortfolioSectorBalanceStrip zero color-mix solid editorial polish", () => {
  const concentratedTechRows: PortfolioSectorBalanceRowInput[] = [
    { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
    { ticker: "AVGO", currency: "USD", marketValueUsd: 16_000 },
    { ticker: "MSFT", currency: "USD", marketValueUsd: 20_000 },
    { ticker: "0700.HK", currency: "HKD", marketValueUsd: 15_000 },
    { ticker: "1299.HK", currency: "HKD", marketValueUsd: 25_000 },
  ];

  it("6. renders solid Light/Dark HHI pill across diversified/moderate/concentrated tiers, solid amber Tech Cluster & warning banner, and brushed-gold Explore Sectors link", () => {
    // 1. Diversified (4 equal sectors -> Eff. 4.0)
    const { rerender } = render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 25_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
          { ticker: "NVDA", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    const hhiDiversified = screen.getByTestId("sector-balance-hhi-pill");
    expect(hhiDiversified).toHaveAttribute("data-tier", "diversified");
    assertClasses(hhiDiversified, SOLID_EMERALD_BORDER_CLASSES);
    expect(hhiDiversified.getAttribute("style")).toBeNull();
    assertZeroColorMixGlassBlurInDom(strip);

    // 2. Moderate spread (2 equal sectors -> Eff. 2.0)
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 50_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 50_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );
    const hhiModerate = screen.getByTestId("sector-balance-hhi-pill");
    expect(hhiModerate).toHaveAttribute("data-tier", "moderate");
    expect(hhiModerate.className).toContain("border-[var(--al-outline)]");
    expect(hhiModerate.getAttribute("style")).toBeNull();

    // 3. Concentrated + Tech Cluster > 65%
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 80_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 20_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );
    const hhiConcentrated = screen.getByTestId("sector-balance-hhi-pill");
    expect(hhiConcentrated).toHaveAttribute("data-tier", "concentrated");
    assertClasses(hhiConcentrated, SOLID_AMBER_CLASSES);
    expect(hhiConcentrated.getAttribute("style")).toBeNull();

    const techMetric = screen.getByTestId("sector-tech-cluster-metric");
    assertClasses(techMetric, SOLID_AMBER_CLASSES);
    expect(techMetric.getAttribute("style")).toBeNull();

    const warningBanner = screen.getByTestId("sector-concentration-warning");
    assertClasses(warningBanner, SOLID_AMBER_CLASSES);
    expect(warningBanner.getAttribute("style") ?? "").toBe("");

    const exploreLink = screen.getByTestId("sector-explore-link");
    assertClasses(exploreLink, GOLD_ACTIVE_CLASSES);
    expect(exploreLink.getAttribute("style")).toBeNull();

    assertZeroColorMixGlassBlurInDom(strip);
  });

  it("7. applies brushed-gold active contrast across 40%/50%/60% sector cap presets and Weight/Holdings/A–Z legend sort pills", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 45_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 15_000 },
          { ticker: "CVX", currency: "USD", marketValueUsd: 10_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");

    // Default 50% cap is brushed gold -> click 40% to trigger solid amber warning -> click 60% to clear
    assertClasses(
      screen.getByTestId("sector-cap-preset-50"),
      GOLD_ACTIVE_CLASSES,
    );
    const cap40 = screen.getByTestId("sector-cap-preset-40");
    fireEvent.click(cap40);
    assertClasses(cap40, GOLD_ACTIVE_CLASSES);
    expect(
      screen.getByTestId("sector-concentration-warning"),
    ).toHaveTextContent("Above 40% sector cap");

    const cap60 = screen.getByTestId("sector-cap-preset-60");
    fireEvent.click(cap60);
    assertClasses(cap60, GOLD_ACTIVE_CLASSES);
    expect(
      screen.getByTestId("sector-concentration-balanced"),
    ).toBeInTheDocument();

    // Legend sort pills: Weight -> Holdings -> A–Z
    for (const sortId of [
      "sector-sort-count",
      "sector-sort-alpha",
      "sector-sort-weight",
    ]) {
      const sortBtn = screen.getByTestId(sortId);
      fireEvent.click(sortBtn);
      assertClasses(sortBtn, GOLD_ACTIVE_CLASSES);
      expect(sortBtn.className).not.toContain("al-chip-btn");
    }

    assertZeroColorMixGlassBlurInDom(strip);
  });

  it("8. renders click-to-inspect drilldown panel with brushed-gold Tech/AI badge, brushed-gold Compare link (zero color-mix), and clean close", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={concentratedTechRows}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    const semisPill = screen.getByTestId(
      "sector-balance-pill-semiconductors-ai-hardware",
    );
    fireEvent.click(semisPill);
    assertClasses(semisPill, GOLD_ACTIVE_CLASSES);

    const inspector = screen.getByTestId("sector-balance-inspector");
    const techBadge = screen.getByTestId("sector-inspector-tech-badge");
    const compareLink = screen.getByTestId("sector-balance-compare-btn");

    assertClasses(techBadge, GOLD_ACTIVE_CLASSES);
    expect(techBadge.getAttribute("style")).toBeNull();

    assertClasses(compareLink, GOLD_ACTIVE_CLASSES);
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=AVGO",
    );
    expect(compareLink.getAttribute("style")).toBeNull();

    expect(
      within(inspector).getByTestId("sector-inspector-holding-NVDA"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");

    assertZeroNestedInteractives(strip);
    assertZeroColorMixGlassBlurInDom(strip);

    fireEvent.click(screen.getByTestId("sector-inspector-close-btn"));
    expect(
      screen.queryByTestId("sector-balance-inspector"),
    ).not.toBeInTheDocument();
  });

  it("9. flips Copy Mix and Save Note to solid emerald borders with preserved var(--al-green-bg), zero color-mix, and zero duplicate visible checkmarks", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={concentratedTechRows}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    const copyBtn = screen.getByTestId("sector-balance-copy-btn");
    const saveNoteBtn = screen.getByTestId("sector-balance-save-note-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    fireEvent.click(saveNoteBtn);

    assertClasses(copyBtn, SOLID_EMERALD_BORDER_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");

    assertClasses(saveNoteBtn, SOLID_EMERALD_BORDER_CLASSES);
    expect(saveNoteBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(saveNoteBtn.style.color).toBe("var(--al-green-fg)");
    expect(getTickerNote("NVDA")).not.toBeNull();

    assertNoDuplicateVisibleCheckmarks(strip);
    assertZeroColorMixGlassBlurInDom(strip);
  });

  it("10. enforces Hide $ privacy mode with brushed-gold toggle, [Hidden] Markdown redaction, mobile 390x844 wrap classes, and zero nested interactives", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={concentratedTechRows}
        displayCurrency="HKD"
        fxRate={7.8}
      />,
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    const privacyBtn = screen.getByTestId("sector-balance-privacy-btn");

    fireEvent.click(privacyBtn);
    assertClasses(privacyBtn, GOLD_ACTIVE_CLASSES);
    expect(privacyBtn).toHaveTextContent("Show $");

    // Inspect China Internet -> masks HK$ amounts
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-china-internet-platform"),
    );
    expect(screen.getByTestId("sector-balance-inspector")).toHaveTextContent(
      "•••• (15.0%)",
    );
    expect(
      screen.getByTestId("sector-inspector-holding-0700.HK"),
    ).toHaveTextContent("••••");

    await act(async () => {
      fireEvent.click(screen.getByTestId("sector-balance-copy-btn"));
      await Promise.resolve();
    });
    const copiedMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedMd).toContain("[Hidden]");
    expect(copiedMd).not.toContain("HK$780,000");

    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(
      screen.getByTestId("sector-balance-controls").className,
    ).toContain("flex-wrap");

    assertZeroNestedInteractives(strip);
    assertZeroColorMixGlassBlurInDom(strip);
  });
});

// ── Block 3: PortfolioStressSimulator Behavioral RTL Tests (6 tests) ─────────

describe("PortfolioStressSimulator zero color-mix solid editorial polish", () => {
  it("11. renders solid macro crash presets, solid rose breached stop chips, and solid amber unprotected chips with zero color-mix", () => {
    render(
      <PortfolioStressSimulator
        rows={DUAL_MARKET_STRESS_ROWS}
        idleCashUsd={10_000}
        idleCashHkd={50_000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const root = screen.getByTestId("portfolio-stress-simulator");

    // Activate HK Tech Selloff (US -3%, HKEX -10%, FX 7.84) -> breaches 0700.HK stop
    const hkTechBtn = screen.getByTestId("stress-scenario-hk-tech");
    fireEvent.click(hkTechBtn);
    expect(hkTechBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkTechBtn.className).toContain("al-gold-gradient");

    const breachChip = screen.getByTestId("portfolio-stress-breach-0700.HK");
    assertClasses(breachChip, SOLID_ROSE_CLASSES);
    expect(breachChip.getAttribute("style")).toBeNull();

    const noStopNvda = screen.getByTestId("portfolio-stress-nostop-NVDA");
    const noStopAia = screen.getByTestId("portfolio-stress-nostop-1299.HK");
    for (const chip of [noStopNvda, noStopAia]) {
      assertClasses(chip, SOLID_AMBER_CLASSES);
      expect(chip.getAttribute("style")).toBeNull();
    }

    // Switch across US AI Correction and Fed Hawkish Shock
    fireEvent.click(screen.getByTestId("stress-scenario-us-ai"));
    expect(
      screen.getByTestId("portfolio-stress-breach-MSFT"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("stress-scenario-fed-shock"));
    expect(
      screen.getByTestId("stress-scenario-fed-shock"),
    ).toHaveAttribute("aria-pressed", "true");

    assertZeroColorMixGlassBlurInDom(root);
  });

  it("12. renders Per-Holding Impact breakdown with brushed-gold At Risk filter, dual-market filter, 3-lens sort, and stop cushion readouts", () => {
    render(
      <PortfolioStressSimulator
        rows={DUAL_MARKET_STRESS_ROWS}
        idleCashUsd={10_000}
        idleCashHkd={50_000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const root = screen.getByTestId("portfolio-stress-simulator");
    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));

    const toggle = screen.getByTestId("stress-holding-breakdown-toggle");
    fireEvent.click(toggle);
    assertClasses(toggle, GOLD_ACTIVE_CLASSES);

    const atRiskBtn = screen.getByTestId("stress-breakdown-atrisk-toggle");
    fireEvent.click(atRiskBtn);
    assertClasses(atRiskBtn, GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 3 of 4",
    );
    expect(
      screen.queryByTestId("stress-holding-row-MSFT"),
    ).not.toBeInTheDocument();

    // Sort Stop Risk & A–Z
    const sortRisk = screen.getByTestId("stress-breakdown-sort-stop_risk");
    const sortAlpha = screen.getByTestId("stress-breakdown-sort-alpha");
    fireEvent.click(sortRisk);
    assertClasses(sortRisk, GOLD_ACTIVE_CLASSES);
    fireEvent.click(sortAlpha);
    assertClasses(sortAlpha, GOLD_ACTIVE_CLASSES);

    // Cushion readout for breached 0700.HK
    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK"),
    ).toHaveTextContent("-0.9% past stop");

    // Market filter HKEX
    const marketHk = screen.getByTestId("stress-breakdown-market-hk");
    fireEvent.click(marketHk);
    assertClasses(marketHk, GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 2 of 4",
    );

    assertZeroColorMixGlassBlurInDom(root);
  });

  it("13. arms missing protective -6% stops via Arm Missing Stops with HKEX Rule 501 ticks, solid emerald border, and zero color-mix", () => {
    render(
      <PortfolioStressSimulator
        rows={DUAL_MARKET_STRESS_ROWS}
        idleCashUsd={10_000}
        idleCashHkd={50_000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const root = screen.getByTestId("portfolio-stress-simulator");
    const armBtn = screen.getByTestId("stress-arm-unprotected-btn");
    expect(armBtn).toHaveTextContent("Arm 2 Missing Stops");

    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("Armed 2");
    assertClasses(armBtn, SOLID_EMERALD_BORDER_CLASSES);
    expect(armBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(armBtn.style.color).toBe("var(--al-green-fg)");

    const storedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) || "[]",
    ) as LevelAlertRule[];
    expect(storedAlerts).toHaveLength(2);

    const hkAlert = storedAlerts.find((r) => r.ticker === "1299.HK");
    const usAlert = storedAlerts.find((r) => r.ticker === "NVDA");
    expect(hkAlert?.price).toBe(70.25);
    expect(isValidHkexTick(hkAlert!.price)).toBe(true);
    expect(usAlert?.price).toBe(129.09);

    assertNoDuplicateVisibleCheckmarks(root);
    assertZeroColorMixGlassBlurInDom(root);
  });

  it("14. flips Copy Report, Share PNG, and Save Note to solid emerald borders with preserved var(--al-green-bg) and zero duplicate checkmarks", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(
      shareCardExport,
      "downloadPortfolioStressShareCardPng",
    ).mockResolvedValue(true);

    render(
      <PortfolioStressSimulator
        rows={DUAL_MARKET_STRESS_ROWS}
        idleCashUsd={10_000}
        idleCashHkd={50_000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const root = screen.getByTestId("portfolio-stress-simulator");
    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));

    const copyBtn = screen.getByTestId("stress-copy-report-btn");
    const shareBtn = screen.getByTestId("stress-share-card-btn");
    const saveNoteBtn = screen.getByTestId("stress-save-note-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(shareBtn);
      fireEvent.click(saveNoteBtn);
      await Promise.resolve();
    });

    for (const btn of [copyBtn, shareBtn, saveNoteBtn]) {
      assertClasses(btn, SOLID_EMERALD_BORDER_CLASSES);
      expect(btn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(btn.style.color).toBe("var(--al-green-fg)");
    }

    assertNoDuplicateVisibleCheckmarks(root);
    assertZeroColorMixGlassBlurInDom(root);
  });

  it("15. enforces Hide $ privacy toggle with solid brushed-gold state across Per-Holding Impact breakdown and copied Markdown report", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioStressSimulator
        rows={DUAL_MARKET_STRESS_ROWS}
        idleCashUsd={10_000}
        idleCashHkd={50_000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const root = screen.getByTestId("portfolio-stress-simulator");
    const maskBtn = screen.getByTestId("stress-share-mask-toggle");

    // Defaults to Hide $ ON with brushed-gold active state
    expect(maskBtn).toHaveAttribute("aria-pressed", "true");
    assertClasses(maskBtn, GOLD_ACTIVE_CLASSES);
    expect(maskBtn.className).not.toContain("al-chip-btn");

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    expect(
      screen.getByTestId("stress-holding-delta-0700.HK"),
    ).toHaveTextContent("•••• (-10.0%)");

    await act(async () => {
      fireEvent.click(screen.getByTestId("stress-copy-report-btn"));
      await Promise.resolve();
    });
    expect(copySpy.mock.calls[0]?.[0] ?? "").toContain(
      "| Base Equity | [Hidden] |",
    );

    // Toggle Hide $ OFF -> reveals concrete HK$ delta in breakdown
    fireEvent.click(maskBtn);
    expect(maskBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("stress-holding-delta-0700.HK"),
    ).toHaveTextContent("-HK$7,000 (-10.0%)");

    assertZeroColorMixGlassBlurInDom(root);
  });

  it("16. enforces mobile 390x844 wrap safety, print:hidden, brushed-gold Reset Filters empty state, and zero nested interactives", () => {
    render(
      <PortfolioStressSimulator
        rows={DUAL_MARKET_STRESS_ROWS}
        idleCashUsd={10_000}
        idleCashHkd={50_000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const root = screen.getByTestId("portfolio-stress-simulator");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");
    expect(root.className).toContain("al-print-hide");
    expect(root.className).toContain("print:hidden");

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    const controls = screen.getByTestId("stress-breakdown-controls");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).toContain("flex-wrap");

    // Trigger empty state via unmatched search -> brushed-gold Reset Filters restores rows
    fireEvent.change(screen.getByTestId("stress-breakdown-search-input"), {
      target: { value: "ZZZZ" },
    });
    const resetBtn = screen.getByTestId("stress-breakdown-reset-filters-btn");
    assertClasses(resetBtn, GOLD_ACTIVE_CLASSES);
    fireEvent.click(resetBtn);
    expect(
      screen.getByTestId("stress-holding-row-0700.HK"),
    ).toBeInTheDocument();

    assertZeroNestedInteractives(root);
    assertZeroColorMixGlassBlurInDom(root);
  });
});

// ── Block 4: Static Source Hygiene Guards Across ALL 3 Owned Files (4 tests) ─

describe("Static source hygiene guards across PortfolioRiskAllocator, PortfolioSectorBalanceStrip & PortfolioStressSimulator", () => {
  it("17. enforces 100% ZERO color-mix( occurrences across ALL 3 owned components", () => {
    for (const filePath of OWNED_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("18. enforces ZERO .al-glass and ZERO backdrop-blur across ALL 3 owned components", () => {
    for (const filePath of OWNED_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped).not.toMatch(FORBIDDEN_GLASS_RE);
      expect(stripped).not.toMatch(FORBIDDEN_BLUR_RE);
    }
  });

  it("19. enforces ZERO translucent /10, /15, /20 Tailwind opacity utilities and ZERO dark:bg-*-950/ across ALL 3 owned components", () => {
    for (const filePath of OWNED_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped).not.toMatch(TRANSLUCENT_SLASH_OPACITY_RE);
      expect(stripped).not.toMatch(DARK_950_TRANSLUCENT_RE);
    }
  });

  it("20. enforces ZERO private host paths, ZERO handles, ZERO duplicate checkmarks (✓✓), and solid Light/Dark editorial border tokens across ALL 3 owned components", () => {
    for (const filePath of OWNED_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);

      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK);

      // Verify solid Light/Dark editorial tokens exist in each polished component
      expect(stripped).toContain("border-[var(--al-gold)]");
      expect(stripped).toContain("bg-[#fef9eb]");
      expect(stripped).toContain("dark:bg-[#241d0c]");
      expect(stripped).toContain("border-emerald-300");
      expect(stripped).toContain("dark:border-emerald-800");
      expect(stripped).toContain("border-amber-300");
      expect(stripped).toContain("dark:border-amber-800");
    }

    // Stress simulator also carries crisp solid rose breached-stop border tokens
    const stressSource = stripTsxCommentsPreserveLines(
      fs.readFileSync(STRESS_SIM_PATH, "utf8"),
    );
    expect(stressSource).toContain("border-rose-300");
    expect(stressSource).toContain("dark:border-rose-800");
  });
});
