/**
 * Cycle 236 — Track 236A (336th Vitest Suite, EXACTLY 20 tests):
 * Backend Agents Scope Filtering, Single Lookup & Case-Insensitive Name Guard +
 * Zero-Bracket-Alpha & 11-Layer Solid Editorial Craft Sweep across
 * `TradeJournalPanel.tsx` and `CommandPalette.tsx`.
 *
 * - Block 1 — Static Zero-Bracket-Alpha & 11-Layer Hygiene Guards (5 tests):
 *   1. Enforces 0 bracketed `[...]/NN` alpha utilities across `TradeJournalPanel.tsx`
 *      and `CommandPalette.tsx` (raw & comment-stripped, non-vacuous fixtures).
 *   2. Enforces 0 non-scrim `/NN` alpha utilities of ANY kind across both components
 *      while verifying preservation of intentional modal scrims (`bg-black/55 dark:bg-black/70`
 *      and `bg-black/45 dark:bg-black/65`).
 *   3. Enforces full 11-layer hygiene (`color-mix(`, `.al-glass`, `backdrop-blur`,
 *      `backdrop-filter`, `/10`/`/15`/`/20`, `dark:bg-*-950/`, `ring-foreground/`,
 *      semantic translucent bg, Layer 10 non-scrim bg alpha, Layer 11 border/ring/divide).
 *   4. Verifies crisp solid Light/Dark editorial replacement tokens and preserved
 *      `data-testid` anchors across both components.
 *   5. Enforces zero private host paths, zero personal handles, and zero duplicate
 *      checkmarks across all Track 236A owned backend & frontend source and test files.
 *
 * - Block 2 — Backend `agents.py`, Repository & Pytest Contract Assertions (5 tests):
 *   6. `GET /api/v1/agents` optional `scope` Query normalization (`all | builtin | custom`)
 *      and HTTP 400 invalid scope detail contract.
 *   7. `GET /api/v1/agents/{agent_id}` single lookup via `agent_repo.get_agent` returning
 *      `AgentSummarySchema` without `identity_layer` and HTTP 404 `"Agent not found."`.
 *   8. `POST /api/v1/agents` case-insensitive duplicate name guard raising HTTP 409 Conflict
 *      before insert via `AgentNameConflictError` / `IntegrityError`.
 *   9. `backend/app/db/repositories/agents.py` per-user isolation across `has_visible_agent_name`,
 *      `list_agents`, `get_agent`, and `delete_agent`.
 *  10. `backend/tests/test_agents_filtering_and_lookup.py` defines EXACTLY 5 pytest tests.
 *
 * - Block 3 — `TradeJournalPanel` Behavioral RTL & Live DOM Audits (5 tests):
 *  11. US (`NVDA` / `MSFT`) ledger solid focus/hover/placeholder tokens & 0 nested interactives.
 *  12. HKEX (`0700.HK`) board-lot ledger, `HK$ Equiv` FX toggle, `Arm Stop` -> `Stop Armed`,
 *      and `Fill -> Open` undo banner with 0 non-scrim alpha & 0 nested interactives.
 *  13. `ManualTradeEntryModal` US & HKEX (`700` -> `0700.HK`) live sizing, preserved
 *      `bg-black/55 dark:bg-black/70` scrim, solid inputs/presets, and submission flow.
 *  14. Edge Autopsy & Discipline Streak strip solid focus rings & emerald confirmations.
 *  15. Privacy mask (`Hide $`), currency-empty, and search/filter reset states solid craft audit.
 *
 * - Block 4 — `CommandPalette` Behavioral RTL & Live DOM Audits (5 tests):
 *  16. Trigger button + empty-query portal (`cmdk-backdrop`) preserved `bg-black/45 dark:bg-black/65`
 *      scrim, Guided Demo strip, and 0 non-scrim alpha / 0 nested interactives.
 *  17. Quick-filter chips (`In Book`, `Alerts`, `Notes`, `Pinned`, `Audio`), `Clear` & `ESC`
 *      buttons solid border & focus-ring audit.
 *  18. US (`NVDA`, `NVDA vs MSFT`) search & pair compare solid subtitle contrast, solid
 *      `Compare` badge, solid icon wells, and live signal pills.
 *  19. HKEX (`0700.HK`, `騰訊`, `0700.HK vs 9988.HK`, `持倉`, `提醒`, `筆記`) bilingual flows
 *      with solid `HKEX`/`PORTFOLIO`/`HELD` badges & 0 nested interactives.
 *  20. Keyboard navigation (`ArrowDown`/`ArrowUp`/`Escape`) + section `Clear` buttons solid
 *      craft and clean portal teardown.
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

import { CommandPalette, RECENT_CMDK_STORAGE_KEY } from "@/components/CommandPalette";
import {
  clearTradeJournalFxCache,
  JOURNAL_QUICK_LESSON_PRESETS,
  TradeJournalPanel,
} from "@/components/TradeJournalPanel";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import { resetGuidedDemoWorkspace } from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";
import type { SignalCard } from "@/types/api";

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
  fetchSignalCard: vi.fn(),
  updateMe: vi.fn(),
}));

// ── File Paths & CI Hygiene Scanners ─────────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const TRADE_JOURNAL_PATH = path.join(COMPONENTS_ROOT, "TradeJournalPanel.tsx");
const COMMAND_PALETTE_PATH = path.join(COMPONENTS_ROOT, "CommandPalette.tsx");
const OWNED_COMPONENTS = [TRADE_JOURNAL_PATH, COMMAND_PALETTE_PATH] as const;

const BACKEND_AGENTS_ROUTE_PATH = path.resolve(
  __dirname,
  "../../../backend/app/api/routes/agents.py",
);
const BACKEND_AGENTS_REPO_PATH = path.resolve(
  __dirname,
  "../../../backend/app/db/repositories/agents.py",
);
const BACKEND_AGENTS_PYTEST_PATH = path.resolve(
  __dirname,
  "../../../backend/tests/test_agents_filtering_and_lookup.py",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "agents-lookup-and-journal-cmdk-zero-bracket-alpha.test.tsx",
);

const BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const ANY_ALPHA_UTILITY_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2})\b/g;

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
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
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_11_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/;

const ALLOWED_SCRIM_BY_FILE: Readonly<Record<string, ReadonlySet<string>>> = {
  "TradeJournalPanel.tsx": new Set(["bg-black/55", "dark:bg-black/70"]),
  "CommandPalette.tsx": new Set(["bg-black/45", "dark:bg-black/65"]),
};

const ALL_ALLOWED_MODAL_SCRIMS = new Set([
  "bg-black/45",
  "dark:bg-black/65",
  "bg-black/55",
  "dark:bg-black/70",
]);

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function extractPythonFunctionBlock(source: string, fnName: string): string {
  const defRe = new RegExp(`(?:async\\s+)?def\\s+${fnName}\\s*\\(`);
  const match = defRe.exec(source);
  if (!match) return "";
  const rest = source.slice(match.index);
  const nextMatch = /\n(?:@router\.|(?:async\\s+)?def\s+|class\s+)/.exec(
    rest.slice(1),
  );
  return nextMatch ? rest.slice(0, nextMatch.index + 1) : rest;
}

function findAlphaUtilitiesInText(
  source: string,
  allowedTokens?: ReadonlySet<string>,
): { violations: string[]; allowedMatches: string[] } {
  const violations: string[] = [];
  const allowedMatches: string[] = [];
  const lines = source.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    for (const match of line.matchAll(ANY_ALPHA_UTILITY_RE)) {
      const token = match[1] ?? "";
      if (allowedTokens?.has(token)) {
        allowedMatches.push(token);
      } else {
        violations.push(`L${i + 1}: [${token}] ${line.trim()}`);
      }
    }
  }
  return { violations, allowedMatches };
}

function assertDomZeroBracketAlphaAndElevenLayerClean(
  root: HTMLElement,
  options?: { allowedScrims?: ReadonlySet<string> },
): void {
  const allowedScrims = options?.allowedScrims ?? ALL_ALLOWED_MODAL_SCRIMS;

  // Strictly zero nested interactive controls (`a button, button a, a a, button button`)
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(BRACKET_ALPHA_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(LAYER_11_BORDER_RING_DIVIDE_RE);

    for (const match of cls.matchAll(ANY_ALPHA_UTILITY_RE)) {
      const token = match[1] ?? "";
      expect(
        allowedScrims.has(token),
        `Unexpected non-scrim alpha token "${token}" in "${cls}"`,
      ).toBe(true);
    }
  }
}

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

function makeJournalEntry(
  overrides: Partial<TradeJournalEntry> & { id: string; ticker: string },
): TradeJournalEntry {
  const isHk = overrides.ticker.toUpperCase().endsWith(".HK");
  return {
    createdAt: "2026-12-21T08:00:00Z",
    currencyPrefix: isHk ? "HK$" : "$",
    direction: "LONG",
    stance: "BULLISH",
    entryPrice: isHk ? 500 : 195,
    stopPrice: isHk ? 490 : 185,
    targetPrice: isHk ? 530 : 225,
    plannedRr: 3.0,
    shares: isHk ? 100 : 25,
    lots: isHk ? 1 : null,
    lotSize: isHk ? 100 : null,
    notional: isHk ? 50_000 : 4_875,
    riskAmount: isHk ? 1_000 : 250,
    riskPct: 1.0,
    note: "Institutional pullback setup",
    lesson: null,
    status: "planned",
    ...overrides,
  };
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 23601,
    ticker: "NVDA",
    run_id: "run-236a",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "Hyperscaler rack shipments accelerate datacenter growth.",
    key_catalyst: "CoWoS wafer capacity ramp.",
    key_risk: "Export-control tightening.",
    confidence: 0.9,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    horizons: {
      short: { stance: "BUY", conviction: 4 },
      medium: { stance: "BUY", conviction: 5 },
    },
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

const LIVE_CMDK_SIGNALS: SignalCard[] = [
  makeSignalCard({
    id: 23601,
    ticker: "NVDA",
    signal: "BULLISH",
    conviction: 5,
    confidence: 0.91,
  }),
  makeSignalCard({
    id: 23602,
    ticker: "MSFT",
    signal: "BEARISH",
    conviction: 3,
    confidence: 0.78,
  }),
  makeSignalCard({
    id: 23603,
    ticker: "0700.HK",
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.87,
  }),
  makeSignalCard({
    id: 23604,
    ticker: "9988.HK",
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.75,
  }),
];

const activeQueryClients: QueryClient[] = [];

function renderCmdkWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeQueryClients.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function openPalette() {
  const trigger = screen.getByRole("button", { name: /open command palette/i });
  fireEvent.click(trigger);
  const backdrop = screen.getByTestId("cmdk-backdrop");
  const dialog = screen.getByRole("dialog", { name: /command palette/i });
  const input = within(dialog).getByLabelText(/search commands and tickers/i);
  return { trigger, backdrop, dialog, input };
}

beforeEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = "";
  deskAudio.setDeskSoundEnabled(false);
  resetGuidedDemoWorkspace();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearTradeJournalFxCache();
  vi.clearAllMocks();

  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 0.1285,
    as_of: "2026-12-25T10:00:00Z",
    source: "yfinance",
    cached: true,
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: LIVE_CMDK_SIGNALS,
    total: LIVE_CMDK_SIGNALS.length,
    page: 1,
    page_size: 40,
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  while (activeQueryClients.length > 0) {
    activeQueryClients.pop()?.clear();
  }
  document.body.style.overflow = "";
  deskAudio.setDeskSoundEnabled(false);
  resetGuidedDemoWorkspace();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearTradeJournalFxCache();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Zero-Bracket-Alpha & 11-Layer Hygiene Guards (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Zero-Bracket-Alpha & 11-Layer Hygiene Guards (5 tests)", () => {
  it("1. enforces ZERO bracketed [var(...)]/NN or [#hex]/NN alpha utilities in TradeJournalPanel.tsx and CommandPalette.tsx", () => {
    // Non-vacuous positive fixtures
    for (const sample of [
      "focus-visible:ring-[var(--al-gold)]/50",
      "hover:border-[var(--al-gold)]/45",
      "border-[var(--al-gold)]/35",
      "placeholder:text-[var(--al-on-surface-muted)]/80",
      "text-[#7c5a00]/85",
      "dark:text-[#f5d57a]/85",
      "focus-within:ring-[var(--al-gold)]/30",
    ]) {
      expect(
        BRACKET_ALPHA_RE.test(sample),
        `Expected regex to flag ${sample}`,
      ).toBe(true);
    }

    // Non-vacuous negative fixtures
    for (const sample of [
      "focus-visible:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "border-[var(--al-gold)]",
      "placeholder:text-[var(--al-on-surface-muted)]",
      "text-[#7c5a00] dark:text-[#f5d57a]",
      "bg-black/55 dark:bg-black/70",
      "bg-black/45 dark:bg-black/65",
    ]) {
      expect(
        BRACKET_ALPHA_RE.test(sample),
        `Expected regex to permit ${sample}`,
      ).toBe(false);
    }

    for (const filePath of OWNED_COMPONENTS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      const name = path.basename(filePath);
      expect(raw, `${name} raw bracket-alpha`).not.toMatch(BRACKET_ALPHA_RE);
      expect(stripped, `${name} stripped bracket-alpha`).not.toMatch(
        BRACKET_ALPHA_RE,
      );
    }
  });

  it("2. enforces ZERO non-scrim /NN alpha utilities of ANY kind while preserving intentional modal backdrop scrims", () => {
    for (const filePath of OWNED_COMPONENTS) {
      const name = path.basename(filePath);
      const allowed = ALLOWED_SCRIM_BY_FILE[name];
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);

      const rawScan = findAlphaUtilitiesInText(raw, allowed);
      const strippedScan = findAlphaUtilitiesInText(stripped, allowed);

      expect(rawScan.violations, `${name} raw non-scrim /NN`).toEqual([]);
      expect(strippedScan.violations, `${name} stripped non-scrim /NN`).toEqual(
        [],
      );
      expect(new Set(strippedScan.allowedMatches)).toEqual(allowed);
    }
  });

  it("3. enforces complete 11-layer solid editorial hygiene across TradeJournalPanel.tsx and CommandPalette.tsx", () => {
    for (const filePath of OWNED_COMPONENTS) {
      const name = path.basename(filePath);
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);

      expect(raw, `${name} color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(raw, `${name} .al-glass`).not.toMatch(AL_GLASS_RE);
      expect(stripped, `${name} backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, `${name} backdrop-filter`).not.toMatch(
        BACKDROP_FILTER_RE,
      );
      expect(stripped, `${name} /10 /15 /20`).not.toMatch(
        TRANSLUCENT_10_15_20_RE,
      );
      expect(stripped, `${name} dark:bg-*-950/`).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
      expect(stripped, `${name} ring-foreground/`).not.toMatch(
        RING_FOREGROUND_ALPHA_RE,
      );
      expect(stripped, `${name} semantic bg-*/NN`).not.toMatch(
        SEMANTIC_TRANSLUCENT_BG_RE,
      );
      expect(stripped, `${name} Layer 11 border/ring/divide`).not.toMatch(
        LAYER_11_BORDER_RING_DIVIDE_RE,
      );
    }
  });

  it("4. verifies solid editorial replacement tokens and preserved core data-testid anchors in both components", () => {
    const journalSrc = fs.readFileSync(TRADE_JOURNAL_PATH, "utf8");
    const cmdkSrc = fs.readFileSync(COMMAND_PALETTE_PATH, "utf8");

    for (const token of [
      "focus-visible:ring-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
      "focus-within:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "placeholder:text-[var(--al-on-surface-muted)]",
      "bg-black/55 dark:bg-black/70",
      "trade-journal-panel",
      "journal-manual-log-modal",
      "journal-manual-log-backdrop",
      "journal-sort-bar",
      "journal-edge-autopsy",
    ]) {
      expect(journalSrc, `TradeJournalPanel missing ${token}`).toContain(token);
    }

    for (const token of [
      "focus-visible:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "group-hover:border-[var(--al-gold)]",
      "border-[var(--al-gold)] bg-[var(--al-gold-container)]",
      "text-[#7c5a00] dark:text-[#f5d57a]",
      "bg-black/45",
      "dark:bg-black/65",
      "cmdk-backdrop",
      "cmdk-quick-chips",
      "cmdk-chip-book",
      "cmdk-empty-demo-strip",
    ]) {
      expect(cmdkSrc, `CommandPalette missing ${token}`).toContain(token);
    }
  });

  it("5. enforces zero private host paths, zero personal handles, and zero duplicate checkmarks across all Track 236A owned files", () => {
    const allOwnedFiles = [
      TRADE_JOURNAL_PATH,
      COMMAND_PALETTE_PATH,
      BACKEND_AGENTS_ROUTE_PATH,
      BACKEND_AGENTS_REPO_PATH,
      BACKEND_AGENTS_PYTEST_PATH,
      SELF_SUITE_PATH,
    ];

    for (const filePath of allOwnedFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(content, `${base} Windows user path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(content, `${base} macOS user path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(content, `${base} Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(content, `${base} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(content, `${base} duplicate checkmark`).not.toContain(
        DOUBLE_CHECK,
      );
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Backend `agents.py`, Repository & Pytest Contract Assertions (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Backend agents.py Scope Filtering, Single Lookup & Conflict Guard Contracts (5 tests)", () => {
  const routesSrc = fs.readFileSync(BACKEND_AGENTS_ROUTE_PATH, "utf8");
  const repoSrc = fs.readFileSync(BACKEND_AGENTS_REPO_PATH, "utf8");
  const pytestSrc = fs.readFileSync(BACKEND_AGENTS_PYTEST_PATH, "utf8");

  it("6. verifies GET /api/v1/agents supports optional scope (all | builtin | custom) with normalization and HTTP 400 on invalid scope", () => {
    const fn = extractPythonFunctionBlock(routesSrc, "list_agents");
    expect(routesSrc).toContain("Query");
    expect(fn).toContain("scope: str | None = Query(");
    expect(fn).toContain('.strip().lower()');
    expect(fn).toContain('"builtin"');
    expect(fn).toContain('"custom"');
    expect(fn).toContain("agent.is_builtin");
    expect(fn).toContain("status.HTTP_400_BAD_REQUEST");
    expect(fn).toContain("Invalid scope. Use 'all', 'builtin', or 'custom'.");
  });

  it("7. verifies GET /api/v1/agents/{agent_id} returns AgentSummarySchema without identity_layer and 404 'Agent not found.' for unknown/cross-user IDs", () => {
    const fn = extractPythonFunctionBlock(routesSrc, "get_agent_detail");
    expect(routesSrc).toContain('"/{agent_id}"');
    expect(fn).toContain("agent_repo.get_agent(db, agent_id, user_email=user)");
    expect(fn).toContain("status.HTTP_404_NOT_FOUND");
    expect(fn).toContain('detail="Agent not found."');
    expect(fn).toContain('exclude={"identity_layer"}');
  });

  it("8. verifies POST /api/v1/agents guards case-insensitive duplicate names before insert and raises HTTP 409 Conflict", () => {
    const createRoute = extractPythonFunctionBlock(
      routesSrc,
      "create_agent_skill",
    );
    const createRepo = extractPythonFunctionBlock(
      repoSrc,
      "create_agent_with_skill",
    );
    const helper = extractPythonFunctionBlock(
      repoSrc,
      "has_visible_agent_name",
    );

    expect(createRoute).toContain("agent_repo.AgentNameConflictError");
    expect(createRoute).toContain("IntegrityError");
    expect(createRoute).toContain("status.HTTP_409_CONFLICT");

    expect(helper).toContain(".strip().lower()");
    expect(helper).toContain("agents.c.is_builtin.is_(True)");
    expect(helper).toContain("agents.c.user_email == user_email");

    const guardIdx = createRepo.indexOf("has_visible_agent_name");
    const insertIdx = createRepo.indexOf("insert(agents)");
    expect(guardIdx).toBeGreaterThan(-1);
    expect(insertIdx).toBeGreaterThan(guardIdx);
  });

  it("9. verifies backend/app/db/repositories/agents.py preserves strict per-user isolation across list, get, duplicate check, and delete", () => {
    for (const fnName of [
      "list_agents",
      "get_agent",
      "has_visible_agent_name",
    ]) {
      const block = extractPythonFunctionBlock(repoSrc, fnName);
      expect(block, fnName).toContain("agents.c.is_builtin.is_(True)");
      expect(block, fnName).toContain("agents.c.user_email == user_email");
    }
    const delBlock = extractPythonFunctionBlock(repoSrc, "delete_agent");
    expect(delBlock).toContain('row["is_builtin"]');
    expect(delBlock).toContain('row["user_email"] != user_email');
  });

  it("10. verifies backend/tests/test_agents_filtering_and_lookup.py defines EXACTLY 5 pytest test functions", () => {
    const testDefs = pytestSrc.match(/^\s*(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(pytestSrc).toContain("/api/v1/agents?scope=builtin");
    expect(pytestSrc).toContain("/api/v1/agents?scope=custom");
    expect(pytestSrc).toContain("/api/v1/agents?scope=ALL");
    expect(pytestSrc).toContain("/api/v1/agents?scope=invalid");
    expect(pytestSrc).toContain("momentum analyst");
    expect(pytestSrc).toContain("Agent not found.");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — `TradeJournalPanel` Behavioral RTL & Live DOM Audits (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — TradeJournalPanel Behavioral RTL & Zero-Bracket-Alpha Live DOM Audits (5 tests)", () => {
  it("11. US ledger renders solid focus/hover/placeholder tokens across toolbar, sort bar, search, selects, and quick lifecycle controls", async () => {
    addTradeJournalEntry(
      makeJournalEntry({
        id: "us-nvda-planned",
        createdAt: "2026-12-20T09:00:00Z",
        ticker: "NVDA",
        status: "planned",
        lesson: "Waited for pullback to key support before entry.",
      }),
    );
    addTradeJournalEntry(
      makeJournalEntry({
        id: "us-msft-open",
        createdAt: "2026-12-21T09:00:00Z",
        ticker: "MSFT",
        entryPrice: 420,
        stopPrice: 405,
        targetPrice: 465,
        status: "open",
      }),
    );
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 190,
      currency: "USD",
    });

    render(<TradeJournalPanel />);
    await act(async () => {
      await Promise.resolve();
    });

    const panel = screen.getByTestId("trade-journal-panel");

    expect(screen.getByTestId("journal-manual-log-btn")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-privacy-toggle-btn")).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-search-input")).toHaveClass(
      "placeholder:text-[var(--al-on-surface-muted)]",
      "focus:border-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-sort-best_r")).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-status-select-us-nvda-planned")).toHaveClass(
      "focus:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-lesson-input-us-nvda-planned")).toHaveClass(
      "placeholder:text-[var(--al-on-surface-muted)]",
      "focus:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-quick-open-us-nvda-planned")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-arm-stop-btn-us-nvda-planned")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomZeroBracketAlphaAndElevenLayerClean(panel);
  });

  it("12. HKEX (0700.HK) board-lot flow supports HK$ Equiv FX toggle, Stop Armed toggle, and Fill -> Open undo banner cleanly", async () => {
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766656800,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_internet"],
              price: 518,
              change_1d_pct: 1.9,
              change_1w_pct: 3.8,
              volume: 14_000_000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766656800,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 205,
            change_1d_pct: 2.1,
            change_1w_pct: 4.0,
            volume: 35_000_000,
            error: null,
          },
        ],
      };
    });

    addTradeJournalEntry(
      makeJournalEntry({
        id: "hk-0700-open",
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
      makeJournalEntry({
        id: "us-nvda-open",
        ticker: "NVDA",
        status: "open",
        entryPrice: 195,
        stopPrice: 185,
        targetPrice: 225,
      }),
    );
    addTradeJournalEntry(
      makeJournalEntry({
        id: "hk-9988-planned",
        ticker: "9988.HK",
        status: "planned",
        entryPrice: 112,
        stopPrice: 105,
        targetPrice: 130,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 11_200,
        riskAmount: 700,
      }),
    );

    render(<TradeJournalPanel />);
    const fxBtn = await screen.findByTestId("journal-unified-currency-toggle");
    expect(fxBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(fxBtn);

    // Filter to HK$ scope and arm stop on 0700.HK
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    const armBtn = screen.getByTestId("journal-arm-stop-btn-hk-0700-open");
    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("Stop Armed");
    expect(armBtn).toHaveClass("border-[var(--al-gold)]");

    // Quick Fill -> Open triggers solid undo banner
    fireEvent.click(screen.getByTestId("journal-quick-open-hk-9988-planned"));
    const undoBanner = screen.getByTestId("journal-undo-banner");
    expect(undoBanner).toHaveTextContent("9988.HK");
    expect(screen.getByTestId("journal-undo-btn")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-undo-dismiss-btn")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomZeroBracketAlphaAndElevenLayerClean(
      screen.getByTestId("trade-journal-panel"),
    );
  });

  it("13. ManualTradeEntryModal preserves bg-black/55 dark:bg-black/70 scrim, normalizes HKEX 700 -> 0700.HK with solid inputs/chips, and saves", () => {
    render(<TradeJournalPanel />);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));

    const backdrop = screen.getByTestId("journal-manual-log-backdrop");
    expect(backdrop).toHaveClass("bg-black/55", "dark:bg-black/70");

    const modal = screen.getByTestId("journal-manual-log-modal");
    expect(modal).toBeInTheDocument();
    const tickerInput = screen.getByTestId("journal-manual-ticker");
    fireEvent.change(tickerInput, { target: { value: "700" } });
    fireEvent.change(screen.getByTestId("journal-manual-shares"), {
      target: { value: "100" },
    });
    fireEvent.change(screen.getByTestId("journal-manual-entry"), {
      target: { value: "510" },
    });
    fireEvent.change(screen.getByTestId("journal-manual-stop"), {
      target: { value: "495" },
    });
    fireEvent.change(screen.getByTestId("journal-manual-target"), {
      target: { value: "555" },
    });

    expect(
      screen.getByTestId("journal-manual-detected-ticker"),
    ).toHaveTextContent("0700.HK · HK$");
    expect(tickerInput).toHaveClass(
      "placeholder:text-[var(--al-on-surface-muted)]",
      "focus:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-manual-submit-btn")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );

    const preset = JOURNAL_QUICK_LESSON_PRESETS[0];
    const presetBtn = screen.getByTestId(
      `journal-manual-lesson-preset-${preset.id}`,
    );
    expect(presetBtn).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(presetBtn);

    assertDomZeroBracketAlphaAndElevenLayerClean(document.body);

    fireEvent.click(screen.getByTestId("journal-manual-submit-btn"));
    const saved = readTradeJournal();
    expect(saved).toHaveLength(1);
    expect(saved[0]?.ticker).toBe("0700.HK");
    expect(saved[0]?.currencyPrefix).toBe("HK$");
    expect(saved[0]?.lots).toBe(1);
    expect(saved[0]?.lesson).toBe(preset.text);
  });

  it("14. Edge Autopsy & Discipline Streak strip render solid focus rings, emerald confirmations, and oversized toggle", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    savePersonalRiskProfile({ defaultRiskPct: 1.5 });

    addTradeJournalEntry(
      makeJournalEntry({
        id: "autopsy-hk-win",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "0700.HK",
        status: "hit_target",
        plannedRr: 3.0,
        riskPct: 1.0,
      }),
    );
    addTradeJournalEntry(
      makeJournalEntry({
        id: "autopsy-us-loss",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "NVDA",
        status: "stopped",
        plannedRr: 2.5,
        riskPct: 2.3,
      }),
    );

    render(<TradeJournalPanel />);

    const applyCapBtn = screen.getByTestId("journal-apply-defensive-risk-btn");
    expect(applyCapBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    const saveLessonBtn = screen.getByTestId("journal-save-autopsy-note-btn");
    expect(saveLessonBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(saveLessonBtn);
    expect(saveLessonBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );

    const copyAutopsyBtn = screen.getByTestId("journal-copy-autopsy-btn");
    await act(async () => {
      fireEvent.click(copyAutopsyBtn);
    });
    expect(copyAutopsyBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );

    const oversizedBtn = screen.getByTestId("journal-streak-oversized-btn");
    expect(oversizedBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(oversizedBtn);
    expect(oversizedBtn).toHaveAttribute("aria-pressed", "true");

    assertDomZeroBracketAlphaAndElevenLayerClean(
      screen.getByTestId("trade-journal-panel"),
    );
  });

  it("15. Privacy mask (Hide $), search clear, filter-empty reset, and currency-empty reset states remain 100% solid", () => {
    addTradeJournalEntry(
      makeJournalEntry({
        id: "us-only-aapl",
        ticker: "AAPL",
        status: "planned",
      }),
    );

    render(<TradeJournalPanel />);
    const panel = screen.getByTestId("trade-journal-panel");

    // Toggle Hide $
    const privacyBtn = screen.getByTestId("journal-privacy-toggle-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(screen.getByTestId("journal-notional-us-only-aapl")).toHaveTextContent(
      "••••",
    );

    // Search miss -> solid reset button + solid search clear
    fireEvent.change(screen.getByTestId("journal-search-input"), {
      target: { value: "NONEXISTENT" },
    });
    expect(screen.getByTestId("journal-search-clear")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("journal-reset-search-filters")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );
    assertDomZeroBracketAlphaAndElevenLayerClean(panel);

    fireEvent.click(screen.getByTestId("journal-reset-search-filters"));

    // Currency-empty state (switch to HKD when only USD exists)
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(screen.getByTestId("journal-reset-currency-btn")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );
    assertDomZeroBracketAlphaAndElevenLayerClean(panel);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — `CommandPalette` Behavioral RTL & Live DOM Audits (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — CommandPalette Behavioral RTL & Zero-Bracket-Alpha Live DOM Audits (5 tests)", () => {
  it("16. trigger button & empty-query portal preserve bg-black/45 dark:bg-black/65 scrim and pass full zero-bracket-alpha DOM audit", async () => {
    renderCmdkWithProviders(<CommandPalette />);
    const { trigger, backdrop, dialog } = openPalette();

    await waitFor(() => {
      expect(api.fetchSignals).toHaveBeenCalled();
    });

    expect(trigger).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(backdrop).toHaveClass("bg-black/45", "dark:bg-black/65");
    expect(within(dialog).getByTestId("cmdk-chip-demo")).toHaveClass(
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomZeroBracketAlphaAndElevenLayerClean(document.body);
  });

  it("17. personal quick-filter chips (In Book, Alerts, Notes, Pinned, Audio), Clear, and ESC controls use crisp solid gold borders and focus rings", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 185,
      currency: "USD",
    });
    upsertSingleLevelAlert({
      id: "alert-nvda-stop-236a",
      ticker: "NVDA",
      kind: "stop",
      direction: "below",
      price: 178,
      currencyPrefix: "$",
      label: "Hard stop",
    });
    saveTickerNote("NVDA", "Hold core position into Blackwell ramp.");
    togglePinnedTicker("0700.HK");

    renderCmdkWithProviders(<CommandPalette />);
    const { dialog, input } = openPalette();

    for (const id of [
      "cmdk-chip-book",
      "cmdk-chip-alerts",
      "cmdk-chip-notes",
      "cmdk-chip-pinned",
      "cmdk-chip-audio",
    ]) {
      const chip = within(dialog).getByTestId(id);
      expect(chip).toHaveClass(
        "hover:border-[var(--al-gold)]",
        "focus-visible:ring-[var(--al-gold)]",
      );
    }

    fireEvent.change(input, { target: { value: "NVDA" } });
    const clearBtn = within(dialog).getByRole("button", {
      name: /clear search/i,
    });
    expect(clearBtn).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    const escBtn = within(dialog).getByRole("button", {
      name: /close command palette/i,
    });
    expect(escBtn).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomZeroBracketAlphaAndElevenLayerClean(document.body);
  });

  it("18. US search & pair compare (NVDA vs MSFT) render solid selected subtitle, solid Compare badge, solid icon wells, and live signal pills", async () => {
    renderCmdkWithProviders(<CommandPalette />);
    const { dialog, input } = openPalette();

    await waitFor(() => {
      expect(
        within(dialog).getByTestId("cmd-ticker-signal-NVDA"),
      ).toBeInTheDocument();
    });

    fireEvent.change(input, { target: { value: "NVDA vs MSFT" } });

    const compareOption = within(dialog).getByRole("option", {
      name: /Compare NVDA vs MSFT/i,
    });
    expect(compareOption).toHaveAttribute("aria-selected", "true");
    expect(within(compareOption).getByText("Compare")).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[var(--al-gold-container)]",
    );
    expect(
      within(compareOption).getByTestId("cmd-pair-signal-NVDA"),
    ).toBeInTheDocument();
    expect(
      within(compareOption).getByTestId("cmd-pair-signal-MSFT"),
    ).toBeInTheDocument();

    // Selected subtitle uses solid contrast (zero /85)
    const subtitle = compareOption.querySelector("p");
    expect(subtitle).not.toBeNull();
    expect(subtitle).toHaveClass("text-[#7c5a00]", "dark:text-[#f5d57a]");

    assertDomZeroBracketAlphaAndElevenLayerClean(document.body);
  });

  it("19. HKEX bilingual flows (騰訊, 0700.HK vs 9988.HK, 持倉, 提醒, 筆記) render solid HKEX/HELD/alert badges with 0 non-scrim alpha", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 495,
      currency: "HKD",
    });
    upsertSingleLevelAlert({
      id: "alert-0700-target-236a",
      ticker: "0700.HK",
      kind: "target",
      direction: "above",
      price: 560,
      currencyPrefix: "HK$",
      label: "Take profit target",
    });
    saveTickerNote("0700.HK", "WeChat Video Accounts margin catalyst.");

    renderCmdkWithProviders(<CommandPalette />);
    const { dialog, input } = openPalette();

    await waitFor(() => {
      expect(
        within(dialog).getByTestId("cmd-ticker-signal-0700.HK"),
      ).toBeInTheDocument();
    });

    // Bilingual Tencent lookup
    fireEvent.change(input, { target: { value: "騰訊" } });
    const hkOptions = within(dialog).getAllByRole("option", {
      name: /0700\.HK/i,
    });
    expect(hkOptions.length).toBeGreaterThanOrEqual(1);
    assertDomZeroBracketAlphaAndElevenLayerClean(document.body);

    // HKEX pair compare
    fireEvent.change(input, { target: { value: "0700.HK vs 9988.HK" } });
    const hkPair = within(dialog).getByRole("option", {
      name: /Compare 0700\.HK vs 9988\.HK/i,
    });
    expect(
      within(hkPair).getByTestId("cmd-pair-signal-0700.HK"),
    ).toBeInTheDocument();
    expect(
      within(hkPair).getByTestId("cmd-pair-signal-9988.HK"),
    ).toBeInTheDocument();
    assertDomZeroBracketAlphaAndElevenLayerClean(document.body);

    // Bilingual portfolio book, alerts, and notes queries
    for (const query of ["持倉", "提醒", "筆記"]) {
      fireEvent.change(input, { target: { value: query } });
      assertDomZeroBracketAlphaAndElevenLayerClean(document.body);
    }
  });

  it("20. keyboard navigation (ArrowDown/ArrowUp/Escape) and section Clear buttons maintain solid craft and clean portal teardown", async () => {
    window.localStorage.setItem(
      RECENT_CMDK_STORAGE_KEY,
      JSON.stringify([
        {
          id: "ticker-NVDA",
          label: "NVDA",
          subtitle: "NVIDIA",
          href: "/tickers?ticker=NVDA",
          badge: "US",
          targetMarket: "us",
        },
      ]),
    );
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 500,
      currency: "HKD",
    });
    togglePinnedTicker("MSFT");

    renderCmdkWithProviders(<CommandPalette />);
    const { dialog, input } = openPalette();

    // Recent Clear + Pinned Clear buttons have solid focus rings
    const pinnedClear = within(dialog).getByTestId("cmdk-pinned-clear-btn");
    expect(pinnedClear).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    const clearButtons = within(dialog).getAllByRole("button", {
      name: /^clear$/i,
    });
    expect(clearButtons.length).toBeGreaterThanOrEqual(2);
    for (const btn of clearButtons) {
      expect(btn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    }

    // Move selection via keyboard arrows and verify clean DOM
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    assertDomZeroBracketAlphaAndElevenLayerClean(document.body);

    // Book filter Clear button
    fireEvent.click(within(dialog).getByTestId("cmdk-chip-book"));
    const bookClear = within(dialog).getByTestId("cmdk-book-clear-btn");
    expect(bookClear).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    assertDomZeroBracketAlphaAndElevenLayerClean(document.body);

    // Escape closes portal cleanly
    fireEvent.keyDown(input, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
  });
});
