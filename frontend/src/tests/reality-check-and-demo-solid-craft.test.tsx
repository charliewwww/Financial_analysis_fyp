/**
 * Cycle 228 — Track 228C (`315th` Vitest Suite, EXACTLY `20` tests):
 * `BuyRealityCheckModal` & `GuidedDemoLauncher` Solid Light/Dark Editorial Borders,
 * Crisp Focus Rings, `tabular-nums`, Mobile `390×844` Safety & 9-Layer CI Hygiene Fortress:
 *
 * - Block 1 — Static Source Hygiene & 9-Layer CI Fortress (4 tests):
 *   1. Enforces all 9 CI Hygiene Fortress layers + zero translucent border/ring opacity
 *      modifiers across `BuyRealityCheckModal.tsx` and `GuidedDemoLauncher.tsx`
 *      (preserving intentional `fixed inset-0 bg-black/...` backdrop scrim) with non-vacuous fixtures.
 *   2. Enforces `0` `setState` inside `useEffect` in `BuyRealityCheckModal.tsx` and
 *      `0` `useEffect` hooks in `GuidedDemoLauncher.tsx`.
 *   3. Enforces `0` private host paths, `0` personal handles, and `0` duplicate checkmarks
 *      across both owned components and this test suite.
 *   4. Verifies solid Light/Dark editorial border tokens, crisp `focus-visible:ring-[var(--al-gold)]`,
 *      `tabular-nums`, `al-print-hide print:hidden`, and `min-w-0 max-w-full` mobile safety in source.
 *
 * - Block 2 — Behavioral RTL Verification on `BuyRealityCheckModal` (8 tests):
 *   5. US (`NVDA`) clean `GO` verdict with solid emerald Light/Dark borders, PASS badges & `tabular-nums`.
 *   6. HKEX (`0700.HK`) `HK$` board-lot math, Rule 501 tick-snap custom limit, stamp-duty fee reality & `PASS` floor.
 *   7. `WAIT_PULLBACK` (caution) & `DO_NOT_CHASE` / `PASS` (block) solid amber/rose borders + `Flags Only` filter.
 *   8. Pullback limit presets, stop-loss drawdown guard (`<= stop`), and `Your Book Impact` solid borders.
 *   9. Action CTAs (`Set Pullback Alert`, `Log Plan`, `Save to Note`, `Copy Verdict`, `Ask Chat`) & solid feedback.
 *  10. Escape key, close button & backdrop dismissal while preserving solid `bg-black` scrim (`0` `backdrop-blur`).
 *  11. Mobile `390×844` width clamp, wrap safety & `al-print-hide print:hidden` on interactive controls.
 *  12. Full 9-layer DOM hygiene audit & `0` nested interactive controls across US & HKEX modal states.
 *
 * - Block 3 — Behavioral RTL Verification on `GuidedDemoLauncher` (8 tests):
 *  13. 1-click `HK/US Balanced` (`hk-commuter`) launch with solid emerald active border & compare link.
 *  14. 1-click `US Swing` (`us-growth`) & `HKEX Income` (`dividend-income`) launch + 3-way active hot-swap.
 *  15. Active demo indicator, jump links & clean `Reset Demo` exit flow back to default state.
 *  16. Real workspace protection: never auto-seeds on mount; snapshots & restores real user notes/desk weights.
 *  17. Solid brushed-gold icon medallion, brushed-gold active pills & crisp solid gold focus rings.
 *  18. `al-print-hide print:hidden` across root launcher & all interactive controls in `inline` and `banner` variants.
 *  19. Mobile `390×844` wrap safety (`min-w-0 max-w-full flex-wrap break-words tabular-nums`) across states.
 *  20. Full 9-layer DOM hygiene audit (`0` translucent washes, `0` border/ring alpha, `0` nested interactives).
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

import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import { GuidedDemoLauncher } from "@/components/GuidedDemoLauncher";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  DEFAULT_GUIDED_DEMO_PERSONA,
  GUIDED_DEMO_PERSONAS,
  GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY,
  GUIDED_DEMO_PRE_NOTES_BACKUP_KEY,
  getGuidedDemoPersona,
  isGuidedDemoActive,
  resetGuidedDemoWorkspace,
} from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  computeDisciplineStreak,
  getDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  readTickerNotes,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import {
  DESK_WEIGHTS_STORAGE_KEY,
  readStoredDeskWeights,
} from "@/lib/workspace-backup";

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

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

// ── File Paths & 9-Layer CI Hygiene Fortress Patterns ────────────────────────

const BUY_MODAL_PATH = path.resolve(
  __dirname,
  "../components/BuyRealityCheckModal.tsx",
);
const GUIDED_DEMO_PATH = path.resolve(
  __dirname,
  "../components/GuidedDemoLauncher.tsx",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "reality-check-and-demo-solid-craft.test.tsx",
);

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
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const TRANSLUCENT_BORDER_OR_RING_RE =
  /\b(?:[a-z0-9[\]():-]+:)*(?:border|ring)-[a-z0-9[\]()-]+\/\d+\b/;

const GOLD_ACTIVE_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";
const DOUBLE_CHECKMARK = [RAW_CHECKMARK, RAW_CHECKMARK].join("");

type ChatEventWithPrompt = OpenEvidenceChatDetail & { prompt?: string };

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

function assertDomSolidCraftClean(
  root: HTMLElement,
  options?: { allowRawCheckmark?: boolean },
): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECKMARK);
  if (!options?.allowRawCheckmark) {
    expect(root.textContent ?? "").not.toContain(RAW_CHECKMARK);
  }

  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const text = btn.textContent ?? "";
    expect(text).not.toContain(DOUBLE_CHECKMARK);
    if (text.includes(RAW_CHECKMARK)) {
      const hasCheckSvg = Array.from(btn.querySelectorAll("svg")).some((svg) =>
        (svg.getAttribute("class") ?? "").includes("lucide-check"),
      );
      expect(hasCheckSvg).toBe(false);
    }
  }

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);
  }
}

function resetAllWorkspaceStores(): void {
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetGuidedDemoWorkspace();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearDisciplineHistory();
  resetPersonalRiskProfile();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
}

beforeEach(() => {
  resetAllWorkspaceStores();
  vi.clearAllMocks();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetAllWorkspaceStores();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Source Hygiene & 9-Layer CI Fortress (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static 9-Layer CI Hygiene Fortress & Solid Craft Guards (4 tests)", () => {
  it("1. enforces all 9 CI Hygiene Fortress layers and 0 translucent border/ring opacity modifiers across BuyRealityCheckModal & GuidedDemoLauncher", () => {
    // Non-vacuous positive & negative fixtures
    expect(TRANSLUCENT_BORDER_OR_RING_RE.test("border-emerald-500/30")).toBe(
      true,
    );
    expect(TRANSLUCENT_BORDER_OR_RING_RE.test("dark:border-amber-500/40")).toBe(
      true,
    );
    expect(
      TRANSLUCENT_BORDER_OR_RING_RE.test("focus-visible:ring-[var(--al-gold)]/55"),
    ).toBe(true);
    expect(
      TRANSLUCENT_BORDER_OR_RING_RE.test(
        "border-emerald-300 dark:border-emerald-800 focus-visible:ring-[var(--al-gold)]",
      ),
    ).toBe(false);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-slate-50 dark:bg-[#0f172a]")).toBe(
      false,
    );

    for (const filePath of [BUY_MODAL_PATH, GUIDED_DEMO_PATH]) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped).not.toMatch(COLOR_MIX_RE);
      expect(stripped).not.toMatch(AL_GLASS_RE);
      expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped).not.toMatch(BACKDROP_FILTER_RE);
      expect(stripped).not.toMatch(TRANSLUCENT_10_15_20_RE);
      expect(stripped).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(stripped).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
      expect(stripped).not.toMatch(RING_FOREGROUND_ALPHA_RE);
      expect(stripped).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
      expect(stripped).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);
    }

    // Intentional modal backdrop scrim remains intact without backdrop-blur
    const modalSource = fs.readFileSync(BUY_MODAL_PATH, "utf8");
    expect(modalSource).toContain(
      "fixed inset-0 cursor-default bg-black/55 dark:bg-black/70",
    );
  });

  it("2. enforces 0 setState inside useEffect in BuyRealityCheckModal and 0 useEffect in GuidedDemoLauncher", () => {
    const modalStripped = stripTsxComments(
      fs.readFileSync(BUY_MODAL_PATH, "utf8"),
    );
    const modalEffects = extractUseEffectBodies(modalStripped);
    expect(modalEffects.length).toBeGreaterThanOrEqual(3);
    for (const body of modalEffects) {
      expect(body).not.toMatch(/\bset(?!(?:Interval|Timeout)\b)[A-Z]\w*\s*\(/);
    }

    const demoStripped = stripTsxComments(
      fs.readFileSync(GUIDED_DEMO_PATH, "utf8"),
    );
    expect(demoStripped).not.toMatch(/\buseEffect\b/);
  });

  it("3. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across owned components and this suite", () => {
    for (const filePath of [BUY_MODAL_PATH, GUIDED_DEMO_PATH, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECKMARK);
    }

    const demoRaw = fs.readFileSync(GUIDED_DEMO_PATH, "utf8");
    expect(demoRaw).not.toContain(RAW_CHECKMARK);
  });

  it("4. verifies solid Light/Dark editorial border tokens, gold focus rings, tabular-nums, print:hidden, and min-w-0 max-w-full in both sources", () => {
    const modalStripped = stripTsxComments(
      fs.readFileSync(BUY_MODAL_PATH, "utf8"),
    );
    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-800",
      "border-amber-300",
      "dark:border-amber-800",
      "border-rose-300",
      "dark:border-rose-800",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus-visible:ring-emerald-600",
      "tabular-nums",
      "al-print-hide print:hidden",
      "min-w-0",
      "max-w-full",
    ]) {
      expect(modalStripped).toContain(token);
    }

    const demoStripped = stripTsxComments(
      fs.readFileSync(GUIDED_DEMO_PATH, "utf8"),
    );
    for (const token of [
      "border-emerald-400",
      "dark:border-emerald-700",
      ...GOLD_ACTIVE_TOKENS,
      "focus-visible:ring-[var(--al-gold)]",
      "tabular-nums",
      "al-print-hide print:hidden",
      "min-w-0",
      "max-w-full",
    ]) {
      expect(demoStripped).toContain(token);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Tests on BuyRealityCheckModal (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — BuyRealityCheckModal Behavioral RTL Verification (8 tests)", () => {
  it("5. evaluates US (NVDA) clean GO verdict with solid emerald Light/Dark borders, PASS status badges, and tabular-nums", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal).toHaveTextContent("NVDA");
    expect(modal).toHaveTextContent("US · USD");
    expect(modal).toHaveTextContent("Spot $140.00");

    const verdict = screen.getByTestId("buy-check-verdict");
    expect(verdict).toHaveAttribute("data-verdict", "GO");
    expect(verdict.className).toContain("border-emerald-300");
    expect(verdict.className).toContain("dark:border-emerald-800");
    expect(verdict.className).toContain("bg-emerald-50");
    expect(verdict.className).toContain("dark:bg-[#0d241b]");

    for (const id of ["chase", "rr", "event", "lot", "desk"] as const) {
      const badge = screen.getByTestId(`buy-check-status-${id}`);
      expect(badge).toHaveTextContent("PASS");
      expect(badge.className).toContain("border-emerald-300");
      expect(badge.className).toContain("dark:border-emerald-800");
    }

    const rrCopy = screen.getByTestId("buy-check-rr-upgrade-copy");
    expect(rrCopy.className).toContain("tabular-nums");
    const dragChip = screen.getByTestId("buy-check-fee-drag-pct");
    expect(dragChip.className).toContain("border-[var(--al-gold)]");
    expect(dragChip.className).toContain("tabular-nums");
  });

  it("6. evaluates HKEX (0700.HK) HK$ board-lot floor, Rule 501 tick-snap custom limit, and HKEX stamp-duty fee reality", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent Holdings"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={89}
        daysToEarnings={42}
      />,
    );

    expect(screen.getByTestId("buy-reality-check-modal")).toHaveTextContent(
      "HKEX · HKD",
    );
    expect(screen.getByTestId("buy-check-min-lot-summary")).toHaveTextContent(
      "1 lot = 100 sh (HK$34,100)",
    );
    expect(screen.getByTestId("buy-check-fee-reality")).toHaveTextContent(
      "incl. 0.10% HKEX Stamp Duty",
    );

    // Custom off-tick HKEX price 340.13 -> official Rule 501 snap to HK$340.00
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    const customInput = screen.getByTestId("buy-check-custom-limit-input");
    fireEvent.change(customInput, { target: { value: "340.13" } });

    const snapBtn = screen.getByTestId("buy-check-custom-snap-tick-btn");
    expect(snapBtn).toHaveTextContent("Snap HK$340.00");
    fireEvent.click(snapBtn);

    expect(customInput).toHaveValue("340.00");
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "2.5:1",
    );

    // Budget below 1-lot floor (HK$20k < HK$34,100) -> PASS block with solid rose borders
    fireEvent.click(screen.getByTestId("buy-check-preset-20000"));
    const verdict = screen.getByTestId("buy-check-verdict");
    expect(verdict).toHaveAttribute("data-verdict", "PASS");
    expect(verdict.className).toContain("border-rose-300");
    expect(verdict.className).toContain("dark:border-rose-800");

    const lotBadge = screen.getByTestId("buy-check-status-lot");
    expect(lotBadge).toHaveTextContent("FAIL");
    expect(lotBadge.className).toContain("border-rose-300");
    expect(lotBadge.className).toContain("dark:border-rose-800");
  });

  it("7. evaluates WAIT_PULLBACK (caution), DO_NOT_CHASE & PASS (block) verdicts with solid amber/rose borders and Flags Only filter", () => {
    const { rerender } = render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={144}
        sma20={138}
        sma50={130}
        stop={130}
        target={175}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    // Caution verdict -> WAIT_PULLBACK solid amber Light/Dark border
    const waitVerdict = screen.getByTestId("buy-check-verdict");
    expect(waitVerdict).toHaveAttribute("data-verdict", "WAIT_PULLBACK");
    expect(waitVerdict.className).toContain("border-amber-300");
    expect(waitVerdict.className).toContain("dark:border-amber-800");
    const chaseCaution = screen.getByTestId("buy-check-status-chase");
    expect(chaseCaution).toHaveTextContent("CAUTION");
    expect(chaseCaution.className).toContain("border-amber-300");
    expect(chaseCaution.className).toContain("dark:border-amber-800");

    // Overextended + imminent earnings -> DO_NOT_CHASE solid rose border + Flags Only toggle
    rerender(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={8}
      />,
    );

    const chaseVerdict = screen.getByTestId("buy-check-verdict");
    expect(chaseVerdict).toHaveAttribute("data-verdict", "DO_NOT_CHASE");
    expect(chaseVerdict.className).toContain("border-rose-300");
    expect(chaseVerdict.className).toContain("dark:border-rose-800");

    const flagsBtn = screen.getByTestId("buy-check-flags-only-btn");
    fireEvent.click(flagsBtn);
    expect(flagsBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      within(screen.getByTestId("buy-check-criteria")).getAllByRole("listitem"),
    ).toHaveLength(3);

    // Bearish desk consensus -> PASS block verdict
    rerender(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BEARISH"
        evidencePct={84}
        daysToEarnings={35}
      />,
    );
    expect(screen.getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "PASS",
    );
    expect(screen.getByTestId("buy-check-status-desk")).toHaveTextContent(
      "FAIL",
    );
  });

  it("8. validates stop-loss & drawdown scenarios, limit presets, and Your Book Impact solid amber/emerald borders", () => {
    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 140,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 40,
      avgCost: 400,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 2_500 });

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    // Portfolio impact warnings use solid amber borders
    const weightTile = screen.getByTestId("buy-check-impact-weight");
    const sectorTile = screen.getByTestId("buy-check-impact-sector");
    const cashTile = screen.getByTestId("buy-check-impact-cash");
    for (const tile of [weightTile, sectorTile, cashTile]) {
      expect(tile.className).toContain("border-amber-300");
      expect(tile.className).toContain("dark:border-amber-800");
    }
    expect(screen.getByTestId("buy-check-impact-cap-warning").className).toContain(
      "border-amber-300",
    );
    expect(
      screen.getByTestId("buy-check-impact-tech-warning").className,
    ).toContain("border-amber-300");

    // Switching to $2k ticket makes idle cash ($2,500) covered -> solid emerald border
    fireEvent.click(screen.getByTestId("buy-check-preset-2000"));
    expect(cashTile).toHaveAttribute("data-status", "covered");
    expect(cashTile.className).toContain("border-emerald-300");
    expect(cashTile.className).toContain("dark:border-emerald-800");

    // Near Support (+1%) preset sharpens R:R; custom limit <= stop ($130) blocks with solid rose input border
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-near-support"));
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "$131.30",
    );

    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    const customInput = screen.getByTestId("buy-check-custom-limit-input");
    fireEvent.change(customInput, { target: { value: "130.00" } });
    expect(screen.getByTestId("buy-check-custom-limit-error")).toHaveTextContent(
      "Limit must stay above stop loss.",
    );
    expect(customInput.className).toContain("border-rose-500");
    expect(customInput.className).toContain("dark:border-rose-400");
  });

  it("9. executes Set Pullback Alert, Log Plan, Save to Note, Copy Verdict (.md), and Ask Chat CTAs with solid confirmation styles", async () => {
    const onClose = vi.fn();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const dispatched: ChatEventWithPrompt[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<ChatEventWithPrompt>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      render(
        <BuyRealityCheckModal
          open
          onClose={onClose}
          ticker="NVDA"
          companyName="NVIDIA"
          spot={150}
          sma20={139.31}
          sma50={130}
          stop={130}
          target={178}
          consensusSignal="BULLISH"
          evidencePct={86}
          daysToEarnings={35}
        />,
      );

      // 1. Set Pullback Alert
      const armBtn = screen.getByTestId("buy-check-arm-trap-btn");
      fireEvent.click(armBtn);
      expect(armBtn).toHaveAttribute("data-armed", "true");
      expect(
        JSON.parse(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]"),
      ).toHaveLength(3);

      // 2. Log Plan -> solid emerald border-emerald-300 dark:border-emerald-800
      const logBtn = screen.getByTestId("buy-check-log-plan-btn");
      fireEvent.click(logBtn);
      expect(logBtn).toHaveAttribute("data-logged", "true");
      expect(logBtn.className).toContain("border-emerald-300");
      expect(logBtn.className).toContain("dark:border-emerald-800");
      expect(readTradeJournal()).toHaveLength(1);

      // 3. Save to Note
      const saveNoteBtn = screen.getByTestId("buy-check-save-note-btn");
      fireEvent.click(saveNoteBtn);
      expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
      expect(getTickerNote("NVDA")?.note).toContain("[Buy Check · DO NOT CHASE]");

      // 4. Copy Verdict (.md)
      await act(async () => {
        fireEvent.click(screen.getByTestId("buy-check-copy-btn"));
        await Promise.resolve();
      });
      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copySpy.mock.calls[0][0]).toContain("NVDA");
      expect(copySpy.mock.calls[0][0]).toContain("DO NOT CHASE");

      // 5. Ask Chat on Flags -> dispatches privacy-safe prompt & closes modal
      fireEvent.click(screen.getByTestId("buy-check-ask-flags-btn"));
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).not.toContain("$5,000");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("10. dismisses cleanly via Escape key, close button, and backdrop scrim while preserving bg-black scrim without backdrop-blur", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <BuyRealityCheckModal
        open
        onClose={onClose}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );

    expect(document.body.style.overflow).toBe("hidden");

    const backdrop = screen.getByTestId("buy-reality-check-backdrop");
    expect(backdrop.className).toContain("fixed");
    expect(backdrop.className).toContain("inset-0");
    expect(backdrop.className).toContain("bg-black/55");
    expect(backdrop.className).toContain("dark:bg-black/70");
    expect(backdrop.className).not.toMatch(BACKDROP_BLUR_RE);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("buy-reality-check-close-btn"));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(3);

    rerender(
      <BuyRealityCheckModal
        open={false}
        onClose={onClose}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );
    expect(screen.queryByTestId("buy-reality-check-modal")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("11. enforces 390×844 mobile wrap safety, min-w-0 max-w-full, and al-print-hide print:hidden across interactive modal controls", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={35}
      />,
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal.className).toContain("min-w-0");
    expect(modal.className).toContain("w-[calc(100vw-24px)]");
    expect(modal.className).toContain("max-w-[calc(100vw-24px)]");
    expect(modal.className).toContain("max-w-[calc(100vw-1.5rem)]");
    expect(modal.className).toContain("sm:max-w-2xl");

    for (const id of [
      "buy-check-verdict",
      "buy-check-pullback-strip",
      "buy-check-limit-presets",
      "buy-check-criteria",
      "buy-check-criteria-toolbar",
      "buy-check-footer-actions",
      "buy-check-utility-actions",
    ]) {
      const el = screen.getByTestId(id);
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    for (const id of [
      "buy-check-privacy-btn",
      "buy-check-pin-btn",
      "buy-reality-check-close-btn",
      "buy-check-limit-presets",
      "buy-check-flags-only-btn",
      "buy-check-arm-trap-btn",
      "buy-check-log-plan-btn",
      "buy-check-share-card-btn",
      "buy-check-save-note-btn",
      "buy-check-copy-btn",
      "buy-check-ask-flags-btn",
    ]) {
      const el = screen.getByTestId(id);
      expect(el.className).toContain("al-print-hide");
      expect(el.className).toContain("print:hidden");
    }
  });

  it("12. passes full 9-layer DOM hygiene audit and enforces 0 nested interactive controls across US & HKEX BuyRealityCheckModal states", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 340,
      currency: "HKD",
    });
    setPortfolioIdleCash({ idleCashHkd: 15_000 });

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={10}
      />,
    );

    // Exercise Custom limit, Hide $, Pin, Arm Alert & Log Plan so all interactive states render
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
    fireEvent.change(screen.getByTestId("buy-check-custom-limit-input"), {
      target: { value: "340.13" },
    });
    fireEvent.click(screen.getByTestId("buy-check-privacy-btn"));
    fireEvent.click(screen.getByTestId("buy-check-pin-btn"));
    fireEvent.click(screen.getByTestId("buy-check-arm-trap-btn"));
    fireEvent.click(screen.getByTestId("buy-check-log-plan-btn"));

    const modal = screen.getByTestId("buy-reality-check-modal");
    assertDomSolidCraftClean(modal, { allowRawCheckmark: true });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Tests on GuidedDemoLauncher (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — GuidedDemoLauncher Behavioral RTL Verification (8 tests)", () => {
  it("13. launches HK/US Balanced (hk-commuter) demo in 1 click with solid emerald active border, 7 seeded stores, and 0700.HK vs NVDA compare link", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-active", "false");
    expect(
      screen.getByTestId("guided-demo-persona-hk-commuter"),
    ).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    expect(isGuidedDemoActive()).toBe(true);
    expect(getGuidedDemoPersona()).toBe("hk-commuter");
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");

    expect(launcher).toHaveAttribute("data-demo-active", "true");
    expect(launcher.className).toContain("border-emerald-400");
    expect(launcher.className).toContain("dark:border-emerald-700");

    expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
      "1299.HK",
    ]);
    expect(readTradeJournal()).toHaveLength(4);
    expect(computeDisciplineStreak(getDisciplineHistory()).currentStreakDays).toBe(
      5,
    );

    const compareLink = screen.getByTestId("guided-demo-compare-link");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
    expect(compareLink.className).toContain("tabular-nums");
  });

  it("14. launches US Swing (us-growth) & HKEX Income (dividend-income) presets in 1 click and supports seamless 3-way active hot-swap", () => {
    render(<GuidedDemoLauncher variant="banner" />);

    // Select & launch US Swing preset
    fireEvent.click(screen.getByTestId("guided-demo-persona-us-growth"));
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (US Swing)",
    );
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    expect(getGuidedDemoPersona()).toBe("us-growth");
    expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
      "NVDA",
      "MSFT",
      "LLY",
      "AMD",
    ]);
    expect(readPersonalRiskProfile().preferredBroker).toBe("IBKR");
    expect(screen.getByTestId("guided-demo-compare-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=MSFT",
    );

    // Clicking active persona is a strict no-op
    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    // Hot-swap to HKEX Income (dividend-income)
    fireEvent.click(screen.getByTestId("guided-demo-switch-dividend-income"));
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
    expect(getGuidedDemoPersona()).toBe("dividend-income");
    expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
      "0700.HK",
    ]);
    expect(screen.getByTestId("guided-demo-compare-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=0005.HK&compare=1299.HK",
    );
  });

  it("15. displays active demo indicator & jump links and exits cleanly on Reset Demo back to empty stores and default persona", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    fireEvent.click(screen.getByTestId("guided-demo-persona-dividend-income"));
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(within(launcher).getByTestId("guided-demo-status-dot")).toBeInTheDocument();
    expect(within(launcher).getByTestId("guided-demo-active-persona")).toHaveTextContent(
      "HKEX Dividend Builder",
    );
    expect(
      within(launcher).getByRole("link", { name: /Portfolio Co-Pilot/i }),
    ).toHaveAttribute("href", "/portfolio");
    expect(
      within(launcher).getByRole("link", { name: /Discipline & Autopsy/i }),
    ).toHaveAttribute("href", "/profile");
    expect(
      within(launcher).getByRole("link", { name: /Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0005.HK");

    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(screen.getByTestId("reset-guided-demo-btn"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(isGuidedDemoActive()).toBe(false);
    expect(getPortfolioState().holdings).toHaveLength(0);
    expect(readTradeJournal()).toHaveLength(0);
    expect(
      screen.queryByTestId("guided-demo-active-persona-switcher"),
    ).toBeNull();
    expect(
      screen.getByTestId(`guided-demo-persona-${DEFAULT_GUIDED_DEMO_PERSONA}`),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (HK/US)",
    );
  });

  it("16. suppresses auto-seeding when user already has real workspace data and restores pre-existing real notes & desk weights after Reset Demo", () => {
    // Seed pre-existing real user workspace data before mounting GuidedDemoLauncher
    upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 30,
      avgCost: 210,
      currency: "USD",
    });
    addTradeJournalEntry({
      ticker: "AAPL",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 210,
      stopPrice: 198,
      targetPrice: 240,
      plannedRr: 2.5,
      shares: 30,
      lots: null,
      lotSize: null,
      notional: 6_300,
      riskAmount: 360,
      riskPct: 1.0,
      note: "Real user AAPL swing plan",
      status: "open",
    });
    saveTickerNote("AAPL", "Real pre-existing AAPL thesis note");
    const realWeights = {
      preset: "risk_first" as const,
      supply_chain: 1.0,
      momentum: 1.0,
      value: 1.0,
      risk: 2.0,
    };
    window.localStorage.setItem(
      DESK_WEIGHTS_STORAGE_KEY,
      JSON.stringify(realWeights),
    );

    render(<GuidedDemoLauncher variant="inline" />);

    // Mounting launcher NEVER auto-seeds or overwrites real workspace data
    expect(isGuidedDemoActive()).toBe(false);
    expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual(["AAPL"]);
    expect(readTradeJournal().map((t) => t.ticker)).toEqual(["AAPL"]);
    expect(readTickerNotes().AAPL?.note).toBe(
      "Real pre-existing AAPL thesis note",
    );
    expect(readStoredDeskWeights()).toEqual(realWeights);

    // Explicit launch -> hot-swap -> Reset Demo preserves & restores real notes and desk weights cleanly
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
    fireEvent.click(screen.getByTestId("reset-guided-demo-btn"));

    expect(readTickerNotes().AAPL?.note).toBe(
      "Real pre-existing AAPL thesis note",
    );
    expect(readStoredDeskWeights()).toEqual(realWeights);
    expect(
      window.localStorage.getItem(GUIDED_DEMO_PRE_NOTES_BACKUP_KEY),
    ).toBeNull();
    expect(
      window.localStorage.getItem(GUIDED_DEMO_PRE_DESK_WEIGHTS_BACKUP_KEY),
    ).toBeNull();
  });

  it("17. renders solid brushed-gold medallion, brushed-gold active persona/compare pills, and crisp solid gold focus rings", () => {
    render(<GuidedDemoLauncher variant="banner" />);

    const medallion = screen.getByTestId("guided-demo-icon-medallion");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(medallion.className).toContain(token);
    }
    expect(medallion.querySelectorAll("svg")).toHaveLength(1);

    const loadBtn = screen.getByTestId("load-guided-demo-btn");
    const defaultPill = screen.getByTestId("guided-demo-persona-hk-commuter");
    expect(loadBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(loadBtn.className).not.toContain("/55");
    expect(defaultPill.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(defaultPill.className).not.toContain("/55");

    fireEvent.click(loadBtn);

    const activeBadge = screen.getByTestId("guided-demo-active-persona");
    const compareLink = screen.getByTestId("guided-demo-compare-link");
    const resetBtn = screen.getByTestId("reset-guided-demo-btn");
    const activeSwitch = screen.getByTestId("guided-demo-switch-hk-commuter");

    for (const el of [activeBadge, compareLink, activeSwitch]) {
      for (const token of GOLD_ACTIVE_TOKENS) {
        expect(el.className).toContain(token);
      }
    }
    for (const el of [compareLink, resetBtn, activeSwitch]) {
      expect(el.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(el.className).not.toContain("/55");
    }
  });

  it("18. enforces al-print-hide print:hidden across root launcher and all interactive controls in inline and banner variants", () => {
    for (const variant of ["inline", "banner"] as const) {
      cleanup();
      resetGuidedDemoWorkspace();
      render(<GuidedDemoLauncher variant={variant} />);

      const launcher = screen.getByTestId("guided-demo-launcher");
      expect(launcher.className).toContain("al-print-hide");
      expect(launcher.className).toContain("print:hidden");

      const loadBtn = screen.getByTestId("load-guided-demo-btn");
      expect(loadBtn.className).toContain("al-print-hide");
      expect(loadBtn.className).toContain("print:hidden");

      for (const persona of GUIDED_DEMO_PERSONAS) {
        const pill = screen.getByTestId(`guided-demo-persona-${persona.id}`);
        expect(pill.className).toContain("al-print-hide");
        expect(pill.className).toContain("print:hidden");
      }

      fireEvent.click(loadBtn);

      const links = within(launcher).getAllByRole("link");
      expect(links).toHaveLength(4);
      for (const link of links) {
        expect(link.className).toContain("al-print-hide");
        expect(link.className).toContain("print:hidden");
      }

      const resetBtn = screen.getByTestId("reset-guided-demo-btn");
      expect(resetBtn.className).toContain("al-print-hide");
      expect(resetBtn.className).toContain("print:hidden");

      for (const persona of GUIDED_DEMO_PERSONAS) {
        const switchBtn = screen.getByTestId(`guided-demo-switch-${persona.id}`);
        expect(switchBtn.className).toContain("al-print-hide");
        expect(switchBtn.className).toContain("print:hidden");
      }
    }
  });

  it("19. enforces 390×844 mobile wrap safety (min-w-0 max-w-full flex-wrap break-words tabular-nums) across inactive and active layouts", () => {
    for (const variant of ["inline", "banner"] as const) {
      cleanup();
      resetGuidedDemoWorkspace();
      render(<GuidedDemoLauncher variant={variant} />);

      const launcher = screen.getByTestId("guided-demo-launcher");
      const personaBar = screen.getByTestId("guided-demo-persona-bar");
      const preview = screen.getByTestId("guided-demo-selected-preview");
      const loadBtn = screen.getByTestId("load-guided-demo-btn");

      for (const el of [launcher, personaBar, preview, loadBtn]) {
        expect(el.className).toContain("min-w-0");
        expect(el.className).toContain("max-w-full");
      }
      expect(personaBar.className).toContain("flex-wrap");
      expect(preview.className).toContain("break-words");
      expect(preview.className).toContain("tabular-nums");

      fireEvent.click(loadBtn);

      const activeSubtitle = screen.getByTestId("guided-demo-active-subtitle");
      const switcher = screen.getByTestId("guided-demo-active-persona-switcher");
      const compareLink = screen.getByTestId("guided-demo-compare-link");
      const resetBtn = screen.getByTestId("reset-guided-demo-btn");

      for (const el of [activeSubtitle, switcher, compareLink, resetBtn]) {
        expect(el.className).toContain("min-w-0");
        expect(el.className).toContain("max-w-full");
      }
      expect(activeSubtitle.className).toContain("break-words");
      expect(activeSubtitle.className).toContain("tabular-nums");
      expect(compareLink.className).toContain("tabular-nums");
      expect(switcher.className).toContain("flex-wrap");
    }
  });

  it("20. passes full 9-layer DOM hygiene audit with 0 translucent washes, 0 border/ring alpha modifiers, 0 raw checkmarks, and 0 nested interactives", () => {
    const { container, rerender } = render(
      <GuidedDemoLauncher variant="inline" />,
    );
    assertDomSolidCraftClean(container);

    rerender(<GuidedDemoLauncher variant="banner" />);
    assertDomSolidCraftClean(container);

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    assertDomSolidCraftClean(container);

    for (const persona of GUIDED_DEMO_PERSONAS) {
      fireEvent.click(screen.getByTestId(`guided-demo-switch-${persona.id}`));
      assertDomSolidCraftClean(container);
    }

    fireEvent.click(screen.getByTestId("reset-guided-demo-btn"));
    assertDomSolidCraftClean(container);
  });
});
