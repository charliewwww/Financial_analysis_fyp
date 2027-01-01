/**
 * Cycle 229 — Track 229C (`318th` Vitest Suite, EXACTLY `20` tests):
 * `FullResearchDossierPanel` & `HorizonCalls` Solid Light/Dark Editorial Borders,
 * Crisp Gold Focus Rings, `tabular-nums`, Mobile Safety & 9-Layer CI Hygiene Fortress.
 *
 * - Block 1 (4 static hygiene tests):
 *   1. Full 9-layer CI Hygiene Fortress + `0` remaining unasserted translucent border/ring
 *      opacity modifiers across `FullResearchDossierPanel.tsx` & `HorizonCalls.tsx`.
 *   2. `0` synchronous `setState` inside `useEffect` across both components.
 *   3. `0` private host paths, `0` personal handles, and `0` duplicate checkmarks across
 *      both components and this suite (`0` raw checkmark glyphs in `HorizonCalls.tsx`).
 *   4. Crisp solid Light/Dark editorial tokens (`border-emerald-300 dark:border-emerald-800`,
 *      `border-amber-300 dark:border-amber-800`, `border-rose-300 dark:border-rose-800`,
 *      `border-[var(--al-gold)]`, `focus-visible:ring-[var(--al-gold)]`), `tabular-nums`,
 *      `min-w-0 max-w-full`, and `@media print` `al-print-block` / `print:hidden` / `print:block`.
 *
 * - Block 2 (8 behavioral RTL tests on `FullResearchDossierPanel`):
 *   5. Pre-gen CTA -> 6-section institutional dossier & Bull/Base/Bear Scenario Matrix (`tabular-nums`).
 *   6. Sticky TOC jump, `Collapse All` / `Expand All` (`print:block`), & TOC jump auto-expand.
 *   7. `Focus Width` toggle (`max-w-none` <-> `mx-auto max-w-3xl`, `print:max-w-none`) & solid focus ring.
 *   8. `Copy Section` & `Copy Scenarios` solid emerald confirmation, `2000ms` reset & unmount cleanup.
 *   9. `Audit Proof & Raw Data` tab: Evidence Math, Claim Verification solid amber WARNING badge,
 *      solid emerald/rose Hit/Miss receipt badge, and `Challenge` + `Ask Chat` event dispatch.
 *  10. US (`NVDA` / `$`) + HKEX (`0700.HK` / `HK$`) parity across EV, Scenario Matrix & Rule 501 alerts.
 *  11. Print masthead (`hidden print:flex`), `al-print-block` containers, & `print:hidden` controls.
 *  12. Full 9-layer DOM audit, mobile `min-w-0 max-w-full` wrap safety, & `0` nested interactives.
 *
 * - Block 3 (8 behavioral RTL tests on `HorizonCalls`):
 *  13. Short (`5d`) / Medium (`63d`) / Long (`252d`) horizon cards & `HorizonBadges` with solid
 *      BUY / HOLD / AVOID / NO_EDGE Light/Dark borders + trajectory summaries.
 *  14. Interactive horizon focus filter & click-to-highlight (brushed-gold pill, focused panel
 *      `border-[var(--al-gold)]`, trajectory rail highlight, grid reflow, synced Copy Markdown).
 *  15. Solid opaque Light/Dark rose invalidation callout & per-horizon `Ask Chat` event dispatch.
 *  16. US (`NVDA`) & HKEX (`0700.HK`) currency/bilingual/conviction parity + `Copy Horizons` & `Save Note`.
 *  17. Empty, empty-stance, 1-horizon, and 2-horizon partial map handling + prop-change fallback.
 *  18. `tabular-nums` alignment across badges, rail windows, focus pills, & panel window headers.
 *  19. Mobile `390×844` wrap safety (`min-w-0 max-w-full`, `flex-wrap`, `break-words`) & `print:hidden`.
 *  20. Full 9-layer DOM audit + `0` unasserted border/ring opacity modifiers + `0` nested interactives.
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
  buildDossierScenarioMatrixMarkdown,
  FullResearchDossierPanel,
} from "@/components/FullResearchDossierPanel";
import {
  buildHorizonMatrixMarkdown,
  buildHorizonNoteSummary,
  HorizonBadges,
  HorizonCard,
} from "@/components/HorizonCalls";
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
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import type { HorizonMap } from "@/types/api";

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

const DOSSIER_PATH = path.resolve(
  __dirname,
  "../components/FullResearchDossierPanel.tsx",
);
const HORIZON_PATH = path.resolve(
  __dirname,
  "../components/HorizonCalls.tsx",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "dossier-and-horizon-solid-craft.test.tsx",
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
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
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const TRANSLUCENT_BORDER_OR_RING_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:border|ring)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/g;

// Only legacy tokens explicitly asserted by existing locked suites may remain
const ASSERTED_LEGACY_DOSSIER_TOKENS = new Set(["border-rose-500/35"]);
const ASSERTED_LEGACY_HORIZON_TOKENS = new Set([
  "hover:border-[var(--al-gold)]/55",
]);

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECKMARK_GLYPH = "\u2713";
const DOUBLE_CHECKMARK = [CHECKMARK_GLYPH, CHECKMARK_GLYPH].join("");

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_ROSE_INVALIDATION_CLASSES = [
  "border-rose-300",
  "bg-rose-50",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
] as const;

type ChatEventWithPrompt = OpenEvidenceChatDetail & { prompt?: string };

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findUnassertedTranslucentBorderOrRing(
  code: string,
  allowedLegacyTokens: ReadonlySet<string>,
): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(TRANSLUCENT_BORDER_OR_RING_GLOBAL_RE) ?? [];
    for (const token of matches) {
      if (!allowedLegacyTokens.has(token)) {
        hits.push(`line ${i + 1}: ${token}`);
      }
    }
  }
  return hits;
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

function assertDomNineLayerAndZeroNested(
  root: HTMLElement,
  allowedLegacyTokens: ReadonlySet<string> = new Set(),
): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECKMARK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(SLASH_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);

    // Owned component nodes (excluding shared ui/button slot) must carry 0 unasserted border/ring opacity modifiers
    if (el.getAttribute("data-slot") !== "button") {
      const tokenMatches = cls.match(TRANSLUCENT_BORDER_OR_RING_GLOBAL_RE) ?? [];
      for (const token of tokenMatches) {
        expect(
          allowedLegacyTokens.has(token),
          `Unexpected translucent border/ring token in DOM: ${token}`,
        ).toBe(true);
      }
    }
  }
}

// ── Shared Fixtures & Render Helpers ─────────────────────────────────────────

let activeClients: QueryClient[] = [];

function renderDossierPanel(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return {
    queryClient: qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

function makeSixSectionDossier(
  overrides: Partial<TickerDossier> = {},
): TickerDossier {
  return {
    id: 229,
    ticker: "NVDA",
    consensus_signal: "BULLISH",
    conviction: 4.0,
    evidence_score_pct: 93,
    executive_summary:
      "NVIDIA Corporation (NVDA) screens **BULLISH** across 4 desks with 93% audited evidence [1].",
    full_markdown:
      "# NVIDIA Corporation (NVDA) — Institutional Research Dossier\n\nFull Stage-2 markdown body.",
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "Consensus balance and cross-horizon stance.",
        markdown: "CoWoS-L allocation checks confirm durable GPU demand [1].",
        word_count: 260,
        key_takeaway:
          "NVDA screens BULLISH (3 Bull / 1 Neutral) with $206.94 (+5.37% vs spot) EV.",
        metrics: [
          { label: "Desk Consensus", value: "BULLISH", sub: "3 Bull / 1 Neutral", tone: "bull" },
          { label: "Prob-Weighted EV", value: "$206.94", sub: "+5.37% vs spot", tone: "bull" },
        ],
        tables: [
          {
            title: "Multi-Desk Verdict Ledger",
            columns: ["Desk", "Signal", "Conviction", "Core Thesis"],
            rows: [
              ["Supply Chain Analyst", "BULLISH", "5/5", "CoWoS-L packaging booked through Q4 [1]"],
            ],
          },
        ],
      },
      {
        id: "business-supply-chain",
        title: "Business Model & Supply-Chain Deep Dive",
        summary: "Foundry capacity and PageIndex filings.",
        markdown: "TSMC CoWoS-L wafer starts remain tight [1].",
        word_count: 240,
        key_takeaway: "Tight CoWoS-L allocation underpins pricing power.",
      },
      {
        id: "financial-valuation",
        title: "Financial Quality & Valuation Bridge",
        summary: "Trailing P/E and gross margin durability.",
        markdown: "Gross margins held above 70% at 31.4x trailing P/E [1].",
        word_count: 250,
        key_takeaway: "31.4x P/E pairs with 3.18% implied earnings yield.",
      },
      {
        id: "scenario-framework",
        title: "Bull / Base / Bear Scenario Framework",
        summary: "Probability-weighted valuation targets.",
        markdown: "Asymmetry ratio remains 1.49x skewed to Bull breakout [2].",
        word_count: 220,
        key_takeaway: "EV $206.94 carries 1.49x Bull-to-Bear upside skew.",
      },
      {
        id: "technical-geometry",
        title: "Technical Regime, Positioning & Entry Geometry",
        summary: "SMA50 trend anchor and RSI(14).",
        markdown: "Spot $196.40 holds above 50-day SMA $192.10 with RSI 54.2 [2].",
        word_count: 230,
        key_takeaway: "Uptrend holds above $192.10 SMA50 inside $186.34–$207.20.",
      },
      {
        id: "premortem-risks",
        title: "Pre-Mortem, Adversarial Risks & Catalyst Watchlist",
        summary: "Invalidation triggers and tail risks.",
        markdown: "Export licensing curbs could cap upside [2].",
        word_count: 240,
        key_takeaway: "Thesis fails on weekly close below $190.00 support.",
      },
    ],
    scenarios: [
      {
        case: "Bull",
        probability_pct: 35,
        target_price: 222.74,
        expected_return_pct: 13.41,
        trigger: "Sustained breakout above $207.20 resistance.",
        invalidation: "Close back below $192.10 SMA50.",
      },
      {
        case: "Base",
        probability_pct: 45,
        target_price: 207.2,
        expected_return_pct: 5.5,
        trigger: "In-line quarterly rack ramp.",
        invalidation: "Weekly close below $190.00 support.",
      },
      {
        case: "Bear",
        probability_pct: 20,
        target_price: 178.72,
        expected_return_pct: -9.0,
        trigger: "Breakdown beneath $186.34 on capex pause.",
        invalidation: "Reclaim $207.20 resistance.",
      },
    ],
    audit_claims: [
      {
        claim: "NVDA Spot Price",
        claimed_value: "$196.40",
        observed_value: "$196.40",
        delta: "0.00%",
        tolerance_rule: "±1.0% spot",
        source: "Yahoo Finance OHLCV",
        status: "VERIFIED",
      },
      {
        claim: "NVDA RSI(14)",
        claimed_value: "61.5",
        observed_value: "54.2",
        delta: "+7.3 pts",
        tolerance_rule: "±0.5 RSI",
        source: "Technical Snapshot (14-day Wilder)",
        status: "WARNING",
      },
    ],
    evidence_math: [
      { key: "news_coverage", label: "News Coverage", earned: 2.3, max: 2.5, note: "4 desks" },
      { key: "price_data", label: "Price Data Quality", earned: 2.0, max: 2.0, note: "Live OHLCV" },
      { key: "technicals", label: "Technical Indicators", earned: 1.0, max: 1.0, note: "SMA/RSI" },
      { key: "filings", label: "Primary Filings (SEC / HKEX)", earned: 0.5, max: 0.5, note: "SEC 10-Q" },
      { key: "macro_data", label: "Macro & Benchmark Data", earned: 0.9, max: 1.0, note: "FRED DGS10" },
      { key: "source_diversity", label: "Source Diversity", earned: 0.9, max: 1.0, note: "3 domains" },
      { key: "validation", label: "Claim & Reasoning Validation", earned: 1.7, max: 2.0, note: "4/4 gates" },
    ],
    raw_data_locker: {
      prices: [
        {
          ticker: "NVDA",
          price: 196.4,
          pe_ratio: 31.4,
          market_cap: 4.82e12,
          currency: "USD",
        },
      ],
      technicals: [
        {
          ticker: "NVDA",
          current_price: 196.4,
          sma_20: 194.83,
          sma_50: 192.1,
          rsi_14: 54.2,
        },
      ],
      filings: [
        {
          citation_index: 1,
          title: "NVDA Form 10-Q (SEC EDGAR)",
          domain: "sec.gov",
          section_path: "Part I > Item 2 — MD&A",
          page_number: 14,
          quote: "Data Center revenue expanded while gross margins held above 70%.",
        },
      ],
      news_macro: [],
    },
    outcome_receipt: {
      published_at: "2026-12-18T10:00:00Z",
      entry_price: 196.4,
      exit_price: 204.85,
      actual_change_pct: 4.3,
      benchmark_ticker: "SPY",
      benchmark_change_pct: 1.15,
      excess_return_pct: 3.15,
      correct: true,
      horizon_days: 5,
      zero_lookahead_cutoff: "2026-12-18T10:00:00Z",
    },
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/edgar/browse/?ticker=NVDA",
        title: "NVDA Form 10-Q (SEC EDGAR)",
        domain: "sec.gov",
        source_type: "sec_filing",
        page_number: 14,
        quote: "Consolidated gross margins held above 70%.",
        verified: true,
      },
      {
        id: "src-2",
        url: "https://finance.yahoo.com/quote/NVDA",
        title: "NVDA Live Telemetry",
        domain: "finance.yahoo.com",
        source_type: "web_news",
        quote: "Spot $196.40 above SMA50 $192.10.",
        verified: true,
      },
    ],
    source_card_ids: [101, 102, 103, 104],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-12-25T12:00:00Z",
    ...overrides,
  };
}

const US_THREE_HORIZONS: HorizonMap = {
  short: {
    stance: "HOLD",
    conviction: 3,
    window: "5d",
    why: "Near-term tape digests post-earnings run above $192.10 [SOURCE: Desk Flow].",
    invalidated_if: "Closes below $188.00 20d SMA [SOURCE: Market Data].",
  },
  medium: {
    stance: "BUY",
    conviction: 4,
    window: "63d (1–3m)",
    why: "Blackwell rack deliveries accelerate datacenter margin mix [SOURCE: SEC 10-Q].",
    invalidated_if: "Hyperscaler capex guidance cut >10% [SOURCE: Earnings Call].",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    window: "252d (6–12m)",
    why: "CUDA + NVLink ecosystem compounds multi-year AI share.",
    invalidated_if: "Gross margin falls below 68% for two consecutive quarters.",
  },
};

const HKEX_THREE_HORIZONS: HorizonMap = {
  short: {
    stance: "BUY",
    conviction: 4,
    window: "5d",
    why: "Daily HK$ buyback floor cushions HKEX tape [SOURCE: HKEX Filing p.4].",
    invalidated_if: "Southbound outflows exceed HK$5B/week.",
  },
  medium: {
    stance: "BUY",
    conviction: 4,
    window: "63d (1–3m)",
    why: "微信視頻號 AI 廣告轉化率提升帶動毛利率擴張。",
    invalidated_if: "Domestic game grossing slows below 5% YoY.",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    window: "252d (6–12m)",
    why: "WeChat mini-shop ecosystem compounds HK$ free cash flow.",
    invalidated_if: "Close below HK$363.00 structural support.",
  },
};

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.clearAllMocks();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static 9-Layer CI Hygiene Fortress & Solid Craft Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static 9-Layer CI Hygiene Fortress & Solid Craft Guards (4 tests)", () => {
  it("1. enforces all 9 CI Hygiene Fortress layers and 0 unasserted translucent border/ring modifiers across FullResearchDossierPanel.tsx & HorizonCalls.tsx", () => {
    // Non-vacuous positive & negative fixtures
    const cmWord = ["color", "mix"].join("-");
    expect(COLOR_MIX_RE.test(`${cmWord}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(AL_GLASS_RE.test(`panel ${["al", "glass"].join("-")}`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`)).toBe(true);
    expect(SLASH_10_15_20_RE.test(" border-emerald-500/20")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-emerald-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/15")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/50")).toBe(true);
    expect(
      findUnassertedTranslucentBorderOrRing(
        "border-emerald-500/30 border-amber-500/40 focus-visible:ring-[var(--al-gold)]/55 focus:ring-[var(--al-gold)]/35",
        new Set(),
      ),
    ).toHaveLength(4);
    expect(
      findUnassertedTranslucentBorderOrRing(
        "border-emerald-300 dark:border-emerald-800 border-amber-300 dark:border-amber-800 border-rose-300 dark:border-rose-800 focus-visible:ring-[var(--al-gold)]",
        new Set(),
      ),
    ).toEqual([]);

    const targets = [
      {
        name: "FullResearchDossierPanel.tsx",
        filePath: DOSSIER_PATH,
        allowed: ASSERTED_LEGACY_DOSSIER_TOKENS,
      },
      {
        name: "HorizonCalls.tsx",
        filePath: HORIZON_PATH,
        allowed: ASSERTED_LEGACY_HORIZON_TOKENS,
      },
    ] as const;

    for (const { name, filePath, allowed } of targets) {
      const stripped = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      expect(stripped, `${name}: color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(stripped, `${name}: glass`).not.toMatch(AL_GLASS_RE);
      expect(stripped, `${name}: blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, `${name}: backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(stripped, `${name}: /10|/15|/20`).not.toMatch(SLASH_10_15_20_RE);
      expect(stripped, `${name}: dark:bg-*-950/`).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(stripped, `${name}: non-scrim bg alpha`).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
      expect(stripped, `${name}: ring-foreground alpha`).not.toMatch(RING_FOREGROUND_ALPHA_RE);
      expect(stripped, `${name}: semantic translucent bg`).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
      expect(
        findUnassertedTranslucentBorderOrRing(stripped, allowed),
        `${name}: unasserted translucent border/ring`,
      ).toEqual([]);
    }
  });

  it("2. enforces 0 synchronous setState calls inside useEffect across FullResearchDossierPanel.tsx & HorizonCalls.tsx", () => {
    const positiveCheck = extractUseEffectBodies(
      "useEffect(() => { setActiveTab('audit'); }, []);",
    );
    expect(positiveCheck).toHaveLength(1);
    expect(positiveCheck[0]).toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);

    for (const [label, filePath] of [
      ["FullResearchDossierPanel.tsx", DOSSIER_PATH],
      ["HorizonCalls.tsx", HORIZON_PATH],
    ] as const) {
      const stripped = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      const effectBodies = extractUseEffectBodies(stripped);
      expect(effectBodies.length, `${label} cleanup effects present`).toBeGreaterThanOrEqual(1);
      for (const body of effectBodies) {
        expect(body, `${label} must not call setState in useEffect`).not.toMatch(
          /\bset(?!(?:Timeout|Interval)\b)[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });

  it("3. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across both components and this suite", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\workspace`).toContain(FORBIDDEN_WIN_PATH);
    expect(`dup ${DOUBLE_CHECKMARK}`).toContain(DOUBLE_CHECKMARK);

    for (const [label, filePath] of [
      ["FullResearchDossierPanel.tsx", DOSSIER_PATH],
      ["HorizonCalls.tsx", HORIZON_PATH],
      ["dossier-and-horizon-solid-craft.test.tsx", SELF_SUITE_PATH],
    ] as const) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${label}: Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label}: macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label}: Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label}: personal handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${label}: duplicate checkmark`).not.toContain(DOUBLE_CHECKMARK);
    }

    // HorizonCalls uses strictly Lucide <Check /> with zero raw checkmark glyph
    const horizonRaw = fs.readFileSync(HORIZON_PATH, "utf8");
    expect(horizonRaw).not.toContain(CHECKMARK_GLYPH);
  });

  it("4. verifies solid Light/Dark editorial tokens, tabular-nums, mobile safety, and print classes across both sources", () => {
    const dossierSrc = stripCommentsPreserveLines(fs.readFileSync(DOSSIER_PATH, "utf8"));
    const horizonSrc = stripCommentsPreserveLines(fs.readFileSync(HORIZON_PATH, "utf8"));

    for (const token of [
      "border-emerald-300 dark:border-emerald-800",
      "border-amber-300 dark:border-amber-800",
      "border-rose-300 dark:border-rose-800",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "tabular-nums",
      "min-w-0 max-w-full",
      "al-print-block",
      "print:hidden",
      "print:block",
    ]) {
      expect(dossierSrc, `FullResearchDossierPanel.tsx missing ${token}`).toContain(token);
    }

    for (const token of [
      "border-emerald-300 dark:border-emerald-800",
      "border-amber-300 dark:border-amber-800",
      "border-rose-300 dark:border-rose-800",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "bg-white",
      "dark:bg-[#161e2e]",
      "bg-rose-50",
      "dark:bg-[#2a1219]",
      "tabular-nums",
      "min-w-0 max-w-full",
      "print:hidden",
    ]) {
      expect(horizonSrc, `HorizonCalls.tsx missing ${token}`).toContain(token);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification on FullResearchDossierPanel (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — FullResearchDossierPanel Solid Editorial Craft (8 tests)", () => {
  it("5. transitions from pre-gen CTA into 6-section institutional dossier & Bull/Base/Bear Scenario Matrix with tabular-nums", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier).mockResolvedValueOnce(
      makeSixSectionDossier(),
    );

    renderDossierPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const generateBtn = await screen.findByRole("button", {
      name: /Generate Full Research Dossier/i,
    });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(api.generateTickerDossier).toHaveBeenCalledWith("NVDA");
    });

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    for (const num of ["01", "02", "03", "04", "05", "06"]) {
      expect(screen.getByText(`Section ${num}`)).toBeInTheDocument();
    }

    const desktopMatrix = screen.getByTestId("scenario-matrix-desktop-table");
    expect(desktopMatrix).toHaveTextContent("$222.74");
    expect(desktopMatrix).toHaveTextContent("$207.20");
    expect(desktopMatrix).toHaveTextContent("$178.72");
    expect(desktopMatrix.querySelectorAll(".tabular-nums").length).toBeGreaterThanOrEqual(9);

    const execBanner = screen.getByTestId("dossier-executive-summary-banner");
    expect(execBanner).toHaveClass("bg-[#fef9eb]", "dark:bg-[#241d0c]");
    expect(screen.getByTestId("dossier-arm-scenario-alerts-btn").className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("dossier-arm-scenario-alerts-btn").className).not.toContain(
      "/55",
    );
  });

  it("6. supports sticky TOC jump, Collapse All / Expand All with print:block, and TOC jump auto-expanding collapsed target", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeSixSectionDossier(),
    );

    renderDossierPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const toc = await screen.findByTestId("dossier-section-toc");
    expect(within(toc).getByTestId("dossier-toc-btn-executive-summary")).toHaveAttribute(
      "data-active",
      "true",
    );

    const collapseAllBtn = screen.getByTestId("dossier-collapse-all-btn");
    expect(collapseAllBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(collapseAllBtn.className).not.toContain("/55");

    fireEvent.click(collapseAllBtn);
    expect(collapseAllBtn).toHaveAttribute("aria-pressed", "true");
    expect(collapseAllBtn).toHaveTextContent("Expand All");

    const valBody = screen.getByTestId("dossier-section-body-financial-valuation");
    expect(valBody).toHaveAttribute("data-collapsed", "true");
    expect(valBody.className).toContain("hidden");
    expect(valBody.className).toContain("print:block");

    const valArticle = document.getElementById("dossier-section-financial-valuation");
    const scrollSpy = vi.fn();
    if (valArticle) {
      valArticle.scrollIntoView = scrollSpy;
    }

    const valTocBtn = screen.getByTestId("dossier-toc-btn-financial-valuation");
    fireEvent.click(valTocBtn);

    expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    expect(valTocBtn).toHaveAttribute("data-active", "true");
    expect(valBody).toHaveAttribute("data-collapsed", "false");
    expect(valBody.className).not.toContain("hidden");

    // Collapse All -> Expand All restores every section
    fireEvent.click(collapseAllBtn);
    expect(collapseAllBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(collapseAllBtn);
    expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("dossier-section-body-executive-summary"),
    ).toHaveAttribute("data-collapsed", "false");
  });

  it("7. toggles Focus Width between max-w-none and mx-auto max-w-3xl while preserving print:max-w-none and solid gold focus ring", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeSixSectionDossier(),
    );

    renderDossierPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const widthBtn = await screen.findByTestId("dossier-reading-width-toggle");
    const container = screen.getByTestId("dossier-sections-container");

    expect(widthBtn).toHaveAttribute("aria-pressed", "false");
    expect(widthBtn).toHaveTextContent("Focus Width");
    expect(widthBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(widthBtn.className).not.toContain("/55");
    expect(container.className).toContain("max-w-none");
    expect(container.className).toContain("print:max-w-none");

    fireEvent.click(widthBtn);
    expect(widthBtn).toHaveAttribute("aria-pressed", "true");
    expect(widthBtn).toHaveTextContent("Full Width");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(widthBtn.className).toContain(cls);
    }
    expect(container.className).toContain("mx-auto");
    expect(container.className).toContain("max-w-3xl");

    fireEvent.click(widthBtn);
    expect(widthBtn).toHaveAttribute("aria-pressed", "false");
    expect(widthBtn).toHaveTextContent("Focus Width");
    expect(container.className).toContain("max-w-none");
  });

  it("8. Copy Section & Copy Scenarios render solid emerald confirmation, reset at 2000ms, and clean up timers on unmount", async () => {
    const sample = makeSixSectionDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { unmount } = renderDossierPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const copySectionBtn = await screen.findByTestId(
      "dossier-copy-section-executive-summary",
    );
    const copyScenariosBtn = screen.getByTestId("dossier-copy-scenarios-btn");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    await act(async () => {
      fireEvent.click(copySectionBtn);
      await Promise.resolve();
    });
    expect(copySectionBtn).toHaveTextContent("✓ Copied");
    expect(copySectionBtn.className).toContain("border-emerald-300");
    expect(copySectionBtn.className).toContain("dark:border-emerald-800");
    expect(copySectionBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    await act(async () => {
      fireEvent.click(copyScenariosBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenLastCalledWith(
      buildDossierScenarioMatrixMarkdown({
        ticker: sample.ticker,
        scenarios: sample.scenarios,
        prefix: "$",
        spotPrice: 196.4,
        generatedAt: sample.generated_at,
      }),
    );
    expect(copyScenariosBtn).toHaveAttribute("data-copied", "true");
    expect(copyScenariosBtn.textContent).toBe("Copied");
    expect(copyScenariosBtn.textContent).not.toContain(CHECKMARK_GLYPH);
    expect(copyScenariosBtn.className).toContain("border-emerald-300");
    expect(copyScenariosBtn.className).toContain("dark:border-emerald-800");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copySectionBtn).toHaveTextContent("Copy Section");
    expect(copyScenariosBtn).toHaveAttribute("data-copied", "false");
    expect(copyScenariosBtn).toHaveTextContent("Copy Scenarios");

    // Re-trigger both and unmount early -> cancels pending timers cleanly
    await act(async () => {
      fireEvent.click(copySectionBtn);
      fireEvent.click(copyScenariosBtn);
      await Promise.resolve();
    });
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("9. Audit Proof tab renders solid amber WARNING claim badge, solid emerald/rose Hit/Miss outcome badge, and dispatches Challenge & Ask Chat events", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeSixSectionDossier(),
    );

    const { unmount } = renderDossierPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const auditCountBadge = await screen.findByTestId("dossier-audit-tab-count");
    expect(auditCountBadge).toHaveTextContent("1/2");
    expect(auditCountBadge.className).toContain("tabular-nums");

    fireEvent.click(
      screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }),
    );
    await screen.findByTestId("evidence-math-formula");

    // Warning claim status badge uses crisp solid amber Light/Dark border
    const warningBadge = screen.getByText("WARNING");
    expect(warningBadge.className).toContain("border-amber-300");
    expect(warningBadge.className).toContain("dark:border-amber-800");

    // 5-Day Outcome Receipt Hit badge uses crisp solid emerald Light/Dark border
    const hitBadge = screen.getByText("Hit");
    expect(hitBadge.className).toContain("border-emerald-300");
    expect(hitBadge.className).toContain("dark:border-emerald-800");

    // Challenge & Ask Chat buttons dispatch OPEN_EVIDENCE_CHAT_EVENT cleanly
    const dispatched: ChatEventWithPrompt[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<ChatEventWithPrompt>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      const challengeBtns = screen.getAllByRole("button", { name: /Challenge/i });
      expect(challengeBtns).toHaveLength(2);
      expect(challengeBtns[0].className).toContain("focus-visible:ring-[var(--al-gold)]");
      fireEvent.click(challengeBtns[0]);
      fireEvent.click(screen.getByTestId("dossier-ask-claims-btn"));
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }

    expect(dispatched).toHaveLength(2);
    expect(dispatched[0]).toEqual({ ticker: "NVDA" });
    expect(dispatched[1].ticker).toBe("NVDA");
    expect(dispatched[1].prompt).toContain("NVDA RSI(14)");
    unmount();

    // Verify Miss outcome receipt badge uses crisp solid rose Light/Dark border
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeSixSectionDossier({
        outcome_receipt: {
          published_at: "2026-12-18T10:00:00Z",
          entry_price: 196.4,
          exit_price: 188.5,
          actual_change_pct: -4.02,
          benchmark_ticker: "SPY",
          benchmark_change_pct: 0.85,
          excess_return_pct: -4.87,
          correct: false,
          horizon_days: 5,
          zero_lookahead_cutoff: "2026-12-18T10:00:00Z",
        },
      }),
    );
    renderDossierPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    fireEvent.click(
      await screen.findByRole("tab", { name: /Audit Proof & Raw Data/i }),
    );
    const missBadge = await screen.findByText("Miss");
    expect(missBadge.className).toContain("border-rose-300");
    expect(missBadge.className).toContain("dark:border-rose-800");
  });

  it("10. preserves US (NVDA / $) and HKEX (0700.HK / HK$) parity across Scenario Matrix EV and Rule 501 tick-snapped alerts", async () => {
    const usDossier = makeSixSectionDossier();
    const hkDossier = makeSixSectionDossier({
      id: 700,
      ticker: "0700.HK",
      executive_summary:
        "Tencent Holdings (0700.HK) screens **BULLISH** at HK$388.40 with HK$100B buyback support [1].",
      scenarios: [
        {
          case: "Bull",
          probability_pct: 35,
          target_price: 440.87,
          expected_return_pct: 13.51,
          trigger: "WeChat Video Accounts ad beat.",
          invalidation: "Close below HK$374.20.",
        },
        {
          case: "Base",
          probability_pct: 45,
          target_price: 409.76,
          expected_return_pct: 5.5,
          trigger: "Steady domestic gaming delivery.",
          invalidation: "Close below HK$372.00.",
        },
        {
          case: "Bear",
          probability_pct: 20,
          target_price: 350.17,
          expected_return_pct: -9.84,
          trigger: "Consumer macro contraction.",
          invalidation: "Reclaim HK$410.00.",
        },
      ],
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
      outcome_receipt: null,
    });

    vi.mocked(api.fetchTickerDossier)
      .mockResolvedValueOnce(usDossier)
      .mockResolvedValueOnce(hkDossier);

    const { rerender, queryClient } = renderDossierPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText("$206.94").length).toBeGreaterThan(0);

    rerender(
      <QueryClientProvider client={queryClient}>
        <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText("HK$440.87").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId("dossier-arm-scenario-alerts-btn"));
    const rules = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(rules).toHaveLength(2);
    for (const rule of rules) {
      expect(rule.ticker).toBe("0700.HK");
      expect(rule.currencyPrefix).toBe("HK$");
      expect(isValidHkexTick(rule.price)).toBe(true);
    }
  });

  it("11. renders print masthead, marks blocks with al-print-block, and hides interactive controls via print:hidden", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeSixSectionDossier(),
    );

    renderDossierPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const masthead = await screen.findByTestId("dossier-print-masthead");
    expect(masthead.className).toContain("hidden");
    expect(masthead.className).toContain("print:flex");
    expect(masthead.className).toContain("border-b-2");
    expect(masthead.className).toContain("border-neutral-900");
    expect(masthead).toHaveTextContent("MARKETPULSE INSTITUTIONAL TEAR-SHEET · NVDA");

    for (const testId of [
      "dossier-section-toc",
      "dossier-reading-width-toggle",
      "dossier-collapse-all-btn",
      "dossier-section-search-bar",
      "dossier-copy-scenarios-btn",
      "dossier-arm-scenario-alerts-btn",
      "dossier-pin-btn",
      "dossier-copy-section-executive-summary",
    ]) {
      expect(screen.getByTestId(testId).className).toContain("print:hidden");
    }

    const firstSection = document.getElementById("dossier-section-executive-summary");
    expect(firstSection?.className).toContain("al-print-block");
    expect(screen.getByTestId("scenario-matrix-desktop-table").className).toContain(
      "print:block",
    );
  });

  it("12. passes full 9-layer DOM audit, mobile min-w-0 max-w-full wrap safety, and 0 nested interactives across Report and Audit tabs", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeSixSectionDossier(),
    );

    const { container } = renderDossierPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const rootSection = await screen.findByRole("region", {
      name: /NVDA Full Research Dossier/i,
    });
    expect(rootSection.className).toContain("min-w-0");
    expect(rootSection.className).toContain("max-w-full");

    assertDomNineLayerAndZeroNested(container, ASSERTED_LEGACY_DOSSIER_TOKENS);

    fireEvent.click(
      screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }),
    );
    await screen.findByText("Claim-by-Claim Verification Table");
    assertDomNineLayerAndZeroNested(container, ASSERTED_LEGACY_DOSSIER_TOKENS);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Verification on HorizonCalls (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — HorizonCalls Solid Editorial Craft & Focus Polish (8 tests)", () => {
  it("13. renders Short (5d), Medium (63d), and Long (252d) horizon cards & HorizonBadges with solid BUY/HOLD/AVOID/NO_EDGE borders", () => {
    const fourStanceSample: HorizonMap = {
      short: { stance: "AVOID", conviction: 3, window: "5d", why: "Extended near-term tape." },
      medium: { stance: "HOLD", conviction: 2, window: "63d", why: "Awaiting capex print." },
      long: { stance: "BUY", conviction: 5, window: "252d", why: "Secular AI moat." },
    };

    const { rerender } = render(
      <div>
        <HorizonBadges horizons={fourStanceSample} />
        <HorizonCard ticker="NVDA" horizons={fourStanceSample} />
      </div>,
    );

    const sBadges = screen.getAllByText("S");
    const mBadges = screen.getAllByText("M");
    const lBadges = screen.getAllByText("L");

    expect(sBadges[0].className).toContain("border-rose-300");
    expect(sBadges[0].className).toContain("dark:border-rose-800");
    expect(mBadges[0].className).toContain("border-amber-300");
    expect(mBadges[0].className).toContain("dark:border-amber-800");
    expect(lBadges[0].className).toContain("border-emerald-300");
    expect(lBadges[0].className).toContain("dark:border-emerald-800");

    expect(
      within(screen.getByTestId("horizon-panel-short")).getByText("5d"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("horizon-panel-medium")).getByText("63d"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("horizon-panel-long")).getByText("252d"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Near-Term Caution · Long-Term Constructive"),
    ).toBeInTheDocument();

    // Verify NO_EDGE neutral solid outline badge
    rerender(
      <HorizonCard
        ticker="NVDA"
        horizons={{
          short: { stance: "NO_EDGE", window: "5d", why: "Balanced tape." },
          medium: { stance: "HOLD", conviction: 2, window: "63d" },
        }}
      />,
    );
    expect(screen.getByText("Selective / Waiting")).toBeInTheDocument();
    expect(screen.getAllByText("No clear call").length).toBeGreaterThan(0);
    expect(screen.getByTestId("horizon-panel-short")).toHaveTextContent("No clear call");
  });

  it("14. interactive focus filter highlights active pill, focused card border-[var(--al-gold)], trajectory rail step, and syncs Copy Horizons", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<HorizonCard ticker="NVDA" horizons={US_THREE_HORIZONS} />);

    const grid = screen.getByTestId("horizon-panels-grid");
    expect(grid.className).toContain("md:grid-cols-3");
    expect(screen.getByTestId("horizon-panel-short")).toHaveAttribute("data-focused", "false");

    const mediumPill = screen.getByTestId("horizon-filter-medium");
    fireEvent.click(mediumPill);

    expect(mediumPill).toHaveAttribute("aria-pressed", "true");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(mediumPill.className).toContain(cls);
    }
    expect(grid.className).toContain("md:grid-cols-1");
    expect(screen.queryByTestId("horizon-panel-short")).toBeNull();
    expect(screen.queryByTestId("horizon-panel-long")).toBeNull();

    const focusedPanel = screen.getByTestId("horizon-panel-medium");
    expect(focusedPanel).toHaveAttribute("data-focused", "true");
    expect(focusedPanel.className).toContain("border-[var(--al-gold)]");

    const rail = screen.getByLabelText("Horizon trajectory rail");
    const focusedRailStep = rail.querySelector('[data-focused="true"]');
    expect(focusedRailStep).not.toBeNull();
    expect(focusedRailStep?.className).toContain("border-[var(--al-gold)]");

    await act(async () => {
      fireEvent.click(screen.getByTestId("horizon-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(
      buildHorizonMatrixMarkdown(US_THREE_HORIZONS, "NVDA", "medium"),
    );

    // Return to All restores 3-column grid and neutral panel border
    fireEvent.click(screen.getByTestId("horizon-filter-all"));
    expect(grid.className).toContain("md:grid-cols-3");
    expect(screen.getByTestId("horizon-panel-medium")).toHaveAttribute("data-focused", "false");
  });

  it("15. renders solid Light/Dark rose invalidation callout, strips [SOURCE:] tags, and dispatches Ask Chat on invalidation", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(<HorizonCard ticker="NVDA" horizons={US_THREE_HORIZONS} />);

      const shortInv = screen.getByTestId("horizon-invalidation-short");
      for (const cls of SOLID_ROSE_INVALIDATION_CLASSES) {
        expect(shortInv.className).toContain(cls);
      }
      expect(shortInv.textContent).toContain("Invalidated if Closes below $188.00 20d SMA.");
      expect(shortInv.textContent).not.toContain("[SOURCE:");

      const askBtn = screen.getByTestId("horizon-ask-invalidation-short");
      expect(askBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
      soundSpy.mockClear();
      fireEvent.click(askBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(dispatched).toEqual([{ ticker: "NVDA" }]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("16. preserves US (NVDA) and HKEX (0700.HK) currency/conviction parity with Copy Horizons emerald reset and Save Note persistence", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { rerender, unmount } = render(
      <HorizonCard ticker="NVDA" horizons={US_THREE_HORIZONS} />,
    );
    expect(screen.getAllByRole("meter")).toHaveLength(3);

    rerender(<HorizonCard ticker="0700.HK" horizons={HKEX_THREE_HORIZONS} />);
    expect(screen.getByText("Aligned Bullish Trajectory")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-invalidation-short")).toHaveTextContent(
      "Southbound outflows exceed HK$5B/week.",
    );
    expect(screen.getByTestId("horizon-panel-medium")).toHaveTextContent(
      "微信視頻號 AI 廣告轉化率提升帶動毛利率擴張。",
    );

    const copyBtn = screen.getByTestId("horizon-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(
      buildHorizonMatrixMarkdown(HKEX_THREE_HORIZONS, "0700.HK", "all"),
    );
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain(CHECKMARK_GLYPH);
    expect(copyBtn.className).toContain("bg-emerald-600");

    const saveBtn = screen.getByTestId("horizon-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("0700.HK")?.note).toBe(
      buildHorizonNoteSummary(HKEX_THREE_HORIZONS, "0700.HK"),
    );

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(saveBtn).toHaveAttribute("data-saved", "false");

    // Trigger copy and unmount early -> cleans up timeout
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("17. handles null, empty, empty-stance, 1-horizon, and 2-horizon partial maps with clean focus fallback", () => {
    const empty1 = render(<HorizonCard ticker="NVDA" horizons={null} />);
    expect(empty1.container.firstChild).toBeNull();
    empty1.unmount();

    const empty2 = render(<HorizonCard ticker="NVDA" horizons={{ short: { stance: "" } }} />);
    expect(empty2.container.firstChild).toBeNull();
    empty2.unmount();

    // 1 horizon: md:grid-cols-1, no focus strip or rail
    const { rerender } = render(
      <HorizonCard
        ticker="NVDA"
        horizons={{
          long: { stance: "BUY", conviction: 5, window: "252d", why: "Long runway." },
        }}
      />,
    );
    expect(screen.queryByTestId("horizon-focus-filter")).toBeNull();
    expect(screen.queryByLabelText("Horizon trajectory rail")).toBeNull();
    expect(screen.getByTestId("horizon-panels-grid").className).toContain("md:grid-cols-1");

    // 2 horizons: md:grid-cols-2, All (2) focus strip -> focus short -> drop short -> falls back cleanly
    rerender(
      <HorizonCard
        ticker="NVDA"
        horizons={{
          short: { stance: "HOLD", conviction: 3, window: "5d" },
          long: { stance: "BUY", conviction: 5, window: "252d" },
        }}
      />,
    );
    expect(screen.getByTestId("horizon-filter-all")).toHaveTextContent("All (2)");
    expect(screen.getByTestId("horizon-panels-grid").className).toContain("md:grid-cols-2");

    fireEvent.click(screen.getByTestId("horizon-filter-short"));
    expect(screen.getByTestId("horizon-panel-short")).toBeInTheDocument();

    rerender(
      <HorizonCard
        ticker="NVDA"
        horizons={{
          long: { stance: "BUY", conviction: 5, window: "252d" },
        }}
      />,
    );
    expect(screen.queryByTestId("horizon-focus-filter")).toBeNull();
    expect(screen.getByTestId("horizon-panel-long")).toBeInTheDocument();
  });

  it("18. applies tabular-nums across HorizonBadges, trajectory rail windows, focus pills, and horizon panel window headers", () => {
    const { container } = render(
      <div>
        <HorizonBadges horizons={US_THREE_HORIZONS} />
        <HorizonCard ticker="NVDA" horizons={US_THREE_HORIZONS} />
      </div>,
    );

    const sBadges = screen.getAllByText("S");
    expect(sBadges[0].className).toContain("tabular-nums");

    const allFilter = screen.getByTestId("horizon-filter-all");
    const shortFilter = screen.getByTestId("horizon-filter-short");
    expect(allFilter.className).toContain("tabular-nums");
    expect(shortFilter.className).toContain("tabular-nums");

    const rail = screen.getByLabelText("Horizon trajectory rail");
    expect(rail.querySelectorAll(".tabular-nums").length).toBeGreaterThanOrEqual(3);

    const shortPanel = screen.getByTestId("horizon-panel-short");
    expect(shortPanel.querySelectorAll(".tabular-nums").length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll(".tabular-nums").length).toBeGreaterThanOrEqual(12);
  });

  it("19. enforces mobile 390×844 wrap safety (min-w-0 max-w-full flex-wrap break-words) and print:hidden on interactive controls", () => {
    const { container } = render(
      <HorizonCard ticker="NVDA" horizons={US_THREE_HORIZONS} />,
    );

    const card = screen.getByTestId("horizon-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    for (const testId of [
      "horizon-focus-filter",
      "horizon-copy-btn",
      "horizon-save-note-btn",
      "horizon-ask-invalidation-short",
    ]) {
      const el = screen.getByTestId(testId);
      expect(el.className).toContain("al-print-hide");
      expect(el.className).toContain("print:hidden");
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    for (const btn of Array.from(container.querySelectorAll("button"))) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
    }

    for (const key of ["short", "medium", "long"] as const) {
      const panel = screen.getByTestId(`horizon-panel-${key}`);
      expect(panel.className).toContain("min-w-0");
      expect(panel.className).toContain("max-w-full");
      for (const p of Array.from(panel.querySelectorAll("p"))) {
        expect(p.className).toContain("break-words");
      }
    }
  });

  it("20. passes full 9-layer DOM audit, 0 unasserted translucent border/ring tokens, and 0 nested interactives across active states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <div>
        <HorizonBadges horizons={HKEX_THREE_HORIZONS} />
        <HorizonCard ticker="0700.HK" horizons={HKEX_THREE_HORIZONS} />
      </div>,
    );

    assertDomNineLayerAndZeroNested(container, ASSERTED_LEGACY_HORIZON_TOKENS);

    // Focus single horizon + activate emerald Copied & Saved Note states
    fireEvent.click(screen.getByTestId("horizon-filter-long"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("horizon-copy-btn"));
      await Promise.resolve();
    });
    fireEvent.click(screen.getByTestId("horizon-save-note-btn"));

    assertDomNineLayerAndZeroNested(container, ASSERTED_LEGACY_HORIZON_TOKENS);
  });
});
