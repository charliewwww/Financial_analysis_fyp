/**
 * Cycle 224 — Track 224C (`304th` Vitest Suite, EXACTLY `20` tests):
 * Investor-Trust Craft & Precision Verification for `SignalCard.tsx` and
 * `AccuracyStats.tsx`:
 * - Block 1 (4 static hygiene tests):
 *   1. Zero forbidden tokens (`color-mix(`, `.al-glass`, `backdrop-blur`,
 *      `/10|/15|/20`, `dark:bg-(color)-950/`, non-scrim translucent bg washes) in both files
 *   2. Zero synchronous `setState` calls inside `useEffect` in both files
 *   3. Zero private host paths, personal handles, and duplicate checkmarks
 *   4. Crisp solid Light/Dark editorial borders, solid card surfaces, tabular
 *      numerals, and `sanitizeThesisPreview` wiring in source
 * - Block 2 (8 behavioral RTL tests on `SignalCardItem` & `DeskConsensusStrip`):
 *   5. BULLISH / BEARISH / NEUTRAL US (`NVDA`) rendering with solid semantic pills,
 *      conviction pips, and tabular evidence percentages
 *   6. HKEX (`0700.HK`) rendering with bilingual thesis, solid semantic pills,
 *      HKEX `In Book` canonicalization, and PageIndex provenance
 *   7. `sanitizeThesisPreview()` scrubbing stub/template boilerplate cleanly while
 *      preserving substantive thesis text across DOM, brief, and note helpers
 *   8. Verified outcome pill (`Correct` / `Missed` / `Pending`) with solid
 *      Light/Dark editorial styling and zero raw checkmarks
 *   9. Citation count / verified source proof badge & brushed-gold PageIndex badge
 *  10. Reviewed state via `reviewedToday` prop and interactive Review toggle
 *  11. Action callbacks (`Quick Inspect`, `Ask Desk`, `30s` brief) & Open `<Link>`
 *  12. Mobile `390×844` wrap/clamp safety, zero translucent shadcn DOM leaks,
 *      zero inline `color-mix(`, and `0` nested interactives (`a button, button a`)
 * - Block 3 (8 behavioral RTL tests on `AccuracyStatsDisplay`):
 *  13. Headline verified direction accuracy % & Calibration Grade pills (`A–D`)
 *  14. Scored (`checked`) vs pending (`unchecked`) breakdown across 4 KPI cards
 *  15. Signal-type breakdown sorting (`Default` / `Accuracy %` / `Volume`) with
 *      directional vs pending ordering and Markdown export sync
 *  16. Best / mid / worst / pending signal-type bar tone differentiation
 *      (`emerald` / `gold` / `rose` / `neutral`)
 *  17. Calm `Grade Pending` fallback with em-dash KPI readouts at `checked === 0`
 *  18. Tabular numerals (`tabular-nums`) across KPIs, sub-labels, and table cells
 *  19. Mobile `390×844` wrap safety & solid Light/Dark editorial surfaces
 *  20. Zero inline `color-mix(`, zero translucent DOM classes, zero duplicate
 *      checkmarks, and `0` nested interactives across active states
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
  AccuracyStatsDisplay,
  buildAccuracyStatsMarkdown,
} from "@/components/AccuracyStats";
import {
  DeskConsensusStrip,
  SignalCardItem,
  buildSignalCardBriefMarkdown,
  buildSignalCardNoteText,
  type SignalCardOutcome,
} from "@/components/SignalCard";
import * as chatEvents from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AccuracyStats, SignalCard } from "@/types/api";

const SIGNAL_CARD_PATH = path.resolve(__dirname, "../components/SignalCard.tsx");
const ACCURACY_STATS_PATH = path.resolve(
  __dirname,
  "../components/AccuracyStats.tsx",
);

const OWNED_COMPONENT_FILES = [
  { name: "SignalCard.tsx", filePath: SIGNAL_CARD_PATH },
  { name: "AccuracyStats.tsx", filePath: ACCURACY_STATS_PATH },
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const SLASH_ALPHA_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate|zinc|amber|emerald|rose|red|green|muted)(?:-\d+)?\/[3-9][05]\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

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

function assertDomTrustHygiene(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toContain("ring-foreground/10");
  }
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 2241,
    ticker: "NVDA",
    run_id: "run-224c",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "Blackwell rack deliveries sustain datacenter gross margin above 74% [SOURCE: SEC 10-Q].",
    key_catalyst:
      "Hyperscaler capex rose 18% YoY alongside CoWoS wafer ramp [SOURCE: Reuters].",
    key_risk:
      "Daily close below $180.00 invalidates breakout structure [SOURCE: Technicals].",
    confidence: 0.89,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS wafer capacity ramp" },
      { ticker: "INTC", direction: "▼", reason: "Accelerator share pressure" },
    ],
    horizons: {
      short: { stance: "HOLD", conviction: 3, why: "Near-term crowding." },
      medium: { stance: "BUY", conviction: 4, why: "Blackwell shipment ramp." },
      long: { stance: "BUY", conviction: 5, why: "CUDA ecosystem moat." },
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
      {
        id: "src-2",
        url: "https://www.reuters.com/nvda-cowos",
        title: "TSMC CoWoS ramp",
        domain: "reuters.com",
        verified: true,
      },
      {
        id: "src-3",
        url: "https://unverified.example/post",
        title: "Unverified blog post",
        domain: "unverified.example",
        verified: false,
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-25T10:00:00Z",
    status: "published",
    ...overrides,
  };
}

function makeAccuracyStats(
  overrides: Partial<AccuracyStats> = {},
): AccuracyStats {
  return {
    total: 48,
    checked: 36,
    unchecked: 12,
    direction_correct: 28,
    direction_incorrect: 8,
    direction_accuracy_pct: 77.8,
    avg_absolute_error_pct: 1.94,
    by_signal_type: {
      neutral_watch: { total: 5, correct: 0, accuracy_pct: null },
      macro: { total: 14, correct: 8, accuracy_pct: 57.1 },
      earnings: { total: 11, correct: 9, accuracy_pct: 81.8 },
      technical: { total: 6, correct: 2, accuracy_pct: 33.3 },
    },
    ...overrides,
  };
}

function getAccuracySignalTypeOrder(): string[] {
  const card = screen.getByTestId("accuracy-stats-by-type-card");
  return within(card)
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelector("td")?.textContent?.trim() ?? "");
}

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

// ── Block 1: Static Hygiene Guards (4 tests) ─────────────────────────────────

describe("Block 1 — Static hygiene guards on SignalCard.tsx & AccuracyStats.tsx", () => {
  // 1
  it("1. enforces 0 forbidden tokens (color-mix, .al-glass, backdrop-blur, /10|/15|/20, dark:bg-*-950/, non-scrim bg-*/[3-9][05]) across both components", () => {
    for (const { name, filePath } of OWNED_COMPONENT_FILES) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped, `${name} must have 0 color-mix(`).not.toMatch(
        COLOR_MIX_RE,
      );
      expect(stripped, `${name} must have 0 .al-glass`).not.toMatch(
        AL_GLASS_RE,
      );
      expect(stripped, `${name} must have 0 backdrop-blur`).not.toMatch(
        BACKDROP_BLUR_RE,
      );
      expect(stripped, `${name} must have 0 /10|/15|/20`).not.toMatch(
        SLASH_ALPHA_10_15_20_RE,
      );
      expect(stripped, `${name} must have 0 dark:bg-*-950/`).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
      expect(
        stripped,
        `${name} must have 0 non-scrim translucent bg washes`,
      ).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    }
  });

  // 2
  it("2. enforces 0 synchronous setState calls inside useEffect across SignalCard.tsx and AccuracyStats.tsx", () => {
    for (const { name, filePath } of OWNED_COMPONENT_FILES) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      const bodies = extractUseEffectBodies(stripped);
      expect(bodies.length, `${name} cleanup effect exists`).toBeGreaterThan(0);
      for (const body of bodies) {
        expect(
          body,
          `${name} must not call setState synchronously inside useEffect`,
        ).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }
  });

  // 3
  it("3. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across both components", () => {
    for (const { name, filePath } of OWNED_COMPONENT_FILES) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${name} private Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} private macOS path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} private Linux path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw.toLowerCase(), `${name} private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} duplicate checkmarks`).not.toContain(DOUBLE_CHECK);
    }
  });

  // 4
  it("4. verifies crisp solid Light/Dark editorial borders, solid opaque card surfaces, tabular numerals, and sanitizeThesisPreview wiring in source", () => {
    const signalSrc = stripTsxComments(
      fs.readFileSync(SIGNAL_CARD_PATH, "utf8"),
    );
    const accuracySrc = stripTsxComments(
      fs.readFileSync(ACCURACY_STATS_PATH, "utf8"),
    );

    expect(signalSrc).toContain("bg-white");
    expect(signalSrc).toContain("dark:bg-[#161e2e]");
    expect(signalSrc).toContain("ring-0 ring-transparent");
    expect(signalSrc).toContain("border-emerald-300 dark:border-emerald-800");
    expect(signalSrc).toContain("border-rose-300 dark:border-rose-800");
    expect(signalSrc).toContain("border-amber-300");
    expect(signalSrc).toContain("dark:border-amber-800");
    expect(signalSrc).toContain("sanitizeThesisPreview(");
    expect(signalSrc).toContain("tabular-nums");

    expect(accuracySrc).toContain("bg-white");
    expect(accuracySrc).toContain("dark:bg-[#161e2e]");
    expect(accuracySrc).toContain("ring-0 ring-transparent");
    expect(accuracySrc).toContain("border-[var(--al-outline)]");
    expect(accuracySrc).toContain("border-emerald-300");
    expect(accuracySrc).toContain("dark:border-emerald-800");
    expect(accuracySrc).toContain("border-rose-300");
    expect(accuracySrc).toContain("dark:border-rose-800");
    expect(accuracySrc).toContain("tabular-nums");
  });
});

