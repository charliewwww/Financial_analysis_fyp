/**
 * Cycle 215 — Track 215B (278th Vitest Suite, EXACTLY 20 focused tests):
 * Solid Opaque Light/Dark Editorial Polish & Zero `color-mix(...)` Sweep
 * for `TradeJournalPanel.tsx` and `WeeklyReviewPacketCard.tsx`:
 *
 * - Block 1: `TradeJournalPanel` Behavioral RTL Tests (8 tests):
 *   1. Solid opaque Light/Dark surfaces, status selects, R-curve, realized R badges,
 *      and Edge Autopsy tags/grade with zero `color-mix(`.
 *   2. High-contrast brushed-gold sort (`Newest / Best +R / Worst -R / Risk %`),
 *      status tabs, currency scope, `In Book`, `With Lesson`, and outcome filter pills.
 *   3. `Hide $` privacy mask in brushed-gold active state across DOM & Markdown export.
 *   4. Solid opaque `ManualTradeEntryModal` with brushed-gold Quick-Lesson Starter Chips,
 *      solid rose validation error, solid amber `>1.5% cap` badge, and entry persistence.
 *   5. `Copy Autopsy` & `Save Lesson` solid emerald single-SVG `<Check />` confirmations
 *      (zero literal `✓`) + solid emerald `0.5% Defensive Cap Active`.
 *   6. HKEX `0700.HK` board-lot parity, solid `Near stop` / `Near target` live P&L chips,
 *      brushed-gold `Stop Armed`, and solid brushed-gold Undo banner.
 *   7. Solid streak strip, oversized chip, and solid brushed-gold empty-state reset CTAs.
 *   8. Mobile `390×844` wrapping hygiene (`min-w-0 max-w-full flex-wrap`) and strictly
 *      zero nested interactive controls across the full DOM.
 * - Block 2: `WeeklyReviewPacketCard` Behavioral RTL Tests (8 tests):
 *   9. Solid opaque card & 4-pillar summary grid, solid Grade A/B/C/D badges, and solid
 *      amber `Focus` pill with zero `color-mix(`.
 *  10. Brushed-gold 3-lens pillar sort (`Default / Weakest First / Strongest First`) &
 *      solid opaque coaching inspector drawer with solid emerald `Maxed` badge.
 *  11. Brushed-gold historical snapshot selector pills & comparison inspector with solid
 *      emerald/rose/slate delta badges (`dark:bg-[#0d241b]` / `dark:bg-[#2a1219]`).
 *  12. Week-over-Week `weekly-review-delta-pill` solid Light/Dark emerald, rose & slate states.
 *  13. `Hide $` privacy mask in brushed-gold active state across Pillar 1 DOM & Markdown export.
 *  14. `Copy Weekly Review`, `Download .md`, and `Share Card` solid emerald single-SVG
 *      `<Check />` confirmations (zero literal `✓`) with 2000ms reset.
 *  15. `Log Week` solid emerald single-SVG `<Check />` confirmation transitioning to
 *      solid brushed-gold `Logged W52`.
 *  16. Mobile `390×844` wrapping hygiene, `print:hidden` action bar, and strictly zero
 *      nested interactive controls across the full DOM.
 * - Block 3: Static Source Hygiene Guards on BOTH Components (4 tests):
 *  17. Zero `color-mix(` anywhere in `TradeJournalPanel.tsx` & `WeeklyReviewPacketCard.tsx`.
 *  18. Zero `.al-glass`, zero `backdrop-blur`, zero `/10`/`/12`/`/15`/`/20`, zero `dark:bg-*-950/`.
 *  19. Required solid opaque Light/Dark editorial surface & border tokens verified in BOTH files.
 *  20. Zero private host paths & zero duplicate checkmarks across BOTH components.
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
  clearTradeJournalFxCache,
  JOURNAL_QUICK_LESSON_PRESETS,
  TradeJournalPanel,
} from "@/components/TradeJournalPanel";
import {
  clearWeeklyReviewHistory,
  saveWeeklyReviewSnapshot,
  WeeklyReviewPacketCard,
} from "@/components/WeeklyReviewPacketCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  recordDailyDisciplineProgress,
} from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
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
  fetchMarketQuotes: vi.fn(),
  fetchMe: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
  updateMe: vi.fn(),
}));

// ── Static Source Hygiene Constants & Helpers ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const TRADE_JOURNAL_PATH = path.join(
  SRC_ROOT,
  "components",
  "TradeJournalPanel.tsx",
);
const WEEKLY_REVIEW_PATH = path.join(
  SRC_ROOT,
  "components",
  "WeeklyReviewPacketCard.tsx",
);
const OWNED_COMPONENT_PATHS = [
  TRADE_JOURNAL_PATH,
  WEEKLY_REVIEW_PATH,
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_OPACITY_STEP_RE =
  /(?:bg|border|text|ring|from|to|via)-[a-z0-9[\]()_-]+\/(?:10|12|15|20)\b/i;
const TRANSLUCENT_DARK_950_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FIXED_NOW = new Date("2026-12-24T08:00:00Z");
const FIXED_TODAY_HKT = "2026-12-24"; // ISO week 2026-W52

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertDomZeroColorMixZeroGlassZeroNestedInteractives(
  root: HTMLElement,
): void {
  expect(root.innerHTML).not.toMatch(COLOR_MIX_RE);
  expect(root.innerHTML).not.toMatch(AL_GLASS_RE);
  expect(root.innerHTML).not.toMatch(BACKDROP_BLUR_RE);
  expect(root.innerHTML).not.toMatch(TRANSLUCENT_DARK_950_RE);

  const elements = [
    root,
    ...Array.from(root.querySelectorAll<HTMLElement>("*")),
  ];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_DARK_950_RE);
    expect(cls).not.toMatch(TRANSLUCENT_OPACITY_STEP_RE);
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
  }

  const interactiveSelector = "a, button, input, select, textarea";
  const interactiveNodes = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactiveNodes) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

// ── Test Fixture Factories ───────────────────────────────────────────────────

function makeEntry(
  overrides: Partial<TradeJournalEntry> & { id: string; ticker: string },
): TradeJournalEntry {
  const isHk = overrides.ticker.toUpperCase().endsWith(".HK");
  return {
    createdAt: "2026-12-20T08:00:00Z",
    currencyPrefix: isHk ? "HK$" : "$",
    direction: "LONG",
    stance: "BULLISH",
    entryPrice: isHk ? 500 : 200,
    stopPrice: isHk ? 490 : 190,
    targetPrice: isHk ? 530 : 225,
    plannedRr: isHk ? 3.0 : 2.5,
    shares: isHk ? 100 : 25,
    lots: isHk ? 1 : null,
    lotSize: isHk ? 100 : null,
    notional: isHk ? 50_000 : 5_000,
    riskAmount: isHk ? 1_000 : 250,
    riskPct: 1.0,
    note: "Disciplined institutional setup",
    lesson: null,
    status: "planned",
    ...overrides,
  };
}

function seedMixedJournalWithLeaks(): void {
  addTradeJournalEntry(
    makeEntry({
      id: "sp-hk-win",
      createdAt: "2026-12-18T08:00:00Z",
      ticker: "0700.HK",
      status: "hit_target",
      plannedRr: 3.0,
      riskPct: 1.0,
      lesson: "Waited for pullback to key support before entry.",
    }),
  );
  addTradeJournalEntry(
    makeEntry({
      id: "sp-us-stop-over",
      createdAt: "2026-12-19T08:00:00Z",
      ticker: "NVDA",
      status: "stopped",
      plannedRr: 2.5,
      riskPct: 2.2,
      lesson: "Chased extended breakout — wait for retest next time.",
    }),
  );
  addTradeJournalEntry(
    makeEntry({
      id: "sp-us-open",
      createdAt: "2026-12-20T08:00:00Z",
      ticker: "AAPL",
      status: "open",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      notional: 5_000,
      riskAmount: 250,
      riskPct: 1.0,
      lesson: null,
    }),
  );
  addTradeJournalEntry(
    makeEntry({
      id: "sp-us-planned",
      createdAt: "2026-12-21T08:00:00Z",
      ticker: "MSFT",
      status: "planned",
      plannedRr: 2.2,
      riskPct: 0.75,
      lesson: null,
    }),
  );
}

/**
 * Seeds stores so WeeklyReviewPacketCard computes an exact live Process Score
 * of 74/100 (Grade B): riskRules 20/20 (100%), discipline 22/30 (73%),
 * portfolio 13/20 (65%), journal 19/30 (63%).
 */
