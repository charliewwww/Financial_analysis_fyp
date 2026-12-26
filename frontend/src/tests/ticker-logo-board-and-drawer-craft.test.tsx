/**
 * Cycle 253 — Track 253C (`389th` Vitest Suite, EXACTLY `20` tests):
 * Complete Universal Canonical `<TickerLogo />` Identity on `<TickerBoard />`
 * & `<SignalQuickInspectDrawer />` — Static 15-Layer CI Fortress, Privacy
 * Hygiene, US & HKEX Cache-Coalesced URLs, Graceful `onError` Monogram
 * Fallbacks, Heading Preservation & Full Control Coexistence.
 *
 * - Block 1 — Static Contract, 15-Layer CI Fortress & Privacy Audits (4 tests):
 *   1. Verifies `TickerBoard.tsx` & `SignalQuickInspectDrawer.tsx` import and
 *      render canonical `<TickerLogo />` cleanly (`md` beside `TickerBoard`
 *      `<h1>` in `flex min-w-0 items-center gap-3`; `sm` beside drawer `<h2>`
 *      in `flex min-w-0 items-center gap-2`) while `TickerLogo.tsx` stays
 *      `useEffect`-free.
 *   2. Passes Layers 1–12 static scan on `TickerBoard.tsx`,
 *      `SignalQuickInspectDrawer.tsx`, and `TickerLogo.tsx` (`0` `.al-glass`,
 *      `0` `backdrop-blur`, `0` `backdrop-filter`, `0` `color-mix(`, `0`
 *      non-scrim `/NN` or bracketed alpha) with non-vacuous regex proof fixtures.
 *   3. Passes Layers 13, 14 & 15 static security scan on `TickerBoard.tsx`,
 *      `SignalQuickInspectDrawer.tsx`, and `TickerLogo.tsx` (`0` `rgba`/`hsla`/
 *      hex-alpha/slash-alpha, `0` unsafe `href` schemes, `0` DOM sinks, `0`
 *      dynamic exec, `0` reverse-tabnabbing, `0` cleartext non-loopback `http://`,
 *      `0` `document.cookie =`, `0` wildcard `postMessage`) with non-vacuous proofs.
 *   4. Enforces privacy & copy hygiene (`0` host paths, `0` private handles,
 *      `0` double checkmarks) across all owned files and `TickerLogo.tsx`.
 *
 * - Block 2 — Rendered `<TickerBoard />` Canonical `<TickerLogo />` & Coexistence (8 tests):
 *   5. Renders decorative `md` (`32×32`) `<TickerLogo />` beside exact `<h1>`
 *      heading for US (`NVDA` & live switch to `MSFT`) targeting canonical
 *      `/api/v1/logos/NVDA` & `/api/v1/logos/MSFT`.
 *   6. Renders & coalesces HKEX tickers (`0700.HK` with bilingual name,
 *      `9988.HK`, and unpadded `700.hk` canonicalized to `/api/v1/logos/0700.HK`)
 *      with `data-market="hk"` and intact headings.
 *   7. Transitions gracefully on `onError` to solid editorial monogram fallbacks
 *      (US `NVDA` -> slate `NV`; HKEX `700.hk` -> brushed-gold `70`, `9988.HK`
 *      -> `99`) with zero console errors and recovers cleanly on ticker switch.
 *   8. Coexists cleanly with Board Coverage & Evidence pill
 *      (`ticker-board-coverage-pill` in both emerald `complete` & brushed-gold
 *      `partial` tiers) and omits hero logo when switching to `Sector` scope.
 *   9. Coexists cleanly with `Run board on NVDA` (`triggerBoardRun`) and inline
 *      `Refresh NVDA Now →` action when freshness gate requires refresh.
 *  10. Coexists cleanly with `TickerDeskJumpBar` Pin (`jump-bar-pin-btn`) and
 *      Note (`jump-bar-note-btn` / `ticker-note-popover`) across US & HKEX.
 *  11. Coexists cleanly with `Full Research Dossier` (`desk-tab-dossier`) and
 *      `House Verdict` (`Generate verdict` -> `fetchChiefVerdict`), keeping hero
 *      `<TickerLogo />` intact above the workspace tabs.
 *  12. Passes full live 15-Layer rendered DOM audit on `<TickerBoard />` across
 *      US live-image and HKEX `onError`-fallback states.
 *
 * - Block 3 — Rendered `<SignalQuickInspectDrawer />` Canonical `<TickerLogo />` & Coexistence (8 tests):
 *  13. Renders decorative `sm` (`24×24`) `<TickerLogo />` beside drawer header
 *      `<h2>` for US (`NVDA`, `MSFT`) while cleanly omitting it during loading
 *      skeleton, error state, and blank-whitespace ticker.
 *  14. Renders & coalesces HKEX (`0700.HK`, `9988.HK`, unpadded `700.hk`, `5.hk`)
 *      cards in the drawer header onto canonical padded `/api/v1/logos/...` URLs.
 *  15. Transitions gracefully on `onError` in the drawer header to solid editorial
 *      monogram fallbacks (US slate `NV`, HKEX brushed-gold `70` & `99`) with
 *      zero console errors and intact `<h2>` accessible heading.
 *  16. Coexists cleanly with defense-in-depth safe citation links
 *      (`isSafeHttpCitationUrl` allowing safe `https://`/`http://` anchors with
 *      `rel="noopener noreferrer"` while stripping `javascript:` / `data:` / `vbscript:`).
 *  17. Coexists cleanly with header Cited Sources pill (`quick-inspect-sources-pill`),
 *      summary Evidence pill (`quick-inspect-evidence-score`), and Realized Outcome
 *      ribbon (`quick-inspect-outcome-ribbon`).
 *  18. Coexists cleanly with Prev/Next card stepping (`NVDA` -> `0700.HK` ->
 *      `9988.HK` -> `0700.HK` -> `NVDA`), including automatic `<TickerLogo />`
 *      recovery after an `onError` fallback on an intermediate card.
 *  19. Coexists cleanly with Escape dismissal, backdrop dismissal, layered
 *      `BuyRealityCheckModal` Escape isolation, and footer `Copy Brief`, `Save to Note`,
 *      `Mark Reviewed`, `Pin`, and `Open Desk →` actions.
 *  20. Passes full live 15-Layer rendered DOM audit on `<SignalQuickInspectDrawer />`
 *      across US live-image and HKEX `onError`-fallback states while preserving
 *      intentional `bg-black/45 dark:bg-black/65` scrim.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SignalQuickInspectDrawer } from "@/components/SignalQuickInspectDrawer";
import {
  clearTickerHeroCatalystCache,
  clearTickerHeroQuoteCache,
  TickerBoard,
} from "@/components/TickerBoard";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
} from "@/lib/pinned-tickers-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  ChiefVerdict,
  PipelineHealthResponse,
  SignalCard,
  SignalSource,
} from "@/types/api";

// ── Next & API Mocks ─────────────────────────────────────────────────────────

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    addToWatchlist: vi.fn(),
    askSignalEvidence: vi.fn(),
    createBatch: vi.fn(),
    fetchAgents: vi.fn(),
    fetchChiefVerdict: vi.fn(),
    fetchLatestSignal: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchMarketFx: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    fetchMarkets: vi.fn(),
    fetchMarketSectorCatalog: vi.fn(),
    fetchMe: vi.fn(),
    fetchModelCatalog: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    fetchRun: vi.fn(),
    fetchRuns: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchTickerDossier: vi.fn(),
    fetchVectorDbStats: vi.fn(),
    fetchWatchlist: vi.fn(),
    generateTickerDossier: vi.fn(),
    removeFromWatchlist: vi.fn(),
    triggerBoardRun: vi.fn(),
    triggerSectorSynthesis: vi.fn(),
    logoUrl: actual.logoUrl,
  };
});

// ── File Paths & Permanent 15-Layer CI Fortress Scanners ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const TICKER_BOARD_PATH = path.join(COMPONENTS_ROOT, "TickerBoard.tsx");
const QUICK_DRAWER_PATH = path.join(
  COMPONENTS_ROOT,
  "SignalQuickInspectDrawer.tsx",
);
const TICKER_LOGO_PATH = path.join(COMPONENTS_ROOT, "TickerLogo.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "ticker-logo-board-and-drawer-craft.test.tsx",
);

// Layers 1–12
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

// Layer 13
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

// Layer 14
const UNSAFE_SCHEME_PATTERN = "(?:javascript|data|vbscript|file)";
const LAYER_14A_LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*${UNSAFE_SCHEME_PATTERN}:|\\{\\s*["'\`]\\s*${UNSAFE_SCHEME_PATTERN}:)`,
  "i",
);
const LAYER_14A_DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
const UNSAFE_DOM_HREF_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;

// Layer 15
const LAYER_15A_DYNAMIC_EXEC_RE =
  /\beval\s*\(|\bnew\s+Function\s*\(|\bsetTimeout\s*\(\s*["'`]|\bsetInterval\s*\(\s*["'`]/;
const LAYER_15B_DOM_HTML_SINK_RE =
  /\.innerHTML\s*=|\.outerHTML\s*=|\bdocument\.write(?:ln)?\s*\(|\.insertAdjacentHTML\s*\(/;
const LAYER_15C_JSX_BLANK_TARGET_RE =
  /\btarget\s*=\s*(?:["']_blank["']|\{\s*["'`]_blank["'`]\s*\})/;
const LAYER_15C_JSX_REL_VALUE_RE =
  /\brel\s*=\s*(?:["']([^"']*)["']|\{\s*["'`]([^"'`]*)["'`]\s*\})/;
const LAYER_15D_CLEARTEXT_HTTP_RE =
  /http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org|example\.)[a-z0-9.-]+/i;
const LAYER_15E_DOCUMENT_COOKIE_WRITE_RE = /\bdocument\.cookie\s*=/;
const LAYER_15F_WILDCARD_POSTMESSAGE_RE =
  /\.postMessage\s*\([^)]*,\s*["'`]\*["'`]/;
const LAYER_15H_SRCDOC_RE = /\bsrcdoc\s*=/i;

// Privacy & Copy Hygiene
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

function findNonScrimAlphaTokens(text: string): string[] {
  const nonScrim: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text);
  while (match !== null) {
    const token = match[1] ?? "";
    if (token && !ALLOWED_SCRIM_RE.test(token)) {
      nonScrim.push(token);
    }
    match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text);
  }
  return nonScrim;
}

function findReverseTabnabbingViolations(
  source: string,
  fileLabel: string,
): string[] {
  const stripped = stripCommentsPreserveLines(source);
  const violations: string[] = [];
  const len = stripped.length;
  let i = 0;
  let line = 1;

  while (i < len) {
    const ch = stripped[i];
    if (ch === "\n") {
      line += 1;
      i += 1;
      continue;
    }
    if (ch === "<" && /[A-Za-z]/.test(stripped[i + 1] ?? "")) {
      const startIndex = i;
      const startLine = line;
      let j = i + 1;
      let braceDepth = 0;
      let quote: string | null = null;
      while (j < len) {
        const c = stripped[j];
        if (c === "\n") line += 1;
        if (quote) {
          if (c === "\\" && j + 1 < len) {
            j += 2;
            continue;
          }
          if (c === quote) quote = null;
          j += 1;
          continue;
        }
        if (c === '"' || c === "'" || c === "`") {
          quote = c;
          j += 1;
          continue;
        }
        if (c === "{") {
          braceDepth += 1;
          j += 1;
          continue;
        }
        if (c === "}" && braceDepth > 0) {
          braceDepth -= 1;
          j += 1;
          continue;
        }
        if (c === ">" && braceDepth === 0) {
          const tag = stripped.slice(startIndex, j + 1);
          if (LAYER_15C_JSX_BLANK_TARGET_RE.test(tag)) {
            const relMatch = LAYER_15C_JSX_REL_VALUE_RE.exec(tag);
            const relValue = relMatch?.[1] ?? relMatch?.[2] ?? "";
            if (!/\bnoopener\b/.test(relValue) || !/\bnoreferrer\b/.test(relValue)) {
              violations.push(`${fileLabel}:${startLine}: ${tag.replace(/\s+/g, " ")}`);
            }
          }
          j += 1;
          break;
        }
        j += 1;
      }
      i = j;
      continue;
    }
    i += 1;
  }
  return violations;
}

function assertDomFifteenLayerClean(
  root: HTMLElement,
  options: { requireScrim?: boolean } = {},
): void {
  // Strictly zero nested interactive controls
  const interactiveSelector = "a, button, input, select, textarea";
  for (const node of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }

  // Zero double checkmarks & zero privacy leaks
  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  if (options.requireScrim) {
    expect(root.className).toContain("bg-black/45");
    expect(root.className).toContain("dark:bg-black/65");
  }

  // Layers 14 & 15C/15D/15H on anchors & iframes
  for (const anchor of Array.from(
    root.querySelectorAll<HTMLAnchorElement>("a"),
  )) {
    const hrefAttr = anchor.getAttribute("href") ?? "";
    expect(UNSAFE_DOM_HREF_SCHEME_RE.test(hrefAttr)).toBe(false);
    expect(LAYER_15D_CLEARTEXT_HTTP_RE.test(hrefAttr)).toBe(false);
    if (anchor.getAttribute("target") === "_blank") {
      expect(anchor.getAttribute("rel")).toContain("noopener");
      expect(anchor.getAttribute("rel")).toContain("noreferrer");
    }
  }
  expect(root.querySelectorAll("iframe[srcdoc]")).toHaveLength(0);

  // Layers 1–13 across every rendered element's class and style attributes
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    for (const haystack of [cls, styleAttr]) {
      expect(haystack).not.toMatch(AL_GLASS_RE);
      expect(haystack).not.toMatch(BACKDROP_BLUR_RE);
      expect(haystack).not.toMatch(BACKDROP_FILTER_RE);
      expect(haystack).not.toMatch(COLOR_MIX_RE);
      expect(haystack).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(haystack).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(haystack).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }
    expect(findNonScrimAlphaTokens(` ${cls} `)).toEqual([]);
  }
}

// ── Shared Fixtures & Render Helpers ─────────────────────────────────────────

const FOUR_AGENTS: AgentSummary[] = [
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
    name: "Momentum Analyst",
    description: "Price trend & technicals",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation & margin durability",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside catalysts & tail risk",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeSources(count: number, ticker: string): SignalSource[] {
  const isHk = ticker.toUpperCase().endsWith(".HK");
  return Array.from({ length: count }, (_, idx) => ({
    id: `${ticker}-src-${idx + 1}`,
    url: isHk
      ? `https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700-${idx + 1}.pdf`
      : `https://www.sec.gov/Archives/edgar/data/1045810/doc-${idx + 1}.htm`,
    title: isHk
      ? `HKEXnews Interim Filing #${idx + 1}`
      : `SEC Form 10-Q Filing #${idx + 1}`,
    domain: isHk ? "hkexnews.hk" : "sec.gov",
    page_number: idx + 2,
    section_path: isHk ? "Interim Results > Margin" : "Part I > Item 2",
    quote: isHk
      ? "Video Accounts AI ad ranking lifted gross margin to 54.1%."
      : "Data center compute revenue expanded 42% YoY on Blackwell shipments.",
  }));
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 485.6 : 196.4;
  return {
    id: overrides.id ?? (isHk ? 9701 : 9601),
    ticker,
    run_id: `run-253c-${ticker}`,
    agent_id: overrides.agent_id ?? 1,
    signal: overrides.signal ?? "BULLISH",
    conviction: overrides.conviction ?? 4,
    conviction_stated: true,
    one_line: isHk
      ? "WeChat AI ad monetization lifts gross margin toward 54%."
      : "Blackwell rack deliveries accelerate hyperscaler datacenter revenue.",
    analysis_text: isHk
      ? "## THESIS\nWeChat AI ad monetization lifts gross margin toward 54%."
      : "## THESIS\nBlackwell rack deliveries accelerate hyperscaler datacenter revenue.",
    key_catalyst: isHk
      ? "Video Accounts ad conversion climbs 24% YoY"
      : "CoWoS wafer capacity expanded 22% QoQ",
    key_risk: isHk
      ? "Daily close below HK$462.00 invalidates breakout"
      : "Daily close below $184.00 breaks 50d support",
    confidence: overrides.confidence ?? 0.88,
    signal_type: "supply_chain",
    validation_score: "9/10",
    supply_chain_impact: [],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Holds cleanly above 20-day moving average.",
        window: "5d",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Core margin expansion sustains 1–3m upside.",
        window: "1–3m",
      },
    },
    price_snapshot: [
      {
        ticker,
        currency: isHk ? "HKD" : "USD",
        price: spot,
        change_1d_pct: isHk ? 1.9 : 1.4,
        change_1w_pct: 3.8,
        volume: 38_000_000,
        market_cap: isHk ? 4_500_000_000_000 : 4_820_000_000_000,
        pe_ratio: isHk ? 18.2 : 31.4,
      },
    ],
    technical_snapshot: [
      {
        ticker,
        current_price: spot,
        trend: "bullish",
        rsi_14: 57.0,
        macd_signal: "bullish",
        sma_20: Number((spot * 0.97).toFixed(2)),
        sma_50: Number((spot * 0.94).toFixed(2)),
        support_level: isHk ? 462.0 : 186.0,
        resistance_level: isHk ? 524.0 : 220.0,
      },
    ],
    sources: overrides.sources !== undefined ? overrides.sources : makeSources(2, ticker),
    numerical_claims: [
      {
        claim: isHk ? "Gross margin 54.1%" : "Data Center revenue +42% YoY",
        verified: true,
        source: isHk ? "HKEXnews" : "SEC 10-Q",
      },
    ],
    sector_context: isHk ? "HK Internet" : "AI Semiconductors",
    created_at: overrides.created_at ?? "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeFourDeskSuite(
  ticker: string,
  baseId: number,
  overrides: Partial<SignalCard> = {},
): SignalCard[] {
  return [1, 2, 3, 4].map((agentId, idx) =>
    makeCard({
      id: baseId + idx,
      ticker,
      agent_id: agentId,
      confidence: 0.89 - idx * 0.02,
      sources: makeSources(idx < 2 ? 2 : 1, ticker),
      ...overrides,
    }),
  );
}

function makeHealth(): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 19,
    category: null,
    label: "Engine Ready",
    hint: "",
  };
}

let activeClients: QueryClient[] = [];

function createQueryClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return qc;
}

function renderBoard(initialTicker = "NVDA", qc: QueryClient = createQueryClient()) {
  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{children}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>
    );
  }
  return {
    qc,
    ...render(<TickerBoard initialTicker={initialTicker} />, {
      wrapper: Wrapper,
    }),
  };
}

function renderDrawer(
  props: React.ComponentProps<typeof SignalQuickInspectDrawer>,
  qc: QueryClient = createQueryClient(),
) {
  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <MarketProvider>{children}</MarketProvider>
      </QueryClientProvider>
    );
  }
  return {
    qc,
    ...render(<SignalQuickInspectDrawer {...props} />, {
      wrapper: Wrapper,
    }),
  };
}

function setupBoardMocks(
  cardsByTicker: Record<string, SignalCard[]> = {
    NVDA: makeFourDeskSuite("NVDA", 9601),
    MSFT: makeFourDeskSuite("MSFT", 9651),
    "0700.HK": makeFourDeskSuite("0700.HK", 9701),
    "700.HK": makeFourDeskSuite("700.HK", 9721),
    "9988.HK": makeFourDeskSuite("9988.HK", 9741),
  },
): void {
  vi.mocked(api.fetchMe).mockResolvedValue({
    id: 1,
    email: "desk@fund.io",
    username: "DeskLead",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: null,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue(FOUR_AGENTS);
  vi.mocked(api.fetchSignals).mockImplementation(
    async (params?: { ticker?: string }) => {
      const key = (params?.ticker ?? "NVDA").trim().toUpperCase();
      const items = cardsByTicker[key] ?? [];
      return { items, total: items.length, page: 1, page_size: 50 };
    },
  );
  vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
    const all = Object.values(cardsByTicker).flat();
    return all.find((card) => card.id === id) ?? all[0] ?? makeCard();
  });
  vi.mocked(api.fetchRun).mockImplementation(async (runId: string) => ({
    run_id: runId,
    ticker: "NVDA",
    agent_id: 1,
    status: "running",
    stage: "fetch_data",
    created_at: "2026-12-25T10:00:00Z",
    updated_at: "2026-12-25T10:00:01Z",
    error: null,
    signal_card_id: null,
  }) as never);
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarkets).mockResolvedValue([]);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T10:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(
    async (mkt?: string) => {
      if (mkt === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          sectors: [
            {
              id: "hk_internet",
              name: "HK Internet",
              instrument: "3067.HK",
              instrument_name: "iShares Hang Seng TECH ETF",
              constituents: ["0700.HK", "9988.HK"],
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "United States", currency: "USD" },
        sectors: [
          {
            id: "us_technology",
            name: "US Technology",
            instrument: "XLK",
            instrument_name: "Technology Select Sector SPDR",
            constituents: ["NVDA", "MSFT", "AAPL"],
          },
        ],
      };
    },
  );
  vi.mocked(api.fetchModelCatalog).mockResolvedValue({
    default: "qwen3.5:9b",
    options: [],
  } as never);
  vi.mocked(api.fetchVectorDbStats).mockResolvedValue({
    total_docs: 120,
    news_articles: 40,
  } as never);
  vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = "";
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
  setupBoardMocks();
});

afterEach(() => {
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  document.body.style.overflow = "";
  window.history.replaceState({}, "", "/tickers");
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Contract, 15-Layer CI Fortress & Privacy Audits (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Contract, 15-Layer CI Fortress & Privacy Audits (4 tests)", () => {
  const boardSrc = fs.readFileSync(TICKER_BOARD_PATH, "utf8");
  const drawerSrc = fs.readFileSync(QUICK_DRAWER_PATH, "utf8");
  const logoSrc = fs.readFileSync(TICKER_LOGO_PATH, "utf8");

  // 1
  it("1. verifies TickerBoard.tsx & SignalQuickInspectDrawer.tsx import and render canonical <TickerLogo /> cleanly while TickerLogo.tsx stays useEffect-free", () => {
    expect(boardSrc).toContain(
      'import { TickerLogo } from "@/components/TickerLogo";',
    );
    expect(boardSrc).toContain('<div className="flex min-w-0 items-center gap-3">');
    expect(boardSrc).toContain("<TickerLogo");
    expect(boardSrc).toContain('size="md"');
    expect(boardSrc).not.toContain("logoUrl(");

    expect(drawerSrc).toContain(
      'import { TickerLogo } from "@/components/TickerLogo";',
    );
    expect(drawerSrc).toContain(
      '<div className="mt-0.5 flex min-w-0 items-center gap-2">',
    );
    expect(drawerSrc).toContain(
      '<TickerLogo ticker={card.ticker} size="sm" decorative />',
    );
    expect(drawerSrc).toContain("isSafeHttpCitationUrl");
    expect(drawerSrc).toContain('data-testid="quick-inspect-sources-pill"');
    expect(drawerSrc).not.toContain("logoUrl(");

    expect(logoSrc).toContain("export function TickerLogo(");
    expect(logoSrc).not.toMatch(/\buseEffect\b/);
  });

  // 2
  it("2. passes Layers 1–12 static scan on TickerBoard.tsx, SignalQuickInspectDrawer.tsx & TickerLogo.tsx with non-vacuous fixtures", () => {
    const cm = ["color", "mix"].join("-");
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(
      COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`),
    ).toBe(true);
    expect(
      findNonScrimAlphaTokens(" bg-slate-900/50 border-[var(--al-gold)]/40 "),
    ).toEqual(["bg-slate-900/50", "border-[var(--al-gold)]/40"]);
    expect(
      findNonScrimAlphaTokens(" bg-black/45 dark:bg-black/65 bg-white "),
    ).toEqual([]);

    for (const [label, raw] of [
      ["TickerBoard.tsx", boardSrc],
      ["SignalQuickInspectDrawer.tsx", drawerSrc],
      ["TickerLogo.tsx", logoSrc],
    ] as const) {
      const stripped = stripCommentsPreserveLines(raw);
      expect(stripped, `${label} al-glass`).not.toMatch(AL_GLASS_RE);
      expect(stripped, `${label} backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, `${label} backdrop-filter`).not.toMatch(
        BACKDROP_FILTER_RE,
      );
      expect(stripped, `${label} color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(
        findNonScrimAlphaTokens(stripped),
        `${label} non-scrim alpha`,
      ).toEqual([]);
    }
  });

  // 3
  it("3. passes Layers 13, 14 & 15 static security scan on TickerBoard.tsx, SignalQuickInspectDrawer.tsx & TickerLogo.tsx with non-vacuous proofs", () => {
    expect(LAYER_13A_RGBA_HSLA_RE.test("rgba(15, 23, 42, 0.5)")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="javascript:alert(1)"'),
    ).toBe(true);
    expect(LAYER_15A_DYNAMIC_EXEC_RE.test("eval('1+1')")).toBe(true);
    expect(LAYER_15B_DOM_HTML_SINK_RE.test("el.innerHTML = x")).toBe(true);
    expect(
      findReverseTabnabbingViolations(
        '<a href="https://example.com" target="_blank">x</a>',
        "proof.tsx",
      ),
    ).toHaveLength(1);
    expect(
      LAYER_15D_CLEARTEXT_HTTP_RE.test("http://cdn.insecure-host.org/x.js"),
    ).toBe(true);
    expect(LAYER_15D_CLEARTEXT_HTTP_RE.test("http://localhost:8000/api")).toBe(
      false,
    );
    expect(LAYER_15E_DOCUMENT_COOKIE_WRITE_RE.test("document.cookie = 'a=1'")).toBe(
      true,
    );
    expect(
      LAYER_15F_WILDCARD_POSTMESSAGE_RE.test('window.postMessage(x, "*")'),
    ).toBe(true);

    for (const [label, raw] of [
      ["TickerBoard.tsx", boardSrc],
      ["SignalQuickInspectDrawer.tsx", drawerSrc],
      ["TickerLogo.tsx", logoSrc],
    ] as const) {
      const stripped = stripCommentsPreserveLines(raw);
      expect(stripped, `${label} rgba/hsla`).not.toMatch(
        LAYER_13A_RGBA_HSLA_RE,
      );
      expect(stripped, `${label} hex-alpha`).not.toMatch(
        LAYER_13B_HEX_ALPHA_RE,
      );
      expect(stripped, `${label} slash-alpha`).not.toMatch(
        LAYER_13C_SLASH_ALPHA_RE,
      );
      expect(stripped, `${label} unsafe href`).not.toMatch(
        LAYER_14A_LITERAL_UNSAFE_HREF_RE,
      );
      expect(stripped, `${label} dangerouslySetInnerHTML`).not.toMatch(
        LAYER_14A_DANGEROUS_HTML_RE,
      );
      expect(stripped, `${label} dynamic exec`).not.toMatch(
        LAYER_15A_DYNAMIC_EXEC_RE,
      );
      expect(stripped, `${label} DOM HTML sink`).not.toMatch(
        LAYER_15B_DOM_HTML_SINK_RE,
      );
      expect(
        findReverseTabnabbingViolations(stripped, label),
        `${label} reverse tabnabbing`,
      ).toEqual([]);
      expect(stripped, `${label} cleartext http`).not.toMatch(
        LAYER_15D_CLEARTEXT_HTTP_RE,
      );
      expect(stripped, `${label} document.cookie write`).not.toMatch(
        LAYER_15E_DOCUMENT_COOKIE_WRITE_RE,
      );
      expect(stripped, `${label} wildcard postMessage`).not.toMatch(
        LAYER_15F_WILDCARD_POSTMESSAGE_RE,
      );
      expect(stripped, `${label} iframe srcDoc`).not.toMatch(
        LAYER_15H_SRCDOC_RE,
      );
    }
  });

  // 4
  it("4. enforces privacy & copy hygiene (0 host paths, 0 private handles, 0 double checkmarks) across all owned files and TickerLogo.tsx", () => {
    for (const filePath of [
      TICKER_BOARD_PATH,
      QUICK_DRAWER_PATH,
      TICKER_LOGO_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${name} handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Rendered <TickerBoard /> Canonical <TickerLogo /> & Coexistence
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Rendered <TickerBoard /> Canonical <TickerLogo />, Fallbacks & Coexistence (8 tests)", () => {
  // 5
  it("5. renders decorative md <TickerLogo /> beside exact <h1> for US NVDA and updates cleanly when switching to MSFT", async () => {
    renderBoard("NVDA");

    const hero = await waitFor(() => {
      const node = document.getElementById("desk-verdict-hero");
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });

    const nvdaHeading = await within(hero).findByRole("heading", {
      level: 1,
      name: "NVDA",
    });
    expect(nvdaHeading.textContent).toBe("NVDA");

    const nvdaImg = within(hero).getByTestId("ticker-logo-img");
    expect(nvdaImg.getAttribute("src")).toBe(api.logoUrl("NVDA"));
    expect(nvdaImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/NVDA$/);
    expect(nvdaImg).toHaveAttribute("alt", "");
    expect(nvdaImg).toHaveAttribute("aria-hidden", "true");
    expect(nvdaImg).toHaveAttribute("width", "32");
    expect(nvdaImg).toHaveAttribute("height", "32");
    expect(nvdaImg).toHaveAttribute("data-canonical-ticker", "NVDA");
    expect(nvdaImg).toHaveAttribute("data-market", "us");
    expect(nvdaImg.className).toContain("size-8");
    expect(nvdaImg.parentElement?.className).toContain("flex");
    expect(nvdaImg.parentElement?.className).toContain("min-w-0");
    expect(nvdaImg.parentElement?.className).toContain("items-center");
    expect(nvdaImg.parentElement?.className).toContain("gap-3");

    // Switch to MSFT via quick-pick button
    fireEvent.click(screen.getByRole("button", { name: "MSFT" }));

    await waitFor(() => {
      const msftHeading = within(
        document.getElementById("desk-verdict-hero") as HTMLElement,
      ).getByRole("heading", { level: 1, name: "MSFT" });
      expect(msftHeading.textContent).toBe("MSFT");
    });

    const msftImg = within(
      document.getElementById("desk-verdict-hero") as HTMLElement,
    ).getByTestId("ticker-logo-img");
    expect(msftImg.getAttribute("src")).toBe(api.logoUrl("MSFT"));
    expect(msftImg).toHaveAttribute("data-canonical-ticker", "MSFT");
    expect(msftImg).toHaveAttribute("data-market", "us");
  });

  // 6
  it("6. renders & coalesces HKEX 0700.HK, 9988.HK, and unpadded 700.hk to canonical /api/v1/logos/<PADDED>.HK URLs", async () => {
    // 6a. Padded 0700.HK with bilingual Tencent 騰訊 header
    const first = renderBoard("0700.HK");
    const hkHero = await waitFor(() => {
      const node = document.getElementById("desk-verdict-hero");
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    expect(
      await within(hkHero).findByRole("heading", { level: 1, name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(
      within(hkHero).getByTestId("decision-hero-bilingual-name"),
    ).toHaveTextContent("Tencent 騰訊");

    const paddedImg = within(hkHero).getByTestId("ticker-logo-img");
    expect(paddedImg.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(paddedImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(paddedImg).toHaveAttribute("data-market", "hk");
    first.unmount();

    // 6b. Unpadded 700.hk coalesces to the exact same canonical 0700.HK logo URL
    const second = renderBoard("700.hk");
    const shortHero = await waitFor(() => {
      const node = document.getElementById("desk-verdict-hero");
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    const shortImg = await within(shortHero).findByTestId("ticker-logo-img");
    expect(shortImg.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(shortImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/0700\.HK$/);
    expect(shortImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(shortImg).toHaveAttribute("data-market", "hk");
    second.unmount();

    // 6c. 9988.HK renders canonical /api/v1/logos/9988.HK
    renderBoard("9988.HK");
    const babaHero = await waitFor(() => {
      const node = document.getElementById("desk-verdict-hero");
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    expect(
      await within(babaHero).findByRole("heading", { level: 1, name: "9988.HK" }),
    ).toBeInTheDocument();
    const babaImg = within(babaHero).getByTestId("ticker-logo-img");
    expect(babaImg.getAttribute("src")).toBe(api.logoUrl("9988.HK"));
    expect(babaImg).toHaveAttribute("data-canonical-ticker", "9988.HK");
    expect(babaImg).toHaveAttribute("data-market", "hk");
  });

  // 7
  it("7. transitions gracefully on img onError to solid US slate & HKEX brushed-gold monogram fallbacks with zero console errors and recovers on ticker switch", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const first = renderBoard("NVDA");
    const nvdaHero = await waitFor(() => {
      const node = document.getElementById("desk-verdict-hero");
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    const nvdaImg = await within(nvdaHero).findByTestId("ticker-logo-img");
    fireEvent.error(nvdaImg);

    const nvdaFallback = within(nvdaHero).getByTestId("ticker-logo-fallback");
    expect(nvdaFallback).toHaveTextContent("NV");
    expect(nvdaFallback).toHaveAttribute("aria-hidden", "true");
    expect(nvdaFallback).toHaveAttribute("data-canonical-ticker", "NVDA");
    expect(nvdaFallback).toHaveAttribute("data-market", "us");
    expect(nvdaFallback.className).toContain("bg-slate-100");
    expect(nvdaFallback.className).toContain("dark:bg-[#1e293b]");
    expect(nvdaFallback.className).toContain("size-8");
    expect(
      within(nvdaHero).getByRole("heading", { level: 1, name: "NVDA" })
        .textContent,
    ).toBe("NVDA");

    // Switching ticker from failed NVDA -> MSFT recovers cleanly to live <img>
    fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
    await waitFor(() => {
      const recovered = within(
        document.getElementById("desk-verdict-hero") as HTMLElement,
      ).getByTestId("ticker-logo-img");
      expect(recovered.getAttribute("src")).toBe(api.logoUrl("MSFT"));
    });
    first.unmount();

    // Unpadded HKEX 700.hk -> brushed-gold monogram "70"
    const second = renderBoard("700.hk");
    const hkHero = await waitFor(() => {
      const node = document.getElementById("desk-verdict-hero");
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    fireEvent.error(await within(hkHero).findByTestId("ticker-logo-img"));
    const hkFallback = within(hkHero).getByTestId("ticker-logo-fallback");
    expect(hkFallback).toHaveTextContent("70");
    expect(hkFallback).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(hkFallback).toHaveAttribute("data-market", "hk");
    expect(hkFallback.className).toContain("bg-[#fef9eb]");
    expect(hkFallback.className).toContain("text-[#7c5a00]");
    expect(hkFallback.className).toContain("dark:bg-[#241d0c]");
    expect(hkFallback.className).toContain("dark:text-[#f5d57a]");
    second.unmount();

    // HKEX 9988.HK -> brushed-gold monogram "99"
    renderBoard("9988.HK");
    const babaHero = await waitFor(() => {
      const node = document.getElementById("desk-verdict-hero");
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    fireEvent.error(await within(babaHero).findByTestId("ticker-logo-img"));
    const babaFallback = within(babaHero).getByTestId("ticker-logo-fallback");
    expect(babaFallback).toHaveTextContent("99");
    expect(babaFallback).toHaveAttribute("data-canonical-ticker", "9988.HK");
    expect(babaFallback).toHaveAttribute("data-market", "hk");

    expect(errorSpy).not.toHaveBeenCalled();
  });

  // 8
  it("8. coexists cleanly with Board Coverage & Evidence pill (emerald complete & brushed-gold partial) and hides hero logo in Sector scope", async () => {
    // Complete 4/4 emerald coverage pill alongside hero <TickerLogo />
    const first = renderBoard("NVDA");
    const completePill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(completePill).toHaveAttribute("data-coverage-tier", "complete");
    expect(completePill).toHaveTextContent("4/4 desks");

    const hero = document.getElementById("desk-verdict-hero") as HTMLElement;
    expect(within(hero).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    // Switch to Sector scope -> both coverage pill and hero logo hide cleanly
    fireEvent.click(screen.getByRole("button", { name: "Sector" }));
    expect(screen.queryByTestId("ticker-board-coverage-pill")).toBeNull();
    expect(document.getElementById("desk-verdict-hero")).toBeNull();
    first.unmount();

    // Partial 2/4 brushed-gold coverage pill alongside HKEX hero <TickerLogo />
    setupBoardMocks({
      "0700.HK": makeFourDeskSuite("0700.HK", 9701).slice(0, 2),
    });
    renderBoard("0700.HK");
    const partialPill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(partialPill).toHaveAttribute("data-coverage-tier", "partial");
    expect(partialPill).toHaveTextContent("2/4 desks");
    expect(
      within(
        document.getElementById("desk-verdict-hero") as HTMLElement,
      ).getByTestId("ticker-logo-img"),
    ).toHaveAttribute("src", api.logoUrl("0700.HK"));
  });

  // 9
  it("9. coexists cleanly with Run board and inline Refresh actions keeping <TickerLogo /> intact before and after launch", async () => {
    // Stale cards unlock inline "Refresh NVDA Now →" button in DecisionHero
    setupBoardMocks({
      NVDA: makeFourDeskSuite("NVDA", 9601, {
        created_at: "2024-01-10T10:00:00Z",
      }),
    });
    vi.mocked(api.triggerBoardRun).mockResolvedValue({
      ticker: "NVDA",
      dry_run: false,
      runs: [
        {
          run_id: "run-live-1",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "pending",
        },
      ],
    } as never);

    renderBoard("NVDA");
    const hero = await waitFor(() => {
      const node = document.getElementById("desk-verdict-hero");
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    const refreshBtn = await within(hero).findByTestId(
      "decision-hero-inline-refresh",
    );
    expect(within(hero).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    // Click inline Refresh -> calls triggerBoardRun and shows queued banner while keeping logo intact
    fireEvent.click(refreshBtn);
    await waitFor(() => {
      expect(api.triggerBoardRun).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByTestId("ticker-board-run-success"),
    ).toBeInTheDocument();
    expect(within(hero).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    // Primary Run button also coexists cleanly
    const primaryRunBtn = screen.getByRole("button", {
      name: /Run board on NVDA/i,
    });
    fireEvent.click(primaryRunBtn);
    await waitFor(() => {
      expect(api.triggerBoardRun).toHaveBeenCalledTimes(2);
    });
  });

  // 10
  it("10. coexists cleanly with TickerDeskJumpBar Pin and Private Note actions across US NVDA & HKEX 0700.HK", async () => {
    renderBoard("NVDA");

    const jumpBar = await screen.findByTestId("ticker-desk-jump-bar");
    const hero = document.getElementById("desk-verdict-hero") as HTMLElement;
    expect(within(hero).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    // Pin NVDA via jump bar
    const pinBtn = within(jumpBar).getByTestId("jump-bar-pin-btn");
    fireEvent.click(pinBtn);
    expect(isTickerPinned("NVDA")).toBe(true);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");

    // Open private note popover, write & save note
    fireEvent.click(within(jumpBar).getByTestId("jump-bar-note-btn"));
    const textarea = await screen.findByTestId("ticker-note-textarea");
    fireEvent.change(textarea, {
      target: { value: "Core AI compute compounder — add on 20d SMA pullback" },
    });
    fireEvent.click(screen.getByTestId("ticker-note-save-btn"));
    expect(getTickerNote("NVDA")?.note).toContain("Core AI compute compounder");

    // Hero <TickerLogo /> remains completely undisturbed
    expect(within(hero).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );
  });

  // 11
  it("11. coexists cleanly with Full Research Dossier tab & House Verdict generation while keeping hero <TickerLogo /> mounted", async () => {
    const verdict: ChiefVerdict = {
      ticker: "NVDA",
      action: "BUY",
      conviction: 4,
      deciding_reason: "CoWoS-L ramp and hyperscaler backlog lead peers.",
      summary: "All four specialist desks align constructively.",
      agreement: "aligned",
      dissent: "Risk desk watches regional export licensing cadence.",
      risk_assessment: "Multi-quarter backlog cushions pullback depth.",
      analysts: FOUR_AGENTS.map((a) => ({
        agent_id: a.id,
        agent_name: a.name,
        signal: "BULLISH",
        conviction: 4,
        one_line: "Constructive trajectory.",
      })),
      horizons: {
        short: { stance: "BUY", conviction: 4, why: "Above 20d SMA." },
      },
      generated_at: "2026-12-25T10:30:00Z",
    };
    vi.mocked(api.fetchChiefVerdict).mockResolvedValue(verdict);

    renderBoard("NVDA");
    await screen.findByTestId("desk-workspace-tabs");

    // Switch to Full Dossier tab -> FullResearchDossierPanel & ChiefVerdictPanel mount
    fireEvent.click(screen.getByTestId("desk-tab-dossier"));
    await waitFor(() => {
      expect(screen.getByTestId("desk-workspace-panel")).toHaveAttribute(
        "data-active-tab",
        "dossier",
      );
    });
    expect(document.getElementById("full-research-dossier")).not.toBeNull();
    expect(screen.getByText("House verdict on NVDA")).toBeInTheDocument();

    // Trigger House Verdict generation
    fireEvent.click(screen.getByRole("button", { name: "Generate verdict" }));
    await waitFor(() => {
      expect(api.fetchChiefVerdict).toHaveBeenCalledWith("NVDA");
    });
    expect(
      await screen.findByText(
        "CoWoS-L ramp and hyperscaler backlog lead peers.",
      ),
    ).toBeInTheDocument();

    // Hero <TickerLogo /> stays intact above the dossier & verdict panels
    const hero = document.getElementById("desk-verdict-hero") as HTMLElement;
    expect(within(hero).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );
  });

  // 12
  it("12. passes full live 15-Layer rendered DOM audit on <TickerBoard /> across US live-image & HKEX onError-fallback states", async () => {
    const usView = renderBoard("NVDA");
    await screen.findByTestId("ticker-board-coverage-pill");
    assertDomFifteenLayerClean(usView.container);
    usView.unmount();

    const hkView = renderBoard("0700.HK");
    await screen.findByTestId("ticker-board-coverage-pill");
    const hkHero = document.getElementById("desk-verdict-hero") as HTMLElement;
    fireEvent.error(within(hkHero).getByTestId("ticker-logo-img"));
    expect(
      within(hkHero).getByTestId("ticker-logo-fallback"),
    ).toHaveTextContent("70");
    assertDomFifteenLayerClean(hkView.container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <SignalQuickInspectDrawer /> Canonical <TickerLogo />
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <SignalQuickInspectDrawer /> Canonical <TickerLogo />, Fallbacks & Coexistence (8 tests)", () => {
  // 13
  it("13. renders decorative sm <TickerLogo /> beside header <h2> for US (NVDA, MSFT) and omits logo cleanly on loading, error & blank ticker", async () => {
    const qc = createQueryClient();

    // 13a. Loading skeleton -> logo cleanly omitted
    vi.mocked(api.fetchSignalCard).mockReturnValueOnce(
      new Promise<SignalCard>(() => {}),
    );
    const { rerender } = renderDrawer({ cardId: 9100, onClose: vi.fn() }, qc);
    await screen.findByTestId("quick-inspect-skeleton");
    expect(screen.queryByTestId("ticker-logo-img")).toBeNull();
    expect(screen.queryByTestId("ticker-logo-fallback")).toBeNull();

    // 13b. Error state -> logo cleanly omitted
    vi.mocked(api.fetchSignalCard).mockRejectedValueOnce(
      new Error("Lookup failed"),
    );
    rerender(<SignalQuickInspectDrawer cardId={9101} onClose={vi.fn()} />);
    await screen.findByTestId("quick-inspect-error");
    expect(screen.queryByTestId("ticker-logo-img")).toBeNull();

    // 13c. Blank whitespace ticker -> logo cleanly omitted
    vi.mocked(api.fetchSignalCard).mockResolvedValueOnce(
      makeCard({ id: 9102, ticker: "   " }),
    );
    rerender(<SignalQuickInspectDrawer cardId={9102} onClose={vi.fn()} />);
    await screen.findByTestId("quick-inspect-evidence-score");
    expect(screen.queryByTestId("ticker-logo-img")).toBeNull();
    expect(screen.queryByTestId("ticker-logo-fallback")).toBeNull();

    // 13d. Loaded US NVDA -> 24×24 decorative sm <TickerLogo /> beside <h2>
    vi.mocked(api.fetchSignalCard).mockResolvedValueOnce(
      makeCard({ id: 9103, ticker: "NVDA" }),
    );
    rerender(<SignalQuickInspectDrawer cardId={9103} onClose={vi.fn()} />);
    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const nvdaImg = await within(drawer).findByTestId("ticker-logo-img");
    expect(nvdaImg.getAttribute("src")).toBe(api.logoUrl("NVDA"));
    expect(nvdaImg).toHaveAttribute("alt", "");
    expect(nvdaImg).toHaveAttribute("aria-hidden", "true");
    expect(nvdaImg).toHaveAttribute("width", "24");
    expect(nvdaImg).toHaveAttribute("height", "24");
    expect(nvdaImg).toHaveAttribute("data-canonical-ticker", "NVDA");
    expect(nvdaImg).toHaveAttribute("data-market", "us");
    expect(nvdaImg.className).toContain("size-6");
    expect(nvdaImg.parentElement?.className).toContain("flex");
    expect(nvdaImg.parentElement?.className).toContain("min-w-0");
    expect(nvdaImg.parentElement?.className).toContain("items-center");
    expect(nvdaImg.parentElement?.className).toContain("gap-2");
    expect(
      within(drawer).getByRole("heading", {
        level: 2,
        name: "NVDA Pre-Close Thesis & Outcome",
      }),
    ).toBeInTheDocument();

    // 13e. Loaded US MSFT -> canonical /api/v1/logos/MSFT
    vi.mocked(api.fetchSignalCard).mockResolvedValueOnce(
      makeCard({ id: 9104, ticker: "MSFT" }),
    );
    rerender(<SignalQuickInspectDrawer cardId={9104} onClose={vi.fn()} />);
    await waitFor(() => {
      expect(
        within(drawer).getByTestId("ticker-logo-img").getAttribute("src"),
      ).toBe(api.logoUrl("MSFT"));
    });
  });

  // 14
  it("14. renders & coalesces HKEX (0700.HK, 9988.HK, unpadded 700.hk & 5.hk) onto canonical padded /api/v1/logos/<PADDED>.HK URLs", async () => {
    const cardsById: Record<number, SignalCard> = {
      9201: makeCard({ id: 9201, ticker: "0700.HK" }),
      9202: makeCard({ id: 9202, ticker: "700.hk" }),
      9203: makeCard({ id: 9203, ticker: "5.hk" }),
      9204: makeCard({ id: 9204, ticker: "9988.HK" }),
    };
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => cardsById[id]);

    const qc = createQueryClient();
    const { rerender } = renderDrawer({ cardId: 9201, onClose: vi.fn() }, qc);
    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");

    const paddedImg = await within(drawer).findByTestId("ticker-logo-img");
    expect(paddedImg.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(paddedImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(paddedImg).toHaveAttribute("data-market", "hk");

    for (const [cardId, expectedCanonical] of [
      [9202, "0700.HK"],
      [9203, "0005.HK"],
      [9204, "9988.HK"],
    ] as const) {
      rerender(<SignalQuickInspectDrawer cardId={cardId} onClose={vi.fn()} />);
      await waitFor(() => {
        const img = within(drawer).getByTestId("ticker-logo-img");
        expect(img.getAttribute("src")).toBe(api.logoUrl(expectedCanonical));
        expect(img).toHaveAttribute("data-canonical-ticker", expectedCanonical);
        expect(img).toHaveAttribute("data-market", "hk");
      });
    }
  });

  // 15
  it("15. transitions gracefully on img onError to solid US slate & HKEX brushed-gold monogram fallbacks with zero console errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const cardsById: Record<number, SignalCard> = {
      9301: makeCard({ id: 9301, ticker: "NVDA" }),
      9302: makeCard({ id: 9302, ticker: "700.hk" }),
      9303: makeCard({ id: 9303, ticker: "9988.HK" }),
    };
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => cardsById[id]);

    const qc = createQueryClient();
    const { rerender } = renderDrawer({ cardId: 9301, onClose: vi.fn() }, qc);
    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");

    // US NVDA fallback
    fireEvent.error(await within(drawer).findByTestId("ticker-logo-img"));
    const nvdaFallback = within(drawer).getByTestId("ticker-logo-fallback");
    expect(nvdaFallback).toHaveTextContent("NV");
    expect(nvdaFallback).toHaveAttribute("aria-hidden", "true");
    expect(nvdaFallback).toHaveAttribute("data-market", "us");
    expect(nvdaFallback.className).toContain("bg-slate-100");
    expect(nvdaFallback.className).toContain("dark:bg-[#1e293b]");
    expect(nvdaFallback.className).toContain("size-6");
    expect(
      within(drawer).getByRole("heading", {
        level: 2,
        name: "NVDA Pre-Close Thesis & Outcome",
      }),
    ).toBeInTheDocument();

    // HKEX 700.hk fallback -> brushed-gold "70"
    rerender(<SignalQuickInspectDrawer cardId={9302} onClose={vi.fn()} />);
    fireEvent.error(await within(drawer).findByTestId("ticker-logo-img"));
    const hkFallback = within(drawer).getByTestId("ticker-logo-fallback");
    expect(hkFallback).toHaveTextContent("70");
    expect(hkFallback).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(hkFallback).toHaveAttribute("data-market", "hk");
    expect(hkFallback.className).toContain("bg-[#fef9eb]");
    expect(hkFallback.className).toContain("text-[#7c5a00]");
    expect(hkFallback.className).toContain("dark:bg-[#241d0c]");
    expect(hkFallback.className).toContain("dark:text-[#f5d57a]");

    // HKEX 9988.HK fallback -> brushed-gold "99"
    rerender(<SignalQuickInspectDrawer cardId={9303} onClose={vi.fn()} />);
    fireEvent.error(await within(drawer).findByTestId("ticker-logo-img"));
    const babaFallback = within(drawer).getByTestId("ticker-logo-fallback");
    expect(babaFallback).toHaveTextContent("99");
    expect(babaFallback).toHaveAttribute("data-canonical-ticker", "9988.HK");
    expect(babaFallback).toHaveAttribute("data-market", "hk");

    expect(errorSpy).not.toHaveBeenCalled();
  });

  // 16
  it("16. coexists cleanly with defense-in-depth safe citation links (isSafeHttpCitationUrl allows safe https/http & strips javascript/data/vbscript)", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({
        id: 9401,
        ticker: "NVDA",
        sources: [
          {
            id: "safe-sec",
            title: "SEC Form 10-Q Filing",
            domain: "sec.gov",
            url: "  https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm  ",
            page_number: 14,
            quote: "Data center compute revenue grew 42% YoY.",
          },
          {
            id: "unsafe-js",
            title: "Hostile Script Citation",
            domain: "javascript:alert(1)",
            url: "javascript:alert(1)",
            quote: "Must render as plain non-clickable text.",
          },
          {
            id: "unsafe-data",
            title: "Hostile Data URI Citation",
            domain: "data:text/html,xss",
            url: "data:text/html,<script>alert(1)</script>",
            quote: "Must also strip anchor tag.",
          },
        ],
      }),
    );

    renderDrawer({ cardId: 9401, onClose: vi.fn() });
    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    expect(await within(drawer).findByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    const citationsRegion = within(drawer).getByRole("region", {
      name: /Grounded citations/i,
    });
    const links = within(citationsRegion).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(links[0]).toHaveAttribute("target", "_blank");
    expect(links[0]).toHaveAttribute("rel", "noopener noreferrer");

    expect(
      within(citationsRegion).getByText("Hostile Script Citation"),
    ).toBeInTheDocument();
    expect(
      within(citationsRegion).getByText("Hostile Data URI Citation"),
    ).toBeInTheDocument();
    expect(citationsRegion.textContent?.toLowerCase()).not.toContain(
      "javascript:",
    );
  });

  // 17
  it("17. coexists cleanly with header sources pill, summary evidence pill & outcome ribbon across 0 / 1 / 5 sources", async () => {
    const cardsById: Record<number, SignalCard> = {
      9500: makeCard({
        id: 9500,
        ticker: "NVDA",
        confidence: 0.92,
        sources: [],
      }),
      9501: makeCard({
        id: 9501,
        ticker: "NVDA",
        confidence: 0.89,
        sources: makeSources(1, "NVDA"),
      }),
      9505: makeCard({
        id: 9505,
        ticker: "0700.HK",
        confidence: 0.86,
        sources: makeSources(5, "0700.HK"),
      }),
    };
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => cardsById[id]);

    const qc = createQueryClient();
    const outcome = {
      label: "HIT",
      variant: "green" as const,
      returnPct: 12.45,
      benchmarkTicker: "SPY",
      excessPct: 8.12,
    };

    const { rerender } = renderDrawer(
      { cardId: 9500, onClose: vi.fn(), outcomeContext: outcome },
      qc,
    );
    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    expect(await within(drawer).findByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );
    expect(within(drawer).queryByTestId("quick-inspect-sources-pill")).toBeNull();
    expect(
      within(drawer).getByTestId("quick-inspect-evidence-score"),
    ).toHaveTextContent("Evidence 92%");
    expect(
      within(drawer).getByTestId("quick-inspect-outcome-ribbon"),
    ).toHaveTextContent("HIT +12.45%");

    // 1 source
    rerender(
      <SignalQuickInspectDrawer
        cardId={9501}
        onClose={vi.fn()}
        outcomeContext={outcome}
      />,
    );
    expect(
      await within(drawer).findByTestId("quick-inspect-sources-pill"),
    ).toHaveTextContent("1 source");

    // 5 sources on HKEX 0700.HK
    rerender(
      <SignalQuickInspectDrawer
        cardId={9505}
        onClose={vi.fn()}
        outcomeContext={outcome}
      />,
    );
    await waitFor(() => {
      expect(
        within(drawer).getByTestId("quick-inspect-sources-pill"),
      ).toHaveTextContent("5 sources");
      expect(
        within(drawer).getByTestId("ticker-logo-img").getAttribute("src"),
      ).toBe(api.logoUrl("0700.HK"));
      expect(
        within(drawer).getByTestId("quick-inspect-evidence-score"),
      ).toHaveTextContent("Evidence 86%");
    });
  });

  // 18
  it("18. coexists cleanly with Prev/Next card navigation across US & HKEX cards and recovers automatically after an intermediate onError fallback", async () => {
    const deck = [
      makeCard({ id: 9601, ticker: "NVDA" }),
      makeCard({ id: 9602, ticker: "0700.HK" }),
      makeCard({ id: 9603, ticker: "9988.HK" }),
    ];
    vi.mocked(api.fetchSignalCard).mockImplementation(
      async (id) => deck.find((c) => c.id === id) ?? deck[0],
    );

    function NavigableInspectHarness() {
      const [index, setIndex] = React.useState(0);
      return (
        <div>
          <button
            type="button"
            data-testid="harness-prev-btn"
            onClick={() =>
              setIndex((i) => (i - 1 + deck.length) % deck.length)
            }
          >
            Prev
          </button>
          <button
            type="button"
            data-testid="harness-next-btn"
            onClick={() => setIndex((i) => (i + 1) % deck.length)}
          >
            Next
          </button>
          <SignalQuickInspectDrawer
            cardId={deck[index].id}
            onClose={vi.fn()}
          />
        </div>
      );
    }

    const qc = createQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <NavigableInspectHarness />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    expect(await within(drawer).findByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    // Step Next -> 0700.HK, force onError fallback -> "70"
    fireEvent.click(screen.getByTestId("harness-next-btn"));
    await waitFor(() => {
      expect(
        within(drawer).getByTestId("ticker-logo-img").getAttribute("src"),
      ).toBe(api.logoUrl("0700.HK"));
    });
    fireEvent.error(within(drawer).getByTestId("ticker-logo-img"));
    expect(within(drawer).getByTestId("ticker-logo-fallback")).toHaveTextContent(
      "70",
    );

    // Step Next -> 9988.HK recovers cleanly to live <img>
    fireEvent.click(screen.getByTestId("harness-next-btn"));
    await waitFor(() => {
      expect(
        within(drawer).getByTestId("ticker-logo-img").getAttribute("src"),
      ).toBe(api.logoUrl("9988.HK"));
    });

    // Step Prev -> 0700.HK -> Prev -> NVDA cleanly tracks each card's logo & Open Desk href
    fireEvent.click(screen.getByTestId("harness-prev-btn"));
    await waitFor(() => {
      expect(
        within(drawer).getByTestId("signal-inspect-open-desk-link"),
      ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    });

    fireEvent.click(screen.getByTestId("harness-prev-btn"));
    await waitFor(() => {
      expect(
        within(drawer).getByTestId("ticker-logo-img").getAttribute("src"),
      ).toBe(api.logoUrl("NVDA"));
      expect(
        within(drawer).getByTestId("signal-inspect-open-desk-link"),
      ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    });
  });

  // 19
  it("19. coexists cleanly with Escape dismissal, layered BuyRealityCheckModal Escape isolation, backdrop click & footer actions", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 9701, ticker: "NVDA" }),
    );
    const onClose = vi.fn();

    renderDrawer({ cardId: 9701, onClose });
    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    expect(await within(drawer).findByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    // Footer actions: Copy Brief, Save to Note, Mark Reviewed, Pin
    fireEvent.click(within(drawer).getByTestId("signal-inspect-copy-btn"));
    await waitFor(() => {
      expect(
        within(drawer).getByTestId("signal-inspect-copy-btn"),
      ).toHaveAttribute("data-copied", "true");
    });

    fireEvent.click(within(drawer).getByTestId("signal-inspect-save-note-btn"));
    expect(getTickerNote("NVDA")?.note).toContain("[Signal · BULLISH");

    fireEvent.click(within(drawer).getByTestId("signal-inspect-reviewed-btn"));
    expect(
      within(drawer).getByTestId("signal-inspect-reviewed-btn"),
    ).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(within(drawer).getByTestId("signal-inspect-pin-btn"));
    expect(isTickerPinned("NVDA")).toBe(true);

    // Layered BuyRealityCheckModal Escape isolation
    fireEvent.click(within(drawer).getByTestId("signal-inspect-buy-check-btn"));
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    // First Escape closes BuyRealityCheckModal only; drawer + logo remain open
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("buy-reality-check-modal")).toBeNull();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(within(drawer).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    // Backdrop click calls onClose
    fireEvent.mouseDown(screen.getByTestId("signal-quick-inspect-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Second Escape calls onClose
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  // 20
  it("20. passes full live 15-Layer rendered DOM audit on <SignalQuickInspectDrawer /> across US live-image & HKEX onError-fallback states", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValueOnce(
      makeCard({
        id: 9801,
        ticker: "NVDA",
        sources: makeSources(3, "NVDA"),
      }),
    );
    const usView = renderDrawer({
      cardId: 9801,
      onClose: vi.fn(),
      outcomeContext: {
        label: "HIT",
        variant: "green",
        returnPct: 9.5,
        benchmarkTicker: "SPY",
        excessPct: 4.2,
      },
    });
    const usBackdrop = await screen.findByTestId(
      "signal-quick-inspect-backdrop",
    );
    await within(usBackdrop).findByTestId("ticker-logo-img");
    assertDomFifteenLayerClean(usBackdrop, { requireScrim: true });
    usView.unmount();

    vi.mocked(api.fetchSignalCard).mockResolvedValueOnce(
      makeCard({
        id: 9802,
        ticker: "0700.HK",
        sources: makeSources(3, "0700.HK"),
      }),
    );
    renderDrawer({ cardId: 9802, onClose: vi.fn() });
    const hkBackdrop = await screen.findByTestId(
      "signal-quick-inspect-backdrop",
    );
    const hkImg = await within(hkBackdrop).findByTestId("ticker-logo-img");
    fireEvent.error(hkImg);
    expect(
      within(hkBackdrop).getByTestId("ticker-logo-fallback"),
    ).toHaveTextContent("70");
    assertDomFifteenLayerClean(hkBackdrop, { requireScrim: true });
  });
});
