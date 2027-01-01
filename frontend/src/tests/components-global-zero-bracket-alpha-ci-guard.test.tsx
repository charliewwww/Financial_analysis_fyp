/**
 * MarketPulse Cycle 237 — Track 237C (`341st` Vitest Suite, EXACTLY `20` tests):
 * PERMANENT GLOBAL `frontend/src/components/` ZERO-BRACKET-ALPHA & ZERO-ANY-NON-SCRIM-ALPHA
 * CI GUARD Across ALL `91+` Component Files (`91 / 91` files) + Complete 11-Layer Repo-Wide
 * CI Hygiene Fortress (`>= 122` files) + Final 3 Components Solid Editorial Craft & Behavioral
 * RTL Coverage (`CitationDrawer.tsx`, `HorizonCalls.tsx`, `BuyRealityCheckModal.tsx`).
 *
 * - Block 1 — PERMANENT GLOBAL `src/components/` ZERO-ANY-ALPHA CI GUARD & Fortress (6 tests):
 *   1. PERMANENT GLOBAL `src/components/` ZERO-BRACKET-ALPHA CI GUARD: recursively walks ALL
 *      `>= 91` `.ts`/`.tsx` files under `frontend/src/components/` (incl. `ui/`, `primitives/`,
 *      `overnight/`) and asserts 100.0% ZERO bracketed `[var(...)]/NN` & `[#...]/NN` opacity
 *      modifiers (`/(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/`)
 *      (comment-stripped & raw) with non-vacuous positive & negative fixtures.
 *   2. PERMANENT GLOBAL `src/components/` ZERO-ANY-NON-SCRIM-ALPHA CI GUARD: recursively walks
 *      ALL `>= 91` `.ts`/`.tsx` files under `frontend/src/components/` and asserts 100.0% ZERO
 *      non-scrim `/NN` opacity modifiers of ANY kind (standard, semantic, OR bracketed) —
 *      permitting strictly ONLY intentional modal/drawer `bg-black/(?:45|50|55|65|70)` backdrop
 *      scrims, with non-vacuous positive & negative fixtures.
 *   3. Complete 11-Layer Repo-Wide CI Hygiene Fortress (`>= 122` files: `>= 29` `src/app/` +
 *      `>= 91` `src/components/` + `>= 2` `*.css`) verifying Layers 1–11 cleanly with
 *      non-vacuous positive & negative fixtures.
 *   4. Track 237C Final 3 Owned Components static audit (`CitationDrawer.tsx`, `HorizonCalls.tsx`,
 *      `BuyRealityCheckModal.tsx`): strictly `0` bracketed alpha & `0` non-scrim `/NN`, preserved
 *      modal/drawer scrims (`bg-black/45 dark:bg-black/65` & `bg-black/55 dark:bg-black/70`),
 *      `0` alpha tokens total on `HorizonCalls.tsx`, and crisp solid editorial replacements.
 *   5. Preserved `data-testid` contracts across `CitationDrawer`, `HorizonCalls`, and
 *      `BuyRealityCheckModal`.
 *   6. Privacy, personal-handle, & duplicate-checkmark hygiene guard across all 3 owned
 *      components and this 341st suite.
 *
 * - Block 2 — `CitationDrawer` & `ProvenanceSummaryBar` Behavioral RTL (5 tests):
 *   7. `ProvenanceSummaryBar` US (`NVDA`): metrics display, `Inspect Evidence` click callback,
 *      solid `focus-visible:ring-[var(--al-gold)]` (zero `/50`), & live zero-alpha DOM audit.
 *   8. `CitationDrawer` US (`NVDA`) portal: preserved `bg-black/45 dark:bg-black/65` scrim,
 *      SEC filing inspection, `Ask Chat on Source` solid `focus-visible:ring-[var(--al-gold)]`
 *      (zero `/50`) dispatching `openEvidenceChat`, & live DOM zero-alpha audit.
 *   9. `CitationDrawer` HKEX (`0700.HK`): HKEX filing classification, PageIndex / Verified /
 *      Has-Quote filters, `PageIndex First` & `Newest` sorting, & HKEX Ask Chat prompt.
 *  10. `CitationDrawer` Copy Quote & Copy All Citations solid emerald confirmations, zero
 *      duplicate checkmarks, and `Escape` / backdrop click close lifecycle.
 *  11. `CitationDrawer` empty search fallback (`citation-empty-state`), reset recovery, and
 *      no-URL source footer keeping solid `Ask Chat on Source` accessible.
 *
 * - Block 3 — `HorizonCalls` (`HorizonCard` & `HorizonBadges`) Behavioral RTL (4 tests):
 *  12. `HorizonCard` US (`NVDA`) 3-horizon trajectory & focus filter (`All (3)`, `S · 5d`,
 *      `M · 1–3m`, `L · 6–12m`): solid `hover:border-[var(--al-gold)]` (zero `/55`), panel
 *      focus highlight, & live zero-alpha DOM audit.
 *  13. `HorizonCard` HKEX (`0700.HK`): solid rose `Invalidated if` callout, `Ask Chat` event
 *      dispatch, `Copy Horizons` Markdown solid emerald confirmation, & `Save Note` persistence.
 *  14. `HorizonCard` ticker-change scope reset without stale focus & single-horizon compact
 *      layout hiding the multi-horizon filter strip cleanly.
 *  15. `HorizonBadges` compact US & HKEX stance badges (`BUY` / `HOLD` / `AVOID`), empty
 *      `null` guard, & live DOM audit.
 *
 * - Block 4 — `BuyRealityCheckModal` Behavioral RTL & Integrated Smoke Audit (5 tests):
 *  16. `BuyRealityCheckModal` US (`NVDA`) `GO` flow: preserved `bg-black/55 dark:bg-black/70`
 *      scrim, solid `divide-y divide-[var(--al-outline)]` criteria list (zero `/75`), 5 gate
 *      checks, budget preset interaction, & live DOM zero-alpha audit.
 *  17. `BuyRealityCheckModal` HKEX (`0700.HK`) `DO_NOT_CHASE` flow: board-lot floor, custom
 *      pullback limit + official Rule 501 tick snap, `Flags Only` toggle, & `Ask Chat` flags
 *      interrogation event dispatch.
 *  18. `BuyRealityCheckModal` `Hide $` privacy mask (`••••` DOM & `[Hidden]` Markdown),
 *      `Pin` watchlist toggle, & Pre-Buy Portfolio Impact sector/cash guard.
 *  19. `BuyRealityCheckModal` execution actions (`Set Pullback Alert`, `Log Plan`, `Save Note`,
 *      `Copy`) updating stores with solid emerald confirmations & zero duplicate checkmarks.
 *  20. Integrated 3-component workspace smoke audit (`ProvenanceSummaryBar` + `CitationDrawer` +
 *      `HorizonCard` + `BuyRealityCheckModal`): preserved scrims, 100% zero non-scrim alpha
 *      in `document.body`, and zero nested interactive controls (`a button, button a`).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import {
  CitationDrawer,
  ProvenanceSummaryBar,
  type RichSource,
} from "@/components/CitationDrawer";
import { HorizonBadges, HorizonCard } from "@/components/HorizonCalls";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import type { HorizonMap } from "@/types/api";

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

// ── Global CI Guard Constants & Hygiene Scanners ─────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const CITATION_DRAWER_PATH = path.join(COMPONENTS_ROOT, "CitationDrawer.tsx");
const HORIZON_CALLS_PATH = path.join(COMPONENTS_ROOT, "HorizonCalls.tsx");
const BUY_REALITY_MODAL_PATH = path.join(
  COMPONENTS_ROOT,
  "BuyRealityCheckModal.tsx",
);

const OWNED_COMPONENT_RELS = [
  "CitationDrawer.tsx",
  "HorizonCalls.tsx",
  "BuyRealityCheckModal.tsx",
] as const;

const OWNED_COMPONENT_PATHS = [
  CITATION_DRAWER_PATH,
  HORIZON_CALLS_PATH,
  BUY_REALITY_MODAL_PATH,
] as const;

const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "components-global-zero-bracket-alpha-ci-guard.test.tsx",
);

// PERMANENT GLOBAL `src/components/` ZERO-BRACKET-ALPHA REGEX:
const GLOBAL_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;

// PERMANENT GLOBAL `src/components/` ZERO-ANY-NON-SCRIM-ALPHA REGEX:
const GLOBAL_ANY_ALPHA_UTILITY_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2})\b/g;

// Strictly ONLY intentional modal/drawer dark backdrop scrims allowed:
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

// Complete 11-Layer Repo-Wide CI Hygiene Fortress Patterns:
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
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const LAYER_11_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/;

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

function scanAnyAlphaAcrossFiles(
  files: readonly string[],
  options?: { stripComments?: boolean; baseDir?: string },
): {
  violations: string[];
  scrimTokens: string[];
  scrimFiles: Set<string>;
} {
  const violations: string[] = [];
  const scrimTokens: string[] = [];
  const scrimFiles = new Set<string>();
  const shouldStrip = options?.stripComments ?? true;
  const baseDir = options?.baseDir ?? COMPONENTS_ROOT;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(baseDir, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      for (const match of line.matchAll(GLOBAL_ANY_ALPHA_UTILITY_RE)) {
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

function assertDomZeroAlphaAndClean(
  root: HTMLElement,
  options?: { allowBackdropScrim?: boolean },
): void {
  const allowScrim = options?.allowBackdropScrim ?? false;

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
    expect(cls).not.toMatch(GLOBAL_BRACKET_ALPHA_RE);
    expect(cls).not.toMatch(LAYER_11_BORDER_RING_DIVIDE_RE);

    for (const match of cls.matchAll(GLOBAL_ANY_ALPHA_UTILITY_RE)) {
      const token = match[1] ?? "";
      if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(
        `Unexpected non-scrim alpha token "${token}" in DOM class "${cls}"`,
      );
    }
  }
}

function readStoredLevelAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LevelAlertRule[]) : [];
  } catch {
    return [];
  }
}

// ── Shared Domain Fixtures (US & HKEX) ───────────────────────────────────────

const US_SOURCES: RichSource[] = [
  {
    id: "nvda-10q-1",
    url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-q1-fy27-10q.htm",
    title: "NVIDIA Q1 FY2027 Form 10-Q",
    domain: "sec.gov",
    source_type: "sec_filing",
    section_path: "Part I > Item 2 > Data Center",
    page_number: 14,
    quote:
      "Data Center revenue rose 42% year-over-year on Blackwell rack deployments.",
    retrieval_method: "page_index",
    published: "2026-05-28",
    verified: true,
  },
  {
    id: "nvda-news-2",
    url: "https://www.reuters.com/technology/nvda-blackwell-demand-2026",
    title: "Hyperscalers raise AI infrastructure capex guidance",
    domain: "reuters.com",
    source_type: "web_news",
    summary: "Cloud capex budgets expanded 18% ahead of Q3 rack ramps.",
    retrieval_method: "hybrid_rrf",
    published: "2026-06-12",
    verified: true,
  },
  {
    id: "nvda-mem-3",
    url: "",
    title: "Prior Desk Thesis Memory — Q4 Margin Check",
    domain: "memory.internal",
    source_type: "agent_memory",
    retrieval_method: "episodic_memory",
    published: "2026-04-02",
    verified: false,
  },
];

const HKEX_SOURCES: RichSource[] = [
  {
    id: "hk-0700-interim",
    url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
    title: "Tencent Holdings 0700.HK Interim Results Announcement",
    domain: "hkexnews.hk",
    source_type: "hkex_filing",
    section_path: "Management Discussion > Online Advertising",
    page_number: 8,
    quote:
      "WeChat Video Accounts AI ad targeting lifted gross margin to 54.2%.",
    retrieval_method: "page_index",
    published: "2026-08-14",
    verified: true,
  },
  {
    id: "hk-0700-quote",
    url: "https://finance.yahoo.com/quote/0700.HK",
    title: "0700.HK Live HKEX Tape Snapshot",
    domain: "finance.yahoo.com",
    source_type: "market_snapshot",
    summary: "Daily turnover HK$9.8B with southbound net inflow.",
    retrieval_method: "live_snapshot",
    published: "2026-08-19",
    verified: true,
  },
];

const US_HORIZONS: HorizonMap = {
  short: {
    stance: "HOLD",
    conviction: 3,
    why: "Extended above 20d SMA ahead of supplier check [SOURCE: 10-Q p.14].",
    invalidated_if: "Daily close below $180.00 breaks 50d trend support.",
  },
  medium: {
    stance: "BUY",
    conviction: 4,
    why: "Blackwell rack shipments compound datacenter gross profit.",
    invalidated_if: "Hyperscaler capex revisions turn negative.",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    why: "CUDA software moat sustains sovereign and enterprise AI demand.",
    invalidated_if: "Custom ASIC adoption erodes training share below 65%.",
  },
};

const HKEX_HORIZONS: HorizonMap = {
  short: {
    stance: "BUY",
    conviction: 4,
    why: "Daily buyback pace cushions HKEX pullbacks [SOURCE: HKEX Filing p.8].",
    invalidated_if: "Southbound outflows exceed HK$5B/week.",
  },
  long: {
    stance: "BUY",
    conviction: 5,
    why: "WeChat mini-shop and AI ad load drive high-margin cash flow.",
    invalidated_if: "Domestic gaming monetization cap tightens.",
  },
};

beforeEach(() => {
  vi.useRealTimers();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PERMANENT GLOBAL src/components/ ZERO-ANY-ALPHA CI GUARD (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — PERMANENT GLOBAL src/components/ Zero-Bracket-Alpha & Zero-Any-Alpha CI Guard (6 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...componentFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  // 1
  it("1. PERMANENT GLOBAL src/components/ ZERO-BRACKET-ALPHA CI GUARD: enforces 100.0% ZERO bracketed [var(...)]/NN & [#...]/NN opacity modifiers across ALL >= 91 component files", () => {
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);

    const relSet = new Set(
      componentFiles.map((filePath) =>
        path.relative(COMPONENTS_ROOT, filePath).replace(/\\/g, "/"),
      ),
    );
    for (const ownedRel of OWNED_COMPONENT_RELS) {
      expect(relSet.has(ownedRel), `Expected ${ownedRel} in components/`).toBe(
        true,
      );
    }
    expect(Array.from(relSet).some((r) => r.startsWith("ui/"))).toBe(true);
    expect(Array.from(relSet).some((r) => r.startsWith("primitives/"))).toBe(
      true,
    );
    expect(Array.from(relSet).some((r) => r.startsWith("overnight/"))).toBe(
      true,
    );

    // Non-vacuous positive (disallowed) fixtures
    const disallowedSamples = [
      "focus-visible:ring-[var(--al-gold)]/50",
      "hover:border-[var(--al-gold)]/55",
      "divide-[var(--al-outline)]/75",
      "bg-[var(--al-surface)]/80",
      "text-[#7c5a00]/85",
      "shadow-[var(--al-gold)]/30",
      "outline-[var(--al-gold)]/40",
      "decoration-[#7c5a00]/60",
      "placeholder:text-[#7c5a00]/65",
      "from-[#0f172a]/40",
      "via-[var(--al-gold)]/20",
      "to-[#161e2e]/90",
    ];
    for (const sample of disallowedSamples) {
      expect(
        GLOBAL_BRACKET_ALPHA_RE.test(sample),
        `Expected GLOBAL_BRACKET_ALPHA_RE to flag "${sample}"`,
      ).toBe(true);
    }

    // Non-vacuous negative (allowed solid & scrim) fixtures
    const allowedSamples = [
      "focus-visible:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "divide-y divide-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
      "bg-black/45 dark:bg-black/65",
      "bg-black/55 dark:bg-black/70",
      "top-1/2 -translate-y-1/2",
    ];
    for (const sample of allowedSamples) {
      expect(
        GLOBAL_BRACKET_ALPHA_RE.test(sample),
        `Expected GLOBAL_BRACKET_ALPHA_RE to allow "${sample}"`,
      ).toBe(false);
    }

    const strippedViolations = scanFilesLineByLine(
      componentFiles,
      GLOBAL_BRACKET_ALPHA_RE,
      { stripComments: true, baseDir: COMPONENTS_ROOT },
    );
    const rawViolations = scanFilesLineByLine(
      componentFiles,
      GLOBAL_BRACKET_ALPHA_RE,
      { stripComments: false, baseDir: COMPONENTS_ROOT },
    );

    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 2
  it("2. PERMANENT GLOBAL src/components/ ZERO-ANY-NON-SCRIM-ALPHA CI GUARD: enforces 100.0% ZERO non-scrim /NN opacity modifiers of ANY kind across ALL >= 91 component files", () => {
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);

    // Non-vacuous proof that ANY non-scrim alpha (standard, semantic, OR bracketed) is flagged
    const badTokens = [
      "bg-emerald-500/15",
      "dark:bg-rose-950/60",
      "bg-white/80",
      "bg-muted/50",
      "bg-[var(--al-surface)]/80",
      "border-rose-500/40",
      "hover:border-[var(--al-gold)]/55",
      "focus-visible:ring-[var(--al-gold)]/50",
      "ring-ring/50",
      "divide-[var(--al-outline)]/75",
      "text-slate-600/80",
      "placeholder:text-[#7c5a00]/65",
      "from-slate-900/40",
      "bg-black/40",
      "bg-black/80",
      "hover:bg-black/45",
    ];
    for (const token of badTokens) {
      const matches = Array.from(
        ` ${token} `.matchAll(GLOBAL_ANY_ALPHA_UTILITY_RE),
      ).map((m) => m[1] ?? "");
      expect(
        matches.length,
        `Expected GLOBAL_ANY_ALPHA_UTILITY_RE to match "${token}"`,
      ).toBeGreaterThanOrEqual(1);
      expect(
        ALLOWED_BACKDROP_SCRIM_RE.test(matches[0] ?? ""),
        `Expected "${token}" NOT to pass scrim allowlist`,
      ).toBe(false);
    }

    // Non-vacuous proof that ONLY intentional backdrop scrims pass allowlist
    for (const scrim of [
      "bg-black/45",
      "bg-black/50",
      "bg-black/55",
      "dark:bg-black/65",
      "dark:bg-black/70",
    ]) {
      expect(ALLOWED_BACKDROP_SCRIM_RE.test(scrim)).toBe(true);
    }

    const strippedAudit = scanAnyAlphaAcrossFiles(componentFiles, {
      stripComments: true,
      baseDir: COMPONENTS_ROOT,
    });
    const rawAudit = scanAnyAlphaAcrossFiles(componentFiles, {
      stripComments: false,
      baseDir: COMPONENTS_ROOT,
    });

    expect(strippedAudit.violations).toEqual([]);
    expect(rawAudit.violations).toEqual([]);
    expect(strippedAudit.scrimFiles.size).toBeGreaterThanOrEqual(10);
    expect(strippedAudit.scrimTokens.length).toBeGreaterThanOrEqual(20);
    expect(strippedAudit.scrimFiles.has("CitationDrawer.tsx")).toBe(true);
    expect(strippedAudit.scrimFiles.has("BuyRealityCheckModal.tsx")).toBe(true);
    expect(strippedAudit.scrimFiles.has("HorizonCalls.tsx")).toBe(false);
  });

  // 3
  it("3. verifies Complete 11-Layer Repo-Wide CI Hygiene Fortress integrity across ALL >= 122 frontend files (app + components + css)", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuous positive checks for Layers 1–11
    expect(
      COLOR_MIX_RE.test(
        `${["color", "mix"].join("-")}(in srgb, white 50%, transparent)`,
      ),
    ).toBe(true);
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`),
    ).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(LAYER_11_BORDER_RING_DIVIDE_RE.test("border-rose-500/40")).toBe(
      true,
    );

    // Layers 1–9 + Layer 11 repo-wide scans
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
    expect(
      scanFilesLineByLine(allTsFiles, LAYER_11_BORDER_RING_DIVIDE_RE, {
        stripComments: true,
      }),
    ).toEqual([]);

    // Layer 10: repo-wide strictly ONLY intentional modal/drawer dark backdrop scrims
    const layer10 = scanRepoForNonScrimBgAlpha(allTsFiles, {
      stripComments: true,
    });
    expect(layer10.violations).toEqual([]);
    expect(layer10.scrimCount).toBeGreaterThanOrEqual(20);
  });

  // 4
  it("4. verifies final 3 Track 237C components have 0 bracketed alpha, 0 non-scrim /NN, preserved scrims, and crisp solid editorial tokens", () => {
    const citationSrc = fs.readFileSync(CITATION_DRAWER_PATH, "utf8");
    const horizonSrc = fs.readFileSync(HORIZON_CALLS_PATH, "utf8");
    const modalSrc = fs.readFileSync(BUY_REALITY_MODAL_PATH, "utf8");

    const citationAudit = scanAnyAlphaAcrossFiles([CITATION_DRAWER_PATH], {
      stripComments: false,
    });
    const horizonAudit = scanAnyAlphaAcrossFiles([HORIZON_CALLS_PATH], {
      stripComments: false,
    });
    const modalAudit = scanAnyAlphaAcrossFiles([BUY_REALITY_MODAL_PATH], {
      stripComments: false,
    });

    expect(citationAudit.violations).toEqual([]);
    expect(citationAudit.scrimTokens).toEqual([
      "bg-black/45",
      "dark:bg-black/65",
    ]);

    expect(horizonAudit.violations).toEqual([]);
    expect(horizonAudit.scrimTokens).toEqual([]);

    expect(modalAudit.violations).toEqual([]);
    expect(modalAudit.scrimTokens).toEqual(["bg-black/55", "dark:bg-black/70"]);

    // Verify exact solid editorial replacements took effect
    expect(citationSrc).not.toContain("focus-visible:ring-[var(--al-gold)]/50");
    expect(citationSrc).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(citationSrc).toContain("bg-black/45 dark:bg-black/65");

    expect(horizonSrc).not.toContain("hover:border-[var(--al-gold)]/55");
    expect(horizonSrc).toContain("hover:border-[var(--al-gold)]");

    expect(modalSrc).not.toContain("divide-[var(--al-outline)]/75");
    expect(modalSrc).toContain("divide-y divide-[var(--al-outline)]");
    expect(modalSrc).toContain("bg-black/55 dark:bg-black/70");
  });

  // 5
  it("5. preserves critical data-testid contracts across CitationDrawer, HorizonCalls, and BuyRealityCheckModal", () => {
    const citationSrc = fs.readFileSync(CITATION_DRAWER_PATH, "utf8");
    const horizonSrc = fs.readFileSync(HORIZON_CALLS_PATH, "utf8");
    const modalSrc = fs.readFileSync(BUY_REALITY_MODAL_PATH, "utf8");

    for (const id of [
      "provenance-summary-bar",
      "provenance-inspect-btn",
      "citation-drawer-backdrop",
      "citation-inspected-card",
      "citation-inspected-copy-quote-btn",
      "citation-ask-chat-btn",
      "citation-copy-all-btn",
      "citation-verified-only-btn",
      "citation-filter-pageindex",
      "citation-has-quote-btn",
      "citation-sort-group",
      "citation-empty-state",
      "citation-source-row",
    ]) {
      expect(citationSrc).toContain(`data-testid="${id}"`);
    }

    for (const id of [
      "horizon-card",
      "horizon-copy-btn",
      "horizon-save-note-btn",
      "horizon-focus-filter",
      "horizon-filter-all",
      "horizon-panels-grid",
    ]) {
      expect(horizonSrc).toContain(`data-testid="${id}"`);
    }

    for (const id of [
      "buy-reality-check-backdrop",
      "buy-reality-check-modal",
      "buy-check-privacy-btn",
      "buy-check-pin-btn",
      "buy-check-verdict",
      "buy-check-pullback-strip",
      "buy-check-criteria",
      "buy-check-flags-only-btn",
      "buy-check-arm-trap-btn",
      "buy-check-log-plan-btn",
      "buy-check-save-note-btn",
      "buy-check-copy-btn",
      "buy-check-ask-flags-btn",
    ]) {
      expect(modalSrc).toContain(`data-testid="${id}"`);
    }
  });

  // 6
  it("6. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across all 3 owned components and this 341st suite", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\desk`).toContain(FORBIDDEN_WIN_PATH);
    expect(`glyph ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...OWNED_COMPONENT_PATHS, SELF_SUITE_PATH]) {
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
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — CitationDrawer & ProvenanceSummaryBar Behavioral RTL (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — CitationDrawer & ProvenanceSummaryBar Behavioral RTL (5 tests)", () => {
  // 7
  it("7. ProvenanceSummaryBar (US NVDA): renders solid metrics, solid focus-visible:ring-[var(--al-gold)] on Inspect Evidence, and triggers onInspect", () => {
    const onInspect = vi.fn();
    const { container } = render(
      <ProvenanceSummaryBar
        sources={US_SOURCES}
        ragMetadata={{ page_index_hits: 1, hybrid_hits: 1, memory_hits: 1 }}
        onInspect={onInspect}
      />,
    );

    const bar = screen.getByTestId("provenance-summary-bar");
    expect(within(bar).getByText("Verified Citations")).toBeInTheDocument();
    expect(within(bar).getByText("2")).toBeInTheDocument();

    const inspectBtn = screen.getByTestId("provenance-inspect-btn");
    expect(inspectBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(inspectBtn.className).not.toContain("/50");

    fireEvent.click(inspectBtn);
    expect(onInspect).toHaveBeenCalledTimes(1);

    assertDomZeroAlphaAndClean(container);
  });

  // 8
  it("8. CitationDrawer (US NVDA): opens over preserved bg-black/45 dark:bg-black/65 scrim, renders solid Ask Chat on Source focus ring, and dispatches openEvidenceChat", () => {
    const received: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      received.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <CitationDrawer
          open
          onClose={vi.fn()}
          sources={US_SOURCES}
          activeSourceId="nvda-10q-1"
          ticker="NVDA"
        />,
      );

      const backdrop = screen.getByTestId("citation-drawer-backdrop");
      expect(backdrop.className).toContain("bg-black/45");
      expect(backdrop.className).toContain("dark:bg-black/65");

      const inspected = screen.getByTestId("citation-inspected-card");
      expect(inspected).toHaveTextContent("NVIDIA Q1 FY2027 Form 10-Q");
      expect(inspected).toHaveTextContent("p. 14");

      const askBtn = within(inspected).getByTestId("citation-ask-chat-btn");
      expect(askBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(askBtn.className).not.toContain("/50");

      fireEvent.click(askBtn);
      expect(received).toHaveLength(1);
      expect(received[0]?.ticker).toBe("NVDA");
      expect(received[0]?.prompt).toContain("NVIDIA Q1 FY2027 Form 10-Q");

      assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  // 9
  it("9. CitationDrawer (HKEX 0700.HK): classifies HKEX filing under PageIndex, filters & sorts cleanly, and dispatches HKEX Ask Chat prompt", () => {
    const received: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      received.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <CitationDrawer
          open
          onClose={vi.fn()}
          sources={HKEX_SOURCES}
          activeSourceId="hk-0700-interim"
          ticker="0700.HK"
        />,
      );

      expect(screen.getAllByTestId("citation-source-row")).toHaveLength(2);

      // Sort mode switching while 2 HKEX sources are visible
      fireEvent.click(screen.getByTestId("citation-sort-newest"));
      fireEvent.click(screen.getByTestId("citation-sort-pageindex"));

      // Filter to PageIndex only -> isolates HKEX interim filing (p. 8)
      fireEvent.click(screen.getByTestId("citation-filter-pageindex"));
      const rows = screen.getAllByTestId("citation-source-row");
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveTextContent("Tencent Holdings 0700.HK");

      fireEvent.click(screen.getByTestId("citation-ask-chat-btn"));
      expect(received).toHaveLength(1);
      expect(received[0]?.ticker).toBe("0700.HK");
      expect(received[0]?.prompt).toContain("p. 8");

      assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  // 10
  it("10. CitationDrawer: copies inspected quote & full citation bundle with solid emerald feedback and closes cleanly on Escape / backdrop click", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const onClose = vi.fn();

    render(
      <CitationDrawer
        open
        onClose={onClose}
        sources={US_SOURCES}
        activeSourceId="nvda-10q-1"
        ticker="NVDA"
      />,
    );

    const copyQuoteBtn = screen.getByTestId("citation-inspected-copy-quote-btn");
    fireEvent.click(copyQuoteBtn);
    await waitFor(() => {
      expect(copyQuoteBtn).toHaveTextContent("Copied");
    });
    expect(writeTextMock).toHaveBeenCalledTimes(1);

    const copyAllBtn = screen.getByTestId("citation-copy-all-btn");
    fireEvent.click(copyAllBtn);
    await waitFor(() => {
      expect(copyAllBtn).toHaveTextContent("Copied");
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0]?.[0]).toContain(
      "Grounded Citation Provenance Ledger",
    );

    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.mouseDown(screen.getByTestId("citation-drawer-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  // 11
  it("11. CitationDrawer: handles empty search state & no-URL memory source while keeping solid Ask Chat footer and zero nested interactives", () => {
    render(
      <CitationDrawer
        open
        onClose={vi.fn()}
        sources={US_SOURCES}
        activeSourceId="nvda-mem-3"
        ticker="NVDA"
      />,
    );

    const inspected = screen.getByTestId("citation-inspected-card");
    expect(within(inspected).getByTestId("citation-ask-chat-btn")).toBeInTheDocument();
    expect(
      within(inspected).queryByRole("link", { name: /open original source/i }),
    ).toBeNull();

    const searchInput = screen.getByLabelText("Filter sources");
    fireEvent.change(searchInput, { target: { value: "zzzz-no-such-filing" } });
    expect(screen.getByTestId("citation-empty-state")).toBeInTheDocument();
    expect(screen.queryAllByTestId("citation-source-row")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(screen.getAllByTestId("citation-source-row")).toHaveLength(3);

    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — HorizonCalls (`HorizonCard` & `HorizonBadges`) RTL (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — HorizonCalls (HorizonCard & HorizonBadges) Behavioral RTL (4 tests)", () => {
  // 12
  it("12. HorizonCard (US NVDA): renders solid hover:border-[var(--al-gold)] focus filter pills (zero /55), switches focused horizon cleanly, and passes zero-alpha DOM audit", () => {
    const { container } = render(
      <HorizonCard horizons={US_HORIZONS} ticker="NVDA" />,
    );

    const filterGroup = screen.getByTestId("horizon-focus-filter");
    const allBtn = within(filterGroup).getByTestId("horizon-filter-all");
    const shortBtn = within(filterGroup).getByTestId("horizon-filter-short");
    const longBtn = within(filterGroup).getByTestId("horizon-filter-long");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(shortBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(shortBtn.className).not.toContain("/55");
    expect(longBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(longBtn.className).not.toContain("/55");

    // Focus short horizon -> inactive All pill gets solid hover:border-[var(--al-gold)]
    fireEvent.click(shortBtn);
    expect(shortBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(allBtn.className).not.toContain("/55");
    expect(screen.getByTestId("horizon-panel-short")).toHaveAttribute(
      "data-focused",
      "true",
    );
    expect(screen.queryByTestId("horizon-panel-long")).toBeNull();

    fireEvent.click(allBtn);
    expect(screen.getByTestId("horizon-panel-long")).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  // 13
  it("13. HorizonCard (HKEX 0700.HK): dispatches Ask Chat on invalidation, copies Markdown matrix, and saves ticker note with solid emerald confirmation", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const received: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      received.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { container } = render(
        <HorizonCard horizons={HKEX_HORIZONS} ticker="0700.HK" />,
      );

      expect(screen.getByTestId("horizon-invalidation-short")).toHaveTextContent(
        "Southbound outflows exceed HK$5B/week.",
      );
      fireEvent.click(screen.getByTestId("horizon-ask-invalidation-short"));
      expect(received).toHaveLength(1);
      expect(received[0]?.ticker).toBe("0700.HK");

      const copyBtn = screen.getByTestId("horizon-copy-btn");
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(copyBtn).toHaveAttribute("data-copied", "true");
        expect(copyBtn).toHaveTextContent("Copied");
      });
      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copySpy.mock.calls[0]?.[0]).toContain("0700.HK");

      const saveBtn = screen.getByTestId("horizon-save-note-btn");
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved Note");
      expect(getTickerNote("0700.HK")?.note).toContain("0700.HK");

      assertDomZeroAlphaAndClean(container);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  // 14
  it("14. HorizonCard: resets focus cleanly on ticker change and hides focus strip when only 1 horizon is populated", () => {
    const { container, rerender } = render(
      <HorizonCard horizons={US_HORIZONS} ticker="NVDA" />,
    );

    fireEvent.click(screen.getByTestId("horizon-filter-medium"));
    expect(screen.queryByTestId("horizon-panel-short")).toBeNull();

    // Switching ticker resets scope to "all"
    rerender(<HorizonCard horizons={HKEX_HORIZONS} ticker="0700.HK" />);
    expect(screen.getByTestId("horizon-panel-short")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-panel-long")).toBeInTheDocument();

    // Single-horizon hides filter bar cleanly
    rerender(
      <HorizonCard
        horizons={{
          long: {
            stance: "BUY",
            conviction: 5,
            why: "Compounding free cash flow.",
          },
        }}
        ticker="MSFT"
      />,
    );
    expect(screen.queryByTestId("horizon-focus-filter")).toBeNull();
    expect(screen.getByTestId("horizon-panel-long")).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  // 15
  it("15. HorizonBadges: renders compact US & HKEX stance badges with solid borders and returns null when horizons are empty", () => {
    const { container, rerender } = render(
      <HorizonBadges
        horizons={{
          short: { stance: "AVOID", conviction: 2, why: "Overbought" },
          medium: { stance: "HOLD", conviction: 3, why: "Rangebound" },
          long: { stance: "BUY", conviction: 5, why: "Structural AI leader" },
        }}
      />,
    );

    expect(screen.getByText("S")).toBeInTheDocument();
    expect(screen.getByText("M")).toBeInTheDocument();
    expect(screen.getByText("L")).toBeInTheDocument();
    assertDomZeroAlphaAndClean(container);

    rerender(<HorizonBadges horizons={null} />);
    expect(container.firstChild).toBeNull();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — BuyRealityCheckModal RTL & Integrated Smoke Audit (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — BuyRealityCheckModal Behavioral RTL & Integrated Smoke Audit (5 tests)", () => {
  // 16
  it("16. BuyRealityCheckModal (US NVDA GO): preserves bg-black/55 dark:bg-black/70 scrim, uses solid divide-[var(--al-outline)] (zero /75), and handles budget presets cleanly", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA Corp."
        spot={182}
        sma20={180}
        sma50={170}
        stop={170}
        target={220}
        consensusSignal="BULLISH"
        evidencePct={92}
        daysToEarnings={42}
        initialBudget={5_000}
      />,
    );

    const backdrop = screen.getByTestId("buy-reality-check-backdrop");
    expect(backdrop.className).toContain("bg-black/55");
    expect(backdrop.className).toContain("dark:bg-black/70");

    expect(screen.getByTestId("buy-check-verdict")).toHaveTextContent("GO");

    const criteria = screen.getByTestId("buy-check-criteria");
    const list = within(criteria).getByRole("list");
    expect(list.className).toContain("divide-y");
    expect(list.className).toContain("divide-[var(--al-outline)]");
    expect(list.className).not.toContain("/75");

    for (const id of ["chase", "rr", "event", "lot", "desk"] as const) {
      expect(within(criteria).getByTestId(`buy-check-row-${id}`)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByTestId("buy-check-preset-10000"));
    expect(screen.getByTestId("buy-check-budget-input")).toHaveValue(10000);

    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
  });

  // 17
  it("17. BuyRealityCheckModal (HKEX 0700.HK DO_NOT_CHASE): supports Rule 501 custom limit tick-snap, Flags Only filter, and Ask Chat flags interrogation", () => {
    const received: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      received.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <BuyRealityCheckModal
          open
          onClose={vi.fn()}
          ticker="0700.HK"
          companyName="Tencent Holdings"
          spot={540}
          sma20={495}
          sma50={475}
          stop={485}
          target={580}
          consensusSignal="BULLISH"
          evidencePct={88}
          daysToEarnings={9}
          initialBudget={100_000}
        />,
      );

      expect(screen.getByTestId("buy-check-verdict")).toHaveTextContent(
        "DO NOT CHASE",
      );

      // Switch to Custom Pullback Limit with off-tick HKEX price (502.33 -> snaps to HKEX 0.50 tick)
      fireEvent.click(screen.getByTestId("buy-check-limit-preset-custom"));
      const customInput = screen.getByTestId("buy-check-custom-limit-input");
      fireEvent.change(customInput, { target: { value: "502.33" } });
      const snapBtn = screen.getByTestId("buy-check-custom-snap-tick-btn");
      fireEvent.click(snapBtn);
      expect(customInput).toHaveValue("502.00");

      // Toggle Flags Only criteria filter
      const flagsBtn = screen.getByTestId("buy-check-flags-only-btn");
      fireEvent.click(flagsBtn);
      expect(flagsBtn).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("buy-check-row-chase")).toBeInTheDocument();
      expect(screen.getByTestId("buy-check-row-event")).toBeInTheDocument();

      // Dispatch Ask Chat on Flags
      fireEvent.click(screen.getByTestId("buy-check-ask-flags-btn"));
      expect(received).toHaveLength(1);
      expect(received[0]?.ticker).toBe("0700.HK");
      expect(received[0]?.prompt).toContain("0700.HK");

      assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  // 18
  it("18. BuyRealityCheckModal: masks dollar amounts with Hide $, toggles Pin, and displays Pre-Buy Portfolio Impact cleanly", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 40,
      avgCost: 150,
    });
    setPortfolioIdleCash({ idleCashUsd: 2_000, idleCashHkd: 30_000 });

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA Corp."
        spot={182}
        sma20={180}
        sma50={170}
        stop={170}
        target={220}
        consensusSignal="BULLISH"
        evidencePct={92}
        daysToEarnings={38}
        initialBudget={5_000}
      />,
    );

    expect(screen.getByTestId("buy-check-portfolio-impact")).toBeInTheDocument();

    // Toggle Privacy Mask (Hide $)
    const privacyBtn = screen.getByTestId("buy-check-privacy-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("buy-check-portfolio-impact")).toHaveTextContent(
      "••••",
    );

    // Copy Markdown while masked -> redacts money as [Hidden]
    fireEvent.click(screen.getByTestId("buy-check-copy-btn"));
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledTimes(1);
    });
    expect(copySpy.mock.calls[0]?.[0]).toContain("[Hidden]");

    // Toggle Pin Watchlist
    const pinBtn = screen.getByTestId("buy-check-pin-btn");
    fireEvent.click(pinBtn);
    expect(readPinnedTickers()).toContain("NVDA");

    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
  });

  // 19
  it("19. BuyRealityCheckModal: arms pullback alert, logs trade plan, saves ticker note, and copies summary with solid emerald confirmations", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA Corp."
        spot={182}
        sma20={180}
        sma50={170}
        stop={170}
        target={220}
        consensusSignal="BULLISH"
        evidencePct={92}
        daysToEarnings={42}
        initialBudget={5_000}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-arm-trap-btn"));
    expect(readStoredLevelAlerts().some((a) => a.ticker === "NVDA")).toBe(true);

    fireEvent.click(screen.getByTestId("buy-check-log-plan-btn"));
    expect(readTradeJournal().some((e) => e.ticker === "NVDA")).toBe(true);

    fireEvent.click(screen.getByTestId("buy-check-save-note-btn"));
    expect(getTickerNote("NVDA")?.note).toContain("NVDA");

    const copyBtn = screen.getByTestId("buy-check-copy-btn");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied");
    });

    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
  });

  // 20
  it("20. Integrated 3-component workspace smoke audit: CitationDrawer + HorizonCard + BuyRealityCheckModal preserve exact scrims with 0 non-scrim alpha and 0 nested interactives", () => {
    render(
      <div>
        <ProvenanceSummaryBar
          sources={US_SOURCES}
          ragMetadata={{ page_index_hits: 1, hybrid_hits: 1, memory_hits: 1 }}
          onInspect={vi.fn()}
        />
        <HorizonCard horizons={US_HORIZONS} ticker="NVDA" />
        <CitationDrawer
          open
          onClose={vi.fn()}
          sources={US_SOURCES}
          activeSourceId="nvda-10q-1"
          ticker="NVDA"
        />
        <BuyRealityCheckModal
          open
          onClose={vi.fn()}
          ticker="0700.HK"
          companyName="Tencent Holdings"
          spot={512}
          sma20={506}
          sma50={490}
          stop={485}
          target={590}
          consensusSignal="BULLISH"
          evidencePct={91}
          daysToEarnings={40}
          initialBudget={100_000}
        />
      </div>,
    );

    expect(screen.getByTestId("provenance-summary-bar")).toBeInTheDocument();
    expect(screen.getByTestId("horizon-card")).toBeInTheDocument();
    expect(screen.getByTestId("citation-drawer-backdrop")).toHaveClass(
      "bg-black/45",
      "dark:bg-black/65",
    );
    expect(screen.getByTestId("buy-reality-check-backdrop")).toHaveClass(
      "bg-black/55",
      "dark:bg-black/70",
    );

    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });
  });
});
