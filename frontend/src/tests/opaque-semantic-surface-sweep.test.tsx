/**
 * Cycle 207 — Track 207C (`256th` Vitest Suite, 20 focused tests):
 * `FactorAngleMatrix` & `PortfolioRiskAllocator` Solid Opaque Semantic Surface
 * Sweep & Concise Copy Polish:
 * - `FactorAngleMatrix` (7 tests): solid opaque emerald/gold/amber/rose grade pills
 *   on both spectrum buckets and row/composite pills, solid opaque emerald Copy
 *   Scorecard & brushed-gold Save to Note feedback, brushed-gold active spectrum
 *   filter & 3-lens sort contrast, `Ask Watch Risks (N)` handoff, concise helper &
 *   empty-state copy, mobile `390×844` wrap classes, and HKEX (`0700.HK`) parity.
 * - `PortfolioRiskAllocator` (8 tests): solid opaque amber/emerald earnings-skip &
 *   summary pills, solid opaque emerald CSV export & Copy Order Ticket feedback,
 *   solid opaque amber/rose stress-breach KPI surfaces, brushed-gold active preset
 *   contrast (Account / Risk / Scope / Stress / Heat-Scaled / Halve Earnings), US
 *   USD sizing mode, HKEX board-lot sizing & solid amber `Below 1 lot` pill, concise
 *   helper/footnote copy & solid opaque FX/thead surfaces, and mobile `390×844` wrap
 *   classes.
 * - Combined Cross-Component DOM & Source Guards (5 tests): zero translucent
 *   emerald/amber/red/rose `/10` or `/15` backgrounds, zero `.al-glass` & zero `backdrop-blur`,
 *   zero nested interactive controls (`a button, button a`), zero synchronous
 *   `setState` in `useEffect`, and zero duplicate checkmarks / private paths.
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
  buildFactorWatchRisksPrompt,
  computeFactorAngleMatrix,
  FactorAngleMatrix,
  filterFactorAngleRows,
  type FactorAngleMatrixProps,
} from "@/components/FactorAngleMatrix";
import {
  clearPortfolioAllocatorCache,
  PortfolioRiskAllocator,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import * as api from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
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

const SOLID_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const SOLID_AMBER_TOKENS = [
  "border-amber-300",
  "bg-amber-50",
  "text-amber-900",
  "dark:border-amber-700",
  "dark:bg-[#241d0c]",
  "dark:text-amber-300",
] as const;

const SOLID_ROSE_TOKENS = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-300",
] as const;

const FACTOR_SOLID_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const FACTOR_SOLID_AMBER_TOKENS = [
  "border-amber-300",
  "bg-amber-50",
  "text-amber-900",
  "dark:border-amber-700",
  "dark:bg-[#241d0c]",
  "dark:text-amber-300",
] as const;

const FACTOR_SOLID_ROSE_TOKENS = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-300",
] as const;

const SOLID_GOLD_ACTIVE_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const COMPONENT_PATHS = [
  "../components/FactorAngleMatrix.tsx",
  "../components/PortfolioRiskAllocator.tsx",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const FORBIDDEN_TRANSLUCENT_TOKENS = [
  "bg-emerald-500/10",
  "bg-emerald-500/15",
  "bg-amber-500/10",
  "bg-amber-500/15",
  "bg-red-500/10",
  "bg-red-500/15",
  "bg-rose-500/10",
  "bg-rose-500/15",
] as const;

const SAMPLE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Value lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Risk lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function expectTokens(el: HTMLElement, tokens: readonly string[]): void {
  for (const token of tokens) {
    expect(el.className).toContain(token);
  }
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\buseEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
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

/**
 * Strips nested callback arrow/function bodies (such as `.then((res) => { ... })`)
 * inside a `useEffect` body so we can inspect strictly synchronous top-level calls.
 */
function stripNestedArrowBlocks(effectBody: string): string {
  let out = "";
  let i = 0;
  while (i < effectBody.length) {
    if (effectBody[i] === "=" && effectBody[i + 1] === ">") {
      let j = i + 2;
      while (j < effectBody.length && /\s/.test(effectBody[j] ?? "")) j += 1;
      if (effectBody[j] === "{") {
        let depth = 1;
        j += 1;
        while (j < effectBody.length && depth > 0) {
          if (effectBody[j] === "{") depth += 1;
          else if (effectBody[j] === "}") depth -= 1;
          j += 1;
        }
        i = j;
        continue;
      }
      // Single-expression arrow callback inside `.then((rate) => ...)`
      while (j < effectBody.length && effectBody[j] !== ")" && effectBody[j] !== ";") {
        j += 1;
      }
      i = j;
      continue;
    }
    out += effectBody[i];
    i += 1;
  }
  return out;
}

