/**
 * Cycle 215 — Track 215A (`277th` Vitest Suite, EXACTLY 20 tests):
 * CommuteBriefPanel & DailyActionQueuePanel Solid Opaque Light/Dark Editorial Polish:
 *
 * - Block 1: Static Source Hygiene Guards on BOTH components (4 tests):
 *   1. Zero `color-mix(` (single-line or multiline, background or border) in both files.
 *   2. Zero `.al-glass` and zero `backdrop-blur` in both files.
 *   3. Zero translucent `/10`, `/15`, `/20` Tailwind opacity classes and zero
 *      `dark:bg-*-950/` in both files.
 *   4. Zero private host paths, zero double checkmarks, and verified solid opaque
 *      Light/Dark hex tokens present in both files.
 * - Block 2: `CommuteBriefPanel` Behavioral RTL Solid Polish Tests (8 tests):
 *   5. Solid opaque outer card, readiness strip (`readiness-plans-link`, gaps, events,
 *      reviewed), and zero `color-mix` inline styles anywhere in live DOM.
 *   6. Brushed-gold active states across market scope, triage bucket tabs, Gaps filter,
 *      and 4-lens sort strip (`Priority / 1D Move / Conviction / A–Z`).
 *   7. Thesis Drift banner, `Mark Seen` button, and row delta badges render in solid
 *      brushed-gold with zero `color-mix` and dismiss cleanly.
 *   8. Upcoming Catalyst radar chips (`imminent` amber, `dividend_soon` brushed-gold,
 *      `neutral` solid white/slate) render with zero `color-mix` inline styles.
 *   9. `Mark All Done` → solid emerald `100% · All reviewed` + `Blitz Complete · Replay`,
 *      and `Reset` restores brushed-gold `Mark All Done` with zero `color-mix`.
 *  10. Action bar solid feedback: `Copy 60s Brief` solid emerald, `Morning Packet (.md)`
 *      solid brushed-gold, `Arm Action Alerts` solid brushed-gold, `Active Plans` solid gold.
 *  11. HKEX `0700.HK` & `9988.HK` parity: `HKEX Only` scope, solid `commute-blitz-scope-badge`
 *      (zero `bg-black/15`), `HK$` levels, solid brushed-gold `30s Read`, and `Auto-Brief Routine`
 *      + `.ics` solid emerald feedback.
 *  12. Mobile `390×844` wrap safety (`min-w-0`, `max-w-full`, `flex-wrap`), zero nested
 *      interactive controls, and full live DOM hygiene (zero `color-mix`, `.al-glass`,
 *      `backdrop-blur`, `/10`/`/15`/`/20`, `dark:bg-*-950/`).
 * - Block 3: `DailyActionQueuePanel` Behavioral RTL Solid Polish Tests (8 tests):
 *  13. Solid opaque outer card and 3-step cards (`bg-slate-50 dark:bg-[#111827]` →
 *      solid emerald `border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]`).
 *  14. HKT session window switcher (`Auto / 08:15 HK / 12:15 Lunch / 21:00 US / Weekend`)
 *      solid brushed-gold active state, solid inactive pills, solid session label & Preview badge.
 *  15. Step 1 portfolio guard solid rose (`STOP AT RISK`), solid amber (`TRIM`), solid white
 *      (`HOLD`/`STOPS`), solid snapshot card, and solid brushed-gold `Arm Missing Stops` → emerald.
 *  16. `Hide $` privacy mask toggles into brushed-gold `Show $`, masks balances with `••••`,
 *      and exports `[Hidden]` into `Copy Daily Brief` Markdown.
 *  17. `Copy Daily Brief` solid emerald single-SVG `Copied Brief` (2s revert) and Step 2
 *      `Save Note` solid emerald single-SVG `Saved` with zero duplicate checkmarks.
 *  18. HKEX `0700.HK` parity across Step 1 (`HK$` totals), Step 2 (`30s Read` & `Pinned` solid
 *      brushed-gold), and Step 3 (`200 sh (2 lots) @ HK$341.00`, solid emerald checked row & copy).
 *  19. `Complete Ritual` (solid brushed-gold) → `3 / 3 Steps`, solid emerald `Session Complete`,
 *      solid brushed-gold `1d Sleep-Well Streak`, and clean `Reset`.
 *  20. Mobile `390×844` wrap safety across switcher, header, Step 1/2/3 footers, and Quick Bridges,
 *      zero nested interactives, zero duplicate button checkmarks, and full live DOM hygiene.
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

import {
  CommuteBriefPanel,
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
} from "@/components/CommuteBriefPanel";
import {
  DAILY_BRIEF_COPY_FEEDBACK_MS,
  DailyActionQueuePanel,
  clearDailyActionQueueState,
  resetDailyActionQueueMarketCache,
} from "@/components/DailyActionQueuePanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts, upsertSingleLevelAlert } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import {
  clearLastSeenSnapshots,
  saveLastSeenSnapshots,
} from "@/lib/thesis-drift-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import { addTradeJournalEntry, clearTradeJournal } from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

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
  fetchSignalCard: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketFx: vi.fn(),
  createBatch: vi.fn(),
}));

// ── Static Source Hygiene Constants & Helpers ────────────────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const COMMUTE_PATH = path.join(COMPONENTS_ROOT, "CommuteBriefPanel.tsx");
const DAILY_PATH = path.join(COMPONENTS_ROOT, "DailyActionQueuePanel.tsx");
const TARGET_PATHS = [COMMUTE_PATH, DAILY_PATH] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_SLASH_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const GOLD_ACTIVE_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const EMERALD_SOLID_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
] as const;

const EMERALD_TOKEN_FEEDBACK_TOKENS = [
  "border-emerald-300",
  "bg-[var(--al-green-bg)]",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
] as const;

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertDomSolidAndClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SLASH_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }

  const interactiveSelector = "a, button, input, select, textarea";
  const interactiveNodes = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactiveNodes) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

// ── Shared Fixture Builders ──────────────────────────────────────────────────

const FIXED_NOW = new Date("2026-12-23T00:15:00Z"); // 08:15 HKT
const FIXED_EVENING_NOW = new Date("2026-12-23T13:00:00Z"); // 21:00 HKT

let cardIdSeq = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? cardIdSeq++;
  const isHk = ticker.endsWith(".HK");
  const defaultSpot = isHk ? 388.4 : 196.4;
  const currency = isHk ? "HKD" : "USD";
  return {
    id,
    ticker,
    run_id: `run-215a-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} demand catalyst.`,
    key_risk: `${ticker} downside risk.`,
    confidence: 0.88,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: isHk ? "HK Tech" : "AI Semiconductors",
    price_snapshot: [{ ticker, price: defaultSpot, currency }],
    technical_snapshot: [
      {
        ticker,
        current_price: defaultSpot,
        support_level: Number((defaultSpot * 0.95).toFixed(2)),
        resistance_level: Number((defaultSpot * 1.08).toFixed(2)),
      },
    ],
    created_at: `2026-12-23T00:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    // 0700.HK: HKEX Action / Review (3 Bull, 1 Neutral, avg conv 4.5, 89% evid)
    makeCard("0700.HK", 1, "BULLISH", 5, {
      confidence: 0.9,
      one_line: "Evergreen games and Video Accounts lift operating margin.",
    }),
    makeCard("0700.HK", 2, "BULLISH", 5, { confidence: 0.9 }),
    makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 4, "NEUTRAL", 4, { confidence: 0.88 }),

    // NVDA: US Action / Review (2 Bull, 88% evid)
    makeCard("NVDA", 1, "BULLISH", 4, {
      confidence: 0.9,
      one_line: "Blackwell rack deliveries track ahead of datacenter guidance.",
    }),
    makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),

    // MSFT: US Watch Levels (split bull/bear)
    makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.85 }),
    makeCard("MSFT", 2, "BEARISH", 4, { confidence: 0.83 }),

    // 9988.HK: HKEX Safe to Ignore (neutral)
    makeCard("9988.HK", 1, "NEUTRAL", 2, {
      confidence: 0.78,
      price_snapshot: [{ ticker: "9988.HK", price: 96.5, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "9988.HK",
          current_price: 96.5,
          support_level: 91.0,
          resistance_level: 105.0,
        },
      ],
    }),
    makeCard("9988.HK", 2, "NEUTRAL", 2, { confidence: 0.78 }),
  ];
}

function mockDefaultMarketApis() {
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
        scanned_at: 1766450000,
        count: 2,
        rows: [
          {
            ticker: "0700.HK",
            name: "Tencent",
            sectors: ["HK Tech"],
            price: 388.4,
            change_1d_pct: 3.6,
            change_1w_pct: 5.2,
            volume: 18_500_000,
            error: null,
          },
          {
            ticker: "9988.HK",
            name: "Alibaba",
            sectors: ["HK Tech"],
            price: 96.5,
            change_1d_pct: -0.8,
            change_1w_pct: -1.4,
            volume: 12_200_000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766450000,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          name: "NVIDIA",
          sectors: ["AI Semiconductors"],
          price: 196.4,
          change_1d_pct: 4.2,
          change_1w_pct: 6.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          name: "Microsoft",
          sectors: ["Software"],
          price: 428.0,
          change_1d_pct: -0.5,
          change_1w_pct: 1.1,
          volume: 20_000_000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T00:15:00Z",
    items: [
      {
        ticker: "MSFT",
        earnings_date: "2026-12-28",
        days_to_earnings: 5,
        is_earnings_estimate: false,
        eps_estimate_avg: 3.12,
        eps_estimate_low: 3.01,
        eps_estimate_high: 3.24,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "imminent",
      },
      {
        ticker: "0700.HK",
        earnings_date: null,
        days_to_earnings: null,
        is_earnings_estimate: false,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: "2026-12-26",
        dividend_date: "2027-01-12",
        days_to_dividend: 3,
        event_risk_level: "dividend_soon",
      },
      {
        ticker: "NVDA",
        earnings_date: "2027-02-25",
        days_to_earnings: 64,
        is_earnings_estimate: true,
        eps_estimate_avg: null,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "clear",
      },
    ],
  });

  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    as_of: "2026-12-23T00:15:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    regime_note: "Breadth constructive across US & HKEX.",
    vix_level: 14.2,
    indices: [],
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USD/HKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-23T00:15:00Z",
    source: "fallback",
    cached: true,
  });
}

beforeEach(() => {
  cardIdSeq = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearLastSeenSnapshots();
  clearTickerNotes();
  clearTradeJournal();
  vi.clearAllMocks();
  mockDefaultMarketApis();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearLastSeenSnapshots();
  clearTickerNotes();
  clearTradeJournal();
  vi.restoreAllMocks();
});

// ── Block 1: Static Source Hygiene Guards on BOTH Components (4 Tests) ───────

describe("Static Source Hygiene Guards — CommuteBriefPanel & DailyActionQueuePanel", () => {
  it("1. enforces ZERO color-mix( occurrences (background or border, single-line or multiline) in both components", () => {
    for (const filePath of TARGET_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(
        stripped,
        `${path.basename(filePath)} must contain 0 color-mix( washes`,
      ).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("2. enforces ZERO .al-glass and ZERO backdrop-blur across both components", () => {
    for (const filePath of TARGET_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped, `${path.basename(filePath)} zero al-glass`).not.toMatch(
        AL_GLASS_RE,
      );
      expect(
        stripped,
        `${path.basename(filePath)} zero backdrop-blur`,
      ).not.toMatch(BACKDROP_BLUR_RE);
    }
  });

  it("3. enforces ZERO translucent /10, /15, /20 opacity utilities and ZERO dark:bg-*-950/ in both components", () => {
    for (const filePath of TARGET_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(
        stripped,
        `${path.basename(filePath)} zero /10|/15|/20`,
      ).not.toMatch(TRANSLUCENT_SLASH_RE);
      expect(
        stripped,
        `${path.basename(filePath)} zero dark:bg-*-950/`,
      ).not.toMatch(DARK_950_TRANSLUCENT_RE);
    }
  });

  it("4. enforces ZERO private host paths, ZERO double checkmarks, and verifies solid opaque Light/Dark hex tokens in both components", () => {
    for (const filePath of TARGET_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      const name = path.basename(filePath);

      expect(raw, `${name} zero Windows host path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${name} zero macOS host path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} zero Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${name} zero private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} zero double checkmarks`).not.toContain(DOUBLE_CHECK);

      expect(stripped).toContain("bg-white");
      expect(stripped).toContain("dark:bg-[#161e2e]");
      expect(stripped).toContain("bg-[#fef9eb]");
      expect(stripped).toContain("dark:bg-[#241d0c]");
      expect(stripped).toContain("dark:bg-[#0d241b]");
    }
  });
});

// ── Block 2: CommuteBriefPanel Behavioral RTL Solid Polish (8 Tests) ─────────

describe("CommuteBriefPanel Solid Opaque Editorial Polish", () => {
  it("5. renders solid opaque outer card, readiness strip pills (plans/gaps/events/reviewed), and zero color-mix inline styles", async () => {
    addTradeJournalEntry({
      id: "tj-215a-plan",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 382,
      stopPrice: 368,
      targetPrice: 420,
      plannedRr: 2.71,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 76_400,
      riskAmount: 2800,
      riskPct: 1,
      status: "planned",
    });

    const { container } = render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        reviewedTickers={new Set(["0700.HK", "NVDA", "MSFT", "9988.HK"])}
        now={FIXED_NOW}
      />,
    );

    await screen.findByTestId("commute-move-1d-NVDA");
    await screen.findByTestId("commute-catalyst-chip-MSFT");

    const panel = screen.getByTestId("commute-brief-panel");
    expect(panel.className).toContain("bg-white");
    expect(panel.className).toContain("dark:bg-[#161e2e]");

    const strip = screen.getByTestId("commute-readiness-strip");
    expect(strip.className).toContain("bg-white");
    expect(strip.className).toContain("dark:bg-[#161e2e]");

    const plansLink = within(strip).getByTestId("readiness-plans-link");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(plansLink.className).toContain(token);
    }

    const gapsPill = within(strip).getByTestId("readiness-gaps-pill");
    expect(gapsPill.className).toContain("border-amber-300");
    expect(gapsPill.className).toContain("bg-amber-50");
    expect(gapsPill.className).toContain("dark:border-amber-800");
    expect(gapsPill.className).toContain("dark:bg-[#241d0c]");

    const eventsPill = within(strip).getByTestId("readiness-events-pill");
    expect(eventsPill.className).toContain("border-amber-300");
    expect(eventsPill.className).toContain("bg-amber-50");
    expect(eventsPill.className).toContain("dark:bg-[#241d0c]");

    const reviewedPill = within(strip).getByTestId("readiness-reviewed-pill");
    for (const token of EMERALD_SOLID_TOKENS) {
      expect(reviewedPill.className).toContain(token);
    }

    assertDomSolidAndClean(container);
  });

  it("6. applies brushed-gold solid active states across market scope, triage bucket tabs, Gaps filter, and 4-lens sort strip", async () => {
    const { container } = render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    await screen.findByTestId("commute-move-1d-NVDA");
    await screen.findByTestId("commute-catalyst-chip-MSFT");

    // Scope toggle default US + HKEX active in brushed-gold
    const combinedScope = screen.getByTestId("commute-scope-combined");
    const activeScope = screen.getByTestId("commute-scope-active");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(combinedScope.className).toContain(token);
    }
    fireEvent.click(activeScope);
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(activeScope.className).toContain(token);
    }
    fireEvent.click(combinedScope);

    // Triage filter Gaps: solid amber inactive -> brushed-gold active
    const gapsFilterBtn = screen.getByTestId("commute-filter-gaps");
    expect(gapsFilterBtn.className).toContain("border-amber-300");
    expect(gapsFilterBtn.className).toContain("bg-amber-50");
    expect(gapsFilterBtn.className).toContain("dark:bg-[#241d0c]");

    fireEvent.click(gapsFilterBtn);
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(gapsFilterBtn.className).toContain(token);
    }
    fireEvent.click(gapsFilterBtn);

    // 4-lens sort strip: Priority default brushed-gold -> Conviction brushed-gold
    const convSortBtn = screen.getByTestId("commute-sort-conviction");
    fireEvent.click(convSortBtn);
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(convSortBtn.className).toContain(token);
    }

    assertDomSolidAndClean(container);
  });

  it("7. renders Thesis Drift banner, Mark Seen button, and row delta badges in solid brushed-gold with zero color-mix and dismisses cleanly", async () => {
    saveLastSeenSnapshots({
      NVDA: {
        ticker: "NVDA",
        signal: "NEUTRAL",
        evidencePct: 80,
        spot: 185,
        daysToEarnings: 65,
        seenAt: "2026-12-22T00:15:00.000Z",
      },
      "0700.HK": {
        ticker: "0700.HK",
        signal: "BULLISH",
        evidencePct: 82,
        spot: 370,
        daysToEarnings: 40,
        seenAt: "2026-12-22T00:15:00.000Z",
      },
    });

    const { container } = render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    // Wait for async market quotes & catalysts to settle BEFORE clicking Mark Seen
    // so loaded CI runners never receive post-click quote drift after dismissal.
    await screen.findByTestId("commute-catalyst-chip-MSFT");
    const banner = await screen.findByTestId("commute-drift-banner");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(banner.className).toContain(token);
    }

    const nvdaDeltaBadge = screen.getByTestId("commute-drift-badge-NVDA");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(nvdaDeltaBadge.className).toContain(token);
    }

    const markSeenBtn = screen.getByTestId("commute-drift-catchup-btn");
    expect(markSeenBtn.className).toContain("border-[var(--al-gold)]");
    expect(markSeenBtn.className).toContain("bg-white");
    expect(markSeenBtn.className).toContain("dark:bg-[#161e2e]");

    assertDomSolidAndClean(container);

    fireEvent.click(markSeenBtn);
    await waitFor(() => {
      expect(
        screen.queryByTestId("commute-drift-banner"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("commute-drift-badge-NVDA"),
      ).not.toBeInTheDocument();
    });
  });

  it("8. renders Upcoming Catalyst radar chips (imminent amber, dividend_soon brushed-gold, neutral solid) with zero color-mix", async () => {
    const { container } = render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const msftChip = await screen.findByTestId("commute-catalyst-chip-MSFT");
    expect(msftChip.className).toContain("border-amber-300");
    expect(msftChip.className).toContain("bg-amber-50");
    expect(msftChip.className).toContain("dark:border-amber-800");
    expect(msftChip.className).toContain("dark:bg-[#241d0c]");
    expect(msftChip.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(msftChip.getAttribute("style") ?? "").not.toContain("color-mix");

    const hkChip = screen.getByTestId("commute-catalyst-chip-0700.HK");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(hkChip.className).toContain(token);
    }

    const nvdaChip = screen.getByTestId("commute-catalyst-chip-NVDA");
    expect(nvdaChip.className).toContain("bg-white");
    expect(nvdaChip.className).toContain("dark:bg-[#161e2e]");

    assertDomSolidAndClean(container);
  });

  it("9. transitions Mark All Done -> solid emerald 100% + Blitz Complete Replay and restores brushed-gold Mark All Done on Reset", async () => {
    const onQuickBrief = vi.fn();
    let container!: HTMLElement;
    await act(async () => {
      const rendered = render(
        <CommuteBriefPanel
          cards={buildCrossMarketCards()}
          activeMarket="us"
          onQuickBrief={onQuickBrief}
          now={FIXED_NOW}
        />,
      );
      container = rendered.container;
    });

    const markAllBtn = screen.getByTestId("commute-mark-all-reviewed-btn");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(markAllBtn.className).toContain(token);
    }

    fireEvent.click(markAllBtn);

    expect(screen.getByTestId("commute-triage-progress-pct")).toHaveTextContent(
      "100% · All reviewed",
    );
    const blitzBtn = screen.getByTestId("commute-start-blitz-btn");
    expect(blitzBtn).toHaveAttribute("data-blitz-mode", "complete");
    for (const token of EMERALD_SOLID_TOKENS) {
      expect(blitzBtn.className).toContain(token);
    }
    expect(blitzBtn.getAttribute("style") ?? "").not.toContain("color-mix");

    assertDomSolidAndClean(container);

    const resetBtn = screen.getByTestId("commute-reset-reviewed-btn");
    expect(resetBtn.className).toContain("bg-white");
    expect(resetBtn.className).toContain("dark:bg-[#161e2e]");
    fireEvent.click(resetBtn);

    expect(
      screen.getByTestId("commute-mark-all-reviewed-btn"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("commute-start-blitz-btn")).toHaveAttribute(
      "data-blitz-mode",
      "start",
    );
  });

  it("10. upgrades action bar feedback pills cleanly (Copy 60s Brief emerald, Morning Packet gold, Arm Action Alerts gold, Active Plans gold)", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    const createUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-215a-packet");
    const revokeUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    addTradeJournalEntry({
      id: "tj-215a-active",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 192,
      stopPrice: 184,
      targetPrice: 215,
      plannedRr: 2.88,
      shares: 10,
      notional: 1920,
      riskAmount: 80,
      riskPct: 0.5,
      status: "planned",
    });

    try {
      let container!: HTMLElement;
      await act(async () => {
        const rendered = render(
          <CommuteBriefPanel
            cards={buildCrossMarketCards()}
            activeMarket="us"
            now={FIXED_NOW}
          />,
        );
        container = rendered.container;
      });

      // Active Plans link uses solid brushed-gold
      const journalLink = screen.getByTestId("commute-active-journal-link");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(journalLink.className).toContain(token);
      }

      // Copy 60s Brief -> solid emerald feedback
      const copyBtn = screen.getByRole("button", { name: /Copy 60s Brief/i });
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      await waitFor(() => {
        expect(copyBtn).toHaveTextContent("Copied brief");
      });
      for (const token of EMERALD_SOLID_TOKENS) {
        expect(copyBtn.className).toContain(token);
      }

      // Morning Packet (.md) -> solid brushed-gold feedback
      const packetBtn = screen.getByTestId("commute-download-packet-btn");
      fireEvent.click(packetBtn);
      expect(packetBtn).toHaveTextContent("Packet saved");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(packetBtn.className).toContain(token);
      }

      // Arm Action Alerts -> solid brushed-gold feedback
      const armBtn = screen.getByTestId("commute-arm-active-alerts-btn");
      fireEvent.click(armBtn);
      expect(armBtn).toHaveAttribute("data-armed", "true");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(armBtn.className).toContain(token);
      }

      assertDomSolidAndClean(container);
    } finally {
      createUrlSpy.mockRestore();
      revokeUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("11. delivers full HKEX 0700.HK parity (HKEX Only scope, solid blitz badge with zero bg-black/15, HK$ levels, brushed-gold 30s Read & Routine .ics)", async () => {
    const createUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-215a-ics");
    const revokeUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const onQuickBrief = vi.fn();

    try {
      let container!: HTMLElement;
      await act(async () => {
        const rendered = render(
          <CommuteBriefPanel
            cards={buildCrossMarketCards()}
            activeMarket="hk"
            onQuickBrief={onQuickBrief}
            now={FIXED_NOW}
          />,
        );
        container = rendered.container;
      });

      // Switch to HKEX Only -> 0700.HK & 9988.HK visible, blitz scope badge uses solid gold tokens
      fireEvent.click(screen.getByTestId("commute-scope-active"));
      expect(screen.getByTestId("commute-row-0700.HK")).toBeInTheDocument();
      expect(screen.getByTestId("commute-row-9988.HK")).toBeInTheDocument();
      expect(screen.queryByTestId("commute-row-NVDA")).not.toBeInTheDocument();

      const blitzBadge = screen.getByTestId("commute-blitz-scope-badge");
      expect(blitzBadge).toHaveTextContent("HKEX");
      expect(blitzBadge.className).not.toContain("bg-black/15");
      expect(blitzBadge.className).toContain("bg-[#fef9eb]");
      expect(blitzBadge.className).toContain("dark:bg-[#241d0c]");

      const hkLevels = screen.getByTestId("commute-row-levels-0700.HK");
      expect(hkLevels).toHaveTextContent("HK$");

      const quickReadBtn = screen.getByRole("button", {
        name: /30s Read for 0700\.HK/i,
      });
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(quickReadBtn.className).toContain(token);
      }

      // Open Auto-Brief Routine drawer -> solid brushed-gold toggle + solid emerald .ics saved state
      const routineToggle = screen.getByRole("button", {
        name: /Auto-Brief Routine/i,
      });
      fireEvent.click(routineToggle);
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(routineToggle.className).toContain(token);
      }

      const icsBtn = screen.getByTestId("commute-routine-ics-btn");
      fireEvent.click(icsBtn);
      expect(icsBtn).toHaveAttribute("data-saved", "true");
      for (const token of EMERALD_SOLID_TOKENS) {
        expect(icsBtn.className).toContain(token);
      }

      assertDomSolidAndClean(container);
    } finally {
      createUrlSpy.mockRestore();
      revokeUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("12. enforces mobile 390x844 wrap safety and zero nested interactives across all CommuteBriefPanel sections", async () => {
    const { container } = render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        onQuickBrief={vi.fn()}
        now={FIXED_NOW}
      />,
    );

    await screen.findByTestId("commute-move-1d-0700.HK");

    const readinessStrip = screen.getByTestId("commute-readiness-strip");
    expect(readinessStrip).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const triageGroup = screen.getByRole("group", {
      name: /action triage buckets/i,
    });
    expect(triageGroup).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const searchAndSort = screen.getByTestId("commute-search-and-sort");
    expect(searchAndSort).toHaveClass("min-w-0", "max-w-full");

    const sortBar = screen.getByTestId("commute-sort-bar");
    expect(sortBar).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const hkRow = screen.getByTestId("commute-row-0700.HK");
    expect(hkRow).toHaveClass("min-w-0");

    assertDomSolidAndClean(container);
  });
});

// ── Block 3: DailyActionQueuePanel Behavioral RTL Solid Polish (8 Tests) ─────

describe("DailyActionQueuePanel Solid Opaque Editorial Polish", () => {
  it("13. renders solid opaque outer card and 3-step cards transitioning cleanly from solid slate to solid emerald on completion", () => {
    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_EVENING_NOW}
      />,
    );

    const root = screen.getByTestId("daily-action-queue");
    expect(root.className).toContain("bg-white");
    expect(root.className).toContain("dark:bg-[#161e2e]");

    const step1 = screen.getByTestId("action-queue-step-1");
    const step2 = screen.getByTestId("action-queue-step-2");
    const step3 = screen.getByTestId("action-queue-step-3");

    for (const card of [step1, step2, step3]) {
      expect(card.className).toContain("bg-slate-50");
      expect(card.className).toContain("dark:bg-[#111827]");
    }

    fireEvent.click(screen.getByTestId("action-queue-step1-btn"));
    fireEvent.click(screen.getByTestId("action-queue-step2-btn"));
    fireEvent.click(screen.getByTestId("action-queue-step3-btn"));

    for (const card of [step1, step2, step3]) {
      for (const token of EMERALD_SOLID_TOKENS) {
        expect(card.className).toContain(token);
      }
    }

    assertDomSolidAndClean(container);
  });

  it("14. renders HKT session window switcher (Auto / 08:15 HK / 12:15 Lunch / 21:00 US / Weekend) with brushed-gold active state and solid session label", () => {
    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketCards()}
        activeMarket="hk"
        now={FIXED_EVENING_NOW}
      />,
    );

    const sessionLabel = screen.getByTestId("action-queue-session-label");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(sessionLabel.className).toContain(token);
    }

    const windowIds = [
      "auto",
      "post_us_close",
      "hkex_lunch",
      "pre_us_open",
      "weekend_review",
    ] as const;

    for (const id of windowIds) {
      const btn = screen.getByTestId(`daily-queue-session-${id}`);
      fireEvent.click(btn);
      expect(btn).toHaveAttribute("aria-pressed", "true");
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(btn.className).toContain(token);
      }
      for (const otherId of windowIds) {
        if (otherId === id) continue;
        const otherBtn = screen.getByTestId(`daily-queue-session-${otherId}`);
        expect(otherBtn.className).toContain("bg-white");
        expect(otherBtn.className).toContain("dark:bg-[#161e2e]");
      }
    }

    const previewBadge = screen.getByTestId("daily-queue-session-preview-badge");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(previewBadge.className).toContain(token);
    }

    assertDomSolidAndClean(container);
  });

  it("15. renders Step 1 solid rose STOP AT RISK, solid amber TRIM, solid white snapshot, and brushed-gold Arm Missing Stops -> solid emerald", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 130,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "9988.HK",
      shares: 100,
      avgCost: 120,
      currency: "HKD",
    });

    const cardsWithRisk: SignalCard[] = [
      ...buildCrossMarketCards().filter((card) => card.ticker !== "9988.HK"),
      makeCard("9988.HK", 1, "BEARISH", 4, {
        one_line: "Spot HK$96.50 breached support HK$105.00.",
        price_snapshot: [{ ticker: "9988.HK", price: 96.5, currency: "HKD" }],
        technical_snapshot: [
          { ticker: "9988.HK", current_price: 96.5, support_level: 105.0 },
        ],
      }),
    ];

    let containerEl!: HTMLElement;
    await act(async () => {
      const rendered = render(
        <DailyActionQueuePanel
          cards={cardsWithRisk}
          activeMarket="us"
          now={FIXED_NOW}
        />,
      );
      containerEl = rendered.container;
    });

    const step1 = screen.getByTestId("action-queue-step-1");
    const stopRiskBadge = within(step1).getByText("1 STOP AT RISK");
    expect(stopRiskBadge.className).toContain("border-rose-300");
    expect(stopRiskBadge.className).toContain("bg-rose-50");
    expect(stopRiskBadge.className).toContain("dark:border-rose-800");
    expect(stopRiskBadge.className).toContain("dark:bg-[#2a1219]");

    const trimBadge = within(step1).getByText("1 TRIM");
    expect(trimBadge.className).toContain("border-amber-300");
    expect(trimBadge.className).toContain("bg-amber-50");
    expect(trimBadge.className).toContain("dark:border-amber-800");
    expect(trimBadge.className).toContain("dark:bg-[#241d0c]");

    const snapshot = screen.getByTestId("daily-queue-step1-snapshot");
    expect(snapshot.className).toContain("bg-white");
    expect(snapshot.className).toContain("dark:bg-[#161e2e]");

    const armStopsBtn = screen.getByTestId("daily-queue-arm-stops-btn");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(armStopsBtn.className).toContain(token);
    }

    fireEvent.click(armStopsBtn);
    expect(armStopsBtn).toHaveTextContent(/Armed \(/);
    for (const token of EMERALD_TOKEN_FEEDBACK_TOKENS) {
      expect(armStopsBtn.className).toContain(token);
    }
    expect(armStopsBtn.textContent ?? "").not.toContain("✓");

    assertDomSolidAndClean(containerEl);
  });

  it("16. toggles Hide $ privacy mask to solid brushed-gold Show $, masks balances with ••••, and redacts Copy Daily Brief", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 50,
      avgCost: 150,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 6000, idleCashHkd: 0 });

    let containerEl!: HTMLElement;
    await act(async () => {
      const rendered = render(
        <DailyActionQueuePanel
          cards={buildCrossMarketCards()}
          activeMarket="us"
          now={FIXED_EVENING_NOW}
        />,
      );
      containerEl = rendered.container;
    });

    const privacyBtn = screen.getByTestId("daily-queue-privacy-btn");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn.className).toContain("bg-white");
    expect(privacyBtn.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(privacyBtn.className).toContain(token);
    }
    expect(screen.getByTestId("daily-queue-step1-equity")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent(
      "••••",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("daily-queue-copy-brief-btn"));
      await Promise.resolve();
    });
    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const md = writeTextMock.mock.calls[0]?.[0] as string;
    expect(md).toContain("- **Total Equity:** [Hidden]");
    expect(md).toContain("- **Idle Cash:** [Hidden]");

    assertDomSolidAndClean(containerEl);
  });

  it("17. upgrades Copy Daily Brief and Step 2 Save Note to solid emerald single-SVG confirmations with 2s revert and zero raw ✓", async () => {
    vi.useFakeTimers();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_EVENING_NOW}
      />,
    );

    const copyBriefBtn = screen.getByTestId("daily-queue-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBriefBtn);
      await Promise.resolve();
    });

    expect(copyBriefBtn).toHaveTextContent("Copied Brief");
    expect(copyBriefBtn.textContent ?? "").not.toContain("✓");
    expect(copyBriefBtn.querySelectorAll("svg")).toHaveLength(1);
    for (const token of EMERALD_TOKEN_FEEDBACK_TOKENS) {
      expect(copyBriefBtn.className).toContain(token);
    }

    const saveNoteBtn = screen.getByTestId("daily-queue-save-setup-note-btn");
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveTextContent("Saved");
    expect(saveNoteBtn.textContent ?? "").not.toContain("✓");
    expect(saveNoteBtn.querySelectorAll("svg")).toHaveLength(1);
    for (const token of EMERALD_TOKEN_FEEDBACK_TOKENS) {
      expect(saveNoteBtn.className).toContain(token);
    }

    assertDomSolidAndClean(container);

    act(() => {
      vi.advanceTimersByTime(DAILY_BRIEF_COPY_FEEDBACK_MS + 50);
    });
    expect(copyBriefBtn).toHaveTextContent("Copy Daily Brief");
    expect(saveNoteBtn).toHaveTextContent("Save Note");
  });

  it("18. delivers HKEX 0700.HK parity across Step 1 (HK$), Step 2 (solid brushed-gold 30s Read & Pinned), and Step 3 (board lots + solid emerald broker row)", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 334.4,
      direction: "below",
      currencyPrefix: "HK$",
    });
    const order = addTradeJournalEntry({
      id: "tj-215a-0700",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 368,
      plannedRr: 4.09,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 68_200,
      riskAmount: 1320,
      riskPct: 1,
      status: "planned",
    });

    let containerEl!: HTMLElement;
    await act(async () => {
      const rendered = render(
        <DailyActionQueuePanel
          cards={buildCrossMarketCards()}
          activeMarket="hk"
          onQuickBrief={vi.fn()}
          now={FIXED_EVENING_NOW}
        />,
      );
      containerEl = rendered.container;
    });

    expect(screen.getByTestId("daily-queue-step1-equity").textContent ?? "").toMatch(
      /^HK\$/,
    );

    const briefBtn = screen.getByTestId("action-queue-step2-brief-btn");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(briefBtn.className).toContain(token);
    }

    const pinBtn = screen.getByTestId("action-queue-pin-top-btn");
    fireEvent.click(pinBtn);
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(pinBtn.className).toContain(token);
    }

    const brokerRow = screen.getByTestId(`action-queue-broker-row-${order.id}`);
    expect(brokerRow).toHaveTextContent("200 sh (2 lots) @ HK$341.00");
    expect(brokerRow.className).toContain("bg-white");
    expect(brokerRow.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(within(brokerRow).getByRole("checkbox"));
    for (const token of EMERALD_SOLID_TOKENS) {
      expect(brokerRow.className).toContain(token);
    }

    const copySheetBtn = screen.getByTestId("action-queue-copy-broker-btn");
    await act(async () => {
      fireEvent.click(copySheetBtn);
      await Promise.resolve();
    });
    expect(copySheetBtn).toHaveTextContent("Copied sheet");
    for (const token of EMERALD_SOLID_TOKENS) {
      expect(copySheetBtn.className).toContain(token);
    }

    assertDomSolidAndClean(containerEl);
  });

  it("19. completes full 3/3 ritual via solid brushed-gold Complete Ritual into solid emerald Session Complete & brushed-gold streak badge, then resets cleanly", () => {
    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_EVENING_NOW}
      />,
    );

    const completeAllBtn = screen.getByTestId("daily-queue-complete-all-btn");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(completeAllBtn.className).toContain(token);
    }

    fireEvent.click(completeAllBtn);

    const progressBadge = screen.getByTestId("action-queue-progress");
    expect(progressBadge).toHaveTextContent("3 / 3 Steps");
    for (const token of EMERALD_SOLID_TOKENS) {
      expect(progressBadge.className).toContain(token);
    }

    const completeBadge = screen.getByTestId("action-queue-complete-badge");
    expect(completeBadge).toHaveTextContent("✓ Session Complete · Sleep Well");
    for (const token of EMERALD_SOLID_TOKENS) {
      expect(completeBadge.className).toContain(token);
    }

    const streakBadge = screen.getByTestId("action-queue-streak-badge");
    expect(streakBadge).toHaveTextContent("1d Sleep-Well Streak");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(streakBadge.className).toContain(token);
    }

    assertDomSolidAndClean(container);

    fireEvent.click(screen.getByTestId("action-queue-reset-btn"));
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "0 / 3 Steps",
    );
    expect(
      screen.getByTestId("daily-queue-complete-all-btn"),
    ).toBeInTheDocument();
  });

  it("20. enforces mobile 390x844 wrap safety, zero nested interactives, zero duplicate button checkmarks, and full live DOM hygiene", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 350,
      currency: "HKD",
    });
    saveTickerNote("0700.HK", "Hold above HK$368 support.");

    let containerEl!: HTMLElement;
    await act(async () => {
      const rendered = render(
        <DailyActionQueuePanel
          cards={buildCrossMarketCards()}
          activeMarket="hk"
          onQuickBrief={vi.fn()}
          now={FIXED_EVENING_NOW}
        />,
      );
      containerEl = rendered.container;
    });

    const switcher = screen.getByTestId("daily-queue-session-switcher");
    expect(switcher).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    for (const stepBtnId of [
      "action-queue-step1-btn",
      "action-queue-step2-btn",
      "action-queue-step3-btn",
    ]) {
      const footer = screen.getByTestId(stepBtnId).parentElement;
      expect(footer).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    }

    const quickBridges = screen.getByTestId("daily-queue-quick-bridges");
    expect(quickBridges).toHaveClass("min-w-0", "flex-wrap");

    // Zero duplicate raw ✓ inside any button that already renders a Lucide SVG
    for (const btn of Array.from(containerEl.querySelectorAll("button"))) {
      if (btn.querySelector("svg")) {
        expect(btn.textContent ?? "").not.toContain("✓");
      }
    }

    assertDomSolidAndClean(containerEl);
  });
});
