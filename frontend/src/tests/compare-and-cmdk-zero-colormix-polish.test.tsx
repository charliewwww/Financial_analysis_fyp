/**
 * Cycle 217 — Track 217B (`283rd` Vitest Suite, EXACTLY 20 tests):
 * `TickerComparePanel` & `CommandPalette` 100% Zero `color-mix(` Solid Opaque
 * Light/Dark Editorial Polish:
 *
 * - Block 1: Static Source Hygiene Guards on BOTH Components (4 tests):
 *   1. Zero `color-mix(` (single-line or multiline) in `TickerComparePanel.tsx`
 *      and `CommandPalette.tsx` (non-vacuous).
 *   2. Zero `.al-glass` and zero `backdrop-blur` in both components.
 *   3. Zero `/10`, `/15`, `/20` Tailwind opacity utilities and zero
 *      `dark:bg-*-950/` in both components.
 *   4. Zero private host paths, zero duplicate checkmarks (`✓✓`), and verified
 *      crisp solid Light/Dark editorial border & surface tokens in both files.
 * - Block 2: `TickerComparePanel` Behavioral RTL Tests (8 tests):
 *   5. Zero `color-mix` in live DOM across root panel, edge summary banner,
 *      solid specialist vote slots (`BULLISH`/`BEARISH`/`NEUTRAL`/`NONE`), and
 *      solid `Top Catalyst` / `Invalidation Risk` callouts.
 *   6. Brushed-gold active peer chips, personal `Your Book & Pins` chips, and
 *      solid `In Book` / `My note` badges with zero `color-mix`.
 *   7. Desk Divergence Spotlight & `Differences Only` toggle with brushed-gold
 *      active craft and solid gold divergent desk borders.
 *   8. `Mark Both Reviewed` flips to solid emerald `Both Reviewed`
 *      (`bg-emerald-50 dark:bg-[#0d241b]`) with single-SVG `<Check />` and zero
 *      literal `✓`.
 *   9. `Copy Compare Brief` and `Save Edge to Note` flip to solid confirmation
 *      with single-SVG `<Check />`, zero `color-mix`, and zero duplicate checks.
 *  10. `Log Plan` (`In Journal` / `✓ Logged`) and `Share Compare` (`✓ Saved PNG`)
 *      confirmations render crisp solid emerald/gold borders with zero `color-mix`.
 *  11. HKEX `0700.HK` parity (`Tencent 騰訊`, `HK$` board-lot min ticket,
 *      canonical `700.HK` Book & Note sync, zero `color-mix`).
 *  12. Mobile `390×844` wrap/clamp safety (`min-w-0`, `max-w-full`, `flex-wrap`),
 *      `print:hidden` hygiene, and zero nested interactive controls.
 * - Block 3: `CommandPalette` Behavioral RTL Tests (8 tests):
 *  13. Empty-query solid opaque portal dialog (`bg-white dark:bg-[#161e2e]`),
 *      brushed-gold Guided Demo chip, and solid emerald/rose/amber live signal
 *      pills with zero `color-mix`.
 *  14. Empty-query quick-filter chips (`In Book`, `Alerts`, `Notes`, `Pinned`,
 *      `Audio`) with brushed-gold active states and zero `color-mix`.
 *  15. Bilingual Pipeline Health (`健康` / `管線健康` / `pipeline health`) &
 *      Engine Offline (`離線` / `測試連線` / `engine offline`) search results
 *      with brushed-gold selection and zero `color-mix`.
 *  16. Bilingual Armed Alerts (`提醒` / `止損` / `alert`) with solid rose/emerald/
 *      gold `STOP`/`TARGET`/`ENTRY` borders and zero `color-mix`.
 *  17. Bilingual Private Notes (`筆記` / `note`) & Portfolio Book (`持倉` / `book`)
 *      results with brushed-gold active state and zero `color-mix`.
 *  18. Pair compare queries (`NVDA vs MSFT`, `0700.HK vs 9988.HK`, `騰訊 vs 阿里`)
 *      with solid emerald/rose/amber leg signal pills and zero `color-mix`.
 *  19. Keyboard navigation (`ArrowDown`/`ArrowUp`) moves solid brushed-gold
 *      selection cleanly and highlighted unselected rows stay solid opaque.
 *  20. Mobile `390×844` wrap/clamp safety (`max-w-[calc(100vw-1.5rem)]`,
 *      `min-w-0`, `flex-wrap`, `truncate`) and zero nested interactive controls.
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

import { CommandPalette } from "@/components/CommandPalette";
import {
  TickerComparePanel,
  clearCompareCatalystCache,
  clearCompareQuoteCache,
} from "@/components/TickerComparePanel";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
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
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
}));

// ── Static Source Hygiene Constants & Helpers ────────────────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const COMPARE_PANEL_PATH = path.join(COMPONENTS_ROOT, "TickerComparePanel.tsx");
const COMMAND_PALETTE_PATH = path.join(COMPONENTS_ROOT, "CommandPalette.tsx");
const OWNED_COMPONENT_PATHS = [
  COMPARE_PANEL_PATH,
  COMMAND_PALETTE_PATH,
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_SLASH_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;
const TRANSLUCENT_SURFACE_DOM_RE =
  /(?:bg|border|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanLines(filePath: string, pattern: RegExp): string[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const stripped = stripTsxCommentsPreserveLines(raw);
  const lines = stripped.split(/\r?\n/);
  const base = path.basename(filePath);
  const hits: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (pattern.test(line)) {
      hits.push(`${base}:${i + 1}: ${line.trim()}`);
    }
  }
  return hits;
}

function assertLiveDomClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SURFACE_DOM_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }

  const interactiveSelector = "a, button, input, select, textarea";
  const interactives = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactives) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

function assertNoDuplicateCheckmarkInButtons(root: HTMLElement): void {
  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const text = btn.textContent ?? "";
    expect(text).not.toContain(DOUBLE_CHECK);
    if (text.includes("✓")) {
      const svgs = Array.from(btn.querySelectorAll("svg"));
      const hasCheckSvg = svgs.some((svg) =>
        (svg.getAttribute("class") ?? "").includes("lucide-check"),
      );
      expect(hasCheckSvg).toBe(false);
    }
  }
}

// ── Shared Fixtures & Providers ──────────────────────────────────────────────

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & foundry checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Trend & technical structure",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation & cash flow durability",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside & invalidation checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 21701,
    ticker: "NVDA",
    run_id: "run-217b",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler rack demand remains resilient.",
    key_catalyst: "CoWoS wafer capacity ramp accelerates shipments.",
    key_risk: "Export-control tightening or margin normalization.",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        url: "https://www.reuters.com/technology/nvda-update",
        title: "Reuters update",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    horizons: {
      short: { stance: "BUY", conviction: 4 },
      medium: { stance: "BUY", conviction: 5 },
      long: { stance: "BUY", conviction: 5 },
    },
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

const NVDA_CARDS: SignalCard[] = [
  makeCard({
    id: 21711,
    ticker: "NVDA",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    confidence: 0.9,
    price_snapshot: [
      { ticker: "NVDA", price: 140.0, change_1d_pct: 1.8, currency: "USD" },
    ],
    technical_snapshot: [
      {
        ticker: "NVDA",
        sma_20: 136.0,
        sma_50: 131.0,
        support_level: 130.0,
        resistance_level: 165.0,
      },
    ],
  }),
  makeCard({
    id: 21712,
    ticker: "NVDA",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.88,
  }),
  makeCard({
    id: 21713,
    ticker: "NVDA",
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.84,
  }),
  makeCard({
    id: 21714,
    ticker: "NVDA",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.86,
  }),
];

const HK_0700_CARDS: SignalCard[] = [
  makeCard({
    id: 21721,
    ticker: "0700.HK",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.78,
    key_catalyst: "WeChat Video Accounts monetization expanding.",
    key_risk: "Domestic gaming regulatory cadence.",
    price_snapshot: [
      { ticker: "0700.HK", price: 520.0, change_1d_pct: 0.9, currency: "HKD" },
    ],
    technical_snapshot: [
      {
        ticker: "0700.HK",
        sma_20: 508.0,
        sma_50: 495.0,
        support_level: 495.0,
        resistance_level: 570.0,
      },
    ],
  }),
  makeCard({
    id: 21722,
    ticker: "0700.HK",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 2,
    confidence: 0.72,
  }),
  makeCard({
    id: 21723,
    ticker: "0700.HK",
    agent_id: 3,
    signal: "BEARISH",
    conviction: 3,
    confidence: 0.74,
  }),
  makeCard({
    id: 21724,
    ticker: "0700.HK",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.74,
  }),
];

const AAPL_PARTIAL_CARDS: SignalCard[] = [
  makeCard({
    id: 21731,
    ticker: "AAPL",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.82,
    key_catalyst: "Services gross margin expansion.",
    key_risk: "Greater China smartphone demand softness.",
  }),
];

const CMDK_LIVE_SIGNALS: SignalCard[] = [
  makeCard({
    id: 21751,
    ticker: "NVDA",
    signal: "BULLISH",
    conviction: 5,
    confidence: 0.9,
  }),
  makeCard({
    id: 21752,
    ticker: "MSFT",
    signal: "BEARISH",
    conviction: 3,
    confidence: 0.78,
  }),
  makeCard({
    id: 21753,
    ticker: "0700.HK",
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.85,
  }),
  makeCard({
    id: 21754,
    ticker: "9988.HK",
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.73,
  }),
];

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function setupCompareApiMocks(
  overrides: Record<string, SignalCard[]> = {},
): void {
  const byTicker: Record<string, SignalCard[]> = {
    "0700.HK": HK_0700_CARDS,
    NVDA: NVDA_CARDS,
    AAPL: AAPL_PARTIAL_CARDS,
    ...overrides,
  };
  vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
    const sym = (params?.ticker ?? "").trim().toUpperCase();
    if (!sym) {
      return {
        items: CMDK_LIVE_SIGNALS,
        total: CMDK_LIVE_SIGNALS.length,
        page: 1,
        page_size: 40,
      };
    }
    const items = byTicker[sym] ?? [];
    return {
      items,
      total: items.length,
      page: 1,
      page_size: 20,
    };
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(
    null as unknown as SignalCard,
  );
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766653200,
    count: 0,
    rows: [],
  });
}

function openCommandPalette() {
  fireEvent.click(
    screen.getByRole("button", { name: /open command palette/i }),
  );
  const dialog = screen.getByRole("dialog", { name: /command palette/i });
  const input = within(dialog).getByLabelText(/search commands and tickers/i);
  const backdrop = screen.getByTestId("cmdk-backdrop");
  return { backdrop, dialog, input };
}

beforeEach(() => {
  window.localStorage.clear();
  document.body.style.overflow = "";
  deskAudio.setDeskSoundEnabled(false);
  resetGuidedDemoWorkspace();
  clearCommuteReviewed();
  clearCompareCatalystCache();
  clearCompareQuoteCache();
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  setupCompareApiMocks();
});

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
  deskAudio.setDeskSoundEnabled(false);
  resetGuidedDemoWorkspace();
  clearCommuteReviewed();
  clearCompareCatalystCache();
  clearCompareQuoteCache();
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Block 1: Static Source Hygiene Guards on BOTH Components (4 tests) ───────

describe("Static Source Hygiene Guards — TickerComparePanel & CommandPalette", () => {
  it("1. enforces ZERO color-mix( (single-line or multiline) anywhere in TickerComparePanel.tsx and CommandPalette.tsx", () => {
    const syntheticMix = `borderColor: "${["color", "mix"].join("-")}(in srgb, var(--al-gold) 40%, transparent)"`;
    expect(syntheticMix).toMatch(COLOR_MIX_RE);

    for (const filePath of OWNED_COMPONENT_PATHS) {
      expect(scanLines(filePath, COLOR_MIX_RE)).toEqual([]);
      const raw = fs.readFileSync(filePath, "utf8");
      expect(
        raw,
        `${path.basename(filePath)} must contain 0 color-mix(`,
      ).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("2. enforces ZERO .al-glass and ZERO backdrop-blur in TickerComparePanel.tsx and CommandPalette.tsx", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      expect(scanLines(filePath, AL_GLASS_RE)).toEqual([]);
      expect(scanLines(filePath, BACKDROP_BLUR_RE)).toEqual([]);
    }
  });

  it("3. enforces ZERO /10, /15, /20 Tailwind opacity utilities and ZERO dark:bg-*-950/ in both components", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      expect(scanLines(filePath, TRANSLUCENT_SLASH_RE)).toEqual([]);
      expect(scanLines(filePath, DARK_950_TRANSLUCENT_RE)).toEqual([]);
    }
  });

  it("4. enforces ZERO private host paths, ZERO duplicate checkmarks, and verified solid Light/Dark editorial tokens in both components", () => {
    const requiredTokens = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "border-emerald-300",
      "dark:border-emerald-800",
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
      "border-amber-300",
      "dark:border-amber-800",
      "bg-amber-50",
      "border-rose-300",
      "dark:border-rose-800",
      "bg-rose-50",
      "dark:bg-[#2a1219]",
      "border-[var(--al-outline)]",
    ] as const;

    for (const filePath of OWNED_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} must not leak Windows user path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${name} must not leak macOS user path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} must not leak Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${name} must not leak private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} must not contain double checkmarks`).not.toContain(
        DOUBLE_CHECK,
      );
      for (const token of requiredTokens) {
        expect(raw, `${name} must contain solid token ${token}`).toContain(
          token,
        );
      }
    }
  });
});

// ── Block 2: TickerComparePanel Behavioral RTL Tests (8 tests) ───────────────

describe("TickerComparePanel — Zero color-mix & Solid Editorial Polish", () => {
  it("5. renders zero color-mix in live DOM across root panel, edge summary banner, solid specialist vote slots (BULLISH/BEARISH/NEUTRAL/NONE), and catalyst/risk callouts", async () => {
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="AAPL"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const panel = await screen.findByTestId("ticker-compare-panel");
    const edgeBanner = await screen.findByTestId("compare-edge-summary");
    await waitFor(() => {
      expect(
        within(screen.getByTestId("compare-col-peer")).getByText("Apple"),
      ).toBeInTheDocument();
    });

    // Root panel and edge banner use crisp solid gold borders with zero inline style
    expect(panel).toHaveClass("border-[var(--al-gold)]");
    expect(panel.getAttribute("style")).toBeNull();
    expect(edgeBanner).toHaveClass("border-[var(--al-gold)]");
    expect(edgeBanner.getAttribute("style")).toBeNull();

    // Primary leg covers BULLISH (Supply Chain), NEUTRAL (Value), BEARISH (Risk)
    const primaryCol = screen.getByTestId("compare-col-primary");
    const primaryList = within(primaryCol).getByRole("list", {
      name: /NVDA specialist alignment/i,
    });
    const supplySlot = primaryList.querySelector<HTMLElement>(
      '[data-desk="Supply Chain"]',
    )!;
    const valueSlot = primaryList.querySelector<HTMLElement>(
      '[data-desk="Value"]',
    )!;
    const riskSlot = primaryList.querySelector<HTMLElement>(
      '[data-desk="Risk"]',
    )!;

    expect(supplySlot).toHaveClass(
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(supplySlot.getAttribute("style")).toBeNull();
    expect(valueSlot).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");
    expect(valueSlot.getAttribute("style")).toBeNull();
    expect(riskSlot).toHaveClass("bg-rose-50", "dark:bg-[#2a1219]");
    expect(riskSlot.getAttribute("style")).toBeNull();

    // Peer leg (AAPL partial) covers NONE slot with solid slate surface
    const peerCol = screen.getByTestId("compare-col-peer");
    const peerList = within(peerCol).getByRole("list", {
      name: /AAPL specialist alignment/i,
    });
    const missingSlot = peerList.querySelector<HTMLElement>(
      '[data-desk="Risk"]',
    )!;
    expect(missingSlot).toHaveAttribute("data-signal", "NONE");
    expect(missingSlot).toHaveClass("bg-slate-100", "dark:bg-[#1e293b]");
    expect(missingSlot.getAttribute("style")).toBeNull();

    // Top Catalyst & Invalidation Risk callouts use crisp solid emerald & rose Light/Dark surfaces
    const topCatalystRow = within(primaryCol)
      .getByText("Top Catalyst")
      .closest("div")!;
    const riskCalloutRow = within(primaryCol)
      .getByText("Invalidation Risk")
      .closest("div")!;
    expect(topCatalystRow).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(topCatalystRow.getAttribute("style")).toBeNull();
    expect(riskCalloutRow).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    expect(riskCalloutRow.getAttribute("style")).toBeNull();

    assertLiveDomClean(panel);
  });

  it("6. renders brushed-gold active peer chips, personal Your Book & Pins chips, and solid In Book / private note badges with zero color-mix", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 120,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 10,
      avgCost: 215,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Hold core position through CoWoS ramp.");

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const panel = await screen.findByTestId("ticker-compare-panel");
    await waitFor(() => {
      expect(
        within(screen.getByTestId("compare-col-peer")).getByText(
          "Tencent 騰訊",
        ),
      ).toBeInTheDocument();
    });

    const peerGroup = within(panel).getByRole("group", {
      name: /select peer ticker/i,
    });
    const activePeerChip = within(peerGroup).getByRole("button", {
      name: "0700.HK",
    });
    expect(activePeerChip).toHaveClass(...BRUSHED_GOLD_CLASSES);

    const personalPeers = within(panel).getByTestId("compare-personal-peers");
    const hkPersonalChip = within(personalPeers).getByTestId(
      "compare-personal-peer-0700.HK",
    );
    const aaplBookChip = within(personalPeers).getByTestId(
      "compare-personal-peer-AAPL",
    );
    expect(hkPersonalChip).toHaveClass(...BRUSHED_GOLD_CLASSES);

    fireEvent.click(aaplBookChip);
    await waitFor(() => {
      expect(aaplBookChip).toHaveAttribute("aria-pressed", "true");
    });
    expect(aaplBookChip).toHaveClass(...BRUSHED_GOLD_CLASSES);

    const inBookBadge = within(panel).getByTestId("compare-in-book-NVDA");
    expect(inBookBadge).toHaveClass("bg-[#fef9eb]", "dark:bg-[#241d0c]");
    const noteBadge = within(panel).getByTestId("compare-note-NVDA");
    expect(noteBadge).toHaveClass("bg-[#fef9eb]", "dark:bg-[#241d0c]");

    assertLiveDomClean(panel);
  });

  it("7. renders Desk Divergence Spotlight & Differences Only toggle with brushed-gold active craft and solid gold divergent desk borders", async () => {
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const panel = await screen.findByTestId("ticker-compare-panel");
    const summaryPill = await screen.findByTestId("compare-divergence-summary");
    expect(summaryPill).toHaveTextContent("2/4 desks diverge");
    expect(summaryPill).toHaveClass("bg-[#fef9eb]", "dark:bg-[#241d0c]");

    const toggle = screen.getByTestId("compare-differences-only-toggle");
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveClass(...BRUSHED_GOLD_CLASSES);

    const primaryList = within(
      screen.getByTestId("compare-col-primary"),
    ).getByRole("list", { name: /NVDA specialist alignment/i });
    const rows = within(primaryList).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toHaveAttribute("data-divergent", "true");
      expect(row).toHaveClass("border-[var(--al-gold)]");
      expect(row.getAttribute("style")).toBeNull();
    }

    assertLiveDomClean(panel);
  });

  it("8. flips Mark Both Reviewed to solid emerald Both Reviewed (bg-emerald-50 dark:bg-[#0d241b]) with single-SVG <Check /> and zero literal ✓", async () => {
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const panel = await screen.findByTestId("ticker-compare-panel");
    const reviewBtn = await screen.findByTestId(
      "compare-mark-both-reviewed-btn",
    );
    expect(reviewBtn).toHaveTextContent("Mark Both Reviewed");

    fireEvent.click(reviewBtn);

    expect(reviewBtn).toHaveTextContent("Both Reviewed");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewBtn).toHaveClass(
      "bg-emerald-50",
      "text-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(reviewBtn.textContent ?? "").not.toMatch(/[✓✔☑]/);

    assertLiveDomClean(panel);
  });

  it("9. flips Copy Compare Brief and Save Edge to Note to solid confirmation states with single-SVG <Check />, zero color-mix, and zero duplicate checkmarks", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const panel = await screen.findByTestId("ticker-compare-panel");
    await waitFor(() => {
      expect(screen.getByTestId("compare-edge-summary")).toHaveAttribute(
        "data-winner",
        "NVDA",
      );
    });

    const copyBriefBtn = screen.getByTestId("compare-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBriefBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBriefBtn).toHaveTextContent("Brief copied");
    expect(copyBriefBtn).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
    expect(copyBriefBtn.getAttribute("style")).toBeNull();
    expect(copyBriefBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBriefBtn.textContent ?? "").not.toMatch(/[✓✔☑]/);

    const saveEdgeBtn = screen.getByTestId("compare-save-note-btn");
    fireEvent.click(saveEdgeBtn);

    expect(saveEdgeBtn).toHaveTextContent("Saved");
    expect(saveEdgeBtn).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(saveEdgeBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveEdgeBtn.textContent ?? "").not.toMatch(/[✓✔☑]/);
    expect(getTickerNote("NVDA")?.note).toContain("NVDA vs 0700.HK");

    assertNoDuplicateCheckmarkInButtons(panel);
    assertLiveDomClean(panel);
  });

  it("10. flips Log Plan & Share Compare PNG confirmations to crisp solid emerald/gold borders with zero color-mix and zero duplicate checkmarks", async () => {
    const shareSpy = vi
      .spyOn(shareCardExport, "downloadCompareShareCardPng")
      .mockResolvedValue(true);

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const panel = await screen.findByTestId("ticker-compare-panel");
    const logPlanBtn = await screen.findByTestId("compare-log-plan-primary");
    const shareBtn = await screen.findByTestId("compare-share-card-btn");

    fireEvent.click(logPlanBtn);
    expect(logPlanBtn).toHaveAttribute("data-logged", "true");
    expect(logPlanBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(logPlanBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    await act(async () => {
      fireEvent.click(shareBtn);
      await Promise.resolve();
    });
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(shareBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    assertNoDuplicateCheckmarkInButtons(panel);
    assertLiveDomClean(panel);
  });

  it("11. verifies HKEX 0700.HK parity (Tencent 騰訊, HK$ board-lot min ticket, canonical 700.HK Book/Note sync, and zero color-mix)", async () => {
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 300,
      avgCost: 485,
      currency: "HKD",
    });
    saveTickerNote("700.hk", "Watch HK$500 support and southbound flows.");

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="0700.HK"
        primaryCards={HK_0700_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="NVDA"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const panel = await screen.findByTestId("ticker-compare-panel");
    const primaryCol = screen.getByTestId("compare-col-primary");
    await waitFor(() => {
      expect(
        within(screen.getByTestId("compare-col-peer")).getByText("NVIDIA"),
      ).toBeInTheDocument();
    });

    expect(within(primaryCol).getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(
      within(primaryCol).getByTestId("compare-in-book-0700.HK"),
    ).toHaveTextContent("In Book · 300 sh");
    expect(
      within(primaryCol).getByTestId("compare-note-0700.HK"),
    ).toHaveTextContent("Watch HK$500 support and southbound flows.");
    expect(
      within(primaryCol).getByTestId("compare-min-ticket-0700.HK"),
    ).toHaveTextContent("Min 1 lot (100 sh): HK$52,000");

    assertLiveDomClean(panel);
  });

  it("12. enforces mobile 390×844 wrap/clamp safety, print:hidden hygiene, and zero nested interactives across TickerComparePanel", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 490,
      currency: "HKD",
    });
    togglePinnedTicker("NVDA");

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const panel = await screen.findByTestId("ticker-compare-panel");
    await screen.findByTestId("compare-divergence-summary");

    expect(panel).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");
    expect(screen.getByTestId("compare-panel-header")).toHaveClass(
      "min-w-0",
      "flex-col",
      "sm:flex-row",
    );
    expect(screen.getByTestId("compare-header-actions")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("compare-desk-divergence-bar")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("compare-personal-peers")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "print:hidden",
    );
    expect(screen.getByTestId("compare-mark-both-reviewed-btn")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );

    assertLiveDomClean(panel);
  });
});

// ── Block 3: CommandPalette Behavioral RTL Tests (8 tests) ───────────────────

describe("CommandPalette — Zero color-mix & Solid Editorial Polish", () => {
  it("13. renders zero color-mix in live portal DOM across empty-query solid opaque dialog, Guided Demo chip, and solid BULLISH/BEARISH/NEUTRAL signal pills", async () => {
    renderWithProviders(<CommandPalette />);
    const { backdrop, dialog } = openCommandPalette();

    // Solid opaque dialog & crisp zero-blur scrim
    expect(backdrop).toHaveClass("bg-black/45", "dark:bg-black/65");
    expect(dialog).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-slate-200",
      "dark:border-slate-700",
    );

    // Empty-workspace Guided Demo chip uses brushed gold
    const demoChip = within(dialog).getByTestId("cmdk-chip-demo");
    expect(demoChip).toHaveClass(...BRUSHED_GOLD_CLASSES);

    // Hydrated live signal pills render solid emerald/rose/amber Tailwind classes with zero inline style
    await waitFor(() => {
      expect(
        within(dialog).getByTestId("cmd-ticker-signal-NVDA"),
      ).toHaveTextContent(/BULLISH/i);
    });

    const nvdaPill = within(dialog).getByTestId("cmd-ticker-signal-NVDA");
    const msftPill = within(dialog).getByTestId("cmd-ticker-signal-MSFT");
    const babaPill = within(dialog).getByTestId("cmd-ticker-signal-9988.HK");

    expect(nvdaPill).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
    expect(nvdaPill.getAttribute("style")).toBeNull();

    expect(msftPill).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "text-rose-800",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
      "dark:text-rose-300",
    );
    expect(msftPill.getAttribute("style")).toBeNull();

    expect(babaPill).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
      "dark:text-amber-300",
    );
    expect(babaPill.getAttribute("style")).toBeNull();

    assertLiveDomClean(backdrop);
  });

  it("14. renders empty-query quick-filter chips (In Book, Alerts, Notes, Pinned, Audio) with brushed-gold active states and zero color-mix", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 490,
      currency: "HKD",
    });
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 130,
      direction: "below",
      currencyPrefix: "$",
    });
    saveTickerNote("NVDA", "Track Blackwell rack shipments.");
    togglePinnedTicker("LLY");

    renderWithProviders(<CommandPalette />);
    const { backdrop, dialog } = openCommandPalette();

    const chipsBar = within(dialog).getByTestId("cmdk-quick-chips");
    const bookChip = within(chipsBar).getByTestId("cmdk-chip-book");
    const alertsChip = within(chipsBar).getByTestId("cmdk-chip-alerts");
    const notesChip = within(chipsBar).getByTestId("cmdk-chip-notes");
    const pinnedChip = within(chipsBar).getByTestId("cmdk-chip-pinned");
    const audioChip = within(chipsBar).getByTestId("cmdk-chip-audio");

    expect(bookChip).toHaveTextContent("In Book (1)");
    expect(alertsChip).toHaveTextContent("Alerts (1)");
    expect(notesChip).toHaveTextContent("Notes (1)");
    expect(pinnedChip).toHaveTextContent("Pinned (1)");

    fireEvent.click(bookChip);
    expect(bookChip).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(within(dialog).getByTestId("cmdk-group-book")).toBeInTheDocument();

    fireEvent.click(pinnedChip);
    expect(pinnedChip).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(within(dialog).getByTestId("cmdk-pinned-group")).toBeInTheDocument();

    fireEvent.click(audioChip);
    expect(audioChip).toHaveTextContent("Audio: On");
    expect(audioChip).toHaveClass(...BRUSHED_GOLD_CLASSES);

    assertLiveDomClean(backdrop);
  });

  it("15. matches bilingual Pipeline Health (健康 / 管線健康 / pipeline health) and Engine Offline (離線 / 測試連線 / engine offline) shortcuts with brushed-gold selection and zero color-mix", () => {
    renderWithProviders(<CommandPalette />);
    const { backdrop, dialog, input } = openCommandPalette();

    for (const term of ["健康", "管線健康", "pipeline health"]) {
      fireEvent.change(input, { target: { value: term } });
      const topRow = within(dialog).getAllByRole("option")[0];
      expect(topRow).toHaveAttribute("href", "/observability");
      expect(topRow).toHaveTextContent("Pipeline Health & Telemetry");
      expect(topRow).toHaveAttribute("aria-selected", "true");
      expect(topRow).toHaveClass(...BRUSHED_GOLD_CLASSES);
      assertLiveDomClean(backdrop);
    }

    for (const term of ["離線", "測試連線", "engine offline"]) {
      fireEvent.change(input, { target: { value: term } });
      const topRow = within(dialog).getAllByRole("option")[0];
      expect(topRow).toHaveAttribute("href", "/settings");
      expect(topRow).toHaveTextContent("Model & Engine Settings");
      expect(topRow).toHaveAttribute("aria-selected", "true");
      expect(topRow).toHaveClass(...BRUSHED_GOLD_CLASSES);
      assertLiveDomClean(backdrop);
    }
  });

  it("16. matches bilingual Armed Alerts (提醒 / 止損 / alert) with solid STOP/TARGET/ENTRY borders (rose/emerald/gold) and zero color-mix", () => {
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 130,
      direction: "below",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "2R Target",
      price: 165,
      direction: "above",
      currencyPrefix: "$",
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Pullback Limit",
      price: 505,
      direction: "below",
      currencyPrefix: "HK$",
    });

    renderWithProviders(<CommandPalette />);
    const { backdrop, dialog, input } = openCommandPalette();

    fireEvent.change(input, { target: { value: "提醒" } });
    const alertsSection = within(dialog).getByTestId("cmdk-alerts-section");
    expect(within(alertsSection).getAllByRole("option")).toHaveLength(3);

    const stopRow = within(alertsSection).getByTestId(
      "cmdk-alert-row-NVDA:stop",
    );
    const targetRow = within(alertsSection).getByTestId(
      "cmdk-alert-row-NVDA:target",
    );
    const entryRow = within(alertsSection).getByTestId(
      "cmdk-alert-row-0700.HK:entry",
    );

    const stopPill = within(stopRow).getByText("STOP");
    const targetPill = within(targetRow).getByText("TARGET");
    const entryPill = within(entryRow).getByText("ENTRY");

    expect(stopPill).toHaveClass("border-rose-300", "dark:border-rose-800");
    expect(targetPill).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(entryPill).toHaveClass("border-[var(--al-gold)]");

    // Bilingual 止損 filters cleanly to the stop row
    fireEvent.change(input, { target: { value: "止損" } });
    expect(
      within(within(dialog).getByTestId("cmdk-alerts-section")).getAllByRole(
        "option",
      ),
    ).toHaveLength(1);

    assertLiveDomClean(backdrop);
  });

  it("17. matches bilingual Private Notes (筆記 / note) and Portfolio Book (持倉 / book) results with brushed-gold craft and zero color-mix", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 490,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Accumulate above 20d SMA support.");
    saveTickerNote("0700.HK", "WeChat video ads driving margin beat.");

    renderWithProviders(<CommandPalette />);
    const { backdrop, dialog, input } = openCommandPalette();

    // Bilingual 筆記 -> YOUR NOTES
    fireEvent.change(input, { target: { value: "筆記" } });
    const notesGroup = within(dialog).getByTestId("cmdk-notes-group");
    expect(notesGroup).toHaveTextContent("YOUR NOTES");
    const noteRows = within(notesGroup).getAllByRole("option");
    expect(noteRows).toHaveLength(2);
    expect(noteRows[0]).toHaveClass(...BRUSHED_GOLD_CLASSES);
    assertLiveDomClean(backdrop);

    // Bilingual 持倉 -> YOUR PORTFOLIO BOOK + active In Book chip
    fireEvent.change(input, { target: { value: "持倉" } });
    const bookChip = within(dialog).getByTestId("cmdk-chip-book");
    expect(bookChip).toHaveAttribute("aria-pressed", "true");
    expect(bookChip).toHaveClass(...BRUSHED_GOLD_CLASSES);

    const bookGroup = within(dialog).getByTestId("cmdk-group-book");
    expect(bookGroup).toHaveTextContent("YOUR PORTFOLIO BOOK");
    expect(within(bookGroup).getAllByRole("option")).toHaveLength(2);
    assertLiveDomClean(backdrop);
  });

  it("18. parses pair compare queries (NVDA vs MSFT, 0700.HK vs 9988.HK, 騰訊 vs 阿里) with solid emerald/rose/amber leg pills and zero color-mix", async () => {
    renderWithProviders(<CommandPalette />);
    const { backdrop, dialog, input } = openCommandPalette();

    // US pair: NVDA (BULLISH) vs MSFT (BEARISH)
    fireEvent.change(input, { target: { value: "NVDA vs MSFT" } });
    const usPair = within(dialog).getByRole("option", {
      name: /Compare NVDA vs MSFT on Decision Desk →/i,
    });
    expect(usPair).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");
    expect(usPair).toHaveClass(...BRUSHED_GOLD_CLASSES);

    const nvdaLeg = await within(usPair).findByTestId("cmd-pair-signal-NVDA");
    const msftLeg = within(usPair).getByTestId("cmd-pair-signal-MSFT");
    expect(nvdaLeg).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(nvdaLeg.getAttribute("style")).toBeNull();
    expect(msftLeg).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    expect(msftLeg.getAttribute("style")).toBeNull();

    // Bilingual HKEX pair: 騰訊 vs 阿里 -> 0700.HK (BULLISH) vs 9988.HK (NEUTRAL)
    fireEvent.change(input, { target: { value: "騰訊 vs 阿里" } });
    const hkPair = within(dialog).getByRole("option", {
      name: /Compare 0700\.HK vs 9988\.HK on Decision Desk →/i,
    });
    expect(hkPair).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=9988.HK",
    );
    const tencentLeg = within(hkPair).getByTestId("cmd-pair-signal-0700.HK");
    const babaLeg = within(hkPair).getByTestId("cmd-pair-signal-9988.HK");
    expect(tencentLeg).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
    expect(babaLeg).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );

    assertLiveDomClean(backdrop);
  });

  it("19. verifies keyboard navigation shifts brushed-gold selection cleanly and highlighted unselected rows render solid opaque amber surfaces (zero /60 alpha)", () => {
    renderWithProviders(<CommandPalette />);
    const { backdrop, dialog, input } = openCommandPalette();

    fireEvent.change(input, { target: { value: "NVDA" } });
    const options = within(dialog).getAllByRole("option");
    expect(options.length).toBeGreaterThanOrEqual(2);

    // Row 0 (NVDA) is selected in brushed gold; Row 1 (Compare NVDA vs MSFT →) is highlighted solid opaque
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[0]).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(options[1]).toHaveAttribute("aria-selected", "false");
    expect(options[1]).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );
    expect(options[1].className).not.toContain("/60");

    // ArrowDown shifts brushed-gold selection to Row 1
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(options[0]).toHaveAttribute("aria-selected", "false");
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveClass(...BRUSHED_GOLD_CLASSES);

    // ArrowUp returns brushed-gold selection to Row 0
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[0]).toHaveClass(...BRUSHED_GOLD_CLASSES);

    assertLiveDomClean(backdrop);
  });

  it("20. enforces mobile 390×844 wrap/clamp safety and zero nested interactive controls across all CommandPalette query states", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 490,
      currency: "HKD",
    });
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 130,
      direction: "below",
      currencyPrefix: "$",
    });
    saveTickerNote("NVDA", "Track Blackwell demand.");
    togglePinnedTicker("LLY");

    renderWithProviders(<CommandPalette />);
    const { backdrop, dialog, input } = openCommandPalette();

    expect(dialog).toHaveClass(
      "w-full",
      "min-w-0",
      "max-w-[calc(100vw-1.5rem)]",
      "overflow-hidden",
    );
    expect(input).toHaveClass("min-w-0", "w-full", "flex-1");
    expect(within(dialog).getByTestId("cmdk-quick-chips")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    for (const term of [
      "",
      "健康",
      "離線",
      "提醒",
      "筆記",
      "持倉",
      "NVDA vs MSFT",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      for (const opt of within(dialog).getAllByRole("option")) {
        expect(opt).toHaveClass("w-full", "min-w-0");
        expect(opt.textContent ?? "").not.toContain("✓");
      }
      assertLiveDomClean(backdrop);
    }
  });
});
