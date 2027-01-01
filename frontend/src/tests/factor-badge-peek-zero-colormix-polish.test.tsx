/**
 * Cycle 219 — Track 219B (`289th` Vitest Suite, EXACTLY 20 tests):
 * `FactorAngleMatrix`, `QuickPortfolioBadge`, and `TickerHoverPeek` 100% Zero
 * `color-mix(` Solid Opaque Light/Dark Editorial Polish:
 *
 * - Block 1: Static Source Hygiene Guards across ALL 3 Owned Components (4 tests):
 *   1. Zero `color-mix(` anywhere (raw & comment-stripped) in `FactorAngleMatrix.tsx`,
 *      `QuickPortfolioBadge.tsx`, and `TickerHoverPeek.tsx`.
 *   2. Zero `.al-glass` and zero `backdrop-blur` across all 3 owned components.
 *   3. Zero translucent `/10`, `/15`, `/20` Tailwind opacity utilities and zero
 *      `dark:bg-*-950/` across all 3 owned components.
 *   4. Zero private host paths, zero private handles, zero duplicate checkmarks,
 *      and verified crisp solid Light/Dark editorial border & surface tokens.
 * - Block 2: `FactorAngleMatrix` Behavioral RTL Tests (5 tests):
 *   5. Solid axis cards, amber-bordered brushed-gold split tension strip, solid
 *      Co-Pilot tension trigger, and solid brushed-gold `Map →` link (zero `color-mix`).
 *   6. Brushed-gold filter (`All` / `Strengths` / `Watchlist Risks`), 3-lens sort
 *      (`Default` / `Strongest` / `Weakest`), and aligned/caution tension surfaces.
 *   7. `Copy Scorecard` (solid emerald, single-SVG `<Check />`, 1800ms reset) and
 *      `Save to Note` (solid brushed-gold, ticker-notes persistence, zero raw `✓`).
 *   8. `Ask Watch Risks (N)` and tension debate `OPEN_EVIDENCE_CHAT_EVENT` handoffs
 *      with desk audio tick and clean hiding at 0 watch risks.
 *   9. HKEX `0700.HK` parity (`HK$`, HKEX PageIndex, curated peers), `print:hidden`,
 *      mobile-safe wrapping, and full live DOM hygiene.
 * - Block 3: `QuickPortfolioBadge` Behavioral RTL Tests (6 tests):
 *  10. Solid `Track Holding` button (`border-amber-300 dark:border-amber-800` ->
 *      brushed-gold open state) and 100% opaque solid popover (zero `color-mix`).
 *  11. US budget presets (`$2.5k` / `$5k` / `$10k`), brushed-gold active state,
 *      live cost basis, and live save flip to `In Book` pill.
 *  12. HKEX budget presets (`HK$20k` / `HK$50k` / `HK$100k`) on `0700.HK`, sub-lot
 *      disabled guard, board-lot flooring, and dynamic unlock on lower price.
 *  13. HKEX odd-lot board-lot snap (`Snap to 200 sh (2 lots)` / `1,200 sh (3 lots)`)
 *      and Rule 501 tick-snap retaining popover open on unmount.
 *  14. Post-add weight cap preview (`border-emerald-300 dark:border-emerald-800` +
 *      `var(--al-green-bg)` within cap -> `border-amber-300 dark:border-amber-800` +
 *      `var(--al-amber-bg)` over cap, zero `color-mix`).
 *  15. Owned `In Book` pill polarity (+emerald / -rose) & full popover live DOM
 *      hygiene (zero `color-mix`, zero glass/blur, zero nested interactives).
 * - Block 4: `TickerHoverPeek` Behavioral RTL Tests (5 tests):
 *  16. Solid signal pill borders (`BULLISH` emerald, `BEARISH` rose, `NEUTRAL` outline)
 *      preserving legacy inline semantic backgrounds + solid amber `Gap` pill.
 *  17. Zero-API-call personal context strip (`In Book` % P&L, brushed-gold `Alerts`
 *      & `★ Pinned`, solid `Stop Hit` / `Target Hit` / `Near Stop` / `Near Target`).
 *  18. Metadata-stub thesis & `deskSummary` sanitization alongside `My note:` strip.
 *  19. HKEX `0700.HK` parity (`HKEX`, bilingual subtitle, `HK$` levels, canonical
 *      `700` / `700.HK` / `0700.HK` matching, CJK thesis preservation).
 *  20. Portal live DOM hygiene (`role="tooltip"`, `pointer-events-none`, zero
 *      `color-mix`, zero glass/blur, zero nested interactives, Escape/scroll dismiss).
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
  FactorAngleMatrix,
  type FactorAngleMatrixProps,
} from "@/components/FactorAngleMatrix";
import { QuickPortfolioBadge } from "@/components/QuickPortfolioBadge";
import { TickerHoverPeek } from "@/components/TickerHoverPeek";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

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

// ── Static Source Hygiene Constants & Helpers ────────────────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const FACTOR_MATRIX_PATH = path.join(COMPONENTS_ROOT, "FactorAngleMatrix.tsx");
const QUICK_BADGE_PATH = path.join(COMPONENTS_ROOT, "QuickPortfolioBadge.tsx");
const HOVER_PEEK_PATH = path.join(COMPONENTS_ROOT, "TickerHoverPeek.tsx");
const OWNED_PATHS = [
  FACTOR_MATRIX_PATH,
  QUICK_BADGE_PATH,
  HOVER_PEEK_PATH,
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_SLASH_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;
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
    expect(cls).not.toMatch(TRANSLUCENT_SLASH_RE);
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

// ── Shared Fixtures & Helpers ────────────────────────────────────────────────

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

function makeFactorCards(options?: {
  ticker?: string;
  mode?: "split" | "aligned" | "caution";
  peRatio?: number;
}): SignalCard[] {
  const ticker = options?.ticker ?? "NVDA";
  const isHk = ticker.endsWith(".HK");
  const currency = isHk ? "HKD" : "USD";
  const spot = isHk ? 388.4 : 196.4;
  const peRatio = options?.peRatio ?? (isHk ? 17.6 : 31.4);
  const mode = options?.mode ?? "split";

  const sharedSources = isHk
    ? [
        {
          id: "src-hk-1",
          url: "https://www1.hkexnews.hk/search/titlesearch.xhtml?stock=0700",
          title: "0700.HK Interim Results Filing (HKEX)",
          domain: "hkexnews.hk",
          source_type: "hkex_filing",
          section_path: "MD&A",
          page_number: 8,
          retrieval_method: "page_index",
          verified: true,
        },
        {
          id: "src-hk-2",
          url: "https://www.reuters.com/world/china/tencent-cloud",
          title: "Tencent cloud demand update",
          domain: "reuters.com",
          source_type: "web_news",
          retrieval_method: "hybrid_rrf",
          verified: true,
        },
      ]
    : [
        {
          id: "src-us-1",
          url: "https://www.sec.gov/edgar/browse/?ticker=NVDA",
          title: "NVDA Form 10-Q (SEC EDGAR)",
          domain: "sec.gov",
          source_type: "sec_filing",
          section_path: "Part I > Item 2 — MD&A",
          page_number: 14,
          retrieval_method: "page_index",
          verified: true,
        },
        {
          id: "src-us-2",
          url: "https://www.reuters.com/technology/nvda-cowos",
          title: "TSMC CoWoS packaging capacity expansion",
          domain: "reuters.com",
          source_type: "web_news",
          retrieval_method: "hybrid_rrf",
          verified: true,
        },
      ];

  const priceSnapshot = [
    { ticker, price: spot, pe_ratio: peRatio, currency },
  ];
  const techSnapshot = [
    {
      ticker,
      current_price: spot,
      sma_20: Number((spot * 0.992).toFixed(2)),
      sma_50: Number((spot * 0.978).toFixed(2)),
      support_level: Number((spot * 0.949).toFixed(2)),
      resistance_level: Number((spot * 1.055).toFixed(2)),
      rsi_14: 54.2,
    },
  ];

  const signalFor = (agentId: number): "BULLISH" | "NEUTRAL" | "BEARISH" => {
    if (mode === "aligned") return "BULLISH";
    if (mode === "caution") return "BEARISH";
    if (agentId === 1 || agentId === 2) return "BULLISH";
    if (agentId === 3) return "NEUTRAL";
    return "BEARISH";
  };

  const convictionFor = (agentId: number): number => {
    if (mode === "aligned") return 5;
    if (mode === "caution") return 4;
    if (agentId === 1) return 5;
    if (agentId === 2) return 4;
    return 3;
  };

  return [1, 2, 3, 4].map((agentId) => ({
    id: 21900 + agentId,
    ticker,
    run_id: `run-219b-${agentId}`,
    agent_id: agentId,
    signal: signalFor(agentId),
    conviction: convictionFor(agentId),
    one_line: `${ticker} specialist angle ${agentId} verified check.`,
    key_catalyst: "Hyperscaler demand and margin execution remain solid.",
    key_risk: `Close below ${isHk ? "HK$362.97" : "$186.34"} invalidates setup.`,
    confidence: 0.91,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact:
      agentId === 1 && !isHk
        ? [
            { ticker: "TSM", direction: "▲", reason: "Wafer packaging demand" },
            { ticker: "AVGO", direction: "▲", reason: "Networking attach" },
          ]
        : [],
    sources: sharedSources,
    numerical_claims: [
      {
        claim: `Spot ${spot.toFixed(2)} above 50d SMA`,
        verified: true,
        source: "Market Snapshot",
      },
    ],
    sector_context: null,
    price_snapshot: priceSnapshot,
    technical_snapshot: techSnapshot,
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
  }));
}

function buildFactorProps(
  overrides: Partial<FactorAngleMatrixProps> = {},
): FactorAngleMatrixProps {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.endsWith(".HK");
  const spot = isHk ? 388.4 : 196.4;
  return {
    ticker,
    cards: makeFactorCards({ ticker }),
    agents: SAMPLE_AGENTS,
    priceLevels: {
      currency: isHk ? "HKD" : "USD",
      spotPrice: spot,
      sma20: Number((spot * 0.992).toFixed(2)),
      sma50: Number((spot * 0.978).toFixed(2)),
      supportPrice: Number((spot * 0.949).toFixed(2)),
      resistancePrice: Number((spot * 1.055).toFixed(2)),
      invalidationPrice: Number((spot * 0.96).toFixed(2)),
      week52Low: null,
      week52High: null,
    },
    priceRow: {
      ticker,
      price: spot,
      pe_ratio: isHk ? 17.6 : 31.4,
      currency: isHk ? "HKD" : "USD",
    },
    technicalRow: {
      ticker,
      current_price: spot,
      sma_20: Number((spot * 0.992).toFixed(2)),
      sma_50: Number((spot * 0.978).toFixed(2)),
      support_level: Number((spot * 0.949).toFixed(2)),
      resistance_level: Number((spot * 1.055).toFixed(2)),
      rsi_14: 54.2,
    },
    currencyPrefix: isHk ? "HK$" : "$",
    ...overrides,
  };
}

function mockViewport(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: height,
  });
}

function mockCoarsePointer(matches: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(pointer: coarse)" ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function mockAnchorRect(
  el: Element,
  rect: { top: number; bottom: number; left: number; width?: number; height?: number },
): void {
  const width = rect.width ?? 120;
  const height = rect.height ?? rect.bottom - rect.top;
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: rect.left,
    y: rect.top,
    top: rect.top,
    bottom: rect.bottom,
    left: rect.left,
    right: rect.left + width,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect);
}

beforeEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  resetPersonalRiskProfile();
  mockViewport(1280, 800);
  mockCoarsePointer(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  resetPersonalRiskProfile();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Block 1: Static Source Hygiene Guards on ALL 3 Owned Components (4 tests)

describe("Block 1: Static Source Hygiene Guards — FactorAngleMatrix, QuickPortfolioBadge & TickerHoverPeek", () => {
  it("1. enforces ZERO color-mix( anywhere (raw & comment-stripped) in all 3 owned components", () => {
    for (const filePath of OWNED_PATHS) {
      expect(scanLines(filePath, COLOR_MIX_RE)).toEqual([]);
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${path.basename(filePath)} must contain 0 color-mix(`).not.toMatch(
        COLOR_MIX_RE,
      );
    }
  });

  it("2. enforces ZERO .al-glass and ZERO backdrop-blur across all 3 owned components", () => {
    for (const filePath of OWNED_PATHS) {
      expect(scanLines(filePath, AL_GLASS_RE)).toEqual([]);
      expect(scanLines(filePath, BACKDROP_BLUR_RE)).toEqual([]);
    }
  });

  it("3. enforces ZERO translucent /10, /15, /20 Tailwind opacity classes and ZERO dark:bg-*-950/ across all 3 owned components", () => {
    for (const filePath of OWNED_PATHS) {
      expect(scanLines(filePath, TRANSLUCENT_SLASH_RE)).toEqual([]);
      expect(scanLines(filePath, DARK_950_TRANSLUCENT_RE)).toEqual([]);
    }
  });

  it("4. enforces ZERO private host paths, ZERO handles, ZERO duplicate checkmarks, and verified crisp solid Light/Dark tokens across all 3 components", () => {
    const sharedSolidTokens = [
      "border-amber-300",
      "dark:border-amber-800",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    ] as const;

    for (const filePath of OWNED_PATHS) {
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
      for (const token of sharedSolidTokens) {
        expect(raw, `${name} must contain solid token ${token}`).toContain(token);
      }
    }

    const badgeRaw = fs.readFileSync(QUICK_BADGE_PATH, "utf8");
    expect(badgeRaw).toContain("border-emerald-300");
    expect(badgeRaw).toContain("dark:border-emerald-800");

    const peekRaw = fs.readFileSync(HOVER_PEEK_PATH, "utf8");
    expect(peekRaw).toContain("border-emerald-300");
    expect(peekRaw).toContain("dark:border-emerald-800");
    expect(peekRaw).toContain("border-rose-300");
    expect(peekRaw).toContain("dark:border-rose-800");
    expect(peekRaw).toContain("border-[var(--al-outline)]");
  });
});

// ── Block 2: FactorAngleMatrix Behavioral RTL Tests (5 tests) ────────────────

describe("Block 2: FactorAngleMatrix — Zero color-mix & Solid Editorial Polish", () => {
  it("5. renders solid axis cards, amber-bordered brushed-gold split tension strip, solid Co-Pilot tension trigger, and brushed-gold Map link with zero color-mix", () => {
    const { container } = render(<FactorAngleMatrix {...buildFactorProps()} />);

    const strip = screen.getByTestId("factor-matrix-tension-strip");
    expect(strip).toHaveAttribute("data-tension-mode", "split");
    expect(strip).toHaveClass(
      "border-amber-300",
      "bg-[#fef9eb]",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );
    expect(strip.style.borderLeftColor).toBe("var(--al-gold)");

    const debateBtn = screen.getByTestId("factor-matrix-ask-debate-btn");
    expect(debateBtn).toHaveClass(
      "border-amber-300",
      "dark:border-amber-800",
      "bg-[var(--al-surface-card)]",
      "print:hidden",
    );
    expect(debateBtn.getAttribute("style")).toBeNull();

    const mapLink = screen.getByTestId("factor-supply-chain-map-link");
    expect(mapLink).toHaveAttribute("href", "/supply-chain");
    expect(mapLink).toHaveClass(...BRUSHED_GOLD_CLASSES, "print:hidden");
    expect(mapLink.getAttribute("style")).toBeNull();

    // All 6 solid axis cards render cleanly
    expect(
      within(screen.getByTestId("factor-angle-matrix")).getAllByRole(
        "progressbar",
      ),
    ).toHaveLength(6);

    assertLiveDomClean(container);
  });

  it("6. transitions brushed-gold filter pills, 3-lens sort pills, and aligned/caution tension tiles with zero color-mix", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { container, rerender } = render(
      <FactorAngleMatrix {...buildFactorProps()} />,
    );

    const strengthsBtn = screen.getByTestId("factor-filter-strengths");
    const weakestSort = screen.getByTestId("factor-sort-weakest");

    fireEvent.click(strengthsBtn);
    expect(strengthsBtn).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    fireEvent.click(weakestSort);
    expect(weakestSort).toHaveClass(...BRUSHED_GOLD_CLASSES);
    assertLiveDomClean(container);

    // Aligned mode -> solid outline + elevated surface
    rerender(
      <FactorAngleMatrix
        {...buildFactorProps({
          cards: makeFactorCards({ ticker: "NVDA", mode: "aligned", peRatio: 18.0 }),
          priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 18.0, currency: "USD" },
        })}
      />,
    );
    const alignedStrip = screen.getByTestId("factor-matrix-tension-strip");
    expect(alignedStrip).toHaveAttribute("data-tension-mode", "aligned");
    expect(alignedStrip).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
    );
    expect(alignedStrip.style.borderLeftColor).toBe("var(--al-gold)");

    // Caution mode -> muted left accent, solid outline
    rerender(
      <FactorAngleMatrix
        {...buildFactorProps({
          cards: makeFactorCards({ ticker: "NVDA", mode: "caution", peRatio: 54.0 }),
          priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 54.0, currency: "USD" },
        })}
      />,
    );
    const cautionStrip = screen.getByTestId("factor-matrix-tension-strip");
    expect(cautionStrip).toHaveAttribute("data-tension-mode", "caution");
    expect(cautionStrip).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
    );
    expect(cautionStrip.style.borderLeftColor).toBe("var(--al-on-surface-muted)");
    assertLiveDomClean(container);
  });

  it("7. executes Copy Scorecard (solid emerald, single-SVG Check, 1800ms reset) and Save to Note (brushed-gold, persisted, zero raw ✓)", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(<FactorAngleMatrix {...buildFactorProps()} />);

    const copyBtn = screen.getByTestId("factor-matrix-copy-btn");
    const saveBtn = screen.getByTestId("factor-matrix-save-note-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.textContent ?? "").not.toMatch(/[✓✔☑]/);

    fireEvent.click(saveBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveTextContent("Saved");
    expect(saveBtn).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveBtn.textContent ?? "").not.toMatch(/[✓✔☑]/);
    expect(getTickerNote("NVDA")?.note).toContain("[6-Axis ·");

    assertLiveDomClean(container);

    act(() => {
      vi.advanceTimersByTime(1800);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(saveBtn).toHaveAttribute("data-saved", "false");
  });

  it("8. dispatches OPEN_EVIDENCE_CHAT_EVENT from Ask Watch Risks and tension debate triggers and hides Ask Watch Risks when 0 watch risks exist", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>)
          .detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { rerender } = render(<FactorAngleMatrix {...buildFactorProps()} />);

      const watchBtn = screen.getByTestId("factor-ask-watch-btn");
      expect(watchBtn).toHaveClass(...BRUSHED_GOLD_CLASSES, "print:hidden");

      fireEvent.click(watchBtn);
      fireEvent.click(screen.getByTestId("factor-matrix-ask-debate-btn"));

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(dispatched).toHaveLength(2);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toMatch(/watch-risk factor axis/i);
      expect(dispatched[1]?.ticker).toBe("NVDA");
      expect(dispatched[1]?.prompt).toMatch(/tension on NVDA/i);

      rerender(
        <FactorAngleMatrix
          {...buildFactorProps({
            cards: makeFactorCards({ ticker: "NVDA", mode: "aligned", peRatio: 16.5 }),
            priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 16.5, currency: "USD" },
          })}
        />,
      );
      expect(
        screen.queryByTestId("factor-ask-watch-btn"),
      ).not.toBeInTheDocument();
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("9. preserves HKEX 0700.HK parity (HK$, HKEX PageIndex, curated peers), print:hidden toolbars, and full live DOM hygiene", () => {
    const { container } = render(
      <FactorAngleMatrix
        {...buildFactorProps({
          ticker: "0700.HK",
          cards: makeFactorCards({ ticker: "0700.HK", mode: "split" }),
        })}
      />,
    );

    expect(screen.getByTestId("factor-row-supply-chain")).toHaveTextContent(
      /9988\.HK, 3690\.HK, 9618\.HK/,
    );
    expect(screen.getByTestId("factor-row-risk-invalidation")).toHaveTextContent(
      /HK\$/,
    );
    expect(screen.getByTestId("factor-row-filing-citations")).toHaveTextContent(
      /HKEX PageIndex citation/,
    );

    const section = screen.getByTestId("factor-angle-matrix");
    expect(section).toHaveClass("max-w-full", "overflow-hidden");
    expect(screen.getByTestId("factor-matrix-filter-group")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    assertLiveDomClean(container);
  });
});

// ── Block 3: QuickPortfolioBadge Behavioral RTL Tests (6 tests) ──────────────

describe("Block 3: QuickPortfolioBadge — Zero color-mix & Solid Editorial Polish", () => {
  it("10. renders solid Track Holding button transitioning to brushed-gold when open and mounts a 100% opaque popover with zero color-mix", () => {
    const { container } = render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150}
        displayName="NVIDIA"
      />,
    );

    const triggerBtn = screen.getByTestId("hero-track-holding-btn");
    expect(triggerBtn).toHaveClass(
      "border-amber-300",
      "dark:border-amber-800",
      "bg-[var(--al-surface-card)]",
      "print:hidden",
    );
    expect(triggerBtn.getAttribute("style")).toBeNull();
    assertLiveDomClean(container);

    fireEvent.click(triggerBtn);
    expect(triggerBtn).toHaveClass(...BRUSHED_GOLD_CLASSES);

    const popover = screen.getByTestId("quick-portfolio-popover");
    expect(popover).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-slate-200",
      "dark:border-slate-700",
      "opacity-100",
    );
    assertLiveDomClean(container);
    assertLiveDomClean(popover);
  });

  it("11. supports US budget quick presets ($2.5k / $5k / $10k) in brushed-gold, updates cost basis, and saves live to In Book pill", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150}
        displayName="NVIDIA"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const p2500 = screen.getByTestId("quick-budget-preset-2500");
    const p5000 = screen.getByTestId("quick-budget-preset-5000");
    const p10000 = screen.getByTestId("quick-budget-preset-10000");
    expect(p2500).toHaveTextContent("$2.5k");
    expect(p5000).toHaveTextContent("$5k");
    expect(p10000).toHaveTextContent("$10k");

    fireEvent.mouseDown(p5000);
    fireEvent.click(p5000);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(p5000).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("33");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "$4,950.00",
    );

    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("hero-in-portfolio-pill")).toHaveTextContent(
      "In Book · 33 sh",
    );
    expect(getPortfolioState().holdings[0]).toMatchObject({
      ticker: "NVDA",
      shares: 33,
      avgCost: 150,
      currency: "USD",
    });
  });

  it("12. supports HKEX budget quick presets (HK$20k / HK$50k / HK$100k) on 0700.HK with sub-1-lot disabled guard and dynamic unlock", () => {
    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={359}
        displayName="Tencent 騰訊"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const p20k = screen.getByTestId("quick-budget-preset-20000");
    const p50k = screen.getByTestId("quick-budget-preset-50000");
    const p100k = screen.getByTestId("quick-budget-preset-100000");
    expect(p20k).toHaveTextContent("HK$20k");
    expect(p50k).toHaveTextContent("HK$50k");
    expect(p100k).toHaveTextContent("HK$100k");
    expect(p20k).toBeDisabled();

    fireEvent.mouseDown(p100k);
    fireEvent.click(p100k);
    expect(p100k).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("200");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "HK$71,800.00",
    );

    // Lowering price to HK$180 unlocks HK$20k (1 lot = HK$18,000 <= HK$20,000)
    fireEvent.change(screen.getByTestId("quick-portfolio-avg-cost-input"), {
      target: { value: "180" },
    });
    expect(p20k).not.toBeDisabled();
    fireEvent.click(p20k);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("100");
    assertLiveDomClean(screen.getByTestId("quick-portfolio-popover"));
  });

  it("13. snaps HKEX odd-lot shares (0700.HK & 0005.HK) and off-tick Rule 501 price cleanly without closing popover on unmount", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={418.13}
        displayName="Tencent 騰訊"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    // 1-click Rule 501 tick snap (418.13 -> 418.20)
    const snapTickBtn = screen.getByTestId("quick-portfolio-snap-tick-btn");
    expect(snapTickBtn).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(snapTickBtn).toHaveTextContent("Snap to HK$418.20 (tick HK$0.20)");
    fireEvent.mouseDown(snapTickBtn);
    fireEvent.click(snapTickBtn);
    expect(
      (screen.getByTestId("quick-portfolio-avg-cost-input") as HTMLInputElement)
        .value,
    ).toBe("418.20");
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();

    // 1-click odd-lot board-lot snap (150 -> 200 sh, 2 lots)
    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "150" },
    });
    const snapLotBtn = screen.getByTestId("quick-portfolio-snap-lot-btn");
    expect(snapLotBtn).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(snapLotBtn).toHaveTextContent("Snap to 200 sh (2 lots)");
    fireEvent.mouseDown(snapLotBtn);
    fireEvent.click(snapLotBtn);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("200");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();

    cleanup();

    // 0005.HK (400 sh/lot): 1100 -> 1,200 sh (3 lots)
    render(
      <QuickPortfolioBadge
        ticker="0005.HK"
        spotPrice={88.5}
        displayName="HSBC Holdings"
      />,
    );
    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "1100" },
    });
    const hsbcSnap = screen.getByTestId("quick-portfolio-snap-lot-btn");
    expect(hsbcSnap).toHaveTextContent("Snap to 1,200 sh (3 lots)");
    fireEvent.mouseDown(hsbcSnap);
    fireEvent.click(hsbcSnap);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("1200");
    assertLiveDomClean(screen.getByTestId("quick-portfolio-popover"));
  });

  it("14. renders post-add cap preview with solid emerald/amber borders preserving inline semantic backgrounds and zero color-mix", () => {
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 25,
      avgCost: 400,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 10_000 });

    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150}
        displayName="NVIDIA"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const preview = screen.getByTestId("quick-portfolio-weight-preview");
    // 10 sh @ $150 = $1,500 / $21,500 = 7.0% (within 30% cap)
    expect(preview).toHaveAttribute("data-over-cap", "false");
    expect(preview).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(preview.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(preview.style.color).toBe("var(--al-green-fg)");
    expect(preview.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    // Tap 50 sh ($7,500 / $27,500 = 27.3%) & lower cap to 20% -> flips to solid amber border
    fireEvent.click(screen.getByTestId("quick-share-preset-50"));
    act(() => {
      savePersonalRiskProfile({ maxSingleNameCapPct: 20 });
    });

    expect(preview).toHaveAttribute("data-over-cap", "true");
    expect(preview).toHaveClass("border-amber-300", "dark:border-amber-800");
    expect(preview.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(preview.style.color).toBe("var(--al-amber-fg)");
    expect(preview.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
    assertLiveDomClean(screen.getByTestId("quick-portfolio-popover"));
  });

  it("15. enforces full live DOM hygiene across owned In Book pill (gain & loss polarity) and open popover", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 40,
      avgCost: 120,
      thesisTag: "Compounder",
    });

    const { container, rerender } = render(
      <QuickPortfolioBadge ticker="NVDA" spotPrice={150} />,
    );
    const pill = screen.getByTestId("hero-in-portfolio-pill");
    expect(pill).toHaveAttribute("href", "/portfolio");
    expect(pill).toHaveTextContent("In Book · 40 sh");
    expect(screen.getByTestId("hero-in-portfolio-pnl")).toHaveAttribute(
      "data-pnl-polarity",
      "positive",
    );
    assertLiveDomClean(container);

    // Negative polarity
    rerender(<QuickPortfolioBadge ticker="NVDA" spotPrice={108} />);
    expect(screen.getByTestId("hero-in-portfolio-pnl")).toHaveAttribute(
      "data-pnl-polarity",
      "negative",
    );
    assertLiveDomClean(container);
  });
});

// ── Block 4: TickerHoverPeek Behavioral RTL Tests (5 tests) ──────────────────

describe("Block 4: TickerHoverPeek — Zero color-mix & Solid Editorial Polish", () => {
  it("16. renders crisp solid Light/Dark borders on BULLISH/BEARISH/NEUTRAL signal pills and amber Gap pill with zero color-mix", () => {
    vi.useFakeTimers();

    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        displayName="NVIDIA"
        signal="BULLISH"
        conviction={4}
        evidenceScore={0.9}
        spotPrice={196.4}
        changePct={3.8}
        thesis="Blackwell rack shipments accelerate into Q3."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockAnchorRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    const bullPill = within(card).getByTestId("ticker-hover-peek-signal");
    expect(bullPill).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(bullPill.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(bullPill.style.color).toBe("var(--al-green-fg)");

    const gapPill = within(card).getByTestId("ticker-hover-peek-gap");
    expect(gapPill).toHaveTextContent("Gap +3.8%");
    expect(gapPill).toHaveClass("border-amber-300", "dark:border-amber-800");
    expect(gapPill.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(gapPill.style.color).toBe("var(--al-amber-fg)");
    assertLiveDomClean(card);

    // BEARISH -> solid rose border + var(--al-red-bg)
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BEARISH"
        spotPrice={196.4}
        thesis="Export control headwind."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    const bearPill = within(screen.getByTestId("ticker-hover-peek")).getByTestId(
      "ticker-hover-peek-signal",
    );
    expect(bearPill).toHaveClass("border-rose-300", "dark:border-rose-800");
    expect(bearPill.style.backgroundColor).toBe("var(--al-red-bg)");
    expect(bearPill.style.color).toBe("var(--al-red-fg)");
    assertLiveDomClean(screen.getByTestId("ticker-hover-peek"));

    // NEUTRAL -> solid outline border + var(--al-gray-bg)
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="NEUTRAL"
        spotPrice={196.4}
        thesis="Range-bound consolidation."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    const neutralPill = within(screen.getByTestId("ticker-hover-peek")).getByTestId(
      "ticker-hover-peek-signal",
    );
    expect(neutralPill).toHaveClass("border-[var(--al-outline)]");
    expect(neutralPill.style.backgroundColor).toBe("var(--al-gray-bg)");
    expect(neutralPill.style.color).toBe("var(--al-gray-fg)");
    assertLiveDomClean(screen.getByTestId("ticker-hover-peek"));
  });

  it("17. renders zero-API personal book/alert/pin strip and solid Stop Hit / Target Hit / Near Stop / Near Target pills with zero color-mix", () => {
    vi.useFakeTimers();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    upsertPortfolioHolding({ ticker: "NVDA", shares: 50, avgCost: 180 });
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 185,
      direction: "below",
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "Base Target",
      price: 220,
      direction: "above",
    });
    togglePinnedTicker("NVDA");

    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BEARISH"
        spotPrice={184}
        thesis="Testing invalidation stop."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockAnchorRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(within(card).getByTestId("hover-peek-in-book")).toHaveTextContent(
      "In Book · 50 sh",
    );
    expect(within(card).getByTestId("hover-peek-alerts")).toHaveClass(
      ...BRUSHED_GOLD_CLASSES,
    );
    expect(within(card).getByTestId("hover-peek-pinned")).toHaveClass(
      ...BRUSHED_GOLD_CLASSES,
    );

    // Stop Hit -> solid rose dark:bg-[#2a1219]
    let statusPill = within(card).getByTestId("hover-peek-alert-status");
    expect(statusPill).toHaveAttribute("data-status", "stop_hit");
    expect(statusPill).toHaveClass("bg-rose-50", "dark:bg-[#2a1219]");
    assertLiveDomClean(card);

    // Target Hit -> solid emerald dark:bg-[#0d241b]
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={221}
        thesis="Target cleared."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    statusPill = screen.getByTestId("hover-peek-alert-status");
    expect(statusPill).toHaveAttribute("data-status", "target_hit");
    expect(statusPill).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");

    // Near Stop -> solid amber dark:bg-[#241d0c]
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="NEUTRAL"
        spotPrice={188}
        thesis="Approaching stop."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    statusPill = screen.getByTestId("hover-peek-alert-status");
    expect(statusPill).toHaveAttribute("data-status", "near_stop");
    expect(statusPill).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");

    // Near Target -> solid brushed-gold
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={216.5}
        thesis="Approaching target."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    statusPill = screen.getByTestId("hover-peek-alert-status");
    expect(statusPill).toHaveAttribute("data-status", "near_target");
    expect(statusPill).toHaveClass(...BRUSHED_GOLD_CLASSES);
    assertLiveDomClean(screen.getByTestId("ticker-hover-peek"));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("18. sanitizes metadata-stub theses and stub deskSummary cleanly while preserving private My note snippet", () => {
    vi.useFakeTimers();
    saveTickerNote("NVDA", "Add on retest of 20-day SMA.");

    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="**Ticker:** NVDA | **Verdict:** BUY — Strong data-center demand [1]"
        deskSummary="Ticker:** NVDA"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockAnchorRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(within(card).getByTestId("ticker-hover-peek-thesis")).toHaveTextContent(
      "Strong data-center demand",
    );
    expect(
      within(card).queryByTestId("ticker-hover-peek-desk-summary"),
    ).toBeNull();
    expect(within(card).getByTestId("hover-peek-note")).toHaveTextContent(
      "My note: Add on retest of 20-day SMA.",
    );
    expect(card.textContent).not.toContain("Ticker:**");
    expect(card.textContent).not.toContain("[1]");
    assertLiveDomClean(card);

    // Stub-only thesis collapses completely
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="**Verdict:** BUY"
        deskSummary="3 Bull · 1 Hold"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    expect(
      within(screen.getByTestId("ticker-hover-peek")).queryByTestId(
        "ticker-hover-peek-thesis",
      ),
    ).toBeNull();
    expect(
      within(screen.getByTestId("ticker-hover-peek")).getByTestId(
        "ticker-hover-peek-desk-summary",
      ),
    ).toHaveTextContent("3 Bull · 1 Hold");
  });

  it("19. preserves HKEX 0700.HK parity (HKEX badge, bilingual subtitle, HK$ levels, canonical 700 matching, CJK thesis) with zero color-mix", () => {
    vi.useFakeTimers();

    upsertPortfolioHolding({
      ticker: "700",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    upsertSingleLevelAlert({
      id: "700-stop",
      ticker: "700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 360,
      direction: "below",
      currencyPrefix: "HK$",
    });
    upsertSingleLevelAlert({
      id: "700-target",
      ticker: "700",
      kind: "target",
      label: "Base Target",
      price: 440,
      direction: "above",
      currencyPrefix: "HK$",
    });
    togglePinnedTicker("700");

    render(
      <TickerHoverPeek
        ticker="0700.HK"
        signal="BULLISH"
        conviction={4.5}
        evidenceScore={0.92}
        spotPrice={388.2}
        changePct={3.5}
        thesis="**Ticker:** 0700.HK — 微信視頻號AI廣告轉化率提升，毛利率擴張 [1]"
        deskSummary="4 Bull"
      >
        <a href="/tickers?ticker=0700.HK">0700.HK</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "0700.HK" });
    mockAnchorRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(within(card).getByTestId("ticker-hover-peek-market")).toHaveTextContent(
      "HKEX",
    );
    expect(within(card).getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(within(card).getByTestId("ticker-hover-peek-spot")).toHaveTextContent(
      "HK$388.20",
    );
    expect(within(card).getByTestId("ticker-hover-peek-gap")).toHaveTextContent(
      "Gap +3.5%",
    );
    expect(within(card).getByTestId("hover-peek-in-book")).toHaveTextContent(
      "In Book · 200 sh",
    );
    expect(within(card).getByTestId("hover-peek-in-book-pnl")).toHaveTextContent(
      "· +10.9%",
    );
    expect(within(card).getByTestId("hover-peek-alerts-levels")).toHaveTextContent(
      "Stop HK$360.00 · Target HK$440.00",
    );
    expect(within(card).getByTestId("ticker-hover-peek-thesis")).toHaveTextContent(
      "微信視頻號AI廣告轉化率提升，毛利率擴張",
    );
    assertLiveDomClean(card);
  });

  it("20. enforces portal DOM hygiene (role=tooltip, pointer-events-none, zero color-mix, zero nested interactives) and Escape/scroll dismissal", () => {
    vi.useFakeTimers();

    upsertPortfolioHolding({ ticker: "TSM", shares: 30, avgCost: 170 });
    togglePinnedTicker("TSM");
    saveTickerNote("TSM", "CoWoS expansion visibility.");

    render(
      <TickerHoverPeek
        ticker="TSM"
        displayName="TSMC"
        signal="BULLISH"
        conviction={5}
        evidenceScore={91}
        spotPrice={192.5}
        changePct={4.2}
        thesis="Leading-edge foundry utilization remains tight."
        deskSummary="3 Bull · 1 Hold"
      >
        <a href="/tickers?ticker=TSM">TSM</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "TSM" });
    mockAnchorRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(card.parentElement).toBe(document.body);
    expect(card).toHaveAttribute("role", "tooltip");
    expect(card).toHaveClass(
      "pointer-events-none",
      "bg-white",
      "dark:bg-[#161e2e]",
      "opacity-100",
      "print:hidden",
    );
    expect(
      card.querySelectorAll(
        'a, button, input, select, textarea, [tabindex], [role="button"], [role="link"]',
      ),
    ).toHaveLength(0);
    assertLiveDomClean(card);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    // Reopen and dismiss via scroll
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.getByTestId("ticker-hover-peek")).toBeInTheDocument();
    fireEvent.scroll(window);
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();
  });
});
