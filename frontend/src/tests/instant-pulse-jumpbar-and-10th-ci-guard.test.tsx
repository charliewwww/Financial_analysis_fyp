/**
 * Cycle 231 — Track 231C (`323rd` Vitest Suite, EXACTLY `20` tests):
 * PERMANENT 10th REPO-WIDE CI HYGIENE GUARD Across ALL `120+` Frontend TSX/TS Files
 * (`src/app/` + `src/components/`, `122+` Total incl. `.css`) — ZERO Non-Scrim
 * `bg-<color>/1..99` Opacity Washes Repo-Wide (Intentional Modal/Drawer Backdrop Scrims ONLY)
 * + Solid Editorial Craft & Behavioral Verification for `InstantThesisPulseModal` &
 * `TickerDeskJumpBar`.
 *
 * - Block 1 — PERMANENT 10th REPO-WIDE CI HYGIENE GUARD & Owned Source Craft (6 tests):
 *   1. PERMANENT 10th REPO-WIDE CI HYGIENE GUARD: walks ALL `>= 120` `.tsx`/`.ts` files
 *      across `frontend/src/app` (`>= 29`) & `frontend/src/components` (`>= 91`) and asserts
 *      every match of `/\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g` MUST ONLY be an
 *      intentional modal/drawer dark backdrop scrim (`bg-black/(?:45|50|55|65|70)` with
 *      optional `dark:` prefix) — ZERO non-scrim `bg-<color>/1..99` washes allowed ANYWHERE.
 *   2. Complete 10-Layer Repo-Wide CI Hygiene Fortress (`>= 120` TSX/TS + `>= 2` CSS =
 *      `>= 122` files) enforcing Layers 1–10 cleanly with non-vacuous fixtures.
 *   3. `InstantThesisPulseModal.tsx`: strictly ONLY intentional `bg-black/45 dark:bg-black/65`
 *      backdrop scrim across ALL `bg-<token>/NN` (incl. CSS-var brackets), `0` translucent
 *      `border-<token>/NN`, `0` `ring-<token>/NN`, `0` `divide-<token>/NN`, plus crisp solid
 *      editorial emerald and amber tokens.
 *   4. `TickerDeskJumpBar.tsx`: strictly `0` `bg-<token>/NN`, `0` `border-<token>/NN`,
 *      `0` `ring-<token>/NN`, `0` `divide-<token>/NN` across the entire component + crisp
 *      solid editorial borders & rings.
 *   5. Zero private host paths, zero personal handles, and zero duplicate checkmarks across
 *      `InstantThesisPulseModal.tsx`, `TickerDeskJumpBar.tsx`, and this 323rd suite.
 *   6. Preserved `data-testid` contracts across both owned components and verbatim modal
 *      backdrop scrim preservation (`fixed inset-0 cursor-default bg-black/45 dark:bg-black/65`).
 *
 * - Block 2 — `InstantThesisPulseModal` Solid Editorial Craft & Behavioral RTL (7 tests):
 *   7. US (`NVDA`) solid opaque drawer, preserved backdrop scrim click-to-close, solid
 *      outline dividers/price grid/table header, & full 10-layer DOM audit.
 *   8. All-triaged `pulse-unreviewed-count` solid editorial emerald pill in BOTH stepper and
 *      non-stepper queue modes (`0` `bg-emerald-500/12`, `0` `border-emerald-500/35`).
 *   9. Imminent earnings (`pulse-catalyst-pill`) & overnight gap (`pulse-move-1d-pill`) solid
 *      editorial amber pills (`0` `bg-amber-500/12`, `0` `border-amber-500/35`) + dividend gold border.
 *  10. HKEX (`0700.HK` Tencent) parity, `pulse-in-book-pill` solid amber border, `Hide $` /
 *      `Show $` privacy mask solid rings, & `HK$` board-lot min-ticket.
 *  11. Inline private note editor (`My Note` -> Save -> Preview -> Clear) solid gold/amber/rose
 *      editorial borders & focus rings across open, saved, and cleared states.
 *  12. Execution footer (`Ask Chat`, `Buy Check`, `Arm Stop`, `Arm Alerts`, `Log Plan`) &
 *      `Pin` toggle with solid `<kbd>` borders, solid gold focus rings, and zero translucent washes.
 *  13. Mobile wrap safety (`min-w-0 max-w-full flex-wrap`), keyboard triage (`ArrowRight`, `R`,
 *      `P`, `Esc`), zero nested interactives, and full 10-layer DOM cleanliness.
 *
 * - Block 3 — `TickerDeskJumpBar` Solid Editorial Craft & Behavioral RTL (7 tests):
 *  14. US (`NVDA`) sticky bar solid surface, gold ticker badge, active section pill solid
 *      `ring-1 ring-[var(--al-gold)]`, solid `border-[var(--al-outline)]` row divider, & full 10-layer DOM audit.
 *  15. HKEX (`0700.HK`) `In Book` solid emerald badge (`border-emerald-300 dark:border-emerald-700`),
 *      armed alerts gold badge, & `Next Held` cycler with zero translucent tokens.
 *  16. 1-click `Mark Reviewed` -> `Reviewed` solid emerald toggle & `vs Peer` link solid focus ring.
 *  17. `Copy Link` solid emerald confirmation + `Buy Check` (`B` kbd) & `Ask Chat` event dispatch.
 *  18. `Pin` toggle (`Pin` -> `Pinned`) & `Next Pin` cycler solid gold borders & focus rings.
 *  19. Private note popover (`ticker-note-popover`): quick snippets, Save, `Copy Note` solid
 *      emerald confirmation, & `Clear` solid rose hover across every state.
 *  20. Section navigation active-state switching, blank-ticker guard, mobile wrap safety,
 *      zero nested interactives, & full 10-layer DOM audit.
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

import {
  InstantThesisPulseModal,
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
} from "@/components/InstantThesisPulseModal";
import { TickerDeskJumpBar } from "@/components/TickerDeskJumpBar";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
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
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { SignalCard } from "@/types/api";

// ── Navigation, Link & API Mocks ─────────────────────────────────────────────

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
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

const apiMocks = vi.hoisted(() => ({
  fetchSignalCard: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => apiMocks.fetchSignalCard(...args),
  fetchMarketCatalysts: (...args: unknown[]) =>
    apiMocks.fetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) =>
    apiMocks.fetchMarketQuotes(...args),
  fetchWatchlist: (...args: unknown[]) => apiMocks.fetchWatchlist(...args),
  addToWatchlist: (...args: unknown[]) => apiMocks.addToWatchlist(...args),
  removeFromWatchlist: (...args: unknown[]) =>
    apiMocks.removeFromWatchlist(...args),
}));

// ── 10-Layer Repo-Wide CI Hygiene Fortress Constants & Scanners ──────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const PULSE_MODAL_PATH = path.join(
  COMPONENTS_ROOT,
  "InstantThesisPulseModal.tsx",
);
const JUMP_BAR_PATH = path.join(COMPONENTS_ROOT, "TickerDeskJumpBar.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "instant-pulse-jumpbar-and-10th-ci-guard.test.tsx",
);

// Layer 10 (PERMANENT 10th REPO-WIDE CI HYGIENE GUARD):
// Every bg-*/1..99 match across ALL frontend/src/app/** and frontend/src/components/**
// MUST ONLY be an intentional modal/drawer dark backdrop scrim.
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

// Owned-component strict zero translucent token scanners (incl. CSS var brackets)
const ANY_BG_ALPHA_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*bg-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2})\b/g;
const ANY_BORDER_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*border-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
const ANY_RING_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*ring-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
const ANY_DIVIDE_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*divide-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;

// Prior 9 Permanent Layers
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

const SOLID_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-700",
  "dark:bg-[#0f2922]",
  "dark:text-emerald-200",
] as const;

const SOLID_AMBER_TOKENS = [
  "border-amber-300",
  "bg-amber-50",
  "text-amber-800",
  "dark:border-amber-700",
  "dark:bg-[#241d0c]",
  "dark:text-amber-200",
] as const;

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
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

function findNonScrimBgAlphaTokens(text: string): string[] {
  const disallowed: string[] = [];
  for (const match of text.matchAll(LAYER_10_BG_ALPHA_RE)) {
    const token = match[0];
    if (!ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
      disallowed.push(token);
    }
  }
  return disallowed;
}

function scanRepoForNonScrimBgAlpha(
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

function assertDomTenLayerSolid(
  root: HTMLElement,
  options?: { allowBackdropScrim?: boolean },
): void {
  const allowScrim = options?.allowBackdropScrim ?? false;

  // Zero nested interactives
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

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
    expect(cls).not.toMatch(ANY_BORDER_ALPHA_RE);
    // Shared ui/button.tsx buttonVariants() carries shadcn's standard focus-visible:ring-ring/50;
    // owned InstantThesisPulseModal & TickerDeskJumpBar classes themselves have 0 ring-*/NN (verified in Block 1).
    const clsWithoutShadcnRing = cls.replace(/\bfocus-visible:ring-ring\/50\b/g, "");
    expect(clsWithoutShadcnRing).not.toMatch(ANY_RING_ALPHA_RE);
    expect(cls).not.toMatch(ANY_DIVIDE_ALPHA_RE);

    for (const match of cls.matchAll(ANY_BG_ALPHA_RE)) {
      const token = match[1] ?? "";
      if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(`Unexpected translucent bg token "${token}" in "${cls}"`);
    }
  }
}

