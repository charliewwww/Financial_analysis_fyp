/**
 * Cycle 213 — Track 213C (273rd Vitest Suite, 20 focused tests):
 * Solid Opaque Light/Dark Editorial Craft & Zero `color-mix(...)` Polish
 * for `PinnedIdeasRibbon.tsx` and `WatchlistRiskGuard.tsx`:
 * - Behavioral RTL tests on `PinnedIdeasRibbon` (7 tests):
 *   solid borders/surfaces with zero `color-mix`, brushed-gold active market &
 *   conditional filters (`All / HKEX / US`, `In Book`, `Noted`, `Unreviewed`),
 *   3-lens sort (`Pinned / Conviction / A–Z`), solid emerald `Copy List` with
 *   single Lucide `<Check />` SVG (zero visible raw `✓`), `Blitz All` & `Ask`
 *   sibling controls with zero nested `a button` / `button a`, HKEX `0700.HK`
 *   parity, and mobile `390×844` zero-overflow wrapping.
 * - Behavioral RTL tests on `WatchlistRiskGuard` (9 tests):
 *   solid opaque Rose (`bg-rose-50 dark:bg-[#2a1219]`), Amber
 *   (`bg-amber-50 dark:bg-[#241d0c]`), and Emerald (`bg-emerald-50 dark:bg-[#0d241b]`)
 *   risk alerts & live macro regime banners with zero `color-mix`, brushed-gold
 *   heat-ceiling (`3% / 5% / 8%`), `In Book` scope toggle, solid `Compare` bridge
 *   & sector chips, 4-pillar Health Score drawer, `Copy Risk Brief` & `Save Note`
 *   single-SVG feedback, HKEX parity, mobile `390×844` wrapping, and zero nested
 *   interactive controls.
 * - Static source hygiene guards on BOTH components (4 tests):
 *   `0` `.al-glass`, `0` `backdrop-blur`, `0` `/10`/`/15`/`/20`, `0` `dark:bg-*-950/`,
 *   `0` `color-mix` fills/borders, required solid editorial hex tokens, and `0`
 *   private host paths or double checkmarks.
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

import { PinnedIdeasRibbon } from "@/components/PinnedIdeasRibbon";
import {
  WatchlistRiskGuard,
  clearGuardRegimeCache,
  type WatchlistRiskRow,
} from "@/components/WatchlistRiskGuard";
import * as api from "@/lib/api";
import * as chatEvents from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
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
import type { Signal, SignalCard } from "@/types/api";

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
  fetchMarketRegime: vi.fn().mockRejectedValue(new Error("offline")),
}));

// ── Static Source Hygiene Constants & Helpers ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const PINNED_RIBBON_PATH = path.join(
  SRC_ROOT,
  "components",
  "PinnedIdeasRibbon.tsx",
);
const RISK_GUARD_PATH = path.join(
  SRC_ROOT,
  "components",
  "WatchlistRiskGuard.tsx",
);
const OWNED_COMPONENT_PATHS = [PINNED_RIBBON_PATH, RISK_GUARD_PATH] as const;

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_DARK_950_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;
const TRANSLUCENT_OPACITY_STEP_RE =
  /(?:bg|border)-[a-z0-9[\]()_-]+\/(?:10|15|20)\b/i;
const COLOR_MIX_RE = /color-mix\s*\(/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertDomZeroNestedInteractivesAndZeroColorMix(root: HTMLElement): void {
  expect(root.innerHTML).not.toMatch(COLOR_MIX_RE);
  expect(root.innerHTML).not.toMatch(AL_GLASS_RE);
  expect(root.innerHTML).not.toMatch(BACKDROP_BLUR_RE);
  expect(root.innerHTML).not.toMatch(TRANSLUCENT_DARK_950_RE);

  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_DARK_950_RE);
    expect(cls).not.toMatch(TRANSLUCENT_OPACITY_STEP_RE);
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
  }

  const interactiveSelector = "a, button, input, select, textarea";
  const interactiveNodes = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactiveNodes) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

function getVisibleTextWithoutSrOnly(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".sr-only").forEach((node) => node.remove());
  return (clone.textContent ?? "").replace(/\s+/g, " ").trim();
}

function setReviewedTickersForToday(tickers: readonly string[]): void {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(tickers));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

// ── Test Fixtures ────────────────────────────────────────────────────────────

let nextCardId = 1;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-213c-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} catalyst.`,
    key_risk: `${ticker} risk.`,
    confidence: 0.86,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-25T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

const CONCENTRATED_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
  { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 86 },
  { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 84 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 88 },
  { ticker: "JPM", sector: "Financials", signal: "NEUTRAL", evidencePct: 80 },
];

const BALANCED_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
  { ticker: "JPM", sector: "Financials", signal: "NEUTRAL", evidencePct: 84 },
  { ticker: "COST", sector: "Consumer Staples", signal: "BULLISH", evidencePct: 82 },
];

const HKEX_ROWS: WatchlistRiskRow[] = [
  { ticker: "700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
  { ticker: "9988.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 84 },
  { ticker: "1299.HK", sector: "HK Financials", signal: "BEARISH", evidencePct: 82 },
  { ticker: "0005.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 78 },
];

beforeEach(() => {
  nextCardId = 1;
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearGuardRegimeCache();
  vi.mocked(api.fetchMarketRegime).mockReset();
  vi.mocked(api.fetchMarketRegime).mockRejectedValue(new Error("offline"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  deskAudio.setDeskSoundEnabled(false);
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearGuardRegimeCache();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. PinnedIdeasRibbon Behavioral RTL Tests (7 tests) ──────────────────────

describe("PinnedIdeasRibbon — solid opaque Light/Dark editorial polish", () => {
  it("1. renders solid opaque ribbon, brushed-gold Compare Top 2 & 30s buttons with zero color-mix borders", () => {
    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH", { conviction: 4.5 })]],
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH", { conviction: 5 })]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={vi.fn()}
      />,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(ribbon).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const compareLink = within(ribbon).getByTestId("pinned-ribbon-compare-top2");
    expect(compareLink).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(compareLink.style.borderColor).toBe("");
    expect(compareLink.style.backgroundColor).toBe("");

    const quick30s = within(ribbon).getByTestId("home-pinned-30s-NVDA");
    expect(quick30s).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    assertDomZeroNestedInteractivesAndZeroColorMix(ribbon);
  });

  it("2. highlights active market filters (All / HKEX / US) and conditional filters (Noted / In Book / Unreviewed) in solid brushed-gold", () => {
    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("9988.HK");
    saveTickerNote("NVDA", "Blackwell margin expansion");
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 360 });
    setReviewedTickersForToday(["9988.HK"]);

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const assertGoldActive = (btn: HTMLElement) => {
      expect(btn).toHaveAttribute("aria-pressed", "true");
      expect(btn).toHaveClass(
        "border-[var(--al-gold)]",
        "bg-[#fef9eb]",
        "text-[#7c5a00]",
        "dark:bg-[#241d0c]",
        "dark:text-[#f5d57a]",
      );
    };

    const assertSolidInactive = (btn: HTMLElement) => {
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");
    };

    const allBtn = within(ribbon).getByTestId("pinned-filter-all");
    const hkBtn = within(ribbon).getByTestId("pinned-filter-hk");
    const usBtn = within(ribbon).getByTestId("pinned-filter-us");
    const notedBtn = within(ribbon).getByTestId("pinned-filter-noted");
    const inBookBtn = within(ribbon).getByTestId("pinned-filter-in-book");
    const unreviewedBtn = within(ribbon).getByTestId("pinned-filter-unreviewed");

    assertGoldActive(allBtn);
    assertSolidInactive(hkBtn);
    assertSolidInactive(usBtn);
    assertSolidInactive(notedBtn);
    assertSolidInactive(inBookBtn);
    assertSolidInactive(unreviewedBtn);

    fireEvent.click(hkBtn);
    assertGoldActive(hkBtn);
    assertSolidInactive(allBtn);

    fireEvent.click(usBtn);
    assertGoldActive(usBtn);
    assertSolidInactive(hkBtn);

    fireEvent.click(allBtn);
    const activeNotedBtn = within(ribbon).getByTestId("pinned-filter-noted");
    fireEvent.click(activeNotedBtn);
    assertGoldActive(activeNotedBtn);
    expect(within(ribbon).getByTestId("home-pinned-chip-NVDA")).toBeInTheDocument();
    expect(within(ribbon).queryByTestId("home-pinned-chip-LLY")).not.toBeInTheDocument();

    fireEvent.click(activeNotedBtn);
    const activeInBookBtn = within(ribbon).getByTestId("pinned-filter-in-book");
    fireEvent.click(activeInBookBtn);
    assertGoldActive(activeInBookBtn);
    expect(within(ribbon).getByTestId("home-pinned-chip-0700.HK")).toBeInTheDocument();

    fireEvent.click(activeInBookBtn);
    const activeUnreviewedBtn = within(ribbon).getByTestId(
      "pinned-filter-unreviewed",
    );
    fireEvent.click(activeUnreviewedBtn);
    assertGoldActive(activeUnreviewedBtn);
    expect(within(ribbon).queryByTestId("home-pinned-chip-9988.HK")).not.toBeInTheDocument();

    assertDomZeroNestedInteractivesAndZeroColorMix(ribbon);
  });

  it("3. applies brushed-gold 3-lens sort (Pinned / Conviction / A–Z) synced to chip order, Compare Top 2, and Blitz All queue", () => {
    const onOpenQuickBrief = vi.fn();
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH", { conviction: 5, confidence: 0.92 })]],
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH", { conviction: 4.5, confidence: 0.88 })]],
      ["NVDA", [makeSignalCard("NVDA", 1, "NEUTRAL", { conviction: 3, confidence: 0.8 })]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    const convBtn = within(ribbon).getByTestId("pinned-sort-conviction");
    const alphaBtn = within(ribbon).getByTestId("pinned-sort-alpha");

    fireEvent.click(convBtn);
    expect(convBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(within(ribbon).getByTestId("pinned-ribbon-compare-top2")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=LLY",
    );

    fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-blitz-all-btn"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("0700.HK", [
      "0700.HK",
      "LLY",
      "NVDA",
    ]);

    fireEvent.click(alphaBtn);
    expect(alphaBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );
    const orderedTickers = Array.from(
      ribbon.querySelectorAll<HTMLElement>('[data-testid^="home-pinned-chip-"]'),
    ).map((el) =>
      (el.getAttribute("data-testid") ?? "").replace("home-pinned-chip-", ""),
    );
    expect(orderedTickers).toEqual(["0700.HK", "LLY", "NVDA"]);
  });

  it("4. flips Copy List to solid emerald with single Lucide <Check /> SVG, zero visible raw ✓, and zero color-mix border", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    const copyBtn = within(ribbon).getByTestId("pinned-ribbon-copy-btn");

    expect(copyBtn).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-200",
    );
    expect(copyBtn.style.borderColor).toBe("");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(getVisibleTextWithoutSrOnly(copyBtn)).toBe("Copied");
    expect(getVisibleTextWithoutSrOnly(copyBtn)).not.toContain("✓");
    expect(copyBtn.textContent).not.toContain(DOUBLE_CHECK);

    assertDomZeroNestedInteractivesAndZeroColorMix(ribbon);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(getVisibleTextWithoutSrOnly(copyBtn)).toBe("Copy List");
  });

  it("5. keeps Blitz All and per-chip Ask Chat as sibling buttons with zero nested a/button controls", () => {
    const onOpenQuickBrief = vi.fn();
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH")]],
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH")]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    const blitzBtn = within(ribbon).getByTestId("pinned-ribbon-blitz-all-btn");
    const askBtn = within(ribbon).getByTestId("home-pinned-chat-NVDA");

    expect(blitzBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(askBtn.closest("a")).toBeNull();
    expect(blitzBtn.closest("a")).toBeNull();

    fireEvent.click(blitzBtn);
    expect(onOpenQuickBrief).toHaveBeenCalledWith("NVDA", ["NVDA", "LLY"]);

    fireEvent.click(askBtn);
    expect(openChatSpy).toHaveBeenCalledWith({ ticker: "NVDA" });

    assertDomZeroNestedInteractivesAndZeroColorMix(ribbon);
  });

  it("6. preserves HKEX 0700.HK parity across solid emerald In Book badge, brushed-gold BellRing alerts, note divider, and canonical Unreviewed sync", () => {
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("9988.HK");
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352 });
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 365,
      stopPrice: 340,
      targetPrice: 430,
    });
    saveTickerNote("0700.HK", "WeChat video ads & gaming margin inflection");
    setReviewedTickersForToday(["700.HK"]);

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const hkInBook = within(ribbon).getByTestId("pinned-in-book-0700.HK");
    expect(hkInBook).toHaveTextContent("In Book · 200 sh");
    expect(hkInBook).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-800",
      "dark:text-emerald-300",
    );

    const hkAlerts = within(ribbon).getByTestId("pinned-alerts-badge-0700.HK");
    expect(hkAlerts).toHaveTextContent("3");
    expect(hkAlerts).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    const hkNote = within(ribbon).getByTestId("pinned-idea-note-0700.HK");
    expect(hkNote).toHaveClass("border-[var(--al-outline)]");

    // Canonical HKEX review match (700.HK <-> 0700.HK) leaves only 9988.HK unreviewed
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-unreviewed"));
    expect(within(ribbon).getByTestId("home-pinned-chip-9988.HK")).toBeInTheDocument();
    expect(
      within(ribbon).queryByTestId("home-pinned-chip-0700.HK"),
    ).not.toBeInTheDocument();

    assertDomZeroNestedInteractivesAndZeroColorMix(ribbon);
  });

  it("7. enforces 390×844 mobile zero-overflow wrapping across header controls, filters, chips, and empty-filter reset strip", () => {
    togglePinnedTicker("LLY");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");
    saveTickerNote("LLY", "Core thesis");
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130 });

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["LLY", [makeSignalCard("LLY", 1, "BULLISH")]],
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH")]],
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH")]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={vi.fn()}
      />,
    );
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    expect(ribbon).toHaveClass("min-w-0", "max-w-full");
    expect(within(ribbon).getByTestId("pinned-ribbon-market-filter")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(within(ribbon).getByTestId("pinned-ribbon-sort-group")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    // Trigger disjoint empty-filter state and verify solid wrap-safe reset strip
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-noted"));
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-in-book"));
    const emptyStrip = within(ribbon).getByTestId("pinned-ribbon-empty-filter");
    expect(emptyStrip).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    );
    expect(
      within(emptyStrip).getByTestId("pinned-ribbon-reset-filters-btn"),
    ).toHaveClass(
      "shrink-0",
      "whitespace-nowrap",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );

    assertDomZeroNestedInteractivesAndZeroColorMix(ribbon);
  });
});

// ── 2. WatchlistRiskGuard Behavioral RTL Tests (9 tests) ─────────────────────

describe("WatchlistRiskGuard — solid opaque alerts, brushed-gold controls & editorial polish", () => {
  it("8. renders solid opaque card surface and solid Rose alert on elevated overnight heat with zero color-mix", () => {
    render(
      <WatchlistRiskGuard rows={CONCENTRATED_ROWS} scopeLabel="US Universe" />,
    );

    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(guard).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const heatStrip = screen.getByTestId("watchlist-heat-budget");
    expect(heatStrip).toHaveAttribute("data-heat-status", "safe");
    expect(heatStrip).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    );

    // Raise risk/trade to 2% -> 4 × 2% = 8% > 5% ceiling -> elevated Rose alert
    fireEvent.click(within(heatStrip).getByTestId("heat-risk-pct-2"));
    expect(heatStrip).toHaveAttribute("data-heat-status", "elevated");
    expect(heatStrip).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    expect(heatStrip.style.backgroundColor).toBe("");
    expect(heatStrip.style.borderColor).toBe("");

    // Cut to 0.5%/trade restores solid neutral safe surface
    fireEvent.click(within(heatStrip).getByTestId("risk-guard-fit-ceiling-btn"));
    expect(heatStrip).toHaveAttribute("data-heat-status", "safe");
    expect(heatStrip).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");

    assertDomZeroNestedInteractivesAndZeroColorMix(guard);
  });

  it("9. renders solid opaque Amber concentration alert on risk-tile-sector and solid neutral tile when balanced", () => {
    const { rerender } = render(
      <WatchlistRiskGuard rows={CONCENTRATED_ROWS} scopeLabel="US Universe" />,
    );

    const guard = screen.getByTestId("watchlist-risk-guard");
    const sectorTile = within(guard).getByTestId("risk-tile-sector");
    expect(sectorTile).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );
    expect(sectorTile.style.backgroundColor).toBe("");
    expect(sectorTile.style.borderColor).toBe("");

    assertDomZeroNestedInteractivesAndZeroColorMix(guard);

    // Rerender balanced watchlist -> solid neutral surface
    rerender(<WatchlistRiskGuard rows={BALANCED_ROWS} scopeLabel="Balanced" />);
    const balancedSectorTile = within(guard).getByTestId("risk-tile-sector");
    expect(balancedSectorTile).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    );
    expect(balancedSectorTile).not.toHaveClass("bg-amber-50");
  });

  it("10. renders solid Rose (risk_off), Amber (cautious), and Emerald (risk_on) macro regime pills with zero color-mix and brushed-gold Set 0.5% CTA", async () => {
    const cases: Array<{
      regime: api.MarketRegimeLabel;
      label: string;
      vix: number;
      expectedClasses: string[];
      expectDefensiveBtn: boolean;
    }> = [
      {
        regime: "risk_off",
        label: "Risk-Off",
        vix: 28.4,
        expectedClasses: [
          "border-rose-300",
          "bg-rose-50",
          "dark:border-rose-800",
          "dark:bg-[#2a1219]",
        ],
        expectDefensiveBtn: true,
      },
      {
        regime: "cautious",
        label: "Cautious",
        vix: 21.6,
        expectedClasses: [
          "border-amber-300",
          "bg-amber-50",
          "dark:border-amber-800",
          "dark:bg-[#241d0c]",
        ],
        expectDefensiveBtn: true,
      },
      {
        regime: "risk_on",
        label: "Risk-On",
        vix: 13.5,
        expectedClasses: [
          "border-emerald-300",
          "bg-emerald-50",
          "dark:border-emerald-800",
          "dark:bg-[#0d241b]",
        ],
        expectDefensiveBtn: false,
      },
    ];

    for (const tc of cases) {
      cleanup();
      clearGuardRegimeCache();
      window.localStorage.clear();
      vi.mocked(api.fetchMarketRegime).mockResolvedValueOnce({
        as_of: "2026-12-25T10:00:00Z",
        regime: tc.regime,
        regime_label: tc.label,
        vix_level: tc.vix,
        regime_note: `${tc.label} regime note`,
        indices: [],
      });

      render(<WatchlistRiskGuard rows={CONCENTRATED_ROWS} />);
      const regimePill = await screen.findByTestId("risk-guard-regime-pill");
      expect(regimePill).toHaveAttribute("data-regime", tc.regime);
      expect(regimePill).toHaveClass(...tc.expectedClasses);
      expect(regimePill.style.backgroundColor).toBe("");
      expect(regimePill.style.borderColor).toBe("");

      if (tc.expectDefensiveBtn) {
        const defBtn = screen.getByTestId("risk-guard-defensive-btn");
        expect(defBtn).toHaveClass(
          "border-[var(--al-gold)]",
          "bg-[#fef9eb]",
          "text-[#7c5a00]",
          "dark:bg-[#241d0c]",
          "dark:text-[#f5d57a]",
        );
      } else {
        expect(
          screen.queryByTestId("risk-guard-defensive-btn"),
        ).not.toBeInTheDocument();
      }

      assertDomZeroNestedInteractivesAndZeroColorMix(
        screen.getByTestId("watchlist-risk-guard"),
      );
    }
  });

  it("11. styles active 3% / 5% / 8% heat-ceiling presets and In Book scope toggle in high-contrast brushed-gold", () => {
    upsertPortfolioHolding({ ticker: "LLY", shares: 4, avgCost: 760, currency: "USD" });
    upsertPortfolioHolding({ ticker: "JPM", shares: 12, avgCost: 230, currency: "USD" });

    render(
      <WatchlistRiskGuard rows={CONCENTRATED_ROWS} scopeLabel="US Universe" />,
    );

    const guard = screen.getByTestId("watchlist-risk-guard");
    const btn3 = within(guard).getByTestId("heat-ceiling-pct-3");
    const btn5 = within(guard).getByTestId("heat-ceiling-pct-5");
    const btn8 = within(guard).getByTestId("heat-ceiling-pct-8");

    const assertGold = (el: HTMLElement) => {
      expect(el).toHaveClass(
        "border-[var(--al-gold)]",
        "bg-[#fef9eb]",
        "text-[#7c5a00]",
        "dark:bg-[#241d0c]",
        "dark:text-[#f5d57a]",
      );
    };

    assertGold(btn5);
    expect(btn3).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    fireEvent.click(btn3);
    assertGold(btn3);
    expect(within(guard).getByTestId("watchlist-heat-budget")).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    fireEvent.click(btn8);
    assertGold(btn8);
    expect(within(guard).getByTestId("watchlist-heat-budget")).toHaveAttribute(
      "data-heat-status",
      "safe",
    );

    const inBookBtn = within(guard).getByTestId("risk-guard-in-book-pill");
    assertGold(inBookBtn);
    fireEvent.click(inBookBtn);
    expect(inBookBtn).toHaveAttribute("aria-pressed", "true");
    assertGold(inBookBtn);
    expect(within(guard).getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "US Universe · In Book",
    );

    assertDomZeroNestedInteractivesAndZeroColorMix(guard);
  });

  it("12. styles Compare Top Bull vs Top Hedge bridge and active sector chip in solid brushed-gold with zero color-mix", () => {
    const onSelectSector = vi.fn();

    render(
      <WatchlistRiskGuard
        rows={CONCENTRATED_ROWS}
        activeSector="AI & Semiconductors"
        onSelectSector={onSelectSector}
        scopeLabel="US Universe"
      />,
    );

    const guard = screen.getByTestId("watchlist-risk-guard");
    const compareLink = within(guard).getByTestId("risk-guard-compare-link");
    expect(compareLink).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(compareLink.style.backgroundColor).toBe("");
    expect(compareLink.style.borderColor).toBe("");

    const activeSectorChip = within(guard).getByRole("button", {
      name: /AI & Semiconductors · 60% \(3\)/i,
    });
    expect(activeSectorChip).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    fireEvent.click(activeSectorChip);
    expect(onSelectSector).toHaveBeenCalledWith("AI & Semiconductors");

    assertDomZeroNestedInteractivesAndZeroColorMix(guard);
  });

  it("13. opens 4-pillar Health Score drawer with solid opaque Emerald/Gold/Rose badges and concise tips", () => {
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");

    // 3/5 Semis (60% -> risk), 3/4 Bullish (75% -> watch), 86% avg evidence (-> strong), 8%/5% heat (-> risk)
    const drawerRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 86 },
      { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 88 },
      { ticker: "JPM", sector: "Financials", signal: null, evidencePct: 80 },
    ];

    render(<WatchlistRiskGuard rows={drawerRows} scopeLabel="US Universe" />);

    const guard = screen.getByTestId("watchlist-risk-guard");
    const scorePill = within(guard).getByTestId("risk-guard-score-pill");
    fireEvent.click(scorePill);

    const drawer = within(guard).getByTestId("risk-guard-health-drawer");
    expect(drawer).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const sectorPillar = within(drawer).getByTestId("risk-guard-pillar-sector");
    const crowdingPillar = within(drawer).getByTestId("risk-guard-pillar-crowding");
    const evidencePillar = within(drawer).getByTestId("risk-guard-pillar-evidence");
    const heatPillar = within(drawer).getByTestId("risk-guard-pillar-heat");

    for (const pillar of [sectorPillar, crowdingPillar, evidencePillar, heatPillar]) {
      expect(pillar).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");
    }

    // Risk pillar uses solid Rose, Watch uses brushed-gold, Strong uses solid Emerald
    expect(sectorPillar.innerHTML).toContain("border-rose-300");
    expect(sectorPillar.innerHTML).toContain("dark:bg-[#2a1219]");
    expect(crowdingPillar.innerHTML).toContain("border-[var(--al-gold)]");
    expect(crowdingPillar.innerHTML).toContain("dark:bg-[#241d0c]");
    expect(evidencePillar.innerHTML).toContain("border-emerald-300");
    expect(evidencePillar.innerHTML).toContain("dark:bg-[#0d241b]");
    expect(heatPillar).toHaveTextContent("2 trades");

    assertDomZeroNestedInteractivesAndZeroColorMix(guard);
  });

  it("14. renders solid brushed-gold Copy Risk Brief and solid emerald Save Note confirmations with single Lucide <Check /> and zero raw ✓", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<WatchlistRiskGuard rows={BALANCED_ROWS} scopeLabel="Core Book" />);
    const guard = screen.getByTestId("watchlist-risk-guard");

    const copyBtn = within(guard).getByTestId("risk-guard-copy-brief-btn");
    const saveBtn = within(guard).getByTestId("risk-guard-save-note-btn");

    expect(copyBtn).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");
    expect(saveBtn).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied brief");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveTextContent("Saved Note");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveBtn).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-700",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );

    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved!.note).not.toContain("$");

    assertDomZeroNestedInteractivesAndZeroColorMix(guard);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Risk Brief");
    expect(saveBtn).toHaveTextContent("Save Note");
  });

  it("15. supports HKEX bidirectional In Book scoping and privacy-safe Ask Chat on Risk with zero color-mix", () => {
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "1299.HK",
      shares: 1000,
      avgCost: 68,
      currency: "HKD",
    });

    render(<WatchlistRiskGuard rows={HKEX_ROWS} scopeLabel="HKEX" />);
    const guard = screen.getByTestId("watchlist-risk-guard");

    const inBookBtn = within(guard).getByTestId("risk-guard-in-book-pill");
    expect(inBookBtn).toHaveTextContent("In Book 2/4");
    fireEvent.click(inBookBtn);
    expect(within(guard).getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "HKEX · In Book",
    );

    const askBtn = within(guard).getByTestId("risk-guard-ask-chat-btn");
    expect(askBtn).toHaveAttribute("data-target-ticker", "0700.HK");
    fireEvent.click(askBtn);

    expect(openChatSpy).toHaveBeenCalledTimes(1);
    const detail = openChatSpy.mock.calls[0]?.[0] as {
      ticker: string;
      prompt?: string;
    };
    expect(detail.ticker).toBe("0700.HK");
    expect(detail.prompt).toContain("HKEX · In Book");
    expect(detail.prompt).not.toMatch(/HK\$|\$/i);

    assertDomZeroNestedInteractivesAndZeroColorMix(guard);
  });

  it("16. maintains mobile 390×844 safe wrapping and zero nested interactive controls when all banners, alerts, and 4-pillar drawer are active simultaneously", async () => {
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");
    upsertPortfolioHolding({ ticker: "LLY", shares: 4, avgCost: 760, currency: "USD" });
    vi.mocked(api.fetchMarketRegime).mockResolvedValueOnce({
      as_of: "2026-12-25T10:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      vix_level: 29.1,
      regime_note: "Defensive tape",
      indices: [],
    });

    render(
      <WatchlistRiskGuard
        rows={CONCENTRATED_ROWS}
        activeSector="AI & Semiconductors"
        onSelectSector={vi.fn()}
        scopeLabel="US Universe"
      />,
    );

    await screen.findByTestId("risk-guard-regime-pill");
    fireEvent.click(screen.getByTestId("risk-guard-score-pill"));

    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(guard).toHaveClass("min-w-0", "max-w-full");
    expect(within(guard).getByTestId("watchlist-heat-budget")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    expect(within(guard).getByTestId("risk-guard-health-drawer")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    expect(within(guard).getByTestId("risk-guard-copy-brief-btn").parentElement).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "border-[var(--al-outline)]",
    );

    assertDomZeroNestedInteractivesAndZeroColorMix(guard);
  });
});

// ── 3. Static Source Hygiene Guards on BOTH Components (4 tests) ─────────────

describe("Static source hygiene guards — PinnedIdeasRibbon & WatchlistRiskGuard", () => {
  it("17. enforces ZERO .al-glass, ZERO backdrop-blur, ZERO /10|/15|/20 opacity classes, and ZERO dark:bg-*-950/ in both components", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped).not.toMatch(AL_GLASS_RE);
      expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped).not.toMatch(TRANSLUCENT_DARK_950_RE);
      expect(stripped).not.toMatch(TRANSLUCENT_OPACITY_STEP_RE);
    }
  });

  it("18. enforces ZERO color-mix(...) expressions across both PinnedIdeasRibbon.tsx and WatchlistRiskGuard.tsx", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(stripped).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("19. verifies required solid opaque Light/Dark editorial tokens exist across PinnedIdeasRibbon.tsx and WatchlistRiskGuard.tsx", () => {
    const pinnedSrc = stripTsxCommentsPreserveLines(
      fs.readFileSync(PINNED_RIBBON_PATH, "utf8"),
    );
    const riskGuardSrc = stripTsxCommentsPreserveLines(
      fs.readFileSync(RISK_GUARD_PATH, "utf8"),
    );

    for (const token of [
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    ]) {
      expect(pinnedSrc).toContain(token);
      expect(riskGuardSrc).toContain(token);
    }

    for (const alertToken of [
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
    ]) {
      expect(riskGuardSrc).toContain(alertToken);
    }
  });

  it("20. enforces ZERO private host paths, ZERO double checkmarks, and ZERO translucent bg-[var(--al-surface-card)] in both components", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK);
      expect(stripped).not.toContain("bg-[var(--al-surface-card)]");
    }
  });
});