function seedWeeklyReviewScore74(): void {
  savePersonalRiskProfile({
    usAccountUsd: 80_000,
    hkAccountHkd: 640_000,
    defaultRiskPct: 1.0,
    maxSingleNameCapPct: 25,
    preferredBroker: "IBKR",
  });
  for (let day = 19; day <= 24; day += 1) {
    recordDailyDisciplineProgress(
      `2026-12-${String(day).padStart(2, "0")}`,
      3,
    );
  }
  addTradeJournalEntry(
    makeEntry({
      id: "wr-74-open",
      ticker: "NVDA",
      status: "open",
      plannedRr: 2.5,
      riskPct: 1.0,
    }),
  );
  upsertPortfolioHolding({
    ticker: "NVDA",
    shares: 20,
    avgCost: 195,
    currency: "USD",
  });
}

function seedWeeklyReviewScore100(): void {
  savePersonalRiskProfile({
    usAccountUsd: 100_000,
    hkAccountHkd: 800_000,
    defaultRiskPct: 1.0,
    maxSingleNameCapPct: 25,
    preferredBroker: "IBKR",
  });
  for (let day = 1; day <= 24; day += 1) {
    recordDailyDisciplineProgress(
      `2026-12-${String(day).padStart(2, "0")}`,
      3,
    );
  }
  addTradeJournalEntry(
    makeEntry({
      id: "wr-100-1",
      ticker: "NVDA",
      status: "hit_target",
      plannedRr: 2.5,
      riskPct: 1.0,
    }),
  );
  addTradeJournalEntry(
    makeEntry({
      id: "wr-100-2",
      ticker: "0700.HK",
      status: "hit_target",
      plannedRr: 2.0,
      riskPct: 1.0,
    }),
  );
  addTradeJournalEntry(
    makeEntry({
      id: "wr-100-3",
      ticker: "MSFT",
      status: "open",
      plannedRr: 2.0,
      riskPct: 0.75,
    }),
  );
  upsertPortfolioHolding({
    ticker: "NVDA",
    shares: 25,
    avgCost: 195,
    currency: "USD",
  });
  upsertPortfolioHolding({
    ticker: "0700.HK",
    shares: 200,
    avgCost: 500,
    currency: "HKD",
  });
}

beforeEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearTickerNotes();
  clearDisciplineHistory();
  clearWeeklyReviewHistory();
  resetPersonalRiskProfile();
  clearTradeJournalFxCache();
  vi.mocked(api.fetchMarketQuotes).mockReset().mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766563200,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketFx).mockReset().mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 0.1285,
    as_of: "2026-12-24T08:00:00Z",
    source: "yfinance",
    cached: true,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearTickerNotes();
  clearDisciplineHistory();
  clearWeeklyReviewHistory();
  resetPersonalRiskProfile();
  clearTradeJournalFxCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Block 1: TradeJournalPanel Behavioral RTL Tests (8 tests) ────────────────

describe("TradeJournalPanel — solid opaque editorial craft & zero color-mix", () => {
  it("1. renders solid opaque surfaces, semantic status selects, realized R badges, R-curve, and Edge Autopsy cards with zero color-mix", async () => {
    seedMixedJournalWithLeaks();
    render(<TradeJournalPanel />);
    await act(async () => {
      await Promise.resolve();
    });

    const panel = screen.getByTestId("trade-journal-panel");

    // Solid opaque KPI cards, R-curve, Edge Autopsy, and desktop table
    expect(screen.getByTestId("journal-kpi-total")).toHaveClass(
      "bg-[var(--al-surface-elevated)]",
    );
    expect(screen.getByTestId("journal-r-curve")).toHaveClass(
      "bg-[var(--al-surface-elevated)]",
    );
    expect(screen.getByTestId("journal-edge-autopsy")).toHaveClass(
      "bg-[var(--al-surface-elevated)]",
    );

    // Solid semantic borders on status selects (hit_target / stopped / open / planned)
    expect(screen.getByTestId("journal-status-select-sp-hk-win")).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(
      screen.getByTestId("journal-status-select-sp-us-stop-over"),
    ).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    expect(screen.getByTestId("journal-status-select-sp-us-open")).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
    );
    expect(
      screen.getByTestId("journal-status-select-sp-us-planned"),
    ).toHaveClass("border-[var(--al-outline)]", "bg-white", "dark:bg-[#161e2e]");

    // Solid borders on Realized R badges & Edge Autopsy grade/tags (+3.0R & -1.0R -> +1.0R exp -> Grade A emerald)
    expect(screen.getByTestId("journal-realized-r-sp-hk-win")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(
      screen.getByTestId("journal-realized-r-sp-us-stop-over"),
    ).toHaveClass("border-rose-300", "dark:border-rose-800");
    expect(screen.getByTestId("journal-edge-grade")).toHaveTextContent(
      "Discipline Grade A",
    );
    expect(screen.getByTestId("journal-edge-grade")).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(
      screen.getByTestId("journal-autopsy-tag-risk-sizing"),
    ).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(panel);
  });

  it("2. styles active brushed-gold sort pills (Newest / Best +R / Worst -R / Risk %) and filter pills (Status, Currency, In Book, With Lesson, Outcomes)", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 500,
      currency: "HKD",
    });
    seedMixedJournalWithLeaks();
    render(<TradeJournalPanel />);
    await act(async () => {
      await Promise.resolve();
    });

    const panel = screen.getByTestId("trade-journal-panel");

    // 4 Sort pills switch brushed-gold cleanly
    for (const mode of ["newest", "best_r", "worst_r", "risk_pct"] as const) {
      const btn = screen.getByTestId(`journal-sort-${mode}`);
      fireEvent.click(btn);
      expect(btn).toHaveAttribute("aria-pressed", "true");
      expect(btn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    }

    // Status tabs & Currency scope pills use solid brushed-gold when active
    fireEvent.click(screen.getByTestId("journal-filter-closed"));
    expect(screen.getByTestId("journal-filter-closed")).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
    );
    fireEvent.click(screen.getByTestId("journal-filter-all"));

    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(screen.getByTestId("journal-currency-hkd")).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
    );
    expect(screen.getByTestId("journal-currency-hkd").style.background).toBe(
      "",
    );
    fireEvent.click(screen.getByTestId("journal-currency-all"));

    // In Book & With Lesson conditional filters use solid brushed-gold
    const inBookBtn = screen.getByTestId("journal-filter-in-book");
    const withLessonBtn = screen.getByTestId("journal-filter-with-lesson");
    fireEvent.click(inBookBtn);
    expect(inBookBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    fireEvent.click(inBookBtn);

    fireEvent.click(withLessonBtn);
    expect(withLessonBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    fireEvent.click(withLessonBtn);

    // Outcome pills use solid semantic borders with zero color-mix
    const winsBtn = screen.getByTestId("journal-outcome-wins");
    fireEvent.click(winsBtn);
    expect(winsBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");

    const lossesBtn = screen.getByTestId("journal-outcome-losses");
    fireEvent.click(lossesBtn);
    expect(lossesBtn).toHaveAttribute("aria-pressed", "true");

    const oversizedBtn = screen.getByTestId("journal-outcome-oversized");
    fireEvent.click(oversizedBtn);
    expect(oversizedBtn).toHaveClass(
      "border-amber-300",
      "dark:border-amber-800",
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(panel);
  });

  it("3. enforces brushed-gold Hide $ privacy mask across DOM sizing, live open P&L, unified FX strip, and Copy Brief Markdown export", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766563200,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 515,
              change_1d_pct: 1.5,
              change_1w_pct: 3.0,
              volume: 15_000_000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766563200,
        count: 1,
        rows: [
          {
            ticker: "AAPL",
            sectors: ["us_tech"],
            price: 212,
            change_1d_pct: 2.0,
            change_1w_pct: 4.0,
            volume: 32_000_000,
            error: null,
          },
        ],
      };
    });

    addTradeJournalEntry(
      makeEntry({
        id: "priv-us",
        ticker: "AAPL",
        status: "open",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        shares: 25,
        notional: 5_000,
        riskAmount: 250,
        riskPct: 1.0,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "priv-hk",
        ticker: "0700.HK",
        status: "open",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 530,
        shares: 100,
        notional: 50_000,
        riskAmount: 1_000,
        riskPct: 1.0,
      }),
    );

    render(<TradeJournalPanel />);
    await screen.findByTestId("journal-unified-pnl");

    const toggleBtn = screen.getByTestId("journal-privacy-toggle-btn");
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(toggleBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(toggleBtn).toHaveTextContent("Show $");

    // Notional, risk, open P&L, and unified FX P&L are masked to •••• while R-multiples stay visible
    expect(screen.getByTestId("journal-notional-priv-us")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-risk-priv-us")).toHaveTextContent(
      "•••• · 1.0%",
    );
    expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-open-pnl-hkd")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-unified-pnl-value")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-live-pnl-AAPL")).toHaveTextContent(
      "+1.2R",
    );
    expect(screen.getByTestId("journal-unified-currency-toggle")).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
    );

    // Copy Brief Markdown honors privacy mask and flips with solid emerald border
    const copyBtn = screen.getByTestId("journal-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("Privacy Mask Active");
    expect(md).toContain("Notional [Hidden]");
    expect(md).not.toContain("$5,000");
    expect(md).not.toContain("HK$50,000");
    expect(copyBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(
      screen.getByTestId("trade-journal-panel"),
    );
  });

  it("4. opens solid opaque ManualTradeEntryModal with brushed-gold quick-lesson chips, solid rose error & amber cap alerts, and saves entry", () => {
    render(<TradeJournalPanel />);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));

    const modal = screen.getByTestId("journal-manual-log-modal");
    expect(modal).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    // Trigger solid rose validation error first (LONG stop above entry)
    fireEvent.change(screen.getByTestId("journal-manual-ticker"), {
      target: { value: "NVDA" },
    });
    fireEvent.change(screen.getByTestId("journal-manual-shares"), {
      target: { value: "50" },
    });
    fireEvent.change(screen.getByTestId("journal-manual-entry"), {
      target: { value: "200" },
    });
    fireEvent.change(screen.getByTestId("journal-manual-stop"), {
      target: { value: "210" },
    });
    fireEvent.change(screen.getByTestId("journal-manual-target"), {
      target: { value: "240" },
    });
    const errorBanner = screen.getByTestId("journal-manual-error");
    expect(errorBanner).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    // Fix stop below entry with oversized >1.5% risk to verify solid amber cap warning
    fireEvent.change(screen.getByTestId("journal-manual-stop"), {
      target: { value: "185" },
    });
    const capWarning = screen.getByTestId("journal-manual-risk-cap-warning");
    expect(capWarning).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );

    // 1-tap brushed-gold Quick-Lesson Starter Chip
    const preset = JOURNAL_QUICK_LESSON_PRESETS[0];
    const chip = screen.getByTestId(
      `journal-manual-lesson-preset-${preset.id}`,
    );
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(chip).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("journal-manual-lesson")).toHaveValue(
      preset.text,
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(modal);

    fireEvent.click(screen.getByTestId("journal-manual-submit-btn"));
    expect(
      screen.queryByTestId("journal-manual-log-modal"),
    ).not.toBeInTheDocument();
    const saved = readTradeJournal();
    expect(saved).toHaveLength(1);
    expect(saved[0].lesson).toBe(preset.text);
  });

  it("5. flips Copy Autopsy & Save Lesson to solid emerald single-SVG <Check /> confirmations (zero raw ✓) and Apply 0.5% Cap to solid emerald active pill", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({ defaultRiskPct: 1.5 });
    seedMixedJournalWithLeaks();
    render(<TradeJournalPanel />);

    // Copy Autopsy -> solid emerald single-SVG <Check /> + "Copied" (zero literal ✓)
    const copyBtn = screen.getByTestId("journal-copy-autopsy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(copyBtn.style.borderColor).toBe("");

    // Save Lesson -> solid emerald single-SVG <Check /> + "Saved NVDA" (zero literal ✓)
    const saveBtn = screen.getByTestId("journal-save-autopsy-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveTextContent("Saved NVDA");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(getTickerNote("NVDA")?.note).toContain("[Journal Autopsy]");

    // Apply 0.5% Defensive Cap (brushed gold) -> solid emerald active pill
    const applyBtn = screen.getByTestId("journal-apply-defensive-risk-btn");
    expect(applyBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    fireEvent.click(applyBtn);

    const activePill = screen.getByTestId("journal-defensive-cap-active");
    expect(activePill).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(activePill.textContent).not.toContain("✓");
    expect(activePill.querySelectorAll("svg")).toHaveLength(1);

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(
      screen.getByTestId("trade-journal-panel"),
    );

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(copyBtn).toHaveTextContent("Copy Autopsy");
    expect(saveBtn).toHaveTextContent("Save Lesson");
  });

  it("6. renders HKEX 0700.HK board-lot entry with solid Near stop/Near target chips, brushed-gold Stop Armed, and solid brushed-gold Undo banner", async () => {
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766563200,
          count: 2,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 492, // within 2% of 490 stop -> Near stop
              change_1d_pct: -1.6,
              change_1w_pct: -2.4,
              volume: 18_000_000,
              error: null,
            },
            {
              ticker: "9988.HK",
              sectors: ["hk_tech"],
              price: 118, // near 120 target -> Near target
              change_1d_pct: 3.1,
              change_1w_pct: 6.2,
              volume: 22_000_000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766563200,
        count: 0,
        rows: [],
      };
    });

    addTradeJournalEntry(
      makeEntry({
        id: "hk-near-stop",
        ticker: "0700.HK",
        status: "open",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 530,
        shares: 100,
        lots: 1,
        lotSize: 100,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "hk-near-target",
        ticker: "9988.HK",
        status: "open",
        entryPrice: 100,
        stopPrice: 92,
        targetPrice: 120,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 10_000,
        riskAmount: 800,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "hk-planned",
        ticker: "1299.HK",
        status: "planned",
        entryPrice: 65,
        stopPrice: 60,
        targetPrice: 75,
        shares: 200,
        lots: 1,
        lotSize: 200,
        notional: 13_000,
        riskAmount: 1_000,
      }),
    );

    render(<TradeJournalPanel />);

    // HKEX 0700.HK row shows 100 sh (1 lot) & solid rose Near stop chip
    const stopBadge = await screen.findByTestId("journal-live-pnl-0700.HK");
    expect(stopBadge).toHaveClass("border-rose-300", "dark:border-rose-800");
    expect(within(stopBadge).getByText("Near stop")).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    expect(screen.getByTestId("journal-row-hk-near-stop")).toHaveTextContent(
      "100 sh (1 lot)",
    );

    // 9988.HK row shows solid emerald Near target chip
    const targetBadge = await screen.findByTestId("journal-live-pnl-9988.HK");
    expect(targetBadge).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(within(targetBadge).getByText("Near target")).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );

    // Arm Stop flips cleanly to brushed-gold Stop Armed
    const armBtn = screen.getByTestId("journal-arm-stop-btn-hk-near-stop");
    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("Stop Armed");
    expect(armBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    // Quick Fill -> Open on planned HKEX entry surfaces solid brushed-gold Undo banner
    const quickOpen = screen.getByTestId("journal-quick-open-hk-planned");
    expect(quickOpen).toHaveClass(...GOLD_ACTIVE_CLASSES);
    fireEvent.click(quickOpen);

    const undoBanner = screen.getByTestId("journal-undo-banner");
    expect(undoBanner).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );
    expect(screen.getByTestId("journal-undo-btn")).toHaveClass(
      "border-[var(--al-gold)]",
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(
      screen.getByTestId("trade-journal-panel"),
    );
  });

  it("7. renders solid streak strip, solid amber oversized pill, and solid brushed-gold reset CTAs in empty search/currency states", async () => {
    seedMixedJournalWithLeaks();
    render(<TradeJournalPanel />);
    await act(async () => {
      await Promise.resolve();
    });

    const streak = screen.getByTestId("journal-current-streak");
    expect(streak).toHaveClass("border-amber-300", "dark:border-amber-800");

    const oversizedBtn = screen.getByTestId("journal-streak-oversized-btn");
    expect(oversizedBtn).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );
    fireEvent.click(oversizedBtn);
    expect(oversizedBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    // Non-matching search -> solid brushed-gold Reset search & filters button
    fireEvent.change(screen.getByTestId("journal-search-input"), {
      target: { value: "zzzz-no-match" },
    });
    const resetSearchBtn = screen.getByTestId("journal-reset-search-filters");
    expect(resetSearchBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    fireEvent.click(resetSearchBtn);

    // Remove 0700.HK and filter HKD -> solid brushed-gold Show All Currencies button
    fireEvent.click(screen.getByTestId("journal-remove-btn-sp-hk-win"));
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    const resetCurrencyBtn = screen.getByTestId("journal-reset-currency-btn");
    expect(resetCurrencyBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(
      screen.getByTestId("trade-journal-panel"),
    );
  });

  it("8. enforces mobile 390×844 zero-overflow wrapping and strictly zero nested interactives across TradeJournalPanel", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 500,
      currency: "HKD",
    });
    seedMixedJournalWithLeaks();
    render(<TradeJournalPanel />);
    await act(async () => {
      await Promise.resolve();
    });

    const panel = screen.getByTestId("trade-journal-panel");
    expect(panel).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");
    expect(screen.getByTestId("journal-search-filter-row")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("journal-sort-bar")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("journal-outcome-filter-bar")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    const mobileCard = screen.getByTestId("journal-mobile-card-sp-hk-win");
    expect(mobileCard).toHaveClass(
      "min-w-0",
      "max-w-full",
      "overflow-hidden",
      "bg-[var(--al-surface-elevated)]",
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(panel);
  });
});

