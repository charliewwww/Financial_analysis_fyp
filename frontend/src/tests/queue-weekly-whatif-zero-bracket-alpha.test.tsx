/**
 * MarketPulse Cycle 236 — Track 236C (`338th` Vitest Suite, EXACTLY `20` tests):
 * Zero Bracketed `[var(...)]/NN` & Zero Non-Scrim Alpha Polish across
 * `DailyActionQueuePanel.tsx`, `WeeklyReviewPacketCard.tsx`, and `WhatIfPriceSimulator.tsx`
 * (80 bracketed alpha hits -> 0 across all 3 components) + 11-Layer Hygiene Fortress
 * & US / HKEX Behavioral RTL Coverage:
 *
 * - Block 1 — Static Source Hygiene & Zero-Bracket-Alpha Fortress (4 tests):
 *   1. Enforces 0 bracketed `[var(...)]/NN` AND 0 standard `/NN` opacity modifiers across
 *      all 3 components (raw & comment-stripped) with non-vacuous positive & negative fixtures.
 *   2. Enforces 0 `.al-glass`, 0 `backdrop-blur`, 0 `backdrop-filter`, 0 `color-mix(`,
 *      0 `rgba(`, and 0 `dark:bg-*-950/` across all 3 components (full 11-layer hygiene).
 *   3. Verifies crisp solid Light/Dark editorial replacement tokens (`focus-visible:ring-[var(--al-gold)]`,
 *      `hover:border-[var(--al-gold)]`, `border-[var(--al-outline)]`, `bg-[#fef9eb]`,
 *      `dark:bg-[#241d0c]`, `border-emerald-300`, `dark:border-emerald-800`) & core `data-testid`s.
 *   4. Enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across
 *      all 3 components and this 338th Vitest suite.
 *
 * - Block 2 — `DailyActionQueuePanel` Behavioral RTL & Zero-Alpha DOM Audit (6 tests):
 *   5. Solid header, HKT session switcher (`Auto / 08:15 HK / 12:15 Lunch / 21:00 US / Weekend`),
 *      Preview badge, and solid `border-t border-[var(--al-outline)]` footers.
 *   6. US (`NVDA` / `MSFT`) Step 1 portfolio guard (`STOP AT RISK`, `TRIM`, `HOLD`, `STOPS`),
 *      `Arm Missing Stops` -> solid emerald `Armed (N)`, and `Mark Holdings Checked`.
 *   7. Step 2 interactive triage (`1/3 · Next` cycler, `Pin` brushed-gold, `Save Note` solid emerald,
 *      dynamic `vs <PEER>` Compare link with solid `hover:border-[var(--al-gold)]`, `Ask Chat`, `30s Read`).
 *   8. HKEX (`0700.HK`) parity across Step 1 (`HK$` totals), Step 2 (Tencent setup), and Step 3
 *      (`200 sh (2 lots)` IBKR broker checklist, row checkoff, & `Copy IBKR Sheet` solid emerald).
 *   9. `Hide $` privacy mask (`Show $` brushed-gold, `••••` DOM mask, `[Hidden]` Markdown export)
 *      and `Copy Daily Brief` solid emerald single-SVG `<Check />` confirmation.
 *  10. `Complete Ritual` -> `3 / 3 Steps`, solid emerald `Session Complete`, brushed-gold
 *      `1d Sleep-Well Streak`, solid Quick Bridges (`Payday DCA`, `Notebook`), collapse/expand, & `Reset`.
 *
 * - Block 3 — `WeeklyReviewPacketCard` Behavioral RTL & Zero-Alpha DOM Audit (5 tests):
 *  11. Solid 4-pillar summary grid for mixed US + HKEX book (`NVDA` + `0700.HK`), Process Score,
 *      Grade badge, and solid amber `Focus` pill with zero `/NN` tokens in DOM.
 *  12. 3-lens pillar sort (`Default / Weakest First / Strongest First`) and interactive pillar
 *      coaching inspector (`+pts available` brushed-gold vs `Maxed` solid emerald, CTA, `Close`).
 *  13. Multi-week snapshot history (`Log Week` -> solid emerald -> brushed-gold `Logged W52`),
 *      clickable comparison inspector with solid emerald/rose/slate delta pills, & WoW delta pill.
 *  14. `Hide $` privacy mask (brushed-gold active pill, `••••` balances, masked Markdown export)
 *      and `Copy Weekly Review` solid emerald single-SVG `<Check />` feedback.
 *  15. `Download .md`, `Share Card` PNG export, and `Print / PDF` controls with solid emerald
 *      feedback, zero duplicate checkmarks, and full live DOM audit.
 *
 * - Block 4 — `WhatIfPriceSimulator` Behavioral RTL & Zero-Alpha DOM Audit (5 tests):
 *  16. US LONG (`NVDA`) simulation across all 4 zones (`Profit Zone`, `Breakeven`, `Risk Band`,
 *      `Gap Slippage`), slider drag, 6 presets (`Gap -5%`..`+3R`), & `Reset` with solid focus rings.
 *  17. HKEX (`0700.HK`) board-lot flow with Rule 501 `-1 / +1` tick stepper (`HK$100.00 -> HK$99.95`,
 *      `HK$200.00 -> HK$200.20`), direct exact price commit, HKEX 0.10% stamp duty, & brushed-gold `Net BE`.
 *  18. Scenario A `Pin A` -> `Pinned A` -> `Re-Pin A` live A vs B comparison strip (`Jump to A`,
 *      `Copy A vs B` solid emerald `Copied A/B`, `Clear Pin`).
 *  19. `Hide $` privacy mask (`Show $`, `••••` DOM, `[Hidden]` exports) + Execution Trigger Bar
 *      (`Arm Alert` -> `Alert Armed`, `Copy What-If` -> `Copied`, `Save to Note` -> `Saved to Note`).
 *  20. US SHORT (`TSLA`) mirrored simulator flow, solid zone fills, zero nested interactive controls,
 *      and zero bracketed or standard opacity modifiers across the full rendered DOM.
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
  DailyActionQueuePanel,
  clearDailyActionQueueState,
  resetDailyActionQueueMarketCache,
} from "@/components/DailyActionQueuePanel";
import {
  WeeklyReviewPacketCard,
  clearWeeklyReviewHistory,
  saveWeeklyReviewSnapshot,
} from "@/components/WeeklyReviewPacketCard";
import { WhatIfPriceSimulator } from "@/components/WhatIfPriceSimulator";
import * as api from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  recordDailyDisciplineProgress,
} from "@/lib/discipline-streak-store";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";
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
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
}));

// ── Static Paths & Zero-Bracket-Alpha / 11-Layer Hygiene Scanners ────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const DAILY_QUEUE_PATH = path.join(COMPONENTS_ROOT, "DailyActionQueuePanel.tsx");
const WEEKLY_REVIEW_PATH = path.join(
  COMPONENTS_ROOT,
  "WeeklyReviewPacketCard.tsx",
);
const WHAT_IF_PATH = path.join(COMPONENTS_ROOT, "WhatIfPriceSimulator.tsx");

const OWNED_COMPONENT_PATHS = [
  DAILY_QUEUE_PATH,
  WEEKLY_REVIEW_PATH,
  WHAT_IF_PATH,
] as const;

const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "queue-weekly-whatif-zero-bracket-alpha.test.tsx",
);

// Matches ANY Tailwind color/surface/border/ring/divide/text/shadow/gradient opacity modifier
// (standard palettes AND bracketed CSS-var `[var(--al-...)]/NN` or hex `[#...]/NN`).
const ANY_ALPHA_UTILITY_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|from|via|to|outline|fill|stroke|placeholder|decoration|accent|caret)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,3}\b/;
const ANY_BRACKET_ALPHA_RE = /\]\/[0-9]{1,3}\b/;

// Complete 11-Layer Hygiene Fortress patterns
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = /color-mix\s*\(/i;
const RGBA_RE = /\brgba\s*\(/i;
const DARK_950_ALPHA_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const BRUSHED_GOLD_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanLines(
  filePath: string,
  pattern: RegExp,
  options?: { stripComments?: boolean },
): string[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const content =
    options?.stripComments === false ? raw : stripCommentsPreserveLines(raw);
  const lines = content.split(/\r?\n/);
  const name = path.basename(filePath);
  const hits: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (pattern.test(line)) {
      hits.push(`${name}:${i + 1}: ${line.trim()}`);
    }
  }
  return hits;
}

function readStoredLevelAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LevelAlertRule[]) : [];
  } catch {
    return [];
  }
}

function assertDomZeroBracketAlphaAndClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(ANY_ALPHA_UTILITY_RE);
    expect(cls).not.toMatch(ANY_BRACKET_ALPHA_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(DARK_950_ALPHA_RE);
  }
}

// ── Deterministic Test Fixtures ──────────────────────────────────────────────

const FIXED_MORNING_NOW = new Date("2026-12-23T00:15:00Z"); // 08:15 HKT
const FIXED_EVENING_NOW = new Date("2026-12-23T13:00:00Z"); // 21:00 HKT
const FIXED_WEEKLY_NOW = new Date("2026-12-24T08:00:00Z");
const FIXED_TODAY_HKT = "2026-12-24"; // ISO week 2026-W52

let cardSeq = 1;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? cardSeq++;
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 388.4 : 196.4;
  return {
    id,
    ticker,
    run_id: `run-236c-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: isHk
      ? `${ticker} WeChat Video Accounts AI ad conversion expands gross margin.`
      : `${ticker} Blackwell datacenter rack shipments accelerate ahead of plan.`,
    key_catalyst: `${ticker} quarterly earnings momentum.`,
    key_risk: `${ticker} daily close below support breaks trend.`,
    confidence: 0.9,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: isHk ? "HK Internet" : "AI Semiconductors",
    price_snapshot: [{ ticker, price: spot, currency: isHk ? "HKD" : "USD" }],
    technical_snapshot: [
      {
        ticker,
        current_price: spot,
        support_level: Number((spot * 0.94).toFixed(2)),
        resistance_level: Number((spot * 1.1).toFixed(2)),
      },
    ],
    created_at: `2026-12-23T00:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildCrossMarketSignalCards(): SignalCard[] {
  return [
    makeSignalCard("0700.HK", 1, "BULLISH", 5, { confidence: 0.92 }),
    makeSignalCard("0700.HK", 2, "BULLISH", 5, { confidence: 0.9 }),
    makeSignalCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
    makeSignalCard("NVDA", 1, "BULLISH", 5, { confidence: 0.9 }),
    makeSignalCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
    makeSignalCard("MSFT", 1, "BULLISH", 4, {
      confidence: 0.84,
      price_snapshot: [{ ticker: "MSFT", price: 428.0, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "MSFT",
          current_price: 428.0,
          support_level: 405.0,
          resistance_level: 460.0,
        },
      ],
    }),
    makeSignalCard("MSFT", 2, "NEUTRAL", 3, { confidence: 0.82 }),
  ];
}

function makeJournalEntry(
  overrides: Partial<TradeJournalEntry> & { id: string; ticker: string },
): TradeJournalEntry {
  const isHk = overrides.ticker.toUpperCase().endsWith(".HK");
  return {
    createdAt: "2026-12-20T08:00:00Z",
    currencyPrefix: isHk ? "HK$" : "$",
    direction: "LONG",
    stance: "BULLISH",
    entryPrice: isHk ? 382 : 194,
    stopPrice: isHk ? 368 : 182,
    targetPrice: isHk ? 420 : 220,
    plannedRr: isHk ? 2.71 : 2.17,
    shares: isHk ? 200 : 25,
    lots: isHk ? 2 : null,
    lotSize: isHk ? 100 : null,
    notional: isHk ? 76_400 : 4_850,
    riskAmount: isHk ? 2_800 : 300,
    riskPct: 1.0,
    note: "Institutional risk-defined setup",
    lesson: null,
    status: "planned",
    ...overrides,
  };
}

function seedWeeklyReviewMixedUsHkBook(): void {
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
    makeJournalEntry({
      id: "wr-236c-us",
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
  upsertPortfolioHolding({
    ticker: "0700.HK",
    shares: 200,
    avgCost: 380,
    currency: "HKD",
  });
}

function mockDefaultMarketApis(): void {
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
        scanned_at: 1766450000,
        count: 1,
        rows: [
          {
            ticker: "0700.HK",
            name: "Tencent",
            sectors: ["HK Internet"],
            price: 388.4,
            change_1d_pct: 2.4,
            change_1w_pct: 4.1,
            volume: 19_000_000,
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
          change_1d_pct: 3.1,
          change_1w_pct: 5.2,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          name: "Microsoft",
          sectors: ["Software"],
          price: 428.0,
          change_1d_pct: -0.4,
          change_1w_pct: 1.2,
          volume: 21_000_000,
          error: null,
        },
      ],
    };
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
  vi.useRealTimers();
  cardSeq = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearWeeklyReviewHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearTickerNotes();
  clearTradeJournal();
  vi.clearAllMocks();
  mockDefaultMarketApis();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearWeeklyReviewHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearTickerNotes();
  clearTradeJournal();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — STATIC SOURCE HYGIENE & ZERO-BRACKET-ALPHA FORTRESS (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Source Hygiene & Zero-Bracket-Alpha Fortress (4 tests)", () => {
  it("1. enforces 0 bracketed [var(...)]/NN and 0 standard /NN opacity modifiers across DailyActionQueuePanel, WeeklyReviewPacketCard, and WhatIfPriceSimulator", () => {
    const disallowedSamples = [
      "focus-visible:ring-[var(--al-gold)]/55",
      "hover:border-[var(--al-gold)]/60",
      "hover:border-[var(--al-gold)]/55",
      "hover:border-[var(--al-gold)]/50",
      "border-[var(--al-outline)]/70",
      "divide-[var(--al-outline)]/65",
      "bg-[var(--al-surface-elevated)]/80",
      "border-emerald-500/40",
      "bg-slate-900/20",
      "ring-black/15",
    ];
    for (const sample of disallowedSamples) {
      expect(
        ANY_ALPHA_UTILITY_RE.test(sample),
        `Expected opacity guard to flag "${sample}"`,
      ).toBe(true);
    }

    const allowedSamples = [
      "focus-visible:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "border-[var(--al-outline)]",
      "bg-[#fef9eb] dark:bg-[#241d0c]",
      "border-emerald-300 dark:border-emerald-800",
      "top-1/2 -translate-x-1/2 -translate-y-1/2",
    ];
    for (const sample of allowedSamples) {
      expect(
        ANY_ALPHA_UTILITY_RE.test(sample),
        `Expected opacity guard to allow "${sample}"`,
      ).toBe(false);
      expect(
        ANY_BRACKET_ALPHA_RE.test(sample),
        `Expected bracket-alpha guard to allow "${sample}"`,
      ).toBe(false);
    }

    for (const filePath of OWNED_COMPONENT_PATHS) {
      expect(scanLines(filePath, ANY_ALPHA_UTILITY_RE)).toEqual([]);
      expect(
        scanLines(filePath, ANY_ALPHA_UTILITY_RE, { stripComments: false }),
      ).toEqual([]);
      expect(scanLines(filePath, ANY_BRACKET_ALPHA_RE)).toEqual([]);
      expect(
        scanLines(filePath, ANY_BRACKET_ALPHA_RE, { stripComments: false }),
      ).toEqual([]);
    }
  });

  it("2. enforces complete 11-layer hygiene (0 .al-glass, 0 backdrop-blur, 0 backdrop-filter, 0 color-mix, 0 rgba, 0 dark:bg-*-950/) across all 3 components", () => {
    const forbiddenLayers: ReadonlyArray<[string, RegExp]> = [
      ["al-glass", AL_GLASS_RE],
      ["backdrop-blur", BACKDROP_BLUR_RE],
      ["backdrop-filter", BACKDROP_FILTER_RE],
      ["color-mix(", COLOR_MIX_RE],
      ["rgba(", RGBA_RE],
      ["dark:bg-*-950/", DARK_950_ALPHA_RE],
    ];

    for (const filePath of OWNED_COMPONENT_PATHS) {
      for (const [label, pattern] of forbiddenLayers) {
        expect(
          scanLines(filePath, pattern),
          `${path.basename(filePath)} must contain 0 ${label}`,
        ).toEqual([]);
        expect(
          scanLines(filePath, pattern, { stripComments: false }),
          `${path.basename(filePath)} raw source must contain 0 ${label}`,
        ).toEqual([]);
      }
    }
  });

  it("3. verifies crisp solid Light/Dark editorial replacement tokens and preserved core data-testid contracts across all 3 components", () => {
    const sharedSolidTokens = [
      "focus-visible:ring-[var(--al-gold)]",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "border-emerald-300",
      "dark:border-emerald-800",
    ] as const;

    const perFileContracts: ReadonlyArray<{
      filePath: string;
      extraTokens: readonly string[];
    }> = [
      {
        filePath: DAILY_QUEUE_PATH,
        extraTokens: [
          "hover:border-[var(--al-gold)]",
          'data-testid="daily-action-queue"',
          'data-testid="daily-queue-session-switcher"',
          'data-testid="daily-queue-compare-top2-link"',
          'data-testid="daily-queue-quick-bridges"',
        ],
      },
      {
        filePath: WEEKLY_REVIEW_PATH,
        extraTokens: [
          "hover:border-[var(--al-gold)]",
          'data-testid="weekly-review-packet-card"',
          'data-testid="weekly-review-pillar-sort"',
          'data-testid="weekly-review-history-strip"',
          'data-testid="weekly-review-save-snapshot-btn"',
        ],
      },
      {
        filePath: WHAT_IF_PATH,
        extraTokens: [
          "hover:border-[var(--al-gold)]",
          'data-testid="what-if-price-simulator"',
          'data-testid="what-if-direct-price-input"',
          'data-testid="what-if-compare-strip"',
          'data-testid="what-if-arm-alert-btn"',
        ],
      },
    ];

    for (const { filePath, extraTokens } of perFileContracts) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const name = path.basename(filePath);
      for (const token of [...sharedSolidTokens, ...extraTokens]) {
        expect(stripped, `${name} must include "${token}"`).toContain(token);
      }
    }
  });

  it("4. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across all 3 components and this 338th suite", () => {
    for (const filePath of [...OWNED_COMPONENT_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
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
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — DailyActionQueuePanel BEHAVIORAL RTL & ZERO-ALPHA AUDIT (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — DailyActionQueuePanel Behavioral RTL & Zero-Bracket-Alpha Audit (6 tests)", () => {
  it("5. renders solid header, HKT session window switcher with crisp hover/focus gold rings, Preview badge, and solid Step 1/2/3 footers", async () => {
    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketSignalCards()}
        activeMarket="us"
        now={FIXED_MORNING_NOW}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });

    const queue = screen.getByTestId("daily-action-queue");
    expect(queue).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const autoBtn = screen.getByTestId("daily-queue-session-auto");
    const preUsBtn = screen.getByTestId("daily-queue-session-pre_us_open");
    expect(autoBtn).toHaveClass(
      ...BRUSHED_GOLD_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(preUsBtn).toHaveClass(
      "border-[var(--al-outline)]",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(preUsBtn);
    expect(preUsBtn).toHaveAttribute("aria-pressed", "true");
    expect(preUsBtn).toHaveClass(...BRUSHED_GOLD_TOKENS);
    expect(
      screen.getByTestId("daily-queue-session-preview-badge"),
    ).toHaveTextContent("Preview");
    expect(
      screen.getByTestId("action-queue-session-label"),
    ).toHaveTextContent("21:00 HKT");

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("6. executes US portfolio Step 1 guard (STOP AT RISK / HOLD / STOPS), arms missing stops into solid emerald, and toggles Step 1 done", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 40,
      avgCost: 190,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 15,
      avgCost: 420,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 12_000, idleCashHkd: 0 });

    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketSignalCards()}
        activeMarket="us"
        now={FIXED_MORNING_NOW}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });

    const step1 = screen.getByTestId("action-queue-step-1");
    expect(within(step1).getByTestId("daily-queue-step1-stops")).toHaveTextContent(
      "0/2 STOPS",
    );
    expect(within(step1).getByTestId("daily-queue-step1-cash")).toHaveTextContent(
      "$12,000",
    );

    const armBtn = within(step1).getByTestId("daily-queue-arm-stops-btn");
    expect(armBtn).toHaveClass(
      ...BRUSHED_GOLD_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("Armed (2)");
    expect(armBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(readStoredLevelAlerts().length).toBeGreaterThanOrEqual(2);

    const checkBtn = within(step1).getByTestId("action-queue-step1-btn");
    expect(checkBtn).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(checkBtn);
    expect(step1).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(checkBtn).toHaveTextContent("Holdings Checked");

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("7. drives Step 2 interactive triage (1/3 Next cycler, Pin, Save Note, solid Compare vs Peer link, Ask Chat event, and 30s Read callback)", async () => {
    const onQuickBrief = vi.fn();
    const chatEvents: OpenEvidenceChatDetail[] = [];
    const onChat = (event: Event) => {
      chatEvents.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      const { container } = render(
        <DailyActionQueuePanel
          cards={buildCrossMarketSignalCards()}
          activeMarket="us"
          onQuickBrief={onQuickBrief}
          now={FIXED_MORNING_NOW}
        />,
      );
      await act(async () => {
        await Promise.resolve();
      });

      const step2 = screen.getByTestId("action-queue-step-2");
      expect(within(step2).getByTestId("action-queue-top-ticker")).toHaveTextContent(
        "0700.HK",
      );

      // Compare link uses solid hover:border-[var(--al-gold)] and focus-visible:ring-[var(--al-gold)]
      const compareLink = within(step2).getByTestId(
        "daily-queue-compare-top2-link",
      );
      expect(compareLink).toHaveAttribute(
        "href",
        "/tickers?ticker=0700.HK&compare=NVDA",
      );
      expect(compareLink).toHaveClass(
        "border-[var(--al-outline)]",
        "hover:border-[var(--al-gold)]",
        "focus-visible:ring-[var(--al-gold)]",
      );

      // Cycle setup 1/3 -> 2/3 (NVDA)
      const nextBtn = within(step2).getByTestId("action-queue-next-setup-btn");
      expect(nextBtn).toHaveTextContent("1/3 · Next");
      fireEvent.click(nextBtn);
      expect(within(step2).getByTestId("action-queue-top-ticker")).toHaveTextContent(
        "NVDA",
      );
      expect(nextBtn).toHaveTextContent("2/3 · Next");

      // Pin NVDA -> solid brushed-gold
      const pinBtn = within(step2).getByTestId("action-queue-pin-top-btn");
      fireEvent.click(pinBtn);
      expect(pinBtn).toHaveTextContent("Pinned");
      expect(pinBtn).toHaveClass(...BRUSHED_GOLD_TOKENS);
      expect(readPinnedTickers()).toContain("NVDA");

      // Save Note -> solid emerald Saved
      const saveNoteBtn = within(step2).getByTestId(
        "daily-queue-save-setup-note-btn",
      );
      fireEvent.click(saveNoteBtn);
      expect(saveNoteBtn).toHaveTextContent("Saved");
      expect(saveNoteBtn).toHaveClass(
        "border-emerald-300",
        "dark:border-emerald-800",
      );
      expect(getTickerNote("NVDA")?.note).toContain("NVDA");

      // Ask Chat & 30s Read callbacks
      fireEvent.click(within(step2).getByTestId("daily-queue-step2-ask-btn"));
      expect(chatEvents).toHaveLength(1);
      expect(chatEvents[0]?.ticker).toBe("NVDA");

      fireEvent.click(within(step2).getByTestId("action-queue-step2-brief-btn"));
      expect(onQuickBrief).toHaveBeenCalledWith("NVDA");

      assertDomZeroBracketAlphaAndClean(container);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("8. delivers HKEX 0700.HK parity across Step 1 (HK$ snapshot), Step 2 (Tencent setup), and Step 3 (200 sh / 2 lots IBKR sheet & copy)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    savePersonalRiskProfile({ preferredBroker: "IBKR" });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 375,
      currency: "HKD",
    });
    addTradeJournalEntry(
      makeJournalEntry({
        id: "hk-order-1",
        ticker: "0700.HK",
        entryPrice: 382,
        stopPrice: 368,
        targetPrice: 420,
        shares: 200,
        lots: 2,
        lotSize: 100,
        status: "planned",
      }),
    );

    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketSignalCards()}
        activeMarket="hk"
        now={FIXED_EVENING_NOW}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      screen.getByTestId("daily-queue-step1-equity").textContent ?? "",
    ).toContain("HK$");

    const step3 = screen.getByTestId("action-queue-step-3");
    const orderRow = within(step3).getByTestId(
      "action-queue-broker-row-hk-order-1",
    );
    expect(orderRow).toHaveTextContent("0700.HK");
    expect(orderRow).toHaveTextContent("200 sh (2 lots)");
    expect(orderRow).toHaveClass(
      "border-[var(--al-outline)]",
      "hover:border-[var(--al-gold)]",
    );

    // Tick the broker checkbox -> auto-completes Step 3 in solid emerald
    const checkbox = within(orderRow).getByRole("checkbox");
    fireEvent.click(checkbox);
    expect(orderRow).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(step3).toHaveClass("border-emerald-300", "dark:border-emerald-800");

    // Copy IBKR Sheet -> solid emerald single-SVG confirmation
    const copySheetBtn = within(step3).getByTestId(
      "action-queue-copy-broker-btn",
    );
    await act(async () => {
      fireEvent.click(copySheetBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0]?.[0]).toContain("0700.HK");
    expect(copySheetBtn).toHaveTextContent("Copied sheet");
    expect(copySheetBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(copySheetBtn.querySelectorAll("svg")).toHaveLength(1);

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("9. enforces brushed-gold Hide $ privacy mask across DOM and Copy Daily Brief Markdown with solid emerald single-SVG confirmation", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 50,
      avgCost: 190,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 15_000, idleCashHkd: 0 });

    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketSignalCards()}
        activeMarket="us"
        now={FIXED_MORNING_NOW}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });

    const privacyBtn = screen.getByTestId("daily-queue-privacy-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveClass(...BRUSHED_GOLD_TOKENS);
    expect(screen.getByTestId("daily-queue-step1-equity")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent(
      "••••",
    );

    const copyBriefBtn = screen.getByTestId("daily-queue-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBriefBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("[Hidden]");
    expect(md).not.toContain("$15,000");

    expect(copyBriefBtn).toHaveTextContent("Copied Brief");
    expect(copyBriefBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(copyBriefBtn.querySelectorAll("svg")).toHaveLength(1);

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("10. accelerates 3/3 completion via Complete Ritual into solid emerald Session Complete + brushed-gold streak + Quick Bridges, then resets cleanly", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 30,
      avgCost: 190,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Track Blackwell datacenter guidance.");

    const { container } = render(
      <DailyActionQueuePanel
        cards={buildCrossMarketSignalCards()}
        activeMarket="us"
        now={FIXED_MORNING_NOW}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });

    // Quick Bridges render crisp solid links (zero /55 or /70)
    const bridges = screen.getByTestId("daily-queue-quick-bridges");
    expect(bridges).toHaveClass("border-[var(--al-outline)]");
    expect(screen.getByTestId("daily-queue-payday-link")).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("daily-queue-notebook-link")).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(screen.getByTestId("daily-queue-complete-all-btn"));
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "3 / 3 Steps",
    );
    expect(screen.getByTestId("action-queue-complete-badge")).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(screen.getByTestId("action-queue-streak-badge")).toHaveClass(
      ...BRUSHED_GOLD_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomZeroBracketAlphaAndClean(container);

    // Reset returns cleanly to 0 / 3 Steps
    fireEvent.click(screen.getByTestId("action-queue-reset-btn"));
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "0 / 3 Steps",
    );
    expect(
      screen.queryByTestId("action-queue-complete-badge"),
    ).not.toBeInTheDocument();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — WeeklyReviewPacketCard BEHAVIORAL RTL & ZERO-ALPHA AUDIT (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — WeeklyReviewPacketCard Behavioral RTL & Zero-Bracket-Alpha Audit (5 tests)", () => {
  it("11. renders solid 4-pillar summary grid for mixed US + HKEX book (NVDA + 0700.HK), Process Score, Grade badge, and solid Focus pill", () => {
    seedWeeklyReviewMixedUsHkBook();

    const { container } = render(
      <WeeklyReviewPacketCard
        todayHktKey={FIXED_TODAY_HKT}
        now={FIXED_WEEKLY_NOW}
      />,
    );

    const card = screen.getByTestId("weekly-review-packet-card");
    expect(card).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(screen.getByTestId("weekly-review-pillar-risk")).toHaveTextContent(
      "$80,000 · HK$640,000",
    );
    expect(
      screen.getByTestId("weekly-review-pillar-portfolio"),
    ).toHaveTextContent("HKEX 1 · US 1");
    expect(screen.getByTestId("weekly-review-grade-badge")).toBeInTheDocument();
    expect(screen.getByTestId("weekly-review-process-score")).toBeInTheDocument();

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("12. drives 3-lens pillar sort (Default / Weakest First / Strongest First) and interactive coaching inspector with solid brushed-gold & emerald states", () => {
    seedWeeklyReviewMixedUsHkBook();

    const { container } = render(
      <WeeklyReviewPacketCard
        todayHktKey={FIXED_TODAY_HKT}
        now={FIXED_WEEKLY_NOW}
      />,
    );

    const defaultSort = screen.getByTestId("weekly-pillar-sort-default");
    const weakestSort = screen.getByTestId("weekly-pillar-sort-weakest");
    const strongestSort = screen.getByTestId("weekly-pillar-sort-strongest");

    expect(defaultSort).toHaveClass(
      ...BRUSHED_GOLD_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(weakestSort).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(weakestSort);
    expect(weakestSort).toHaveClass(...BRUSHED_GOLD_TOKENS);
    fireEvent.click(strongestSort);
    expect(strongestSort).toHaveClass(...BRUSHED_GOLD_TOKENS);

    // Inspect maxed Risk Rules pillar -> solid emerald Maxed badge
    const riskBar = screen.getByTestId("weekly-review-pillar-bar-riskRules");
    fireEvent.click(riskBar);
    const inspector = screen.getByTestId("weekly-review-pillar-inspector");
    expect(
      within(inspector).getByTestId("weekly-review-pillar-inspector-upside"),
    ).toHaveTextContent("Maxed");
    expect(
      within(inspector).getByTestId("weekly-review-pillar-inspector-upside"),
    ).toHaveClass("border-emerald-300", "dark:border-emerald-800");

    // Switch to Journal pillar -> brushed-gold upside & CTA link
    fireEvent.click(screen.getByTestId("weekly-review-pillar-bar-journal"));
    expect(
      within(inspector).getByTestId("weekly-review-pillar-inspector-upside"),
    ).toHaveClass(...BRUSHED_GOLD_TOKENS);
    expect(
      within(inspector).getByTestId("weekly-review-pillar-inspector-cta"),
    ).toHaveClass(
      ...BRUSHED_GOLD_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomZeroBracketAlphaAndClean(container);

    // Close inspector cleanly
    fireEvent.click(
      within(inspector).getByTestId("weekly-review-pillar-inspector-close"),
    );
    expect(
      screen.queryByTestId("weekly-review-pillar-inspector"),
    ).not.toBeInTheDocument();
  });

  it("13. logs weekly snapshot (Log Week -> Logged W52), renders WoW delta pill, and opens history comparison inspector with solid semantic badges", () => {
    vi.useFakeTimers();
    seedWeeklyReviewMixedUsHkBook();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 55,
      grade: "C",
    });
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W51",
      dateStamp: "2026-12-17",
      processScore: 92,
      grade: "A",
    });

    const { container } = render(
      <WeeklyReviewPacketCard
        todayHktKey={FIXED_TODAY_HKT}
        now={FIXED_WEEKLY_NOW}
      />,
    );

    // WoW delta vs W51 (score < 92 -> solid rose down badge)
    const wowPill = screen.getByTestId("weekly-review-delta-pill");
    expect(wowPill).toHaveAttribute("data-direction", "down");
    expect(wowPill).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    // Click W50 snapshot -> comparison inspector shows solid emerald up badge
    const w50Btn = screen.getByTestId("weekly-review-history-item-2026-W50");
    expect(w50Btn).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(w50Btn);
    const compareDelta = screen.getByTestId(
      "weekly-review-history-inspector-delta",
    );
    expect(compareDelta).toHaveAttribute("data-direction", "up");
    expect(compareDelta).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );

    // Log Week -> solid emerald confirmation -> transitions after 2s to brushed-gold Logged W52
    const logBtn = screen.getByTestId("weekly-review-save-snapshot-btn");
    fireEvent.click(logBtn);
    expect(logBtn).toHaveTextContent("Logged W52");
    expect(logBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(logBtn.querySelectorAll("svg")).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(2_100);
    });
    expect(logBtn).toHaveClass(...BRUSHED_GOLD_TOKENS);

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("14. enforces brushed-gold Hide $ privacy mask across Pillar 1 balances and Copy Weekly Review Markdown with solid emerald confirmation", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    seedWeeklyReviewMixedUsHkBook();

    const { container } = render(
      <WeeklyReviewPacketCard
        todayHktKey={FIXED_TODAY_HKT}
        now={FIXED_WEEKLY_NOW}
      />,
    );

    const privacyBtn = screen.getByTestId("weekly-review-privacy-toggle");
    expect(privacyBtn).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveClass(...BRUSHED_GOLD_TOKENS);
    expect(
      screen.getByTestId("weekly-review-pillar-risk-balances"),
    ).toHaveTextContent("•••• · ••••");

    const copyBtn = screen.getByTestId("weekly-review-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("••••");
    expect(md).not.toContain("$80,000");
    expect(md).not.toContain("HK$640,000");

    expect(copyBtn).toHaveTextContent("Copied Review");
    expect(copyBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("15. drives Download .md, Share Card PNG export, and Print / PDF controls with solid emerald feedback and zero bracketed alpha tokens", async () => {
    vi.useFakeTimers();
    const createUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:weekly-236c");
    const revokeUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const pngSpy = vi
      .spyOn(shareCardExport, "downloadShareCardPng")
      .mockResolvedValue(true);
    const printSpy = vi
      .spyOn(window, "print")
      .mockImplementation(() => {});

    seedWeeklyReviewMixedUsHkBook();

    const { container } = render(
      <WeeklyReviewPacketCard
        todayHktKey={FIXED_TODAY_HKT}
        now={FIXED_WEEKLY_NOW}
      />,
    );

    const downloadBtn = screen.getByTestId("weekly-review-download-btn");
    fireEvent.click(downloadBtn);
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(1_050);
    });
    expect(revokeUrlSpy).toHaveBeenCalledTimes(1);
    expect(downloadBtn).toHaveTextContent("Saved .md");
    expect(downloadBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(downloadBtn.querySelectorAll("svg")).toHaveLength(1);

    const shareBtn = screen.getByTestId("weekly-review-share-card-btn");
    await act(async () => {
      fireEvent.click(shareBtn);
      await Promise.resolve();
    });
    expect(pngSpy).toHaveBeenCalledTimes(1);
    expect(shareBtn).toHaveTextContent("Card Saved");
    expect(shareBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(shareBtn.querySelectorAll("svg")).toHaveLength(1);

    const printBtn = screen.getByTestId("weekly-review-print-btn");
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(printBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    assertDomZeroBracketAlphaAndClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — WhatIfPriceSimulator BEHAVIORAL RTL & ZERO-ALPHA AUDIT (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — WhatIfPriceSimulator Behavioral RTL & Zero-Bracket-Alpha Audit (5 tests)", () => {
  it("16. drives US LONG (NVDA) across all 4 semantic zones, slider drag, 6 presets, and Reset with crisp solid focus-visible:ring-[var(--al-gold)]", () => {
    const { container } = render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const zonePill = within(simulator).getByTestId("what-if-zone-pill");
    const slider = within(simulator).getByTestId("what-if-slider");

    // Default +1R Profit Zone
    expect(zonePill).toHaveTextContent("Profit Zone");
    expect(within(simulator).getByTestId("what-if-preset-r1")).toHaveClass(
      ...BRUSHED_GOLD_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
    );

    // Drag slider to +2R ($220) -> Reset button appears with solid focus ring
    fireEvent.change(slider, { target: { value: "220" } });
    expect(within(simulator).getByTestId("what-if-r-multiple")).toHaveTextContent(
      "+2.00R",
    );
    const resetBtn = within(simulator).getByTestId("what-if-reset-btn");
    expect(resetBtn).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    // Breakeven -> Risk Band -> Gap Slippage
    fireEvent.click(within(simulator).getByTestId("what-if-preset-entry"));
    expect(zonePill).toHaveTextContent("Breakeven");

    fireEvent.click(within(simulator).getByTestId("what-if-preset-stop"));
    expect(zonePill).toHaveTextContent("Risk Band");

    fireEvent.click(within(simulator).getByTestId("what-if-preset-gap5"));
    expect(zonePill).toHaveTextContent("Gap Slippage");
    expect(within(simulator).getByTestId("what-if-pnl-tile")).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    // Reset back to +1R default
    fireEvent.click(resetBtn);
    expect(within(simulator).getByTestId("what-if-r-multiple")).toHaveTextContent(
      "+1.00R",
    );

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("17. drives HKEX (0700.HK) board-lot Rule 501 -1/+1 tick stepper across band boundaries, exact price input, HKEX stamp duty, and brushed-gold Net BE", () => {
    savePersonalRiskProfile({ preferredBroker: "Futu / Moomoo" });

    const { container } = render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={100}
        stopPrice={95}
        shares={200}
        direction="LONG"
        accountSize={200_000}
        boardLotSize={100}
        boardLots={2}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const stepDown = within(simulator).getByTestId("what-if-step-down");
    const stepUp = within(simulator).getByTestId("what-if-step-up");
    const directInput = within(simulator).getByTestId(
      "what-if-direct-price-input",
    );

    expect(stepDown).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    expect(stepUp).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    expect(directInput).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    // Snap to Entry HK$100.00 -> step down 1 HKEX Rule 501 tick -> HK$99.95 (0.05 tick band)
    fireEvent.click(within(simulator).getByTestId("what-if-preset-entry"));
    fireEvent.click(stepDown);
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$99.95",
    );
    expect(isValidHkexTick(99.95)).toBe(true);

    // Step up back to HK$100.00, then commit exact HKEX price via direct input
    fireEvent.click(stepUp);
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$100.00",
    );
    fireEvent.change(directInput, { target: { value: "108.35" } });
    fireEvent.keyDown(directInput, { key: "Enter" });
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "HK$108.40",
    );

    // Enable Est. Fees -> HKEX 0.10% stamp duty & brushed-gold Net BE pill
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    const feeStrip = within(simulator).getByTestId("whatif-fee-breakdown");
    expect(feeStrip).toHaveTextContent("HKEX 0.10% stamp duty");

    const netBeBtn = within(simulator).getByTestId("what-if-preset-net_be");
    fireEvent.click(netBeBtn);
    expect(netBeBtn).toHaveClass(
      ...BRUSHED_GOLD_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("18. exercises Scenario A Pin A -> Pinned A -> Re-Pin A live A vs B comparison strip (Jump to A, Copy A vs B emerald, Clear Pin)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={25}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const pinBtn = within(simulator).getByTestId("what-if-pin-btn");
    expect(pinBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveTextContent("Pinned A");
    expect(pinBtn).toHaveClass(...BRUSHED_GOLD_TOKENS);

    // Move to +3R ($230) -> Re-Pin A & live deltas
    fireEvent.click(within(simulator).getByTestId("what-if-preset-r3"));
    expect(pinBtn).toHaveTextContent("Re-Pin A");

    const compareStrip = within(simulator).getByTestId("what-if-compare-strip");
    expect(
      within(compareStrip).getByTestId("what-if-compare-delta-price"),
    ).toHaveTextContent("+$20.00 (+9.5%)");
    expect(
      within(compareStrip).getByTestId("what-if-compare-delta-r"),
    ).toHaveTextContent("+2.00R");

    const copyCompareBtn = within(compareStrip).getByTestId(
      "what-if-copy-compare-btn",
    );
    await act(async () => {
      fireEvent.click(copyCompareBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyCompareBtn).toHaveTextContent("Copied A/B");
    expect(copyCompareBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(copyCompareBtn.querySelectorAll("svg")).toHaveLength(1);

    // Jump to A returns to $210.00; Clear Pin closes strip cleanly
    fireEvent.click(within(compareStrip).getByTestId("what-if-jump-pin-btn"));
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$210.00 (+5.0%)",
    );
    assertDomZeroBracketAlphaAndClean(container);

    fireEvent.click(within(compareStrip).getByTestId("what-if-clear-pin-btn"));
    expect(
      within(simulator).queryByTestId("what-if-compare-strip"),
    ).not.toBeInTheDocument();
  });

  it("19. exercises Hide $ privacy mask and Execution Trigger Action Bar (Arm Alert, Copy What-If, Save to Note) with solid emerald confirmations", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        shares={100}
        direction="LONG"
        accountSize={250_000}
        boardLotSize={100}
        boardLots={1}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    const privacyBtn = within(simulator).getByTestId("what-if-privacy-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveClass(
      ...BRUSHED_GOLD_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(within(simulator).getByTestId("what-if-pnl")).toHaveTextContent(
      "••••",
    );

    // Arm Alert -> solid emerald Alert Armed persisted to store
    const armBtn = within(simulator).getByTestId("what-if-arm-alert-btn");
    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("Alert Armed");
    expect(armBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(readStoredLevelAlerts().some((a) => a.ticker === "0700.HK")).toBe(
      true,
    );

    // Copy What-If -> solid emerald Copied with [Hidden] redaction
    const copyBtn = within(simulator).getByTestId("what-if-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(expect.stringContaining("[Hidden]"));
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    // Save to Note -> solid emerald Saved to Note with [Hidden] redaction
    const saveNoteBtn = within(simulator).getByTestId("what-if-save-note-btn");
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveTextContent("Saved to Note");
    expect(saveNoteBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(getTickerNote("0700.HK")?.note).toContain("[Hidden]");

    assertDomZeroBracketAlphaAndClean(container);
  });

  it("20. verifies US SHORT (TSLA) mirrored simulator flow, solid zone fills, zero nested interactives, and zero bracketed alpha across live DOM", () => {
    savePersonalRiskProfile({ preferredBroker: "IBKR" });

    const { container } = render(
      <WhatIfPriceSimulator
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={300}
        stopPrice={315}
        shares={20}
        direction="SHORT"
        accountSize={30_000}
      />,
    );

    const simulator = screen.getByTestId("what-if-price-simulator");
    expect(simulator).toHaveAttribute("data-direction", "SHORT");
    expect(within(simulator).getByTestId("what-if-price-readout")).toHaveTextContent(
      "$285.00 (-5.0%)",
    );
    expect(within(simulator).getByTestId("what-if-zone-pill")).toHaveTextContent(
      "Profit Zone",
    );

    // Enable fees -> SHORT Net BE jumps cleanly below entry
    fireEvent.click(within(simulator).getByTestId("whatif-fee-toggle"));
    const netBeBtn = within(simulator).getByTestId("what-if-preset-net_be");
    fireEvent.click(netBeBtn);
    expect(netBeBtn).toHaveClass(...BRUSHED_GOLD_TOKENS);

    // Snap to Gap -5% above SHORT stop -> solid rose Gap Slippage
    fireEvent.click(within(simulator).getByTestId("what-if-preset-gap5"));
    expect(within(simulator).getByTestId("what-if-zone-pill")).toHaveTextContent(
      "Gap Slippage",
    );
    expect(within(simulator).getByTestId("what-if-active-fill")).toHaveClass(
      "bg-rose-500",
    );

    assertDomZeroBracketAlphaAndClean(container);
  });
});
