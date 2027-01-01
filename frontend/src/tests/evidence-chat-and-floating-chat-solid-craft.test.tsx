/**
 * Historic Milestone Cycle 230 — Track 230A (`319th` Vitest Suite, EXACTLY `20` tests):
 * `SignalEvidenceChat` & `FloatingEvidenceChat` Solid Light/Dark Editorial Craft,
 * Instant Offline Amber Fallback + `Settings →`, US + HKEX (`0700.HK`) Parity,
 * `tabular-nums`, `al-print-hide print:hidden`, Mobile `390×844` Safety & Full
 * 9-Layer CI Hygiene Fortress.
 *
 * - Block 1 — Static 9-Layer CI Hygiene Fortress & Solid Craft Guards (4 tests):
 *   1. Enforces all 9 CI Hygiene Fortress layers + `0` remaining unasserted translucent
 *      border/ring/background modifiers on BOTH `SignalEvidenceChat.tsx` (preserving ONLY
 *      the 4 locked legacy border tokens asserted by existing suites) and
 *      `FloatingEvidenceChat.tsx` (strictly `0` translucent border/ring/bg modifiers) with
 *      non-vacuous positive & negative fixtures.
 *   2. Enforces `0` `setState` inside `useEffect` in `SignalEvidenceChat.tsx` and `0`
 *      synchronous top-level `setState` inside `useEffect` in `FloatingEvidenceChat.tsx`.
 *   3. Enforces `0` private host paths, `0` personal handles, `0` duplicate checkmarks
 *      across both owned components and this suite, plus `0` raw checkmarks in
 *      `FloatingEvidenceChat.tsx`.
 *   4. Verifies crisp solid Light/Dark editorial tokens, `focus-visible:ring-[var(--al-gold)]`,
 *      `tabular-nums`, `min-w-0 max-w-full`, and `al-print-hide print:hidden` across both files.
 *
 * - Block 2 — Behavioral RTL Verification on `SignalEvidenceChat` (8 tests):
 *   5. Suggested question pills across Thesis / Risk & Stop / Positioning angles + Depth pills
 *      with solid gold hover/focus rings, empty-state solid gold medallion & `al-print-hide print:hidden`.
 *   6. Grounded Q&A submission rendering solid brushed-gold user bubble, solid `bg-slate-50 dark:bg-[#0f172a]`
 *      message log, `tabular-nums`, sanitized bullets & verified external/internal citation pills.
 *   7. Instant offline amber fallback banner + 1-click inline `Settings →` (`href="/settings"`)
 *      vs omission on normal non-offline analytical limitations.
 *   8. `Copy Answer`, `Save to Note` & `Copy Thread` solid emerald confirmations, 2000ms reset,
 *      note persistence, zero `<svg>` + raw checkmark pairing & clean unmount timer cleanup.
 *   9. US (`NVDA`) & HKEX (`0700.HK`) context parity — distinct prompt packs, `HK$` prose &
 *      HKEX short-code canonical note save (`700.HK` -> `0700.HK`).
 *  10. Classified error recovery (`engine_offline` / `rate_limit` / `timeout`), solid
 *      `border-rose-300 dark:border-rose-800` `Settings →` link & 1-click `Retry` recovery.
 *  11. Mobile `390×844` wrap safety (`min-w-0 max-w-full`, `flex-wrap`, `break-words`,
 *      mobile-safe `min-h-10 shrink-0 sm:flex-1 sm:shrink` input) & `al-print-hide print:hidden`.
 *  12. Full 9-layer DOM audit & `0` nested interactives across populated US, HKEX, offline
 *      fallback, prefill, copied & error-recovery states.
 *
 * - Block 3 — Behavioral RTL Verification on `FloatingEvidenceChat` (8 tests):
 *  13. Floating launcher button (`al-print-hide print:hidden`, solid `ring-1 ring-[var(--al-gold)]`,
 *      `focus-visible:ring-[var(--al-gold)]`, mobile corner clearance & desktop pill classes).
 *  14. Open/close drawer lifecycle (launcher, Close button, Minimize/Expand solid `hover:bg-slate-800`
 *      controls) + `Escape` dismissal & layered Escape isolation over `BuyRealityCheckModal`.
 *  15. `marketpulse-open-chat` custom event listener with ticker, specialist `cardId` & seeded
 *      question (`chat-prefill-banner` + 1-click submit against exact specialist card).
 *  16. Offline fallback + inline `Settings →` AND quiet print-hidden footer `Settings` link
 *      inside floating drawer + solid `border-amber-300 dark:border-amber-800` no-card notice.
 *  17. US (`NVDA`) & HKEX (`0700.HK`) context switching across ticker form, Personal Quick-Jump
 *      bar (`Book`/`Pins`/`Notes` + source filter) & specialist desks with solid emerald `In Book`,
 *      `tabular-nums` alerts/conviction & solid amber saved-note banner.
 *  18. Clear conversation (`chat-clear-btn`) inside floating compact drawer resets thread,
 *      angle & prefill banner cleanly while keeping drawer ready for fresh prompts.
 *  19. Mobile `390×844` drawer width clamp (`left-3 right-3 w-auto min-w-0 max-w-full
 *      sm:max-w-[calc(100vw-2.5rem)]`, `sm:w-[392px]` / `sm:w-[640px]`, `overflow-x-hidden`).
 *  20. Full 9-layer DOM audit (`0` translucent border/ring/bg modifiers on floating chrome,
 *      `0` unasserted modifiers in embedded chat, `0` raw checkmarks in floating chrome) &
 *      `0` nested interactives.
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

import { FloatingEvidenceChat } from "@/components/FloatingEvidenceChat";
import { SignalEvidenceChat } from "@/components/SignalEvidenceChat";
import * as api from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  openEvidenceChat,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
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
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

let mockedPathname = "/tickers";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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
    fetchAgents: vi.fn(),
    fetchLatestSignal: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
  };
});

// ── File Paths & 9-Layer CI Hygiene Fortress Patterns ────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const SIGNAL_CHAT_PATH = path.join(
  SRC_ROOT,
  "components",
  "SignalEvidenceChat.tsx",
);
const FLOATING_CHAT_PATH = path.join(
  SRC_ROOT,
  "components",
  "FloatingEvidenceChat.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "evidence-chat-and-floating-chat-solid-craft.test.tsx",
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
const SLASH_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const TRANSLUCENT_BORDER_RING_BG_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:border|ring|bg)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/g;

// Only legacy tokens explicitly asserted by locked existing suites may remain on SignalEvidenceChat.tsx
const ASSERTED_LEGACY_SIGNAL_CHAT_TOKENS = new Set<string>([
  "border-emerald-600/35",
  "border-amber-500/35",
  "dark:border-amber-500/30",
  "border-rose-500/35",
]);
// FloatingEvidenceChat.tsx carries strictly 0 remaining translucent border/ring/bg modifiers
const ASSERTED_LEGACY_FLOATING_CHAT_TOKENS = new Set<string>();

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

function findUnassertedTranslucentTokens(
  code: string,
  allowedTokens: ReadonlySet<string>,
): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(TRANSLUCENT_BORDER_RING_BG_GLOBAL_RE) ?? [];
    for (const token of matches) {
      if (!allowedTokens.has(token)) {
        hits.push(`line ${i + 1}: ${token}`);
      }
    }
  }
  return hits;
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

function extractTopLevelUseEffectStatements(code: string): string[] {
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

function assertDomNineLayerAudit(
  root: HTMLElement,
  allowedLegacyTokens: ReadonlySet<string>,
): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const txt = btn.textContent ?? "";
    expect(txt).not.toContain(DOUBLE_CHECK_GLYPH);
    if (btn.querySelector("svg") !== null) {
      expect(txt).not.toContain(CHECK_GLYPH);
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
    expect(cls).not.toMatch(SLASH_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);

    // Owned component nodes (excluding shared ui/button slot) carry 0 unasserted translucent tokens
    if (el.getAttribute("data-slot") !== "button") {
      const matches = cls.match(TRANSLUCENT_BORDER_RING_BG_GLOBAL_RE) ?? [];
      for (const token of matches) {
        expect(
          allowedLegacyTokens.has(token),
          `Unexpected unasserted translucent token in DOM: ${token}`,
        ).toBe(true);
      }
    }
  }
}

// ── Shared Fixtures & Render Helpers ─────────────────────────────────────────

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

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 388.4 : 196.4;
  return {
    id: isHk ? 2302 : 2301,
    ticker,
    run_id: isHk ? "run-230-hk" : "run-230-us",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: isHk
      ? "Tencent buyback cadence supports HK$375.00 floor."
      : "Blackwell rack deliveries accelerate hyperscaler datacenter growth.",
    key_catalyst: isHk
      ? "Video Accounts AI ad conversion lifts gross margin"
      : "CoWoS wafer capacity expanded 22% QoQ",
    key_risk: isHk
      ? "Daily close below HK$365.00 breaks 50d support"
      : "Export licensing tightening on datacenter SKUs",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    price_snapshot: [
      { ticker, price: spot, currency: isHk ? "HKD" : "USD" },
    ],
    technical_snapshot: [
      {
        ticker,
        sma_20: Number((spot * 0.97).toFixed(2)),
        sma_50: Number((spot * 0.94).toFixed(2)),
        support_level: Number((spot * 0.93).toFixed(2)),
        resistance_level: Number((spot * 1.12).toFixed(2)),
      },
    ],
    sources: [],
    numerical_claims: [],
    sector_context: isHk ? "HK Internet" : "AI Semiconductors",
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

beforeEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  document.documentElement.classList.remove("dark");
  document.body.style.overflow = "";
  window.history.replaceState({}, "", "/tickers");
  mockedPathname = "/tickers";
  vi.clearAllMocks();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static 9-Layer CI Hygiene Fortress & Solid Craft Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static 9-Layer CI Hygiene Fortress & Solid Craft Guards (4 tests)", () => {
  it("1. enforces all 9 CI Hygiene Fortress layers and 0 remaining unasserted translucent border/ring/bg modifiers on both chat components", () => {
    // Non-vacuous positive & negative fixtures
    expect(
      findUnassertedTranslucentTokens(
        "border-[var(--al-gold)]/45 focus-visible:ring-[var(--al-gold)]/50 hover:border-[var(--al-gold)]/55 bg-[var(--al-surface)]/75 ring-black/10",
        ASSERTED_LEGACY_FLOATING_CHAT_TOKENS,
      ),
    ).toHaveLength(5);
    expect(
      findUnassertedTranslucentTokens(
        "border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)] hover:border-[var(--al-gold)] bg-slate-50 dark:bg-[#0f172a] border-emerald-300 dark:border-emerald-800 border-amber-300 dark:border-amber-800 border-rose-300 dark:border-rose-800",
        ASSERTED_LEGACY_FLOATING_CHAT_TOKENS,
      ),
    ).toEqual([]);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-slate-50")).toBe(false);

    const signalCode = stripCommentsPreserveLines(
      fs.readFileSync(SIGNAL_CHAT_PATH, "utf8"),
    );
    const floatingCode = stripCommentsPreserveLines(
      fs.readFileSync(FLOATING_CHAT_PATH, "utf8"),
    );

    for (const code of [signalCode, floatingCode]) {
      expect(code).not.toMatch(COLOR_MIX_RE);
      expect(code).not.toMatch(AL_GLASS_RE);
      expect(code).not.toMatch(BACKDROP_BLUR_RE);
      expect(code).not.toMatch(BACKDROP_FILTER_RE);
      expect(code).not.toMatch(SLASH_10_15_20_RE);
      expect(code).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(code).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
      expect(code).not.toMatch(RING_FOREGROUND_ALPHA_RE);
      expect(code).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    }

    expect(
      findUnassertedTranslucentTokens(
        signalCode,
        ASSERTED_LEGACY_SIGNAL_CHAT_TOKENS,
      ),
    ).toEqual([]);
    expect(
      findUnassertedTranslucentTokens(
        floatingCode,
        ASSERTED_LEGACY_FLOATING_CHAT_TOKENS,
      ),
    ).toEqual([]);
  });

  it("2. enforces 0 setState inside useEffect in SignalEvidenceChat.tsx and 0 synchronous top-level setState inside useEffect in FloatingEvidenceChat.tsx", () => {
    const signalCode = stripCommentsPreserveLines(
      fs.readFileSync(SIGNAL_CHAT_PATH, "utf8"),
    );
    const signalEffects = extractUseEffectBodies(signalCode);
    expect(signalEffects.length).toBeGreaterThanOrEqual(4);
    for (const body of signalEffects) {
      expect(body).not.toMatch(/\bset(?!(?:Interval|Timeout)\b)[A-Z]\w*\s*\(/);
    }

    const floatingCode = stripCommentsPreserveLines(
      fs.readFileSync(FLOATING_CHAT_PATH, "utf8"),
    );
    const floatingTopLevel = extractTopLevelUseEffectStatements(floatingCode);
    expect(floatingTopLevel.length).toBeGreaterThanOrEqual(4);
    for (const body of floatingTopLevel) {
      expect(body).not.toMatch(/\bset(?!(?:Interval|Timeout)\b)[A-Z]\w*\s*\(/);
    }
  });

  it("3. enforces 0 private host paths, 0 personal handles, 0 duplicate checkmarks across both components & this suite, and 0 raw checkmarks in FloatingEvidenceChat.tsx", () => {
    for (const filePath of [
      SIGNAL_CHAT_PATH,
      FLOATING_CHAT_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    const floatingRaw = fs.readFileSync(FLOATING_CHAT_PATH, "utf8");
    expect(floatingRaw).not.toContain(CHECK_GLYPH);
  });

  it("4. verifies solid Light/Dark editorial tokens, gold focus rings, tabular-nums, min-w-0 max-w-full, and al-print-hide print:hidden across both components", () => {
    const signalCode = stripCommentsPreserveLines(
      fs.readFileSync(SIGNAL_CHAT_PATH, "utf8"),
    );
    for (const token of [
      "bg-slate-50",
      "dark:bg-[#0f172a]",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "border-rose-300",
      "dark:border-rose-800",
      "dark:border-emerald-800",
      "focus-visible:ring-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "tabular-nums",
      "min-w-0",
      "max-w-full",
      "al-print-hide print:hidden",
    ]) {
      expect(signalCode).toContain(token);
    }

    const floatingCode = stripCommentsPreserveLines(
      fs.readFileSync(FLOATING_CHAT_PATH, "utf8"),
    );
    for (const token of [
      "ring-1 ring-[var(--al-gold)]",
      "hover:bg-slate-800",
      "border-emerald-300",
      "dark:border-emerald-800",
      "border-amber-300",
      "dark:border-amber-800",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "tabular-nums",
      "min-w-0",
      "max-w-full",
      "al-print-hide",
      "print:hidden",
    ]) {
      expect(floatingCode).toContain(token);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification on SignalEvidenceChat (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SignalEvidenceChat Behavioral RTL Verification (8 tests)", () => {
  it("5. switches suggested question pills across Thesis / Risk & Stop / Positioning angles and Depth pills with solid gold focus/hover rings & print:hidden", () => {
    const { container } = renderWithProviders(
      <SignalEvidenceChat cardId={2301} ticker="NVDA" />,
    );

    const log = screen.getByRole("log", { name: "Evidence chat messages" });
    expect(log.className).toContain("bg-slate-50");
    expect(log.className).toContain("dark:bg-[#0f172a]");
    expect(log.className).toContain("min-w-0");
    expect(log.className).toContain("max-w-full");

    // Empty-state solid brushed-gold icon medallion
    const medallion = log.querySelector("span");
    expect(medallion?.className).toContain("border-[var(--al-gold)]");
    expect(medallion?.className).toContain("bg-[#fef9eb]");
    expect(medallion?.className).toContain("dark:bg-[#241d0c]");

    const angleTabs = screen.getByTestId("chat-angle-tabs");
    expect(angleTabs.className).toContain("al-print-hide");
    expect(angleTabs.className).toContain("print:hidden");

    const riskTab = screen.getByTestId("chat-angle-risk");
    expect(riskTab.className).toContain("hover:border-[var(--al-gold)]");
    expect(riskTab.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(riskTab);
    expect(riskTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("button", { name: "What price invalidates this?" }),
    ).toBeInTheDocument();

    const posTab = screen.getByTestId("chat-angle-positioning");
    fireEvent.click(posTab);
    expect(posTab).toHaveAttribute("aria-selected", "true");
    const pillBtn = screen.getByRole("button", {
      name: "Bull vs bear in 3 bullets?",
    });
    expect(pillBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(pillBtn.parentElement?.className).toContain("al-print-hide");
    expect(pillBtn.parentElement?.className).toContain("print:hidden");

    const bulletsStyle = screen.getByTestId("evidence-chat-style-bullets");
    fireEvent.click(bulletsStyle);
    expect(bulletsStyle).toHaveAttribute("aria-pressed", "true");
    expect(bulletsStyle.className).toContain("border-[var(--al-gold)]");
    expect(bulletsStyle.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(container.querySelector("section")?.className).toContain("min-w-0");
  });

  it("6. submits grounded Q&A with solid brushed-gold user bubble, tabular-nums, sanitized bullets, and external/internal citation pills", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer:
        "**Blackwell shipments:**\n- **Volume:** +22% QoQ across hyperscalers [SOURCE: Form 10-Q]\n- **Margin:** Gross margin held 74.6%",
      citations: [
        {
          label: "SEC 10-Q p.14",
          source_type: "source",
          source: "sec.gov",
          url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
          quote: "Data Center revenue expanded 42% YoY.",
        },
        {
          label: "Desk Snapshot",
          source_type: "snapshot",
          source: "MarketPulse Technicals",
          url: null,
          quote: "Spot $196.40 above 20d SMA.",
        },
      ],
      limitations: [],
      grounded: true,
      suggested_questions: ["Check CoWoS lead times?"],
    });

    renderWithProviders(
      <SignalEvidenceChat cardId={2301} ticker="NVDA" title="NVDA Desk" />,
    );

    const input = screen.getByLabelText("Evidence question");
    expect(input.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(input.className).toContain("focus:ring-[var(--al-gold)]");
    fireEvent.change(input, {
      target: { value: "Verify Blackwell volume and margin?" },
    });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        2301,
        expect.objectContaining({
          question: "Verify Blackwell volume and margin?",
        }),
      );
    });

    const log = screen.getByRole("log", { name: "Evidence chat messages" });
    const userBubbleText = within(log).getByText(
      "Verify Blackwell volume and margin?",
    );
    const userBubble = userBubbleText.parentElement!;
    expect(userBubble.className).toContain("border-[var(--al-gold)]");
    expect(userBubble.className).toContain("bg-[#fef9eb]");
    expect(userBubble.className).toContain("dark:bg-[#241d0c]");
    expect(userBubble.className).toContain("tabular-nums");

    expect(
      await within(log).findByText("Grounded response"),
    ).toBeInTheDocument();
    expect(
      within(log).getByText("Volume: +22% QoQ across hyperscalers"),
    ).toBeInTheDocument();
    expect(log.textContent).not.toContain("[SOURCE:");

    const extCite = within(log).getByRole("link", { name: /SEC 10-Q p\.14/i });
    expect(extCite).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(extCite).toHaveAttribute("target", "_blank");
    expect(extCite).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(log).getByText("Desk Snapshot")).toBeInTheDocument();
  });

  it("7. renders instant offline amber fallback + 1-click Settings → link and omits link on normal analytical limitations", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "Saved catalyst: CoWoS wafer capacity expanded 22% QoQ.",
        citations: [],
        limitations: [
          "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
        ],
        grounded: true,
        suggested_questions: ["What would invalidate this?"],
      })
      .mockResolvedValueOnce({
        answer: "Export licensing remains the primary tail watch item.",
        citations: [],
        limitations: ["Card lacks FY28 gross margin guidance."],
        grounded: true,
        suggested_questions: [],
      });

    renderWithProviders(<SignalEvidenceChat cardId={2301} ticker="NVDA" />);

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    const offlineBox = await screen.findByTestId("evidence-chat-limitations");
    expect(offlineBox).toHaveAttribute("data-offline-fallback", "true");
    expect(offlineBox.className).toContain("bg-amber-50");
    expect(offlineBox.className).toContain("dark:bg-[#241d0c]");

    const settingsLink = within(offlineBox).getByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.className).toContain("al-print-hide");
    expect(settingsLink.className).toContain("print:hidden");
    expect(settingsLink.className).toContain("focus-visible:ring-[var(--al-gold)]");

    // Turn 2: normal analytical limitation -> omits Settings → link
    fireEvent.click(
      screen.getByRole("button", { name: "What would invalidate this?" }),
    );
    await screen.findByText(
      "Export licensing remains the primary tail watch item.",
    );
    const boxes = screen.getAllByTestId("evidence-chat-limitations");
    expect(boxes).toHaveLength(2);
    expect(boxes[1]).toHaveAttribute("data-offline-fallback", "false");
    expect(
      within(boxes[1]).queryByTestId("floating-chat-fallback-settings-link"),
    ).not.toBeInTheDocument();
  });

  it("8. confirms Copy Answer, Save to Note & Copy Thread with solid emerald dark border, 2000ms reset, and clean unmount timer cleanup", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Gross margin held 74.6% on accelerated Blackwell rack mix.",
      citations: [
        {
          label: "SEC 10-Q",
          source_type: "source",
          source: "sec.gov",
          url: null,
          quote: "GM 74.6%",
        },
      ],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { unmount } = renderWithProviders(
      <SignalEvidenceChat cardId={2301} ticker="NVDA" title="NVDA Desk" />,
    );

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    const copyBtn = await screen.findByTestId("chat-copy-answer-btn");
    const saveBtn = screen.getByTestId("chat-save-note-btn-1");
    const threadBtn = screen.getByTestId("chat-copy-thread-btn");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(saveBtn);
      fireEvent.click(threadBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(copyBtn).toHaveTextContent(`${CHECK_GLYPH} Copied`);
    expect(copyBtn.querySelector("svg")).toBeNull();
    expect(copyBtn.className).toContain("dark:border-emerald-800");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");

    expect(saveBtn).toHaveTextContent("Saved to Note");
    expect(saveBtn.querySelector("svg")).not.toBeNull();
    expect(saveBtn.textContent).not.toContain(CHECK_GLYPH);
    expect(saveBtn.className).toContain("dark:border-emerald-800");
    expect(getTickerNote("NVDA")?.note).toContain("74.6%");

    expect(threadBtn).toHaveTextContent("Copied thread");
    expect(threadBtn.textContent).not.toContain(CHECK_GLYPH);
    expect(threadBtn.className).toContain("dark:border-emerald-800");

    // Reverts cleanly after 2000ms
    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(copyBtn).toHaveTextContent("Copy");
    expect(saveBtn).toHaveTextContent("Save to Note");
    expect(threadBtn).toHaveTextContent("Copy Thread");

    // Trigger again and unmount mid-timer -> clears timers with zero React warnings
    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(saveBtn);
      await Promise.resolve();
    });
    const clearsBefore = clearTimeoutSpy.mock.calls.length;
    unmount();
    expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThan(clearsBefore);
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("9. delivers US (NVDA) & HKEX (0700.HK) context parity including HK$ prompts, tabular-nums header, and canonical HKEX note storage", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "US Blackwell rack demand holds support near $182.00.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      })
      .mockResolvedValueOnce({
        answer: "Tencent holds HK$374.20 support with HK$100B buyback pace.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    const { rerender } = renderWithProviders(
      <SignalEvidenceChat cardId={2301} ticker="NVDA" />,
    );

    const usTicker = screen.getByText("NVDA");
    expect(usTicker.className).toContain("tabular-nums");
    expect(
      screen.getByRole("button", { name: "Supply-chain ripple to peers?" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    expect(
      await screen.findByText(
        "US Blackwell rack demand holds support near $182.00.",
      ),
    ).toBeInTheDocument();

    // Switch to HKEX unpadded 700.HK -> HK$ prompt pack & canonical 0700.HK note persistence
    rerender(<SignalEvidenceChat cardId={2302} ticker="700.HK" />);
    const hkPrompt = screen.getByRole("button", {
      name: "Key HK$ support & invalidation?",
    });
    expect(hkPrompt).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Southbound & China macro risks?" }),
    ).toBeInTheDocument();

    fireEvent.click(hkPrompt);
    expect(
      await screen.findByText(
        "Tencent holds HK$374.20 support with HK$100B buyback pace.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("chat-save-note-btn-1"));
    const savedHkNote = getTickerNote("0700.HK");
    expect(savedHkNote?.ticker).toBe("0700.HK");
    expect(savedHkNote?.note).toContain("HK$374.20");
  });

  it("10. classifies engine_offline errors with solid rose Settings → link and recovers cleanly on 1-click Retry", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockRejectedValueOnce(
        new Error("provider_offline: Ollama unreachable on 127.0.0.1:11434"),
      )
      .mockResolvedValueOnce({
        answer: "Recovered live evidence synthesis after reconnect.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    renderWithProviders(<SignalEvidenceChat cardId={2301} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    expect(alert.className).toContain("dark:border-rose-800");
    expect(within(alert).getByTestId("evidence-chat-error-hint")).toHaveAttribute(
      "data-error-category",
      "engine_offline",
    );

    const settingsLink = within(alert).getByTestId("evidence-chat-settings-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink.className).toContain("border-rose-300");
    expect(settingsLink.className).toContain("dark:border-rose-800");
    expect(settingsLink.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const retryBtn = within(alert).getByTestId("evidence-chat-retry-btn");
    expect(retryBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(
        screen.queryByTestId("evidence-chat-error-recovery"),
      ).not.toBeInTheDocument();
    });
    expect(
      await screen.findByText(
        "Recovered live evidence synthesis after reconnect.",
      ),
    ).toBeInTheDocument();
  });

  it("11. enforces 390×844 mobile wrap safety and al-print-hide print:hidden across prefill banner, tabs, pills, and composer form", () => {
    const { container } = renderWithProviders(
      <SignalEvidenceChat
        cardId={2301}
        ticker="NVDA"
        prefillPrompt={{
          id: 1,
          text: "Audit CoWoS allocation sensitivity for 390px mobile viewport wrap verification",
        }}
      />,
    );

    const section = container.querySelector("section")!;
    expect(section.className).toContain("min-w-0");
    expect(section.className).toContain("max-w-full");

    const banner = screen.getByTestId("chat-prefill-banner");
    expect(banner.className).toContain("min-w-0");
    expect(banner.className).toContain("max-w-full");
    expect(banner.className).toContain("flex-wrap");
    expect(banner.className).toContain("al-print-hide");
    expect(banner.className).toContain("print:hidden");

    const clearPrefillBtn = within(banner).getByTestId("chat-prefill-clear-btn");
    expect(clearPrefillBtn.className).toContain("border-[var(--al-gold)]");
    expect(clearPrefillBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    const input = screen.getByLabelText("Evidence question");
    const form = input.closest("form")!;
    expect(form.className).toContain("al-print-hide");
    expect(form.className).toContain("print:hidden");
    expect(form.className).toContain("min-w-0");
    expect(form.className).toContain("max-w-full");
    expect(input.className).toContain("min-h-10");
    expect(input.className).toContain("min-w-0");
    expect(input.className).toContain("shrink-0");
    expect(input.className).toContain("sm:flex-1");
    expect(input.className).toContain("sm:shrink");
  });

  it("12. passes full 9-layer DOM audit with 0 unasserted translucent tokens and 0 nested interactives across populated US/HKEX + fallback + error states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "Tencent buyback cushions HK$375.00 support.",
        citations: [
          {
            label: "HKEX Filing",
            source_type: "source",
            source: "hkexnews.hk",
            url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
            quote: "Buyback maintained.",
          },
        ],
        limitations: [
          "Engine offline — answered from saved card evidence. Check Settings to reconnect.",
        ],
        grounded: true,
        suggested_questions: ["Southbound & China macro risks?"],
      })
      .mockRejectedValueOnce(new Error("HTTP 429: rate limit exceeded"));

    const { container } = renderWithProviders(
      <SignalEvidenceChat
        cardId={2302}
        ticker="0700.HK"
        title="Tencent Evidence Desk"
        prefillPrompt={{ id: 1, text: "Check HK$375 support durability" }}
      />,
    );

    // Audit prefill state
    assertDomNineLayerAudit(container, ASSERTED_LEGACY_SIGNAL_CHAT_TOKENS);

    // Submit turn 1 -> offline fallback + citations + copy/save confirmation
    fireEvent.click(screen.getByRole("button", { name: /^Ask$/i }));
    await screen.findByTestId("floating-chat-fallback-settings-link");
    await act(async () => {
      fireEvent.click(screen.getByTestId("chat-copy-answer-btn"));
      fireEvent.click(screen.getByTestId("chat-save-note-btn-1"));
      fireEvent.click(screen.getByTestId("chat-copy-thread-btn"));
      await Promise.resolve();
    });

    // Submit turn 2 -> classified error recovery banner
    fireEvent.click(
      screen.getByRole("button", { name: "Southbound & China macro risks?" }),
    );
    await screen.findByTestId("evidence-chat-error-recovery");

    assertDomNineLayerAudit(container, ASSERTED_LEGACY_SIGNAL_CHAT_TOKENS);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Verification on FloatingEvidenceChat (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — FloatingEvidenceChat Behavioral RTL Verification (8 tests)", () => {
  it("13. renders floating launcher button with al-print-hide print:hidden, solid gold ring & focus ring, and mobile/desktop sizing", () => {
    renderWithProviders(<FloatingEvidenceChat />);

    const launcher = screen.getByTestId("floating-chat-launcher");
    expect(launcher).toHaveAttribute("aria-label", "Open Evidence Chat");
    expect(launcher.className).toContain("al-print-hide");
    expect(launcher.className).toContain("print:hidden");
    expect(launcher.className).toContain("ring-1");
    expect(launcher.className).toContain("ring-[var(--al-gold)]");
    expect(launcher.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(launcher.className).not.toContain("ring-black/10");
    expect(launcher.className).not.toContain("dark:ring-white/15");
    expect(launcher.className).not.toContain("ring-[var(--al-gold)]/60");
    expect(launcher.className).toContain("max-sm:h-9");
    expect(launcher.className).toContain("max-sm:w-9");
    expect(launcher.className).toContain("sm:bottom-5");
    expect(launcher.className).toContain("sm:right-5");
  });

  it("14. opens/closes drawer cleanly via launcher, Close button, Minimize/Expand solid controls, and Escape (with BuyCheck layered isolation)", async () => {
    const nvdaCard = makeCard({ id: 2301, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(dialog).toHaveAttribute("role", "dialog");

    const closeBtn = within(dialog).getByRole("button", {
      name: "Close evidence chat",
    });
    const expandBtn = within(dialog).getByRole("button", {
      name: "Expand evidence chat",
    });
    expect(closeBtn.className).toContain("hover:bg-slate-800");
    expect(closeBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(expandBtn.className).toContain("hover:bg-slate-800");
    expect(expandBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    // Open BuyRealityCheckModal -> first Escape closes only modal, second closes chat
    fireEvent.click(within(dialog).getByTestId("floating-chat-buy-check-btn"));
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("floating-chat-dialog")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("floating-chat-dialog"),
      ).not.toBeInTheDocument();
    });

    // Reopen and dismiss via Close button
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const reopened = await screen.findByTestId("floating-chat-dialog");
    fireEvent.click(
      within(reopened).getByRole("button", { name: "Close evidence chat" }),
    );
    expect(screen.queryByTestId("floating-chat-dialog")).not.toBeInTheDocument();
  });

  it("15. handles marketpulse-open-chat custom event with ticker, specialist cardId, and seeded question end-to-end", async () => {
    expect(OPEN_EVIDENCE_CHAT_EVENT).toBe("marketpulse-open-chat");

    const hkSupply = makeCard({
      id: 2305,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
    });
    const hkRisk = makeCard({
      id: 2306,
      ticker: "0700.HK",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
      created_at: "2026-12-25T10:05:00Z",
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 4, name: "Risk Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(hkSupply);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkSupply, hkRisk],
      total: 2,
      page: 1,
      page_size: 12,
    });
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "HK$365.00 daily close invalidates the 50-day trend floor.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);

    act(() => {
      openEvidenceChat({
        ticker: " 0700.hk ",
        cardId: 2306,
        prompt: "Audit 0700.HK invalidation below HK$365?",
      });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(
      await within(dialog).findByText("Risk · 0700.HK · BEARISH 3/5"),
    ).toBeInTheDocument();
    expect(within(dialog).getByTestId("chat-prefill-banner")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Evidence question")).toHaveValue(
      "Audit 0700.HK invalidation below HK$365?",
    );

    fireEvent.click(within(dialog).getByRole("button", { name: /^Ask$/i }));

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        2306,
        expect.objectContaining({
          question: "Audit 0700.HK invalidation below HK$365?",
        }),
      );
    });
    expect(
      await within(dialog).findByText(
        "HK$365.00 daily close invalidates the 50-day trend floor.",
      ),
    ).toBeInTheDocument();
  });

  it("16. surfaces offline fallback + Settings → inside floating drawer alongside solid footer Settings link and solid amber no-card notice", async () => {
    const nvdaCard = makeCard({ id: 2301, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal)
      .mockResolvedValueOnce(nvdaCard)
      .mockRejectedValueOnce(new Error("404 Not Found"));
    vi.mocked(api.fetchSignals)
      .mockResolvedValueOnce({
        items: [nvdaCard],
        total: 1,
        page: 1,
        page_size: 12,
      })
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        page: 1,
        page_size: 12,
      });
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Catalyst from saved card: CoWoS capacity expanded 22% QoQ.",
      citations: [],
      limitations: [
        "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "What changed?" }),
    );
    const inlineSettings = await within(dialog).findByTestId(
      "floating-chat-fallback-settings-link",
    );
    expect(inlineSettings).toHaveAttribute("href", "/settings");
    expect(inlineSettings).toHaveTextContent("Settings →");

    const footerSettings = within(dialog).getByTestId(
      "floating-chat-settings-link",
    );
    expect(footerSettings).toHaveAttribute("href", "/settings");
    expect(footerSettings.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    // Switch to unknown ticker -> solid amber Light/Dark missing-card notice
    const tickerInput = within(dialog).getByLabelText("Chat ticker");
    fireEvent.change(tickerInput, { target: { value: "UNKN" } });
    fireEvent.submit(tickerInput.closest("form")!);

    const notice = await within(dialog).findByTestId(
      "floating-chat-no-card-notice",
    );
    expect(notice.className).toContain("border-amber-300");
    expect(notice.className).toContain("dark:border-amber-800");
    expect(notice.className).toContain("bg-amber-50");
    expect(notice.className).toContain("dark:bg-[#241d0c]");
  });

  it("17. switches US (NVDA) & HKEX (0700.HK) context via quick-jump pills, source filter & specialist desks with solid emerald In Book, tabular-nums & solid amber note banner", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 132,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("0700.HK", "Wait for HK$375 support retest before adding.");
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 185,
      stopPrice: 175,
      targetPrice: 225,
    });

    const nvdaCard = makeCard({ id: 2301, ticker: "NVDA", agent_id: 1 });
    const hkSupply = makeCard({ id: 2302, ticker: "0700.HK", agent_id: 1 });
    const hkRisk = makeCard({
      id: 2303,
      ticker: "0700.HK",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
    });

    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 4, name: "Risk Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) =>
      sym === "0700.HK" ? hkSupply : nvdaCard,
    );
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => ({
      items: params?.ticker === "0700.HK" ? [hkSupply, hkRisk] : [nvdaCard],
      total: params?.ticker === "0700.HK" ? 2 : 1,
      page: 1,
      page_size: 12,
    }));

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    // US context: solid emerald In Book + tabular-nums Alerts + Compare vs 0700.HK
    const inBook = within(dialog).getByTestId("floating-chat-in-book");
    expect(inBook).toHaveTextContent("In Book · 25 sh");
    expect(inBook.className).toContain("border-emerald-300");
    expect(inBook.className).toContain("dark:border-emerald-800");
    expect(inBook.className).toContain("tabular-nums");

    const alerts = within(dialog).getByTestId("floating-chat-alerts");
    expect(alerts).toHaveTextContent("3 Alerts");
    expect(alerts.className).toContain("tabular-nums");

    // Filter quick-jump bar to Pins -> click 0700.HK
    fireEvent.click(
      within(dialog).getByTestId("floating-chat-quick-filter-pin"),
    );
    fireEvent.click(within(dialog).getByTestId("chat-quick-ticker-0700.HK"));

    expect(
      await within(dialog).findByText("Latest 0700.HK card"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByTestId("floating-chat-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(
      within(dialog).getByTestId("floating-chat-compare-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=NVDA");

    // Solid amber saved-note banner for 0700.HK
    const noteBanner = within(dialog).getByTestId("chat-active-note");
    expect(noteBanner).toHaveTextContent(
      "My note: Wait for HK$375 support retest before adding.",
    );
    expect(noteBanner.className).toContain("border-amber-300");
    expect(noteBanner.className).toContain("dark:border-amber-800");

    // Switch HKEX specialist desk from Supply Chain -> Risk
    const riskPill = await within(dialog).findByRole("button", {
      name: /Risk 3\/5/i,
    });
    fireEvent.click(riskPill);
    expect(
      within(dialog).getByText("Risk · 0700.HK · BEARISH 3/5"),
    ).toBeInTheDocument();
  });

  it("18. clears conversation inside floating drawer via chat-clear-btn and keeps drawer ready for follow-up questions", async () => {
    const nvdaCard = makeCard({ id: 2301, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Blackwell rack deliveries accelerated across cloud hyperscalers.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: ["Check custom ASIC competition?"],
    });

    renderWithProviders(<FloatingEvidenceChat />);

    act(() => {
      openEvidenceChat({
        ticker: "NVDA",
        prompt: "What changed on Blackwell shipments?",
      });
    });

    const dialog = await screen.findByTestId("floating-chat-dialog");
    await waitFor(() => {
      expect(
        within(dialog).getByLabelText("Evidence question"),
      ).not.toBeDisabled();
    });

    fireEvent.click(within(dialog).getByRole("button", { name: /^Ask$/i }));
    expect(
      await within(dialog).findByText(
        "Blackwell rack deliveries accelerated across cloud hyperscalers.",
      ),
    ).toBeInTheDocument();

    const clearBtn = within(dialog).getByTestId("chat-clear-btn");
    expect(clearBtn.className).toContain("al-print-hide");
    expect(clearBtn.className).toContain("print:hidden");
    expect(clearBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(clearBtn);

    expect(
      within(dialog).queryByText(
        "Blackwell rack deliveries accelerated across cloud hyperscalers.",
      ),
    ).not.toBeInTheDocument();
    expect(within(dialog).queryByTestId("chat-clear-btn")).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "What changed?" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("floating-chat-dialog")).toBeInTheDocument();
  });

  it("19. enforces 390×844 mobile drawer width clamp, overflow-x-hidden, flex-wrap, and al-print-hide print:hidden across default and expanded widths", async () => {
    const nvdaCard = makeCard({ id: 2301, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    renderWithProviders(<FloatingEvidenceChat />);
    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    const body = within(dialog).getByTestId("floating-chat-body");
    const footer = within(dialog).getByTestId("floating-chat-footer");

    expect(dialog.className).toContain("al-print-hide");
    expect(dialog.className).toContain("print:hidden");
    expect(dialog.className).toContain("left-3");
    expect(dialog.className).toContain("right-3");
    expect(dialog.className).toContain("w-auto");
    expect(dialog.className).toContain("min-w-0");
    expect(dialog.className).toContain("max-w-full");
    expect(dialog.className).toContain("sm:max-w-[calc(100vw-2.5rem)]");
    expect(dialog.className).toContain("sm:w-[392px]");
    expect(dialog.style.width).toBe("");

    expect(body.className).toContain("min-w-0");
    expect(body.className).toContain("max-w-full");
    expect(body.className).toContain("overflow-x-hidden");
    expect(footer.className).toContain("al-print-hide");
    expect(footer.className).toContain("print:hidden");
    expect(footer.className).toContain("flex-wrap");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Expand evidence chat" }),
    );
    expect(dialog.className).toContain("sm:w-[640px]");
    expect(dialog.className).toContain("left-3");
    expect(dialog.className).toContain("right-3");
    expect(dialog.className).toContain("sm:max-w-[calc(100vw-2.5rem)]");
  });

  it("20. passes full 9-layer DOM audit and 0 nested interactives across loaded US/HKEX drawer with Copy Context, personal context, and offline fallback", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 20,
      avgCost: 135,
      currency: "USD",
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Hold core position while CoWoS ramp holds.");
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 185,
      stopPrice: 175,
      targetPrice: 225,
    });

    const nvdaCard = makeCard({ id: 2301, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS utilization stays above 90% through Q4.",
      citations: [
        {
          label: "Supply Check",
          source_type: "source",
          source: "reuters.com",
          url: "https://www.reuters.com/technology/nvda-cowos-2026",
          quote: "Foundry capacity sold out.",
        },
      ],
      limitations: [
        "Engine offline — answered from saved card evidence. Start Ollama or switch provider in Settings.",
      ],
      grounded: true,
      suggested_questions: [],
    });

    const { container } = renderWithProviders(<FloatingEvidenceChat />);
    // Closed launcher audit (strictly 0 translucent border/ring/bg modifiers)
    assertDomNineLayerAudit(container, ASSERTED_LEGACY_FLOATING_CHAT_TOKENS);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");
    await within(dialog).findByText("Supply Chain · NVDA · BULLISH 4/5");

    // Click Copy Context -> solid border-emerald-300 dark:border-emerald-800 Copied pill with zero raw ✓
    const copyCtxBtn = within(dialog).getByTestId(
      "floating-chat-copy-context-btn",
    );
    await act(async () => {
      fireEvent.click(copyCtxBtn);
      await Promise.resolve();
    });
    expect(copyCtxBtn).toHaveTextContent("Copied");
    expect(copyCtxBtn.className).toContain("border-emerald-300");
    expect(copyCtxBtn.className).toContain("dark:border-emerald-800");
    expect(copyCtxBtn.textContent).not.toContain(CHECK_GLYPH);

    // Trigger offline fallback reply inside embedded SignalEvidenceChat
    fireEvent.click(
      within(dialog).getByRole("button", { name: "What changed?" }),
    );
    await within(dialog).findByTestId("floating-chat-fallback-settings-link");

    // Full 9-layer DOM audit across entire rendered floating drawer + embedded chat
    assertDomNineLayerAudit(dialog, ASSERTED_LEGACY_SIGNAL_CHAT_TOKENS);
  });
});