// ── Block 2: SignalCard Behavioral RTL Tests (8 tests) ───────────────────────

describe("Block 2 — SignalCard US/HKEX trust clarity, sanitization & solid editorial craft", () => {
  // 5
  it("5. renders BULLISH, BEARISH, and NEUTRAL US (NVDA) signal cards with solid semantic pills, conviction pips, and tabular evidence readouts", () => {
    const { container } = render(
      <div>
        <SignalCardItem
          card={makeSignalCard({
            id: 22401,
            ticker: "NVDA",
            signal: "BULLISH",
            conviction: 5,
            confidence: 0.91,
          })}
          deskSplit={{ bullish: 3, neutral: 0, bearish: 0 }}
        />
        <SignalCardItem
          card={makeSignalCard({
            id: 22402,
            ticker: "NVDA",
            signal: "BEARISH",
            conviction: 4,
            confidence: 0.78,
          })}
          deskSplit={{ bullish: 0, neutral: 0, bearish: 2 }}
        />
        <SignalCardItem
          card={makeSignalCard({
            id: 22403,
            ticker: "NVDA",
            signal: "NEUTRAL",
            conviction: 3,
            confidence: 0.62,
          })}
          deskSplit={{ bullish: 2, neutral: 1, bearish: 1 }}
        />
      </div>,
    );

    const bullBadge = screen.getByText("BULLISH");
    expect(bullBadge.className).toContain("border-emerald-300");
    expect(bullBadge.className).toContain("dark:border-emerald-800");

    const bearBadge = screen.getByText("BEARISH");
    expect(bearBadge.className).toContain("border-rose-300");
    expect(bearBadge.className).toContain("dark:border-rose-800");

    const neutralBadge = screen.getByText("NEUTRAL");
    expect(neutralBadge.className).toContain("border-[var(--al-outline)]");
    expect(neutralBadge.className).toContain("group-hover:border-amber-400");

    const ev91 = screen.getByTestId("signal-card-evidence-22401");
    expect(ev91).toHaveTextContent("91% evidence");
    expect(ev91.className).toContain("tabular-nums");

    expect(screen.getByTestId("signal-card-evidence-22402")).toHaveTextContent(
      "78% evidence",
    );
    expect(screen.getByTestId("signal-card-evidence-22403")).toHaveTextContent(
      "62% evidence",
    );

    const meters = screen.getAllByRole("meter");
    expect(meters).toHaveLength(3);

    const strips = screen.getAllByTestId("desk-consensus-strip");
    expect(strips[0].className).toContain("bg-emerald-50");
    expect(strips[0].className).toContain("dark:bg-[#0d241b]");
    expect(strips[1].className).toContain("bg-rose-50");
    expect(strips[1].className).toContain("dark:bg-[#2a1219]");
    expect(strips[2].className).toContain("bg-amber-50");
    expect(strips[2].className).toContain("dark:bg-[#241d0c]");

    assertDomTrustHygiene(container);
  });

  // 6
  it("6. renders HKEX (0700.HK) signal card with bilingual thesis, solid semantic pills, HKEX In Book canonicalization, and PageIndex provenance", () => {
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 300,
      avgCost: 358,
      currency: "HKD",
    });

    const hkCard = makeSignalCard({
      id: 22404,
      ticker: "0700.HK",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.87,
      one_line:
        "騰訊視頻號 AI 廣告轉化率加速提升，毛利率持續擴張 [SOURCE: HKEX 業績公告]。",
      key_catalyst: "WeChat Mini-Shop GMV ramps into Q4 [SOURCE: HKEX].",
      key_risk: "Southbound outflow break below HK$485.00.",
      supply_chain_impact: [
        { ticker: "9988.HK", direction: "▲", reason: "Cloud AI inference demand" },
      ],
      sources: [
        {
          id: "hk-1",
          url: "https://www1.hkexnews.hk/0700.pdf",
          title: "Tencent Interim Results",
          domain: "www1.hkexnews.hk",
          section_path: "MD&A > Online Advertising",
          page_number: 11,
          verified: true,
        },
      ],
    });

    const { container } = render(
      <SignalCardItem
        card={hkCard}
        deskLabel="Value"
        verifiedOutcome="correct"
      />,
    );

    expect(screen.getByText("0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-in-book-22404")).toHaveTextContent(
      "In Book",
    );
    expect(screen.getByTestId("signal-card-desk-badge")).toHaveTextContent(
      "Value",
    );
    expect(screen.getByTestId("signal-card-outcome-22404")).toHaveTextContent(
      "Correct",
    );
    expect(screen.getByTestId("signal-card-pageindex-22404")).toHaveTextContent(
      "p. 11",
    );
    expect(screen.getByTestId("signal-card-evidence-22404")).toHaveTextContent(
      "87% evidence",
    );
    expect(
      screen.getByText("騰訊視頻號 AI 廣告轉化率加速提升，毛利率持續擴張。"),
    ).toBeInTheDocument();
    expect(screen.getByText("▲ 9988.HK")).toBeInTheDocument();

    assertDomTrustHygiene(container);
  });

  // 7
  it("7. scrubs stub and template boilerplate via sanitizeThesisPreview() while preserving substantive thesis text", () => {
    const stubCard = makeSignalCard({
      id: 22405,
      ticker: "NVDA",
      one_line: "Ticker:** NVDA",
      key_catalyst: "**Verdict:** BULLISH",
      key_risk:
        "Break below **$180.00** invalidates datacenter breakout [SOURCE: Tape].",
    });

    const { container } = render(
      <SignalCardItem card={stubCard} deskLabel="Supply Chain" />,
    );

    expect(container.textContent).toContain(
      "Break below $180.00 invalidates datacenter breakout.",
    );
    expect(container.textContent).not.toContain("Ticker:**");
    expect(container.textContent).not.toContain("Verdict:**");
    expect(container.textContent).not.toContain("[SOURCE:");
    expect(container.textContent).not.toContain("**");
    expect(screen.queryByText("Catalyst")).not.toBeInTheDocument();
    expect(screen.getByText("Risk")).toBeInTheDocument();

    const brief = buildSignalCardBriefMarkdown(stubCard, "Supply Chain");
    expect(brief).not.toContain("Ticker:");
    expect(brief).not.toContain("Verdict:");
    expect(brief).toContain(
      "- Risk: Break below $180.00 invalidates datacenter breakout.",
    );

    const note = buildSignalCardNoteText(stubCard, "Supply Chain");
    expect(note).not.toContain("Ticker:");
    expect(note).not.toContain("Verdict:");
    expect(note).toContain(
      "Break below $180.00 invalidates datacenter breakout.",
    );
  });

  // 8
  it("8. renders solid Light/Dark verified outcome pills (Correct / Missed / Pending) with zero raw checkmarks and omits when unset", () => {
    const cases: Array<{
      outcome: SignalCardOutcome;
      label: string;
      classes: string[];
    }> = [
      {
        outcome: "correct",
        label: "Correct",
        classes: [
          "border-emerald-300",
          "bg-emerald-50",
          "text-emerald-800",
          "dark:border-emerald-800",
          "dark:bg-[#0d241b]",
        ],
      },
      {
        outcome: "missed",
        label: "Missed",
        classes: [
          "border-rose-300",
          "bg-rose-50",
          "text-rose-800",
          "dark:border-rose-800",
          "dark:bg-[#2a1219]",
        ],
      },
      {
        outcome: "pending",
        label: "Pending",
        classes: [
          "border-amber-300",
          "bg-amber-50",
          "text-amber-900",
          "dark:border-amber-800",
          "dark:bg-[#241d0c]",
        ],
      },
    ];

    const { container, rerender } = render(
      <SignalCardItem card={makeSignalCard({ id: 22406 })} />,
    );
    expect(
      screen.queryByTestId("signal-card-outcome-22406"),
    ).not.toBeInTheDocument();

    for (const item of cases) {
      rerender(
        <SignalCardItem
          card={makeSignalCard({ id: 22406 })}
          verifiedOutcome={item.outcome}
        />,
      );
      const pill = screen.getByTestId("signal-card-outcome-22406");
      expect(pill).toHaveAttribute("data-outcome", item.outcome);
      expect(pill.textContent?.trim()).toBe(item.label);
      expect(pill.textContent).not.toContain("\u2713");
      for (const token of item.classes) {
        expect(pill.className).toContain(token);
      }
      assertDomTrustHygiene(container);
    }
  });

  // 9
  it("9. renders accurate verified citation proof badge (excluding unverified sources) and brushed-gold PageIndex badge", () => {
    const { container, rerender } = render(
      <SignalCardItem card={makeSignalCard({ id: 22407 })} />,
    );

    const verifiedPill = screen.getByTestId("signal-card-verified-sources-22407");
    expect(verifiedPill).toHaveTextContent("2");
    expect(verifiedPill).toHaveTextContent("verified");
    expect(verifiedPill).toHaveAttribute("title", "2 verified sources");

    const pageIndex = screen.getByTestId("signal-card-pageindex-22407");
    expect(pageIndex).toHaveTextContent("p. 14");
    expect(pageIndex.className).toContain("border-[var(--al-gold)]");
    expect(pageIndex.className).toContain("bg-[#fef9eb]");
    expect(pageIndex.className).toContain("dark:bg-[#241d0c]");
    assertDomTrustHygiene(container);

    // Zero verified sources omits verified badge cleanly
    rerender(
      <SignalCardItem
        card={makeSignalCard({
          id: 22407,
          sources: [
            {
              url: "https://unverified.example/blog",
              title: "Rumor",
              domain: "unverified.example",
              verified: false,
            },
          ],
        })}
      />,
    );
    expect(
      screen.queryByTestId("signal-card-verified-sources-22407"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("signal-card-pageindex-22407"),
    ).not.toBeInTheDocument();
  });

  // 10
  it("10. reflects reviewed state via reviewedToday prop and interactive Review/Reviewed toggle with solid emerald badge", () => {
    const { rerender } = render(
      <SignalCardItem card={makeSignalCard({ id: 22408, ticker: "NVDA" })} />,
    );

    expect(
      screen.queryByTestId("signal-card-reviewed-badge"),
    ).not.toBeInTheDocument();

    const reviewBtn = screen.getByTestId("signal-card-review-22408");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(reviewBtn);

    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn.textContent?.trim()).toBe("Reviewed");
    expect(reviewBtn.textContent).not.toContain("\u2713");
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);

    const headerBadge = screen.getByTestId("signal-card-reviewed-badge");
    expect(headerBadge).toHaveAttribute("aria-label", "Reviewed today");
    expect(headerBadge.className).toContain("border-emerald-300");
    expect(headerBadge.className).toContain("bg-emerald-50");
    expect(headerBadge.className).toContain("dark:border-emerald-800");
    expect(headerBadge.className).toContain("dark:bg-[#0d241b]");

    // Clicking again unmarks; reviewedToday prop still shows reviewed badge cleanly
    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");

    rerender(
      <SignalCardItem
        card={makeSignalCard({ id: 22408, ticker: "NVDA" })}
        reviewedToday
      />,
    );
    expect(screen.getByTestId("signal-card-reviewed-badge")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-review-22408")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  // 11
  it("11. wires Quick Inspect callback, Ask Desk evidence chat event, 30s brief callback, and single Open <Link> outside action buttons", () => {
    const onQuickInspect = vi.fn();
    const onQuickBrief = vi.fn();
    const chatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const card = makeSignalCard({ id: 22409, ticker: "NVDA" });

    const { container } = render(
      <SignalCardItem
        card={card}
        deskLabel="Momentum"
        onQuickInspect={onQuickInspect}
        onQuickBrief={onQuickBrief}
      />,
    );

    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/signals/22409");

    const inspectBtn = screen.getByTestId("signal-card-inspect-22409");
    const askBtn = screen.getByTestId("signal-card-ask-22409");
    const briefBtn = screen.getByTestId("signal-card-30s-btn");

    for (const btn of [inspectBtn, askBtn, briefBtn]) {
      expect(btn.closest("a")).toBeNull();
    }

    fireEvent.click(inspectBtn);
    expect(onQuickInspect).toHaveBeenCalledTimes(1);
    expect(onQuickInspect).toHaveBeenCalledWith(card);

    fireEvent.click(askBtn);
    expect(chatSpy).toHaveBeenCalledWith({ ticker: "NVDA", cardId: 22409 });

    fireEvent.click(briefBtn);
    expect(onQuickBrief).toHaveBeenCalledWith("NVDA");
  });

  // 12
  it("12. enforces 390×844 mobile wrap safety (min-w-0 max-w-full), solid opaque card/footer surfaces, and 0 nested interactives", () => {
    const { container } = render(
      <SignalCardItem
        card={makeSignalCard({ id: 22410, ticker: "0700.HK" })}
        deskLabel="Supply Chain"
        deskSplit={{ bullish: 5, neutral: 3, bearish: 2 }}
        verifiedOutcome="pending"
        onQuickInspect={vi.fn()}
        onQuickBrief={vi.fn()}
      />,
    );

    const cardRoot = container.querySelector<HTMLElement>('[data-slot="card"]');
    expect(cardRoot).not.toBeNull();
    expect(cardRoot?.className).toContain("min-w-0");
    expect(cardRoot?.className).toContain("max-w-full");
    expect(cardRoot?.className).toContain("bg-white");
    expect(cardRoot?.className).toContain("dark:bg-[#161e2e]");
    expect(cardRoot?.className).toContain("ring-0");
    expect(cardRoot?.className).not.toContain("ring-foreground/10");

    const footer = container.querySelector<HTMLElement>(
      '[data-slot="card-footer"]',
    );
    expect(footer).not.toBeNull();
    expect(footer?.className).toContain("min-w-0");
    expect(footer?.className).toContain("max-w-full");
    expect(footer?.className).not.toContain("bg-muted/50");

    for (const btn of Array.from(container.querySelectorAll("button"))) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
    }

    // Overflow dots render without muted opacity-80
    expect(
      screen.getByTestId("desk-consensus-strip").textContent,
    ).toContain("+2");

    assertDomTrustHygiene(container);
  });
});