// ── Block 2: WeeklyReviewPacketCard Behavioral RTL Tests (8 tests) ───────────

describe("WeeklyReviewPacketCard — solid opaque editorial craft & zero color-mix", () => {
  it("9. renders solid opaque card, 4-pillar grid, solid Grade D/B/A badges, and solid amber Focus pill with zero color-mix", () => {
    const { rerender } = render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const card = screen.getByTestId("weekly-review-packet-card");
    expect(card).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    // Grade D (10/100) uses solid rose editorial surface
    expect(screen.getByTestId("weekly-review-grade-badge")).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    // Focus pill uses solid amber editorial surface
    const focusPill = within(
      screen.getByTestId("weekly-review-pillar-bars"),
    ).getByText("Focus");
    expect(focusPill).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );
    expect(focusPill.style.borderColor).toBe("");

    // Grade B (74/100) uses solid amber badge
    act(() => {
      seedWeeklyReviewScore74();
    });
    expect(screen.getByTestId("weekly-review-grade-badge")).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );

    // Grade A (100/100) uses solid emerald badge
    act(() => {
      clearTradeJournal();
      clearPortfolioState();
      clearDisciplineHistory();
      seedWeeklyReviewScore100();
    });
    rerender(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );
    expect(screen.getByTestId("weekly-review-grade-badge")).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(card);
  });

  it("10. highlights active brushed-gold 3-lens pillar sort (Default / Weakest First / Strongest First) & opens solid coaching inspector drawer", () => {
    seedWeeklyReviewScore74();
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const card = screen.getByTestId("weekly-review-packet-card");

    const defaultBtn = screen.getByTestId("weekly-pillar-sort-default");
    const weakestBtn = screen.getByTestId("weekly-pillar-sort-weakest");
    const strongestBtn = screen.getByTestId("weekly-pillar-sort-strongest");

    expect(defaultBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    fireEvent.click(weakestBtn);
    expect(weakestBtn).toHaveAttribute("aria-pressed", "true");
    expect(weakestBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    fireEvent.click(strongestBtn);
    expect(strongestBtn).toHaveAttribute("aria-pressed", "true");
    expect(strongestBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    // Inspect maxed pillar (riskRules 20/20) -> solid opaque coaching drawer & solid emerald Maxed badge
    const riskBar = screen.getByTestId("weekly-review-pillar-bar-riskRules");
    fireEvent.click(riskBar);
    expect(riskBar).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );

    const drawer = screen.getByTestId("weekly-review-pillar-inspector");
    expect(drawer).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(
      screen.getByTestId("weekly-review-pillar-inspector-upside"),
    ).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-emerald-950",
    );

    // Inspect partial pillar (portfolio 13/20) -> solid brushed-gold upside pill + /portfolio CTA
    fireEvent.click(screen.getByTestId("weekly-review-pillar-bar-portfolio"));
    expect(
      screen.getByTestId("weekly-review-pillar-inspector-upside"),
    ).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(
      screen.getByTestId("weekly-review-pillar-inspector-cta"),
    ).toHaveClass(...GOLD_ACTIVE_CLASSES);

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(card);
  });

  it("11. styles brushed-gold historical snapshot selector pills and solid comparison inspector across up/down/flat deltas", () => {
    seedWeeklyReviewScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 58,
      grade: "C",
    });
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W51",
      dateStamp: "2026-12-17",
      processScore: 86,
      grade: "A",
    });
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      processScore: 74,
      grade: "B",
    });

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const card = screen.getByTestId("weekly-review-packet-card");
    const w50Btn = screen.getByTestId("weekly-review-history-item-2026-W50");
    const w51Btn = screen.getByTestId("weekly-review-history-item-2026-W51");
    const w52Btn = screen.getByTestId("weekly-review-history-item-2026-W52");

    // Current week W52 is solid brushed-gold by default
    expect(w52Btn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    // Selecting W50 highlights it in solid brushed-gold & shows solid emerald upward delta
    fireEvent.click(w50Btn);
    expect(w50Btn).toHaveAttribute("aria-pressed", "true");
    expect(w50Btn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(
      screen.getByTestId("weekly-review-history-inspector-delta"),
    ).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );

    // Selecting W51 switches solid brushed-gold highlight & shows solid rose downward delta
    fireEvent.click(w51Btn);
    expect(w51Btn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(w50Btn).not.toHaveClass("bg-[#fef9eb]");
    expect(
      screen.getByTestId("weekly-review-history-inspector-delta"),
    ).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    // Selecting W52 shows solid neutral slate baseline badge
    fireEvent.click(w52Btn);
    expect(
      screen.getByTestId("weekly-review-history-inspector-delta"),
    ).toHaveClass(
      "border-slate-300",
      "bg-slate-100",
      "dark:border-slate-600",
      "dark:bg-slate-800",
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(card);
  });

  it("12. renders solid Light/Dark WoW delta pill across up (emerald), down (rose), and flat (slate) states with zero translucent borders", () => {
    seedWeeklyReviewScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W51",
      dateStamp: "2026-12-17",
      processScore: 60,
      grade: "C",
    });

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const deltaPill = screen.getByTestId("weekly-review-delta-pill");
    expect(deltaPill).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );

    act(() => {
      saveWeeklyReviewSnapshot({
        weekKey: "2026-W51",
        dateStamp: "2026-12-17",
        processScore: 84,
        grade: "B",
      });
    });
    expect(deltaPill).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    act(() => {
      saveWeeklyReviewSnapshot({
        weekKey: "2026-W51",
        dateStamp: "2026-12-17",
        processScore: 74,
        grade: "B",
      });
    });
    expect(deltaPill).toHaveClass(
      "border-slate-300",
      "bg-slate-100",
      "dark:border-slate-600",
      "dark:bg-slate-800",
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(
      screen.getByTestId("weekly-review-packet-card"),
    );
  });

  it("13. enforces brushed-gold Hide $ privacy mask on DOM monetary metrics and exported Copy Weekly Review Markdown", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    seedWeeklyReviewScore74();
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const toggle = screen.getByTestId("weekly-review-privacy-toggle");
    const balances = screen.getByTestId("weekly-review-pillar-risk-balances");
    expect(balances).toHaveTextContent("$80,000 · HK$640,000");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(balances).toHaveAttribute("data-masked", "true");
    expect(balances).toHaveTextContent("•••• · ••••");

    await act(async () => {
      fireEvent.click(screen.getByTestId("weekly-review-copy-btn"));
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("| US Account Equity | •••• |");
    expect(md).toContain("| HKEX Account Equity | •••• |");
    expect(md).not.toContain("$");
    expect(md).not.toContain("HK$");
    expect(md).not.toContain("80,000");
    expect(md).not.toContain("640,000");

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(
      screen.getByTestId("weekly-review-packet-card"),
    );
  });

  it("14. flips Copy Weekly Review, Download .md, and Share Card to solid emerald single-SVG <Check /> confirmations (zero raw ✓) with 2000ms reset", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(shareCardExport, "downloadShareCardPng").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const createUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-weekly-solid");
    const revokeUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      seedWeeklyReviewScore74();
      render(
        <WeeklyReviewPacketCard
          todayHktKey={FIXED_TODAY_HKT}
          now={FIXED_NOW}
        />,
      );

      const copyBtn = screen.getByTestId("weekly-review-copy-btn");
      const downloadBtn = screen.getByTestId("weekly-review-download-btn");
      const shareBtn = screen.getByTestId("weekly-review-share-card-btn");

      await act(async () => {
        fireEvent.click(copyBtn);
        fireEvent.click(downloadBtn);
        fireEvent.click(shareBtn);
      });

      for (const [btn, label] of [
        [copyBtn, "Copied Review"],
        [downloadBtn, "Saved .md"],
        [shareBtn, "Card Saved"],
      ] as const) {
        expect(btn.textContent).toBe(label);
        expect(btn.textContent).not.toContain("✓");
        expect(btn.querySelectorAll("svg")).toHaveLength(1);
        expect(btn).toHaveClass(
          "border-emerald-300",
          "dark:border-emerald-800",
        );
        expect(btn.style.borderColor).toBe("");
        expect(btn.style.backgroundColor).toBe("var(--al-green-bg)");
      }

      assertDomZeroColorMixZeroGlassZeroNestedInteractives(
        screen.getByTestId("weekly-review-packet-card"),
      );

      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Weekly Review");
      expect(downloadBtn).toHaveTextContent("Download .md");
      expect(shareBtn).toHaveTextContent("Share Card");
    } finally {
      anchorClickSpy.mockRestore();
      revokeUrlSpy.mockRestore();
      createUrlSpy.mockRestore();
    }
  });

  it("15. flips Log Week to solid emerald single-SVG <Check /> confirmation (zero raw ✓) and settles into brushed-gold Logged W52", () => {
    vi.useFakeTimers();
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    seedWeeklyReviewScore74();
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const logBtn = screen.getByTestId("weekly-review-save-snapshot-btn");
    expect(logBtn).toHaveTextContent("Log Week");

    act(() => {
      fireEvent.click(logBtn);
    });

    expect(logBtn.textContent).toBe("Logged W52");
    expect(logBtn.textContent).not.toContain("✓");
    expect(logBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(logBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(logBtn.style.borderColor).toBe("");
    expect(logBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(
      screen.getByTestId("weekly-review-packet-card"),
    );

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(logBtn.textContent).toBe("Logged W52");
    expect(logBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
  });

  it("16. enforces mobile 390×844 wrapping hygiene, print:hidden controls, and strictly zero nested interactives across WeeklyReviewPacketCard", () => {
    seedWeeklyReviewScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 60,
      grade: "C",
    });
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      processScore: 74,
      grade: "B",
    });

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    // Open BOTH pillar coaching inspector & history snapshot comparison inspector
    fireEvent.click(screen.getByTestId("weekly-review-pillar-bar-journal"));
    fireEvent.click(screen.getByTestId("weekly-review-history-item-2026-W50"));

    const card = screen.getByTestId("weekly-review-packet-card");
    expect(card).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");
    expect(screen.getByTestId("weekly-review-pillar-sort")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "print:hidden",
    );
    expect(screen.getByTestId("weekly-review-pillar-inspector")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "print:hidden",
    );
    expect(screen.getByTestId("weekly-review-history-inspector")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("weekly-review-actions")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "print:hidden",
    );

    assertDomZeroColorMixZeroGlassZeroNestedInteractives(card);
  });
});