function assertContainsAll(className: string, tokens: readonly string[]): void {
  for (const token of tokens) {
    expect(className).toContain(token);
  }
}

// ── Shared Test Fixtures & Helpers ───────────────────────────────────────────

const NVDA_CARD: SignalCard = {
  id: 23101,
  ticker: "NVDA",
  run_id: "run-231c-nvda",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  one_line:
    "Blackwell rack deliveries accelerate datacenter growth across hyperscalers.",
  key_catalyst: "Hyperscaler AI capex revisions rose 18% YoY.",
  key_risk: "Invalidated on daily close below $180.00.",
  confidence: 0.9,
  signal_type: "FUNDAMENTAL_SHIFT",
  conviction_stated: true,
  validation_score: "PASSED",
  supply_chain_impact: [],
  price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
  technical_snapshot: [
    {
      ticker: "NVDA",
      current_price: 196.4,
      sma_20: 188.2,
      sma_50: 176.5,
      support_level: 182.0,
      resistance_level: 229.2,
    },
  ],
  numerical_claims: [],
  sources: [],
  sector_context: "AI Semiconductors",
  created_at: "2026-12-25T10:00:00Z",
  status: "published",
};

const HK_CARD: SignalCard = {
  ...NVDA_CARD,
  id: 23102,
  ticker: "0700.HK",
  run_id: "run-231c-hk",
  signal: "BULLISH",
  conviction: 5,
  one_line: "WeChat Video Accounts AI ad conversion lifts gross margin.",
  key_catalyst: "Mini-shop GMV expanded 24% YoY across domestic channels.",
  key_risk: "Daily close below HK$490.00 breaks 50d trend support.",
  price_snapshot: [{ ticker: "0700.HK", price: 520.0, currency: "HKD" }],
  technical_snapshot: [
    {
      ticker: "0700.HK",
      current_price: 520.0,
      sma_20: 508.5,
      sma_50: 495.0,
      support_level: 492.0,
      resistance_level: 580.0,
    },
  ],
};

