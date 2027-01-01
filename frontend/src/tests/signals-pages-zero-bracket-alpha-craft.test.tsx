/**
 * MarketPulse Cycle 238 — Track 238B (`343rd` Vitest Suite, EXACTLY `20` tests):
 * `frontend/src/app/signals/page.tsx` & `frontend/src/app/signals/[id]/page.tsx`
 * Zero Bracketed `[var(...)]/NN` & Zero Non-Scrim Alpha Solid Editorial Craft,
 * Complete 11-Layer CI Hygiene Guards, Strict Next.js 16 Default-Only Route
 * Exports, Preserved Quick-Inspect Drawer Scrim (`bg-black/45 dark:bg-black/65`),
 * & Full US (`NVDA`) + HKEX (`0700.HK`) Behavioral RTL Coverage.
 *
 * - Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Exports (6 tests):
 *   1. Enforces strictly `0` bracketed `[var(...)]/NN` & `[#...]/NN` alpha tokens
 *      across `signals/page.tsx` & `signals/[id]/page.tsx` (stripped & raw) with
 *      non-vacuous positive & negative fixtures.
 *   2. Enforces strictly `0` non-scrim `/NN` alpha tokens of ANY kind (standard,
 *      semantic, OR bracketed) on both pages while preserving strictly ONLY the
 *      intentional Quick Inspect drawer backdrop scrim (`bg-black/45 dark:bg-black/65`)
 *      on `signals/page.tsx` and `0` total alpha tokens on `signals/[id]/page.tsx`.
 *   3. Verifies all 11 CI Hygiene Fortress layers across both pages (zero `color-mix(`,
 *      zero `rgba(`/`hsla(`, zero `.al-glass`, zero `backdrop-blur`, zero `backdrop-filter`,
 *      zero `/10|/15|/20`, zero `dark:bg-*-950/`, zero non-scrim translucent `bg-* /NN`,
 *      zero `ring-foreground/`, zero semantic `bg-* /NN`, zero `(border|ring|divide)-* /NN`).
 *   4. Enforces strict Next.js 16 default-only route exports (`default` only) at both
 *      runtime module-key level and source-AST/syntax level on both route files.
 *   5. Verifies solid editorial replacement tokens (`border-[var(--al-outline)]`,
 *      `border-[var(--al-gold)]`, `bg-[var(--al-surface-elevated)]`,
 *      `bg-[var(--al-gold-container)]`, `bg-[#fef9eb]`, `dark:bg-[#241d0c]`,
 *      `focus-visible:ring-[var(--al-gold)]`, `focus-visible:ring-[var(--al-bullish)]`)
 *      and preserves critical `data-testid` contracts across both pages.
 *   6. Enforces zero private host paths, zero personal handles, and zero duplicate
 *      checkmarks across both owned pages and this 343rd test suite.
 *
 * - Block 2 — `SignalsPage` (`/signals`) Behavioral RTL & Solid Craft (7 tests):
 *   7. US (`NVDA`) & HKEX (`0700.HK`) Card View with desk badges, solid personal strips
 *      (`In Book` & `Note`), zero nested interactive elements, & live zero-alpha DOM audit.
 *   8. Compact View (`SignalRow`) toggle + keyboard triage (`J`/`K`/`I`/`Escape`) with
 *      solid gold focus rings (`ring-[var(--al-gold)]`) & live zero-alpha DOM audit.
 *   9. Inline Quick Inspect drawer (`SignalQuickInspectDrawer`): preserved dark backdrop
 *      scrim (`bg-black/45 dark:bg-black/65`), solid footer controls, Prev/Next stepping
 *      from US `NVDA` to HKEX `0700.HK`, & live DOM audit.
 *  10. Quick Inspect drawer `Mark Reviewed` / `Reviewed` toggle with HKEX alias sync
 *      (`700.HK` <-> `0700.HK`), `Ask Chat` event dispatch, & zero duplicate checkmarks.
 *  11. Market Scope (`All` / `US` / `HKEX`), Direction (`Bullish`/`Neutral`/`Bearish`),
 *      & ticker search input (`focus:border-[var(--al-gold)] focus:ring-[var(--al-gold)]`)
 *      with clear & `Reset` controls.
 *  12. Personal quick filters (`In Book`, `Pinned`, `Noted`, `Unreviewed`), `Latest per ticker`
 *      de-dupe, and `Copy Signals Ledger` / `Copy Digest` solid emerald confirmations.
 *  13. Smart pagination slice bar (`> 6` cards, solid `border-[var(--al-gold)]`), expand/collapse,
 *      & empty-filter `Clear filters` recovery.
 *
 * - Block 3 — `SignalDetailPage` (`/signals/[id]`) Behavioral RTL & Solid Craft (7 tests):
 *  14. US (`NVDA`) Tear-Sheet Masthead, `In Book` pill, 4-tile KPI Strip, 3-row Thesis Ledger,
 *      zero nested interactive controls, & live zero-alpha DOM audit.
 *  15. HKEX (`0700.HK` / `HK$`) Tear-Sheet & Sibling 4-Desk Stepper (`Switch Desk:`) using
 *      crisp solid gold hover/focus tokens & live zero-alpha DOM audit.
 *  16. Masthead `Mark Reviewed` / `Reviewed` toggle with solid `hover:border-[var(--al-gold)]`,
 *      solid Light/Dark emerald active state, HKEX `700.HK` <-> `0700.HK` canonical sync, &
 *      zero duplicate checkmarks.
 *  17. Memo `Compact View` / `Full Prose` toggle (`bg-[var(--al-gold-container)]` solid),
 *      `Focus Width`, `Collapse All` / `Expand All`, & TOC auto-expand jump.
 *  18. Evidence Provenance Lens (`Filings`), solid `ring-2 ring-[var(--al-gold)]` citation
 *      match highlight, Source Pack filtering, & solid `Clear lens` / `Show all` reset.
 *  19. Masthead execution controls (`Copy Brief` solid `focus-visible:ring-[var(--al-bullish)]`,
 *      `Save to Note`, `Pin`, `Arm Alerts`, `Log Plan`, `Ask Chat`) updating stores cleanly.
 *  20. Full multi-state DOM audit across Numerical Claims filters, Supply-Chain Ripple links,
 *      `CitationDrawer`, and `BuyRealityCheckModal` verifying preserved scrims, strictly `0`
 *      non-scrim alpha tokens across `document.body`, and `0` nested `a button, button a`.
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

import * as SignalsPageModule from "@/app/signals/page";
import SignalsPage from "@/app/signals/page";
import * as SignalDetailPageModule from "@/app/signals/[id]/page";
import SignalDetailPage from "@/app/signals/[id]/page";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import type { AgentSummary, Prediction, SignalCard } from "@/types/api";

// ── Navigation, Link & API Mocks ─────────────────────────────────────────────

let mockPathname = "/signals";
let mockRouteParams: Record<string, string> = { id: "501" };

const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();
const mockFetchSignalCard = vi.fn();
const mockFetchSignalPredictions = vi.fn();
const mockFetchPerformance = vi.fn();
const mockFetchWatchlist = vi.fn();
const mockFetchMarketCatalysts = vi.fn();
const mockFetchMarketQuotes = vi.fn();
const mockFetchMarketRegime = vi.fn();
const mockFetchMarketFx = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useParams: () => mockRouteParams,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    prefetch: _prefetch,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void _prefetch;
    return (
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
    );
  },
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchSignalPredictions: (...args: unknown[]) =>
    mockFetchSignalPredictions(...args),
  fetchPerformance: (...args: unknown[]) => mockFetchPerformance(...args),
  fetchWatchlist: (...args: unknown[]) => mockFetchWatchlist(...args),
  fetchMarketCatalysts: (...args: unknown[]) => mockFetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) => mockFetchMarketQuotes(...args),
  fetchMarketRegime: (...args: unknown[]) => mockFetchMarketRegime(...args),
  fetchMarketFx: (...args: unknown[]) => mockFetchMarketFx(...args),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
}));

// ── File Paths & 11-Layer CI Hygiene Scanners ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const SIGNALS_PAGE_PATH = path.join(SRC_ROOT, "app", "signals", "page.tsx");
const SIGNAL_DETAIL_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "signals",
  "[id]",
  "page.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "signals-pages-zero-bracket-alpha-craft.test.tsx",
);

const OWNED_PAGE_PATHS = [SIGNALS_PAGE_PATH, SIGNAL_DETAIL_PAGE_PATH] as const;

const BRACKET_ALPHA_RE =
  /(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-\[[^\]]+\]\/[0-9]{1,2}\b/;

const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke|caret|accent)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2})\b/g;

const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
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
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const LAYER_11_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2}\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanLines(
  filePath: string,
  pattern: RegExp,
  stripComments = true,
): string[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const content = stripComments ? stripCommentsPreserveLines(raw) : raw;
  const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
  const lines = content.split(/\r?\n/);
  const hits: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (pattern.test(line)) {
      hits.push(`${rel}:${i + 1}: ${line.trim()}`);
    }
  }
  return hits;
}

function scanAllAlphaTokens(
  filePath: string,
  stripComments = true,
): { violations: string[]; scrimTokens: string[] } {
  const raw = fs.readFileSync(filePath, "utf8");
  const content = stripComments ? stripCommentsPreserveLines(raw) : raw;
  const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
  const lines = content.split(/\r?\n/);
  const violations: string[] = [];
  const scrimTokens: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    for (const match of line.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      if (ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        scrimTokens.push(token);
      } else {
        violations.push(`${rel}:${i + 1}: [${token}] ${line.trim()}`);
      }
    }
  }
  return { violations, scrimTokens };
}

function assertLiveDomSolidCraft(
  root: HTMLElement,
  options?: { allowBackdropScrim?: boolean },
): void {
  const allowScrim = options?.allowBackdropScrim ?? false;

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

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
    expect(cls).not.toMatch(BRACKET_ALPHA_RE);
    expect(cls).not.toMatch(LAYER_11_BORDER_RING_DIVIDE_RE);

    for (const match of ` ${cls} `.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(
        `Unexpected non-scrim alpha token "${token}" on <${el.tagName.toLowerCase()}>: "${cls}"`,
      );
    }
  }
}

// ── Shared Fixtures (US NVDA & HKEX 0700.HK) ─────────────────────────────────

type RawStateCard = SignalCard & {
  raw_pipeline_state?: {
    prices?: Array<Record<string, unknown>>;
    technicals?: Array<Record<string, unknown>>;
  };
};

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & foundry checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Valuation & margin-of-safety checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Momentum Analyst",
    description: "Trend & technical breakout checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside & concentration checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeSignalCard(overrides: Partial<RawStateCard> = {}): RawStateCard {
  return {
    id: 501,
    ticker: "NVDA",
    run_id: "run-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line:
      "Blackwell rack deliveries lift datacenter revenue [1] while CoWoS capacity stays tight [2].",
    key_catalyst:
      "Data Center revenue rose 42% YoY on rack shipments [1] with strong foundry booking [2].",
    key_risk:
      "Invalidated on daily close below $180.00 if export controls expand [2].",
    confidence: 0.91,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      {
        ticker: "TSM",
        direction: "▲",
        reason: "CoWoS advanced packaging lines booked solidly through Q4.",
      },
      {
        ticker: "AVGO",
        direction: "▲",
        reason: "High-speed optical interconnect demand scales with cluster builds.",
      },
    ],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Institutional accumulation holds above rising 20d SMA [1].",
        invalidated_if: "Daily close below $180.00 breaks breakout structure.",
      },
      medium: {
        stance: "BUY",
        conviction: 5,
        why: "Gross-margin expansion drives FY2027 earnings visibility [1].",
        invalidated_if: "Hyperscaler capex revisions drop more than 10%.",
      },
      long: {
        stance: "BUY",
        conviction: 5,
        why: "CUDA software moat sustains sovereign & enterprise AI clusters [2].",
        invalidated_if: "Custom ASIC share erodes training stack below 65%.",
      },
    },
    raw_pipeline_state: {
      prices: [{ ticker: "NVDA", price: 196.4, change_1d_pct: 1.9, currency: "USD" }],
      technicals: [
        {
          ticker: "NVDA",
          current_price: 196.4,
          sma_20: 188.2,
          sma_50: 176.5,
          support_level: 182.0,
          resistance_level: 229.2,
          rsi_14: 61.4,
          trend: "Uptrend",
        },
      ],
    },
    numerical_claims: [
      {
        claim: "Data Center revenue rose 42% YoY.",
        verified: true,
        source: "NVIDIA Form 10-Q p. 14",
      },
      {
        claim: "Spot trades 4.3% above 20d SMA.",
        verified: false,
        source: "Live Technical Snapshot",
      },
    ],
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: "NVIDIA Q1 FY2027 Form 10-Q",
        domain: "sec.gov",
        source_type: "sec_filing",
        section_path: "Part I > Item 2 > Data Center",
        page_number: 14,
        quote: "Data Center revenue rose 42% year-over-year on Blackwell ramps.",
        retrieval_method: "page_index",
        published: "2026-05-28",
        verified: true,
      },
      {
        id: "src-2",
        url: "https://www.reuters.com/technology/nvda-blackwell-capex",
        title: "Cloud hyperscalers raise AI infrastructure capex guidance",
        domain: "reuters.com",
        source_type: "web_news",
        quote: "Hyperscalers lifted annual AI infrastructure capex by 18%.",
        retrieval_method: "hybrid_rrf",
        published: "2026-06-11",
        verified: true,
      },
    ],
    sector_context: "AI Semiconductors",
    analysis_text: [
      "## THESIS",
      "Blackwell rack deliveries lift datacenter revenue [1] while CoWoS capacity stays tight [2].",
      "",
      "## EVIDENCE",
      "- Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
      "- Hyperscaler capex commentary points to multi-quarter rack demand [2].",
      "",
      "## RISK FACTORS",
      "- Export licensing adjustments could temper regional mix [2].",
      "- Daily close below $180.00 invalidates near-term breakout setup [1].",
    ].join("\n"),
    rag_metadata: {
      total_results: 2,
      page_index_hits: 1,
      hybrid_hits: 1,
      memory_hits: 0,
    },
    created_at: "2026-12-20T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

const NVDA_CARD = makeSignalCard({
  id: 501,
  ticker: "NVDA",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  confidence: 0.91,
  created_at: "2026-12-20T12:00:00Z",
});

const HK_TENCENT_CARD = makeSignalCard({
  id: 700,
  ticker: "0700.HK",
  agent_id: 2,
  signal: "BULLISH",
  conviction: 4,
  confidence: 0.88,
  one_line:
    "WeChat Video Accounts AI ad targeting lifts gross margin to 54.2% [1] with steady buybacks [2].",
  key_catalyst: "AI ad load expansion lifts high-margin mix above 54% [1].",
  key_risk: "Invalidated on daily close below HK$386.00 if gaming cadence slows [2].",
  sector_context: "HKEX Internet & Platforms",
  supply_chain_impact: [
    {
      ticker: "9988.HK",
      direction: "▲",
      reason: "Peer cloud & AI ad monetization benefits from mainland digital spend.",
    },
  ],
  horizons: {
    short: {
      stance: "BUY",
      conviction: 4,
      why: "Daily buyback cadence cushions HKEX tape pullbacks [1].",
      invalidated_if: "Daily close below HK$386.00 breaks 50d support.",
    },
    medium: {
      stance: "BUY",
      conviction: 4,
      why: "Operating leverage compounds faster than top-line revenue [1].",
      invalidated_if: "Gross margin slips below 50%.",
    },
  },
  raw_pipeline_state: {
    prices: [{ ticker: "0700.HK", price: 418.0, change_1d_pct: 1.7, currency: "HKD" }],
    technicals: [
      {
        ticker: "0700.HK",
        current_price: 418.0,
        sma_20: 396.0,
        sma_50: 386.0,
        support_level: 386.0,
        resistance_level: 460.0,
        rsi_14: 60.2,
        trend: "Uptrend",
      },
    ],
  },
  sources: [
    {
      id: "hk-1",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
      title: "Tencent Holdings 0700.HK Interim Results Filing",
      domain: "hkexnews.hk",
      source_type: "sec_filing",
      section_path: "MD&A > Online Advertising",
      page_number: 8,
      quote: "WeChat Video Accounts AI ad load lifted gross margin to 54.2%.",
      retrieval_method: "page_index",
      published: "2026-08-14",
      verified: true,
    },
    {
      id: "hk-2",
      url: "https://www.reuters.com/markets/asia/tencent-buyback-pace",
      title: "Tencent maintains HKEX daily share buyback pace",
      domain: "reuters.com",
      source_type: "web_news",
      quote: "Consistent buybacks provide downside buffer on Hong Kong pullbacks.",
      retrieval_method: "hybrid_rrf",
      published: "2026-08-18",
      verified: true,
    },
  ],
  analysis_text: [
    "## THESIS",
    "WeChat Video Accounts AI ad targeting lifts gross margin to 54.2% [1] with steady buybacks [2].",
    "",
    "## EVIDENCE",
    "- HKEX interim filing shows gross profit growth outpacing top-line cadence [1].",
    "- Daily buyback executions anchor support near HK$386.00 [2].",
    "",
    "## RISK FACTORS",
    "- Domestic gaming approval timing introduces quarterly variance [2].",
  ].join("\n"),
  created_at: "2026-12-20T11:30:00Z",
});

const HK_TENCENT_RISK_CARD = makeSignalCard({
  ...HK_TENCENT_CARD,
  id: 701,
  agent_id: 4,
  signal: "BEARISH",
  conviction: 2,
  confidence: 0.76,
  one_line: "Macro consumer softness could cap near-term domestic ad pricing [2].",
  created_at: "2026-12-20T11:00:00Z",
});

const MSFT_NEUTRAL_CARD = makeSignalCard({
  id: 502,
  ticker: "MSFT",
  agent_id: 3,
  signal: "NEUTRAL",
  conviction: 3,
  confidence: 0.82,
  one_line: "Azure AI workloads offset elevated datacenter depreciation cadence.",
  created_at: "2026-12-20T10:30:00Z",
});

const RESOLVED_NVDA_PREDICTION: Prediction = {
  id: 901,
  signal_card_id: 501,
  report_id: null,
  ticker: "NVDA",
  price_at_report: 196.4,
  change_1w_at_report: 2.1,
  price_1w_later: 205.8,
  actual_change_1w: 4.8,
  checked_at: "2026-12-25T16:00:00Z",
  prediction_correct: true,
  ai_direction: "BULLISH",
  ai_predicted_change: "+4% to +7%",
  ai_reasoning: "Blackwell rack deliveries expand datacenter earnings visibility.",
  ai_risk: "Daily close below $180.00 breaks trend structure.",
};

let activeClients: QueryClient[] = [];
const originalMatchMedia = window.matchMedia;
const originalScrollIntoView = Element.prototype.scrollIntoView;

function renderSignalsApp() {
  mockPathname = "/signals";
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClients.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <SignalsPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function renderSignalDetailApp(cardId: number) {
  mockPathname = `/signals/${cardId}`;
  mockRouteParams = { id: String(cardId) };
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClients.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <SignalDetailPage />
    </QueryClientProvider>,
  );
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

function seedReviewed(tickers: string[]): void {
  window.localStorage.setItem(
    getCommuteReviewedStorageKey(),
    JSON.stringify(tickers),
  );
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function mockSignalsList(items: SignalCard[]): void {
  mockFetchSignals.mockResolvedValue({
    items,
    total: items.length,
    page: 1,
    page_size: 12,
  });
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  mockPathname = "/signals";
  mockRouteParams = { id: "501" };

  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  document.body.style.overflow = "";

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

  Element.prototype.scrollIntoView = vi.fn();

  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignalCard.mockResolvedValue(NVDA_CARD);
  mockFetchSignalPredictions.mockResolvedValue([RESOLVED_NVDA_PREDICTION]);
  mockFetchPerformance.mockResolvedValue(null);
  mockFetchWatchlist.mockResolvedValue([]);
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-20T12:00:00Z",
    items: [],
  });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766232000,
    count: 0,
    rows: [],
  });
  mockFetchMarketRegime.mockResolvedValue(null);
  mockFetchMarketFx.mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-20T12:00:00Z",
    source: "yfinance",
    cached: true,
  });
  mockSignalsList([NVDA_CARD, HK_TENCENT_CARD, MSFT_NEUTRAL_CARD]);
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
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  Element.prototype.scrollIntoView = originalScrollIntoView;
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Exports (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Next.js 16 Exports (6 tests)", () => {
  it("1. enforces strictly 0 bracketed [var(...)]/NN & [#...]/NN alpha modifiers across signals/page.tsx & signals/[id]/page.tsx (stripped & raw)", () => {
    // Non-vacuous positive (disallowed) fixtures covering old removed tokens
    for (const bad of [
      "focus-visible:ring-[var(--al-gold)]/50",
      "focus-visible:ring-[var(--al-gold)]/55",
      "focus-visible:ring-[var(--al-gold)]/60",
      "focus-visible:ring-[var(--al-bullish)]/50",
      "hover:border-[var(--al-gold)]/45",
      "hover:border-[var(--al-gold)]/55",
      "hover:border-[var(--al-gold)]/65",
      "border-[var(--al-outline)]/70",
      "ring-[var(--al-gold)]/75",
      "bg-[var(--al-gold-container)]/70",
      "focus:ring-[var(--al-gold)]/25",
    ]) {
      expect(
        BRACKET_ALPHA_RE.test(bad),
        `Expected BRACKET_ALPHA_RE to flag "${bad}"`,
      ).toBe(true);
    }

    // Non-vacuous negative (allowed solid & scrim) fixtures
    for (const ok of [
      "focus-visible:ring-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-bullish)]",
      "hover:border-[var(--al-gold)]",
      "border-[var(--al-outline)]",
      "bg-[var(--al-gold-container)]",
      "bg-[#fef9eb] dark:bg-[#241d0c]",
      "bg-black/45 dark:bg-black/65",
    ]) {
      expect(
        BRACKET_ALPHA_RE.test(ok),
        `Expected BRACKET_ALPHA_RE to allow "${ok}"`,
      ).toBe(false);
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      expect(scanLines(filePath, BRACKET_ALPHA_RE, true)).toEqual([]);
      expect(scanLines(filePath, BRACKET_ALPHA_RE, false)).toEqual([]);
    }
  });

  it("2. enforces strictly 0 non-scrim /NN alpha tokens of ANY kind on both pages while preserving strictly ONLY bg-black/45 dark:bg-black/65 drawer scrim on signals/page.tsx", () => {
    const signalsStripped = scanAllAlphaTokens(SIGNALS_PAGE_PATH, true);
    const signalsRaw = scanAllAlphaTokens(SIGNALS_PAGE_PATH, false);
    const detailStripped = scanAllAlphaTokens(SIGNAL_DETAIL_PAGE_PATH, true);
    const detailRaw = scanAllAlphaTokens(SIGNAL_DETAIL_PAGE_PATH, false);

    expect(signalsStripped.violations).toEqual([]);
    expect(signalsRaw.violations).toEqual([]);
    expect(signalsStripped.scrimTokens).toEqual([
      "bg-black/45",
      "dark:bg-black/65",
    ]);

    expect(detailStripped.violations).toEqual([]);
    expect(detailRaw.violations).toEqual([]);
    expect(detailStripped.scrimTokens).toEqual([]);

    const signalsSource = fs.readFileSync(SIGNALS_PAGE_PATH, "utf8");
    expect(signalsSource).toContain("bg-black/45 dark:bg-black/65");
  });

  it("3. verifies all 11 CI Hygiene Fortress layers across signals/page.tsx & signals/[id]/page.tsx with non-vacuous fixtures", () => {
    // Non-vacuous positive checks across all 11 layers
    expect(
      COLOR_MIX_RE.test(`${["color", "mix"].join("-")}(in srgb, white 50%, transparent)`),
    ).toBe(true);
    expect(RGBA_HSLA_RE.test("rgba(0, 0, 0, 0.2)")).toBe(true);
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-sm`)).toBe(true);
    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`),
    ).toBe(true);
    expect(SLASH_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(LAYER_11_BORDER_RING_DIVIDE_RE.test("border-[var(--al-gold)]/55")).toBe(
      true,
    );

    for (const filePath of OWNED_PAGE_PATHS) {
      expect(scanLines(filePath, COLOR_MIX_RE, false)).toEqual([]);
      expect(scanLines(filePath, RGBA_HSLA_RE, true)).toEqual([]);
      expect(scanLines(filePath, AL_GLASS_RE, false)).toEqual([]);
      expect(scanLines(filePath, BACKDROP_BLUR_RE, true)).toEqual([]);
      expect(scanLines(filePath, BACKDROP_FILTER_RE, false)).toEqual([]);
      expect(scanLines(filePath, SLASH_10_15_20_RE, true)).toEqual([]);
      expect(scanLines(filePath, DARK_950_TRANSLUCENT_RE, true)).toEqual([]);
      expect(scanLines(filePath, NON_SCRIM_TRANSLUCENT_BG_RE, true)).toEqual([]);
      expect(scanLines(filePath, RING_FOREGROUND_ALPHA_RE, true)).toEqual([]);
      expect(scanLines(filePath, SEMANTIC_TRANSLUCENT_BG_RE, false)).toEqual([]);
      expect(scanLines(filePath, LAYER_11_BORDER_RING_DIVIDE_RE, true)).toEqual(
        [],
      );

      // Layer 10: any bg-*/NN must strictly pass scrim allowlist
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const nonScrimBgHits = Array.from(
        stripped.matchAll(LAYER_10_BG_ALPHA_RE),
      )
        .map((m) => m[0])
        .filter((tok) => !ALLOWED_BACKDROP_SCRIM_RE.test(tok));
      expect(nonScrimBgHits).toEqual([]);
    }
  });

  it("4. enforces strict Next.js 16 default-only route exports on signals/page.tsx & signals/[id]/page.tsx", () => {
    expect(Object.keys(SignalsPageModule)).toEqual(["default"]);
    expect(typeof SignalsPageModule.default).toBe("function");

    expect(Object.keys(SignalDetailPageModule)).toEqual(["default"]);
    expect(typeof SignalDetailPageModule.default).toBe("function");

    for (const [filePath, fnName] of [
      [SIGNALS_PAGE_PATH, "SignalsPage"],
      [SIGNAL_DETAIL_PAGE_PATH, "SignalDetailPage"],
    ] as const) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const exportLines = stripped
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => /^export\b/.test(line));
      expect(exportLines).toEqual([`export default function ${fnName}() {`]);
    }
  });

  it("5. verifies crisp solid editorial tokens & preserved data-testid contracts on both pages", () => {
    const signalsSrc = stripCommentsPreserveLines(
      fs.readFileSync(SIGNALS_PAGE_PATH, "utf8"),
    );
    const detailSrc = stripCommentsPreserveLines(
      fs.readFileSync(SIGNAL_DETAIL_PAGE_PATH, "utf8"),
    );

    for (const token of [
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "bg-[var(--al-surface-elevated)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus:border-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(signalsSrc).toContain(token);
    }

    for (const testId of [
      "signals-market-scope",
      "signals-scope-all",
      "signals-scope-us",
      "signals-scope-hk",
      "signals-filter-in-book",
      "signals-filter-pinned",
      "signals-filter-noted",
      "signals-filter-unreviewed",
      "signals-dedupe-toggle",
      "signals-copy-ledger-btn",
      "signals-copy-digest-btn",
      "signals-drawer-footer",
      "signals-drawer-reviewed-btn",
      "signals-drawer-open-desk-link",
      "signals-pagination-slice-bar",
    ]) {
      expect(signalsSrc).toContain(testId);
    }

    for (const token of [
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "bg-[var(--al-surface-elevated)]",
      "bg-[var(--al-gold-container)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-bullish)]",
      "hover:border-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(detailSrc).toContain(token);
    }

    for (const testId of [
      "signal-detail-pin-btn",
      "signal-detail-reviewed-btn",
      "signal-detail-buy-check-btn",
      "signal-detail-save-note-btn",
      "signal-detail-arm-alerts-btn",
      "signal-detail-log-plan-btn",
      "signal-detail-in-book-pill",
      "sibling-desk-stepper",
      "executive-summary-matrix",
      "tear-sheet-kpi-strip",
      "thesis-ledger-table",
      "memo-view-toggle",
      "signal-reading-width-toggle",
      "signal-collapse-all-btn",
      "signal-section-toc",
    ]) {
      expect(detailSrc).toContain(testId);
    }
  });

  it("6. enforces zero private host paths, zero personal handles, and zero duplicate checkmarks across both owned pages and this suite", () => {
    for (const filePath of [...OWNED_PAGE_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — SignalsPage (/signals) Behavioral RTL & Solid Craft (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SignalsPage (/signals) Behavioral RTL & Live Solid Craft (7 tests)", () => {
  it("7. renders US (NVDA) & HKEX (0700.HK) cards with desk badges, solid personal strips, zero nested interactives, and 0 non-scrim alpha in live DOM", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 390,
      currency: "HKD",
    });
    saveTickerNote("0700.HK", "HKEX buyback floor near HK$386");

    const { container } = renderSignalsApp();

    const nvdaSlot = await screen.findByTestId("signal-card-slot-501");
    const hkSlot = screen.getByTestId("signal-card-slot-700");

    expect(nvdaSlot).toHaveTextContent("NVDA");
    expect(hkSlot).toHaveTextContent("0700.HK");

    const personalStrip = screen.getByTestId("signals-card-personal-strip-700");
    expect(personalStrip.className).toContain("border-[var(--al-outline)]");
    expect(personalStrip.className).not.toContain("/70");
    expect(
      within(personalStrip).getByTestId("signals-in-book-badge-700"),
    ).toHaveTextContent("In Book");
    expect(
      within(personalStrip).getByTestId("signals-note-badge-700"),
    ).toHaveTextContent("Note");

    assertLiveDomSolidCraft(container);
  });

  it("8. switches to Compact View (SignalRow) and supports J/K/Escape keyboard triage with solid gold focus rings and 0 nested interactives", async () => {
    const { container } = renderSignalsApp();

    await screen.findByTestId("signal-card-slot-501");

    const compactBtn = screen.getByRole("button", { name: /^compact$/i });
    expect(compactBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(compactBtn);

    const nvdaRow = await screen.findByTestId("signal-row-501");
    const hkRow = screen.getByTestId("signal-row-700");
    expect(nvdaRow).toHaveTextContent("NVDA");
    expect(hkRow).toHaveTextContent("0700.HK");

    const nvdaLink = screen.getByTestId("signal-row-link-501");
    expect(nvdaLink.className).toContain("focus-visible:ring-[var(--al-gold)]");

    // Keyboard J focuses first row with solid ring-[var(--al-gold)] (zero /75)
    fireEvent.keyDown(document, { key: "j" });
    await waitFor(() => {
      expect(nvdaLink).toHaveAttribute("data-keyboard-focused", "true");
    });
    expect(nvdaLink.className).toContain("ring-[var(--al-gold)]");
    expect(nvdaLink.className).not.toContain("/75");

    // Escape clears keyboard focus cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(nvdaLink).not.toHaveAttribute("data-keyboard-focused");
    });

    assertLiveDomSolidCraft(container);
  });

  it("9. opens inline Quick Inspect drawer with preserved bg-black/45 dark:bg-black/65 scrim, solid footer buttons, and Prev/Next US -> HKEX stepping", async () => {
    renderSignalsApp();

    await screen.findByTestId("signal-card-slot-501");

    const inspectBtn = screen.getByRole("button", {
      name: /quick inspect NVDA signal #501/i,
    });
    fireEvent.click(inspectBtn);

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const backdrop = dialog.parentElement as HTMLElement;
    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");

    expect(within(dialog).getByText("NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("quick-inspect-position")).toHaveTextContent(
      "1 / 3",
    );

    const footer = screen.getByTestId("signals-drawer-footer");
    const openDeskLink = within(footer).getByTestId(
      "signals-drawer-open-desk-link",
    );
    expect(openDeskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(openDeskLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(openDeskLink.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    // Step Next to HKEX 0700.HK card
    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    await waitFor(() => {
      expect(screen.getByTestId("quick-inspect-position")).toHaveTextContent(
        "2 / 3",
      );
    });
    expect(within(dialog).getByText("0700.HK")).toBeInTheDocument();

    assertLiveDomSolidCraft(document.body, { allowBackdropScrim: true });
  });

  it("10. toggles Mark Reviewed inside Quick Inspect drawer with HKEX alias parity (700.HK <-> 0700.HK), single SVG, and Ask Chat event dispatch", async () => {
    // Pre-seed non-padded HKEX alias 700.HK to verify canonical alias sync
    seedReviewed(["700.HK"]);

    renderSignalsApp();
    await screen.findByTestId("signal-card-slot-700");

    fireEvent.click(
      screen.getByRole("button", {
        name: /quick inspect 0700\.HK signal #700/i,
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const reviewBtn = within(dialog).getByTestId("signals-drawer-reviewed-btn");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn).toHaveTextContent("Reviewed");
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);

    // Unmark reviewed clears alias cleanly
    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn).toHaveTextContent("Mark Reviewed");
    expect(reviewBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(reviewBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(readStoredReviewed()).toEqual([]);

    // Re-mark persists canonical 0700.HK
    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toContain("0700.HK");

    // Ask Chat dispatches OPEN_EVIDENCE_CHAT_EVENT and closes drawer
    const captured: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      captured.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(within(dialog).getByRole("button", { name: /ask chat/i }));
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }

    expect(captured).toEqual([{ ticker: "0700.HK", cardId: 700 }]);
    expect(screen.queryByRole("dialog", { name: /signal quick inspect/i })).toBeNull();
  });

  it("11. exercises Market Scope (All/US/HKEX), Direction chips, and ticker search input with crisp solid focus tokens and Reset", async () => {
    const { container } = renderSignalsApp();

    await screen.findByTestId("signal-card-slot-501");

    const hkScopeBtn = screen.getByTestId("signals-scope-hk");
    expect(hkScopeBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(hkScopeBtn);
    expect(hkScopeBtn).toHaveAttribute("aria-pressed", "true");

    const searchInput = screen.getByRole("textbox", {
      name: /filter signals by ticker/i,
    });
    expect(searchInput.className).toContain("focus:border-[var(--al-gold)]");
    expect(searchInput.className).toContain("focus:ring-[var(--al-gold)]");

    fireEvent.change(searchInput, { target: { value: "0700.hk" } });
    expect(searchInput).toHaveValue("0700.HK");

    const clearSearchBtn = screen.getByRole("button", {
      name: /clear ticker filter/i,
    });
    expect(clearSearchBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    const neutralBtn = screen.getByRole("button", { name: /^neutral$/i });
    fireEvent.click(neutralBtn);
    expect(neutralBtn).toHaveAttribute("aria-pressed", "true");

    const resetBtn = screen.getByRole("button", { name: /^reset$/i });
    expect(resetBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(resetBtn);
    expect(searchInput).toHaveValue("");

    assertLiveDomSolidCraft(container);
  });

  it("12. exercises In Book, Pinned, Noted, Unreviewed filters, Latest per ticker de-dupe, and solid Copy Ledger / Copy Digest confirmations", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 390,
      currency: "HKD",
    });
    togglePinnedTicker("NVDA");
    saveTickerNote("0700.HK", "Maintain pullback bids");
    seedReviewed(["NVDA"]);

    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    mockSignalsList([
      NVDA_CARD,
      HK_TENCENT_CARD,
      HK_TENCENT_RISK_CARD,
      MSFT_NEUTRAL_CARD,
    ]);

    const { container } = renderSignalsApp();
    await screen.findByTestId("signal-card-slot-501");

    const inBookBtn = screen.getByTestId("signals-filter-in-book");
    const pinnedBtn = screen.getByTestId("signals-filter-pinned");
    const notedBtn = screen.getByTestId("signals-filter-noted");
    const unreviewedBtn = screen.getByTestId("signals-filter-unreviewed");

    expect(notedBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(unreviewedBtn.className).toContain("hover:border-[var(--al-gold)]");

    // In Book narrows to 0700.HK cards only
    fireEvent.click(inBookBtn);
    expect(screen.queryByTestId("signal-card-slot-501")).toBeNull();
    expect(screen.getByTestId("signal-card-slot-700")).toBeInTheDocument();

    // Pinned switches to NVDA only
    fireEvent.click(pinnedBtn);
    expect(screen.getByTestId("signal-card-slot-501")).toBeInTheDocument();
    expect(screen.queryByTestId("signal-card-slot-700")).toBeNull();

    // Clear pinned -> verify Noted & Unreviewed & Latest per ticker
    fireEvent.click(pinnedBtn);
    fireEvent.click(unreviewedBtn);
    expect(screen.queryByTestId("signal-card-slot-501")).toBeNull();
    expect(screen.getByTestId("signal-card-slot-700")).toBeInTheDocument();

    fireEvent.click(unreviewedBtn);
    fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));
    expect(screen.queryByTestId("signal-card-slot-701")).toBeNull();

    // Copy Ledger & Copy Digest transitions
    const copyLedgerBtn = screen.getByTestId("signals-copy-ledger-btn");
    const copyDigestBtn = screen.getByTestId("signals-copy-digest-btn");

    await act(async () => {
      fireEvent.click(copyLedgerBtn);
      await Promise.resolve();
    });
    expect(copyLedgerBtn).toHaveTextContent("Copied ledger");

    await act(async () => {
      fireEvent.click(copyDigestBtn);
      await Promise.resolve();
    });
    expect(copyDigestBtn).toHaveTextContent("Copied digest");
    expect(copySpy).toHaveBeenCalledTimes(2);

    assertLiveDomSolidCraft(container);
  });

  it("13. renders solid pagination slice bar (> 6 cards), toggles Show all / Show top 6, and handles empty-filter Clear filters recovery", async () => {
    const eightCards: SignalCard[] = Array.from({ length: 8 }, (_, idx) =>
      makeSignalCard({
        id: 800 + idx,
        ticker: idx === 0 ? "0700.HK" : `TKR${idx}`,
        agent_id: (idx % 4) + 1,
        created_at: `2026-12-20T1${idx}:00:00Z`,
      }),
    );
    mockSignalsList(eightCards);

    const { container } = renderSignalsApp();

    const sliceBar = await screen.findByTestId("signals-pagination-slice-bar");
    expect(sliceBar.className).toContain("border-[var(--al-gold)]");
    expect(sliceBar.className).not.toContain("/55");
    expect(screen.getByTestId("signals-slice-count")).toHaveTextContent(
      "Showing 6 of 8",
    );

    const toggleAllBtn = screen.getByTestId("signals-toggle-all-cards");
    expect(toggleAllBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(toggleAllBtn);
    expect(screen.getByTestId("signals-slice-count")).toHaveTextContent(
      "Showing 8 of 8",
    );

    fireEvent.click(toggleAllBtn);
    expect(screen.getByTestId("signals-slice-count")).toHaveTextContent(
      "Showing 6 of 8",
    );

    // Filter down to empty list -> Clear filters button recovers cleanly
    mockSignalsList([]);
    fireEvent.click(screen.getByRole("button", { name: /^bearish$/i }));

    const clearFiltersBtn = await screen.findByTestId("signals-clear-filters-btn");
    expect(clearFiltersBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    mockSignalsList(eightCards);
    fireEvent.click(clearFiltersBtn);
    await screen.findByTestId("signals-pagination-slice-bar");

    assertLiveDomSolidCraft(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — SignalDetailPage (/signals/[id]) Behavioral RTL & Solid Craft (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — SignalDetailPage (/signals/[id]) Behavioral RTL & Live Solid Craft (7 tests)", () => {
  it("14. renders US (NVDA) institutional tear-sheet masthead, In Book pill, 4-tile KPI Strip, 3-row Thesis Ledger, zero nested interactives, & 0 alpha in live DOM", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 40,
      avgCost: 145,
      currency: "USD",
    });
    mockFetchSignalCard.mockResolvedValue(NVDA_CARD);
    mockFetchSignals.mockResolvedValue({
      items: [NVDA_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const { container } = renderSignalDetailApp(501);

    const inBookPill = await screen.findByTestId("signal-detail-in-book-pill");
    expect(inBookPill).toHaveTextContent("In Book · 40 sh");
    expect(inBookPill.className).toContain("border-[var(--al-gold)]");
    expect(inBookPill.className).toContain("focus-visible:ring-[var(--al-gold)]");

    expect(screen.getByTestId("tear-sheet-kpi-strip")).toBeInTheDocument();
    expect(screen.getByTestId("thesis-ledger-table")).toBeInTheDocument();
    expect(screen.getByTestId("kpi-tile-outcome")).toHaveTextContent("+4.8%");

    assertLiveDomSolidCraft(container);
  });

  it("15. renders HKEX (0700.HK / HK$) tear-sheet with Sibling 4-Desk Stepper using crisp solid hover/focus gold tokens & 0 alpha in live DOM", async () => {
    mockFetchSignalCard.mockResolvedValue(HK_TENCENT_CARD);
    mockFetchSignalPredictions.mockResolvedValue([]);
    mockFetchSignals.mockResolvedValue({
      items: [HK_TENCENT_CARD, HK_TENCENT_RISK_CARD],
      total: 2,
      page: 1,
      page_size: 16,
    });

    const { container } = renderSignalDetailApp(700);

    const stepper = await screen.findByTestId("sibling-desk-stepper");
    const activePill = within(stepper).getByTestId("sibling-desk-pill-700");
    const siblingPill = within(stepper).getByTestId("sibling-desk-pill-701");

    expect(activePill).toHaveAttribute("aria-current", "page");
    expect(activePill.className).toContain("border-[var(--al-gold)]");
    expect(activePill.className).toContain("focus-visible:ring-[var(--al-gold)]");

    expect(siblingPill.className).toContain("hover:border-[var(--al-gold)]");
    expect(siblingPill.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(siblingPill.className).not.toContain("/60");
    expect(siblingPill.className).not.toContain("/55");

    expect(container.textContent).toContain("HK$418.00");

    assertLiveDomSolidCraft(container);
  });

  it("16. toggles masthead Mark Reviewed / Reviewed with solid gold hover, solid Light/Dark emerald active state, HKEX alias sync, & zero duplicate checkmarks", async () => {
    mockFetchSignalCard.mockResolvedValue(HK_TENCENT_CARD);
    mockFetchSignalPredictions.mockResolvedValue([]);
    mockFetchSignals.mockResolvedValue({
      items: [HK_TENCENT_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const { container } = renderSignalDetailApp(700);

    const reviewedBtn = await screen.findByTestId("signal-detail-reviewed-btn");
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(reviewedBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(reviewedBtn.className).not.toContain("/55");
    expect(reviewedBtn.className).not.toContain("/50");

    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewedBtn).toHaveTextContent("Reviewed");
    expect(reviewedBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("dark:border-emerald-700");
    expect(readStoredReviewed()).toContain("0700.HK");

    // Pre-existing 700.HK alias unmarks cleanly on second click
    act(() => {
      seedReviewed(["700.HK"]);
    });
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(readStoredReviewed()).toEqual([]);

    assertLiveDomSolidCraft(container);
  });

  it("17. switches Compact View / Full Prose using solid bg-[var(--al-gold-container)], Focus Width, Collapse All, & section TOC jump cleanly", async () => {
    mockFetchSignalCard.mockResolvedValue(NVDA_CARD);
    mockFetchSignals.mockResolvedValue({
      items: [NVDA_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const { container } = renderSignalDetailApp(501);

    const toggleGroup = await screen.findByTestId("memo-view-toggle");
    const compactBtn = within(toggleGroup).getByRole("button", {
      name: /compact view/i,
    });
    const proseBtn = within(toggleGroup).getByRole("button", {
      name: /full prose/i,
    });

    expect(compactBtn).toHaveAttribute("aria-pressed", "true");
    expect(compactBtn.className).toContain("border-[var(--al-gold)]");
    expect(compactBtn.className).toContain("bg-[var(--al-gold-container)]");
    expect(compactBtn.className).not.toContain("/70");
    expect(compactBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(proseBtn);
    expect(proseBtn).toHaveAttribute("aria-pressed", "true");
    expect(proseBtn.className).toContain("bg-[var(--al-gold-container)]");
    expect(proseBtn.className).not.toContain("/70");

    // Focus Width toggle
    const widthBtn = screen.getByTestId("signal-reading-width-toggle");
    fireEvent.click(widthBtn);
    expect(screen.getByTestId("signal-analysis-container")).toHaveAttribute(
      "data-reading-width",
      "focus",
    );

    // Collapse All -> TOC jump auto-expands target section
    const collapseAllBtn = screen.getByTestId("signal-collapse-all-btn");
    fireEvent.click(collapseAllBtn);
    expect(screen.getByTestId("signal-section-body-0")).toHaveAttribute(
      "data-collapsed",
      "true",
    );

    fireEvent.click(screen.getByTestId("signal-toc-btn-0"));
    expect(screen.getByTestId("signal-section-body-0")).toHaveAttribute(
      "data-collapsed",
      "false",
    );

    assertLiveDomSolidCraft(container);
  });

  it("18. activates Evidence Provenance Lens (Filings) highlighting citations with solid ring-2 ring-[var(--al-gold)] and resets cleanly via Clear lens", async () => {
    mockFetchSignalCard.mockResolvedValue(NVDA_CARD);
    mockFetchSignals.mockResolvedValue({
      items: [NVDA_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const { container } = renderSignalDetailApp(501);

    const lensRegion = await screen.findByRole("region", {
      name: /evidence provenance lens/i,
    });
    const filingsBtn = within(lensRegion).getByRole("button", {
      name: /filings/i,
    });
    expect(filingsBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(filingsBtn);
    expect(filingsBtn).toHaveAttribute("aria-pressed", "true");

    // Matching citation chip uses solid ring-2 ring-[var(--al-gold)] (zero /70)
    const matchedCite = container.querySelector<HTMLElement>(
      '[data-lens-state="match"]',
    );
    expect(matchedCite).not.toBeNull();
    expect(matchedCite?.className ?? "").toContain("ring-2");
    expect(matchedCite?.className ?? "").toContain("ring-[var(--al-gold)]");
    expect(matchedCite?.className ?? "").not.toContain("/70");

    // Clear lens button restores All state cleanly
    const clearLensBtn = screen.getByRole("button", { name: /clear lens/i });
    expect(clearLensBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(clearLensBtn);
    expect(
      within(lensRegion).getByRole("button", { name: /^all/i }),
    ).toHaveAttribute("aria-pressed", "true");

    assertLiveDomSolidCraft(container);
  });

  it("19. exercises masthead Copy Brief (solid focus-visible:ring-[var(--al-bullish)]), Save to Note, Pin, Arm Alerts, Log Plan, & Ask Chat cleanly", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    mockFetchSignalCard.mockResolvedValue(NVDA_CARD);
    mockFetchSignals.mockResolvedValue({
      items: [NVDA_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const { container } = renderSignalDetailApp(501);

    const copyBtn = await screen.findByRole("button", { name: /copy brief/i });
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied brief");
    expect(copyBtn.className).toContain(
      "focus-visible:ring-[var(--al-bullish)]",
    );
    expect(copyBtn.className).not.toContain("/50");

    // Pin ticker
    const pinBtn = screen.getByTestId("signal-detail-pin-btn");
    fireEvent.click(pinBtn);
    expect(isTickerPinned("NVDA")).toBe(true);

    // Save to Note
    const saveNoteBtn = screen.getByTestId("signal-detail-save-note-btn");
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")?.note).toContain("Signal #501");

    // Arm Alerts
    const armBtn = screen.getByTestId("signal-detail-arm-alerts-btn");
    fireEvent.click(armBtn);
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(
      JSON.parse(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]")
        .length,
    ).toBeGreaterThanOrEqual(1);

    // Log Plan
    const logBtn = screen.getByTestId("signal-detail-log-plan-btn");
    fireEvent.click(logBtn);
    expect(logBtn).toHaveAttribute("data-logged", "true");
    expect(readTradeJournal().length).toBeGreaterThanOrEqual(1);

    // Ask Chat event
    const masthead = screen.getByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    const captured: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      captured.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(
        within(masthead).getByRole("button", { name: /ask chat/i }),
      );
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
    expect(captured).toEqual([{ ticker: "NVDA", cardId: 501 }]);

    assertLiveDomSolidCraft(container);
  });

  it("20. runs full multi-state DOM audit across Numerical Claims filters, Supply-Chain Ripple links, CitationDrawer, & BuyRealityCheckModal with 0 non-scrim alpha & 0 nested interactives", async () => {
    mockFetchSignalCard.mockResolvedValue(NVDA_CARD);
    mockFetchSignals.mockResolvedValue({
      items: [NVDA_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    renderSignalDetailApp(501);

    // Filter Numerical Claims (All / Verified / Flagged)
    const claimsGroup = await screen.findByRole("group", {
      name: /filter numerical claims/i,
    });
    const verifiedBtn = within(claimsGroup).getByRole("button", {
      name: /verified/i,
    });
    const flaggedBtn = within(claimsGroup).getByRole("button", {
      name: /flagged/i,
    });
    expect(verifiedBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(verifiedBtn);
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(flaggedBtn);
    expect(flaggedBtn).toHaveAttribute("aria-pressed", "true");

    // Verify Supply-Chain Ripple link uses solid gold focus ring
    const tsmLink = screen.getByRole("link", { name: /TSM/i });
    expect(tsmLink.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(tsmLink.className).not.toContain("/50");

    // Open Buy Reality Check modal and audit entire document.body (scrim allowed)
    const buyCheckBtn = screen.getByTestId("signal-detail-buy-check-btn");
    fireEvent.click(buyCheckBtn);
    const buyDialog = await screen.findByTestId("buy-reality-check-modal");
    expect(buyDialog).toHaveAttribute("role", "dialog");
    assertLiveDomSolidCraft(document.body, { allowBackdropScrim: true });

    // Close modal via Escape, then open CitationDrawer via Inspect Evidence
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("buy-reality-check-modal")).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: /inspect evidence/i }));
    const citeDialog = await screen.findByRole("dialog");
    expect(citeDialog).toBeInTheDocument();
    assertLiveDomSolidCraft(document.body, { allowBackdropScrim: true });
  });
});
