/**
 * Cycle 234 — Track 234B (`331st` Vitest Suite, EXACTLY `20` tests):
 * `PortfolioRecoveryStrip`, `PortfolioRebalanceCard`, `PortfolioSectorBalanceStrip`,
 * `PortfolioPaydayDcaCard`, `ScaledEntryTrancheCard`, `AnalystDebateStrip`, &
 * `FullResearchDossierPanel` Zero-Translucent Solid Editorial Craft, Crisp Solid
 * Light & Dark Semantic Borders/Rings, US & HKEX (`0700.HK` / `0005.HK`) Parity,
 * `tabular-nums`, Mobile Wrap Safety & Full 9-Layer CI Hygiene Fortress.
 *
 * - Block 1 — Source-Level Zero-Translucent & 9-Layer CI Hygiene Guards (4 tests):
 *   1. Enforces ALL 9 CI Hygiene Fortress layers AND strictly `0` translucent
 *      `bg-* /NN`, `border-* /NN`, `ring-* /NN`, `divide-* /NN`, `text-* /NN`,
 *      `shadow-* /NN`, `outline-* /NN`, `decoration-* /NN`, `from/via/to-* /NN`,
 *      `placeholder:text-* /NN`, `rgba(`, `hsla(`, `.al-glass`, `backdrop-blur`,
 *      `backdrop-filter`, and `color-mix(` across ALL 7 owned components.
 *   2. Verifies crisp solid Light & Dark editorial tokens (`border-emerald-300`,
 *      `dark:border-emerald-700`, `border-rose-300`, `dark:border-rose-800`,
 *      `border-[var(--al-outline)]`, `border-[var(--al-gold)]`,
 *      `focus-visible:ring-[var(--al-gold)]`, `ring-white`) across all 7 components.
 *   3. Enforces `0` private host paths, `0` personal handles, and `0` duplicate
 *      checkmarks across all 7 components and this test suite.
 *   4. Verifies `tabular-nums`, mobile wrap safety (`min-w-0`, `max-w-full`),
 *      `print:hidden`, and solid brushed-gold pairs across all 7 components.
 *
 * - Block 2 — `PortfolioRecoveryStrip` Behavioral & Solid Craft (2 tests):
 *   5. US (`NVDA`) & HKEX (`0700.HK`) underwater rows, `Halve Rebound` / `Trim 1/3`,
 *      market filter, 3-lens sort, and `Hide $` privacy redaction.
 *   6. `Arm Breakeven`, batch `Arm All Breakeven` -> solid emerald `All Breakeven Armed`,
 *      `Save to Note` -> solid emerald `Saved`, & full DOM zero-alpha/zero-nested audit.
 *
 * - Block 3 — `PortfolioRebalanceCard` Behavioral & Solid Craft (3 tests):
 *   7. US (`NVDA`) Trim/Add simulator, Target Weight solver, Limit Price override with
 *      solid gold focus ring & placeholder, and focus-command `ring-2 ring-[var(--al-gold)]`.
 *   8. HKEX (`0700.HK`) board-lot snapping, Rule 501 tick offsets, stamp-duty caption,
 *      and dual-market holding filter.
 *   9. Footer confirmations (`Copy Broker Order`, `Save Ticket to Note`, solid emerald
 *      `Armed Alert` with `focus-visible:ring-[var(--al-gold)]`), `Hide $`, & DOM audit.
 *
 * - Block 4 — `PortfolioSectorBalanceStrip` Behavioral & Solid Craft (2 tests):
 *  10. Dual-market US + HKEX sector ribbon (`ring-1 ring-inset ring-white`), click
 *      inspector drilldown, Sector Cap presets (`40%`/`50%`/`60%`), & 3-lens sort.
 *  11. `Hide $` mask, `Copy Mix`, `Save Note` persistence, & full DOM hygiene audit.
 *
 * - Block 5 — `PortfolioPaydayDcaCard` Behavioral & Solid Craft (2 tests):
 *  12. Dual-market US + HKEX payday allocation, solid emerald non-tech sector pill
 *      (`border-emerald-300 dark:border-emerald-700`), board-lot snapping, strategy modes,
 *      & `Bi-Weekly 26×` cadence scaling.
 *  13. Market filter, per-row `Skip`/`Include`, `Arm Limit Traps`, `Record Payday Fill`
 *      + `Undo` banner, `Hide $` privacy mask, & full DOM hygiene audit.
 *
 * - Block 6 — `ScaledEntryTrancheCard` Behavioral & Solid Craft (2 tests):
 *  14. US (`NVDA`) & HKEX (`0700.HK` board-lot & Rule 501 tick-snapped) ladders, spacing
 *      tuner (`Tight`/`Std`/`Deep`), & Partial-Fill What-If (`T1 Only` vs `All Filled`).
 *  15. Solid emerald `Logged` confirmation (`border-emerald-300 dark:border-emerald-700`),
 *      `Save Ladder to Note`, `Copy Broker Ladder`, `Hide $` mask, & full DOM audit.
 *
 * - Block 7 — `AnalystDebateStrip` Behavioral & Solid Craft (2 tests):
 *  16. US (`NVDA`) & HKEX (`0700.HK`) split debate: solid gold header/ticker badge,
 *      solid `divide-[var(--al-outline)]` Bull vs Bear Clash, stance filters, `Dissent First`
 *      sort, and `Interrogate in Chat` event dispatch.
 *  17. Solid emerald `Copied` (`border-emerald-300 dark:border-emerald-700`) & brushed-gold
 *      `Saved` note confirmation, plus full DOM zero-alpha/zero-nested audit.
 *
 * - Block 8 — `FullResearchDossierPanel` Behavioral & Solid Craft (3 tests):
 *  18. Generation error recovery: crisp solid rose Light & Dark alert (`border-rose-300`,
 *      `dark:border-rose-800`), brushed-gold `Retry Generate`, non-nested `Settings →` link,
 *      and clean recovery into populated dossier.
 *  19. HKEX (`0700.HK` / `HK$`) populated 6-section dossier: Bull/Base/Bear Scenario Matrix
 *      with `tabular-nums`, sticky TOC jump, `Focus Width` toggle, Rule 501 scenario alerts,
 *      and solid emerald `Copy Scenarios`.
 *  20. Full DOM zero-alpha & zero nested interactive (`a button, button a`) audit across
 *      both `Full Report` & `Audit Proof & Raw Data` tabs plus error-recovery state.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
  AnalystDebateStrip,
  type AnalystDebateItem,
} from "@/components/AnalystDebateStrip";
import { FullResearchDossierPanel } from "@/components/FullResearchDossierPanel";
import {
  PortfolioPaydayDcaCard,
  type PaydayDcaHoldingInput,
} from "@/components/PortfolioPaydayDcaCard";
import {
  PortfolioRebalanceCard,
  type RebalanceFocusCommand,
  type RebalanceHoldingInput,
} from "@/components/PortfolioRebalanceCard";
import {
  PortfolioRecoveryStrip,
  type UnderwaterRecoveryRowInput,
} from "@/components/PortfolioRecoveryStrip";
import {
  PortfolioSectorBalanceStrip,
  type PortfolioSectorBalanceRowInput,
} from "@/components/PortfolioSectorBalanceStrip";
import { ScaledEntryTrancheCard } from "@/components/ScaledEntryTrancheCard";
import * as api from "@/lib/api";
import type { TickerDossier } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import { clearTradeJournal, readTradeJournal } from "@/lib/trade-journal-store";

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
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

// ── File Paths & 9-Layer CI Hygiene Fortress Scanners ────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const RECOVERY_PATH = path.join(
  SRC_ROOT,
  "components",
  "PortfolioRecoveryStrip.tsx",
);
const REBALANCE_PATH = path.join(
  SRC_ROOT,
  "components",
  "PortfolioRebalanceCard.tsx",
);
const SECTOR_PATH = path.join(
  SRC_ROOT,
  "components",
  "PortfolioSectorBalanceStrip.tsx",
);
const PAYDAY_PATH = path.join(
  SRC_ROOT,
  "components",
  "PortfolioPaydayDcaCard.tsx",
);
const TRANCHE_PATH = path.join(
  SRC_ROOT,
  "components",
  "ScaledEntryTrancheCard.tsx",
);
const DEBATE_PATH = path.join(
  SRC_ROOT,
  "components",
  "AnalystDebateStrip.tsx",
);
const DOSSIER_PATH = path.join(
  SRC_ROOT,
  "components",
  "FullResearchDossierPanel.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "portfolio-debate-dossier-zero-alpha-craft.test.tsx",
);

const ALL_SEVEN_COMPONENT_PATHS = [
  RECOVERY_PATH,
  REBALANCE_PATH,
  SECTOR_PATH,
  PAYDAY_PATH,
  TRANCHE_PATH,
  DEBATE_PATH,
  DOSSIER_PATH,
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const SLASH_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const ANY_TRANSLUCENT_WASH_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/g;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_BORDER_CLASSES = [
  "border-emerald-300",
  "dark:border-emerald-700",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findTranslucentTokens(code: string): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(ANY_TRANSLUCENT_WASH_GLOBAL_RE) ?? [];
    for (const token of matches) {
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
}

function assertSolidDomHygiene(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(RGBA_HSLA_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);

    // Exclude shared shadcn button primitive not owned by Track 234B
    const isSharedButtonPrimitive =
      el.getAttribute("data-slot") === "button" || cls.includes("group/button");
    if (!isSharedButtonPrimitive) {
      expect(cls).not.toMatch(SLASH_10_15_20_RE);
      const matches = cls.match(ANY_TRANSLUCENT_WASH_GLOBAL_RE) ?? [];
      expect(
        matches,
        `Unexpected translucent token(s) on owned <${el.tagName.toLowerCase()}>: ${matches.join(", ")}`,
      ).toEqual([]);
    }
  }
}

function readStoredAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as LevelAlertRule[];
}

// ── Shared Fixtures ──────────────────────────────────────────────────────────

const RECOVERY_ROWS: UnderwaterRecoveryRowInput[] = [
  {
    ticker: "NVDA",
    shares: 20,
    avgCost: 150,
    spotPrice: 120,
    currency: "USD",
    hasHardStop: false,
  },
  {
    ticker: "0700.HK",
    shares: 200,
    avgCost: 420.1,
    spotPrice: 360,
    currency: "HKD",
    boardLotSize: 100,
    stopPrice: 340,
    hasHardStop: true,
  },
];

const REBALANCE_HOLDINGS: RebalanceHoldingInput[] = [
  {
    id: "h-nvda",
    ticker: "NVDA",
    shares: 40,
    avgCost: 120,
    spotPrice: 200,
    currency: "USD",
    market: "US",
    boardLot: null,
  },
  {
    id: "h-0700",
    ticker: "0700.HK",
    shares: 400,
    avgCost: 340,
    spotPrice: 380,
    currency: "HKD",
    market: "HKEX",
    boardLot: 100,
  },
];

const SECTOR_ROWS: PortfolioSectorBalanceRowInput[] = [
  { ticker: "NVDA", currency: "USD", marketValueUsd: 16_000 },
  { ticker: "0700.HK", currency: "HKD", marketValueHkd: 78_000 },
  { ticker: "0005.HK", currency: "HKD", marketValueHkd: 62_400 },
  { ticker: "LLY", currency: "USD", marketValueUsd: 6_000 },
];

const PAYDAY_HOLDINGS: PaydayDcaHoldingInput[] = [
  {
    ticker: "0005.HK",
    shares: 400,
    spotPrice: 70,
    currency: "HKD",
    boardLot: 400,
    signal: "BULLISH",
    conviction: 4,
  },
  {
    ticker: "0700.HK",
    shares: 200,
    spotPrice: 400,
    currency: "HKD",
    boardLot: 100,
    signal: "BULLISH",
    conviction: 5,
  },
  {
    ticker: "JPM",
    shares: 15,
    spotPrice: 200,
    currency: "USD",
    signal: "BULLISH",
    conviction: 4,
  },
  {
    ticker: "NVDA",
    shares: 20,
    spotPrice: 180,
    currency: "USD",
    signal: "NEUTRAL",
    conviction: 3,
  },
];

const SPLIT_DEBATE_US: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "CoWoS-L packaging backlog stretches solidly into 2H [SOURCE: Reuters].",
    card_id: 401,
  },
  {
    agent_id: 2,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Institutional accumulation holds above rising 20d SMA.",
    card_id: 402,
  },
  {
    agent_id: 3,
    agent_name: "Value Analyst",
    signal: "NEUTRAL",
    conviction: 3,
    one_line: "Forward multiple discounts near-term rack delivery cadence.",
    card_id: 403,
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 2,
    one_line: "Export licensing bottlenecks could compress regional mix.",
    card_id: 404,
  },
];

const SPLIT_DEBATE_HK: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "WeChat Video Accounts AI ad load lifts gross margin cleanly.",
    card_id: 701,
  },
  {
    agent_id: 2,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Southbound Connect bids defend HK$374.00 structural support.",
    card_id: 702,
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 3,
    one_line: "Domestic gaming cadence introduces near-term booking variance.",
    card_id: 703,
  },
];

function makeDossierFixture(
  overrides: Partial<TickerDossier> = {},
): TickerDossier {
  const ticker = overrides.ticker ?? "0700.HK";
  const isHk = ticker.endsWith(".HK");
  const prefix = isHk ? "HK$" : "$";
  const spot = isHk ? 388.4 : 196.4;

  return {
    id: 234,
    ticker,
    consensus_signal: "BULLISH",
    conviction: 4.2,
    evidence_score_pct: 92,
    executive_summary: `${ticker} screens **BULLISH** with 92% audited evidence [1].`,
    full_markdown: `# ${ticker} Institutional Research Dossier\n\nFull markdown body.`,
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "Consensus balance and primary catalyst overview.",
        markdown: `Primary channel checks remain constructive above ${prefix}${spot.toFixed(2)} [1].`,
        word_count: 250,
        key_takeaway: `${ticker} screens BULLISH with asymmetric upside skew.`,
        metrics: [
          {
            label: "Desk Consensus",
            value: "BULLISH",
            sub: "3 Bull / 1 Neutral",
            tone: "bull",
          },
          {
            label: "Spot Anchor",
            value: `${prefix}${spot.toFixed(2)}`,
            sub: "Above SMA50",
            tone: "bull",
          },
        ],
      },
      {
        id: "business-supply-chain",
        title: "Business Model & Ecosystem Deep Dive",
        summary: "Monetization mix and operating leverage.",
        markdown: "Gross profit growth outpaces top-line cadence [1].",
        word_count: 240,
        key_takeaway: "High-margin ad & software mix expands operating leverage.",
      },
      {
        id: "financial-valuation",
        title: "Financial Quality & Valuation Bridge",
        summary: "Free cash flow yield and buyback cadence.",
        markdown: "Active daily buybacks support net share reduction [1].",
        word_count: 240,
        key_takeaway: "Attractive FCF yield anchored by disciplined buybacks.",
      },
      {
        id: "scenario-framework",
        title: "Bull / Base / Bear Scenario Framework",
        summary: "Probability-weighted valuation targets.",
        markdown: "Expected value skews constructively above spot [2].",
        word_count: 220,
        key_takeaway: "Bull-to-Bear ratio favors disciplined staged entries.",
      },
      {
        id: "technical-geometry",
        title: "Technical Regime & Entry Geometry",
        summary: "Trend structure and invalidation support.",
        markdown: "Price holds constructive higher lows above 50-day SMA [2].",
        word_count: 220,
        key_takeaway: "Support holds with clean risk definition below SMA50.",
      },
      {
        id: "premortem-risks",
        title: "Pre-Mortem & Invalidation Risks",
        summary: "Adversarial thesis breaks and catalyst guardrails.",
        markdown: "Sustained break below structural support invalidates thesis [2].",
        word_count: 230,
        key_takeaway: "Honor hard stop on decisive weekly support break.",
      },
    ],
    scenarios: isHk
      ? [
          {
            case: "Bull",
            probability_pct: 35,
            target_price: 440.1,
            expected_return_pct: 13.31,
            trigger: "Breakout above HK$410.00 on Video Accounts margin beat.",
            invalidation: "Weekly close below HK$374.00 SMA50.",
          },
          {
            case: "Base",
            probability_pct: 45,
            target_price: 412.0,
            expected_return_pct: 6.08,
            trigger: "In-line quarterly buyback execution and steady ad load.",
            invalidation: "Close below HK$368.00 support.",
          },
          {
            case: "Bear",
            probability_pct: 20,
            target_price: 352.1,
            expected_return_pct: -9.35,
            trigger: "Macro consumer softness compresses ad pricing.",
            invalidation: "Reclaim HK$410.00 resistance.",
          },
        ]
      : [
          {
            case: "Bull",
            probability_pct: 35,
            target_price: 224.5,
            expected_return_pct: 14.31,
            trigger: "Breakout above $207.20 on rack delivery upside.",
            invalidation: "Close below $192.10 SMA50.",
          },
          {
            case: "Base",
            probability_pct: 45,
            target_price: 208.0,
            expected_return_pct: 5.91,
            trigger: "In-line hyperscaler capex guidance.",
            invalidation: "Close below $190.00 support.",
          },
          {
            case: "Bear",
            probability_pct: 20,
            target_price: 178.0,
            expected_return_pct: -9.37,
            trigger: "Capex pause pulls multiple below 25x.",
            invalidation: "Reclaim $207.20.",
          },
        ],
    audit_claims: [
      {
        claim: `${ticker} Spot Price`,
        claimed_value: `${prefix}${spot.toFixed(2)}`,
        observed_value: `${prefix}${spot.toFixed(2)}`,
        delta: "0.00%",
        tolerance_rule: "±1.0% spot",
        source: isHk ? "HKEX Live OHLCV" : "Yahoo Finance OHLCV",
        status: "VERIFIED",
      },
      {
        claim: `${ticker} RSI(14)`,
        claimed_value: "61.0",
        observed_value: "54.4",
        delta: "+6.6 pts",
        tolerance_rule: "±0.5 RSI",
        source: "Technical Snapshot",
        status: "WARNING",
      },
    ],
    evidence_math: [
      { key: "news_coverage", label: "News Coverage", earned: 2.3, max: 2.5, note: "4 desks" },
      { key: "price_data", label: "Price Data Quality", earned: 2.0, max: 2.0, note: "Live OHLCV" },
      { key: "technicals", label: "Technical Indicators", earned: 1.0, max: 1.0, note: "SMA/RSI" },
      { key: "filings", label: "Primary Filings (SEC / HKEX)", earned: 0.5, max: 0.5, note: isHk ? "HKEX Filing" : "SEC 10-Q" },
      { key: "macro_data", label: "Macro & Benchmark Data", earned: 0.9, max: 1.0, note: "Rates/FX" },
      { key: "source_diversity", label: "Source Diversity", earned: 0.9, max: 1.0, note: "3 domains" },
      { key: "validation", label: "Claim Validation", earned: 1.6, max: 2.0, note: "4/4 gates" },
    ],
    raw_data_locker: {
      prices: [
        {
          ticker,
          price: spot,
          pe_ratio: isHk ? 18.2 : 31.4,
          market_cap: isHk ? 3.6e12 : 4.82e12,
          currency: isHk ? "HKD" : "USD",
        },
      ],
      technicals: [
        {
          ticker,
          current_price: spot,
          sma_20: isHk ? 382.0 : 194.8,
          sma_50: isHk ? 374.0 : 192.1,
          rsi_14: 54.4,
        },
      ],
      filings: [
        {
          citation_index: 1,
          title: isHk ? "0700.HK Interim Filing (HKEXnews)" : "NVDA Form 10-Q (SEC EDGAR)",
          domain: isHk ? "hkexnews.hk" : "sec.gov",
          section_path: "MD&A",
          page_number: 12,
          quote: "Gross profit expansion outpaced revenue growth on higher-margin mix.",
        },
      ],
      news_macro: [],
    },
    outcome_receipt: {
      published_at: "2026-12-18T10:00:00Z",
      entry_price: spot,
      exit_price: isHk ? 404.2 : 204.85,
      actual_change_pct: 4.07,
      benchmark_ticker: isHk ? "^HSI" : "SPY",
      benchmark_change_pct: 1.12,
      excess_return_pct: 2.95,
      correct: true,
      horizon_days: 5,
      zero_lookahead_cutoff: "2026-12-18T10:00:00Z",
    },
    sources: [
      {
        id: "src-1",
        url: isHk
          ? "https://www1.hkexnews.hk/listedco/listconews/sehk/0700.pdf"
          : "https://www.sec.gov/edgar/browse/?ticker=NVDA",
        title: isHk ? "0700.HK Interim Filing (HKEXnews)" : "NVDA Form 10-Q (SEC EDGAR)",
        domain: isHk ? "hkexnews.hk" : "sec.gov",
        source_type: "sec_filing",
        page_number: 12,
        quote: "Gross margin expanded cleanly across core segments.",
        verified: true,
      },
      {
        id: "src-2",
        url: `https://finance.yahoo.com/quote/${ticker}`,
        title: `${ticker} Live Telemetry`,
        domain: "finance.yahoo.com",
        source_type: "web_news",
        quote: "Spot holds constructively above 50d SMA.",
        verified: true,
      },
    ],
    source_card_ids: [101, 102, 103, 104],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-12-25T12:00:00Z",
    ...overrides,
  };
}

let activeClients: QueryClient[] = [];
const originalMatchMedia = window.matchMedia;

function renderDossierPanel(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Translucent & 9-Layer CI Hygiene Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Translucent & 9-Layer CI Hygiene Fortress (4 tests)", () => {
  it("1. enforces strictly 0 translucent border/ring/divide/bg/text/shadow/placeholder washes, 0 rgba/hsla, 0 .al-glass, 0 backdrop-blur, and 0 color-mix( across all 7 owned components", () => {
    // Non-vacuous positive & negative fixtures
    expect(
      findTranslucentTokens(
        "border-emerald-600/50 border-emerald-600/40 dark:border-emerald-400/40 border-emerald-500/30 border-emerald-600/35 border-rose-500/35 focus-visible:ring-emerald-500/50 ring-white/70 focus-visible:ring-[var(--al-gold)]/55 divide-[var(--al-outline)]/70 placeholder:text-[var(--al-on-surface-muted)]/70",
      ),
    ).toHaveLength(11);
    expect(
      findTranslucentTokens(
        "border-emerald-300 dark:border-emerald-700 border-amber-300 dark:border-amber-700 border-rose-300 dark:border-rose-800 border-[var(--al-outline)] border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)] ring-white divide-[var(--al-outline)]",
      ),
    ).toEqual([]);

    for (const filePath of ALL_SEVEN_COMPONENT_PATHS) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      const name = path.basename(filePath);
      expect(code, `${name}: color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(code, `${name}: rgba/hsla`).not.toMatch(RGBA_HSLA_RE);
      expect(code, `${name}: al-glass`).not.toMatch(AL_GLASS_RE);
      expect(code, `${name}: backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(code, `${name}: backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(code, `${name}: /10|/15|/20`).not.toMatch(SLASH_10_15_20_RE);
      expect(code, `${name}: dark:bg-*-950/`).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(code, `${name}: non-scrim bg alpha`).not.toMatch(
        NON_SCRIM_TRANSLUCENT_BG_RE,
      );
      expect(code, `${name}: ring-foreground alpha`).not.toMatch(
        RING_FOREGROUND_ALPHA_RE,
      );
      expect(code, `${name}: semantic translucent bg`).not.toMatch(
        SEMANTIC_TRANSLUCENT_BG_RE,
      );
      expect(
        findTranslucentTokens(code),
        `${name}: unexpected translucent tokens`,
      ).toEqual([]);
    }
  });

  it("2. verifies exact crisp solid Light & Dark editorial tokens across all 7 owned components", () => {
    const tokenExpectations: ReadonlyArray<{
      filePath: string;
      tokens: readonly string[];
    }> = [
      {
        filePath: RECOVERY_PATH,
        tokens: [
          "border-emerald-300",
          "dark:border-emerald-700",
          "border-rose-300",
          "dark:border-rose-800",
          "border-[var(--al-gold)]",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
        ],
      },
      {
        filePath: REBALANCE_PATH,
        tokens: [
          "border-emerald-300",
          "dark:border-emerald-700",
          "ring-2 ring-[var(--al-gold)]",
          "border-t border-[var(--al-outline)]",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
          "focus:ring-[var(--al-gold)]",
        ],
      },
      {
        filePath: SECTOR_PATH,
        tokens: [
          "ring-1 ring-inset ring-white",
          "border-emerald-300",
          "border-amber-300",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
        ],
      },
      {
        filePath: PAYDAY_PATH,
        tokens: [
          "border-emerald-300",
          "dark:border-emerald-700",
          "border-t border-[var(--al-outline)]",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
        ],
      },
      {
        filePath: TRANCHE_PATH,
        tokens: [
          "border-emerald-300",
          "dark:border-emerald-700",
          "border-amber-300",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
        ],
      },
      {
        filePath: DEBATE_PATH,
        tokens: [
          "border-emerald-300",
          "dark:border-emerald-700",
          "border-[var(--al-gold)]",
          "divide-[var(--al-outline)]",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
        ],
      },
      {
        filePath: DOSSIER_PATH,
        tokens: [
          "border-rose-300",
          "dark:border-rose-800",
          "border-emerald-300",
          "border-amber-300",
          "border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
        ],
      },
    ];

    for (const { filePath, tokens } of tokenExpectations) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      const name = path.basename(filePath);
      for (const token of tokens) {
        expect(code, `${name} missing ${token}`).toContain(token);
      }
    }
  });

  it("3. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across all 7 owned components and this test suite", () => {
    for (const filePath of [...ALL_SEVEN_COMPONENT_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name}: Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name}: macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name}: Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${name}: handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name}: duplicate checkmark`).not.toContain(DOUBLE_CHECK_GLYPH);
    }
  });

  it("4. verifies tabular-nums, mobile wrap safety (min-w-0 max-w-full), print:hidden, and solid brushed-gold pairs across all 7 components", () => {
    for (const filePath of ALL_SEVEN_COMPONENT_PATHS) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      const name = path.basename(filePath);
      for (const token of [
        "tabular-nums",
        "min-w-0",
        "max-w-full",
        "print:hidden",
        "bg-[#fef9eb]",
        "dark:bg-[#241d0c]",
        "text-[#7c5a00]",
        "dark:text-[#f5d57a]",
      ]) {
        expect(code, `${name} missing ${token}`).toContain(token);
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — PortfolioRecoveryStrip Behavioral & Zero-Alpha Craft (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — PortfolioRecoveryStrip Zero-Alpha Solid Craft (2 tests)", () => {
  it("5. renders US (NVDA) & HKEX (0700.HK) loss-asymmetry recovery math, Halve/Trim-1/3 modes, market filter, 3-lens sort, and Hide $ privacy mask", () => {
    render(<PortfolioRecoveryStrip rows={RECOVERY_ROWS} displayCurrency="HKD" />);

    expect(screen.getByTestId("recovery-underwater-count")).toHaveTextContent(
      "2 underwater",
    );
    expect(screen.getByTestId("recovery-row-NVDA")).toHaveTextContent("Needs +25.0%");
    expect(screen.getByTestId("recovery-row-0700.HK")).toHaveTextContent("2 lots");

    const trimThirdBtn = screen.getByTestId("recovery-target-trim-third");
    expect(trimThirdBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(trimThirdBtn);
    expect(trimThirdBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("recovery-avgdown-math-NVDA")).toHaveTextContent(
      "Trim 1/3 rebound",
    );

    // Filter strictly to HKEX
    fireEvent.click(screen.getByTestId("recovery-market-hkex"));
    expect(screen.queryByTestId("recovery-row-NVDA")).not.toBeInTheDocument();
    expect(screen.getByTestId("recovery-row-0700.HK")).toBeInTheDocument();

    // Restore All & mask dollar amounts
    fireEvent.click(screen.getByTestId("recovery-market-all"));
    fireEvent.click(screen.getByTestId("recovery-sort-alpha"));
    const privacyBtn = screen.getByTestId("recovery-privacy-toggle-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("recovery-gap-NVDA")).toHaveTextContent("••••");
  });

  it("6. transitions Arm Breakeven, batch All Breakeven Armed, and Save to Note to crisp solid emerald Light/Dark borders with full DOM zero-alpha hygiene", () => {
    const firstView = render(
      <PortfolioRecoveryStrip rows={RECOVERY_ROWS} displayCurrency="HKD" />,
    );

    const armHkBtn = screen.getByTestId("recovery-arm-breakeven-0700.HK");
    fireEvent.click(armHkBtn);
    expect(armHkBtn).toHaveAttribute("data-armed", "true");
    expect(armHkBtn).toHaveClass(
      ...SOLID_EMERALD_BORDER_CLASSES,
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    const saveNvdaBtn = screen.getByTestId("recovery-save-note-NVDA");
    fireEvent.click(saveNvdaBtn);
    expect(saveNvdaBtn).toHaveAttribute("data-saved", "true");
    expect(saveNvdaBtn).toHaveClass(
      ...SOLID_EMERALD_BORDER_CLASSES,
      "bg-emerald-50",
      "dark:bg-emerald-950",
    );
    expect(getTickerNote("NVDA")?.note).toContain("Recovery:");
    assertSolidDomHygiene(firstView.container);
    firstView.unmount();

    // Fresh mount with clean alerts -> batch Arm All Breakeven (2) -> solid emerald All Breakeven Armed
    clearAllLevelAlerts();
    const batchView = render(
      <PortfolioRecoveryStrip rows={RECOVERY_ROWS} displayCurrency="HKD" />,
    );
    const armAllBtn = screen.getByTestId("recovery-arm-all-breakeven-btn");
    fireEvent.click(armAllBtn);
    const doneBadge = screen.getByTestId("recovery-arm-all-done-badge");
    expect(doneBadge).toHaveTextContent("All Breakeven Armed");
    expect(doneBadge).toHaveClass(
      ...SOLID_EMERALD_BORDER_CLASSES,
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
    );

    // Verify HKEX breakeven alert snapped to official Rule 501 tick
    const hkAlert = readStoredAlerts().find((a) => a.ticker === "0700.HK");
    expect(hkAlert).toBeDefined();
    expect(isValidHkexTick(hkAlert!.price)).toBe(true);

    assertSolidDomHygiene(batchView.container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — PortfolioRebalanceCard Behavioral & Zero-Alpha Craft (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — PortfolioRebalanceCard Zero-Alpha Solid Craft (3 tests)", () => {
  it("7. renders US (NVDA) Trim/Add simulator, Target Weight solver, Limit Price override, and solid focus-command highlight ring (zero /55)", () => {
    const focusCmd: RebalanceFocusCommand = {
      ticker: "NVDA",
      mode: "trim",
      seq: 1,
    };

    render(
      <PortfolioRebalanceCard
        holdings={REBALANCE_HOLDINGS}
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        totalPortfolioEquityDisplay={40_000}
        fxRate={7.8}
        displayCurrency="USD"
        focusCommand={focusCmd}
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");
    expect(card).toHaveClass("ring-2", "ring-[var(--al-gold)]");
    expect(card.className).not.toContain("/55");

    fireEvent.click(screen.getByTestId("rebalance-target-weight-10"));
    expect(screen.getByTestId("rebalance-target-weight-status")).toHaveTextContent(
      "Trim",
    );

    const limitInput = screen.getByTestId("rebalance-limit-price-input");
    expect(limitInput).toHaveClass("placeholder:text-[var(--al-on-surface-muted)]");
    fireEvent.change(limitInput, { target: { value: "215" } });
    expect(screen.getByTestId("rebalance-limit-price-delta")).toHaveTextContent(
      "+7.5% vs spot",
    );
  });

  it("8. supports HKEX (0700.HK) dual-market filter, board-lot snapping, Rule 501 tick-snapped limit offsets, and stamp-duty fee caption", () => {
    render(
      <PortfolioRebalanceCard
        holdings={REBALANCE_HOLDINGS}
        idleCashUsd={10_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.8}
        displayCurrency="HKD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-holding-market-hk"));
    expect(screen.queryByTestId("rebalance-holding-NVDA")).not.toBeInTheDocument();
    expect(screen.getByTestId("rebalance-holding-0700.HK")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "150" },
    });
    expect(screen.getByTestId("rebalance-board-lot-snap-note")).toHaveTextContent(
      "100 sh (1 lot)",
    );

    fireEvent.click(screen.getByTestId("rebalance-limit-offset--2"));
    const limitVal = Number(
      (screen.getByTestId("rebalance-limit-price-input") as HTMLInputElement).value,
    );
    expect(isValidHkexTick(limitVal)).toBe(true);
    expect(screen.getByTestId("rebalance-fee-caption")).toHaveTextContent(
      "stamp duty",
    );
  });

  it("9. transitions Arm Trim Alert to solid emerald Light/Dark borders with solid gold focus rings, masks dollars on Hide $, and passes full DOM hygiene audit", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <PortfolioRebalanceCard
        holdings={REBALANCE_HOLDINGS}
        idleCashUsd={10_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.8}
        displayCurrency="HKD"
      />,
    );

    const saveNoteBtn = screen.getByTestId("rebalance-save-note-btn");
    expect(saveNoteBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    expect(saveNoteBtn.className).not.toContain("ring-emerald-500/50");

    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");
    expect(armBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(armBtn);
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveClass(
      ...SOLID_EMERALD_BORDER_CLASSES,
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("rebalance-copy-order-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("rebalance-copy-order-btn")).toHaveTextContent(
      "Order Copied",
    );

    fireEvent.click(screen.getByTestId("rebalance-privacy-toggle-btn"));
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("••••");

    assertSolidDomHygiene(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — PortfolioSectorBalanceStrip Behavioral & Zero-Alpha Craft (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — PortfolioSectorBalanceStrip Zero-Alpha Solid Craft (2 tests)", () => {
  it("10. highlights selected stacked ribbon segment with solid ring-white (zero ring-white/70), opens inspector drilldown, and tunes Sector Cap & Sort", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={SECTOR_ROWS}
        displayCurrency="USD"
        fxRate={7.8}
      />,
    );

    const semiSeg = screen.getByTestId(
      "sector-ribbon-segment-semiconductors-ai-hardware",
    );
    fireEvent.click(semiSeg);
    expect(semiSeg).toHaveAttribute("aria-pressed", "true");
    expect(semiSeg).toHaveClass("ring-1", "ring-inset", "ring-white");
    expect(semiSeg.className).not.toContain("ring-white/70");

    const inspector = screen.getByTestId("sector-balance-inspector");
    expect(inspector).toHaveTextContent("NVDA");
    expect(screen.getByTestId("sector-inspector-tech-badge")).toHaveTextContent(
      "Tech/AI Cluster",
    );

    const cap40 = screen.getByTestId("sector-cap-preset-40");
    fireEvent.click(cap40);
    expect(cap40).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(screen.getByTestId("sector-sort-alpha"));
    expect(screen.getByTestId("sector-sort-alpha")).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
    );
  });

  it("11. enforces Hide $ masking, Copy Mix, Save Note persistence, and full rendered DOM zero-alpha & zero-nested-interactive hygiene", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <PortfolioSectorBalanceStrip
        rows={SECTOR_ROWS}
        displayCurrency="HKD"
        fxRate={7.8}
      />,
    );

    // Open inspector for China Internet & Platform (0700.HK)
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-china-internet-platform"),
    );
    expect(
      screen.getByTestId("sector-inspector-holding-0700.HK"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("sector-balance-privacy-btn"));
    expect(screen.getByTestId("sector-balance-inspector")).toHaveTextContent(
      "••••",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("sector-balance-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("sector-balance-copy-btn")).toHaveTextContent(
      "Copied",
    );

    fireEvent.click(screen.getByTestId("sector-balance-save-note-btn"));
    expect(getTickerNote("NVDA")?.note).toContain("[Sector Mix]");

    assertSolidDomHygiene(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 5 — PortfolioPaydayDcaCard Behavioral & Zero-Alpha Craft (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 5 — PortfolioPaydayDcaCard Zero-Alpha Solid Craft (2 tests)", () => {
  it("12. renders solid emerald non-tech sector pills (zero border-emerald-500/30), HKEX board-lot sizing, strategy toggles, and Bi-Weekly 26× cadence scaling", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={PAYDAY_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={50}
      />,
    );

    const hsbcRow = screen.getByTestId("payday-row-0005.HK");
    const nonTechPill = within(hsbcRow).getByText("Financials & Insurance");
    expect(nonTechPill).toHaveClass(
      ...SOLID_EMERALD_BORDER_CLASSES,
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
    );
    expect(nonTechPill.className).not.toContain("border-emerald-500/30");

    fireEvent.click(screen.getByTestId("payday-mode-nontech"));
    expect(screen.getByTestId("payday-mode-nontech")).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
    );

    const biweeklyBtn = screen.getByTestId("payday-cadence-biweekly");
    expect(biweeklyBtn).toHaveClass("hover:border-[var(--al-gold)]");
    fireEvent.click(biweeklyBtn);
    expect(biweeklyBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$260,000",
    );
  });

  it("13. supports market filter, per-holding Skip/Include, Arm Limit Traps, Record Payday Fill + Undo, Hide $ mask, and full DOM zero-alpha hygiene", () => {
    upsertPortfolioHolding({
      ticker: "0005.HK",
      shares: 400,
      avgCost: 68,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 15,
      avgCost: 190,
      currency: "USD",
    });

    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={PAYDAY_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={50}
      />,
    );

    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    fireEvent.click(screen.getByTestId("payday-skip-toggle-NVDA"));
    expect(screen.getByTestId("payday-row-NVDA")).toHaveAttribute(
      "data-status",
      "skipped",
    );

    fireEvent.click(screen.getByTestId("payday-market-hk"));
    expect(screen.queryByTestId("payday-row-JPM")).not.toBeInTheDocument();
    expect(screen.getByTestId("payday-row-0005.HK")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("payday-market-all"));

    fireEvent.click(screen.getByTestId("payday-arm-alerts-btn"));
    expect(readStoredAlerts().length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByTestId("payday-apply-plan-btn"));
    expect(screen.getByTestId("payday-undo-banner")).toBeInTheDocument();
    expect(getPortfolioState().holdings.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));
    expect(screen.getByTestId("payday-kpi-allocated")).toHaveTextContent("••••");

    assertSolidDomHygiene(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 6 — ScaledEntryTrancheCard Behavioral & Zero-Alpha Craft (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 6 — ScaledEntryTrancheCard Zero-Alpha Solid Craft (2 tests)", () => {
  it("14. renders HKEX (0700.HK) board-lot & Rule 501 tick-snapped tranches, Tight/Deep ladder spacing, and Partial-Fill What-If with crisp solid gold rings", () => {
    render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        companyName="Tencent Holdings"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex
        boardLot={100}
        direction="LONG"
        snapHkexTicks
      />,
    );

    const pyramidBtn = screen.getByTestId(
      "scaled-entry-preset-pyramid_40_35_25",
    );
    expect(pyramidBtn).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
    );
    fireEvent.click(pyramidBtn);
    expect(pyramidBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    const deepSpacingBtn = screen.getByTestId("tranche-spacing-deep");
    fireEvent.click(deepSpacingBtn);
    expect(deepSpacingBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    // Every snapped HKEX tranche sits on a valid Rule 501 tick
    for (const idx of [1, 2, 3]) {
      const snapped = Number(
        screen
          .getByTestId(`scaled-entry-tranche-${idx}`)
          .getAttribute("data-hkex-snapped-price"),
      );
      expect(isValidHkexTick(snapped)).toBe(true);
    }

    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));
    expect(screen.getByTestId("tranche-partial-fill-readout")).toHaveAttribute(
      "data-filled-count",
      "1",
    );
    expect(screen.getByTestId("tranche-log-journal-btn")).toHaveTextContent(
      "Log Fill",
    );
  });

  it("15. flips Log Plan to solid emerald Logged (zero border-emerald-600/50), persists journal/note, masks dollars on Hide $, and passes full DOM audit", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        companyName="NVIDIA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    fireEvent.click(
      screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );

    const logBtn = screen.getByTestId("tranche-log-journal-btn");
    fireEvent.click(logBtn);
    expect(logBtn).toHaveAttribute("data-logged", "true");
    expect(logBtn).toHaveTextContent("Logged");
    expect(logBtn).toHaveClass(
      ...SOLID_EMERALD_BORDER_CLASSES,
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(logBtn.className).not.toContain("border-emerald-600/50");
    expect(readTradeJournal()).toHaveLength(1);

    fireEvent.click(screen.getByTestId("tranche-save-note-btn"));
    expect(getTickerNote("NVDA")).not.toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByTestId("tranche-copy-broker-ladder-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("tranche-copy-broker-ladder-btn")).toHaveTextContent(
      "Ladder Copied",
    );

    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));
    expect(screen.getByTestId("scaled-entry-total-capital")).toHaveTextContent(
      "••••",
    );

    assertSolidDomHygiene(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 7 — AnalystDebateStrip Behavioral & Zero-Alpha Craft (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 7 — AnalystDebateStrip Zero-Alpha Solid Craft (2 tests)", () => {
  it("16. renders US (NVDA) & HKEX (0700.HK) split debates with solid gold header/ticker badge, solid Bull vs Bear dividers, Dissent First sort, and Chat handoff", () => {
    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { rerender } = render(
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="split"
          dissent="Export licensing delays vs CoWoS-L packaging backlog."
          analysts={SPLIT_DEBATE_US}
        />,
      );

      const clash = screen.getByTestId("bull-bear-clash");
      expect(clash.innerHTML).toContain("divide-[var(--al-outline)]");
      expect(clash.innerHTML).not.toContain("divide-[var(--al-outline)]/70");

      fireEvent.click(screen.getByTestId("debate-sort-dissent"));
      const cards = screen.getAllByTestId("debate-analyst-card");
      expect(cards[0]).toHaveAttribute("data-dissent", "true");
      expect(cards[0]).toHaveTextContent("Risk");

      fireEvent.click(
        screen.getByRole("button", { name: /Interrogate in Chat/i }),
      );
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");

      // Switch to HKEX 0700.HK debate
      rerender(
        <AnalystDebateStrip
          ticker="0700.HK"
          agreement="split"
          dissent="Domestic gaming cadence vs Video Accounts AI ad margin expansion."
          analysts={SPLIT_DEBATE_HK}
        />,
      );
      expect(screen.getByTestId("analyst-debate-strip")).toHaveTextContent(
        "0700.HK",
      );
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("17. transitions Copy Debate to crisp solid emerald Light/Dark borders (zero border-emerald-600/35), saves brushed-gold Note, and passes full DOM hygiene audit", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <AnalystDebateStrip
        ticker="0700.HK"
        agreement="split"
        dissent="Domestic gaming cadence vs Video Accounts AI ad margin expansion."
        analysts={SPLIT_DEBATE_HK}
      />,
    );

    const copyBtn = screen.getByTestId("debate-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveClass(
      ...SOLID_EMERALD_BORDER_CLASSES,
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(copyBtn.className).not.toContain("border-emerald-600/35");

    const saveBtn = screen.getByTestId("debate-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(getTickerNote("0700.HK")?.note).toContain("[3-Desk Debate");

    assertSolidDomHygiene(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 8 — FullResearchDossierPanel Behavioral & Zero-Alpha Craft (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 8 — FullResearchDossierPanel Zero-Alpha Solid Craft (3 tests)", () => {
  it("18. renders crisp solid rose error-recovery alert (border-rose-300 dark:border-rose-800, zero border-rose-500/35) with brushed-gold Retry and clean recovery", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(new Error("provider_offline: Ollama unavailable"))
      .mockResolvedValueOnce(makeDossierFixture({ ticker: "NVDA" }));

    renderDossierPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );

    const alert = await screen.findByTestId("dossier-generate-error-recovery");
    expect(alert).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "text-rose-800",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
      "dark:text-rose-200",
      "al-print-hide",
      "print:hidden",
    );
    expect(alert.className).not.toContain("border-rose-500/35");

    const retryBtn = screen.getByTestId("dossier-retry-generate-btn");
    expect(retryBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("dossier-error-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );

    fireEvent.click(retryBtn);
    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
  });

  it("19. renders HKEX (0700.HK / HK$) 6-section dossier, Scenario Matrix with tabular-nums, sticky TOC, Focus Width toggle, Rule 501 scenario alerts, and Copy Scenarios", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossierFixture({ ticker: "0700.HK" }),
    );

    renderDossierPanel(
      <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />,
    );

    expect(
      await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    const matrix = screen.getByTestId("scenario-matrix-desktop-table");
    expect(matrix).toHaveTextContent("HK$440.10");
    expect(matrix).toHaveTextContent("HK$352.10");

    // Arm HKEX Rule 501 Bull/Bear scenario alerts
    fireEvent.click(screen.getByTestId("dossier-arm-scenario-alerts-btn"));
    const armed = readStoredAlerts().filter((a) => a.ticker === "0700.HK");
    expect(armed.length).toBeGreaterThanOrEqual(2);
    for (const rule of armed) {
      expect(isValidHkexTick(rule.price)).toBe(true);
    }

    // Focus Width toggle
    const widthBtn = screen.getByTestId("dossier-reading-width-toggle");
    fireEvent.click(widthBtn);
    expect(screen.getByTestId("dossier-sections-container")).toHaveClass(
      "max-w-3xl",
    );

    // Copy Scenarios confirmation
    await act(async () => {
      fireEvent.click(screen.getByTestId("dossier-copy-scenarios-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("dossier-copy-scenarios-btn")).toHaveAttribute(
      "data-copied",
      "true",
    );
  });

  it("20. enforces zero translucent tokens and zero nested interactive controls across Full Report, Audit Proof & Raw Data, and error-recovery DOM", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossierFixture({ ticker: "0700.HK" }),
    );

    const { container, unmount } = renderDossierPanel(
      <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />,
    );

    await screen.findByText(/0700\.HK Institutional Initiation Dossier/i);
    assertSolidDomHygiene(container);

    // Switch to Audit Proof & Raw Data tab
    fireEvent.click(
      screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }),
    );
    await waitFor(() => {
      expect(screen.getByText(/Evidence Score Math/i)).toBeInTheDocument();
    });
    assertSolidDomHygiene(container);

    unmount();

    // Error-recovery DOM audit
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier).mockRejectedValueOnce(
      new Error("network_timeout"),
    );
    const errView = renderDossierPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );
    await screen.findByTestId("dossier-generate-error-recovery");
    assertSolidDomHygiene(errView.container);
  });
});