// ── Block 3: Static Source Hygiene Guards on BOTH Components (4 tests) ───────

describe("Static source hygiene guards — TradeJournalPanel & WeeklyReviewPacketCard", () => {
  it("17. enforces ZERO color-mix( occurrences anywhere in TradeJournalPanel.tsx and WeeklyReviewPacketCard.tsx", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      const name = path.basename(filePath);
      expect(raw, `${name} raw source must have 0 color-mix(`).not.toMatch(
        COLOR_MIX_RE,
      );
      expect(
        stripped,
        `${name} code must have 0 color-mix(`,
      ).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("18. enforces ZERO .al-glass, ZERO backdrop-blur, ZERO /10|/12|/15|/20, and ZERO dark:bg-*-950/ in BOTH components", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      const name = path.basename(filePath);
      expect(raw, `${name} must have 0 .al-glass`).not.toMatch(AL_GLASS_RE);
      expect(raw, `${name} must have 0 backdrop-blur`).not.toMatch(
        BACKDROP_BLUR_RE,
      );
      expect(
        stripped,
        `${name} must have 0 /10|/12|/15|/20 translucent classes`,
      ).not.toMatch(TRANSLUCENT_OPACITY_STEP_RE);
      expect(
        stripped,
        `${name} must have 0 dark:bg-*-950/ translucent classes`,
      ).not.toMatch(TRANSLUCENT_DARK_950_RE);
    }
  });

  it("19. verifies solid opaque Light/Dark editorial surface & border tokens are wired in BOTH components", () => {
    const requiredTokens = [
      "bg-white",
      "dark:bg-[#161e2e]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
      "bg-amber-50",
      "bg-rose-50",
      "dark:bg-[#2a1219]",
      "border-emerald-300",
      "dark:border-emerald-800",
      "border-rose-300",
      "dark:border-rose-800",
      "border-amber-300",
      "dark:border-amber-800",
      "border-[var(--al-gold)]",
    ] as const;

    for (const filePath of OWNED_COMPONENT_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const name = path.basename(filePath);
      for (const token of requiredTokens) {
        expect(
          stripped,
          `${name} must include solid editorial token ${token}`,
        ).toContain(token);
      }
    }
  });

  it("20. enforces ZERO private host paths and ZERO duplicate checkmarks across BOTH components", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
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
      expect(raw, `${name} must not leak private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} must not contain double checkmarks`).not.toContain(
        DOUBLE_CHECK,
      );
      // Never pair a Lucide <Check /> icon with a raw "✓" in the same branch
      expect(
        raw,
        `${name} must not render literal ✓ alongside <Check />`,
      ).not.toMatch(/<Check\b[^>]*\/>[\s\S]{0,60}✓/);
    }
  });
});
