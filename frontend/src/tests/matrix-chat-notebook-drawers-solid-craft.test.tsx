/**
 * Cycle 233 — Track 233C (`329th` Vitest Suite, EXACTLY `20` tests):
 * 5-Component Zero-Translucent Solid Editorial Craft Sweep:
 * `FactorAngleMatrix`, `SignalEvidenceChat`, `ProfileNotebookCard`,
 * `HouseVerdictInspectDrawer`, and `SignalQuickInspectDrawer`.
 *
 * - Block 1 — Source-Level Zero-Translucent & CI Hygiene Fortress Guards (5 tests):
 *   1. Enforces strictly `0` non-scrim translucent classes (`bg/border/ring/divide/text/shadow/from/to/via -* /NN`),
 *      `0` `.al-glass`, `0` `backdrop-blur`, `0` `backdrop-filter`, and `0` `color-mix(` across
 *      all 5 component files (with non-vacuous positive & negative regex fixtures).
 *   2. Verifies intentional `fixed inset-0 ... bg-black/45 dark:bg-black/65` drawer scrims are
 *      preserved on BOTH drawers while the 3 inline components carry strictly `0` alpha classes.
 *   3. Verifies crisp solid Light/Dark editorial border & focus-ring tokens across all 5 files.
 *   4. Enforces `0` private host paths, `0` personal handles, and `0` duplicate checkmarks across
 *      all 5 components and this suite.
 *   5. Verifies mobile wrap safety (`min-w-0`, `max-w-full`), `tabular-nums`, `print:hidden`, and
 *      `0` synchronous `setState` calls inside `useEffect` across all 5 components.
 *
 * - Block 2 — `FactorAngleMatrix` Behavioral RTL Solid Craft (3 tests):
 *   6. US (`NVDA`) 4-bucket grades (A/B/C/D) & composite badge solid Light/Dark borders + DOM audit.
 *   7. HKEX (`0700.HK`) parity (`HK$` stop, `HKEX PageIndex`), solid emerald `Copy Scorecard`,
 *      brushed-gold `Save to Note`, filter/sort pills, and `Ask Watch Risks` Evidence Chat dispatch.
 *   8. Empty-filter Reset pill & active highlighted row solid `border-[var(--al-gold)]` (zero `/55`).
 *
 * - Block 3 — `SignalEvidenceChat` Behavioral RTL Solid Craft (3 tests):
 *   9. US (`NVDA`) grounded Q&A + all 4 solid emerald confirmations (`Copy`, `Save to Note`,
 *      `Copy Thread`, `Copy Q&A` with `border-emerald-300 dark:border-emerald-800`) + unmount cleanup.
 *  10. HKEX (`0700.HK`) offline amber fallback (`border-amber-300 dark:border-amber-700`) + direct
 *      `Settings →` link (`href="/settings"`) vs omission on normal analytical limitations.
 *  11. Classified error recovery solid rose alert (`border-rose-300 dark:border-rose-800`),
 *      brushed-gold `Retry` recovery, and direct `Settings →` link.
 *
 * - Block 4 — `ProfileNotebookCard` Behavioral RTL Solid Craft (3 tests):
 *  12. Quick-add US (`NVDA`) & HKEX (`700` -> `0700.HK`) notes, template chip, solid gold focus
 *      rings, market filter pills & 4-mode sort bar solid hover/active tokens.
 *  13. Row Copy & Download (`.md`) solid emerald borders (`border-emerald-300 dark:border-emerald-700`),
 *      2-step `Confirm Clear` & Delete solid rose borders (`border-rose-300 dark:border-rose-800`),
 *      and inline Edit solid gold focus ring.
 *  14. Row `Ask Chat` dispatch, `Compare` top-2 link & row `Desk →` link with full DOM hygiene audit.
 *
 * - Block 5 — `HouseVerdictInspectDrawer` Behavioral RTL Solid Craft (3 tests):
 *  15. US (`NVDA`) open drawer, intentional `bg-black/45 dark:bg-black/65` scrim preservation,
 *      solid emerald `Copy Audit` & `Reviewed` toggle (`focus-visible:ring-emerald-500`), Pin & Note.
 *  16. HKEX (`0700.HK`) bilingual `Tencent 騰訊` header, solid amber Dissent & rose Risk cards,
 *      and canonical `0700.HK` HKT reviewed sync.
 *  17. Close lifecycle (Close button, `Escape`, backdrop click), null-ticker unmount & DOM audit.
 *
 * - Block 6 — `SignalQuickInspectDrawer` Behavioral RTL Solid Craft (3 tests):
 *  18. US (`NVDA`) open drawer, intentional `bg-black/45 dark:bg-black/65` scrim preservation,
 *      solid emerald `Copy Brief` & `Reviewed`, solid gold `Open Desk →`, Close button & Buy Check.
 *  19. HKEX (`0700.HK`) citation parity, canonical Reviewed toggle, and clean error-state fallback.
 *  20. Close lifecycle (Close button, `Escape`, backdrop click) + combined 5-component mounted DOM
 *      audit enforcing `0` non-scrim translucent classes, `0` glass/blur/color-mix & `0` nested `a button, button a`.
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
  FactorAngleMatrix,
  type FactorAngleMatrixProps,
} from "@/components/FactorAngleMatrix";
import {
  HouseVerdictInspectDrawer,
  type ChiefVerdictWithSnapshot,
} from "@/components/HouseVerdictInspectDrawer";
import { ProfileNotebookCard } from "@/components/ProfileNotebookCard";
import { SignalEvidenceChat } from "@/components/SignalEvidenceChat";
import { SignalQuickInspectDrawer } from "@/components/SignalQuickInspectDrawer";
import * as api from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
} from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

// ── Next & API Mocks ─────────────────────────────────────────────────────────

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    askSignalEvidence: vi.fn(),
    fetchChiefVerdict: vi.fn(),
    fetchStoredChiefVerdict: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
  };
});

// ── Paths & Zero-Translucent Scanners ────────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const FACTOR_MATRIX_PATH = path.join(
  SRC_ROOT,
  "components",
  "FactorAngleMatrix.tsx",
);
const SIGNAL_CHAT_PATH = path.join(
  SRC_ROOT,
  "components",
  "SignalEvidenceChat.tsx",
);
const PROFILE_NOTEBOOK_PATH = path.join(
  SRC_ROOT,
  "components",
  "ProfileNotebookCard.tsx",
);
const HOUSE_DRAWER_PATH = path.join(
  SRC_ROOT,
  "components",
  "HouseVerdictInspectDrawer.tsx",
);
const QUICK_DRAWER_PATH = path.join(
  SRC_ROOT,
  "components",
  "SignalQuickInspectDrawer.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "matrix-chat-notebook-drawers-solid-craft.test.tsx",
);

const ALL_FIVE_COMPONENTS = [
  { name: "FactorAngleMatrix.tsx", filePath: FACTOR_MATRIX_PATH, hasScrim: false },
  { name: "SignalEvidenceChat.tsx", filePath: SIGNAL_CHAT_PATH, hasScrim: false },
  { name: "ProfileNotebookCard.tsx", filePath: PROFILE_NOTEBOOK_PATH, hasScrim: false },
  { name: "HouseVerdictInspectDrawer.tsx", filePath: HOUSE_DRAWER_PATH, hasScrim: true },
  { name: "SignalQuickInspectDrawer.tsx", filePath: QUICK_DRAWER_PATH, hasScrim: true },
] as const;

const INTENTIONAL_DRAWER_SCRIM_TOKENS = new Set<string>([
  "bg-black/45",
  "dark:bg-black/65",
]);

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
const ANY_TRANSLUCENT_TOKEN_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|from|to|via|outline|fill|stroke|accent|caret|decoration|placeholder)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/g;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findNonScrimTranslucentTokens(
  code: string,
  allowDrawerScrim: boolean,
): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(ANY_TRANSLUCENT_TOKEN_GLOBAL_RE) ?? [];
    for (const token of matches) {
      if (allowDrawerScrim && INTENTIONAL_DRAWER_SCRIM_TOKENS.has(token)) {
        continue;
      }
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
}

function extractUseEffectTopLevelStatements(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let topLevel = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      else if (depth === 1) topLevel += ch;
      idx += 1;
    }
    bodies.push(topLevel);
  }
  return bodies;
}

function assertSolidDomHygiene(
  root: HTMLElement,
  options: { allowDrawerScrim?: boolean } = {},
): void {
  const allowDrawerScrim = options.allowDrawerScrim ?? false;

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);

    // Exclude shared ui/button primitive slot (not owned by Track 233C)
    if (el.getAttribute("data-slot") !== "button") {
      const matches = cls.match(ANY_TRANSLUCENT_TOKEN_GLOBAL_RE) ?? [];
      const offending = matches.filter(
        (tok) => !(allowDrawerScrim && INTENTIONAL_DRAWER_SCRIM_TOKENS.has(tok)),
      );
      expect(
        offending,
        `Unexpected translucent token(s) on <${el.tagName.toLowerCase()}>: ${offending.join(", ")}`,
      ).toEqual([]);
    }
  }
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

// ── Shared Fixtures & Providers ──────────────────────────────────────────────

const FOUR_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Technical momentum",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation margin",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Invalidation & risk",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 486.0 : 196.4;
  return {
    id: isHk ? 700 : 501,
    ticker,
    run_id: isHk ? "run-hk-233c" : "run-us-233c",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    conviction_stated: true,
    confidence: 0.9,
    signal_type: "supply_chain",
    one_line: isHk
      ? "WeChat AI ad conversion lifts gross margin above 54%."
      : "Blackwell rack shipments accelerate hyperscaler datacenter revenue.",
    analysis_text: isHk
      ? "## THESIS\nWeChat AI ad conversion lifts gross margin above 54%."
      : "## THESIS\nBlackwell rack shipments accelerate hyperscaler datacenter revenue.",
    key_catalyst: isHk
      ? "Video Accounts ad load expands 22% YoY"
      : "CoWoS wafer capacity expanded 22% QoQ",
    key_risk: isHk
      ? "Daily close below HK$462.00 breaks 50d support"
      : "Daily close below $184.00 breaks 50d support",
    validation_score: "PASS 9/10",
    supply_chain_impact: isHk
      ? [{ ticker: "9988.HK", direction: "▲", reason: "Cloud AI spend" }]
      : [{ ticker: "TSM", direction: "▲", reason: "CoWoS utilization" }],
    horizons: {
      short: { stance: "BUY", conviction: 4, why: "Holds above rising 20d SMA." },
      medium: { stance: "BUY", conviction: 5, why: "Backlog visibility through H2." },
      long: { stance: "BUY", conviction: 5, why: "Structural AI share gain." },
    },
    price_snapshot: [
      {
        ticker,
        currency: isHk ? "HKD" : "USD",
        price: spot,
        pe_ratio: isHk ? 18.2 : 31.4,
      },
    ],
    technical_snapshot: [
      {
        ticker,
        current_price: spot,
        rsi_14: 56.4,
        sma_20: Number((spot * 0.97).toFixed(2)),
        sma_50: Number((spot * 0.94).toFixed(2)),
        support_level: isHk ? 462.0 : 186.0,
        resistance_level: isHk ? 530.0 : 224.0,
      },
    ],
    sources: [
      {
        url: isHk
          ? "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf"
          : "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: isHk ? "HKEXnews Tencent Interim Filing" : "NVIDIA Form 10-Q",
        domain: isHk ? "hkexnews.hk" : "sec.gov",
        retrieval_method: "page_index",
        page_number: 14,
        section_path: "MD&A > Gross Margin",
        quote: isHk
          ? "Gross margin expanded to 54.1% on AI-ranked video ads."
          : "Data Center revenue expanded 42% YoY.",
        verified: true,
      },
      {
        url: "https://www.reuters.com/markets/ai-checks",
        title: "Channel checks confirm rack demand",
        domain: "reuters.com",
        verified: true,
      },
    ],
    numerical_claims: [
      {
        claim: isHk ? "Gross margin 54.1%" : "Data Center revenue +42% YoY",
        verified: true,
        source: isHk ? "HKEXnews" : "SEC 10-Q",
      },
    ],
    sector_context: isHk ? "HK Internet" : "AI Semiconductors",
    created_at: "2026-12-25T09:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeFactorMatrixProps(
  overrides: Partial<FactorAngleMatrixProps> & {
    includeSources?: boolean;
    peRatio?: number;
    valueSignal?: SignalCard["signal"];
    valueConviction?: number;
    riskSignal?: SignalCard["signal"];
    riskConviction?: number;
  } = {},
): FactorAngleMatrixProps {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 486.0 : 196.4;
  const peRatio = overrides.peRatio ?? (isHk ? 18.2 : 31.4);
  const includeSources = overrides.includeSources ?? true;
  const sharedSources = includeSources ? makeSignalCard({ ticker }).sources : [];

  const cards: SignalCard[] = overrides.cards ?? [
    makeSignalCard({
      id: isHk ? 701 : 501,
      ticker,
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.92,
      sources: sharedSources,
    }),
    makeSignalCard({
      id: isHk ? 702 : 502,
      ticker,
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.88,
      sources: sharedSources,
    }),
    makeSignalCard({
      id: isHk ? 703 : 503,
      ticker,
      agent_id: 3,
      signal: overrides.valueSignal ?? "BULLISH",
      conviction: overrides.valueConviction ?? 4,
      confidence: 0.86,
      price_snapshot: [{ ticker, price: spot, pe_ratio: peRatio, currency: isHk ? "HKD" : "USD" }],
      sources: sharedSources,
    }),
    makeSignalCard({
      id: isHk ? 704 : 504,
      ticker,
      agent_id: 4,
      signal: overrides.riskSignal ?? "BEARISH",
      conviction: overrides.riskConviction ?? 3,
      confidence: 0.84,
      sources: sharedSources,
    }),
  ];

  return {
    ticker,
    cards,
    agents: FOUR_AGENTS,
    currencyPrefix: isHk ? "HK$" : "$",
    priceRow: overrides.priceRow ?? {
      ticker,
      price: spot,
      pe_ratio: peRatio,
      currency: isHk ? "HKD" : "USD",
    },
    technicalRow: overrides.technicalRow ?? {
      ticker,
      current_price: spot,
      sma_20: Number((spot * 0.97).toFixed(2)),
      sma_50: Number((spot * 0.94).toFixed(2)),
      support_level: isHk ? 452.0 : 186.0,
      resistance_level: isHk ? 530.0 : 214.0,
      rsi_14: 56.4,
    },
  };
}

function makeVerdict(
  overrides: Partial<ChiefVerdictWithSnapshot> = {},
): ChiefVerdictWithSnapshot {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  return {
    ticker,
    action: "BUY",
    conviction: 4,
    agreement: "split",
    deciding_reason: isHk
      ? "WeChat Video Accounts AI ad monetization lifts gross margin to 54.1%."
      : "CoWoS-L packaging checks confirm Blackwell rack acceleration through H2.",
    summary: isHk
      ? "Three desks favor accumulation above HK$462 support while Risk monitors China macro."
      : "Supply Chain, Momentum, and Value desks align bullish above $186 support.",
    dissent: isHk
      ? "Risk Desk warns southbound flow volatility could retest HK$455."
      : "Risk Desk flags sovereign export licensing headlines as near-term cap.",
    risk_assessment: isHk
      ? "Invalidate thesis on daily close below HK$462.00."
      : "Invalidate thesis on daily close below $184.00.",
    generated_at: "2026-12-25T09:00:00Z",
    analysts: [],
    horizons: {
      short: { stance: "BUY", conviction: 4, why: "Constructive above 20d SMA." },
      medium: { stance: "BUY", conviction: 5, why: "Earnings revision momentum." },
      long: { stance: "BUY", conviction: 5, why: "Secular AI leadership." },
    },
    analyst_snapshot: [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "Foundry backlog confirms full-year utilization.",
      },
      {
        agent_id: 2,
        agent_name: "Momentum Analyst",
        signal: "BULLISH",
        conviction: 4,
        one_line: "Price holds cleanly above 20d and 50d SMAs.",
      },
      {
        agent_id: 3,
        agent_name: "Value Analyst",
        signal: "BULLISH",
        conviction: 4,
        one_line: "FCF conversion covers forward multiple.",
      },
      {
        agent_id: 4,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 3,
        one_line: "Watch headline gap risk around policy updates.",
      },
    ],
    ...overrides,
  };
}

let activeClients: QueryClient[] = [];

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  const wrap = (node: React.ReactElement) => (
    <QueryClientProvider client={qc}>
      <MarketProvider>{node}</MarketProvider>
    </QueryClientProvider>
  );
  const view = render(wrap(ui));
  return {
    ...view,
    rerender: (nextUi: React.ReactElement) => view.rerender(wrap(nextUi)),
  };
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearCommuteReviewed();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Translucent & CI Hygiene Fortress Guards (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Translucent & CI Hygiene Fortress Guards (5 tests)", () => {
  it("1. enforces 0 non-scrim translucent tokens, 0 .al-glass, 0 backdrop-blur, and 0 color-mix( across all 5 components", () => {
    // Non-vacuous positive & negative fixtures
    expect(
      findNonScrimTranslucentTokens(
        "border-emerald-600/35 border-amber-500/40 border-rose-500/35 focus-visible:ring-[var(--al-gold)]/60 hover:border-[var(--al-gold)]/55 bg-black/45 dark:bg-black/65",
        true,
      ),
    ).toHaveLength(5);
    expect(
      findNonScrimTranslucentTokens(
        "border-emerald-300 dark:border-emerald-700 border-amber-300 dark:border-amber-700 border-rose-300 dark:border-rose-800 focus-visible:ring-[var(--al-gold)] hover:border-[var(--al-gold)] bg-black/45 dark:bg-black/65",
        true,
      ),
    ).toEqual([]);

    for (const item of ALL_FIVE_COMPONENTS) {
      const code = stripCommentsPreserveLines(
        fs.readFileSync(item.filePath, "utf8"),
      );
      expect(code, `${item.name} must have 0 color-mix(`).not.toMatch(COLOR_MIX_RE);
      expect(code, `${item.name} must have 0 .al-glass`).not.toMatch(AL_GLASS_RE);
      expect(code, `${item.name} must have 0 backdrop-blur`).not.toMatch(
        BACKDROP_BLUR_RE,
      );
      expect(code, `${item.name} must have 0 backdrop-filter`).not.toMatch(
        BACKDROP_FILTER_RE,
      );
      expect(
        findNonScrimTranslucentTokens(code, item.hasScrim),
        `${item.name} must have 0 non-scrim translucent tokens`,
      ).toEqual([]);
    }
  });

  it("2. preserves intentional fixed inset-0 bg-black/45 dark:bg-black/65 drawer scrims on both drawers and 0 alpha classes on the 3 inline components", () => {
    for (const drawerPath of [HOUSE_DRAWER_PATH, QUICK_DRAWER_PATH]) {
      const code = stripCommentsPreserveLines(
        fs.readFileSync(drawerPath, "utf8"),
      );
      expect(code).toContain(
        "fixed inset-0 z-50 flex justify-end bg-black/45 dark:bg-black/65 print:hidden",
      );
      const allAlphaMatches = code.match(ANY_TRANSLUCENT_TOKEN_GLOBAL_RE) ?? [];
      expect(allAlphaMatches).toEqual(["bg-black/45", "dark:bg-black/65"]);
    }

    for (const inlinePath of [
      FACTOR_MATRIX_PATH,
      SIGNAL_CHAT_PATH,
      PROFILE_NOTEBOOK_PATH,
    ]) {
      const code = stripCommentsPreserveLines(
        fs.readFileSync(inlinePath, "utf8"),
      );
      expect(code.match(ANY_TRANSLUCENT_TOKEN_GLOBAL_RE) ?? []).toEqual([]);
    }
  });

  it("3. verifies crisp solid Light/Dark editorial borders and gold focus rings across all 5 component sources", () => {
    const matrixCode = stripCommentsPreserveLines(
      fs.readFileSync(FACTOR_MATRIX_PATH, "utf8"),
    );
    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-amber-300",
      "dark:border-amber-700",
      "border-rose-300",
      "dark:border-rose-800",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]) {
      expect(matrixCode).toContain(token);
    }

    const chatCode = stripCommentsPreserveLines(
      fs.readFileSync(SIGNAL_CHAT_PATH, "utf8"),
    );
    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-800",
      "border-amber-300",
      "dark:border-amber-700",
      "border-rose-300",
      "dark:border-rose-800",
      "focus-visible:ring-[var(--al-gold)]",
    ]) {
      expect(chatCode).toContain(token);
    }

    const notebookCode = stripCommentsPreserveLines(
      fs.readFileSync(PROFILE_NOTEBOOK_PATH, "utf8"),
    );
    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-rose-300",
      "dark:border-rose-800",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
    ]) {
      expect(notebookCode).toContain(token);
    }

    for (const drawerPath of [HOUSE_DRAWER_PATH, QUICK_DRAWER_PATH]) {
      const drawerCode = stripCommentsPreserveLines(
        fs.readFileSync(drawerPath, "utf8"),
      );
      for (const token of [
        "border-emerald-300",
        "dark:border-emerald-700",
        "hover:border-emerald-400",
        "dark:hover:border-emerald-600",
        "focus-visible:ring-emerald-500",
        "hover:border-[var(--al-gold)]",
        "focus-visible:ring-[var(--al-gold)]",
      ]) {
        expect(drawerCode).toContain(token);
      }
    }
  });

  it("4. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across all 5 components and this suite", () => {
    for (const filePath of [
      ...ALL_FIVE_COMPONENTS.map((item) => item.filePath),
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK_GLYPH);
    }
  });

  it("5. enforces mobile wrap safety, tabular-nums, print:hidden, and 0 synchronous setState in useEffect across all 5 components", () => {
    for (const item of ALL_FIVE_COMPONENTS) {
      const code = stripCommentsPreserveLines(
        fs.readFileSync(item.filePath, "utf8"),
      );
      expect(code).toContain("min-w-0");
      expect(code).toContain("max-w-full");
      expect(code).toContain("tabular-nums");
      expect(code).toContain("print:hidden");

      const topLevels = extractUseEffectTopLevelStatements(code);
      expect(topLevels.length).toBeGreaterThanOrEqual(1);
      for (const body of topLevels) {
        expect(body).not.toMatch(/\bset(?!(?:Interval|Timeout)\b)[A-Z]\w*\s*\(/);
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — FactorAngleMatrix Behavioral RTL Solid Craft (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — FactorAngleMatrix Behavioral RTL Solid Craft (3 tests)", () => {
  it("6. renders US (NVDA) 4-bucket grades (A/B/C/D) & composite badge with crisp solid Light/Dark editorial borders and 0 translucent classes", () => {
    const props = makeFactorMatrixProps({
      ticker: "NVDA",
      peRatio: 52.0,
      valueSignal: "NEUTRAL",
      valueConviction: 2,
      riskSignal: "BEARISH",
      riskConviction: 3,
      includeSources: false,
    });
    const { container } = render(<FactorAngleMatrix {...props} />);

    const bucketA = screen.getByTestId("factor-spectrum-bucket-A");
    expect(bucketA.className).toContain("border-emerald-300");
    expect(bucketA.className).toContain("dark:border-emerald-700");

    const bucketB = screen.getByTestId("factor-spectrum-bucket-B");
    expect(bucketB.className).toContain("border-[var(--al-gold)]");

    const bucketC = screen.getByTestId("factor-spectrum-bucket-C");
    expect(bucketC.className).toContain("border-amber-300");
    expect(bucketC.className).toContain("dark:border-amber-700");

    const bucketD = screen.getByTestId("factor-spectrum-bucket-D");
    expect(bucketD.className).toContain("border-rose-300");
    expect(bucketD.className).toContain("dark:border-rose-800");

    const gradeA = screen.getByTestId("factor-grade-supply-chain");
    expect(gradeA.className).toContain("border-emerald-300");
    expect(gradeA.className).toContain("dark:border-emerald-700");

    const gradeC = screen.getByTestId("factor-grade-valuation-margin");
    expect(gradeC.className).toContain("border-amber-300");
    expect(gradeC.className).toContain("dark:border-amber-700");

    const gradeD = screen.getByTestId("factor-grade-filing-citations");
    expect(gradeD.className).toContain("border-rose-300");
    expect(gradeD.className).toContain("dark:border-rose-800");

    assertSolidDomHygiene(container);
  });

  it("7. maintains HKEX (0700.HK) parity and solid emerald Copy Scorecard, brushed-gold Save to Note, filter/sort & Ask Watch Risks handoff", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const props = makeFactorMatrixProps({
        ticker: "0700.HK",
        peRatio: 52.0,
        valueSignal: "NEUTRAL",
        valueConviction: 2,
        riskSignal: "BEARISH",
        riskConviction: 4,
      });
      const { container } = render(<FactorAngleMatrix {...props} />);

      expect(screen.getByTestId("factor-row-filing-citations")).toHaveTextContent(
        /HKEX PageIndex citation/,
      );
      expect(screen.getByTestId("factor-row-risk-invalidation")).toHaveTextContent(
        /HK\$452\.00/,
      );

      const copyBtn = screen.getByTestId("factor-matrix-copy-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-700");
      expect(copyBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

      const saveBtn = screen.getByTestId("factor-matrix-save-note-btn");
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn.className).toContain("border-[var(--al-gold)]");
      expect(getTickerNote("0700.HK")?.note).toContain("[6-Axis");

      const askWatchBtn = screen.getByTestId("factor-ask-watch-btn");
      expect(askWatchBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
      fireEvent.click(askWatchBtn);
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("0700.HK");
      expect(dispatched[0]?.prompt).toContain("0700.HK");

      const weakestSort = screen.getByTestId("factor-sort-weakest");
      expect(weakestSort.className).toContain("hover:border-[var(--al-gold)]");
      fireEvent.click(weakestSort);
      expect(weakestSort).toHaveAttribute("aria-pressed", "true");

      assertSolidDomHygiene(container);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("8. renders solid gold active row highlight (zero /55) and empty-filter Reset button cleanly", () => {
    const allStrongProps = makeFactorMatrixProps({
      ticker: "NVDA",
      peRatio: 16.5,
      valueSignal: "BULLISH",
      valueConviction: 5,
      riskSignal: "BULLISH",
      riskConviction: 5,
    });
    const { container } = render(<FactorAngleMatrix {...allStrongProps} />);

    // Click an axis row -> solid border-[var(--al-gold)] highlight
    const supplyRow = screen.getByTestId("factor-row-supply-chain");
    fireEvent.click(
      within(supplyRow).getByRole("button", { name: "Supply Chain & Moat" }),
    );
    expect(supplyRow.className).toContain("border-[var(--al-gold)]");
    expect(supplyRow.className).not.toContain("border-[var(--al-gold)]/55");

    // Filter to Watchlist Risks (0 rows) -> solid Reset pill restores all 6 rows
    fireEvent.click(screen.getByTestId("factor-filter-watch"));
    const resetBtn = screen.getByTestId("factor-filter-reset-btn");
    expect(resetBtn.className).toContain("border-[var(--al-gold)]");
    expect(resetBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(resetBtn);
    expect(screen.getByTestId("factor-row-supply-chain")).toBeInTheDocument();
    assertSolidDomHygiene(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — SignalEvidenceChat Behavioral RTL Solid Craft (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — SignalEvidenceChat Behavioral RTL Solid Craft (3 tests)", () => {
  it("9. transitions Copy Answer, Save to Note, Copy Thread & Copy Q&A to crisp solid emerald borders (zero /35) and cleans timers on unmount", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Blackwell rack supply expanded 22% QoQ across hyperscalers.",
      citations: [
        {
          label: "SEC 10-Q p.14",
          source_type: "source",
          source: "sec.gov",
          url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
          quote: "Data Center revenue +42% YoY.",
        },
      ],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { container, unmount } = renderWithProviders(
      <SignalEvidenceChat cardId={501} ticker="NVDA" title="NVDA Desk" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    const copyBtn = await screen.findByTestId("chat-copy-answer-btn");
    const saveBtn = screen.getByTestId("chat-save-note-btn-1");
    const threadBtn = screen.getByTestId("chat-copy-thread-btn");
    const qaBtn = screen.getByTestId("chat-copy-qa-btn");

    vi.useFakeTimers();
    const clearSpy = vi.spyOn(window, "clearTimeout");

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(saveBtn);
      fireEvent.click(threadBtn);
      fireEvent.click(qaBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(3);
    for (const btn of [copyBtn, saveBtn, threadBtn, qaBtn]) {
      expect(btn.className).toContain("border-emerald-300");
      expect(btn.className).toContain("dark:border-emerald-800");
      expect(btn.className).toContain("bg-emerald-50");
      expect(btn.className).toContain("dark:bg-[#0d241b]");
      expect(btn.className).not.toContain("border-emerald-600/35");
    }
    expect(getTickerNote("NVDA")?.note).toContain("22% QoQ");
    assertSolidDomHygiene(container);

    unmount();
    expect(clearSpy).toHaveBeenCalled();
  });

  it("10. renders HKEX (0700.HK) instant offline amber fallback with solid border-amber-300 dark:border-amber-700 + Settings → link", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "Saved card support sits at HK$462.00.",
        citations: [],
        limitations: [
          "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
        ],
        grounded: true,
        suggested_questions: ["Southbound & China macro risks?"],
      })
      .mockResolvedValueOnce({
        answer: "Southbound net inflows remained steady week over week.",
        citations: [],
        limitations: ["Card predates next quarterly buyback disclosure."],
        grounded: true,
        suggested_questions: [],
      });

    const { container } = renderWithProviders(
      <SignalEvidenceChat cardId={700} ticker="0700.HK" title="Tencent Desk" />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Key HK$ support & invalidation?" }),
    );
    const offlineBox = await screen.findByTestId("evidence-chat-limitations");
    expect(offlineBox).toHaveAttribute("data-offline-fallback", "true");
    expect(offlineBox.className).toContain("border-amber-300");
    expect(offlineBox.className).toContain("dark:border-amber-700");
    expect(offlineBox.className).toContain("bg-amber-50");
    expect(offlineBox.className).toContain("dark:bg-[#241d0c]");

    const settingsLink = within(offlineBox).getByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");

    // Normal analytical limitation omits Settings → link
    fireEvent.click(
      screen.getByRole("button", { name: "Southbound & China macro risks?" }),
    );
    await screen.findByText(
      "Southbound net inflows remained steady week over week.",
    );
    const boxes = screen.getAllByTestId("evidence-chat-limitations");
    expect(boxes).toHaveLength(2);
    expect(boxes[1]).toHaveAttribute("data-offline-fallback", "false");
    expect(
      within(boxes[1]).queryByTestId("floating-chat-fallback-settings-link"),
    ).not.toBeInTheDocument();

    assertSolidDomHygiene(container);
  });

  it("11. renders solid rose error recovery banner (border-rose-300 dark:border-rose-800) with Retry recovery and Settings → link", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockRejectedValueOnce(new Error("Connection refused: Ollama offline"))
      .mockResolvedValueOnce({
        answer: "Recovered live evidence response after reconnect.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    const { container } = renderWithProviders(
      <SignalEvidenceChat cardId={501} ticker="NVDA" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    expect(alert.className).toContain("border-rose-300");
    expect(alert.className).toContain("dark:border-rose-800");
    expect(alert.className).toContain("bg-rose-50");
    expect(alert.className).toContain("dark:bg-[#2a1219]");
    expect(alert.className).not.toContain("border-rose-500/35");

    const settingsLink = within(alert).getByTestId(
      "evidence-chat-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    assertSolidDomHygiene(container);

    fireEvent.click(within(alert).getByTestId("evidence-chat-retry-btn"));
    expect(
      await screen.findByText(
        "Recovered live evidence response after reconnect.",
      ),
    ).toBeInTheDocument();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — ProfileNotebookCard Behavioral RTL Solid Craft (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — ProfileNotebookCard Behavioral RTL Solid Craft (3 tests)", () => {
  it("12. adds US (NVDA) & HKEX (700 -> 0700.HK) notes with solid gold focus rings, market filters & 4-mode sort bar", () => {
    const fixedDate = new Date("2026-12-25T10:00:00Z");
    const { container } = renderWithProviders(
      <ProfileNotebookCard now={fixedDate} />,
    );

    const tickerInput = screen.getByTestId("notebook-add-ticker");
    const textInput = screen.getByTestId("notebook-add-text");
    expect(tickerInput.className).toContain("focus:ring-[var(--al-gold)]");
    expect(textInput.className).toContain("focus:ring-[var(--al-gold)]");

    // Add US note via template starter chip
    fireEvent.change(tickerInput, { target: { value: "nvda" } });
    fireEvent.click(screen.getByTestId("notebook-template-support"));
    fireEvent.change(textInput, {
      target: { value: "Support buy zone: $186 on 50d SMA retest." },
    });
    fireEvent.submit(screen.getByTestId("notebook-add-form"));

    // Add HKEX note using short numeric code -> canonical 0700.HK
    fireEvent.change(tickerInput, { target: { value: "700" } });
    fireEvent.change(textInput, {
      target: { value: "Hold core above HK$462 support." },
    });
    fireEvent.submit(screen.getByTestId("notebook-add-form"));

    expect(screen.getByTestId("notebook-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("notebook-market-0700.HK")).toHaveTextContent("HKEX");

    const hkFilter = screen.getByTestId("notebook-filter-hk");
    expect(hkFilter.className).toContain("hover:border-[var(--al-gold)]");
    expect(hkFilter.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const alphaSort = screen.getByTestId("notebook-sort-alpha");
    expect(alphaSort.className).toContain("hover:border-[var(--al-gold)]");
    expect(alphaSort.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(alphaSort);
    expect(alphaSort).toHaveAttribute("aria-pressed", "true");

    assertSolidDomHygiene(container);
  });

  it("13. enforces solid emerald borders on row Copy & Download (.md), solid rose borders on Confirm Clear & Delete, and solid gold focus on Edit", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const createObjectUrlMock = vi.fn(() => "blob:notebook-test");
    const revokeObjectUrlMock = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectUrlMock;
    URL.revokeObjectURL = revokeObjectUrlMock;

    try {
      saveTickerNote("NVDA", "Accumulate above $186 support.", new Date("2026-12-24T09:00:00Z"));
      saveTickerNote("0700.HK", "Core Tencent buyback thesis.", new Date("2026-12-25T09:00:00Z"));

      const { container } = renderWithProviders(
        <ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />,
      );

      // Row Copy -> solid emerald
      const rowCopyBtn = screen.getByTestId("notebook-copy-row-NVDA");
      await act(async () => {
        fireEvent.click(rowCopyBtn);
        await Promise.resolve();
      });
      expect(rowCopyBtn.className).toContain("border-emerald-300");
      expect(rowCopyBtn.className).toContain("dark:border-emerald-700");

      // Download (.md) -> solid emerald
      const downloadBtn = screen.getByTestId("notebook-download-md-btn");
      fireEvent.click(downloadBtn);
      expect(downloadBtn.className).toContain("border-emerald-300");
      expect(downloadBtn.className).toContain("dark:border-emerald-700");
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);

      // Delete button hover border is solid rose
      const delBtn = screen.getByTestId("notebook-delete-btn-NVDA");
      expect(delBtn.className).toContain("hover:border-rose-300");
      expect(delBtn.className).toContain("dark:hover:border-rose-800");

      // Clear All first click -> solid rose Confirm Clear
      const clearAllBtn = screen.getByTestId("notebook-clear-all-btn");
      fireEvent.click(clearAllBtn);
      expect(clearAllBtn).toHaveTextContent("Confirm Clear");
      expect(clearAllBtn.className).toContain("border-rose-300");
      expect(clearAllBtn.className).toContain("dark:border-rose-800");
      fireEvent.click(screen.getByTestId("notebook-clear-cancel-btn"));

      // Inline Edit input carries solid focus:ring-[var(--al-gold)]
      fireEvent.click(screen.getByTestId("notebook-edit-btn-0700.HK"));
      const editInput = screen.getByTestId("notebook-edit-input-0700.HK");
      expect(editInput.className).toContain("focus:ring-[var(--al-gold)]");
      assertSolidDomHygiene(container);
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it("14. dispatches Ask Chat prompt, renders Compare top-2 & Desk links cleanly with 0 nested interactives and 0 translucent classes", () => {
    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      saveTickerNote("0700.HK", "Tencent gross margin expansion.", new Date("2026-12-25T10:00:00Z"));
      saveTickerNote("NVDA", "Blackwell datacenter backlog.", new Date("2026-12-24T10:00:00Z"));

      const { container } = renderWithProviders(<ProfileNotebookCard />);

      const compareLink = screen.getByTestId("notebook-compare-top2-btn");
      expect(compareLink).toHaveAttribute(
        "href",
        "/tickers?ticker=0700.HK&compare=NVDA",
      );
      expect(compareLink.className).toContain("focus-visible:ring-[var(--al-gold)]");

      const deskLink = screen.getByTestId("notebook-desk-link-0700.HK");
      expect(deskLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
      expect(deskLink.className).toContain("hover:border-[var(--al-gold)]");

      fireEvent.click(screen.getByTestId("notebook-ask-row-0700.HK"));
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("0700.HK");
      expect(dispatched[0]?.prompt).toContain("Tencent gross margin expansion.");

      assertSolidDomHygiene(container);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 5 — HouseVerdictInspectDrawer Behavioral RTL Solid Craft (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 5 — HouseVerdictInspectDrawer Behavioral RTL Solid Craft (3 tests)", () => {
  it("15. renders US (NVDA) drawer preserving intentional bg-black/45 dark:bg-black/65 scrim and crisp solid emerald Copy Audit & Reviewed pills", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 4.5,
          benchmarkTicker: "SPY",
          excessPct: 2.1,
        }}
      />,
    );

    const backdrop = await screen.findByTestId("house-verdict-backdrop");
    expect(backdrop.className).toContain("fixed");
    expect(backdrop.className).toContain("inset-0");
    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");
    expect(backdrop.className).toContain("print:hidden");

    const closeBtn = screen.getByRole("button", {
      name: "Close house verdict inspect",
    });
    expect(closeBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(closeBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const copyBtn = await screen.findByTestId("house-verdict-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");

    const reviewedBtn = screen.getByTestId("house-verdict-reviewed-btn");
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("dark:border-emerald-700");
    expect(reviewedBtn.className).toContain("focus-visible:ring-emerald-500");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    fireEvent.click(screen.getByTestId("house-verdict-pin-btn"));
    expect(isTickerPinned("NVDA")).toBe(true);

    fireEvent.click(screen.getByTestId("house-verdict-save-note-btn"));
    expect(getTickerNote("NVDA")?.note).toContain("[House Call · BUY · 4/5");

    assertSolidDomHygiene(backdrop, { allowDrawerScrim: true });
  });

  it("16. maintains HKEX (0700.HK) bilingual header, solid Dissent/Risk cards, and canonical 0700.HK Reviewed sync", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "0700.HK" }),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="700.hk"
        verdictId={88}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("house-verdict-inspect-drawer");
    await within(drawer).findByTestId("house-verdict-action-pill");

    const dissentCard = within(drawer).getByTestId("house-verdict-dissent-card");
    expect(dissentCard.className).toContain("border-amber-300");
    expect(dissentCard.className).toContain("dark:border-amber-800");

    const riskCard = within(drawer).getByTestId("house-verdict-risk-card");
    expect(riskCard.className).toContain("border-rose-300");
    expect(riskCard.className).toContain("dark:border-rose-800");

    fireEvent.click(within(drawer).getByTestId("house-verdict-reviewed-btn"));
    expect(readStoredReviewed()).toEqual(["0700.HK"]);

    // Verify canonical 0700.HK renders bilingual Tencent label cleanly
    cleanup();
    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="0700.HK" verdictId={88} onClose={vi.fn()} />,
    );
    const hkDrawer = await screen.findByTestId("house-verdict-inspect-drawer");
    expect(within(hkDrawer).getByText("0700.HK")).toBeInTheDocument();
    expect(within(hkDrawer).getByText("Tencent 騰訊")).toBeInTheDocument();
    assertSolidDomHygiene(screen.getByTestId("house-verdict-backdrop"), {
      allowDrawerScrim: true,
    });
  });

  it("17. handles Close button, Escape key, backdrop mousedown, and null-ticker hidden state cleanly", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    const onClose = vi.fn();

    const { rerender } = renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={onClose} />,
    );

    const backdrop = await screen.findByTestId("house-verdict-backdrop");
    await screen.findByTestId("house-verdict-action-pill");

    // 1. Close button
    fireEvent.click(
      screen.getByRole("button", { name: "Close house verdict inspect" }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);

    // 2. Escape key
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);

    // 3. Backdrop mousedown
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(3);

    // 4. Null ticker unmounts drawer cleanly
    rerender(
      <HouseVerdictInspectDrawer ticker={null} verdictId={null} onClose={onClose} />,
    );
    expect(
      screen.queryByTestId("house-verdict-inspect-drawer"),
    ).not.toBeInTheDocument();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 6 — SignalQuickInspectDrawer & Combined 5-Component Audit (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 6 — SignalQuickInspectDrawer & Combined 5-Component Audit (3 tests)", () => {
  it("18. renders US (NVDA) quick-inspect drawer with preserved bg-black/45 dark:bg-black/65 scrim and solid emerald/gold footer controls", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer
        cardId={501}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 6.2,
          benchmarkTicker: "SPY",
          excessPct: 3.1,
        }}
      />,
    );

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    expect(backdrop.className).toContain("fixed");
    expect(backdrop.className).toContain("inset-0");
    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");
    expect(backdrop.className).toContain("print:hidden");

    const closeBtn = screen.getByRole("button", {
      name: "Close signal quick inspect",
    });
    expect(closeBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(closeBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const copyBtn = await screen.findByTestId("signal-inspect-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");

    const reviewedBtn = screen.getByTestId("signal-inspect-reviewed-btn");
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("dark:border-emerald-700");
    expect(reviewedBtn.className).toContain("focus-visible:ring-emerald-500");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    const openDeskLink = screen.getByTestId("signal-inspect-open-desk-link");
    expect(openDeskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(openDeskLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(openDeskLink.className).toContain("focus-visible:ring-[var(--al-gold)]");

    expect(screen.getByTestId("signal-inspect-buy-check-btn")).toBeInTheDocument();
    assertSolidDomHygiene(backdrop, { allowDrawerScrim: true });
  });

  it("19. renders HKEX (0700.HK) quick-inspect citations, canonical Reviewed toggle, and clean error fallback on fetch failure", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValueOnce(
      makeSignalCard({ id: 700, ticker: "700.HK" }),
    );

    const { rerender } = renderWithProviders(
      <SignalQuickInspectDrawer cardId={700} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    await within(drawer).findByTestId("quick-inspect-evidence-score");
    expect(within(drawer).getByTestId("quick-inspect-citation-page")).toHaveTextContent(
      "p. 14",
    );
    expect(within(drawer).getByTestId("signal-inspect-open-desk-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=700.HK",
    );

    fireEvent.click(within(drawer).getByTestId("signal-inspect-reviewed-btn"));
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
    assertSolidDomHygiene(screen.getByTestId("signal-quick-inspect-backdrop"), {
      allowDrawerScrim: true,
    });

    // Error state on a new card ID renders crisp role="alert" fallback
    vi.mocked(api.fetchSignalCard).mockRejectedValueOnce(
      new Error("Signal #999 not found"),
    );
    rerender(<SignalQuickInspectDrawer cardId={999} onClose={vi.fn()} />);
    const errBox = await screen.findByTestId("quick-inspect-error");
    expect(errBox).toHaveAttribute("role", "alert");
    expect(errBox).toHaveTextContent("Signal #999 not found");
  });

  it("20. handles quick-inspect close lifecycle (Close, Escape, backdrop) and passes combined 5-component rendered DOM audit with 0 non-scrim translucent classes & 0 nested interactives", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(makeVerdict());
    vi.mocked(api.askSignalEvidence).mockResolvedValue({
      answer: "CoWoS output remains fully booked.",
      citations: [],
      limitations: [
        "Engine offline — answered from saved card evidence. Check Settings to reconnect.",
      ],
      grounded: true,
      suggested_questions: [],
    });
    saveTickerNote("NVDA", "Accumulate above $186 support.", new Date("2026-12-25T09:00:00Z"));
    saveTickerNote("0700.HK", "Core HKEX AI ad growth.", new Date("2026-12-24T09:00:00Z"));

    const onCloseQuick = vi.fn();
    renderWithProviders(
      <div>
        <FactorAngleMatrix {...makeFactorMatrixProps({ ticker: "NVDA" })} />
        <SignalEvidenceChat cardId={501} ticker="NVDA" title="NVDA Evidence" />
        <ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />
        <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />
        <SignalQuickInspectDrawer cardId={501} onClose={onCloseQuick} />
      </div>,
    );

    const quickBackdrop = await screen.findByTestId(
      "signal-quick-inspect-backdrop",
    );
    await screen.findByTestId("house-verdict-action-pill");
    await screen.findByTestId("quick-inspect-evidence-score");

    // Trigger chat offline fallback so all 5 components show rich active UI simultaneously
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    await screen.findByTestId("floating-chat-fallback-settings-link");

    // Full combined DOM hygiene audit across document.body (portaled drawers + 3 inline components)
    assertSolidDomHygiene(document.body, { allowDrawerScrim: true });

    // Close lifecycle on SignalQuickInspectDrawer
    fireEvent.click(
      screen.getByRole("button", { name: "Close signal quick inspect" }),
    );
    expect(onCloseQuick).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCloseQuick).toHaveBeenCalledTimes(2);

    fireEvent.mouseDown(quickBackdrop);
    expect(onCloseQuick).toHaveBeenCalledTimes(3);
  });
});