function makeFactorCards(options?: {
  ticker?: string;
  currency?: string;
  peRatio?: number;
  supplySignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  supplyConviction?: number;
  momentumSignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  momentumConviction?: number;
  valueSignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  valueConviction?: number;
  riskSignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  riskConviction?: number;
  confidence?: number;
  includeSources?: boolean;
  hkFiling?: boolean;
}): SignalCard[] {
  const ticker = options?.ticker ?? "NVDA";
  const currency = options?.currency ?? "USD";
  const peRatio = options?.peRatio ?? 31.4;
  const supplySignal = options?.supplySignal ?? "BULLISH";
  const supplyConviction = options?.supplyConviction ?? 5;
  const momentumSignal = options?.momentumSignal ?? "BULLISH";
  const momentumConviction = options?.momentumConviction ?? 4;
  const valueSignal = options?.valueSignal ?? "NEUTRAL";
  const valueConviction = options?.valueConviction ?? 3;
  const riskSignal = options?.riskSignal ?? "BEARISH";
  const riskConviction = options?.riskConviction ?? 3;
  const confidence = options?.confidence ?? 0.92;
  const includeSources = options?.includeSources ?? true;

  const sharedSources = includeSources
    ? options?.hkFiling
      ? [
          {
            id: "src-hk",
            url: "https://www1.hkexnews.hk/search/titlesearch.xhtml?stock=0700",
            title: "0700.HK Interim Results Filing (HKEX)",
            domain: "hkexnews.hk",
            source_type: "sec_filing",
            section_path: "MD&A",
            page_number: 8,
            retrieval_method: "page_index",
            verified: true,
          },
          {
            id: "src-hk-2",
            url: "https://finance.yahoo.com/quote/0700.HK",
            title: "Tencent Market Flow",
            domain: "finance.yahoo.com",
            source_type: "web_news",
            retrieval_method: "hybrid_rrf",
            verified: true,
          },
          {
            id: "src-hk-3",
            url: "https://www.reuters.com/world/china/tencent-cloud",
            title: "Tencent Cloud Enterprise Update",
            domain: "reuters.com",
            source_type: "web_news",
            retrieval_method: "hybrid_rrf",
            verified: true,
          },
        ]
      : [
          {
            id: "src-1",
            url: `https://www.sec.gov/edgar/browse/?ticker=${ticker}`,
            title: `${ticker} Form 10-Q (SEC EDGAR)`,
            domain: "sec.gov",
            source_type: "sec_filing",
            section_path: "Part I > Item 2 — MD&A",
            page_number: 14,
            retrieval_method: "page_index",
            verified: true,
          },
          {
            id: "src-2",
            url: `https://finance.yahoo.com/quote/${ticker}`,
            title: `${ticker} Market Flow Update`,
            domain: "finance.yahoo.com",
            source_type: "web_news",
            retrieval_method: "hybrid_rrf",
            verified: true,
          },
          {
            id: "src-3",
            url: "https://fred.stlouisfed.org/series/DGS10",
            title: "FRED 10Y Treasury Yield",
            domain: "fred.stlouisfed.org",
            source_type: "fred_macro",
            retrieval_method: "live_snapshot",
            verified: true,
          },
          {
            id: "src-4",
            url: "https://www.reuters.com/technology/semiconductor-supply",
            title: "Foundry packaging expansion update",
            domain: "reuters.com",
            source_type: "web_news",
            retrieval_method: "hybrid_rrf",
            verified: true,
          },
        ]
    : [];

  const spot = currency === "HKD" ? 388.4 : 196.4;
  const priceSnapshot = [
    {
      ticker,
      price: spot,
      pe_ratio: peRatio,
      market_cap: 4.82e12,
      currency,
    },
  ];
  const techSnapshot = [
    {
      ticker,
      current_price: spot,
      sma_20: currency === "HKD" ? 385.29 : 194.83,
      sma_50: currency === "HKD" ? 374.2 : 192.1,
      support_level: currency === "HKD" ? 362.97 : 186.34,
      resistance_level: currency === "HKD" ? 409.76 : 207.2,
      rsi_14: 54.2,
    },
  ];

  return [
    {
      id: 501,
      ticker,
      run_id: "r1",
      agent_id: 1,
      signal: supplySignal,
      conviction: supplyConviction,
      one_line: "Foundry packaging checks confirm durable demand.",
      key_catalyst: "Hyperscaler capex revisions up 14% YoY.",
      key_risk: "Break below 50-day SMA.",
      confidence,
      signal_type: "FUNDAMENTAL_SHIFT",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [
        { ticker: "TSM", direction: "▲", reason: "Wafer packaging demand" },
        { ticker: "AVGO", direction: "▲", reason: "Networking attach" },
      ],
      sources: sharedSources,
      numerical_claims: [
        { claim: "Spot above 50d SMA", verified: true, source: "Market Snapshot" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
    {
      id: 502,
      ticker,
      run_id: "r2",
      agent_id: 2,
      signal: momentumSignal,
      conviction: momentumConviction,
      one_line: "Constructive trend above moving averages.",
      key_catalyst: "Institutional accumulation on pullbacks.",
      key_risk: "Close below support invalidates setup.",
      confidence,
      signal_type: "MOMENTUM",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: sharedSources,
      numerical_claims: [
        { claim: "RSI(14) at 54.2", verified: true, source: "Technical Snapshot" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
    {
      id: 503,
      ticker,
      run_id: "r3",
      agent_id: 3,
      signal: valueSignal,
      conviction: valueConviction,
      one_line: "Trailing multiple prices in strong execution.",
      key_catalyst: "Gross margins above 70%.",
      key_risk: "Margin compression below 68%.",
      confidence,
      signal_type: "VALUATION",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: sharedSources,
      numerical_claims: [
        { claim: `Trailing P/E ${peRatio}x`, verified: true, source: "Filing" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
    {
      id: 504,
      ticker,
      run_id: "r4",
      agent_id: 4,
      signal: riskSignal,
      conviction: riskConviction,
      one_line: "Export controls and concentration cap asymmetry.",
      key_catalyst: "Elevated 10Y yields pressure multiples.",
      key_risk: "Clarity on licensing rules removes overhang.",
      confidence,
      signal_type: "RISK",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: sharedSources,
      numerical_claims: [
        { claim: "Gross margins >70%", verified: true, source: "Filing" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
  ];
}

function buildFactorProps(
  overrides: Partial<FactorAngleMatrixProps> = {},
): FactorAngleMatrixProps {
  return {
    ticker: "NVDA",
    cards: makeFactorCards(),
    agents: SAMPLE_AGENTS,
    priceLevels: {
      currency: "USD",
      spotPrice: 196.4,
      sma20: 194.83,
      sma50: 192.1,
      supportPrice: 186.34,
      resistancePrice: 207.2,
      invalidationPrice: 190.0,
      week52Low: null,
      week52High: null,
    },
    priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 31.4, currency: "USD" },
    technicalRow: {
      ticker: "NVDA",
      current_price: 196.4,
      sma_20: 194.83,
      sma_50: 192.1,
      support_level: 186.34,
      resistance_level: 207.2,
      rsi_14: 54.2,
    },
    currencyPrefix: "$",
    ...overrides,
  };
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
    one_line: "Clean trend above support.",
    key_catalyst: "Earnings momentum remains solid.",
    key_risk: "Loss of support invalidates setup.",
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: null,
    numerical_claims: null,
    sector_context: null,
    created_at: "2026-12-20T08:00:00Z",
    status: "active",
    price_snapshot: [{ ticker: overrides.ticker, price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: overrides.ticker, support: 190, sma50: 185 }],
    ...overrides,
  };
}

function makeUsAllocatorRows(): AllocatorWatchlistRow[] {
  const nvdaCard = makeAllocatorCard({
    id: 901,
    ticker: "NVDA",
    price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: "NVDA", support: 190, sma50: 185 }],
  });
  const msftCard = makeAllocatorCard({
    id: 902,
    ticker: "MSFT",
    price_snapshot: [{ ticker: "MSFT", price: 450, currency: "USD" }],
    technical_snapshot: [{ ticker: "MSFT", support: 425, sma50: 420 }],
  });
  const aaplCard = makeAllocatorCard({
    id: 903,
    ticker: "AAPL",
    price_snapshot: [{ ticker: "AAPL", price: 250, currency: "USD" }],
    technical_snapshot: [{ ticker: "AAPL", support: 240, sma50: 235 }],
  });
  const metaCard = makeAllocatorCard({
    id: 904,
    ticker: "META",
    price_snapshot: [{ ticker: "META", price: 600, currency: "USD" }],
    technical_snapshot: [{ ticker: "META", support: 580, sma50: 570 }],
  });
  return [
    {
      ticker: "NVDA",
      name: "NVIDIA",
      signal: "BULLISH",
      conviction: 5,
      confidencePct: 86,
      leadCardId: nvdaCard.id,
      cards: [nvdaCard],
    },
    {
      ticker: "MSFT",
      name: "Microsoft",
      signal: "BULLISH",
      conviction: 4,
      confidencePct: 82,
      leadCardId: msftCard.id,
      cards: [msftCard],
    },
    {
      ticker: "AAPL",
      name: "Apple",
      signal: "BULLISH",
      conviction: 4,
      confidencePct: 80,
      leadCardId: aaplCard.id,
      cards: [aaplCard],
    },
    {
      ticker: "META",
      name: "Meta Platforms",
      signal: "BULLISH",
      conviction: 4,
      confidencePct: 79,
      leadCardId: metaCard.id,
      cards: [metaCard],
    },
  ];
}

function makeHkAllocatorRows(): AllocatorWatchlistRow[] {
  // At HK$250k / 1% (HK$2,500 risk):
  // - 9988.HK: spot HK$100, stop HK$95 (100/lot, HK$500/lot risk) -> 500 sh (5 lots) => sized
  // - 0700.HK: spot HK$520, stop HK$490 (100/lot, HK$3,000/lot risk > HK$2,500) => below_one_lot
  const babaCard = makeAllocatorCard({
    id: 951,
    ticker: "9988.HK",
    price_snapshot: [{ ticker: "9988.HK", price: 100, currency: "HKD" }],
    technical_snapshot: [{ ticker: "9988.HK", support: 95, sma50: 92 }],
  });
  const tencentCard = makeAllocatorCard({
    id: 952,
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
      confidencePct: 85,
      leadCardId: tencentCard.id,
      cards: [tencentCard],
    },
  ];
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearPortfolioAllocatorCache();
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-20T09:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 0,
    inverse_rate: 0,
    as_of: "2026-12-20T09:00:00Z",
    source: "yfinance",
    cached: false,
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearPortfolioAllocatorCache();
  vi.restoreAllMocks();
});

// ── 1. FactorAngleMatrix Solid Opaque Semantic Surfaces & Polish (7 tests) ──

describe("FactorAngleMatrix solid opaque semantic surfaces & polish", () => {
  it("1. renders solid opaque emerald/gold/amber/rose tokens on all 4 spectrum bucket pills and row/composite grade pills", () => {
    // Produces A (Supply Chain, Momentum, Audit), B (Risk), C (Valuation), D (Filings - 0 sources)
    const fourBucketCards = makeFactorCards({
      peRatio: 52.0,
      valueSignal: "NEUTRAL",
      valueConviction: 2,
      riskSignal: "BEARISH",
      riskConviction: 3,
      includeSources: false,
      confidence: 0.92,
    });
    const props = buildFactorProps({
      cards: fourBucketCards,
      priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 52.0, currency: "USD" },
    });
    render(<FactorAngleMatrix {...props} />);

    // Spectrum bucket pills A/B/C/D carry solid opaque Light & Dark tokens
    expectTokens(screen.getByTestId("factor-spectrum-bucket-A"), FACTOR_SOLID_EMERALD_TOKENS);
    expectTokens(screen.getByTestId("factor-spectrum-bucket-B"), SOLID_GOLD_ACTIVE_TOKENS);
    expectTokens(screen.getByTestId("factor-spectrum-bucket-C"), FACTOR_SOLID_AMBER_TOKENS);
    expectTokens(screen.getByTestId("factor-spectrum-bucket-D"), FACTOR_SOLID_ROSE_TOKENS);

    // Individual row grade pills mirror the exact solid opaque editorial tokens
    expectTokens(screen.getByTestId("factor-grade-supply-chain"), FACTOR_SOLID_EMERALD_TOKENS);
    expectTokens(screen.getByTestId("factor-grade-risk-invalidation"), SOLID_GOLD_ACTIVE_TOKENS);
    expectTokens(screen.getByTestId("factor-grade-valuation-margin"), FACTOR_SOLID_AMBER_TOKENS);
    expectTokens(screen.getByTestId("factor-grade-filing-citations"), FACTOR_SOLID_ROSE_TOKENS);

    // Composite pill uses solid opaque editorial token class (zero translucent inline rgba)
    const composite = screen.getByTestId("factor-composite-grade");
    expect(composite.getAttribute("style")).toBeNull();
    expectTokens(composite, SOLID_GOLD_ACTIVE_TOKENS);
  });

  it("2. transitions Copy Scorecard to solid opaque emerald and Save to Note to solid brushed-gold without duplicate checkmarks", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<FactorAngleMatrix {...buildFactorProps()} />);

    const copyBtn = screen.getByTestId("factor-matrix-copy-btn");
    const saveBtn = screen.getByTestId("factor-matrix-save-note-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expectTokens(copyBtn, FACTOR_SOLID_EMERALD_TOKENS);
    expect(copyBtn.className).not.toContain("bg-emerald-500/10");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelector("svg")).not.toBeNull();

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expectTokens(saveBtn, SOLID_GOLD_ACTIVE_TOKENS);
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelector("svg")).not.toBeNull();
  });

  it("3. applies solid brushed-gold active contrast across spectrum filters, 3-lens sort pills, and empty-state reset", () => {
    const allStrongCards = makeFactorCards({
      peRatio: 16.5,
      supplySignal: "BULLISH",
      supplyConviction: 5,
      momentumSignal: "BULLISH",
      momentumConviction: 5,
      valueSignal: "BULLISH",
      valueConviction: 5,
      riskSignal: "BULLISH",
      riskConviction: 5,
    });
    render(
      <FactorAngleMatrix
        {...buildFactorProps({
          cards: allStrongCards,
          priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 16.5, currency: "USD" },
        })}
      />,
    );

    const allBtn = screen.getByTestId("factor-filter-all");
    const strengthsBtn = screen.getByTestId("factor-filter-strengths");
    const watchBtn = screen.getByTestId("factor-filter-watch");
    const strongestSort = screen.getByTestId("factor-sort-strongest");

    expectTokens(allBtn, SOLID_GOLD_ACTIVE_TOKENS);
    expectTokens(screen.getByTestId("factor-sort-default"), SOLID_GOLD_ACTIVE_TOKENS);

    fireEvent.click(strengthsBtn);
    expectTokens(strengthsBtn, SOLID_GOLD_ACTIVE_TOKENS);

    fireEvent.click(strongestSort);
    expectTokens(strongestSort, SOLID_GOLD_ACTIVE_TOKENS);

    // Filter to 0-row Watchlist Risks -> solid brushed-gold Reset button restores all axes
    fireEvent.click(watchBtn);
    expectTokens(watchBtn, SOLID_GOLD_ACTIVE_TOKENS);
    const resetBtn = screen.getByTestId("factor-filter-reset-btn");
    expectTokens(resetBtn, SOLID_GOLD_ACTIVE_TOKENS);

    fireEvent.click(resetBtn);
    expectTokens(allBtn, SOLID_GOLD_ACTIVE_TOKENS);
  });

  it("4. wires brushed-gold Ask Watch Risks handoff to openEvidenceChat with exact watch prompt and omits when 0 watch axes", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const props = buildFactorProps();
      const expectedWatchRows = filterFactorAngleRows(
        computeFactorAngleMatrix(props)!.rows,
        "watch",
      );
      const { rerender } = render(<FactorAngleMatrix {...props} />);

      const askWatchBtn = screen.getByTestId("factor-ask-watch-btn");
      expectTokens(askWatchBtn, SOLID_GOLD_ACTIVE_TOKENS);
      expect(askWatchBtn).toHaveTextContent(
        `Ask Watch Risks (${expectedWatchRows.length})`,
      );

      fireEvent.click(askWatchBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toBe(
        buildFactorWatchRisksPrompt("NVDA", expectedWatchRows),
      );

      // Re-render with all-strong cards (0 watch axes) -> button hides cleanly
      const strongCards = makeFactorCards({
        peRatio: 16.5,
        valueSignal: "BULLISH",
        valueConviction: 5,
        riskSignal: "BULLISH",
        riskConviction: 5,
      });
      rerender(
        <FactorAngleMatrix
          {...buildFactorProps({
            cards: strongCards,
            priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 16.5, currency: "USD" },
          })}
        />,
      );
      expect(screen.queryByTestId("factor-ask-watch-btn")).not.toBeInTheDocument();
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("5. tightens FactorAngleMatrix subtitle and empty-state helper copy while keeping institutional clarity", () => {
    const allStrongCards = makeFactorCards({
      peRatio: 16.5,
      valueSignal: "BULLISH",
      valueConviction: 5,
      riskSignal: "BULLISH",
      riskConviction: 5,
    });
    render(
      <FactorAngleMatrix
        {...buildFactorProps({
          cards: allStrongCards,
          priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 16.5, currency: "USD" },
        })}
      />,
    );

    expect(
      screen.getByText(/Cross-desk scan across 4 specialist lenses — click any axis to inspect\./i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("factor-filter-watch"));
    const emptyState = screen.getByTestId("factor-filter-empty-state");
    expect(emptyState).toHaveTextContent("All 6 axes score 65/100 or higher.");
  });

  it("6. enforces mobile 390x844 overflow guards (min-w-0 max-w-full flex-wrap) and print:hidden across FactorAngleMatrix toolbars", () => {
    render(<FactorAngleMatrix {...buildFactorProps()} />);

    const section = screen.getByTestId("factor-angle-matrix");
    const spectrum = screen.getByTestId("factor-grade-spectrum");
    const tension = screen.getByTestId("factor-matrix-tension-strip");
    const filterGroup = screen.getByTestId("factor-matrix-filter-group");
    const sortGroup = screen.getByTestId("factor-matrix-sort-group");
    const askWatchBtn = screen.getByTestId("factor-ask-watch-btn");
    const headerRow = section.firstElementChild as HTMLElement;

    expect(section.className).toContain("max-w-full");
    expect(section.className).toContain("overflow-hidden");

    for (const el of [headerRow, filterGroup, sortGroup]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
      expect(el.className).toContain("flex-wrap");
    }

    for (const el of [spectrum, tension]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    expect(askWatchBtn.className).toContain("al-print-hide");
    expect(askWatchBtn.className).toContain("print:hidden");
    expect(filterGroup.parentElement?.className).toContain("print:hidden");
  });

  it("7. maintains HKEX (0700.HK) solid opaque emerald/gold grade pills and HKEX PageIndex labeling across ticker switch", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(<FactorAngleMatrix {...buildFactorProps()} />);

    const hkCards = makeFactorCards({
      ticker: "0700.HK",
      currency: "HKD",
      peRatio: 16.8,
      valueSignal: "BULLISH",
      valueConviction: 4,
      riskSignal: "BULLISH",
      riskConviction: 4,
      hkFiling: true,
    });

    rerender(
      <FactorAngleMatrix
        {...buildFactorProps({
          ticker: "0700.HK",
          currencyPrefix: "HK$",
          cards: hkCards,
          priceLevels: {
            currency: "HKD",
            spotPrice: 388.4,
            sma20: 385.29,
            sma50: 374.2,
            supportPrice: 362.97,
            resistancePrice: 409.76,
            invalidationPrice: 372.0,
            week52Low: null,
            week52High: null,
          },
          priceRow: { ticker: "0700.HK", price: 388.4, pe_ratio: 16.8, currency: "HKD" },
          technicalRow: {
            ticker: "0700.HK",
            current_price: 388.4,
            sma_20: 385.29,
            sma_50: 374.2,
            support_level: 362.97,
            resistance_level: 409.76,
            rsi_14: 54.2,
          },
        })}
      />,
    );

    expect(screen.getByTestId("factor-row-filing-citations")).toHaveTextContent(
      /HKEX PageIndex citation/,
    );
    expect(screen.getByTestId("factor-row-risk-invalidation")).toHaveTextContent(
      /HK\$362\.97/,
    );
    expectTokens(screen.getByTestId("factor-composite-grade"), FACTOR_SOLID_EMERALD_TOKENS);
    expectTokens(screen.getByTestId("factor-spectrum-bucket-A"), FACTOR_SOLID_EMERALD_TOKENS);
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

// ── 2. PortfolioRiskAllocator Solid Opaque Semantic Surfaces & Polish (8 tests)

describe("PortfolioRiskAllocator solid opaque semantic surfaces & polish", () => {
  it("8. renders solid opaque amber & emerald status pills on Skip Earnings, summary badge, and brushed-gold Halve Earnings toggle", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-24",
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
      ],
    });

    render(
      <PortfolioRiskAllocator
        rows={makeUsAllocatorRows().slice(0, 2)}
        market="us"
      />,
    );

    const skipBtn = await screen.findByTestId("allocator-skip-earnings-btn");
    const summaryBadge = screen.getByTestId("allocator-earnings-summary-badge");
    const halveBtn = screen.getByTestId("allocator-halve-earnings-btn");

    // Pre-click: solid opaque amber (zero /10 or /15 translucency)
    expectTokens(skipBtn, SOLID_AMBER_TOKENS);
    expect(skipBtn.className).not.toContain("bg-amber-500/10");
    expectTokens(summaryBadge, SOLID_AMBER_TOKENS);

    // Toggle Halve Earnings ON -> solid brushed-gold active standard
    fireEvent.click(halveBtn);
    expect(halveBtn).toHaveAttribute("aria-pressed", "true");
    expectTokens(halveBtn, SOLID_GOLD_ACTIVE_TOKENS);
    expect(halveBtn.className).not.toContain("al-chip-btn");

    // Toggle Skip Earnings ON -> solid opaque emerald (zero bg-emerald-500/10)
    fireEvent.click(skipBtn);
    expect(skipBtn).toHaveAttribute("data-skipped", "true");
    expectTokens(skipBtn, SOLID_EMERALD_TOKENS);
    expect(skipBtn.className).not.toContain("bg-emerald-500/10");
    expect(skipBtn.className).not.toContain("bg-emerald-500/15");
  });

  it("9. flips Export CSV and Copy Order Ticket confirmations to solid opaque emerald with zero /10 or /15 classes", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:opaque-sweep-csv");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      render(
        <PortfolioRiskAllocator
          rows={makeUsAllocatorRows().slice(0, 2)}
          market="us"
        />,
      );

      const exportBtn = screen.getByTestId("allocator-export-csv-btn");
      const copyBtn = screen.getByTestId("allocator-copy-ticket-btn");

      fireEvent.click(exportBtn);
      expect(exportBtn).toHaveAttribute("data-saved", "true");
      expectTokens(exportBtn, SOLID_EMERALD_TOKENS);
      expect(exportBtn.className).not.toContain("bg-emerald-500/10");
      expect(exportBtn.className).not.toContain("bg-emerald-500/15");
      expect(exportBtn.getAttribute("style")).toBeNull();

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      await waitFor(() => {
        expect(copyBtn).toHaveTextContent("✓ Copied ticket");
      });
      expectTokens(copyBtn, SOLID_EMERALD_TOKENS);
      expect(copyBtn.getAttribute("style")).toBeNull();
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("10. renders solid opaque amber and rose stress-breach surfaces on allocator-kpi-heat under -3% and -5% gap shocks", () => {
    render(
      <PortfolioRiskAllocator rows={makeUsAllocatorRows()} market="us" />,
    );

    const heatKpi = screen.getByTestId("allocator-kpi-heat");
    expect(heatKpi).toHaveAttribute("data-stress-severity", "normal");
    expect(heatKpi.className).toContain("bg-[var(--al-surface-elevated)]");

    // -3% Gap Shock across 4 US setups breaches 5% cap into amber severity
    fireEvent.click(screen.getByTestId("allocator-stress-3"));
    expect(heatKpi).toHaveAttribute("data-stress-breach", "true");
    expect(heatKpi).toHaveAttribute("data-stress-severity", "amber");
    expectTokens(heatKpi, SOLID_AMBER_TOKENS);

    // -5% Tail Shock breaches further into crimson/rose solid opaque alert surface
    fireEvent.click(screen.getByTestId("allocator-stress-5"));
    expect(heatKpi).toHaveAttribute("data-stress-breach", "true");
    expect(heatKpi).toHaveAttribute("data-stress-severity", "crimson");
    expectTokens(heatKpi, SOLID_ROSE_TOKENS);
  });

  it("11. enforces solid brushed-gold active contrast across Account, Risk, Scope, Stress presets and heat-scaled badge", () => {
    render(
      <PortfolioRiskAllocator rows={makeUsAllocatorRows()} market="us" />,
    );

    const acct25k = screen.getByTestId("allocator-account-preset-25000");
    const risk1 = screen.getByTestId("allocator-risk-pct-1");
    const risk2 = screen.getByTestId("allocator-risk-pct-2");
    const scopeDir = screen.getByTestId("allocator-scope-directional");
    const scopeAll = screen.getByTestId("allocator-scope-all");
    const stress0 = screen.getByTestId("allocator-stress-0");
    const stress3 = screen.getByTestId("allocator-stress-3");

    for (const activeBtn of [acct25k, risk1, scopeDir, stress0]) {
      expect(activeBtn).toHaveAttribute("data-active", "true");
      expectTokens(activeBtn, SOLID_GOLD_ACTIVE_TOKENS);
      expect(activeBtn.className).not.toContain("al-chip-btn");
    }

    // Raise risk to 2% across 4 setups (8% raw > 5% cap) -> triggers brushed-gold heat-scaled badge
    fireEvent.click(risk2);
    expectTokens(risk2, SOLID_GOLD_ACTIVE_TOKENS);
    const heatScaledBadge = screen.getByTestId("allocator-heat-scaled-badge");
    expectTokens(heatScaledBadge, SOLID_GOLD_ACTIVE_TOKENS);

    // Toggle Scope and Stress -> new active pills receive solid brushed-gold standard
    fireEvent.click(scopeAll);
    expectTokens(scopeAll, SOLID_GOLD_ACTIVE_TOKENS);
    fireEvent.click(stress3);
    expectTokens(stress3, SOLID_GOLD_ACTIVE_TOKENS);
  });

  it("12. sizes US USD positions accurately across account & risk presets while updating brushed-gold active state", () => {
    render(
      <PortfolioRiskAllocator
        rows={makeUsAllocatorRows().slice(0, 2)}
        market="us"
      />,
    );

    // Default US $25k / 1% ($250 risk/trade): NVDA ($200/$190) -> 25 sh, MSFT ($450/$425) -> 10 sh
    expect(screen.getByTestId("allocator-kpi-account")).toHaveTextContent("$25,000");
    expect(screen.getByTestId("allocator-kpi-account-subtext")).toHaveTextContent(
      "USD · Cash-capped",
    );
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent("25 sh");
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent("10 sh");

    // Switch to $50k preset -> NVDA doubles to 50 sh, MSFT doubles to 20 sh
    const acct50k = screen.getByTestId("allocator-account-preset-50000");
    fireEvent.click(acct50k);
    expectTokens(acct50k, SOLID_GOLD_ACTIVE_TOKENS);
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent("50 sh");
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent("20 sh");

    // Lower risk to 0.5% ($250 risk/trade on $50k) -> returns cleanly to 25 sh / 10 sh
    const risk05 = screen.getByTestId("allocator-risk-pct-0.5");
    fireEvent.click(risk05);
    expectTokens(risk05, SOLID_GOLD_ACTIVE_TOKENS);
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent("25 sh");
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent("10 sh");
  });

  it("13. supports HKEX board-lot sizing mode with HKEX Rule 501 badge and solid opaque amber Below 1 lot status pill", () => {
    render(
      <PortfolioRiskAllocator rows={makeHkAllocatorRows()} market="hk" />,
    );

    expect(screen.getByTestId("allocator-hkex-tick-badge")).toHaveTextContent(
      "HKEX Rule 501 Ticks",
    );
    expect(screen.getByTestId("allocator-kpi-account-subtext")).toHaveTextContent(
      "HKD · Board-lot safe",
    );
    expectTokens(
      screen.getByTestId("allocator-account-preset-250000"),
      SOLID_GOLD_ACTIVE_TOKENS,
    );

    // 9988.HK sizes to 500 sh (5 lots); 0700.HK shows solid opaque amber Below 1 lot pill
    expect(screen.getByTestId("allocator-row-9988.HK")).toHaveTextContent(
      "500 sh(5 lots)",
    );
    const belowLotBadge = screen.getByTestId("allocator-below-lot-badge-0700.HK");
    expect(belowLotBadge).toHaveTextContent("Below 1 lot (min HK$52,000)");
    expectTokens(belowLotBadge, SOLID_AMBER_TOKENS);

    // Raising HK account to HK$500k sizes 0700.HK into 100 sh (1 lot)
    const hk500k = screen.getByTestId("allocator-account-preset-500000");
    fireEvent.click(hk500k);
    expectTokens(hk500k, SOLID_GOLD_ACTIVE_TOKENS);
    expect(screen.getByTestId("allocator-row-0700.HK")).toHaveTextContent(
      "100 sh(1 lot)",
    );
  });

  it("14. renders concise helper & disclaimer copy plus solid opaque FX equivalent strip and desktop table header", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue({
      pair: "USDHKD",
      rate: 7.78,
      inverse_rate: 1 / 7.78,
      as_of: "2026-12-20T09:00:00Z",
      source: "yfinance",
      cached: false,
    });
    render(
      <PortfolioRiskAllocator rows={makeUsAllocatorRows()} market="us" />,
    );

    expect(
      screen.getByText("Stress-test overnight gap slippage"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Sized from desk technical stops only · math helper, not financial advice.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("allocator-stress-3"));
    expect(screen.getByText("-3% gap slippage beyond stops")).toBeInTheDocument();

    // Solid opaque FX equivalent strip (no /70 background opacity)
    const fxStrip = await screen.findByTestId("allocator-fx-equiv");
    expect(fxStrip.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(fxStrip.className).not.toContain("/70");

    // Solid opaque desktop thead row (no /80 background opacity)
    const theadRow = screen
      .getByTestId("allocator-desktop-table")
      .querySelector("thead tr") as HTMLElement;
    expect(theadRow.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(theadRow.className).not.toContain("/80");

    // Concise zero-match empty filter copy
    fireEvent.change(screen.getByTestId("allocator-search-input"), {
      target: { value: "NOMATCH" },
    });
    expect(screen.getByTestId("allocator-table-empty")).toHaveTextContent(
      "0 of 4 listed match · basket totals remain active.",
    );
  });

  it("15. enforces mobile 390x844 overflow guards (min-w-0 max-w-full flex-wrap) across PortfolioRiskAllocator toolbars and chips", () => {
    render(
      <PortfolioRiskAllocator rows={makeUsAllocatorRows()} market="us" />,
    );

    const section = screen.getByTestId("portfolio-risk-allocator");
    const stressGroup = screen.getByTestId("allocator-stress-toggle");
    const controls = screen.getByTestId("allocator-table-controls");
    const riskGroup = screen.getByRole("group", {
      name: "Allocator risk per trade",
    });
    const scopeGroup = screen.getByRole("group", {
      name: "Candidate signal scope",
    });

    expect(section.className).toContain("min-w-0");
    expect(section.className).toContain("max-w-full");
    expect(section.className).toContain("overflow-hidden");

    for (const group of [stressGroup, riskGroup, scopeGroup]) {
      expect(group.className).toContain("min-w-0");
      expect(group.className).toContain("max-w-full");
      expect(group.className).toContain("flex-wrap");
    }

    expect(controls.className).toContain("al-print-hide");
    expect(controls.className).toContain("print:hidden");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");

    const mobileCards = screen.getByTestId("allocator-mobile-cards");
    const firstMobileCard = within(mobileCards).getByTestId(
      "allocator-mobile-row-NVDA",
    );
    expect(firstMobileCard.className).toContain("min-w-0");
    expect(firstMobileCard.className).toContain("max-w-full");
  });
});

// ── 3. Combined Cross-Component DOM & Source Craft / Privacy Guards (5 tests) ─

describe("Combined FactorAngleMatrix + PortfolioRiskAllocator DOM & source guards", () => {
  it("16. enforces ZERO translucent emerald/amber/red/rose /10 or /15 backgrounds across both sources and rendered DOMs", async () => {
    const genericTranslucentBgRe = /\bbg-(?:emerald|amber|rose|red|green)-\d+\/\d+\b/;

    for (const relPath of COMPONENT_PATHS) {
      const source = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      for (const banned of FORBIDDEN_TRANSLUCENT_TOKENS) {
        expect(source).not.toContain(banned);
      }
      expect(source).not.toMatch(genericTranslucentBgRe);
    }

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-24",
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
      ],
    });
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <div>
        <FactorAngleMatrix
          {...buildFactorProps({
            cards: makeFactorCards({
              peRatio: 52.0,
              valueSignal: "NEUTRAL",
              valueConviction: 2,
              includeSources: false,
            }),
            priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 52.0, currency: "USD" },
          })}
        />
        <PortfolioRiskAllocator rows={makeUsAllocatorRows()} market="us" />
      </div>,
    );

    const skipBtn = await screen.findByTestId("allocator-skip-earnings-btn");
    fireEvent.click(screen.getByTestId("allocator-stress-5"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("factor-matrix-copy-btn"));
      await Promise.resolve();
    });
    fireEvent.click(skipBtn);

    for (const banned of FORBIDDEN_TRANSLUCENT_TOKENS) {
      expect(container.innerHTML).not.toContain(banned);
    }
    expect(container.innerHTML).not.toMatch(genericTranslucentBgRe);
  });

  it("17. enforces 100% ZERO .al-glass and ZERO backdrop-blur across both component sources and rendered DOMs", () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const relPath of COMPONENT_PATHS) {
      const source = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(source).not.toMatch(glassRe);
      expect(source).not.toMatch(blurRe);
    }

    const { container } = render(
      <div>
        <FactorAngleMatrix {...buildFactorProps()} />
        <PortfolioRiskAllocator rows={makeUsAllocatorRows()} market="us" />
      </div>,
    );

    expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
    expect(container.innerHTML).not.toMatch(glassRe);
    expect(container.innerHTML).not.toMatch(blurRe);
  });

  it("18. enforces ZERO nested interactive controls (a button, button a, a a, button button) across both rendered components", () => {
    const { container } = render(
      <div>
        <FactorAngleMatrix {...buildFactorProps()} />
        <PortfolioRiskAllocator rows={makeUsAllocatorRows()} market="us" />
      </div>,
    );

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });

  it("19. enforces ZERO synchronous setState calls inside useEffect across FactorAngleMatrix.tsx and PortfolioRiskAllocator.tsx", () => {
    const factorSource = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/FactorAngleMatrix.tsx"),
        "utf8",
      ),
    );
    const factorEffects = extractUseEffectBodies(factorSource);
    expect(factorEffects.length).toBeGreaterThanOrEqual(1);
    for (const body of factorEffects) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    const allocatorSource = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/PortfolioRiskAllocator.tsx"),
        "utf8",
      ),
    );
    const allocatorEffects = extractUseEffectBodies(allocatorSource);
    expect(allocatorEffects.length).toBeGreaterThanOrEqual(1);
    for (const body of allocatorEffects) {
      const syncBody = stripNestedArrowBlocks(body);
      expect(syncBody).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("20. enforces ZERO duplicate checkmarks (no double glyph and no SVG+literal ✓ pairing) and ZERO private paths/handles", async () => {
    const doubleCheck = ["✓", "✓"].join("");

    for (const relPath of COMPONENT_PATHS) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(doubleCheck);
    }

    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { container } = render(
      <div>
        <FactorAngleMatrix {...buildFactorProps()} />
        <PortfolioRiskAllocator
          rows={makeUsAllocatorRows().slice(0, 2)}
          market="us"
        />
      </div>,
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("factor-matrix-copy-btn"));
      fireEvent.click(screen.getByTestId("factor-matrix-save-note-btn"));
      fireEvent.click(screen.getByTestId("allocator-save-note-btn"));
      fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
      await Promise.resolve();
    });

    const buttons = Array.from(container.querySelectorAll("button"));
    for (const btn of buttons) {
      const text = btn.textContent ?? "";
      expect(text).not.toContain(doubleCheck);
      // Never pair a Lucide <Check /> SVG icon with a literal "✓" glyph in the same button
      if (btn.querySelector("svg") !== null) {
        expect(text).not.toContain("✓");
      }
    }
  });
});
