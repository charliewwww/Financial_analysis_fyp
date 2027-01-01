/**
 * Cycle 234 — Track 234C (`332nd` Vitest Suite, EXACTLY `20` tests):
 * PERMANENT 11th GLOBAL `frontend/src/components/` ZERO-TRANSLUCENT BORDER/RING/DIVIDE
 * CI GUARD Across ALL `91+` Component Files (`91 / 91` files) + Complete 10-Layer
 * Repo-Wide CI Hygiene Fortress (`>= 122` files) + Strict Zero-Translucent Solid
 * Editorial Verification for the Final 7 Components:
 * `KeyboardShortcuts`, `KeyboardShortcutsModal`, `AppNav`, `MobileNav`,
 * `ui/tabs`, `ui/button`, and `ui/badge`.
 *
 * - Block 1 — PERMANENT GLOBAL `src/components/` ZERO-TRANSLUCENT BORDER/RING/DIVIDE CI GUARD & Fortress (6 tests):
 *   1. PERMANENT 11th GLOBAL CI GUARD: recursively walks ALL `>= 91` `.ts`/`.tsx` files
 *      under `frontend/src/components/` (including `ui/`, `primitives/`, `overnight/`) and
 *      asserts **100.0% ZERO** matches for `/(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/`
 *      (comment-stripped & raw) with non-vacuous positive & negative fixtures.
 *   2. Complete 10-Layer Repo-Wide CI Hygiene Fortress (`>= 120` TSX/TS + `>= 2` CSS =
 *      `>= 122` files) enforcing Layers 1–10 cleanly with non-vacuous fixtures.
 *   3. Final 7 Owned Components strict zero-translucent audit: strictly `0` translucent
 *      `border/ring/divide/text/shadow/from/via/to` (including CSS var brackets
 *      `[var(--al-gold)]/NN`), `0` non-scrim `bg-<color>/NN`, `0` `.al-glass`, `0` `backdrop-blur`,
 *      and `0` `color-mix(`.
 *   4. Preserved modal/drawer dark backdrop scrims (`bg-black/45 dark:bg-black/65` on
 *      `KeyboardShortcuts` & `KeyboardShortcutsModal`; `bg-black/50 dark:bg-black/65` on
 *      `MobileNav`), `0` alpha tokens in `AppNav`/`ui/tabs`/`ui/button`/`ui/badge`, and
 *      preserved `data-testid` contracts.
 *   5. Crisp solid Light/Dark editorial tokens verified across all 7 owned components
 *      (`dark:border-rose-700`, `border-emerald-300`, `dark:border-emerald-700`,
 *      `dark:border-amber-700`, `border-[var(--al-gold)]`, `focus-visible:ring-[var(--al-gold)]`).
 *   6. Privacy, checkmark & hygiene guard: `0` private host paths, `0` personal handles,
 *      and `0` duplicate checkmarks across all 7 owned components and this 332nd suite.
 *
 * - Block 2 — `KeyboardShortcuts` & `KeyboardShortcutsModal` Behavioral RTL (5 tests):
 *   7. `KeyboardShortcuts`: `?` opens unified modal over preserved `bg-black/45 dark:bg-black/65`
 *      scrim, `/` focuses filter, zero-match renders solid `dark:border-rose-700`, layered `Esc`.
 *   8. `KeyboardShortcuts`: Copy Cheat-Sheet solid `border-emerald-300 dark:border-emerald-700`,
 *      `Open Search (⌘K)` dispatch, and `G` chord pill (`border-[var(--al-gold)]`) -> `/list`.
 *   9. `KeyboardShortcutsModal`: `?` toggle, preserved scrim, accented `<kbd>` solid
 *      `border-[var(--al-gold)]`, scope filter pills & `Reset filter` solid brushed-gold.
 *  10. `KeyboardShortcutsModal`: Copy Cheat-Sheet solid emerald confirmation, zero-match
 *      solid `dark:border-rose-700`, `Open Search (⌘K)`, and backdrop click close.
 *  11. Singleton host guarantee (`AppNav` + `KeyboardShortcuts` mounted together): strictly
 *      ONE unified modal opens on `?` with zero translucent DOM leaks & zero nested interactives.
 *
 * - Block 3 — `AppNav` & `MobileNav` Behavioral RTL (5 tests):
 *  12. `AppNav`: 5 primary links + Tools dropdown (`Engine Ready` solid `text-emerald-700 dark:text-emerald-200`,
 *      `Engine Offline` solid `border-[var(--al-gold)]` `Fix in Settings →`) + Shortcuts menu item.
 *  13. `AppNav`: Armed Price Level Alerts popover (`US` `NVDA` + `HKEX` `0700.HK` triggered)
 *      renders solid `dark:border-amber-700` `Clear Triggered`, solid gold focus rings, `Hide $`,
 *      `+ Quick Alert` creator, and full zero-translucent DOM audit.
 *  14. `MobileNav`: Slide-in drawer over preserved `bg-black/50 dark:bg-black/65` scrim,
 *      all 5 solid `border-[var(--al-gold)]` personal workspace pills, and `⌘K` search button.
 *  15. `MobileNav`: Armed US & HKEX alerts section with solid `dark:border-amber-700`
 *      `Clear Triggered`, solid emerald `Copy`, market filter, search/sort, and backdrop/`Esc` close.
 *  16. Combined `AppNav` + `MobileNav` chrome audit: zero translucent DOM classes, mobile
 *      `min-w-0` / `overflow-x-hidden` wrap safety, and zero nested interactive controls.
 *
 * - Block 4 — `ui/tabs.tsx`, `ui/button.tsx`, `ui/badge.tsx` & Integrated Smoke RTL (4 tests):
 *  17. `Tabs` (`default` & `line`, `horizontal` & `vertical`): click/keyboard switching,
 *      solid `focus-visible:border-[var(--al-gold)] focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]`,
 *      zero `ring-ring/50`.
 *  18. `Button` (all 6 variants, `disabled`, `aria-invalid`, `buttonVariants` anchor):
 *      solid gold focus ring, solid rose invalid ring, click handling, zero `ring-ring/50`.
 *  19. `Badge` (all 6 variants, `aria-invalid`, polymorphic `render` anchor, `badgeVariants`):
 *      solid gold focus ring, solid Light/Dark destructive tokens, zero `ring-ring/50`.
 *  20. Integrated 7-component interactive workspace smoke test (`Tabs` + `Button` + `Badge` +
 *      `AppNav` + `MobileNav` + `KeyboardShortcuts`) asserting 100% zero non-scrim translucent
 *      DOM tokens, zero glass/blur/color-mix, and zero nested interactives.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import Link from "next/link";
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

import { AppNav } from "@/components/AppNav";
import {
  KeyboardShortcuts,
  setKeyboardShortcutsModalOpen,
} from "@/components/KeyboardShortcuts";
import { KeyboardShortcutsModal } from "@/components/KeyboardShortcutsModal";
import { MobileNav } from "@/components/MobileNav";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  seedSampleDisciplineHistory,
} from "@/lib/discipline-streak-store";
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
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type { PipelineHealthResponse } from "@/types/api";

// ── Navigation, Link & API Mocks ─────────────────────────────────────────────

const routerMocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

const apiMocks = vi.hoisted(() => ({
  fetchMarketQuotes: vi.fn(),
  fetchPipelineHealth: vi.fn(),
}));

let mockedPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
  useRouter: () => ({
    push: routerMocks.push,
    replace: routerMocks.replace,
  }),
}));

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

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: (...args: unknown[]) =>
    apiMocks.fetchMarketQuotes(...args),
  fetchPipelineHealth: (...args: unknown[]) =>
    apiMocks.fetchPipelineHealth(...args),
}));

// ── 11-Layer CI Hygiene Fortress Constants & Scanners ────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const OWNED_COMPONENT_RELS = [
  "KeyboardShortcuts.tsx",
  "KeyboardShortcutsModal.tsx",
  "AppNav.tsx",
  "MobileNav.tsx",
  "ui/tabs.tsx",
  "ui/button.tsx",
  "ui/badge.tsx",
] as const;

const OWNED_COMPONENT_PATHS = OWNED_COMPONENT_RELS.map((rel) =>
  path.join(COMPONENTS_ROOT, ...rel.split("/")),
);

const KEYBOARD_SHORTCUTS_PATH = OWNED_COMPONENT_PATHS[0];
const KEYBOARD_SHORTCUTS_MODAL_PATH = OWNED_COMPONENT_PATHS[1];
const APP_NAV_PATH = OWNED_COMPONENT_PATHS[2];
const MOBILE_NAV_PATH = OWNED_COMPONENT_PATHS[3];
const UI_TABS_PATH = OWNED_COMPONENT_PATHS[4];
const UI_BUTTON_PATH = OWNED_COMPONENT_PATHS[5];
const UI_BADGE_PATH = OWNED_COMPONENT_PATHS[6];

const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "components-global-zero-translucent-border-ring-ci-guard.test.tsx",
);

// Layer 11 (PERMANENT GLOBAL src/components/ ZERO-TRANSLUCENT BORDER/RING/DIVIDE CI GUARD):
const LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/;

// Strict Owned-7 scanner (includes CSS-var brackets `[var(--al-gold)]/NN` + bg/text/shadow/gradient):
const OWNED_ANY_NON_BG_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:border|ring|divide|text|shadow|from|via|to|outline)-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
const OWNED_ANY_BG_ALPHA_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*bg-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2})\b/g;

// Prior 10 Permanent Repo-Wide CI Hygiene Fortress Layers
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
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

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

function assertDomElevenLayerSolid(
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
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE);
    expect(cls).not.toMatch(OWNED_ANY_NON_BG_ALPHA_RE);

    for (const match of cls.matchAll(OWNED_ANY_BG_ALPHA_RE)) {
      const token = match[1] ?? "";
      if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(`Unexpected translucent bg token "${token}" in "${cls}"`);
    }
  }
}

// ── Shared Test Fixtures & Helpers ───────────────────────────────────────────

let activeQueryClients: QueryClient[] = [];

function createTestQueryClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeQueryClients.push(qc);
  return qc;
}

function renderWithQuery(ui: React.ReactElement, qc = createTestQueryClient()) {
  return {
    qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 40,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

function seedUsAndHkAlerts(): void {
  upsertSingleLevelAlert({
    id: "NVDA:entry-below-19500",
    ticker: "NVDA",
    kind: "entry",
    label: "Pullback Entry",
    price: 195.0,
    direction: "below",
    currencyPrefix: "$",
    armedSpot: 196.4,
  });
  upsertSingleLevelAlert({
    id: "0700.HK:stop-below-51500",
    ticker: "0700.HK",
    kind: "stop",
    label: "Hard Stop",
    price: 515.0,
    direction: "below",
    currencyPrefix: "HK$",
    armedSpot: 520.0,
  });
  upsertSingleLevelAlert({
    id: "MSFT:target-above-46000",
    ticker: "MSFT",
    kind: "target",
    label: "Trim Target",
    price: 460.0,
    direction: "above",
    currencyPrefix: "$",
    armedSpot: 452.0,
  });
}

function setCommuteReviewedTickers(tickers: string[]): void {
  window.localStorage.setItem(
    getCommuteReviewedStorageKey(),
    JSON.stringify(tickers),
  );
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  mockedPathname = "/";
  routerMocks.push.mockReset();
  routerMocks.replace.mockReset();
  apiMocks.fetchMarketQuotes.mockReset();
  apiMocks.fetchPipelineHealth.mockReset();
  apiMocks.fetchMarketQuotes.mockImplementation(async (market: string) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "HKEX", currency: "HKD" },
        scanned_at: 1766656800,
        count: 1,
        rows: [
          {
            ticker: "0700.HK",
            sectors: ["HK Tech"],
            price: 510.0, // triggers <= 515.0 stop
            change_1d_pct: -1.9,
            change_1w_pct: -2.4,
            volume: 21_000_000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1766656800,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4, // approaching <= 195.0 entry
          change_1d_pct: 1.4,
          change_1w_pct: 3.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 452.0,
          change_1d_pct: 0.5,
          change_1w_pct: 1.2,
          volume: 18_000_000,
          error: null,
        },
      ],
    };
  });
  apiMocks.fetchPipelineHealth.mockResolvedValue(makeHealth());

  deskAudio.setDeskSoundEnabled(false);
  setKeyboardShortcutsModalOpen(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  document.body.style.overflow = "";
});

afterEach(() => {
  vi.useRealTimers();
  setKeyboardShortcutsModalOpen(false);
  cleanup();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PERMANENT GLOBAL src/components/ ZERO-TRANSLUCENT CI GUARD (6)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — PERMANENT GLOBAL src/components/ Zero-Translucent Border/Ring/Divide CI Guard & Fortress (6 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...componentFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  // 1
  it("1. PERMANENT 11th GLOBAL CI GUARD: enforces 100.0% ZERO translucent border/ring/divide opacity utilities across ALL >= 91 files in frontend/src/components/", () => {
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

    // Non-vacuous positive & negative regex proof
    const disallowedSamples = [
      "focus-visible:ring-ring/50",
      "dark:border-rose-500/40",
      "border-emerald-600/40",
      "dark:border-emerald-500/45",
      "dark:border-amber-500/35",
      "ring-destructive/40",
      "border-[#7c5a00]/40",
      "ring-white/70",
      "divide-slate-200/60",
    ];
    for (const sample of disallowedSamples) {
      expect(
        LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE.test(sample),
        `Expected regex to flag ${sample}`,
      ).toBe(true);
    }

    const solidSamples = [
      "border-rose-300 dark:border-rose-700",
      "border-emerald-300 dark:border-emerald-700",
      "dark:border-amber-700",
      "border-[var(--al-gold)] focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
      "divide-y divide-slate-200 dark:divide-slate-700",
      "bg-black/45 dark:bg-black/65",
    ];
    for (const sample of solidSamples) {
      expect(
        LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE.test(sample),
        `Expected regex to allow ${sample}`,
      ).toBe(false);
    }

    const strippedViolations = scanFilesLineByLine(
      componentFiles,
      LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE,
      { stripComments: true, baseDir: COMPONENTS_ROOT },
    );
    const rawViolations = scanFilesLineByLine(
      componentFiles,
      LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE,
      { stripComments: false, baseDir: COMPONENTS_ROOT },
    );

    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 2
  it("2. enforces complete 10-Layer Repo-Wide CI Hygiene Fortress integrity across ALL >= 122 frontend files (Layers 1–10)", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuous positive checks for Layers 1–10
    expect(
      COLOR_MIX_RE.test(
        `background: ${["color", "mix"].join("-")}(in srgb, white 50%, transparent)`,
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

    // Layer 10: strictly ONLY intentional modal/drawer dark backdrop scrims across all >= 120 TSX/TS files
    const layer10 = scanRepoForNonScrimBgAlpha(allTsFiles, {
      stripComments: true,
    });
    expect(layer10.violations).toEqual([]);
    expect(layer10.scrimCount).toBeGreaterThanOrEqual(10);
    expect(layer10.scrimFiles.has("components/KeyboardShortcuts.tsx")).toBe(
      true,
    );
    expect(
      layer10.scrimFiles.has("components/KeyboardShortcutsModal.tsx"),
    ).toBe(true);
    expect(layer10.scrimFiles.has("components/MobileNav.tsx")).toBe(true);
  });

  // 3
  it("3. verifies strictly 0 translucent border/ring/divide/text/shadow (incl. CSS var brackets), 0 non-scrim bg-*/NN, 0 glass/blur/color-mix across ALL 7 owned files", () => {
    // Non-vacuous check on CSS-var bracket & text-*/NN scanner
    expect(OWNED_ANY_NON_BG_ALPHA_RE.test(" border-[var(--al-gold)]/45")).toBe(
      true,
    );
    expect(
      OWNED_ANY_NON_BG_ALPHA_RE.test(" focus-visible:ring-[var(--al-gold)]/60"),
    ).toBe(true);
    expect(OWNED_ANY_NON_BG_ALPHA_RE.test(" text-emerald-700/85")).toBe(true);
    expect(OWNED_ANY_NON_BG_ALPHA_RE.test(" border-[var(--al-gold)]")).toBe(
      false,
    );

    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, OWNED_ANY_NON_BG_ALPHA_RE, {
        stripComments: false,
        baseDir: COMPONENTS_ROOT,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(
        OWNED_COMPONENT_PATHS,
        LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE,
        { stripComments: false, baseDir: COMPONENTS_ROOT },
      ),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, COLOR_MIX_RE, {
        stripComments: false,
        baseDir: COMPONENTS_ROOT,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, AL_GLASS_RE, {
        stripComments: false,
        baseDir: COMPONENTS_ROOT,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, BACKDROP_BLUR_RE, {
        stripComments: false,
        baseDir: COMPONENTS_ROOT,
      }),
    ).toEqual([]);

    for (const filePath of OWNED_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const bgMatches = Array.from(raw.matchAll(OWNED_ANY_BG_ALPHA_RE)).map(
        (m) => m[1] ?? "",
      );
      const nonScrim = bgMatches.filter(
        (token) => !ALLOWED_BACKDROP_SCRIM_RE.test(token),
      );
      expect(nonScrim, `${path.basename(filePath)} non-scrim bg-*/NN`).toEqual(
        [],
      );
    }
  });

  // 4
  it("4. preserves exact modal/drawer backdrop scrims on KeyboardShortcuts, KeyboardShortcutsModal & MobileNav, zero scrims on AppNav/ui/*, and critical data-testid contracts", () => {
    const ksSrc = fs.readFileSync(KEYBOARD_SHORTCUTS_PATH, "utf8");
    const ksmSrc = fs.readFileSync(KEYBOARD_SHORTCUTS_MODAL_PATH, "utf8");
    const appNavSrc = fs.readFileSync(APP_NAV_PATH, "utf8");
    const mobileNavSrc = fs.readFileSync(MOBILE_NAV_PATH, "utf8");
    const tabsSrc = fs.readFileSync(UI_TABS_PATH, "utf8");
    const buttonSrc = fs.readFileSync(UI_BUTTON_PATH, "utf8");
    const badgeSrc = fs.readFileSync(UI_BADGE_PATH, "utf8");

    expect(
      Array.from(ksSrc.matchAll(OWNED_ANY_BG_ALPHA_RE)).map((m) => m[1]),
    ).toEqual(["bg-black/45", "dark:bg-black/65"]);
    expect(
      Array.from(ksmSrc.matchAll(OWNED_ANY_BG_ALPHA_RE)).map((m) => m[1]),
    ).toEqual(["bg-black/45", "dark:bg-black/65"]);
    expect(
      Array.from(mobileNavSrc.matchAll(OWNED_ANY_BG_ALPHA_RE)).map((m) => m[1]),
    ).toEqual(["bg-black/50", "dark:bg-black/65"]);

    for (const [label, src] of [
      ["AppNav.tsx", appNavSrc],
      ["ui/tabs.tsx", tabsSrc],
      ["ui/button.tsx", buttonSrc],
      ["ui/badge.tsx", badgeSrc],
    ] as const) {
      expect(
        Array.from(src.matchAll(OWNED_ANY_BG_ALPHA_RE)),
        `${label} should have 0 bg-*/NN`,
      ).toEqual([]);
    }

    for (const id of [
      "keyboard-shortcuts-backdrop",
      "keyboard-shortcuts-modal",
      "shortcuts-filter-input",
      "shortcuts-scope-filter",
      "shortcuts-match-count",
      "shortcuts-copy-btn",
      "shortcuts-launch-cmdk",
    ]) {
      expect(ksSrc).toContain(`data-testid="${id}"`);
      expect(ksmSrc).toContain(`data-testid="${id}"`);
    }
    for (const id of [
      "app-nav-tools-engine-status",
      "tools-keyboard-shortcuts-btn",
      "nav-alerts-bell",
      "nav-alerts-popover",
      "nav-alerts-clear-triggered-btn",
      "nav-sound-toggle",
    ]) {
      expect(appNavSrc).toContain(`data-testid="${id}"`);
    }
    for (const id of [
      "mobile-nav-search-btn",
      "mobile-nav-personal-pills",
      "mobile-nav-alerts-section",
      "mobile-nav-alerts-clear-triggered-btn",
      "mobile-nav-alerts-copy-btn",
    ]) {
      expect(mobileNavSrc).toContain(`data-testid="${id}"`);
    }
  });

  // 5
  it("5. verifies crisp solid Light/Dark editorial replacement tokens across all 7 owned components", () => {
    const ksSrc = fs.readFileSync(KEYBOARD_SHORTCUTS_PATH, "utf8");
    const ksmSrc = fs.readFileSync(KEYBOARD_SHORTCUTS_MODAL_PATH, "utf8");
    const appNavSrc = fs.readFileSync(APP_NAV_PATH, "utf8");
    const mobileNavSrc = fs.readFileSync(MOBILE_NAV_PATH, "utf8");
    const tabsSrc = fs.readFileSync(UI_TABS_PATH, "utf8");
    const buttonSrc = fs.readFileSync(UI_BUTTON_PATH, "utf8");
    const badgeSrc = fs.readFileSync(UI_BADGE_PATH, "utf8");

    for (const src of [ksSrc, ksmSrc]) {
      expect(src).toContain("dark:border-rose-700");
      expect(src).toContain("border-emerald-300");
      expect(src).toContain("dark:border-emerald-700");
      expect(src).toContain("border-[var(--al-gold)]");
      expect(src).toContain("focus-visible:ring-[var(--al-gold)]");
    }

    expect(appNavSrc).toContain("dark:border-amber-700");
    expect(appNavSrc).toContain("text-emerald-700 dark:text-emerald-200");
    expect(appNavSrc).toContain("focus-visible:ring-[var(--al-gold)]");

    expect(mobileNavSrc).toContain("dark:border-amber-700");
    expect(mobileNavSrc).toContain("border-[var(--al-gold)]");
    expect(mobileNavSrc).toContain("focus-visible:ring-[var(--al-gold)]");

    for (const [label, src] of [
      ["ui/tabs.tsx", tabsSrc],
      ["ui/button.tsx", buttonSrc],
      ["ui/badge.tsx", badgeSrc],
    ] as const) {
      expect(src, `${label} solid gold border`).toContain(
        "focus-visible:border-[var(--al-gold)]",
      );
      expect(src, `${label} solid gold ring`).toContain(
        "focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
      );
      expect(src, `${label} zero ring-ring/50`).not.toContain("ring-ring/50");
    }
  });

  // 6
  it("6. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across all 7 owned components and this 332nd suite", () => {
    expect(`sample ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`sample ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...OWNED_COMPONENT_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — KeyboardShortcuts & KeyboardShortcutsModal BEHAVIORAL RTL (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — KeyboardShortcuts & KeyboardShortcutsModal Behavioral RTL (5 tests)", () => {
  // 7
  it("7. KeyboardShortcuts: opens unified modal on ? over preserved bg-black/45 dark:bg-black/65 scrim, focuses filter on /, renders solid dark:border-rose-700 on 0 matches, and dismisses cleanly on layered Escape", () => {
    render(<KeyboardShortcuts />);

    fireEvent.keyDown(window, { key: "?" });
    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const backdrop = screen.getByTestId("keyboard-shortcuts-backdrop");

    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");
    expect(modal.className).toContain("bg-white");
    expect(modal.className).toContain("dark:bg-[#161e2e]");

    fireEvent.keyDown(window, { key: "/" });
    const input = within(modal).getByTestId("shortcuts-filter-input");
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: "zzzz-no-hit" } });
    const counter = within(modal).getByTestId("shortcuts-match-count");
    expect(counter).toHaveTextContent("Showing 0 of 20");
    expect(counter.className).toContain("border-rose-300");
    expect(counter.className).toContain("dark:border-rose-700");

    assertDomElevenLayerSolid(modal.parentElement as HTMLElement, {
      allowBackdropScrim: true,
    });

    // Layered Escape: clears query first, second Escape closes modal
    fireEvent.keyDown(window, { key: "Escape" });
    expect(input).toHaveValue("");
    expect(screen.getByTestId("keyboard-shortcuts-modal")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();
  });

  // 8
  it("8. KeyboardShortcuts: Copy Cheat-Sheet transitions to solid emerald border, Open Search (⌘K) dispatches Cmd+K, and G -> L chord pill navigates to /list with zero translucent DOM tokens", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const cmdkEvents: KeyboardEvent[] = [];
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && e.metaKey) cmdkEvents.push(e);
    };
    document.addEventListener("keydown", onDocKey);

    try {
      render(<KeyboardShortcuts />);

      fireEvent.keyDown(window, { key: "?" });
      const modal = screen.getByTestId("keyboard-shortcuts-modal");
      const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.className).toContain("border-emerald-300");
      expect(copyBtn.className).toContain("dark:border-emerald-700");
      assertDomElevenLayerSolid(modal.parentElement as HTMLElement, {
        allowBackdropScrim: true,
      });

      // Open Search (⌘K) closes modal and dispatches meta+k
      fireEvent.click(within(modal).getByTestId("shortcuts-launch-cmdk"));
      expect(cmdkEvents).toHaveLength(1);
      expect(
        screen.queryByTestId("keyboard-shortcuts-modal"),
      ).not.toBeInTheDocument();

      // G -> L chord shows solid gold chord pill and pushes /list
      fireEvent.keyDown(document, { key: "g" });
      const chordPill = screen.getByRole("status");
      expect(chordPill.className).toContain("border-[var(--al-gold)]");
      assertDomElevenLayerSolid(chordPill);

      fireEvent.keyDown(document, { key: "l" });
      expect(routerMocks.push).toHaveBeenCalledWith("/list");
    } finally {
      document.removeEventListener("keydown", onDocKey);
    }
  });

  // 9
  it("9. KeyboardShortcutsModal: toggles on ?, preserves scrim, renders solid border-[var(--al-gold)] keycaps, scope pills, and solid brushed-gold Reset filter", () => {
    render(<KeyboardShortcutsModal />);

    fireEvent.keyDown(window, { key: "?" });
    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const backdrop = screen.getByTestId("keyboard-shortcuts-backdrop");

    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");

    // Verify accented <kbd> uses crisp solid border-[var(--al-gold)]
    const kbdNodes = Array.from(modal.querySelectorAll("kbd"));
    expect(kbdNodes.length).toBeGreaterThan(0);
    expect(
      kbdNodes.some((node) => node.className.includes("border-[var(--al-gold)]")),
    ).toBe(true);

    // Scope filter -> Blitz, then non-matching search -> solid brushed-gold Reset filter
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-blitz"));
    expect(within(modal).getByTestId("shortcuts-scope-blitz")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const input = within(modal).getByTestId("shortcuts-filter-input");
    fireEvent.change(input, { target: { value: "no-such-command" } });

    const resetBtn = within(modal).getByTestId("shortcuts-filter-reset");
    expect(resetBtn.className).toContain("border-[var(--al-gold)]");
    expect(resetBtn.className).toContain("bg-[#fef9eb]");
    expect(resetBtn.className).toContain("dark:bg-[#241d0c]");

    assertDomElevenLayerSolid(modal.parentElement as HTMLElement, {
      allowBackdropScrim: true,
    });

    fireEvent.click(resetBtn);
    expect(input).toHaveValue("");
    expect(within(modal).getByTestId("shortcuts-scope-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  // 10
  it("10. KeyboardShortcutsModal: Copy Cheat-Sheet renders solid emerald confirmation, zero-match renders solid dark:border-rose-700, and backdrop click closes cleanly", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(<KeyboardShortcutsModal />);
    fireEvent.keyDown(window, { key: "?" });
    const modal = screen.getByTestId("keyboard-shortcuts-modal");

    const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");

    const launchBtn = within(modal).getByTestId("shortcuts-launch-cmdk");
    expect(launchBtn.className).toContain("border-[var(--al-gold)]");
    expect(launchBtn.className).toContain("bg-[#fef9eb]");
    expect(launchBtn.className).toContain("dark:bg-[#241d0c]");

    fireEvent.change(within(modal).getByTestId("shortcuts-filter-input"), {
      target: { value: "zzzz-empty" },
    });
    const counter = within(modal).getByTestId("shortcuts-match-count");
    expect(counter.className).toContain("dark:border-rose-700");

    assertDomElevenLayerSolid(modal.parentElement as HTMLElement, {
      allowBackdropScrim: true,
    });

    fireEvent.click(screen.getByTestId("keyboard-shortcuts-backdrop"));
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();
  });

  // 11
  it("11. Singleton host guarantee: mounting AppNav and KeyboardShortcuts together opens strictly ONE unified modal on ? with zero translucent DOM tokens", () => {
    const { container } = renderWithQuery(
      <div>
        <AppNav />
        <KeyboardShortcuts />
      </div>,
    );

    fireEvent.keyDown(window, { key: "?" });
    const modals = screen.getAllByTestId("keyboard-shortcuts-modal");
    expect(modals).toHaveLength(1);

    assertDomElevenLayerSolid(container);
    assertDomElevenLayerSolid(modals[0].parentElement as HTMLElement, {
      allowBackdropScrim: true,
    });

    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — AppNav & MobileNav BEHAVIORAL RTL (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — AppNav & MobileNav Behavioral RTL (5 tests)", () => {
  // 12
  it("12. AppNav: renders 5 primary links and Tools dropdown across Engine Ready (solid emerald model text) & Engine Offline (solid gold Fix in Settings) with zero translucent DOM tokens", async () => {
    apiMocks.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: true, model: "qwen3.5:9b" }),
    );
    const first = renderWithQuery(<AppNav />);

    expect(screen.getAllByRole("link")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const readyMenu = screen.getByRole("menu", { name: /workspace tools/i });

    const modelEl = await within(readyMenu).findByTestId(
      "app-nav-tools-engine-model",
    );
    expect(modelEl).toHaveTextContent("qwen3.5:9b");
    expect(modelEl.className).toContain("text-emerald-700");
    expect(modelEl.className).toContain("dark:text-emerald-200");
    assertDomElevenLayerSolid(first.container);
    first.unmount();

    apiMocks.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: false, label: "Engine offline" }),
    );
    const second = renderWithQuery(<AppNav />);
    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const offlineMenu = screen.getByRole("menu", { name: /workspace tools/i });

    const fixLink = await within(offlineMenu).findByTestId(
      "app-nav-tools-engine-link",
    );
    expect(fixLink).toHaveAttribute("href", "/settings");
    expect(fixLink.className).toContain("border-[var(--al-gold)]");
    assertDomElevenLayerSolid(second.container);
  });

  // 13
  it("13. AppNav: Armed Price Level Alerts popover (US + HKEX triggered) renders solid dark:border-amber-700 Clear Triggered, Hide $ privacy mask, + Quick Alert form, and zero translucent DOM tokens", async () => {
    seedUsAndHkAlerts();
    renderWithQuery(<AppNav />);

    const bell = screen.getByTestId("nav-alerts-bell");
    fireEvent.click(bell);

    const popover = await screen.findByTestId("nav-alerts-popover");
    const clearTriggeredBtn = await within(popover).findByTestId(
      "nav-alerts-clear-triggered-btn",
    );
    expect(clearTriggeredBtn).toHaveTextContent("Clear Triggered (1)");
    expect(clearTriggeredBtn.className).toContain("dark:border-amber-700");

    // Toggle Hide $ privacy mask
    const privacyBtn = within(popover).getByTestId("nav-alerts-privacy-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(popover.textContent).toContain("••••");

    // Open + Quick Alert creator form and verify solid DOM
    fireEvent.click(within(popover).getByTestId("nav-alerts-quick-add-toggle"));
    expect(
      within(popover).getByTestId("nav-alerts-quick-add-form"),
    ).toBeInTheDocument();

    assertDomElevenLayerSolid(popover);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("nav-alerts-popover")).not.toBeInTheDocument();
  });

  // 14
  it("14. MobileNav: opens drawer over preserved bg-black/50 dark:bg-black/65 scrim, renders all 5 solid border-[var(--al-gold)] personal workspace pills, and dispatches ⌘K search cleanly", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 150,
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Blackwell margin watch");
    seedSampleDisciplineHistory();
    setCommuteReviewedTickers(["NVDA", "0700.HK"]);

    const cmdkEvents: KeyboardEvent[] = [];
    const onDocKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && e.metaKey) cmdkEvents.push(e);
    };
    document.addEventListener("keydown", onDocKey);

    try {
      const { container } = render(<MobileNav />);
      fireEvent.click(
        screen.getByRole("button", { name: /open navigation menu/i }),
      );

      const dialog = screen.getByRole("dialog", { name: "Navigation" });
      const backdrop = dialog.querySelector<HTMLButtonElement>(
        'button[aria-label="Close navigation menu"]',
      );
      expect(backdrop?.className).toContain("bg-black/50");
      expect(backdrop?.className).toContain("dark:bg-black/65");

      const pillsRow = within(dialog).getByTestId("mobile-nav-personal-pills");
      for (const pillId of [
        "mobile-nav-pill-portfolio",
        "mobile-nav-pill-pinned",
        "mobile-nav-pill-notes",
        "mobile-nav-pill-streak",
        "mobile-nav-pill-triaged",
      ]) {
        const pill = within(pillsRow).getByTestId(pillId);
        expect(pill.className).toContain("border-[var(--al-gold)]");
      }

      assertDomElevenLayerSolid(container);
      assertDomElevenLayerSolid(dialog, { allowBackdropScrim: true });

      fireEvent.click(within(dialog).getByTestId("mobile-nav-search-btn"));
      expect(cmdkEvents).toHaveLength(1);
      expect(
        screen.queryByRole("dialog", { name: "Navigation" }),
      ).not.toBeInTheDocument();
    } finally {
      document.removeEventListener("keydown", onDocKey);
    }
  });

  // 15
  it("15. MobileNav: renders US & HKEX alerts with solid dark:border-amber-700 Clear Triggered, solid emerald Copy, market/search/sort controls, and closes on Escape", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    seedUsAndHkAlerts();

    render(<MobileNav />);
    fireEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    const clearTriggeredBtn = await within(dialog).findByTestId(
      "mobile-nav-alerts-clear-triggered-btn",
    );
    expect(clearTriggeredBtn).toHaveTextContent("Clear Triggered (1)");
    expect(clearTriggeredBtn.className).toContain("dark:border-amber-700");

    // Market filter -> HKEX, sort toggle -> A-Z, and Copy -> solid emerald Copied
    fireEvent.click(within(dialog).getByTestId("mobile-nav-alerts-market-hk"));
    expect(
      within(dialog).getByTestId("mobile-nav-alerts-market-hk"),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(dialog).getByTestId("mobile-nav-alerts-market-all"));
    fireEvent.click(
      within(dialog).getByTestId("mobile-nav-alerts-sort-toggle"),
    );

    const copyBtn = within(dialog).getByTestId("mobile-nav-alerts-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("✓ Copied");
    expect(copyBtn.className).toContain("border-emerald-300");

    assertDomElevenLayerSolid(dialog, { allowBackdropScrim: true });

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Navigation" }),
    ).not.toBeInTheDocument();
  });

  // 16
  it("16. Combined AppNav + MobileNav chrome layout enforces mobile wrap safety, zero nested interactives, and zero translucent DOM tokens", async () => {
    const { container } = renderWithQuery(
      <header>
        <AppNav />
        <MobileNav />
      </header>,
    );

    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    await waitFor(() => {
      expect(
        screen.getByTestId("app-nav-tools-engine-status"),
      ).toHaveAttribute("data-engine-state", "ready");
    });

    fireEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).not.toBeNull();
    expect(drawer?.className).toContain("overflow-x-hidden");

    assertDomElevenLayerSolid(container);
    assertDomElevenLayerSolid(
      screen.getByRole("dialog", { name: "Navigation" }),
      { allowBackdropScrim: true },
    );
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — ui/tabs, ui/button, ui/badge & INTEGRATED SMOKE RTL (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — ui/tabs, ui/button, ui/badge & Integrated 7-Component Smoke RTL (4 tests)", () => {
  // 17
  it("17. Tabs: renders default & line/vertical variants with interactive switching, solid focus-visible:ring-[var(--al-gold)], and zero ring-ring/50", async () => {
    const { container } = render(
      <div>
        <Tabs defaultValue="us">
          <TabsList>
            <TabsTrigger value="us">US Equities</TabsTrigger>
            <TabsTrigger value="hk">HKEX</TabsTrigger>
          </TabsList>
          <TabsContent value="us">NVDA · MSFT coverage</TabsContent>
          <TabsContent value="hk">0700.HK · Tencent 騰訊 coverage</TabsContent>
        </Tabs>

        <Tabs defaultValue="summary" orientation="vertical">
          <TabsList variant="line" activateOnFocus>
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="audit">Audit</TabsTrigger>
          </TabsList>
          <TabsContent value="summary">Summary panel</TabsContent>
          <TabsContent value="audit">Audit panel</TabsContent>
        </Tabs>
      </div>,
    );

    const usTab = screen.getByRole("tab", { name: "US Equities" });
    const hkTab = screen.getByRole("tab", { name: "HKEX" });
    expect(usTab.className).toContain("focus-visible:border-[var(--al-gold)]");
    expect(usTab.className).toContain("focus-visible:ring-2");
    expect(usTab.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(usTab.className).not.toContain("ring-ring/50");

    fireEvent.click(hkTab);
    expect(hkTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText("0700.HK · Tencent 騰訊 coverage"),
    ).toBeInTheDocument();

    const summaryTab = screen.getByRole("tab", { name: "Summary" });
    const auditTab = screen.getByRole("tab", { name: "Audit" });
    act(() => {
      summaryTab.focus();
    });
    fireEvent.keyDown(summaryTab, { key: "ArrowDown" });
    await waitFor(() => {
      expect(auditTab).toHaveFocus();
      expect(auditTab).toHaveAttribute("aria-selected", "true");
    });

    assertDomElevenLayerSolid(container);
  });

  // 18
  it("18. Button: renders all 6 variants, disabled/aria-invalid states, and buttonVariants anchor link with solid gold focus ring and zero ring-ring/50", () => {
    const onClick = vi.fn();
    const variants = [
      "default",
      "outline",
      "secondary",
      "ghost",
      "destructive",
      "link",
    ] as const;

    const { container } = render(
      <div>
        {variants.map((variant) => (
          <Button
            key={variant}
            variant={variant}
            data-testid={`btn-${variant}`}
            onClick={variant === "default" ? onClick : undefined}
          >
            {variant}
          </Button>
        ))}
        <Button variant="outline" disabled data-testid="btn-disabled">
          Disabled
        </Button>
        <Button variant="destructive" aria-invalid="true" data-testid="btn-err">
          Invalid
        </Button>
        <Link
          href="/tickers"
          data-testid="btn-anchor"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Open Desk
        </Link>
      </div>,
    );

    for (const variant of variants) {
      const btn = screen.getByTestId(`btn-${variant}`);
      if (variant === "destructive") {
        expect(btn.className).toContain("focus-visible:border-rose-400");
        expect(btn.className).toContain("focus-visible:ring-rose-300");
        expect(btn.className).toContain("dark:focus-visible:ring-rose-800");
      } else {
        expect(btn.className).toContain(
          "focus-visible:border-[var(--al-gold)]",
        );
        expect(btn.className).toContain("focus-visible:ring-[var(--al-gold)]");
      }
      expect(btn.className).not.toContain("ring-ring/50");
    }

    fireEvent.click(screen.getByTestId("btn-default"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("btn-disabled")).toBeDisabled();
    expect(screen.getByTestId("btn-err").className).toContain(
      "aria-invalid:ring-rose-300",
    );
    expect(screen.getByTestId("btn-anchor").className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomElevenLayerSolid(container);
  });

  // 19
  it("19. Badge: renders all 6 variants, aria-invalid rose ring, polymorphic render anchor, and badgeVariants with solid gold focus ring and zero ring-ring/50", () => {
    const variants = [
      "default",
      "secondary",
      "destructive",
      "outline",
      "ghost",
      "link",
    ] as const;

    const { container } = render(
      <div>
        {variants.map((variant) => (
          <Badge
            key={variant}
            variant={variant}
            data-testid={`badge-${variant}`}
            aria-invalid={variant === "destructive" ? true : undefined}
          >
            {variant}
          </Badge>
        ))}
        <Badge
          variant="outline"
          render={<Link href="/signals" />}
          data-testid="badge-render-link"
        >
          Signals
        </Badge>
        <Link
          href="/tickers/0700.HK"
          data-testid="badge-variants-link"
          className={badgeVariants({ variant: "destructive" })}
        >
          0700.HK Risk
        </Link>
      </div>,
    );

    for (const variant of variants) {
      const badge = screen.getByTestId(`badge-${variant}`);
      expect(badge.className).toContain(
        "focus-visible:border-[var(--al-gold)]",
      );
      if (variant === "destructive") {
        expect(badge.className).toContain("focus-visible:ring-rose-300");
        expect(badge.className).toContain("dark:focus-visible:ring-rose-800");
      } else {
        expect(badge.className).toContain(
          "focus-visible:ring-[var(--al-gold)]",
        );
      }
      expect(badge.className).not.toContain("ring-ring/50");
    }

    const renderLink = screen.getByTestId("badge-render-link");
    expect(renderLink.tagName).toBe("A");
    expect(renderLink).toHaveAttribute("href", "/signals");

    const variantsLink = screen.getByTestId("badge-variants-link");
    expect(variantsLink.className).toContain("bg-rose-50");
    expect(variantsLink.className).toContain("dark:bg-[#2a1219]");

    assertDomElevenLayerSolid(container);
  });

  // 20
  it("20. Integrated 7-component workspace smoke test (AppNav + MobileNav + KeyboardShortcuts + Tabs + Button + Badge) enforces 100% zero non-scrim translucent DOM tokens across live interactions", () => {
    const onRun = vi.fn();
    const { container } = renderWithQuery(
      <div>
        <nav aria-label="Primary desk navigation">
          <AppNav />
          <MobileNav />
        </nav>
        <KeyboardShortcuts />
        <main>
          <Tabs defaultValue="nvda">
            <TabsList>
              <TabsTrigger value="nvda">NVDA</TabsTrigger>
              <TabsTrigger value="hk">0700.HK</TabsTrigger>
            </TabsList>
            <TabsContent value="nvda">
              <Badge variant="default">US Core</Badge>
              <Button variant="outline" size="sm" onClick={onRun}>
                Run Desk
              </Button>
            </TabsContent>
            <TabsContent value="hk">
              <Badge variant="destructive">HKEX Watch</Badge>
            </TabsContent>
          </Tabs>
        </main>
      </div>,
    );

    // Click Button & switch Tabs
    fireEvent.click(screen.getByRole("button", { name: "Run Desk" }));
    expect(onRun).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("tab", { name: "0700.HK" }));
    expect(screen.getByText("HKEX Watch")).toBeInTheDocument();

    // Open Keyboard Shortcuts via ? and audit full mounted DOM + portaled modal
    fireEvent.keyDown(window, { key: "?" });
    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    expect(modal).toBeInTheDocument();

    assertDomElevenLayerSolid(container);
    assertDomElevenLayerSolid(modal.parentElement as HTMLElement, {
      allowBackdropScrim: true,
    });

    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();
  });
});