const MSFT_CARD: SignalCard = {
  ...NVDA_CARD,
  id: 23103,
  ticker: "MSFT",
  run_id: "run-231c-msft",
  signal: "NEUTRAL",
  conviction: 3,
  one_line: "Azure AI workloads balance elevated datacenter depreciation.",
  price_snapshot: [{ ticker: "MSFT", price: 432.1, currency: "USD" }],
  technical_snapshot: [
    {
      ticker: "MSFT",
      current_price: 432.1,
      sma_20: 424.0,
      sma_50: 412.0,
      support_level: 410.0,
      resistance_level: 468.0,
    },
  ],
};

let activeClients: QueryClient[] = [];

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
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

const originalClipboard = navigator.clipboard;

beforeEach(() => {
  vi.useRealTimers();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  vi.clearAllMocks();

  apiMocks.fetchSignalCard.mockResolvedValue(null);
  apiMocks.fetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-25T10:00:00Z",
    items: [],
  });
  apiMocks.fetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
  apiMocks.fetchWatchlist.mockResolvedValue([]);
  apiMocks.addToWatchlist.mockResolvedValue(undefined);
  apiMocks.removeFromWatchlist.mockResolvedValue(undefined);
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
  clearAllLevelAlerts();
  clearTradeJournal();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = "";
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: originalClipboard,
  });
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PERMANENT 10th REPO-WIDE CI HYGIENE GUARD & OWNED SOURCE CRAFT (6)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — PERMANENT 10th REPO-WIDE CI HYGIENE GUARD & Owned Source Craft (6 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const compFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...compFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  // 1
  it("1. PERMANENT 10th REPO-WIDE CI HYGIENE GUARD: enforces ZERO non-scrim bg-*/1..99 opacity washes across ALL >= 120 TSX/TS files (intentional modal/drawer dark scrims ONLY)", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(compFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    // Non-vacuous positive (disallowed) & negative (allowed scrim / solid) fixtures
    expect(findNonScrimBgAlphaTokens("bg-emerald-500/12")).toEqual([
      "bg-emerald-500/12",
    ]);
    expect(findNonScrimBgAlphaTokens("bg-amber-500/12")).toEqual([
      "bg-amber-500/12",
    ]);
    expect(findNonScrimBgAlphaTokens("hover:bg-amber-500/18")).toEqual([
      "hover:bg-amber-500/18",
    ]);
    expect(findNonScrimBgAlphaTokens("bg-black/20 dark:bg-black/15")).toEqual([
      "bg-black/20",
      "dark:bg-black/15",
    ]);
    expect(
      findNonScrimBgAlphaTokens("bg-slate-900/25 dark:bg-[#0f172a]/30"),
    ).toEqual(["bg-slate-900/25", "dark:bg-[#0f172a]/30"]);
    expect(
      findNonScrimBgAlphaTokens(
        "bg-black/45 bg-black/50 bg-black/55 dark:bg-black/65 dark:bg-black/70 bg-emerald-50 dark:bg-[#0f2922] bg-amber-50 dark:bg-[#241d0c]",
      ),
    ).toEqual([]);

    // Repo-wide 10th permanent CI guard across ALL >= 120 app + components TSX/TS files
    const strippedScan = scanRepoForNonScrimBgAlpha(allTsFiles, {
      stripComments: true,
    });
    const rawScan = scanRepoForNonScrimBgAlpha(allTsFiles, {
      stripComments: false,
    });

    expect(strippedScan.violations).toEqual([]);
    expect(rawScan.violations).toEqual([]);
    expect(strippedScan.scrimCount).toBeGreaterThanOrEqual(10);
    expect(
      strippedScan.scrimFiles.has("components/InstantThesisPulseModal.tsx"),
    ).toBe(true);
  });

  // 2
  it("2. enforces our complete 10-Layer Repo-Wide CI Hygiene Fortress count (>= 120 TSX/TS + >= 2 CSS = >= 122 files) covering Layers 1–10 cleanly", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuous positive & negative fixtures across Layers 1–9
    const cmToken = ["color", "mix"].join("-");
    expect(
      COLOR_MIX_RE.test(
        `background: ${cmToken}(in srgb, white 50%, transparent)`,
      ),
    ).toBe(true);
    expect(COLOR_MIX_RE.test("background: #ffffff;")).toBe(false);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(
      true,
    );
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px);`),
    ).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-1 ring-foreground/10")).toBe(
      true,
    );
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/50")).toBe(true);

    // Layers 1–9 repo-wide scans
    expect(
      scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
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
      scanFilesLineByLine(allTsFiles, TRANSLUCENT_10_15_20_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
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
  });

  // 3
  it("3. verifies InstantThesisPulseModal.tsx keeps ONLY its modal backdrop scrim (0 non-scrim bg-*/NN, 0 border-*/NN, 0 ring-*/NN, 0 divide-*/NN) and uses crisp solid emerald & amber editorial tokens", () => {
    const raw = fs.readFileSync(PULSE_MODAL_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    // Every bg-*/NN match (including CSS var brackets) must strictly be the intentional backdrop scrim
    const bgTokens = Array.from(stripped.matchAll(ANY_BG_ALPHA_RE)).map(
      (m) => m[1] ?? "",
    );
    expect(bgTokens).toEqual(["bg-black/45", "dark:bg-black/65"]);

    expect(
      scanFilesLineByLine([PULSE_MODAL_PATH], ANY_BORDER_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine([PULSE_MODAL_PATH], ANY_RING_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine([PULSE_MODAL_PATH], ANY_DIVIDE_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    expect(raw).not.toContain("bg-emerald-500/12");
    expect(raw).not.toContain("bg-amber-500/12");
    expect(raw).toContain(
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200",
    );
    expect(raw).toContain(
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200",
    );
  });

  // 4
  it("4. verifies TickerDeskJumpBar.tsx has strictly 0 bg-*/NN, 0 border-*/NN, 0 ring-*/NN, and 0 divide-*/NN with crisp solid editorial tokens", () => {
    const raw = fs.readFileSync(JUMP_BAR_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    expect(Array.from(stripped.matchAll(ANY_BG_ALPHA_RE))).toEqual([]);
    expect(Array.from(raw.matchAll(ANY_BG_ALPHA_RE))).toEqual([]);
    expect(
      scanFilesLineByLine([JUMP_BAR_PATH], ANY_BORDER_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine([JUMP_BAR_PATH], ANY_RING_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine([JUMP_BAR_PATH], ANY_DIVIDE_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    expect(raw).toContain("border-[var(--al-outline)]");
    expect(raw).toContain("border-[var(--al-gold)]");
    expect(raw).toContain("ring-1 ring-[var(--al-gold)]");
    expect(raw).toContain("border-emerald-300");
    expect(raw).toContain("dark:border-emerald-700");
    expect(raw).toContain("hover:border-rose-300");
    expect(raw).toContain("dark:hover:border-rose-800");
  });

  // 5
  it("5. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across both owned components and this 323rd suite", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [PULSE_MODAL_PATH, JUMP_BAR_PATH, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });

  // 6
  it("6. preserves all critical data-testid contracts across both owned components and verbatim modal backdrop scrim", () => {
    const pulseSrc = fs.readFileSync(PULSE_MODAL_PATH, "utf8");
    const jumpSrc = fs.readFileSync(JUMP_BAR_PATH, "utf8");

    expect(pulseSrc).toContain(
      'className="fixed inset-0 cursor-default bg-black/45 dark:bg-black/65"',
    );
    for (const id of [
      "instant-brief-drawer",
      "pulse-in-book-pill",
      "pulse-privacy-toggle-btn",
      "pulse-pin-btn",
      "pulse-note-toggle",
      "pulse-unreviewed-count",
      "pulse-catalyst-pill",
      "pulse-move-1d-pill",
      "pulse-arm-stop-btn",
      "pulse-ask-chat-btn",
      "pulse-buy-check-btn",
      "pulse-log-journal-btn",
    ]) {
      expect(pulseSrc).toContain(`data-testid="${id}"`);
    }

    for (const id of [
      "ticker-desk-jump-bar",
      "jump-bar-ticker-badge",
      "jumpbar-in-book-badge",
      "jumpbar-alerts-badge",
      "desk-jump-reviewed-btn",
      "jump-bar-buy-check-btn",
      "jump-bar-ask-chat-btn",
      "jump-bar-copy-link-btn",
      "jump-bar-pin-btn",
      "jump-bar-note-btn",
      "ticker-note-popover",
    ]) {
      expect(jumpSrc).toContain(`data-testid="${id}"`);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — InstantThesisPulseModal SOLID EDITORIAL CRAFT & RTL (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — InstantThesisPulseModal Solid Editorial Craft & Behavioral RTL (7 tests)", () => {
  // 7
  it("7. renders US (NVDA) solid opaque drawer over preserved bg-black/45 dark:bg-black/65 scrim, closes on backdrop click, and passes full 10-layer DOM audit", async () => {
    const onClose = vi.fn();
    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        companyName="NVIDIA Corp"
        cards={[NVDA_CARD]}
        onClose={onClose}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(drawer.className).toContain("bg-white");
    expect(drawer.className).toContain("dark:bg-[#161e2e]");

    const backdrop = screen.getByRole("button", {
      name: /close instant brief backdrop/i,
    });
    expect(backdrop.className).toBe(
      "fixed inset-0 cursor-default bg-black/45 dark:bg-black/65",
    );

    const priceLevels = within(drawer).getByTestId("instant-brief-price-levels");
    expect(priceLevels.className).toContain("bg-[var(--al-outline)]");
    expect(priceLevels.className).not.toContain("bg-[var(--al-outline)]/");

    const deskTable = within(drawer).getByTestId("instant-brief-desk-table");
    const theadRow = deskTable.querySelector("thead tr");
    expect(theadRow?.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(theadRow?.className).not.toContain("/75");

    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });

    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // 8
  it("8. renders all-triaged pulse-unreviewed-count pill with crisp solid emerald tokens in BOTH stepper and non-stepper queue modes", async () => {
    const queue = ["NVDA", "0700.HK", "MSFT"];
    const allReviewed = new Set(queue);
    const allCards = [NVDA_CARD, HK_CARD, MSFT_CARD];

    // Stepper mode (with onNavigateTicker)
    const { rerender } = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={allCards}
        tickerQueue={queue}
        reviewedTickers={allReviewed}
        onToggleReviewed={vi.fn()}
        onNavigateTicker={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const stepperDrawer = await screen.findByTestId("instant-brief-drawer");
    const stepperPill = within(stepperDrawer).getByTestId(
      "pulse-unreviewed-count",
    );
    expect(stepperPill).toHaveTextContent("All 3 triaged");
    expect(stepperPill).toHaveAttribute("data-complete", "true");
    assertContainsAll(stepperPill.className, SOLID_EMERALD_TOKENS);
    expect(stepperPill.className).not.toContain("bg-emerald-500/12");
    expect(stepperPill.className).not.toContain("border-emerald-500/35");
    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });

    // Multi-ticker non-stepper branch (off-queue ticker with onNavigateTicker -> hits line ~3772)
    rerender(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={allCards}
        tickerQueue={["0700.HK", "MSFT"]}
        reviewedTickers={new Set(["0700.HK", "MSFT"])}
        onToggleReviewed={vi.fn()}
        onNavigateTicker={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const compactPill = within(
      screen.getByTestId("instant-brief-drawer"),
    ).getByTestId("pulse-unreviewed-count");
    expect(compactPill).toHaveTextContent("All 2 triaged");
    assertContainsAll(compactPill.className, SOLID_EMERALD_TOKENS);
    expect(compactPill.className).not.toContain("bg-emerald-500/12");
    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });
  });

  // 9
  it("9. renders imminent earnings catalyst pill and overnight gap pill with crisp solid editorial amber tokens (0 bg-amber-500/12)", async () => {
    apiMocks.fetchMarketCatalysts.mockResolvedValue({
      as_of: "2026-12-25T10:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-29",
          days_to_earnings: 4,
          is_earnings_estimate: false,
          eps_estimate_avg: 0.92,
          eps_estimate_low: 0.88,
          eps_estimate_high: 0.96,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
        {
          ticker: "MSFT",
          earnings_date: null,
          days_to_earnings: null,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-28",
          dividend_date: "2026-12-29",
          days_to_dividend: 4,
          event_risk_level: "normal",
        },
      ],
    });
    apiMocks.fetchMarketQuotes.mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1766656800,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["us_technology"],
          price: 196.4,
          change_1d_pct: 3.4,
          change_1w_pct: 5.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["us_technology"],
          price: 432.1,
          change_1d_pct: 0.8,
          change_1w_pct: 1.9,
          volume: 18_000_000,
          error: null,
        },
      ],
    });

    const { rerender } = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD, MSFT_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const catalystPill = await within(drawer).findByTestId(
      "pulse-catalyst-pill",
    );
    const gapPill = await within(drawer).findByTestId("pulse-move-1d-pill");

    expect(catalystPill).toHaveAttribute("data-catalyst-tone", "imminent");
    assertContainsAll(catalystPill.className, SOLID_AMBER_TOKENS);
    expect(catalystPill.className).not.toContain("bg-amber-500/12");
    expect(catalystPill.className).not.toContain("border-amber-500/35");

    expect(gapPill).toHaveAttribute("data-move-tone", "gap");
    assertContainsAll(gapPill.className, SOLID_AMBER_TOKENS);
    expect(gapPill.className).not.toContain("bg-amber-500/12");
    expect(gapPill.className).not.toContain("border-amber-500/35");

    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });

    // Dividend catalyst uses solid border-[var(--al-gold)] (zero /40)
    rerender(
      <InstantThesisPulseModal
        ticker="MSFT"
        cards={[NVDA_CARD, MSFT_CARD]}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      const divPill = within(
        screen.getByTestId("instant-brief-drawer"),
      ).getByTestId("pulse-catalyst-pill");
      expect(divPill).toHaveAttribute("data-catalyst-tone", "dividend");
      expect(divPill.className).toContain("border-[var(--al-gold)]");
      expect(divPill.className).not.toContain("border-[var(--al-gold)]/");
    });

    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });
  });

  // 10
  it("10. renders HKEX (0700.HK) parity with solid In Book amber border, Hide $ / Show $ privacy mask, and HK$ board-lot min-ticket", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 480.0,
      currency: "HKD",
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        companyName="Tencent Holdings"
        cards={[HK_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const inBook = within(drawer).getByTestId("pulse-in-book-pill");
    expect(inBook).toHaveTextContent("In Book · 200 sh");
    expect(inBook.className).toContain("border-amber-300");
    expect(inBook.className).toContain("dark:border-amber-700");
    expect(inBook.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const minTicket = within(drawer).getByTestId("pulse-min-ticket-pill");
    expect(minTicket).toHaveTextContent("HK$");

    const privacyBtn = within(drawer).getByTestId("pulse-privacy-toggle-btn");
    expect(privacyBtn).toHaveTextContent("Hide $");
    fireEvent.click(privacyBtn);

    expect(privacyBtn).toHaveTextContent("Show $");
    expect(inBook).toHaveTextContent("In Book · ••••");
    expect(inBook).toHaveAttribute("data-masked", "true");

    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });
  });

  // 11
  it("11. supports inline private note editor (My Note -> Save -> Preview -> Clear) with crisp solid gold, amber, and rose borders", async () => {
    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const noteToggle = within(drawer).getByTestId("pulse-note-toggle");
    fireEvent.click(noteToggle);

    const editor = within(drawer).getByTestId("pulse-note-editor");
    expect(editor.className).toContain("border-[var(--al-gold)]");

    const input = within(editor).getByTestId("pulse-note-input");
    fireEvent.change(input, {
      target: { value: "Add on pullback near $188 SMA20" },
    });
    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });

    fireEvent.click(within(editor).getByTestId("pulse-note-save-btn"));

    const preview = within(drawer).getByTestId("pulse-saved-note-preview");
    expect(preview).toHaveTextContent("Add on pullback near $188 SMA20");
    expect(preview.className).toContain("border-amber-300");
    expect(preview.className).toContain("dark:border-amber-700");

    fireEvent.click(preview);
    const clearBtn = within(drawer).getByTestId("pulse-note-clear-btn");
    expect(clearBtn.className).toContain("hover:border-rose-300");
    expect(clearBtn.className).toContain("dark:hover:border-rose-800");
    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });

    fireEvent.click(clearBtn);
    expect(
      within(drawer).queryByTestId("pulse-saved-note-preview"),
    ).not.toBeInTheDocument();
  });

  // 12
  it("12. renders execution footer (Ask Chat, Buy Check, Arm Stop, Arm Alerts, Log Plan) & Pin toggle with solid focus rings and kbd borders", async () => {
    const receivedChat: OpenEvidenceChatDetail[] = [];
    const onChat = (event: Event) => {
      receivedChat.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      const pinBtn = within(drawer).getByTestId("pulse-pin-btn");
      fireEvent.click(pinBtn);
      expect(pinBtn).toHaveTextContent("Pinned");

      const armStopBtn = within(drawer).getByTestId("pulse-arm-stop-btn");
      fireEvent.click(armStopBtn);
      expect(armStopBtn).toHaveAttribute("data-armed", "true");

      const armAlertsBtn = within(drawer).getByTestId("pulse-arm-alerts-btn");
      expect(armAlertsBtn).toHaveAttribute("data-armed", "true");
      fireEvent.click(armAlertsBtn);
      expect(armAlertsBtn).toHaveAttribute("data-armed", "false");
      fireEvent.click(armAlertsBtn);
      expect(armAlertsBtn).toHaveAttribute("data-armed", "true");

      const logBtn = within(drawer).getByTestId("pulse-log-journal-btn");
      fireEvent.click(logBtn);
      expect(logBtn).toHaveAttribute("data-logged", "true");

      const askChatKbd = within(drawer).getByTestId("pulse-ask-chat-kbd");
      expect(askChatKbd.className).toContain("border-slate-300");
      expect(askChatKbd.className).not.toContain("border-slate-300/80");

      const buyCheckKbd = within(drawer).getByTestId("pulse-buy-check-kbd");
      expect(buyCheckKbd.className).toContain("border-[var(--al-gold)]");
      expect(buyCheckKbd.className).not.toContain("border-[var(--al-gold)]/");

      assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });

      fireEvent.click(within(drawer).getByTestId("pulse-ask-chat-btn"));
      expect(receivedChat).toHaveLength(1);
      expect(receivedChat[0]?.ticker).toBe("NVDA");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  // 13
  it("13. supports keyboard triage (ArrowRight, R, P, Esc), mobile wrap safety, and passes full 10-layer DOM audit", async () => {
    const onNavigateTicker = vi.fn();
    const onToggleReviewed = vi.fn();
    const onClose = vi.fn();

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD, HK_CARD, MSFT_CARD]}
        tickerQueue={["NVDA", "0700.HK", "MSFT"]}
        reviewedTickers={new Set(["MSFT"])}
        onToggleReviewed={onToggleReviewed}
        onNavigateTicker={onNavigateTicker}
        onClose={onClose}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(drawer.className).toContain("max-w-full");
    expect(drawer.className).toContain("overflow-x-hidden");

    const dots = within(drawer).getByTestId("instant-brief-dots");
    expect(dots.className).toContain("flex-wrap");

    assertDomTenLayerSolid(document.body, { allowBackdropScrim: true });

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(onNavigateTicker).toHaveBeenCalledWith("0700.HK");

    fireEvent.keyDown(document, { key: "r" });
    expect(onToggleReviewed).toHaveBeenCalledWith("NVDA");

    fireEvent.keyDown(document, { key: "p" });
    expect(within(drawer).getByTestId("pulse-pin-btn")).toHaveTextContent(
      "Pinned",
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — TickerDeskJumpBar SOLID EDITORIAL CRAFT & RTL (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — TickerDeskJumpBar Solid Editorial Craft & Behavioral RTL (7 tests)", () => {
  // 14
  it("14. renders US (NVDA) sticky bar with solid gold ticker badge, solid active pill ring, solid outline divider, and 0 translucent tokens in DOM", async () => {
    await act(async () => {
      render(
        <TickerDeskJumpBar
          ticker="NVDA"
          leadCardId={23101}
          onOpenBuyCheck={vi.fn()}
        />,
      );
    });

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    expect(bar.className).toContain("bg-white");
    expect(bar.className).toContain("dark:bg-[#161e2e]");

    const tickerBadge = within(bar).getByTestId("jump-bar-ticker-badge");
    expect(tickerBadge).toHaveTextContent("NVDA");
    expect(tickerBadge.className).toContain("border-[var(--al-gold)]");

    const activePill = within(bar).getByTestId(
      "jump-bar-pill-desk-verdict-hero",
    );
    expect(activePill).toHaveAttribute("data-active", "true");
    expect(activePill.className).toContain("border-[var(--al-gold)]");
    expect(activePill.className).toContain("ring-1");
    expect(activePill.className).toContain("ring-[var(--al-gold)]");

    const actionsRow = within(bar).getByTestId("jump-bar-actions-row");
    expect(actionsRow.className).toContain("border-[var(--al-outline)]");

    assertDomTenLayerSolid(bar);
  });

  // 15
  it("15. renders HKEX (0700.HK) solid emerald In Book badge, armed alerts gold badge, and Next Held cycler with 0 translucent tokens", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 300,
      avgCost: 475.0,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 150.0,
      currency: "USD",
    });
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 510,
      stopPrice: 485,
      targetPrice: 580,
    });

    await act(async () => {
      render(<TickerDeskJumpBar ticker="0700.HK" onOpenBuyCheck={vi.fn()} />);
    });

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    const inBook = within(bar).getByTestId("jumpbar-in-book-badge");
    expect(inBook).toHaveTextContent("In Book · 300 sh");
    expect(inBook.className).toContain("border-emerald-300");
    expect(inBook.className).toContain("dark:border-emerald-700");
    expect(inBook.className).toContain("hover:border-emerald-500");
    expect(inBook.className).toContain("focus-visible:ring-emerald-500");
    expect(inBook.className).not.toContain("border-emerald-500/35");
    expect(inBook.className).not.toContain("dark:border-emerald-400/35");

    const alertsBadge = within(bar).getByTestId("jumpbar-alerts-badge");
    expect(alertsBadge).toHaveTextContent("3 Alerts");
    expect(alertsBadge.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const nextHeld = within(bar).getByTestId("jumpbar-next-held-link");
    expect(nextHeld).toHaveTextContent("Next Held: NVDA");

    assertDomTenLayerSolid(bar);
  });

  // 16
  it("16. toggles 1-click Mark Reviewed -> Reviewed solid emerald pill and renders vs Peer compare link with solid gold focus ring", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 20,
      avgCost: 140,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "AMD",
      shares: 30,
      avgCost: 130,
      currency: "USD",
    });

    await act(async () => {
      render(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);
    });

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    const reviewBtn = within(bar).getByTestId("desk-jump-reviewed-btn");
    expect(reviewBtn).toHaveTextContent("Mark Reviewed");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(reviewBtn);

    expect(reviewBtn).toHaveTextContent("Reviewed");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    assertContainsAll(reviewBtn.className, SOLID_EMERALD_TOKENS);
    expect(reviewBtn.className).toContain("focus-visible:ring-emerald-500");

    const compareLink = within(bar).getByTestId("desk-jump-compare-peer-link");
    expect(compareLink).toHaveTextContent("vs AMD");
    expect(compareLink.className).toContain("focus-visible:ring-[var(--al-gold)]");

    assertDomTenLayerSolid(bar);
  });

  // 17
  it("17. triggers Copy Link solid emerald confirmation, Buy Check solid gold button + B kbd, and Ask Chat event dispatch", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const onOpenBuyCheck = vi.fn();
    const chatEvents: OpenEvidenceChatDetail[] = [];
    const onChat = (event: Event) => {
      chatEvents.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      render(
        <TickerDeskJumpBar
          ticker="NVDA"
          leadCardId={23101}
          onOpenBuyCheck={onOpenBuyCheck}
        />,
      );

      const bar = screen.getByTestId("ticker-desk-jump-bar");
      const copyBtn = within(bar).getByTestId("jump-bar-copy-link-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      assertContainsAll(copyBtn.className, SOLID_EMERALD_TOKENS);

      const buyBtn = within(bar).getByTestId("jump-bar-buy-check-btn");
      expect(buyBtn.className).toContain("border-[var(--al-gold)]");
      const buyKbd = buyBtn.querySelector("kbd");
      expect(buyKbd?.className).toContain("border-[var(--al-gold)]");
      fireEvent.click(buyBtn);
      expect(onOpenBuyCheck).toHaveBeenCalledTimes(1);

      fireEvent.click(within(bar).getByTestId("jump-bar-ask-chat-btn"));
      expect(chatEvents).toHaveLength(1);
      expect(chatEvents[0]?.ticker).toBe("NVDA");
      expect(chatEvents[0]?.cardId).toBe(23101);

      assertDomTenLayerSolid(bar);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  // 18
  it("18. toggles Pin -> Pinned solid gold border and renders Next Pin cycler with crisp solid tokens", async () => {
    togglePinnedTicker("MSFT");

    await act(async () => {
      render(<TickerDeskJumpBar ticker="NVDA" />);
    });

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    const nextPin = within(bar).getByTestId("jumpbar-next-pinned-link");
    expect(nextPin).toHaveTextContent("Next Pin: MSFT");

    const pinBtn = within(bar).getByTestId("jump-bar-pin-btn");
    expect(pinBtn).toHaveTextContent("Pin");
    fireEvent.click(pinBtn);

    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    assertDomTenLayerSolid(bar);
  });

  // 19
  it("19. operates private note popover (quick snippet, Save, Copy Note solid emerald, Clear solid rose hover) passing full 10-layer DOM audit", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<TickerDeskJumpBar ticker="NVDA" />);

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    const noteBtn = within(bar).getByTestId("jump-bar-note-btn");
    fireEvent.click(noteBtn);

    const popover = screen.getByTestId("ticker-note-popover");
    fireEvent.click(within(popover).getByTestId("ticker-note-snippet-0"));
    expect(within(popover).getByTestId("ticker-note-textarea")).toHaveValue(
      "Wait for pullback",
    );

    const saveBtn = within(popover).getByTestId("ticker-note-save-btn");
    expect(saveBtn.className).toContain("border-[var(--al-gold)]");
    assertDomTenLayerSolid(document.body);

    fireEvent.click(saveBtn);
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();
    expect(noteBtn).toHaveTextContent("Note");

    // Reopen popover to verify solid emerald Copy Note & solid rose Clear button
    fireEvent.click(noteBtn);
    const reopened = screen.getByTestId("ticker-note-popover");
    const copyNoteBtn = within(reopened).getByTestId("ticker-note-copy-btn");
    await act(async () => {
      fireEvent.click(copyNoteBtn);
    });
    expect(writeText).toHaveBeenCalledWith("[NVDA] Wait for pullback");
    expect(copyNoteBtn).toHaveAttribute("data-copied", "true");
    assertContainsAll(copyNoteBtn.className, SOLID_EMERALD_TOKENS);

    const clearBtn = within(reopened).getByTestId("ticker-note-clear-btn");
    expect(clearBtn.className).toContain("hover:border-rose-300");
    expect(clearBtn.className).toContain("dark:hover:border-rose-800");
    assertDomTenLayerSolid(document.body);

    fireEvent.click(clearBtn);
    expect(noteBtn).toHaveTextContent("My Note");
  });

  // 20
  it("20. guards blank tickers, switches active section pill solid ring on click, and preserves mobile wrap safety with 0 nested interactives", async () => {
    const emptyView = render(<TickerDeskJumpBar ticker="   " />);
    expect(
      screen.queryByTestId("ticker-desk-jump-bar"),
    ).not.toBeInTheDocument();
    emptyView.unmount();

    const targetEl = document.createElement("section");
    targetEl.id = "trade-discipline-planner";
    targetEl.scrollIntoView = vi.fn();
    document.body.appendChild(targetEl);

    try {
      await act(async () => {
        render(
          <TickerDeskJumpBar
            ticker="NVDA"
            leadCardId={23101}
            onOpenBuyCheck={vi.fn()}
          />,
        );
      });

      const bar = screen.getByTestId("ticker-desk-jump-bar");
      expect(bar.className).toContain("min-w-0");
      expect(bar.className).toContain("max-w-full");

      const sectionsRow = within(bar).getByTestId("jump-bar-sections-row");
      expect(sectionsRow.className).toContain("flex-wrap");

      const tradePlanPill = within(bar).getByTestId(
        "jump-bar-pill-trade-discipline-planner",
      );
      fireEvent.click(tradePlanPill);

      expect(tradePlanPill).toHaveAttribute("data-active", "true");
      expect(tradePlanPill).toHaveAttribute("aria-current", "location");
      expect(tradePlanPill.className).toContain("ring-1");
      expect(tradePlanPill.className).toContain("ring-[var(--al-gold)]");

      assertDomTenLayerSolid(bar);
    } finally {
      targetEl.remove();
    }
  });
});
