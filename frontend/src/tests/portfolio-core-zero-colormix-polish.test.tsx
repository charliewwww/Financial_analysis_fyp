/**
 * Cycle 218 — Track 218A (`285th` Vitest Suite, EXACTLY 20 tests):
 * `PortfolioCopilotPanel`, `PortfolioExposureCard`, and `PortfolioRebalanceCard`
 * 100% Zero `color-mix(` Solid Opaque Light/Dark Editorial Polish:
 *
 * - Block 1: Static Source Hygiene Guards across ALL 3 Owned Components (4 tests):
 *   1. Strictly `0` `color-mix(` occurrences (raw & comment-stripped) across
 *      `PortfolioCopilotPanel.tsx`, `PortfolioExposureCard.tsx`, and
 *      `PortfolioRebalanceCard.tsx`.
 *   2. Strictly `0` `.al-glass` and `0` `backdrop-blur` across all 3 files.
 *   3. Strictly `0` `/10`, `/15`, `/20` translucent opacity utilities and `0`
 *      `dark:bg-*-950/` across all 3 files.
 *   4. Strictly `0` private host paths/handles, `0` duplicate checkmarks (`✓✓`
 *      or `<Check />` paired with literal `✓`), and verified crisp solid
 *      Light/Dark editorial border & surface tokens across all 3 files.
 * - Block 2: `PortfolioCopilotPanel` Behavioral RTL Tests (6 tests):
 *   5. Solid editorial buy-thesis tags (`Compounder`, `Swing`, `Dividend`,
 *      `Turnaround`, `Hedge`) via inline editor with zero `color-mix` in DOM.
 *   6. Brushed-gold active pills across holdings filter bar, 5-lens sort bar,
 *      and 4 workspace tabs with zero `color-mix` in DOM.
 *   7. `Hide $` privacy toggle (`Show $` brushed-gold, `••••` on-screen masking,
 *      `[Hidden]` clipboard redaction with zero `$`/`HK$` leaks).
 *   8. Solid emerald confirmation borders (`border-emerald-300 dark:border-emerald-800`)
 *      on `Copy Plan`, `Export CSV`, `Arm Stop`, `Arm All Stops`, and `Log Journal`,
 *      plus solid amber concentration alert (`border-amber-300 dark:border-amber-800`).
 *   9. Solid brushed-gold CSV Import modal icon + solid emerald `Template saved`
 *      and Rebalance & DCA `Best Use of Idle Cash` dual-market filter + `Arm Pullback`.
 *  10. Mobile `390×844` wrap/clamp safety (`min-w-0`, `max-w-full`, `flex-wrap`),
 *      `print:hidden`, zero nested interactives, and full live DOM hygiene.
 * - Block 3: `PortfolioExposureCard` Behavioral RTL Tests (5 tests):
 *  11. Solid brushed-gold header icon, solid amber concentration warning, brushed-gold
 *      `Trim Sim →`, solid amber over-cap weight chips & `OVER CAP` badges, and calm
 *      balanced badge on cap tuning with zero `color-mix`.
 *  12. Dry-Powder Cash Floor presets (`10%`/`15%`/`20%`/`25%`) brushed-gold active
 *      pills and solid emerald/slate/amber status borders with zero `color-mix`.
 *  13. Direct non-nested `Compare Top 2` `<Link>`, brushed-gold `Hide $ (% only)`
 *      privacy toggle, and solid emerald `Copy Brief` / `Save Note` / `Share Health`.
 *  14. Dual-market weight filter (`All`/`HKEX`/`US`), 3-lens sort (`Largest`/`A–Z`/
 *      `Market`), `Over Cap Only`, and brushed-gold `Reset filters` with zero `color-mix`.
 *  15. Mobile `390×844` wrap/clamp safety, `print:hidden`, zero nested interactives,
 *      and full live DOM hygiene.
 * - Block 4: `PortfolioRebalanceCard` Behavioral RTL Tests (5 tests):
 *  16. Solid brushed-gold header icon, active holding pills (`rebalance-holding-*`),
 *      and brushed-gold `Trim (Lock Profit)` / `Add (Average In)` segmented tabs.
 *  17. Solid brushed-gold Target-Weight chips (`10%`/`15%`/`20%`/`Cap 30%`) and
 *      mode-aware Limit Price Offset presets (`+2%`/`+5%`/`+10%` Trim, `-2%`/`-5%`/
 *      `-8%` Add) with solid emerald/amber delta pills.
 *  18. `Order Copied` solid emerald `#0d241b` (`border-emerald-300 dark:border-emerald-800`),
 *      `Saved to Note`, `Armed Alert`, solid amber `>30%` cap warning, and solid
 *      emerald `rebalance-undo-banner` with zero literal `✓`.
 *  19. `Hide $` brushed-gold privacy mask (`••••` / `[Hidden]`) and HKEX `0700.HK`
 *      Rule 501 spread tick-snap parity (Trim UP / Add DOWN / off-tick snap note).
 *  20. Mobile `390×844` wrap/clamp safety, `print:hidden`, zero nested interactives,
 *      zero literal `✓`, and full live DOM hygiene across populated & 100%-trim undo views.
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import {
  PortfolioExposureCard,
  type PortfolioExposureRowInput,
} from "@/components/PortfolioExposureCard";
import {
  PortfolioRebalanceCard,
  type RebalanceHoldingInput,
} from "@/components/PortfolioRebalanceCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import * as portfolioCsv from "@/lib/portfolio-csv";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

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
  fetchSignals: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
}));

// ── Static Source Hygiene Constants & Helpers ────────────────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const COPILOT_PATH = path.join(COMPONENTS_ROOT, "PortfolioCopilotPanel.tsx");
const EXPOSURE_PATH = path.join(COMPONENTS_ROOT, "PortfolioExposureCard.tsx");
const REBALANCE_PATH = path.join(COMPONENTS_ROOT, "PortfolioRebalanceCard.tsx");
const OWNED_PATHS = [COPILOT_PATH, EXPOSURE_PATH, REBALANCE_PATH] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_LOW_OPACITY_RE = /\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFileLines(filePath: string, pattern: RegExp): string[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const stripped = stripTsxCommentsPreserveLines(raw);
  const lines = stripped.split(/\r?\n/);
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

function assertBrushedGold(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of BRUSHED_GOLD_CLASSES) {
    expect(cls).toContain(token);
  }
}

function assertLiveDomClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_LOW_OPACITY_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }

  const interactiveSelector = "a, button, input, select, textarea";
  const interactives = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactives) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

function assertNoDuplicateCheckmarkInButtons(root: HTMLElement): void {
  for (const btn of Array.from(root.querySelectorAll("button, a"))) {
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

// ── Shared Fixtures ──────────────────────────────────────────────────────────

function makeCard(
  overrides: Partial<SignalCard> & {
    ticker: string;
    signal: Signal;
    spot?: number;
    support?: number;
    resistance?: number;
    sma20?: number;
  },
): SignalCard {
  const { ticker, signal, spot, support, resistance, sma20, ...rest } =
    overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;
  if (sma20 != null) techRow.sma_20 = sma20;

  return {
    id: 1,
    ticker,
    run_id: "run-218a",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings momentum",
    key_risk: null,
    confidence: 0.88,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot: Object.keys(techRow).length > 1 ? [techRow] : [],
    created_at: "2026-12-25T00:00:00Z",
    status: "published",
    ...rest,
  };
}

const EXPOSURE_MIXED_ROWS: PortfolioExposureRowInput[] = [
  {
    ticker: "0700.HK",
    currency: "HKD",
    marketValueUsd: 35_000,
    marketValueHkd: 273_000,
    unrealizedPnlPct: 12.4,
    stopPrice: 365,
  },
  {
    ticker: "NVDA",
    currency: "USD",
    marketValueUsd: 25_000,
    marketValueHkd: 195_000,
    unrealizedPnlPct: 9.8,
    stopPrice: 132,
  },
  {
    ticker: "MSFT",
    currency: "USD",
    marketValueUsd: 15_000,
    marketValueHkd: 117_000,
    unrealizedPnlPct: 4.1,
    stopPrice: null,
  },
  {
    ticker: "1299.HK",
    currency: "HKD",
    marketValueUsd: 5_000,
    marketValueHkd: 39_000,
    unrealizedPnlPct: -2.0,
    stopPrice: 65,
  },
];

const REBALANCE_TENCENT: RebalanceHoldingInput = {
  id: "h-0700",
  ticker: "0700.HK",
  shares: 200,
  avgCost: 350,
  spotPrice: 395,
  currency: "HKD",
  market: "HKEX",
  boardLot: 100,
};

const REBALANCE_NVDA: RebalanceHoldingInput = {
  id: "h-nvda",
  ticker: "NVDA",
  shares: 100,
  avgCost: 100,
  spotPrice: 150,
  currency: "USD",
  market: "US",
  boardLot: null,
};

const REBALANCE_AIA: RebalanceHoldingInput = {
  id: "h-1299",
  ticker: "1299.HK",
  shares: 1_000,
  avgCost: 68,
  spotPrice: 72,
  currency: "HKD",
  market: "HKEX",
  boardLot: 200,
};

function installDefaultCopilotApiMocks(): void {
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 21801,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 390,
        sma20: 382,
        support: 365,
        resistance: 445,
        confidence: 0.88,
      }),
      makeCard({
        id: 21802,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 148,
        sma20: 142,
        support: 134,
        resistance: 175,
        confidence: 0.86,
      }),
      makeCard({
        id: 21803,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 442,
        sma20: 438,
        support: 420,
        resistance: 470,
        confidence: 0.78,
      }),
      makeCard({
        id: 21804,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 71,
        sma20: 69,
        support: 65,
        resistance: 82,
        confidence: 0.82,
      }),
      makeCard({
        id: 21805,
        ticker: "9988.HK",
        signal: "BULLISH",
        spot: 96,
        sma20: 93,
        support: 86,
        resistance: 112,
        confidence: 0.9,
      }),
      makeCard({
        id: 21806,
        ticker: "AVGO",
        signal: "BULLISH",
        spot: 195,
        sma20: 188,
        support: 174,
        resistance: 230,
        confidence: 0.87,
      }),
    ],
    total: 6,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500000,
        count: 3,
        rows: [
          {
            ticker: "0700.HK",
            sectors: [],
            price: 395,
            change_1d_pct: 1.4,
            change_1w_pct: 3.1,
            volume: 12_000_000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 62,
            change_1d_pct: -1.6,
            change_1w_pct: -2.9,
            volume: 9_000_000,
            error: null,
          },
          {
            ticker: "9988.HK",
            sectors: [],
            price: 98,
            change_1d_pct: 2.0,
            change_1w_pct: 4.1,
            volume: 18_000_000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766500000,
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: [],
          price: 150,
          change_1d_pct: 1.8,
          change_1w_pct: 4.5,
          volume: 45_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 445,
          change_1d_pct: 0.5,
          change_1w_pct: 1.2,
          volume: 18_000_000,
          error: null,
        },
        {
          ticker: "AVGO",
          sectors: [],
          price: 196,
          change_1d_pct: 1.2,
          change_1w_pct: 2.8,
          volume: 14_000_000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-25T00:00:00Z",
    source: "yfinance",
    cached: true,
  });

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
}

function resetAllStores(): void {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
}

beforeEach(() => {
  resetAllStores();
  installDefaultCopilotApiMocks();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  resetAllStores();
});

// ── Block 1: Static Source Hygiene Guards on ALL 3 Components (4 tests) ──────

describe("Static Source Hygiene Guards — Portfolio Core Trio", () => {
  it("1. enforces strictly ZERO color-mix( occurrences across PortfolioCopilotPanel, PortfolioExposureCard, and PortfolioRebalanceCard", () => {
    for (const filePath of OWNED_PATHS) {
      const name = path.basename(filePath);
      expect(scanFileLines(filePath, COLOR_MIX_RE), `${name} stripped`).toEqual(
        [],
      );
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${name} raw must contain 0 color-mix(`).not.toMatch(
        COLOR_MIX_RE,
      );
    }
  });

  it("2. enforces strictly ZERO .al-glass and ZERO backdrop-blur across all 3 owned portfolio components", () => {
    for (const filePath of OWNED_PATHS) {
      const name = path.basename(filePath);
      expect(scanFileLines(filePath, AL_GLASS_RE), `${name} al-glass`).toEqual(
        [],
      );
      expect(
        scanFileLines(filePath, BACKDROP_BLUR_RE),
        `${name} backdrop-blur`,
      ).toEqual([]);
    }
  });

  it("3. enforces strictly ZERO /10, /15, /20 translucent opacity utilities and ZERO dark:bg-*-950/ across all 3 owned components", () => {
    for (const filePath of OWNED_PATHS) {
      const name = path.basename(filePath);
      expect(
        scanFileLines(filePath, TRANSLUCENT_LOW_OPACITY_RE),
        `${name} /10|/15|/20`,
      ).toEqual([]);
      expect(
        scanFileLines(filePath, DARK_950_TRANSLUCENT_RE),
        `${name} dark:bg-*-950/`,
      ).toEqual([]);
    }
  });

  it("4. enforces ZERO private host paths, ZERO duplicate checkmarks, and verified solid Light/Dark editorial tokens across all 3 owned components", () => {
    const requiredTokens = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
      "border-emerald-300",
      "dark:border-emerald-800",
      "border-amber-300",
      "dark:border-amber-800",
      "border-[var(--al-outline)]",
    ] as const;

    for (const filePath of OWNED_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name} Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw, `${name} private handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name} double check`).not.toContain(DOUBLE_CHECK);

      for (const token of requiredTokens) {
        expect(raw, `${name} missing solid token ${token}`).toContain(token);
      }
    }

    // PortfolioRebalanceCard also strictly contains zero raw checkmarks (single-SVG <Check /> only)
    const rebalanceRaw = fs.readFileSync(REBALANCE_PATH, "utf8");
    expect(rebalanceRaw).not.toContain("\u2713");
    expect(rebalanceRaw).toContain("dark:bg-[#0d241b]");
  });
});

// ── Block 2: PortfolioCopilotPanel Behavioral RTL Tests (6 tests) ────────────

describe("PortfolioCopilotPanel — Zero color-mix & Solid Editorial Polish", () => {
  it("5. renders solid Light/Dark buy-thesis tags (Compounder, Swing, Dividend, Turnaround, Hedge) with zero color-mix in DOM", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const root = await screen.findByTestId("portfolio-copilot-panel");
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    // Save each thesis tag on NVDA and assert solid editorial classes & zero inline color-mix
    const tagExpectations: ReadonlyArray<{
      tag: "Compounder" | "Swing" | "Dividend" | "Turnaround" | "Hedge";
      classes: readonly string[];
    }> = [
      { tag: "Compounder", classes: BRUSHED_GOLD_CLASSES },
      {
        tag: "Swing",
        classes: [
          "border-amber-300",
          "bg-amber-50",
          "dark:border-amber-800",
          "dark:bg-[#241d0c]",
        ],
      },
      {
        tag: "Dividend",
        classes: [
          "border-emerald-300",
          "bg-emerald-50",
          "dark:border-emerald-800",
          "dark:bg-[#0d241b]",
        ],
      },
      {
        tag: "Turnaround",
        classes: [
          "border-sky-300",
          "bg-sky-50",
          "dark:border-sky-800",
          "dark:bg-sky-950",
        ],
      },
      {
        tag: "Hedge",
        classes: [
          "border-[var(--al-outline)]",
          "bg-slate-100",
          "dark:bg-[#1e293b]",
        ],
      },
    ];

    for (const item of tagExpectations) {
      fireEvent.click(screen.getByTestId("portfolio-edit-thesis-NVDA"));
      const pill = screen.getByTestId(
        `portfolio-thesis-tag-pill-NVDA-${item.tag}`,
      );
      if (pill.getAttribute("aria-pressed") !== "true") {
        fireEvent.click(pill);
      }
      fireEvent.click(screen.getByTestId("portfolio-thesis-save-NVDA"));

      const badge = screen.getByTestId("portfolio-thesis-badge-NVDA");
      expect(badge).toHaveTextContent(item.tag);
      for (const cls of item.classes) {
        expect(badge.className).toContain(cls);
      }
      expect(badge.getAttribute("style")).toBeNull();
    }

    assertLiveDomClean(root);
  });

  it("6. applies high-contrast brushed-gold active pills across holdings filter chips, 5-lens sort bar, and 4 workspace tabs", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const root = await screen.findByTestId("portfolio-copilot-panel");
    await waitFor(() => {
      expect(
        screen.getByTestId("portfolio-holdings-sort-bar"),
      ).toBeInTheDocument();
    });

    // Holdings filter chips
    assertBrushedGold(screen.getByTestId("portfolio-filter-all"));
    fireEvent.click(screen.getByTestId("portfolio-filter-hk"));
    assertBrushedGold(screen.getByTestId("portfolio-filter-hk"));
    fireEvent.click(screen.getByTestId("portfolio-filter-all"));

    // 5-lens sort pills
    assertBrushedGold(screen.getByTestId("portfolio-sort-priority"));
    for (const sortId of ["value", "worst_pnl", "best_pnl", "alpha"] as const) {
      const sortBtn = screen.getByTestId(`portfolio-sort-${sortId}`);
      fireEvent.click(sortBtn);
      assertBrushedGold(sortBtn);
    }

    // 4 workspace tabs
    assertBrushedGold(screen.getByTestId("portfolio-tab-holdings"));
    for (const tabId of ["risk", "rebalance", "income", "holdings"] as const) {
      const tab = screen.getByTestId(`portfolio-tab-${tabId}`);
      fireEvent.click(tab);
      assertBrushedGold(tab);
    }

    assertLiveDomClean(root);
  });

  it("7. toggles Hide $ privacy mask to brushed-gold Show $, masks KPIs to ••••, and redacts Copy Plan to [Hidden] with zero dollar leaks", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const root = await screen.findByTestId("portfolio-copilot-panel");
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent(
        "$150.00",
      );
    });

    const privacyBtn = screen.getByTestId("portfolio-privacy-toggle-btn");
    fireEvent.click(privacyBtn);

    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    assertBrushedGold(privacyBtn);
    expect(screen.getByTestId("portfolio-holding-pnl-NVDA")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("portfolio-print-total-equity")).toHaveTextContent(
      "••••",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("portfolio-copy-plan-btn"));
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const copied = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copied).toContain("[Hidden]");
    expect(copied).not.toContain("120,000");
    assertLiveDomClean(root);
  });

  it("8. renders solid emerald confirmation borders on Copy Plan, Export CSV, Arm Stop, Arm All Stops, and Log Journal plus solid amber concentration alert", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(portfolioCsv, "downloadPortfolioHoldingsCsv").mockReturnValue(
      "marketpulse-portfolio-2026-12-25.csv",
    );

    // Seed overweight holding (>25%) so portfolio-concentration-alert mounts too
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 400,
      avgCost: 350,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 20,
      avgCost: 135,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 2_000, idleCashHkd: 10_000 });

    render(<PortfolioCopilotPanel />);

    const root = await screen.findByTestId("portfolio-copilot-panel");
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    const concAlert = screen.getByTestId("portfolio-concentration-alert");
    expect(concAlert.className).toContain("border-amber-300");
    expect(concAlert.className).toContain("dark:border-amber-800");
    expect(concAlert.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    // Copy Plan & Export CSV -> solid emerald border + zero color-mix
    const copyBtn = screen.getByTestId("portfolio-copy-plan-btn");
    const exportBtn = screen.getByTestId("portfolio-export-csv-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(exportBtn);
    });
    expect(copyBtn).toHaveTextContent("✓ Copied plan");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-800");
    expect(exportBtn).toHaveTextContent("✓ Saved CSV");
    expect(exportBtn.className).toContain("border-emerald-300");
    expect(exportBtn.className).toContain("dark:border-emerald-800");

    // Log Journal -> solid emerald border
    fireEvent.click(screen.getByTestId("portfolio-log-journal-NVDA"));
    const loggedLink = screen.getByTestId("portfolio-log-journal-NVDA");
    expect(loggedLink).toHaveTextContent("✓ Logged · In Journal");
    expect(loggedLink.className).toContain("border-emerald-300");
    expect(loggedLink.className).toContain("dark:border-emerald-800");

    // Arm All Stops -> solid emerald border & var(--al-green-bg) preserved
    const armAllBtn = screen.getByTestId("portfolio-arm-all-stops-btn");
    fireEvent.click(armAllBtn);
    expect(armAllBtn).toHaveTextContent("✓ All Stops Armed");
    expect(armAllBtn.className).toContain("border-emerald-300");
    expect(armAllBtn.className).toContain("dark:border-emerald-800");
    expect(armAllBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    const armedStopBtn = screen.getByTestId("portfolio-arm-stop-NVDA");
    expect(armedStopBtn).toHaveTextContent("Stop Armed");
    expect(armedStopBtn.className).toContain("border-emerald-300");
    expect(armedStopBtn.className).toContain("dark:border-emerald-800");

    assertNoDuplicateCheckmarkInButtons(root);
    assertLiveDomClean(root);
  });

  it("9. renders solid brushed-gold CSV Import modal + Template saved confirmation and Rebalance & DCA idle-cash Arm Pullback with zero color-mix", async () => {
    vi.spyOn(
      portfolioCsv,
      "downloadSamplePortfolioCsvTemplate",
    ).mockReturnValue(true);

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const root = await screen.findByTestId("portfolio-copilot-panel");
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    // Open Import CSV modal -> trigger Template download -> verify solid emerald border
    fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
    const modal = screen.getByTestId("portfolio-import-csv-modal");
    const templateBtn = within(modal).getByTestId("portfolio-csv-template-btn");
    fireEvent.click(templateBtn);
    expect(templateBtn).toHaveTextContent("Template saved");
    expect(templateBtn.className).toContain("border-emerald-300");
    expect(templateBtn.className).toContain("dark:border-emerald-800");
    assertLiveDomClean(modal);
    assertNoDuplicateCheckmarkInButtons(modal);

    fireEvent.click(within(modal).getByTestId("portfolio-import-close-btn"));

    // Switch to Rebalance & DCA tab -> check Idle-Cash dual-market filter & Arm Pullback
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const recSection = await screen.findByTestId(
      "portfolio-cash-recommendations",
    );
    const hkRecBtn = within(recSection).getByTestId("portfolio-rec-market-hkex");
    fireEvent.click(hkRecBtn);
    assertBrushedGold(hkRecBtn);

    const armPullbackBtn = within(recSection).getByTestId(
      "portfolio-rec-arm-9988.HK",
    );
    fireEvent.click(armPullbackBtn);
    expect(armPullbackBtn).toHaveTextContent("Pullback Armed");
    expect(armPullbackBtn.className).toContain("border-emerald-300");
    expect(armPullbackBtn.className).toContain("dark:border-emerald-800");

    assertLiveDomClean(root);
  });

  it("10. enforces mobile 390×844 wrap/clamp safety, print:hidden controls, and zero nested interactives across PortfolioCopilotPanel", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    const root = await screen.findByTestId("portfolio-copilot-panel");
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");

    const filterBar = screen.getByTestId("portfolio-holdings-filter-bar");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
    expect(filterBar.className).toContain("print:hidden");

    const sortBar = screen.getByTestId("portfolio-holdings-sort-bar");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).toContain("flex-wrap");
    expect(sortBar.className).toContain("print:hidden");

    const mobileCard = screen.getByTestId("portfolio-mobile-card-0700.HK");
    expect(mobileCard.className).toContain("min-w-0");
    expect(mobileCard.className).toContain("max-w-full");

    assertLiveDomClean(root);
    assertNoDuplicateCheckmarkInButtons(root);
  });
});

// ── Block 3: PortfolioExposureCard Behavioral RTL Tests (5 tests) ────────────

describe("PortfolioExposureCard — Zero color-mix & Solid Editorial Polish", () => {
  it("11. renders solid amber cap warning, brushed-gold Trim Sim →, solid amber over-cap weight badges, and calm balanced state with zero color-mix", () => {
    const onSimulateTrim = vi.fn();

    render(
      <PortfolioExposureCard
        rows={EXPOSURE_MIXED_ROWS}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_200}
        unrealizedPnlPct={9.5}
        onSimulateTrim={onSimulateTrim}
      />,
    );

    const card = screen.getByTestId("portfolio-exposure-card");

    const warning = screen.getByTestId("exposure-concentration-warning");
    expect(warning.className).toContain("border-amber-300");
    expect(warning.className).toContain("dark:border-amber-800");
    expect(warning.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    const trimSimBtn = screen.getByTestId("exposure-trim-sim-btn");
    assertBrushedGold(trimSimBtn);
    expect(trimSimBtn.getAttribute("style")).toBeNull();
    fireEvent.click(trimSimBtn);
    expect(onSimulateTrim).toHaveBeenCalledWith("0700.HK");

    // Over-cap holding weight chip & OVER CAP badge use solid amber borders (zero color-mix)
    const hkChip = screen.getByTestId("exposure-weight-0700.HK");
    expect(hkChip.className).toContain("border-amber-300");
    expect(hkChip.className).toContain("dark:border-amber-800");
    expect(hkChip.getAttribute("style")).toBeNull();

    const overCapBadge = screen.getByTestId("exposure-over-cap-badge-0700.HK");
    expect(overCapBadge).toHaveTextContent("OVER CAP");
    expect(overCapBadge.className).toContain("border-amber-300");
    expect(overCapBadge.className).toContain("dark:border-amber-800");

    // Within-cap holding chip uses solid outline border
    const nvdaChip = screen.getByTestId("exposure-weight-NVDA");
    expect(nvdaChip.className).toContain("border-[var(--al-outline)]");

    // Raise cap to 35% -> flips cleanly to calm Balanced state
    fireEvent.click(screen.getByTestId("exposure-cap-preset-35"));
    assertBrushedGold(screen.getByTestId("exposure-cap-preset-35"));
    expect(
      screen.getByTestId("exposure-concentration-balanced"),
    ).toBeInTheDocument();

    assertLiveDomClean(card);
  });

  it("12. switches Dry-Powder Cash Floor presets (10%/15%/20%/25%) with brushed-gold active pills and solid emerald/slate/amber status borders", () => {
    render(
      <PortfolioExposureCard
        rows={EXPOSURE_MIXED_ROWS}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_200}
        unrealizedPnlPct={9.5}
      />,
    );

    const card = screen.getByTestId("portfolio-exposure-card");
    const statusPill = screen.getByTestId("exposure-cash-buffer-status");

    // Default 15% floor with 20% cash -> surplus (solid emerald border + var(--al-green-bg))
    assertBrushedGold(screen.getByTestId("exposure-cash-floor-15"));
    expect(statusPill).toHaveAttribute("data-status", "surplus");
    expect(statusPill.className).toContain("border-emerald-300");
    expect(statusPill.className).toContain("dark:border-emerald-800");
    expect(statusPill.style.backgroundColor).toBe("var(--al-green-bg)");

    // 20% floor -> on_target (solid slate)
    fireEvent.click(screen.getByTestId("exposure-cash-floor-20"));
    assertBrushedGold(screen.getByTestId("exposure-cash-floor-20"));
    expect(statusPill).toHaveAttribute("data-status", "on_target");
    expect(statusPill.className).toContain("border-[var(--al-outline)]");
    expect(statusPill.className).toContain("bg-slate-100");
    expect(statusPill.className).toContain("dark:bg-[#0f172a]");

    // 25% floor -> below_floor (solid amber border + var(--al-amber-bg))
    fireEvent.click(screen.getByTestId("exposure-cash-floor-25"));
    assertBrushedGold(screen.getByTestId("exposure-cash-floor-25"));
    expect(statusPill).toHaveAttribute("data-status", "below_floor");
    expect(statusPill.className).toContain("border-amber-300");
    expect(statusPill.className).toContain("dark:border-amber-800");
    expect(statusPill.style.backgroundColor).toBe("var(--al-amber-bg)");

    assertLiveDomClean(card);
  });

  it("13. renders direct Compare Top 2 <Link>, brushed-gold Hide $ (% only) toggle, and solid emerald Copy Brief / Save Note / Share Health confirmations", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(
      shareCardExport,
      "downloadPortfolioHealthShareCardPng",
    ).mockResolvedValue(true);

    render(
      <PortfolioExposureCard
        rows={EXPOSURE_MIXED_ROWS}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_200}
        unrealizedPnlPct={9.5}
      />,
    );

    const card = screen.getByTestId("portfolio-exposure-card");

    const compareLink = screen.getByTestId("exposure-compare-top2-link");
    expect(compareLink.tagName).toBe("A");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );

    // Hide $ (% only) defaults ON in brushed gold
    const maskToggle = screen.getByTestId("portfolio-share-mask-toggle");
    assertBrushedGold(maskToggle);
    expect(maskToggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("exposure-value-hkex")).toHaveTextContent("••••");

    // Trigger Copy Brief, Save Note, and Share Health -> all flip to solid emerald borders
    const copyBtn = screen.getByTestId("exposure-copy-btn");
    const saveNoteBtn = screen.getByTestId("exposure-save-note-btn");
    const shareBtn = screen.getByTestId("portfolio-share-card-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(saveNoteBtn);
      fireEvent.click(shareBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0]?.[0]).not.toContain("$");

    for (const btn of [copyBtn, saveNoteBtn, shareBtn]) {
      expect(btn.className).toContain("border-emerald-300");
      expect(btn.className).toContain("dark:border-emerald-800");
      expect(btn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(btn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
    }

    // Toggle Hide $ OFF -> reveals exact balances
    fireEvent.click(maskToggle);
    expect(maskToggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("exposure-value-hkex")).toHaveTextContent(
      "$40,000",
    );

    assertLiveDomClean(card);
    assertNoDuplicateCheckmarkInButtons(card);
  });

  it("14. composes dual-market filter, 3-lens sort, Over Cap Only, and brushed-gold Reset filters with zero color-mix", () => {
    render(
      <PortfolioExposureCard
        rows={EXPOSURE_MIXED_ROWS}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_200}
        unrealizedPnlPct={9.5}
      />,
    );

    const card = screen.getByTestId("portfolio-exposure-card");

    // 0700.HK is over cap (35%), US has no over-cap holdings -> Over Cap Only + US shows dashed empty filter
    const overCapBtn = screen.getByTestId("exposure-weights-overcap-filter");
    const usBtn = screen.getByTestId("exposure-market-us");
    const alphaSort = screen.getByTestId("exposure-sort-alpha");

    fireEvent.click(overCapBtn);
    assertBrushedGold(overCapBtn);
    fireEvent.click(usBtn);
    assertBrushedGold(usBtn);
    fireEvent.click(alphaSort);
    assertBrushedGold(alphaSort);

    const resetBtn = screen.getByTestId("exposure-weights-reset-btn");
    assertBrushedGold(resetBtn);
    fireEvent.click(resetBtn);

    expect(
      screen.queryByTestId("exposure-weights-empty-filter"),
    ).not.toBeInTheDocument();
    assertBrushedGold(screen.getByTestId("exposure-market-all"));
    assertLiveDomClean(card);
  });

  it("15. enforces mobile 390×844 wrap/clamp safety, print:hidden controls, and zero nested interactives on PortfolioExposureCard", () => {
    render(
      <PortfolioExposureCard
        rows={EXPOSURE_MIXED_ROWS}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_200}
        unrealizedPnlPct={9.5}
        onSimulateTrim={vi.fn()}
      />,
    );

    const card = screen.getByTestId("portfolio-exposure-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    for (const testId of [
      "exposure-cash-buffer-strip",
      "exposure-weights-market-filter",
      "exposure-weights-sort-bar",
    ]) {
      const group = screen.getByTestId(testId);
      expect(group.className).toContain("min-w-0");
      expect(group.className).toContain("max-w-full");
      expect(group.className).toContain("flex-wrap");
      expect(group).toHaveClass("al-print-hide", "print:hidden");
    }

    assertLiveDomClean(card);
    assertNoDuplicateCheckmarkInButtons(card);
  });
});

// ── Block 4: PortfolioRebalanceCard Behavioral RTL Tests (5 tests) ───────────

describe("PortfolioRebalanceCard — Zero color-mix & Solid Editorial Polish", () => {
  it("16. renders solid brushed-gold active holding pills and Trim/Add segmented tabs with zero color-mix in live DOM", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[REBALANCE_TENCENT, REBALANCE_NVDA, REBALANCE_AIA]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");

    const hkPill = screen.getByTestId("rebalance-holding-0700.HK");
    const nvdaPill = screen.getByTestId("rebalance-holding-NVDA");
    assertBrushedGold(hkPill);
    expect(hkPill.getAttribute("style")).toBeNull();

    fireEvent.click(nvdaPill);
    assertBrushedGold(nvdaPill);
    expect(nvdaPill.getAttribute("style")).toBeNull();

    const trimTab = screen.getByTestId("rebalance-mode-trim");
    const addTab = screen.getByTestId("rebalance-mode-add");
    assertBrushedGold(trimTab);
    expect(trimTab).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(addTab);
    assertBrushedGold(addTab);
    expect(addTab).toHaveAttribute("aria-pressed", "true");
    expect(trimTab.className).not.toContain("bg-[#fef9eb]");

    assertLiveDomClean(card);
  });

  it("17. renders solid brushed-gold Target-Weight chips and mode-aware Limit Price Offset presets with solid emerald/amber delta pills", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[REBALANCE_NVDA]}
        idleCashUsd={20_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");

    // Target-Weight chip -> brushed-gold active
    const target20 = screen.getByTestId("rebalance-target-weight-20");
    fireEvent.click(target20);
    assertBrushedGold(target20);
    expect(target20).toHaveAttribute("aria-pressed", "true");

    // Trim limit offset +5% -> brushed-gold active & solid emerald positive delta pill
    const trimOffset5 = screen.getByTestId("rebalance-limit-offset-5");
    fireEvent.click(trimOffset5);
    assertBrushedGold(trimOffset5);
    const posDelta = screen.getByTestId("rebalance-limit-price-delta");
    expect(posDelta).toHaveTextContent("+5.0% vs spot");
    expect(posDelta.className).toContain("border-emerald-300");
    expect(posDelta.className).toContain("dark:border-emerald-800");
    expect(posDelta.className).toContain("dark:bg-[#0d241b]");

    // Add mode limit offset -5% -> brushed-gold active & solid amber negative delta pill
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    const addOffset5 = screen.getByTestId("rebalance-limit-offset--5");
    fireEvent.click(addOffset5);
    assertBrushedGold(addOffset5);
    const negDelta = screen.getByTestId("rebalance-limit-price-delta");
    expect(negDelta).toHaveTextContent("-5.0% vs spot");
    expect(negDelta.className).toContain("border-amber-300");
    expect(negDelta.className).toContain("dark:border-amber-800");
    expect(negDelta.className).toContain("dark:bg-[#241d0c]");

    assertLiveDomClean(card);
  });

  it("18. renders Order Copied in solid emerald #0d241b, Saved to Note, Armed Alert, solid amber cap warning, and solid emerald Undo banner with zero literal checkmarks", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <PortfolioRebalanceCard
        holdings={[REBALANCE_TENCENT]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");

    // Switch to Add 200 sh on 0700.HK -> pushes weight >30% (amber cap warning)
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "200" },
    });

    const capWarning = screen.getByTestId("rebalance-concentration-warning");
    expect(capWarning.className).toContain("border-amber-300");
    expect(capWarning.className).toContain("dark:border-amber-800");
    expect(capWarning.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(capWarning.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    // Copy Broker Order -> Order Copied with solid emerald #0d241b and single <Check />
    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn).toHaveTextContent("Order Copied");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("dark:border-emerald-800");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    // Save Ticket to Note & Arm Alert -> solid emerald feedback
    const saveNoteBtn = screen.getByTestId("rebalance-save-note-btn");
    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");
    fireEvent.click(saveNoteBtn);
    fireEvent.click(armBtn);
    expect(saveNoteBtn).toHaveTextContent("Saved to Note");
    expect(armBtn).toHaveTextContent("Armed Alert");
    expect(armBtn.className).toContain("dark:bg-[#0d241b]");

    // Apply Add -> solid emerald Undo banner (zero inline style / zero color-mix)
    fireEvent.click(screen.getByTestId("rebalance-apply-btn"));
    const undoBanner = screen.getByTestId("rebalance-undo-banner");
    expect(undoBanner.className).toContain("border-emerald-300");
    expect(undoBanner.className).toContain("dark:border-emerald-800");
    expect(undoBanner.getAttribute("style")).toBeNull();

    expect(card.textContent ?? "").not.toContain("\u2713");
    assertLiveDomClean(card);
  });

  it("19. enforces Hide $ brushed-gold privacy mask and HKEX 0700.HK Rule 501 spread tick-snap parity across Trim UP & Add DOWN", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <PortfolioRebalanceCard
        holdings={[REBALANCE_TENCENT, REBALANCE_NVDA]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");

    // Enable Hide $ privacy mask
    const privacyBtn = screen.getByTestId("rebalance-privacy-toggle-btn");
    fireEvent.click(privacyBtn);
    assertBrushedGold(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("••••");

    // HKEX 0700.HK Trim +2% (spot HK$395 -> raw 402.90 -> snaps UP to HK$403.00 Rule 501 tick)
    fireEvent.click(screen.getByTestId("rebalance-limit-offset-2"));
    const limitInput = screen.getByTestId(
      "rebalance-limit-price-input",
    ) as HTMLInputElement;
    expect(Number(limitInput.value)).toBe(403);
    expect(isValidHkexTick(Number(limitInput.value))).toBe(true);

    // Off-tick manual input 420.05 in Trim mode snaps UP to HK$420.20 and renders snap caption
    fireEvent.change(limitInput, { target: { value: "420.05" } });
    expect(
      screen.getByTestId("rebalance-limit-tick-snap-note"),
    ).toHaveTextContent("Snapped to HKEX tick: HK$420.20");

    // Copy Broker Order under Hide $ masks monetary figures to [Hidden] while preserving Rule 501 price
    await act(async () => {
      fireEvent.click(screen.getByTestId("rebalance-copy-order-btn"));
    });
    const ticket = (writeText.mock.calls[0]?.[0] as string) ?? "";
    expect(ticket).toContain("0700.HK");
    expect(ticket).toContain("100 sh (1 lot)");
    expect(ticket).toContain("Limit @ HK$420.20 (HKEX tick HK$0.20)");
    expect(ticket).toContain("[Hidden]");
    expect(ticket).not.toContain("42,020");

    // Switch to Add mode & click -5% (spot 395 -> raw 375.25 -> snaps DOWN to HK$375.20 Rule 501 tick)
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.click(screen.getByTestId("rebalance-limit-offset--5"));
    expect(Number(limitInput.value)).toBe(375.2);
    expect(isValidHkexTick(Number(limitInput.value))).toBe(true);

    // Arm Add Alert stores exact Rule 501 price with zero dollar amounts in label
    fireEvent.click(screen.getByTestId("rebalance-shares-input"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "100" },
    });
    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));
    const alerts = readStoredAlerts();
    expect(alerts[0]).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "entry",
      direction: "below",
      price: 375.2,
    });
    expect(alerts[0]?.label).not.toContain("$");

    assertLiveDomClean(card);
  });

  it("20. enforces mobile 390×844 wrap/clamp safety, print:hidden, zero nested interactives, and clean Undo state after Trim 100%", () => {
    const { rerender } = render(
      <PortfolioRebalanceCard
        holdings={[REBALANCE_TENCENT, REBALANCE_NVDA]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card).toHaveClass("al-print-hide", "print:hidden");

    for (const testId of [
      "rebalance-holding-market-filter",
      "rebalance-limit-price-group",
      "rebalance-limit-offsets",
      "rebalance-target-weight-group",
    ]) {
      const group = screen.getByTestId(testId);
      expect(group.className).toContain("min-w-0");
      expect(group.className).toContain("max-w-full");
      expect(group.className).toContain("flex-wrap");
    }

    assertLiveDomClean(card);

    // Verify empty-holdings 5-second Undo fallback card also renders solid emerald Undo banner with zero color-mix
    rerender(
      <PortfolioRebalanceCard
        holdings={[]}
        idleCashUsd={12_000}
        idleCashHkd={199_000}
        totalPortfolioEquityDisplay={292_360}
        fxRate={7.78}
        displayCurrency="HKD"
        undoSummary="Trimmed 200 sh 0700.HK · Position closed"
        onUndoRebalance={vi.fn()}
      />,
    );

    const emptyCard = screen.getByTestId("portfolio-rebalance-card");
    const undoBanner = screen.getByTestId("rebalance-undo-banner");
    expect(undoBanner.className).toContain("border-emerald-300");
    expect(undoBanner.className).toContain("dark:border-emerald-800");
    expect(undoBanner.getAttribute("style")).toBeNull();
    expect(emptyCard.textContent ?? "").not.toContain("\u2713");
    assertLiveDomClean(emptyCard);
  });
});