// ── Block 3: AccuracyStats Behavioral RTL Tests (8 tests) ────────────────────

describe("Block 3 — AccuracyStats verified accuracy clarity, sorting & solid editorial craft", () => {
  // 13
  it("13. renders headline verified direction accuracy %, Calibration Grade pills (A/B/C/D), and concise early-sample pill", () => {
    const { rerender } = render(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({
          direction_accuracy_pct: 77.8,
          checked: 36,
        })}
      />,
    );

    expect(screen.getByTestId("accuracy-kpi-direction")).toHaveTextContent(
      "77.8%",
    );
    const pill = screen.getByTestId("accuracy-stats-grade-pill");
    expect(pill).toHaveAttribute("data-grade", "A");
    expect(pill).toHaveTextContent("Grade A · Institutional Edge");
    expect(pill.className).toContain("border-emerald-300");
    expect(pill.className).toContain("dark:border-emerald-800");
    expect(
      screen.queryByTestId("accuracy-stats-early-sample-pill"),
    ).not.toBeInTheDocument();

    rerender(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({
          direction_accuracy_pct: 64.0,
          checked: 15,
        })}
      />,
    );
    expect(pill).toHaveAttribute("data-grade", "B");
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(
      screen.getByTestId("accuracy-stats-early-sample-pill"),
    ).toHaveTextContent("Early sample · 15 checked");

    rerender(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({
          direction_accuracy_pct: 52.0,
          checked: 30,
        })}
      />,
    );
    expect(pill).toHaveAttribute("data-grade", "C");
    expect(pill.className).toContain("border-amber-300");
    expect(pill.className).toContain("dark:border-amber-800");

    rerender(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({
          direction_accuracy_pct: 41.0,
          checked: 30,
        })}
      />,
    );
    expect(pill).toHaveAttribute("data-grade", "D");
    expect(pill.className).toContain("border-rose-300");
    expect(pill.className).toContain("dark:border-rose-800");
  });

  // 14
  it("14. renders scored (checked) vs pending (unchecked) call breakdown across 4 KPI cards and syncs Copy Stats Markdown", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const stats = makeAccuracyStats();
    render(<AccuracyStatsDisplay stats={stats} />);

    expect(screen.getByTestId("accuracy-kpi-total")).toHaveTextContent("48");
    expect(screen.getByTestId("accuracy-kpi-direction")).toHaveTextContent(
      "77.8%",
    );
    expect(screen.getByText("28/36 checked")).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-kpi-error")).toHaveTextContent("1.94%");
    expect(screen.getByTestId("accuracy-kpi-unchecked")).toHaveTextContent(
      "12",
    );
    expect(screen.getByText("awaiting price data")).toBeInTheDocument();

    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildAccuracyStatsMarkdown(stats, { sortBy: "default" }),
    );
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.textContent).not.toContain("\u2713");
  });

  // 15
  it("15. sorts directional vs neutral/pending signal-type rows deterministically via accuracy-type-sort-bar", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const stats = makeAccuracyStats();
    render(<AccuracyStatsDisplay stats={stats} />);

    expect(screen.getByTestId("accuracy-type-sort-bar")).toBeInTheDocument();
    expect(getAccuracySignalTypeOrder()).toEqual([
      "neutral_watch",
      "macro",
      "earnings",
      "technical",
    ]);

    // Accuracy % sort places directional scored types descending and null/pending strictly last
    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    expect(getAccuracySignalTypeOrder()).toEqual([
      "earnings",
      "macro",
      "technical",
      "neutral_watch",
    ]);

    // Volume sort orders by total count descending
    fireEvent.click(screen.getByTestId("accuracy-type-sort-total"));
    expect(getAccuracySignalTypeOrder()).toEqual([
      "macro",
      "earnings",
      "technical",
      "neutral_watch",
    ]);

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-stats-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(
      buildAccuracyStatsMarkdown(stats, { sortBy: "total" }),
    );

    // Default restores original insertion order
    fireEvent.click(screen.getByTestId("accuracy-type-sort-default"));
    expect(getAccuracySignalTypeOrder()).toEqual([
      "neutral_watch",
      "macro",
      "earnings",
      "technical",
    ]);
  });

  // 16
  it("16. differentiates best, mid, worst, and pending signal-type accuracy bars with emerald, gold, rose, and neutral tones", () => {
    render(<AccuracyStatsDisplay stats={makeAccuracyStats()} />);

    const bestBar = screen.getByTestId("accuracy-type-bar-earnings");
    expect(bestBar).toHaveAttribute("data-tone", "emerald");
    expect(bestBar).toHaveAttribute("aria-valuenow", "81.8");
    expect(
      screen.getByTestId("accuracy-type-bar-fill-earnings").className,
    ).toContain("bg-emerald-600");

    const midBar = screen.getByTestId("accuracy-type-bar-macro");
    expect(midBar).toHaveAttribute("data-tone", "gold");
    expect(midBar).toHaveAttribute("aria-valuenow", "57.1");
    expect(
      screen.getByTestId("accuracy-type-bar-fill-macro").className,
    ).toContain("bg-[var(--al-gold)]");

    const worstBar = screen.getByTestId("accuracy-type-bar-technical");
    expect(worstBar).toHaveAttribute("data-tone", "rose");
    expect(worstBar).toHaveAttribute("aria-valuenow", "33.3");
    expect(
      screen.getByTestId("accuracy-type-bar-fill-technical").className,
    ).toContain("bg-rose-600");

    const pendingBar = screen.getByTestId("accuracy-type-bar-neutral_watch");
    expect(pendingBar).toHaveAttribute("data-tone", "neutral");
    expect(pendingBar).toHaveAttribute("aria-valuenow", "0");
    expect(
      screen.getByTestId("accuracy-type-bar-fill-neutral_watch").className,
    ).toContain("bg-slate-300");
  });

  // 17
  it("17. renders calm Grade Pending fallback with em-dash readouts and hidden breakdown card when zero calls are scored", () => {
    render(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({
          total: 9,
          checked: 0,
          unchecked: 9,
          direction_correct: 0,
          direction_incorrect: 0,
          direction_accuracy_pct: null,
          avg_absolute_error_pct: null,
          by_signal_type: {},
        })}
      />,
    );

    const pill = screen.getByTestId("accuracy-stats-grade-pill");
    expect(pill).toHaveAttribute("data-grade", "Pending");
    expect(pill).toHaveAttribute("data-tone", "pending");
    expect(pill).toHaveTextContent("Grade Pending · Awaiting Outcomes");
    expect(pill.className).toContain("border-slate-300");
    expect(pill.className).toContain("dark:border-slate-700");

    expect(screen.getByTestId("accuracy-kpi-total")).toHaveTextContent("9");
    expect(screen.getByTestId("accuracy-kpi-direction")).toHaveTextContent("—");
    expect(screen.getByTestId("accuracy-kpi-error")).toHaveTextContent("—");
    expect(screen.getByTestId("accuracy-kpi-unchecked")).toHaveTextContent("9");
    expect(screen.getByText("0/0 checked")).toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-stats-early-sample-pill"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-stats-by-type-card"),
    ).not.toBeInTheDocument();
  });

  // 18
  it("18. enforces tabular numerals (tabular-nums) across KPI tiles, sub-labels, early-sample pill, and signal-type table cells", () => {
    render(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({
          checked: 18,
          direction_correct: 14,
        })}
      />,
    );

    const earlyPill = screen.getByTestId("accuracy-stats-early-sample-pill");
    expect(earlyPill.className).toContain("tabular-nums");

    const checkedSub = screen.getByText("14/18 checked");
    expect(checkedSub.className).toContain("tabular-nums");

    for (const tileId of [
      "accuracy-kpi-tile-total",
      "accuracy-kpi-tile-direction",
      "accuracy-kpi-tile-error",
      "accuracy-kpi-tile-unchecked",
    ]) {
      const tile = screen.getByTestId(tileId);
      expect(tile.querySelector(".tabular-nums")).not.toBeNull();
    }

    const byTypeCard = screen.getByTestId("accuracy-stats-by-type-card");
    const bodyRows = Array.from(byTypeCard.querySelectorAll("tbody tr"));
    expect(bodyRows).toHaveLength(4);
    for (const row of bodyRows) {
      const cells = Array.from(row.querySelectorAll("td"));
      expect(cells[1].className).toContain("tabular-nums");
      expect(cells[2].className).toContain("tabular-nums");
      expect(cells[3].querySelector(".tabular-nums")).not.toBeNull();
    }
  });

  // 19
  it("19. enforces 390×844 mobile wrap/clamp safety and solid Light/Dark editorial surfaces across cards, KPI tiles, and table", () => {
    render(
      <AccuracyStatsDisplay
        stats={makeAccuracyStats({ checked: 16, direction_correct: 12 })}
      />,
    );

    const root = screen.getByTestId("accuracy-stats-display");
    const overallCard = screen.getByTestId("accuracy-stats-overall-card");
    const byTypeCard = screen.getByTestId("accuracy-stats-by-type-card");
    const tableWrap = screen.getByTestId("accuracy-stats-by-type-table-wrap");
    const sortBar = screen.getByTestId("accuracy-type-sort-bar");
    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");

    for (const el of [root, overallCard, byTypeCard, tableWrap, sortBar, copyBtn]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    for (const card of [overallCard, byTypeCard]) {
      expect(card.className).toContain("bg-white");
      expect(card.className).toContain("dark:bg-[#161e2e]");
      expect(card.className).toContain("ring-0");
      expect(card.className).not.toContain("ring-foreground/10");
    }

    expect(tableWrap.className).toContain("overflow-x-auto");
    expect(sortBar.className).toContain("flex-wrap");
    expect(copyBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(copyBtn.className).not.toContain("focus-visible:ring-[var(--al-gold)]/60");
  });

  // 20
  it("20. enforces zero inline color-mix, zero translucent DOM classes, zero duplicate checkmarks, and 0 nested interactives across active AccuracyStats states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <div>
        <AccuracyStatsDisplay
          stats={makeAccuracyStats({ checked: 18, direction_correct: 14 })}
        />
        <DeskConsensusStrip deskSplit={{ bullish: 2, neutral: 1, bearish: 1 }} />
      </div>,
    );

    fireEvent.click(screen.getByTestId("accuracy-type-sort-accuracy"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-stats-copy-btn"));
      await Promise.resolve();
    });

    assertDomTrustHygiene(container);
    expect(container.textContent).not.toContain("\u2713");
  });
});
