/**
 * Cycle 213 — Track 213B (`272nd` Vitest Suite, EXACTLY 20 focused tests):
 * `SignalCard` & `HorizonCalls` Solid Opaque Light/Dark Editorial Polish,
 * Metadata-Stub Sanitization, Concise Labels, Zero Nested Interactives, and
 * Mobile `390×844` Zero-Overflow Hygiene:
 * - Behavioral RTL tests on `SignalCardItem` & `DeskConsensusStrip` (8 tests):
 *   1. Sanitizes raw `Ticker:**` / `Verdict:**` metadata stubs across thesis,
 *      catalyst, risk, Markdown brief, and private ticker note helpers
 *   2. Suppresses degenerate Catalyst/Risk grid when both fields are stubs
 *   3. Solid Light/Dark semantic borders on signal badges, supply-chain chips,
 *      brushed-gold PageIndex badge, and `DeskConsensusStrip` with zero `color-mix`
 *   4. Zero nested interactive controls (`a button, button a, a a, button button`)
 *      and strict single `<Link>` semantics with `Quick Inspect` + `30s`
 *   5. `Pin` / `Pinned` brushed-gold active state & solid `In Book` emerald pill
 *   6. `Copy Brief` & `Save Note` solid emerald feedback with single `<Check />`
 *      and zero raw `✓`
 *   7. `Review` / `Reviewed` solid emerald single-SVG `<Check />` toggle
 *   8. HKEX `0700.HK` rendering & mobile `390×844` `min-w-0 max-w-full` wrap hygiene
 * - Behavioral RTL tests on `HorizonCard` & `HorizonBadges` (8 tests):
 *   9. Solid opaque `HorizonCard` surface (`bg-white dark:bg-[#161e2e]`) &
 *      solid opaque rose invalidation callout (`border-rose-300 bg-rose-50
 *      dark:border-rose-800 dark:bg-[#2a1219]`) with zero `color-mix`
 *  10. Solid Light/Dark borders across `HorizonBadges`, panel badges, stance
 *      pills, and trajectory rail dots with zero `color-mix`
 *  11. Brushed-gold horizon focus filter pills (`All / Short / Medium / Long`)
 *  12. `Copy Horizons` solid emerald `Copied` single `<Check />` (zero raw `✓`)
 *  13. `Save Note` solid emerald `Saved Note` single `<Check />` (zero raw `✓`)
 *  14. `Ask Chat` solid Light/Dark button on invalidation & event dispatch
 *  15. HKEX `0700.HK` `HorizonCard` & `HorizonBadges` parity
 *  16. Mobile `390×844` wrap hygiene & zero nested interactives
 * - Static source hygiene guards on BOTH components (4 tests):
 *  17. Zero `.al-glass`, zero `backdrop-blur`, zero `dark:bg-*-950/`, zero `/10|/15|/20`
 *  18. Zero `color-mix(in srgb, var(--al-red-bg)` and zero `color-mix(` anywhere
 *  19. Solid opaque Light/Dark rose, brushed-gold, and `sanitizeThesisPreview` wiring
 *  20. Zero private host paths, zero duplicate checkmarks, zero `setState` in `useEffect`
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  HorizonBadges,
  HorizonCard,
  buildHorizonMatrixMarkdown,
  buildHorizonNoteSummary,
} from "@/components/HorizonCalls";
import {
  DeskConsensusStrip,
  SignalCardItem,
  buildSignalCardBriefMarkdown,
  buildSignalCardNoteText,
} from "@/components/SignalCard";
import * as chatEvents from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import type { HorizonMap, SignalCard } from "@/types/api";

const SIGNAL_CARD_PATH = path.resolve(__dirname, "../components/SignalCard.tsx");
const HORIZON_CALLS_PATH = path.resolve(
  __dirname,
  "../components/HorizonCalls.tsx",
);

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_ACTIVE_CLASSES = [
  "border-emerald-600",
  "bg-emerald-600",
  "text-white",
  "dark:border-emerald-500",
  "dark:bg-emerald-500",
  "dark:text-slate-950",
] as const;

const SOLID_ROSE_INVALIDATION_CLASSES = [
  "border-rose-300",
  "bg-rose-50",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const DARK_TRANSLUCENT_950_RE =
  /\bdark:bg-(?:emerald|rose|red|amber|green)-950\/\d+\b/;
const SLASH_ALPHA_10_15_20_RE =
  /\b(?:hover:|group-hover:|dark:|focus-visible:)?(?:bg|border|ring|text)-[a-z0-9[\]()_-]+\/(?:10|15|20)\b/;
const COLOR_MIX_RED_BG_RE = /color-mix\s*\(\s*in\s+srgb\s*,\s*var\(--al-red-bg\)/;

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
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

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

const DOM_SEMANTIC_ALPHA_RE =
  /\b(?:hover:|group-hover:|dark:)?(?:bg|border)-(?:red|rose|amber|emerald|green)-\d+\/(?:10|15|20)\b/;

function assertZeroColorMixAndGlassInDom(root: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
    expect(cls).not.toMatch(DARK_TRANSLUCENT_950_RE);
    expect(cls).not.toMatch(DOM_SEMANTIC_ALPHA_RE);
    expect(cls).not.toContain("color-mix");
    // Child IntuitionSignals <ConvictionPips role="meter"> is outside this track's owned files
    if (!el.closest('[role="meter"]')) {
      expect(styleAttr).not.toContain("color-mix");
    }
  }
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 2131,
    ticker: "NVDA",
    run_id: "run-213b",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "Blackwell rack deliveries sustain datacenter margin expansion [SOURCE: SEC 10-Q].",
    key_catalyst:
      "Hyperscaler capex rose 18% YoY alongside CoWoS wafer expansion [SOURCE: Reuters].",
    key_risk:
      "Daily close below $180.00 invalidates breakout structure [SOURCE: Technicals].",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS wafer capacity ramp" },
      { ticker: "INTC", direction: "▼", reason: "Accelerator share pressure" },
    ],
    horizons: {
      short: {
        stance: "HOLD",
        conviction: 3,
        why: "Near-term positioning stretched ahead of earnings [SOURCE: Flow].",
        invalidated_if: "Closes below $188.00 20d SMA [SOURCE: Tape].",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Blackwell rack shipments accelerate into Q3 [SOURCE: SEC 10-Q].",
        invalidated_if: "Hyperscaler capex guidance cut >10%.",
      },
      long: {
        stance: "BUY",
        conviction: 5,
        why: "CUDA + networking moat compounds multi-year share.",
        invalidated_if: "Gross margin falls below 68% for two quarters.",
      },
    },
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/nvda-10q",
        title: "NVIDIA Q1 Form 10-Q",
        domain: "sec.gov",
        section_path: "MD&A > Data Center",
        page_number: 14,
        verified: true,
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-25T10:00:00Z",
    status: "published",
    ...overrides,
  };
}

const US_HORIZONS: HorizonMap = {
  short: {
    stance: "HOLD",
    conviction: 3,
    why: "Pre-earnings positioning is crowded [SOURCE: Desk Flow].",
    invalidated_if: "Closes below $188.00 20d SMA [SOURCE: Market Data].",
  },
  medium: {
    stance: "BUY",
    conviction: 4,
    why: "Blackwell rack cadence lifts data center revenue [SOURCE: SEC 10-Q].",
    invalidated_if: "Hyperscaler capex cut >10% [SOURCE: Earnings Call].",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    why: "CUDA + networking stack compounds multi-year margin share.",
    invalidated_if: "Gross margin falls below 68% for two consecutive quarters.",
  },
};

const HKEX_HORIZONS: HorizonMap = {
  short: {
    stance: "BUY",
    conviction: 4,
    why: "Daily buyback pace cushions HKEX tape [SOURCE: HKEX Filing p.4].",
    invalidated_if: "Southbound outflows exceed HK$5B/week.",
  },
  medium: {
    stance: "BUY",
    conviction: 4,
    why: "微信視頻號 AI 廣告轉化率提升帶動毛利率擴張。",
    invalidated_if: "Domestic game grossing slows below 5% YoY.",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    why: "WeChat mini-shop ecosystem compounds free cash flow.",
    invalidated_if: "Regulatory cap on gaming monetization returns.",
  },
};

function clearReviewedStore(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  window.localStorage.clear();
  clearReviewedStore();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearReviewedStore();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. SignalCardItem & DeskConsensusStrip Behavioral Tests (8 tests) ────────

describe("SignalCardItem — solid opaque polish, metadata sanitization & mobile craft", () => {
  // 1
  it("1. sanitizes raw Ticker:** and Verdict:** metadata stubs across thesis, catalyst, risk, Markdown brief, and note helpers", () => {
    const stubCard = makeCard({
      id: 21301,
      ticker: "NVDA",
      one_line: "Ticker:** NVDA",
      key_catalyst: "Verdict:** BULLISH",
      key_risk:
        "Daily close below **$180.00** invalidates breakout structure [SOURCE: Technicals].",
    });

    const { container } = render(
      <SignalCardItem card={stubCard} deskLabel="Supply Chain" />,
    );

    expect(container.textContent).toContain(
      "Daily close below $180.00 invalidates breakout structure.",
    );
    expect(container.textContent).not.toContain("Ticker:**");
    expect(container.textContent).not.toContain("Ticker: NVDA");
    expect(container.textContent).not.toContain("Verdict:**");
    expect(container.textContent).not.toContain("Verdict: BULLISH");
    expect(container.textContent).not.toContain("[SOURCE:");
    expect(container.textContent).not.toContain("**");
    // Degenerate catalyst stub box is suppressed completely
    expect(screen.queryByText("Catalyst")).not.toBeInTheDocument();
    expect(screen.getByText("Risk")).toBeInTheDocument();

    const brief = buildSignalCardBriefMarkdown(stubCard, "Supply Chain");
    expect(brief).not.toContain("Ticker:");
    expect(brief).not.toContain("Verdict:");
    expect(brief).not.toContain("- Catalyst:");
    expect(brief).toContain(
      "- Risk: Daily close below $180.00 invalidates breakout structure.",
    );

    const note = buildSignalCardNoteText(stubCard, "Supply Chain");
    expect(note).not.toContain("Ticker:");
    expect(note).not.toContain("Verdict:");
    expect(note).toContain(
      "Daily close below $180.00 invalidates breakout structure.",
    );
  });

  // 2
  it("2. suppresses Catalyst/Risk boxes completely when both key_catalyst and key_risk are stubs while preserving clean thesis", () => {
    const card = makeCard({
      id: 21302,
      one_line: "Blackwell rack deliveries sustain 74% gross margin.",
      key_catalyst: "**Symbol:** NVDA",
      key_risk: "Verdict:** NEUTRAL",
    });

    const { container } = render(<SignalCardItem card={card} />);

    expect(
      screen.getByText("Blackwell rack deliveries sustain 74% gross margin."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Catalyst")).not.toBeInTheDocument();
    expect(screen.queryByText("Risk")).not.toBeInTheDocument();
    expect(container.textContent).not.toContain("Symbol:");
    expect(container.textContent).not.toContain("Verdict:");

    const brief = buildSignalCardBriefMarkdown(card);
    expect(brief).toContain(
      "Blackwell rack deliveries sustain 74% gross margin.",
    );
    expect(brief).not.toContain("- Catalyst:");
    expect(brief).not.toContain("- Risk:");
  });

  // 3
  it("3. renders solid Light/Dark borders on BULLISH/BEARISH/NEUTRAL badges, supply-chain chips, PageIndex badge, and DeskConsensusStrip with zero color-mix", () => {
    const { container, rerender } = render(
      <div>
        <SignalCardItem
          card={makeCard({ id: 21303, signal: "BULLISH", confidence: 0.35 })}
          deskSplit={{ bullish: 2, neutral: 1, bearish: 1 }}
        />
        <DeskConsensusStrip deskSplit={{ bullish: 3, neutral: 0, bearish: 0 }} />
        <DeskConsensusStrip deskSplit={{ bullish: 0, neutral: 0, bearish: 2 }} />
      </div>,
    );

    const bullBadge = screen.getByText("BULLISH");
    expect(bullBadge.className).toContain("border-emerald-300");
    expect(bullBadge.className).toContain("dark:border-emerald-800");

    const posChip = screen.getByText("▲ TSM");
    const negChip = screen.getByText("▼ INTC");
    expect(posChip.className).toContain("border-emerald-300");
    expect(posChip.className).toContain("dark:border-emerald-800");
    expect(negChip.className).toContain("border-rose-300");
    expect(negChip.className).toContain("dark:border-rose-800");

    const pageIdx = screen.getByText("p. 14");
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(pageIdx.className).toContain(token);
    }

    const consensusStrips = screen.getAllByTestId("desk-consensus-strip");
    expect(consensusStrips[0].className).toContain("border-amber-300");
    expect(consensusStrips[0].className).toContain("dark:border-amber-800");
    expect(consensusStrips[1].className).toContain("border-emerald-300");
    expect(consensusStrips[2].className).toContain("border-rose-300");

    assertZeroColorMixAndGlassInDom(container);

    rerender(
      <div>
        <SignalCardItem card={makeCard({ id: 21304, signal: "BEARISH" })} />
        <SignalCardItem card={makeCard({ id: 21305, signal: "NEUTRAL" })} />
      </div>,
    );

    const bearBadge = screen.getByText("BEARISH");
    expect(bearBadge.className).toContain("border-rose-300");
    expect(bearBadge.className).toContain("dark:border-rose-800");

    const neutralBadge = screen.getByText("NEUTRAL");
    expect(neutralBadge.className).toContain("group-hover:border-amber-400");
    expect(neutralBadge.className).toContain("dark:group-hover:border-amber-700");

    assertZeroColorMixAndGlassInDom(container);
  });

  // 4
  it("4. enforces zero nested interactive elements (a button, button a) and solid brushed-gold 30s pill with full action bar", () => {
    const onQuickInspect = vi.fn();
    const onQuickBrief = vi.fn();

    const { container } = render(
      <SignalCardItem
        card={makeCard({ id: 21306 })}
        deskLabel="Supply Chain"
        onQuickInspect={onQuickInspect}
        onQuickBrief={onQuickBrief}
      />,
    );

    assertZeroNestedInteractives(container);
    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/signals/21306");
    expect(links[0].querySelectorAll("button")).toHaveLength(0);

    const quickInspectBtn = screen.getByRole("button", {
      name: /quick inspect nvda signal #21306/i,
    });
    const briefBtn = screen.getByTestId("signal-card-30s-btn");
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(briefBtn.className).toContain(token);
    }

    fireEvent.click(quickInspectBtn);
    expect(onQuickInspect).toHaveBeenCalledTimes(1);
    fireEvent.click(briefBtn);
    expect(onQuickBrief).toHaveBeenCalledWith("NVDA");
  });

  // 5
  it("5. toggles Pin / Pinned with solid brushed-gold active state and renders solid Light/Dark emerald In Book badge", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 145,
      currency: "USD",
    });

    const { container } = render(
      <SignalCardItem card={makeCard({ id: 21307, ticker: "NVDA" })} />,
    );

    const inBook = screen.getByTestId("signal-card-in-book-21307");
    expect(inBook).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-800",
      "dark:bg-[#0f2922]",
    );

    const pinBtn = screen.getByTestId("signal-card-pin-21307");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pinBtn);

    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(readPinnedTickers()).toEqual(["NVDA"]);
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(pinBtn.className).toContain(token);
    }
    assertZeroColorMixAndGlassInDom(container);
  });

  // 6
  it("6. Copy Brief and Save Note flip to solid emerald states with single Lucide <Check /> and zero raw ✓", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const card = makeCard({ id: 21308, ticker: "NVDA" });
    render(<SignalCardItem card={card} deskLabel="Supply Chain" />);

    const copyBtn = screen.getByTestId("signal-card-copy-21308");
    const noteBtn = screen.getByTestId("signal-card-note-21308");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    fireEvent.click(noteBtn);

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(getTickerNote("NVDA")?.note).toBe(
      buildSignalCardNoteText(card, "Supply Chain"),
    );

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(noteBtn).toHaveAttribute("data-saved", "true");
    expect(noteBtn.textContent?.trim()).toBe("Saved");

    for (const activeBtn of [copyBtn, noteBtn]) {
      for (const token of SOLID_EMERALD_ACTIVE_CLASSES) {
        expect(activeBtn.className).toContain(token);
      }
      expect(activeBtn.textContent).not.toContain("✓");
      expect(activeBtn.textContent).not.toContain("✔");
      expect(activeBtn.querySelectorAll("svg")).toHaveLength(1);
    }
  });

  // 7
  it("7. Mark Reviewed / Reviewed toggles solid emerald state with single <Check /> and zero raw ✓ inside button", () => {
    render(<SignalCardItem card={makeCard({ id: 21309, ticker: "NVDA" })} />);

    const reviewBtn = screen.getByTestId("signal-card-review-21309");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn.textContent?.trim()).toBe("Review");

    fireEvent.click(reviewBtn);

    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewBtn.textContent?.trim()).toBe("Reviewed");
    expect(reviewBtn.textContent).not.toContain("✓");
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);
    for (const token of SOLID_EMERALD_ACTIVE_CLASSES) {
      expect(reviewBtn.className).toContain(token);
    }
    expect(screen.getByTestId("signal-card-reviewed-badge")).toBeInTheDocument();

    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn.textContent?.trim()).toBe("Review");
  });

  // 8
  it("8. renders HKEX 0700.HK card cleanly with mobile 390×844 min-w-0 max-w-full wrapping and zero color-mix", () => {
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });

    const hkCard = makeCard({
      id: 21310,
      ticker: "0700.HK",
      one_line: "騰訊視頻號 AI 廣告轉化率提升，毛利率擴張 [SOURCE: HKEX].",
      key_catalyst: "WeChat mini-shop GMV accelerates in Q4 [SOURCE: HKEX].",
      key_risk: "Breakdown below HK$490.00 invalidates structure.",
      supply_chain_impact: [
        { ticker: "9988.HK", direction: "▲", reason: "Cloud AI demand read-through" },
      ],
      horizons: HKEX_HORIZONS,
      sources: [
        {
          id: "hk-1",
          url: "https://www1.hkexnews.hk/0700.pdf",
          title: "Tencent Interim Report",
          domain: "www1.hkexnews.hk",
          page_number: 8,
          verified: true,
        },
      ],
    });

    const { container } = render(
      <SignalCardItem
        card={hkCard}
        deskLabel="Value"
        onQuickInspect={vi.fn()}
        onQuickBrief={vi.fn()}
      />,
    );

    expect(screen.getByText("0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-in-book-21310")).toHaveTextContent(
      "In Book",
    );
    expect(screen.getByText("▲ 9988.HK")).toBeInTheDocument();
    expect(screen.getByText("p. 8")).toBeInTheDocument();
    expect(
      screen.getByText("騰訊視頻號 AI 廣告轉化率提升，毛利率擴張."),
    ).toBeInTheDocument();

    const cardRoot = container.querySelector<HTMLElement>('[data-slot="card"]');
    expect(cardRoot?.className).toContain("min-w-0");
    expect(cardRoot?.className).toContain("max-w-full");

    const actionButtons = Array.from(container.querySelectorAll("button"));
    expect(actionButtons.length).toBeGreaterThanOrEqual(6);
    for (const btn of actionButtons) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
    }

    assertZeroNestedInteractives(container);
    assertZeroColorMixAndGlassInDom(container);
  });
});

// ── 2. HorizonCard & HorizonBadges Behavioral Tests (8 tests) ────────────────

describe("HorizonCalls — solid opaque rose invalidation, brushed-gold pills & HKEX parity", () => {
  // 9
  it("9. renders solid opaque HorizonCard surface and solid Light/Dark rose invalidation callout with zero color-mix", () => {
    const { container } = render(
      <HorizonCard ticker="NVDA" horizons={US_HORIZONS} />,
    );

    const card = screen.getByTestId("horizon-card");
    expect(card).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    for (const key of ["short", "medium", "long"] as const) {
      const callout = screen.getByTestId(`horizon-invalidation-${key}`);
      for (const token of SOLID_ROSE_INVALIDATION_CLASSES) {
        expect(callout.className).toContain(token);
      }
      expect(callout.getAttribute("style")).toBeNull();
    }

    assertZeroColorMixAndGlassInDom(container);
  });

  // 10
  it("10. renders HorizonBadges, panel badges, stance pills, and trajectory rail dots with solid Light/Dark borders and zero color-mix", () => {
    const mixedHorizons: HorizonMap = {
      short: { stance: "AVOID", conviction: 3, why: "Stretched near-term tape." },
      medium: { stance: "HOLD", conviction: 2, why: "Awaiting capex clarity." },
      long: { stance: "BUY", conviction: 5, why: "Secular AI leadership." },
    };

    const { container } = render(
      <div>
        <HorizonBadges horizons={mixedHorizons} />
        <HorizonCard ticker="NVDA" horizons={mixedHorizons} />
      </div>,
    );

    const sBadges = screen.getAllByText("S");
    const mBadges = screen.getAllByText("M");
    const lBadges = screen.getAllByText("L");

    expect(sBadges[0].className).toContain("border-rose-300");
    expect(sBadges[0].className).toContain("dark:border-rose-800");
    expect(sBadges[0].style.backgroundColor).toBe("var(--al-red-bg)");

    expect(mBadges[0].className).toContain("border-amber-300");
    expect(mBadges[0].className).toContain("dark:border-amber-800");
    expect(mBadges[0].style.backgroundColor).toBe("var(--al-amber-bg)");

    expect(lBadges[0].className).toContain("border-emerald-300");
    expect(lBadges[0].className).toContain("dark:border-emerald-800");
    expect(lBadges[0].style.backgroundColor).toBe("var(--al-green-bg)");

    assertZeroColorMixAndGlassInDom(container);
  });

  // 11
  it("11. toggles brushed-gold active state across All / Short / Medium / Long horizon focus filter pills", () => {
    render(<HorizonCard ticker="NVDA" horizons={US_HORIZONS} />);

    const pills = [
      { id: "horizon-filter-all", panel: "horizon-panel-short" },
      { id: "horizon-filter-short", panel: "horizon-panel-short" },
      { id: "horizon-filter-medium", panel: "horizon-panel-medium" },
      { id: "horizon-filter-long", panel: "horizon-panel-long" },
    ] as const;

    for (const { id, panel } of pills) {
      const btn = screen.getByTestId(id);
      fireEvent.click(btn);
      expect(btn).toHaveAttribute("aria-pressed", "true");
      for (const token of GOLD_ACTIVE_CLASSES) {
        expect(btn.className).toContain(token);
      }
      expect(screen.getByTestId(panel)).toBeInTheDocument();
    }
  });

  // 12
  it("12. Copy Horizons flips to solid emerald Copied with single Lucide <Check /> and zero raw ✓", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<HorizonCard ticker="NVDA" horizons={US_HORIZONS} />);

    fireEvent.click(screen.getByTestId("horizon-filter-medium"));
    const copyBtn = screen.getByTestId("horizon-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildHorizonMatrixMarkdown(US_HORIZONS, "NVDA", "medium"),
    );
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    for (const token of SOLID_EMERALD_ACTIVE_CLASSES) {
      expect(copyBtn.className).toContain(token);
    }
  });

  // 13
  it("13. Save Note flips to solid emerald Saved Note with single Lucide <Check /> and persists sanitized note", () => {
    render(<HorizonCard ticker="NVDA" horizons={US_HORIZONS} />);

    const saveBtn = screen.getByTestId("horizon-save-note-btn");
    fireEvent.click(saveBtn);

    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent?.trim()).toBe("Saved Note");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    for (const token of SOLID_EMERALD_ACTIVE_CLASSES) {
      expect(saveBtn.className).toContain(token);
    }

    const stored = getTickerNote("NVDA");
    expect(stored?.note).toBe(buildHorizonNoteSummary(US_HORIZONS, "NVDA"));
    expect(stored?.note).not.toContain("[SOURCE:");
  });

  // 14
  it("14. Ask Chat on invalidation callout uses solid Light/Dark surface and dispatches openEvidenceChat", () => {
    const chatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const received: chatEvents.OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      received.push(
        (event as CustomEvent<chatEvents.OpenEvidenceChatDetail>).detail,
      );
    };
    window.addEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(<HorizonCard ticker="NVDA" horizons={US_HORIZONS} />);

      const shortAsk = screen.getByTestId("horizon-ask-invalidation-short");
      expect(shortAsk).toHaveClass("bg-white", "dark:bg-[#161e2e]");
      expect(shortAsk.className).toContain("hover:bg-[#fef9eb]");
      expect(shortAsk.className).toContain("dark:hover:bg-[#241d0c]");

      fireEvent.click(shortAsk);
      expect(chatSpy).toHaveBeenCalledWith({ ticker: "NVDA" });
      expect(received).toEqual([{ ticker: "NVDA" }]);
    } finally {
      window.removeEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  // 15
  it("15. preserves full HKEX 0700.HK parity across HorizonCard, HorizonBadges, Copy Horizons, Save Note, and Ask Chat", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const chatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    const { container } = render(
      <div>
        <HorizonBadges horizons={HKEX_HORIZONS} />
        <HorizonCard ticker="0700.HK" horizons={HKEX_HORIZONS} />
      </div>,
    );

    const shortInvalidation = screen.getByTestId("horizon-invalidation-short");
    expect(shortInvalidation.textContent).toContain(
      "Southbound outflows exceed HK$5B/week.",
    );
    for (const token of SOLID_ROSE_INVALIDATION_CLASSES) {
      expect(shortInvalidation.className).toContain(token);
    }

    await act(async () => {
      fireEvent.click(screen.getByTestId("horizon-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy.mock.calls[0][0]).toContain(
      "# 0700.HK — Multi-Horizon Stance Matrix",
    );

    fireEvent.click(screen.getByTestId("horizon-save-note-btn"));
    expect(getTickerNote("0700.HK")?.note).toContain("[Horizons · 0700.HK]");

    fireEvent.click(screen.getByTestId("horizon-ask-invalidation-short"));
    expect(chatSpy).toHaveBeenCalledWith({ ticker: "0700.HK" });

    assertZeroColorMixAndGlassInDom(container);
  });

  // 16
  it("16. enforces mobile 390×844 wrapping (min-w-0 max-w-full flex-wrap break-words) and zero nested interactives in HorizonCalls", () => {
    const { container } = render(
      <div>
        <HorizonBadges horizons={US_HORIZONS} />
        <HorizonCard ticker="NVDA" horizons={US_HORIZONS} />
      </div>,
    );

    assertZeroNestedInteractives(container);

    const card = screen.getByTestId("horizon-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    const filterStrip = screen.getByTestId("horizon-focus-filter");
    expect(filterStrip.className).toContain("min-w-0");
    expect(filterStrip.className).toContain("max-w-full");
    expect(filterStrip.className).toContain("flex-wrap");

    for (const btn of Array.from(container.querySelectorAll("button"))) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
    }

    for (const key of ["short", "medium", "long"] as const) {
      const panel = screen.getByTestId(`horizon-panel-${key}`);
      expect(panel.className).toContain("min-w-0");
      expect(panel.className).toContain("max-w-full");
      const paragraphs = Array.from(panel.querySelectorAll("p"));
      expect(paragraphs.length).toBeGreaterThanOrEqual(2);
      for (const p of paragraphs) {
        expect(p.className).toContain("break-words");
      }
    }
  });
});

// ── 3. Static Source Hygiene Guards on BOTH Components (4 tests) ─────────────

describe("Static source hygiene guards — SignalCard.tsx & HorizonCalls.tsx", () => {
  const TARGET_FILES = [
    { name: "SignalCard.tsx", filePath: SIGNAL_CARD_PATH },
    { name: "HorizonCalls.tsx", filePath: HORIZON_CALLS_PATH },
  ] as const;

  // 17
  it("17. enforces zero .al-glass, zero backdrop-blur, zero dark:bg-*-950/, and zero /10|/15|/20 in both components", () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const { name, filePath } of TARGET_FILES) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped, `${name} must have zero .al-glass`).not.toMatch(glassRe);
      expect(stripped, `${name} must have zero backdrop-blur`).not.toMatch(
        blurRe,
      );
      expect(
        stripped,
        `${name} must have zero dark:bg-*-950/*`,
      ).not.toMatch(DARK_TRANSLUCENT_950_RE);
      expect(
        stripped,
        `${name} must have zero /10|/15|/20 alpha classes`,
      ).not.toMatch(SLASH_ALPHA_10_15_20_RE);
    }
  });

  // 18
  it("18. enforces zero color-mix(in srgb, var(--al-red-bg) and zero color-mix( anywhere in both components", () => {
    for (const { name, filePath } of TARGET_FILES) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(
        stripped,
        `${name} must not use translucent --al-red-bg color-mix`,
      ).not.toMatch(COLOR_MIX_RED_BG_RE);
      expect(
        stripped,
        `${name} must have zero color-mix() calls`,
      ).not.toContain("color-mix(");
    }
  });

  // 19
  it("19. verifies solid opaque Light/Dark rose, brushed-gold tokens, and sanitizeThesisPreview wiring in source", () => {
    const horizonSrc = stripTsxComments(
      fs.readFileSync(HORIZON_CALLS_PATH, "utf8"),
    );
    for (const token of SOLID_ROSE_INVALIDATION_CLASSES) {
      expect(horizonSrc).toContain(token);
    }
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(horizonSrc).toContain(token);
    }
    expect(horizonSrc).toContain("border-emerald-300 dark:border-emerald-800");
    expect(horizonSrc).toContain("border-rose-300 dark:border-rose-800");
    expect(horizonSrc).toContain("border-amber-300 dark:border-amber-800");

    const signalSrc = stripTsxComments(
      fs.readFileSync(SIGNAL_CARD_PATH, "utf8"),
    );
    expect(signalSrc).toContain("sanitizeThesisPreview(card.key_catalyst)");
    expect(signalSrc).toContain("sanitizeThesisPreview(card.key_risk)");
    for (const token of GOLD_ACTIVE_CLASSES) {
      expect(signalSrc).toContain(token);
    }
    expect(signalSrc).toContain("border-emerald-300");
    expect(signalSrc).toContain("dark:border-emerald-800");
    expect(signalSrc).toContain("border-rose-300");
    expect(signalSrc).toContain("dark:border-rose-800");
  });

  // 20
  it("20. enforces zero private host paths, zero duplicate checkmarks, and zero synchronous setState inside useEffect", () => {
    for (const { name, filePath } of TARGET_FILES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxComments(raw);

      expect(raw, `${name} private Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} private macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name} private Linux path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${name} private handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name} double checkmark`).not.toContain(DOUBLE_CHECK);

      const effectBodies = extractUseEffectBodies(stripped);
      for (const body of effectBodies) {
        expect(
          body,
          `${name} must not call setState synchronously inside useEffect`,
        ).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }
  });
});
