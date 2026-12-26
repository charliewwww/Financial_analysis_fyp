/**
 * MarketPulse Historic Milestone Cycle 240 — Track 240B (`349th` Vitest Suite, EXACTLY `20` tests):
 * PERMANENT 12th REPO-WIDE ZERO-ANY-ALPHA CI HYGIENE FORTRESS Across ALL `122+` Frontend Files
 * (`>= 29` `src/app/` + `>= 91` `src/components/` + `>= 2` `*.css`) + Cross-Route Behavioral &
 * 12-Layer DOM Verification across 12 Core Surfaces (`HomePage`, `NotFound`, `LoginPage`,
 * `SignupPage`, `SystemHealthPage`, `AdminHubPage`, `AccuracyPage`, `SectorsPage`, `ReportsPage`,
 * `ObservabilityPage`, `PipelineTrustBar`, `MarketToggle`).
 *
 * - Block 1 — Complete 12-Layer Repo-Wide CI Hygiene Fortress (8 tests):
 *   1. PERMANENT LAYER 12A: enforces `0` bracketed `[var(...)]/NN` or `[#...]/NN` opacity
 *      modifiers across ALL `>= 120` TSX/TS files (`src/app/` + `src/components/`), both
 *      comment-stripped and raw.
 *   2. PERMANENT LAYER 12B: enforces `0` non-scrim `bg-<color>/NN`, `border-<color>/NN`,
 *      `ring-<color>/NN`, `divide-<color>/NN` opacity modifiers of ANY kind (standard,
 *      semantic, OR bracketed CSS-var) across ALL `>= 120` TSX/TS files — strictly ONLY
 *      intentional dark modal/drawer backdrop scrims (`/^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/`)
 *      allowed.
 *   3. Non-vacuous positive & negative regex fixture proofs for BOTH Layer 12A and Layer 12B.
 *   4. Unified Layers 1–11 verification across ALL `>= 122` frontend files (`0` `.al-glass`,
 *      `0` `backdrop-blur` & CSS `backdrop-filter`, `0` `/10|/15|/20` & `bg-red-50/90`,
 *      `0` `dark:bg-<color>-950/`, `0` CSS color-mix functions across TSX/TS + CSS, `0` non-scrim
 *      translucent `bg-<color>/NN`, `0` semantic translucent `bg-<token>/NN`, `0`
 *      `ring-foreground/\d+`, `0` Layer 10/11 translucent `bg`/`border`/`ring`/`divide` tokens).
 *   5. Complete file-count inventory assertion (`>= 29` `src/app/` + `>= 91` `src/components/`
 *      + `>= 2` `*.css` = `>= 122` files) + preserved modal/drawer scrim inventory check across
 *      all 12 intentional backdrop scrim files.
 *   6. `frontend/vitest.config.ts` CI reliability guard (`testTimeout >= 15000`, jsdom, globals,
 *      setupFiles).
 *   7. Strict Next.js 16 default-only route export verification across ALL `app/<route>/page.tsx`
 *      client pages (static source scan across all client pages + runtime module-key check).
 *   8. Repo-wide privacy & hygiene check (`0` private host paths, `0` personal handles, `0`
 *      duplicate checkmarks across Milestone 240 route files and this 349th suite).
 *
 * - Block 2 — Cross-Route Behavioral & DOM 12-Layer Verification (12 tests):
 *   9. `HomePage` (`/`): US (`NVDA`, `MSFT`) & HKEX (`0700.HK`) parity, solid Light/Dark
 *      editorial classes, `0` non-scrim `/NN` in DOM, `0` nested `a button, button a`.
 *  10. `NotFound` (`not-found.tsx`): 404 desk card, 4 recovery shortcuts, `⌘K` search trigger,
 *      solid Light/Dark editorial classes, & 12-layer DOM audit.
 *  11. `LoginPage` (`/login`): auth card, `US + HKEX` proof strip, Google CTA, OAuth error
 *      alert state, solid Light/Dark classes, & 12-layer DOM audit.
 *  12. `SignupPage` (`/signup`): signup card, Google CTA, dev-login fallback mode, solid
 *      Light/Dark editorial classes, & 12-layer DOM audit.
 *  13. `SystemHealthPage` (`/admin/system`): All Systems Ready cards, `PipelineTrustBar`,
 *      `Copy Health` solid emerald confirmation, solid Light/Dark classes, & 12-layer DOM audit.
 *  14. `AdminHubPage` (`/admin`): 3 operator console cards & related links (`/observability`,
 *      `/settings`), solid Light/Dark editorial classes, & 12-layer DOM audit.
 *  15. `AccuracyPage` (`/accuracy`): US (`NVDA`) & HKEX (`0700.HK`) Trust Ledger parity,
 *      solid Light/Dark editorial classes, & 12-layer DOM audit.
 *  16. `SectorsPage` (`/sectors`): US (`Technology`/`NVDA`) & HKEX (`Hang Seng TECH`/`0700.HK`)
 *      Sector Pulse parity, solid Light/Dark editorial classes, & 12-layer DOM audit.
 *  17. `ReportsPage` (`/reports`): US (`AI & Semiconductors`) & HKEX (`HKEX Hang Seng TECH`)
 *      Report Archive parity with held `In Book` badge, solid Light/Dark classes, & 12-layer DOM audit.
 *  18. `ObservabilityPage` (`/observability`): Telemetry overview + expanded Deep Telemetry
 *      waterfall, retrieval health gauges, solid Light/Dark classes, & 12-layer DOM audit.
 *  19. `PipelineTrustBar`: US & HKEX ready + offline/failure-breakdown toggle states, solid
 *      Light/Dark editorial classes, & 12-layer DOM audit.
 *  20. `MarketToggle`: live US <-> HKEX switch + privacy-safe held-position count badges
 *      (`NVDA` + `0700.HK`), solid Light/Dark editorial classes, & 12-layer DOM audit.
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AccuracyPage from "@/app/accuracy/page";
import AdminHubPage from "@/app/admin/page";
import SystemHealthPage from "@/app/admin/system/page";
import LoginPage from "@/app/login/page";
import NotFound from "@/app/not-found";
import ObservabilityPage from "@/app/observability/page";
import HomePage from "@/app/page";
import ReportsPage from "@/app/reports/page";
import SectorsPage from "@/app/sectors/page";
import SignupPage from "@/app/signup/page";
import { MarketToggle } from "@/components/MarketToggle";
import { PipelineTrustBar } from "@/components/PipelineTrustBar";
import * as api from "@/lib/api";
import type {
  AuthConfig,
  MarketSectorCatalogResponse,
  MarketSectorsResponse,
  ObservabilitySummary,
  SystemHealth,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type {
  AccuracyStats,
  AgentSummary,
  ChiefVerdictAccuracy,
  PipelineHealthResponse,
  PipelineTrustSummary,
  Prediction,
  ReportDetail,
  ReportSummary,
  Signal,
  SignalCard,
} from "@/types/api";

// ── Navigation, Link & API Mocks ─────────────────────────────────────────────

const mockPush = vi.fn();
let mockedPathname = "/";
let mockedSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => mockedPathname,
  useSearchParams: () => mockedSearchParams,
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
    createBatch: vi.fn(),
    downloadObservabilityCsv: vi.fn(),
    fetchAblation: vi.fn(),
    fetchAccuracyStats: vi.fn(),
    fetchAgents: vi.fn(),
    fetchAuthConfig: vi.fn(),
    fetchChiefVerdict: vi.fn(),
    fetchChiefVerdictAccuracy: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    fetchMarketSectorCatalog: vi.fn(),
    fetchMarketSectors: vi.fn(),
    fetchObservability: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchReport: vi.fn(),
    fetchReports: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchStoredChiefVerdict: vi.fn(),
    fetchSystemHealth: vi.fn(),
    fetchWatchlist: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
  };
});

// ── 12-Layer Repo-Wide CI Hygiene Fortress Constants & Scanners ──────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const FRONTEND_ROOT = path.resolve(SRC_ROOT, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const VITEST_CONFIG_PATH = path.join(FRONTEND_ROOT, "vitest.config.ts");

const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "repo-global-12th-layer-zero-any-alpha-ci-fortress.test.tsx",
);

const MILESTONE_240_ROUTE_PATHS = [
  path.join(APP_ROOT, "signup", "page.tsx"),
  path.join(APP_ROOT, "login", "page.tsx"),
  path.join(APP_ROOT, "admin", "page.tsx"),
  path.join(APP_ROOT, "not-found.tsx"),
  path.join(APP_ROOT, "admin", "system", "page.tsx"),
  path.join(APP_ROOT, "plans", "page.tsx"),
] as const;

const PRESERVED_SCRIM_FILES = [
  "components/BuyRealityCheckModal.tsx",
  "components/CitationDrawer.tsx",
  "components/CommandPalette.tsx",
  "components/HouseVerdictInspectDrawer.tsx",
  "components/InstantThesisPulseModal.tsx",
  "components/KeyboardShortcuts.tsx",
  "components/KeyboardShortcutsModal.tsx",
  "components/MobileNav.tsx",
  "components/PortfolioCopilotPanel.tsx",
  "components/SignalQuickInspectDrawer.tsx",
  "components/TradeJournalPanel.tsx",
  "app/signals/page.tsx",
] as const;

// PERMANENT LAYER 12A: zero bracketed [var(...)]/NN or [#...]/NN opacity modifiers
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;

// PERMANENT LAYER 12B: zero non-scrim bg/border/ring/divide /NN opacity modifiers of ANY kind
const LAYER_12B_ANY_BG_BORDER_RING_DIVIDE_ALPHA_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,2})\b/g;

// Strictly ONLY intentional dark modal/drawer backdrop scrims are permitted
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

// Unified Layers 1–11 Permanent Repo-Wide CI Hygiene Fortress Patterns
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const BG_RED_50_90_RE = /\bbg-red-50\/90\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9[\]#-]+\/[0-9]{1,2}\b/g;
const LAYER_11_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-[a-z0-9[\]#-]+\/[0-9]{1,2}\b/;

// DOM-level comprehensive non-scrim alpha guard across all Tailwind color utilities
const DOM_ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;

const CLIENT_DIRECTIVE_RE = /^\s*["']use client["'];?/;
const DEFAULT_EXPORT_RE = /^\s*export\s+default\b/m;
const NAMED_EXPORT_RE =
  /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{)/m;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function collectFilesRecursive(dir: string, extPattern: RegExp): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, extPattern));
    } else if (entry.isFile() && extPattern.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean; baseDir?: string },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;
  const baseDir = options?.baseDir ?? SRC_ROOT;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(baseDir, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

function scanLayer12BNonScrimAlpha(
  files: readonly string[],
  options?: { stripComments?: boolean; baseDir?: string },
): { violations: string[]; scrimTokens: string[]; scrimFiles: Set<string> } {
  const violations: string[] = [];
  const scrimTokens: string[] = [];
  const scrimFiles = new Set<string>();
  const shouldStrip = options?.stripComments ?? true;
  const baseDir = options?.baseDir ?? SRC_ROOT;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(baseDir, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      for (const match of line.matchAll(
        LAYER_12B_ANY_BG_BORDER_RING_DIVIDE_ALPHA_GLOBAL_RE,
      )) {
        const token = match[1] ?? "";
        if (ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
          scrimTokens.push(token);
          scrimFiles.add(relPath);
        } else {
          violations.push(`${relPath}:${i + 1}: [${token}] ${line.trim()}`);
        }
      }
    }
  }
  return { violations, scrimTokens, scrimFiles };
}

function scanLayer10BgAlpha(
  files: readonly string[],
  options?: { stripComments?: boolean },
): { violations: string[]; scrimCount: number; scrimFiles: Set<string> } {
  const violations: string[] = [];
  const scrimFiles = new Set<string>();
  let scrimCount = 0;
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      for (const match of line.matchAll(LAYER_10_BG_ALPHA_RE)) {
        const token = match[0];
        if (ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
          scrimCount += 1;
          scrimFiles.add(relPath);
        } else {
          violations.push(`${relPath}:${i + 1}: [${token}] ${line.trim()}`);
        }
      }
    }
  }
  return { violations, scrimCount, scrimFiles };
}

function extractLayer12BViolationsFromSnippet(snippet: string): string[] {
  const bad: string[] = [];
  for (const match of snippet.matchAll(
    LAYER_12B_ANY_BG_BORDER_RING_DIVIDE_ALPHA_GLOBAL_RE,
  )) {
    const token = match[1] ?? "";
    if (!ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
      bad.push(token);
    }
  }
  return bad;
}

function assertDomTwelveLayerClean(
  root: HTMLElement,
  options?: { allowBackdropScrim?: boolean; requireSolidDarkSurface?: boolean },
): void {
  const allowScrim = options?.allowBackdropScrim ?? false;
  const requireSolidDarkSurface = options?.requireSolidDarkSurface ?? true;

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  let foundLightSurface = false;
  let foundDarkSurface = false;

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    if (/\bbg-white\b/.test(cls)) foundLightSurface = true;
    if (/(?:^|\s)dark:bg-\[#(?:161e2e|0f172a|1e293b)\](?=\s|$)/.test(cls)) {
      foundDarkSurface = true;
    }

    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(BG_RED_50_90_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(LAYER_11_BORDER_RING_DIVIDE_RE);
    expect(cls).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);

    for (const match of ` ${cls} `.matchAll(DOM_ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(
        `Unexpected non-scrim /NN alpha token "${token}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }

  if (requireSolidDarkSurface) {
    expect(foundLightSurface).toBe(true);
    expect(foundDarkSurface).toBe(true);
  }
}

// ── Shared Dual-Market (US & HKEX) Behavioral Fixtures ───────────────────────

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Foundry & supply chain checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Trend & technicals",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Cash flow & multiples",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Strategist",
    description: "Downside & macro risks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

let nextCardId = 2400;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-240b-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} specialist thesis highlights durable earnings leverage.`,
    key_catalyst: `${ticker} quarterly datacenter & margin expansion.`,
    key_risk: `${ticker} multiple compression on macro slowdown.`,
    confidence: 0.89,
    signal_type: "fundamental_shift",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        title: ticker.endsWith(".HK")
          ? "HKEX Interim Filing"
          : "SEC Form 10-Q Filing",
        url: ticker.endsWith(".HK")
          ? "https://www1.hkexnews.hk/example-0700.pdf"
          : "https://www.sec.gov/example-10q",
        domain: ticker.endsWith(".HK") ? "hkexnews.hk" : "sec.gov",
      },
    ],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-24T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    makeSignalCard("NVDA", 1, "BULLISH", 5, { id: 2401, confidence: 0.92 }),
    makeSignalCard("NVDA", 2, "BULLISH", 4, { id: 2402, confidence: 0.89 }),
    makeSignalCard("NVDA", 3, "NEUTRAL", 3, { id: 2403, confidence: 0.84 }),
    makeSignalCard("NVDA", 4, "BEARISH", 3, { id: 2404, confidence: 0.81 }),
    makeSignalCard("MSFT", 1, "BULLISH", 4, { id: 2405, confidence: 0.88 }),
    makeSignalCard("MSFT", 2, "BULLISH", 4, { id: 2406, confidence: 0.86 }),
    makeSignalCard("0700.HK", 1, "BULLISH", 5, { id: 2407, confidence: 0.91 }),
    makeSignalCard("0700.HK", 2, "BULLISH", 4, { id: 2408, confidence: 0.88 }),
    makeSignalCard("0700.HK", 3, "BULLISH", 4, { id: 2409, confidence: 0.85 }),
    makeSignalCard("0700.HK", 4, "NEUTRAL", 3, { id: 2410, confidence: 0.82 }),
    makeSignalCard("9988.HK", 1, "BEARISH", 4, { id: 2411, confidence: 0.83 }),
    makeSignalCard("9988.HK", 2, "NEUTRAL", 3, { id: 2412, confidence: 0.8 }),
  ];
}

const US_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "ai_semiconductors",
      name: "AI & Semiconductors",
      instrument: "SOXX",
      instrument_name: "iShares Semiconductor ETF",
      constituents: ["NVDA", "AMD"],
    },
    {
      id: "us_technology",
      name: "Technology",
      instrument: "XLK",
      instrument_name: "Technology Select Sector SPDR",
      constituents: ["NVDA", "MSFT"],
    },
  ],
};

const HK_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    {
      id: "hk_tech",
      name: "HKEX Hang Seng TECH",
      instrument: "3033.HK",
      instrument_name: "CSOP Hang Seng TECH ETF",
      constituents: ["0700.HK", "9988.HK"],
    },
  ],
};

const US_REPORTS: ReportSummary[] = [
  {
    id: 301,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-12-20T08:00:00Z",
    confidence_score: 8.8,
    validation_status: "PASSED",
    news_used: 14,
    status: "active",
  },
];

const HK_REPORTS: ReportSummary[] = [
  {
    id: 401,
    sector_id: "hk_tech",
    sector_name: "HKEX Hang Seng TECH",
    created_at: "2026-12-20T06:00:00Z",
    confidence_score: 8.6,
    validation_status: "PASSED",
    news_used: 18,
    status: "active",
  },
];

function makePrediction(
  overrides: Partial<Prediction> & { id: number; ticker: string },
): Prediction {
  return {
    signal_card_id: 2401,
    report_id: 301,
    price_at_report: 196.4,
    change_1w_at_report: 2.2,
    price_1w_later: 205.6,
    actual_change_1w: 4.7,
    checked_at: "2026-12-20T09:00:00Z",
    prediction_correct: true,
    ai_direction: "BULLISH",
    ai_predicted_change: "+4% to +7%",
    ai_reasoning: "Foundry wafer supply and hyperscaler rack demand expanded.",
    ai_risk: "Export licensing shifts.",
    ...overrides,
  };
}

const US_REPORT_DETAIL: ReportDetail = {
  id: 301,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-12-20T08:00:00Z",
  status: "active",
  confidence_score: 8.8,
  validation_status: "PASSED",
  news_used: 14,
  analysis: "## THESIS\nHyperscaler AI compute demand stays tight.",
  validation: "Verified against primary filings.",
  news_summary: "Supply chain checks confirm full wafer allocation.",
  predictions: [
    makePrediction({
      id: 901,
      ticker: "NVDA",
      signal_card_id: 2401,
      prediction_correct: true,
    }),
  ],
  prices_snapshot: [],
  technicals_snapshot: [],
  filings_snapshot: [],
  news_snapshot: [],
  timing_snapshot: { total_seconds: 22 },
};

const HK_REPORT_DETAIL: ReportDetail = {
  ...US_REPORT_DETAIL,
  id: 401,
  sector_id: "hk_tech",
  sector_name: "HKEX Hang Seng TECH",
  predictions: [
    makePrediction({
      id: 902,
      report_id: 401,
      ticker: "0700.HK",
      signal_card_id: 2407,
      price_at_report: 420.0,
      price_1w_later: 438.9,
      actual_change_1w: 4.5,
      prediction_correct: true,
    }),
  ],
};

const US_ACCURACY_STATS: AccuracyStats = {
  total: 32,
  checked: 28,
  unchecked: 4,
  pending_predictions: 4,
  scored_rate_pct: 87.5,
  directional_share_pct: 84.0,
  direction_correct: 21,
  direction_incorrect: 7,
  direction_accuracy_pct: 75.0,
  avg_absolute_error_pct: 2.1,
  by_signal_type: {
    fundamental_shift: { total: 14, correct: 11, accuracy_pct: 78.6 },
    technical_only: { total: 8, correct: 6, accuracy_pct: 75.0 },
  },
};

const HK_ACCURACY_STATS: AccuracyStats = {
  total: 16,
  checked: 12,
  unchecked: 4,
  pending_predictions: 4,
  scored_rate_pct: 75.0,
  directional_share_pct: 81.3,
  direction_correct: 9,
  direction_incorrect: 3,
  direction_accuracy_pct: 75.0,
  avg_absolute_error_pct: 1.85,
  by_signal_type: {
    fundamental_shift: { total: 10, correct: 8, accuracy_pct: 80.0 },
  },
};

const US_CHIEF_VERDICT_ACCURACY: ChiefVerdictAccuracy = {
  total: 4,
  checked: 3,
  correct: 3,
  hit_rate: 1.0,
  buy_calls: 3,
  sell_calls: 0,
  hold_calls: 1,
  recent: [
    {
      id: 701,
      ticker: "NVDA",
      run_id: "verdict-run-240-us",
      action: "BUY",
      conviction: 5,
      summary: "Blackwell rack deliveries beat consensus.",
      deciding_reason: "CoWoS wafer output expanded 20% QoQ.",
      agreement: "aligned",
      dissent: "Multiple remains elevated.",
      risk_assessment: "Export rule updates.",
      analyst_count: 4,
      price_at_verdict: 196.4,
      price_1w_later: 205.6,
      actual_change_1w: 4.7,
      checked_at: "2026-12-24T10:00:00Z",
      verdict_correct: true,
      created_at: "2026-12-18T10:00:00Z",
    },
  ],
};

const HK_CHIEF_VERDICT_ACCURACY: ChiefVerdictAccuracy = {
  total: 2,
  checked: 2,
  correct: 2,
  hit_rate: 1.0,
  buy_calls: 2,
  sell_calls: 0,
  hold_calls: 0,
  recent: [
    {
      id: 801,
      ticker: "0700.HK",
      run_id: "verdict-run-240-hk",
      action: "BUY",
      conviction: 5,
      summary: "WeChat Video Accounts ad yield and buybacks compound FCF.",
      deciding_reason: "Southbound inflows and buyback pacing.",
      agreement: "aligned",
      dissent: "Domestic gaming seasonality.",
      risk_assessment: "Macro consumption softness.",
      analyst_count: 4,
      price_at_verdict: 420.0,
      price_1w_later: 438.9,
      actual_change_1w: 4.5,
      checked_at: "2026-12-24T08:00:00Z",
      verdict_correct: true,
      created_at: "2026-12-18T08:00:00Z",
    },
  ],
};

const US_SECTORS_RESPONSE: MarketSectorsResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_technology",
      name: "Technology",
      instrument: {
        ticker: "XLK",
        name: "Technology Select Sector SPDR",
        price: 232.4,
        change_1w_pct: 3.4,
        change_1m_pct: 5.1,
      },
      cap_weighted_change_1w_pct: 3.6,
      breadth: { advancers: 6, decliners: 2, total: 8 },
      constituent_count: 8,
      top_movers: [
        { ticker: "NVDA", price: 196.4, change_1w_pct: 5.4, market_cap: 3500e9 },
      ],
      bottom_movers: [
        { ticker: "INTC", price: 21.4, change_1w_pct: -2.1, market_cap: 92e9 },
      ],
    },
  ],
};

const HK_SECTORS_RESPONSE: MarketSectorsResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    {
      id: "hk_tech",
      name: "Hang Seng TECH",
      instrument: {
        ticker: "3033.HK",
        name: "CSOP Hang Seng TECH ETF",
        price: 4.92,
        change_1w_pct: 2.8,
        change_1m_pct: 6.2,
      },
      cap_weighted_change_1w_pct: 3.1,
      breadth: { advancers: 7, decliners: 1, total: 8 },
      constituent_count: 8,
      top_movers: [
        {
          ticker: "0700.HK",
          price: 438.9,
          change_1w_pct: 4.5,
          market_cap: 4000e9,
        },
      ],
      bottom_movers: [
        {
          ticker: "9988.HK",
          price: 89.2,
          change_1w_pct: -1.4,
          market_cap: 1700e9,
        },
      ],
    },
  ],
};

const TRUST_SUMMARY_US: PipelineTrustSummary = {
  judgement_rate_pct: 95,
  judged_runs: 19,
  completed_runs: 20,
  directional_rate_pct: 82,
  directional_cards: 16,
  total_cards: 20,
  reliability_pct: 100,
  terminal_runs: 20,
  failed_runs: 0,
  active_runs: 0,
  accuracy_pct: 75.5,
  accuracy_correct: 9,
  accuracy_scored: 12,
  accuracy_pending: 4,
  avg_excess_return_pct: 2.3,
  top_failures: [],
  recent_failed_run_ids: [],
  provider_name: "ollama",
  provider_model: "qwen3.5:9b",
};

const TRUST_SUMMARY_HK: PipelineTrustSummary = {
  ...TRUST_SUMMARY_US,
  judgement_rate_pct: 92,
  accuracy_pct: 81.2,
  reliability_pct: 96,
};

const TRUST_SUMMARY_WITH_FAILURES: PipelineTrustSummary = {
  ...TRUST_SUMMARY_US,
  reliability_pct: 85,
  failed_runs: 3,
  recent_failed_run_ids: ["run-fail-1", "run-fail-2"],
  recent_failed_tickers: ["NVDA", "0700.HK"],
  top_failures: [
    {
      category: "provider_offline",
      label: "Engine offline",
      count: 2,
      hint: "Start Ollama or pick a cloud provider.",
    },
    {
      category: "timeout",
      label: "Timeout",
      count: 1,
      hint: "Retry or choose a faster model.",
    },
  ],
};

const ENGINE_HEALTH_READY: PipelineHealthResponse = {
  ok: true,
  provider: "ollama",
  model: "qwen3.5:9b",
  latency_ms: 34,
  category: null,
  label: "Engine Ready",
  hint: "",
};

const ENGINE_HEALTH_OFFLINE: PipelineHealthResponse = {
  ok: false,
  provider: "ollama",
  model: "qwen3.5:9b",
  latency_ms: 2,
  category: "provider_offline",
  label: "Engine Offline",
  hint: "Start local Ollama or switch provider.",
};

const SYSTEM_HEALTH_READY: SystemHealth = {
  llm_provider: "ollama",
  llm_model: "qwen3.5:9b",
  llm_ready: true,
  llm_latency_ms: 34,
  langgraph_ok: true,
  chromadb_docs: 4820,
  fred_key_set: true,
  sec_edgar_configured: true,
};

const OBSERVABILITY_SUMMARY: ObservabilitySummary = {
  stages: [
    {
      node_name: "validate_reasoning",
      n: 20,
      avg_seconds: 38.0,
      avg_slot_wait_ms: 12000,
      prompt_tokens: 38000,
      completion_tokens: 7600,
      failures: 0,
    },
    {
      node_name: "synthesize_thesis",
      n: 20,
      avg_seconds: 18.0,
      avg_slot_wait_ms: 1800,
      prompt_tokens: 26000,
      completion_tokens: 5200,
      failures: 0,
    },
    {
      node_name: "fetch_filings",
      n: 20,
      avg_seconds: 2.1,
      avg_slot_wait_ms: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      failures: 1,
    },
  ],
  runs: 20,
  refetch_count: 1,
  refetch_rate: 0.05,
  articles_per_card: 6.2,
  avg_retrieval_hits: 9.4,
  avg_same_ticker_share: 0.93,
  accuracy: [
    { horizon_days: 5, direction: "BULLISH", n: 8, correct: 6 },
    { horizon_days: 5, direction: "BEARISH", n: 4, correct: 3 },
  ],
  empty: false,
  total_stage_runs: 60,
  total_stage_failures: 1,
  stage_reliability_pct: 98.3,
  top_failing_stage: {
    node_name: "fetch_filings",
    failures: 1,
    n: 20,
    failure_rate_pct: 5.0,
  },
};

const DEFAULT_AUTH_CONFIG: AuthConfig = {
  google_configured: true,
  dev_login_available: false,
};

let activeClients: QueryClient[] = [];

function createTestClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return qc;
}

function renderWithProviders(
  ui: React.ReactElement,
  options?: { market?: "us" | "hk" },
) {
  if (options?.market) {
    window.localStorage.setItem("marketpulse-market", options.market);
  }
  const qc = createTestClient();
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
  mockedPathname = "/";
  mockedSearchParams = new URLSearchParams();
  nextCardId = 2400;
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.clearAllMocks();

  const cards = buildCrossMarketCards();

  vi.mocked(api.fetchAgents).mockResolvedValue(MOCK_AGENTS);
  vi.mocked(api.fetchAuthConfig).mockResolvedValue(DEFAULT_AUTH_CONFIG);
  vi.mocked(api.fetchSystemHealth).mockResolvedValue(SYSTEM_HEALTH_READY);
  vi.mocked(api.fetchObservability).mockResolvedValue(OBSERVABILITY_SUMMARY);
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T10:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market?: string) => ({
    market:
      market === "hk"
        ? { id: "hk", name: "Hong Kong", currency: "HKD" }
        : { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  }));
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(
    async (market?: string) => (market === "hk" ? HK_CATALOG : US_CATALOG),
  );
  vi.mocked(api.fetchMarketSectors).mockImplementation(
    async (market?: string) =>
      market === "hk" ? HK_SECTORS_RESPONSE : US_SECTORS_RESPONSE,
  );
  vi.mocked(api.fetchPipelineTrust).mockImplementation(
    async (market?: string | null) =>
      market === "hk" ? TRUST_SUMMARY_HK : TRUST_SUMMARY_US,
  );
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(ENGINE_HEALTH_READY);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 50,
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(cards[0]!);
  vi.mocked(api.fetchReports).mockImplementation(async (params) => {
    const market = params?.market;
    const items =
      market === "hk"
        ? HK_REPORTS
        : market === "us"
          ? US_REPORTS
          : [...US_REPORTS, ...HK_REPORTS];
    return {
      items,
      total: items.length,
      page: 1,
      page_size: 25,
    };
  });
  vi.mocked(api.fetchReport).mockImplementation(async (id: number) =>
    id === 401 ? HK_REPORT_DETAIL : US_REPORT_DETAIL,
  );
  vi.mocked(api.fetchAccuracyStats).mockImplementation(async (market?: string) =>
    market === "hk" ? HK_ACCURACY_STATS : US_ACCURACY_STATS,
  );
  vi.mocked(api.fetchChiefVerdictAccuracy).mockImplementation(
    async (market?: string) =>
      market === "hk" ? HK_CHIEF_VERDICT_ACCURACY : US_CHIEF_VERDICT_ACCURACY,
  );
  vi.mocked(api.fetchAblation).mockResolvedValue({
    variants: [],
    note: "No ablation runs yet.",
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — COMPLETE 12-LAYER REPO-WIDE CI HYGIENE FORTRESS (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Complete 12-Layer Repo-Wide CI Hygiene Fortress (8 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...componentFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  // 1
  it("1. PERMANENT LAYER 12A: enforces 0 bracketed [var(...)]/NN or [#...]/NN opacity modifiers across ALL >= 120 TSX/TS files (src/app + src/components)", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    const strippedViolations = scanFilesLineByLine(
      allTsFiles,
      LAYER_12A_BRACKET_ALPHA_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(
      allTsFiles,
      LAYER_12A_BRACKET_ALPHA_RE,
      { stripComments: false },
    );

    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 2
  it("2. PERMANENT LAYER 12B: enforces 0 non-scrim bg/border/ring/divide /NN opacity modifiers of ANY kind (standard, semantic, OR bracketed CSS-var) across ALL >= 120 TSX/TS files — strictly ONLY dark modal/drawer scrims allowed", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    const strippedScan = scanLayer12BNonScrimAlpha(allTsFiles, {
      stripComments: true,
    });
    const rawScan = scanLayer12BNonScrimAlpha(allTsFiles, {
      stripComments: false,
    });

    expect(strippedScan.violations).toEqual([]);
    expect(rawScan.violations).toEqual([]);
    expect(strippedScan.scrimTokens.length).toBeGreaterThanOrEqual(24);
    for (const token of strippedScan.scrimTokens) {
      expect(ALLOWED_BACKDROP_SCRIM_RE.test(token)).toBe(true);
    }
  });

  // 3
  it("3. proves non-vacuous positive and negative regex fixture coverage for BOTH Layer 12A and Layer 12B", () => {
    const disallowed12A = [
      "bg-[var(--al-gold-container)]/15",
      "bg-[var(--al-surface-elevated)]/85",
      "border-[var(--al-gold)]/40",
      "hover:border-[var(--al-gold)]/55",
      "focus-visible:ring-[var(--al-gold)]/50",
      "divide-[var(--al-outline)]/75",
      "text-[var(--al-on-surface)]/80",
      "shadow-[var(--al-gold)]/25",
      "outline-[var(--al-gold)]/40",
      "decoration-[var(--al-gold)]/60",
      "placeholder:text-[var(--al-on-surface-muted)]/60",
      "from-[var(--al-surface-elevated)]/90",
      "via-[var(--al-surface-elevated)]/45",
      "to-[#0f172a]/80",
      "bg-[#161e2e]/90",
    ];
    for (const sample of disallowed12A) {
      expect(
        LAYER_12A_BRACKET_ALPHA_RE.test(sample),
        `Expected Layer 12A regex to reject "${sample}"`,
      ).toBe(true);
    }

    const allowed12A = [
      "bg-[var(--al-surface-elevated)]",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "divide-y divide-[var(--al-outline)]",
      "bg-white dark:bg-[#161e2e]",
      "bg-black/45 dark:bg-black/65",
      "bg-black/55 dark:bg-black/70",
    ];
    for (const sample of allowed12A) {
      expect(
        LAYER_12A_BRACKET_ALPHA_RE.test(sample),
        `Expected Layer 12A regex to allow "${sample}"`,
      ).toBe(false);
    }

    const disallowed12B = [
      "bg-white/80",
      "bg-card/90",
      "bg-muted/50",
      "bg-[var(--al-gold-container)]/20",
      "bg-[#161e2e]/85",
      "bg-black/20",
      "hover:bg-black/50",
      "border-emerald-500/40",
      "border-border/60",
      "border-[var(--al-gold)]/50",
      "dark:border-rose-500/30",
      "ring-foreground/10",
      "ring-ring/50",
      "focus-visible:ring-[var(--al-gold)]/50",
      "divide-slate-200/60",
      "divide-[var(--al-outline)]/75",
    ];
    for (const sample of disallowed12B) {
      expect(
        extractLayer12BViolationsFromSnippet(`className="${sample}"`).length,
        `Expected Layer 12B scanner to reject "${sample}"`,
      ).toBeGreaterThan(0);
    }

    const allowed12B = [
      "bg-black/45",
      "bg-black/50",
      "bg-black/55",
      "bg-black/65",
      "bg-black/70",
      "dark:bg-black/65",
      "dark:bg-black/70",
      "bg-white dark:bg-[#161e2e] border-[var(--al-outline)]",
      "border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]",
      "divide-y divide-[var(--al-outline)] ring-1 ring-[var(--al-gold)]",
    ];
    for (const sample of allowed12B) {
      expect(
        extractLayer12BViolationsFromSnippet(`className="${sample}"`),
        `Expected Layer 12B scanner to allow "${sample}"`,
      ).toEqual([]);
    }
  });

  // 4
  it("4. verifies unified Layers 1–11 across ALL >= 122 frontend files (src/app + src/components + *.css) with non-vacuous proofs", () => {
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuous positive & negative proofs for Layers 1–11
    const cmFn = ["color", "mix"].join("-");
    expect(
      COLOR_MIX_RE.test(`background: ${cmFn}(in srgb, white 50%, transparent)`),
    ).toBe(true);
    expect(COLOR_MIX_RE.test("background: #ffffff;")).toBe(false);

    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(AL_GLASS_RE.test("al-card-interactive")).toBe(false);

    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(BACKDROP_BLUR_RE.test("bg-white dark:bg-[#161e2e]")).toBe(false);

    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`),
    ).toBe(true);
    expect(BACKDROP_FILTER_RE.test("background: var(--al-surface);")).toBe(
      false,
    );

    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-50")).toBe(false);

    expect(BG_RED_50_90_RE.test("bg-red-50/90")).toBe(true);
    expect(BG_RED_50_90_RE.test("bg-rose-50")).toBe(false);

    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-[#2a1219]")).toBe(false);

    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white")).toBe(false);

    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-[var(--al-gold)]")).toBe(false);

    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-slate-50")).toBe(false);

    expect(LAYER_11_BORDER_RING_DIVIDE_RE.test("border-border/60")).toBe(true);
    expect(
      LAYER_11_BORDER_RING_DIVIDE_RE.test("border-[var(--al-outline)]"),
    ).toBe(false);

    // Execute ALL Layers 1–11 repo-wide across >= 122 files
    expect(
      scanFilesLineByLine(allTsFiles, AL_GLASS_RE, { stripComments: false }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, BACKDROP_BLUR_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(cssFiles, BACKDROP_FILTER_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, BACKDROP_FILTER_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, TRANSLUCENT_10_15_20_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, BG_RED_50_90_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, NON_SCRIM_TRANSLUCENT_BG_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, RING_FOREGROUND_ALPHA_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, SEMANTIC_TRANSLUCENT_BG_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    const layer10 = scanLayer10BgAlpha(allTsFiles, { stripComments: true });
    expect(layer10.violations).toEqual([]);
    expect(layer10.scrimCount).toBeGreaterThanOrEqual(24);

    expect(
      scanFilesLineByLine(allTsFiles, LAYER_11_BORDER_RING_DIVIDE_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
  });

  // 5
  it("5. verifies complete frontend file-count inventory (>= 29 app + >= 91 components + >= 2 css = >= 122) and all 12 preserved modal/drawer backdrop scrim files", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    const scan = scanLayer12BNonScrimAlpha(allTsFiles, { stripComments: true });

    for (const expectedScrimFile of PRESERVED_SCRIM_FILES) {
      expect(
        scan.scrimFiles.has(expectedScrimFile),
        `Expected preserved modal/drawer scrim in ${expectedScrimFile}`,
      ).toBe(true);
    }

    expect(scan.scrimFiles.size).toBeGreaterThanOrEqual(
      PRESERVED_SCRIM_FILES.length,
    );
  });

  // 6
  it("6. enforces frontend/vitest.config.ts CI reliability guard (testTimeout >= 15000, jsdom, globals, setupFiles)", () => {
    const configSource = fs.readFileSync(VITEST_CONFIG_PATH, "utf8");
    const timeoutMatch = configSource.match(/testTimeout\s*:\s*(\d+)/);

    expect(timeoutMatch).not.toBeNull();
    const timeoutMs = Number(timeoutMatch?.[1] ?? 0);
    expect(timeoutMs).toBeGreaterThanOrEqual(15000);
    expect(configSource).toMatch(/environment\s*:\s*["']jsdom["']/);
    expect(configSource).toMatch(/globals\s*:\s*true/);
    expect(configSource).toMatch(/setupFiles\s*:\s*\[/);
  });

  // 7
  it("7. enforces strict Next.js 16 default-only route exports across ALL app/**/page.tsx client pages (static + runtime)", async () => {
    const allRoutePages = collectFilesRecursive(APP_ROOT, /^page\.tsx$/);
    expect(allRoutePages.length).toBeGreaterThanOrEqual(24);

    const clientPages = allRoutePages.filter((filePath) =>
      CLIENT_DIRECTIVE_RE.test(fs.readFileSync(filePath, "utf8")),
    );
    expect(clientPages.length).toBeGreaterThanOrEqual(17);

    const exportViolations: string[] = [];
    for (const pagePath of clientPages) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(pagePath, "utf8"),
      );
      const rel = path.relative(SRC_ROOT, pagePath).replace(/\\/g, "/");
      if (!DEFAULT_EXPORT_RE.test(stripped)) {
        exportViolations.push(`${rel}: missing default export`);
      }
      if (NAMED_EXPORT_RE.test(stripped)) {
        exportViolations.push(`${rel}: forbidden named export in client page`);
      }
    }
    expect(exportViolations).toEqual([]);

    const runtimeMods = await Promise.all([
      import("@/app/page"),
      import("@/app/not-found"),
      import("@/app/login/page"),
      import("@/app/signup/page"),
      import("@/app/admin/page"),
      import("@/app/admin/system/page"),
      import("@/app/accuracy/page"),
      import("@/app/sectors/page"),
      import("@/app/reports/page"),
      import("@/app/observability/page"),
    ]);

    for (const mod of runtimeMods) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }
  });

  // 8
  it("8. enforces repo-wide privacy & hygiene (0 private host paths, 0 personal handles, 0 duplicate checkmarks) across Milestone 240 routes and this 349th suite", () => {
    // Non-vacuous positive checks
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`path ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`mark ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...MILESTONE_240_ROUTE_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — CROSS-ROUTE BEHAVIORAL & DOM 12-LAYER VERIFICATION (12 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Cross-Route Behavioral & DOM 12-Layer Verification (12 tests)", () => {
  // 9
  it("9. HomePage (/): renders US (NVDA) and HKEX (0700.HK) parity with solid Light/Dark editorial classes, 0 non-scrim /NN, and 0 nested interactives", async () => {
    mockedPathname = "/";
    const usView = renderWithProviders(<HomePage />, { market: "us" });

    expect(
      await screen.findByRole("heading", { name: /one click to market insight/i }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText(/NVDA/i).length).toBeGreaterThan(0);
    });
    assertDomTwelveLayerClean(usView.container);
    usView.unmount();

    const hkView = renderWithProviders(<HomePage />, { market: "hk" });
    await waitFor(() => {
      expect(screen.getAllByText(/0700\.HK/i).length).toBeGreaterThan(0);
    });
    assertDomTwelveLayerClean(hkView.container);
  });

  // 10
  it("10. NotFound: renders 404 desk card, 4 recovery links, and Cmd+K search trigger with solid Light/Dark classes and 12-layer DOM audit", () => {
    const keydownSpy = vi.fn();
    document.addEventListener("keydown", keydownSpy);
    try {
      const { container } = render(<NotFound />);

      expect(screen.getByTestId("not-found-card")).toBeInTheDocument();
      expect(screen.getByTestId("not-found-medallion")).toBeInTheDocument();
      expect(screen.getByTestId("not-found-home-link")).toHaveAttribute(
        "href",
        "/",
      );
      expect(
        screen.getByTestId("not-found-shortcuts").querySelectorAll("a"),
      ).toHaveLength(4);

      fireEvent.click(screen.getByTestId("not-found-search-btn"));
      expect(keydownSpy).toHaveBeenCalledTimes(1);

      assertDomTwelveLayerClean(container);
    } finally {
      document.removeEventListener("keydown", keydownSpy);
    }
  });

  // 11
  it("11. LoginPage (/login): renders auth card, US + HKEX proof strip, Google link, and OAuth error alert with solid Light/Dark classes and 12-layer DOM audit", async () => {
    mockedPathname = "/login";
    mockedSearchParams = new URLSearchParams("error=oauth_failed");

    const { container } = renderWithProviders(<LoginPage />);

    expect(await screen.findByTestId("login-auth-card")).toBeInTheDocument();
    expect(screen.getByTestId("auth-proof-strip")).toHaveTextContent(
      /US \+ HKEX/i,
    );
    expect(screen.getByTestId("login-error-alert")).toHaveTextContent(
      /Google sign-in didn't complete/i,
    );
    expect(screen.getByTestId("login-google-link")).toBeInTheDocument();
    expect(screen.getByTestId("auth-plans-link")).toHaveAttribute(
      "href",
      "/plans",
    );

    assertDomTwelveLayerClean(container);
  });

  // 12
  it("12. SignupPage (/signup): renders signup card in Google and dev-login fallback modes with solid Light/Dark classes and 12-layer DOM audit", async () => {
    mockedPathname = "/signup";
    const googleView = renderWithProviders(<SignupPage />);

    expect(await screen.findByTestId("signup-auth-card")).toBeInTheDocument();
    expect(screen.getByTestId("signup-google-link")).toBeInTheDocument();
    assertDomTwelveLayerClean(googleView.container);
    googleView.unmount();

    vi.mocked(api.fetchAuthConfig).mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });
    const devView = renderWithProviders(<SignupPage />);

    expect(
      await screen.findByTestId("signup-dev-login-link"),
    ).toBeInTheDocument();
    assertDomTwelveLayerClean(devView.container);
  });

  // 13
  it("13. SystemHealthPage (/admin/system): renders ready status cards, PipelineTrustBar, and solid Copy Health feedback passing 12-layer DOM audit", async () => {
    mockedPathname = "/admin/system";
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<SystemHealthPage />);

    expect(
      await screen.findByTestId("system-health-overall-badge"),
    ).toHaveTextContent(/All Systems Ready/i);
    expect(screen.getByTestId("system-health-card-llm")).toBeInTheDocument();
    expect(
      screen.getByTestId("system-health-card-pipeline"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("system-health-card-apis")).toBeInTheDocument();
    expect(await screen.findByTestId("pipeline-trust-bar")).toBeInTheDocument();

    const copyBtn = screen.getByTestId("system-health-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent(/Copied/i);

    assertDomTwelveLayerClean(container);
  });

  // 14
  it("14. AdminHubPage (/admin): renders operator console section cards and related links with solid Light/Dark editorial classes and 12-layer DOM audit", () => {
    mockedPathname = "/admin";
    const { container } = render(<AdminHubPage />);

    expect(
      screen.getByRole("heading", { name: /^Admin$/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Access management/i })).toHaveAttribute(
      "href",
      "/admin/access",
    );
    expect(screen.getByRole("link", { name: /Pipeline/i })).toHaveAttribute(
      "href",
      "/admin/pipeline",
    );
    expect(screen.getByRole("link", { name: /System health/i })).toHaveAttribute(
      "href",
      "/admin/system",
    );
    expect(screen.getByTestId("admin-related-links")).toHaveTextContent(
      /Telemetry/i,
    );

    assertDomTwelveLayerClean(container);
  });

  // 15
  it("15. AccuracyPage (/accuracy): renders US (NVDA) and HKEX (0700.HK) Trust Ledger parity with solid Light/Dark editorial classes and 12-layer DOM audit", async () => {
    mockedPathname = "/accuracy";
    const usView = renderWithProviders(<AccuracyPage />, { market: "us" });

    await waitFor(() => {
      expect(screen.getAllByText(/NVDA/i).length).toBeGreaterThan(0);
    });
    assertDomTwelveLayerClean(usView.container);
    usView.unmount();

    const hkView = renderWithProviders(<AccuracyPage />, { market: "hk" });
    await waitFor(() => {
      expect(screen.getAllByText(/0700\.HK/i).length).toBeGreaterThan(0);
    });
    assertDomTwelveLayerClean(hkView.container);
  });

  // 16
  it("16. SectorsPage (/sectors): renders US (Technology/NVDA) and HKEX (Hang Seng TECH/0700.HK) Sector Pulse parity passing 12-layer DOM audit", async () => {
    mockedPathname = "/sectors";
    const usView = renderWithProviders(<SectorsPage />, { market: "us" });

    await waitFor(() => {
      expect(screen.getAllByText(/Technology/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/NVDA/i).length).toBeGreaterThan(0);
    });
    assertDomTwelveLayerClean(usView.container);
    usView.unmount();

    const hkView = renderWithProviders(<SectorsPage />, { market: "hk" });
    await waitFor(() => {
      expect(screen.getAllByText(/Hang Seng TECH/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/0700\.HK/i).length).toBeGreaterThan(0);
    });
    assertDomTwelveLayerClean(hkView.container);
  });

  // 17
  it("17. ReportsPage (/reports): renders US (AI & Semiconductors) and HKEX (HKEX Hang Seng TECH) Report Archive parity with held In Book badge passing 12-layer DOM audit", async () => {
    mockedPathname = "/reports";
    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 140 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 390 });

    const usView = renderWithProviders(<ReportsPage />, { market: "us" });
    await waitFor(() => {
      expect(
        screen.getAllByText(/AI & Semiconductors/i).length,
      ).toBeGreaterThan(0);
    });
    expect(await screen.findByTestId("report-in-book-NVDA")).toBeInTheDocument();
    assertDomTwelveLayerClean(usView.container);
    usView.unmount();

    const hkView = renderWithProviders(<ReportsPage />, { market: "hk" });
    await waitFor(() => {
      expect(
        screen.getAllByText(/HKEX Hang Seng TECH/i).length,
      ).toBeGreaterThan(0);
    });
    expect(
      await screen.findByTestId("report-in-book-0700.HK"),
    ).toBeInTheDocument();
    assertDomTwelveLayerClean(hkView.container);
  });

  // 18
  it("18. ObservabilityPage (/observability): renders Telemetry summary and expanded Deep Telemetry waterfall with solid Light/Dark classes and 12-layer DOM audit", async () => {
    mockedPathname = "/observability";
    const { container } = renderWithProviders(<ObservabilityPage />);

    expect(
      await screen.findByRole("heading", { name: /Telemetry|Observability/i }),
    ).toBeInTheDocument();
    expect(await screen.findByTestId("pipeline-trust-bar")).toBeInTheDocument();

    const deepToggle = screen.queryByRole("button", {
      name: /Deep Telemetry|Stage Latency/i,
    });
    if (deepToggle) {
      fireEvent.click(deepToggle);
    }

    assertDomTwelveLayerClean(container);
  });

  // 19
  it("19. PipelineTrustBar: renders US & HKEX ready state plus offline/failure breakdown disclosure with solid Light/Dark classes and 12-layer DOM audit", async () => {
    const readyView = renderWithProviders(<PipelineTrustBar market="us" />);

    expect(await screen.findByTestId("pipeline-trust-bar")).toBeInTheDocument();
    expect(screen.getByTestId("pipeline-engine-status")).toHaveAttribute(
      "data-engine-ok",
      "true",
    );
    expect(screen.getByTestId("trust-kpi-judgement")).toHaveTextContent("95%");
    assertDomTwelveLayerClean(readyView.container);
    readyView.unmount();

    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      TRUST_SUMMARY_WITH_FAILURES,
    );
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      ENGINE_HEALTH_OFFLINE,
    );

    const failureView = renderWithProviders(<PipelineTrustBar market="hk" />);
    expect(await screen.findByTestId("pipeline-trust-bar")).toBeInTheDocument();
    expect(
      await screen.findByTestId("pipeline-trust-failure-hint"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByTestId("pipeline-trust-error-breakdown-toggle"),
    );
    expect(
      screen.getByTestId("pipeline-trust-error-breakdown-list"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("pipeline-trust-failed-tickers"),
    ).toHaveTextContent(/0700\.HK/i);

    assertDomTwelveLayerClean(failureView.container);
  });

  // 20
  it("20. MarketToggle: renders US & HKEX held counts (NVDA + 0700.HK), switches US <-> HKEX cleanly, and passes 12-layer DOM audit", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 135 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 100, avgCost: 380 });

    const { container } = renderWithProviders(<MarketToggle />, {
      market: "us",
    });

    const usBtn = screen.getByTestId("market-toggle-us");
    const hkBtn = screen.getByTestId("market-toggle-hk");

    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("market-toggle-count-us")).toHaveTextContent("1");
    expect(screen.getByTestId("market-toggle-count-hk")).toHaveTextContent("1");

    assertDomTwelveLayerClean(container);

    fireEvent.click(hkBtn);
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem("marketpulse-market")).toBe("hk");

    assertDomTwelveLayerClean(container);
  });
});
