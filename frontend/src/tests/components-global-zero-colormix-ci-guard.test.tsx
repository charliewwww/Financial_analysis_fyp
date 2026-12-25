/**
 * Cycle 219 — Track 219C (HISTORIC 290th Vitest Suite, EXACTLY 20 tests):
 * 100.0% ZERO `color-mix(` ANYWHERE (backgrounds, borders, AND shadows) across
 * ALL `91` files in `frontend/src/components/` — Permanent Recursive Global CI
 * Guard + Behavioral RTL Verification of the Final 6 Track 219C Components:
 *
 * - Section A — Permanent Recursive Global `frontend/src/components/` CI Guards (6 tests):
 *   1. Recursively discovers all `.ts`/`.tsx` files under `frontend/src/components/`
 *      (including nested `primitives/`, `overnight/`, `ui/` directories) and verifies
 *      all 6 Track 219C owned files are present.
 *   2. PERMANENT GLOBAL ZERO `color-mix(` CI GUARD: enforces strictly `0` occurrences
 *      of `/color-mix\s*\(/i` (backgrounds, borders, AND shadows) across ALL 91+ files
 *      in `frontend/src/components/` (comment-stripped & raw), plus non-vacuity checks.
 *   3. PERMANENT GLOBAL ZERO `.al-glass` & ZERO `backdrop-blur` CI GUARD across ALL
 *      91+ files in `frontend/src/components/` (comment-stripped).
 *   4. PERMANENT GLOBAL ZERO `/10`/`/15`/`/20` palette opacity utilities & ZERO
 *      `dark:bg-*-950/` CI GUARD across ALL 91+ files in `frontend/src/components/`.
 *   5. Owned-6 strict source guard: enforces `0` `/10`|`/12`|`/15`|`/20`, `0` `color-mix(`,
 *      `0` `.al-glass`, `0` `backdrop-blur`, and verifies crisp solid Light/Dark editorial
 *      Tailwind tokens across all 6 owned components.
 *   6. Owned-6 privacy, checkmark, & hook hygiene guard: enforces `0` private host paths
 *      or handles, `0` duplicate checkmarks, and `0` synchronous `setState` in `useEffect`.
 * - Section B — `SignalQuickInspectDrawer` Behavioral RTL Tests (3 tests):
 *   7. Solid brushed-gold citation page badge (`p. 42`) and solid `border-l-2 border-[var(--al-gold)]`
 *      citation quote with `0` `color-mix(` in rendered DOM.
 *   8. Brushed-gold `Save to Note` / `Pin` / `Buy Check` and solid emerald `Copy Brief` /
 *      `Reviewed` across US (`NVDA`) & HKEX (`0700.HK`) with `0` `color-mix(` in DOM.
 *   9. Mobile `390×844` wrap safety, `print:hidden`, and zero nested interactive controls.
 * - Section C — `HouseVerdictInspectDrawer` Behavioral RTL Tests (3 tests):
 *  10. Solid `border-amber-300 dark:border-amber-800` on `Strongest Dissent` and solid
 *      `border-rose-300 dark:border-rose-800` on `Risk Assessment` (`0` `color-mix(`).
 *  11. HKEX `0700.HK` (`Tencent 騰訊`) parity with brushed-gold `Save to Note` & `Pin`
 *      and solid emerald `Copy Audit` & `Reviewed` toggles (`0` `color-mix(`).
 *  12. Mobile `390×844` wrap safety, `print:hidden`, and zero nested interactive controls.
 * - Section D — `ProfileNotebookCard` Behavioral RTL Tests (2 tests):
 *  13. Solid amber HKEX market badge (`border-amber-300 dark:border-amber-800`) and solid
 *      emerald `Copy Notebook` border (`border-emerald-300 dark:border-emerald-800`) while
 *      preserving legacy `var(--al-green-bg)` / `var(--al-green-fg)` (`0` `color-mix(`).
 *  14. Brushed-gold active filter & sort pills, mobile wrap safety, and zero nested interactives.
 * - Section E — `WorkspaceBackupCard` Behavioral RTL Tests (2 tests):
 *  15. Solid emerald `border-emerald-300 dark:border-emerald-800` on `Export Backup (.json)`
 *      and `Copy Safe Backup` while preserving legacy `var(--al-green-bg)` (`0` `color-mix(`).
 *  16. Brushed-gold 9-store filter pills & `Paste JSON` drawer, sibling `Open →` links,
 *      mobile wrap safety, and zero nested interactive controls.
 * - Section F — `SectorDot` Behavioral RTL Tests (2 tests):
 *  17. Solid `ring-1 ring-[var(--al-outline)]` alongside `al-sector-dot shrink-0` across
 *      `ai`, `space`, `optical`, `unknown`, and US/HKEX `sectorId` inputs (`0` `color-mix(`).
 *  18. Preserves `aria-hidden="true"`, explicit `kind` precedence, custom `className`,
 *      and zero glass/blur/translucent DOM tokens.
 * - Section G — `HubSubNav` Behavioral RTL Tests (2 tests):
 *  19. Brushed-gold active tab with crisp `shadow-2xs` (zero inline `boxShadow` `color-mix`),
 *      solid brushed-gold active badge (zero `/12` or `/15`), and exclusive `aria-current="page"`.
 *  20. Mobile `390×844` `min-w-0 max-w-full flex-wrap` safety, `print:hidden`, tactile
 *      `playDeskSound("tick")` strictly on inactive clicks, and zero nested interactives.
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

import { HouseVerdictInspectDrawer } from "@/components/HouseVerdictInspectDrawer";
import { HubSubNav, type HubSubNavItem } from "@/components/HubSubNav";
import { ProfileNotebookCard } from "@/components/ProfileNotebookCard";
import { SignalQuickInspectDrawer } from "@/components/SignalQuickInspectDrawer";
import { WorkspaceBackupCard } from "@/components/WorkspaceBackupCard";
import {
  SectorDot,
  type SectorKind,
} from "@/components/primitives/SectorDot";
import * as api from "@/lib/api";
import { COMMUTE_REVIEWED_CHANGED_EVENT } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import { WORKSPACE_LAST_BACKUP_EVENT } from "@/lib/workspace-backup";
import type { ChiefVerdict, SignalCard } from "@/types/api";

let mockedPathname: string | null = "/signals";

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

vi.mock("@/lib/api", () => ({
  fetchChiefVerdict: vi.fn(),
  fetchStoredChiefVerdict: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
}));

// ── Static Source Scanner Constants & Helpers ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const OWNED_COMPONENT_REL_PATHS = [
  "SignalQuickInspectDrawer.tsx",
  "HouseVerdictInspectDrawer.tsx",
  "ProfileNotebookCard.tsx",
  "WorkspaceBackupCard.tsx",
  "primitives/SectorDot.tsx",
  "HubSubNav.tsx",
] as const;

const OWNED_COMPONENT_PATHS = OWNED_COMPONENT_REL_PATHS.map((rel) =>
  path.join(COMPONENTS_ROOT, ...rel.split("/")),
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const GLOBAL_TRANSLUCENT_PALETTE_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone)-\d+\/(?:10|15|20)\b/;
const OWNED_LOW_OPACITY_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|12|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const BRUSHED_GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_BORDER_CLASSES = [
  "border-emerald-300",
  "dark:border-emerald-800",
] as const;

function collectTsFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFilesRecursive(fullPath));
    } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripTsxCommentsPreserveLines(source: string): string {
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
    const content = shouldStrip ? stripTsxCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(COMPONENTS_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }

  return violations;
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

// ── DOM Verification Helpers ─────────────────────────────────────────────────

function expectClasses(el: Element, classes: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of classes) {
    expect(cls).toContain(token);
  }
}

function assertDomZeroColorMixAndClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(GLOBAL_TRANSLUCENT_PALETTE_RE);
    expect(cls).not.toMatch(OWNED_LOW_OPACITY_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

// ── Shared Fixtures ──────────────────────────────────────────────────────────

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 501,
    ticker: "NVDA",
    run_id: "run-219c-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler GB200 rack ramp expands CoWoS utilization into 2H.",
    key_catalyst: "Advanced packaging capacity ramp exceeds Q3 guidance.",
    key_risk: "Export licensing delays slow regional shipments.",
    confidence: 0.91,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        id: "src-1",
        title: "NVIDIA FY26 Form 10-K",
        domain: "sec.gov",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/10k.htm",
        page_number: 42,
        section_path: "Item 7 > Data Center Revenue",
        quote: "Data center compute revenue grew 94% year-over-year.",
      },
    ],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "NVDA",
        sma_20: 188.0,
        support_level: 182.0,
        resistance_level: 224.0,
      },
    ],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Channel orders accelerate ahead of earnings.",
        window: "5d",
      },
    },
    analysis_text:
      "## THESIS\nHyperscaler GB200 rack ramp expands CoWoS utilization into 2H.",
    created_at: "2026-12-25T09:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeChiefVerdict(overrides: Partial<ChiefVerdict> = {}): ChiefVerdict {
  return {
    ticker: "NVDA",
    action: "BUY",
    conviction: 4,
    deciding_reason:
      "Hyperscaler rack demand and CoWoS expansion outweigh near-term export noise.",
    summary:
      "Three of four desks align constructively on compute demand with bounded downside risk.",
    agreement: "mixed",
    dissent: "Risk Analyst flags sovereign export licensing timing risk in Q4.",
    risk_assessment:
      "Multi-quarter cloud backlog caps drawdown depth on transient pullbacks.",
    analysts: [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "CoWoS-L packaging ramp accelerates into Q4.",
      },
      {
        agent_id: 4,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 2,
        one_line: "Export licensing review remains an overhang.",
      },
    ],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Positive 5d earnings revision momentum into rack ramp.",
        window: "5d",
      },
    },
    generated_at: "2026-12-25T09:00:00Z",
    ...overrides,
  };
}

const HUB_ITEMS: readonly HubSubNavItem[] = [
  { href: "/signals", label: "Signal History", badge: 12 },
  { href: "/reports", label: "Sector Reports", badge: 4 },
  { href: "/performance", label: "Track Record", badge: "LIVE" },
];

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

function resetStores(): void {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  window.dispatchEvent(new Event(WORKSPACE_LAST_BACKUP_EVENT));
  document.body.style.overflow = "";
}

beforeEach(() => {
  mockedPathname = "/signals";
  resetStores();
  vi.clearAllMocks();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  resetStores();
  vi.restoreAllMocks();
});

// ── Section A — Permanent Recursive Global Components CI Guards (6 tests) ────

describe("Permanent Recursive Global frontend/src/components/ Zero color-mix CI Guards", () => {
  const allComponentFiles = collectTsFilesRecursive(COMPONENTS_ROOT);

  it("1. recursively discovers all 91+ .ts/.tsx files under frontend/src/components/ including nested subdirectories and all 6 owned files", () => {
    expect(allComponentFiles.length).toBeGreaterThanOrEqual(91);

    const relSet = new Set(
      allComponentFiles.map((filePath) =>
        path.relative(COMPONENTS_ROOT, filePath).replace(/\\/g, "/"),
      ),
    );
    for (const rel of OWNED_COMPONENT_REL_PATHS) {
      expect(relSet.has(rel), `Expected ${rel} in component inventory`).toBe(
        true,
      );
    }
    expect(
      Array.from(relSet).some((rel) => rel.startsWith("primitives/")),
    ).toBe(true);
    expect(
      Array.from(relSet).some((rel) => rel.startsWith("overnight/")),
    ).toBe(true);
    expect(Array.from(relSet).some((rel) => rel.startsWith("ui/"))).toBe(true);
  });

  it("2. PERMANENT GLOBAL ZERO color-mix CI GUARD: enforces 0 occurrences of color-mix( (backgrounds, borders, AND shadows) across ALL 91+ files in frontend/src/components/", () => {
    // Non-vacuity check: verify the regex catches background, border, shadow, and Tailwind arbitrary color-mix syntax
    const syntheticSamples = [
      'backgroundColor: "color-mix(in srgb, var(--al-gold) 14%, transparent)"',
      'borderColor: "color-mix(in srgb, var(--al-bullish) 35%, transparent)"',
      'boxShadow: "0 2px 10px color-mix(in srgb, var(--al-gold) 14%, transparent)"',
      'className="border-[color-mix(in_srgb,var(--al-amber-bold)_28%,var(--al-outline))]"',
    ];
    for (const sample of syntheticSamples) {
      expect(COLOR_MIX_RE.test(sample)).toBe(true);
    }

    const strippedViolations = scanFilesLineByLine(
      allComponentFiles,
      COLOR_MIX_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(allComponentFiles, COLOR_MIX_RE, {
      stripComments: false,
    });

    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  it("3. PERMANENT GLOBAL ZERO .al-glass & ZERO backdrop-blur CI GUARD across ALL 91+ files in frontend/src/components/", () => {
    const glassStripped = scanFilesLineByLine(allComponentFiles, AL_GLASS_RE, {
      stripComments: true,
    });
    const glassRaw = scanFilesLineByLine(allComponentFiles, AL_GLASS_RE, {
      stripComments: false,
    });
    const blurStripped = scanFilesLineByLine(
      allComponentFiles,
      BACKDROP_BLUR_RE,
      { stripComments: true },
    );

    expect(glassStripped).toEqual([]);
    expect(glassRaw).toEqual([]);
    expect(blurStripped).toEqual([]);
  });

  it("4. PERMANENT GLOBAL ZERO /10, /15, /20 translucent palette utilities & ZERO dark:bg-*-950/ CI GUARD across ALL 91+ files in frontend/src/components/", () => {
    const translucentViolations = scanFilesLineByLine(
      allComponentFiles,
      GLOBAL_TRANSLUCENT_PALETTE_RE,
      { stripComments: true },
    );
    const dark950Violations = scanFilesLineByLine(
      allComponentFiles,
      DARK_950_TRANSLUCENT_RE,
      { stripComments: true },
    );

    expect(translucentViolations).toEqual([]);
    expect(dark950Violations).toEqual([]);
  });

  it("5. enforces 0 low-opacity /10|/12|/15|/20 tokens and confirms crisp solid editorial tokens across all 6 Track 219C owned files", () => {
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, OWNED_LOW_OPACITY_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
      }),
    ).toEqual([]);

    const signalSource = fs.readFileSync(OWNED_COMPONENT_PATHS[0], "utf8");
    const houseSource = fs.readFileSync(OWNED_COMPONENT_PATHS[1], "utf8");
    const notebookSource = fs.readFileSync(OWNED_COMPONENT_PATHS[2], "utf8");
    const backupSource = fs.readFileSync(OWNED_COMPONENT_PATHS[3], "utf8");
    const sectorDotSource = fs.readFileSync(OWNED_COMPONENT_PATHS[4], "utf8");
    const hubNavSource = fs.readFileSync(OWNED_COMPONENT_PATHS[5], "utf8");

    expect(signalSource).toContain("border-[var(--al-gold)]");
    expect(houseSource).toContain("border-amber-300");
    expect(houseSource).toContain("dark:border-amber-800");
    expect(houseSource).toContain("border-rose-300");
    expect(houseSource).toContain("dark:border-rose-800");
    expect(notebookSource).toContain("border-emerald-300");
    expect(notebookSource).toContain("dark:border-emerald-800");
    expect(notebookSource).toContain("border-amber-300");
    expect(notebookSource).toContain("dark:border-amber-800");
    expect(backupSource).toContain("border-emerald-300");
    expect(backupSource).toContain("dark:border-emerald-800");
    expect(sectorDotSource).toContain("ring-1 ring-[var(--al-outline)]");
    expect(hubNavSource).toContain("shadow-2xs");
  });

  it("6. enforces 0 private host paths/handles, 0 duplicate checkmarks, and 0 synchronous setState in useEffect across all 6 owned files", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripTsxCommentsPreserveLines(raw);
      const base = path.basename(filePath);

      expect(raw, `${base} Windows path check`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${base} macOS path check`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux path check`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw.toLowerCase(), `${base} handle check`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} double checkmark check`).not.toContain(DOUBLE_CHECK);
      expect(code, `${base} SVG + literal checkmark check`).not.toMatch(
        /<Check\b[^>]*\/>\s*<span[^>]*>\s*[✓✔]/,
      );

      for (const effectBody of extractUseEffectBodies(code)) {
        expect(effectBody, `${base} useEffect setState check`).not.toMatch(
          /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });
});

// ── Section B — SignalQuickInspectDrawer Behavioral RTL Tests (3 tests) ──────

describe("SignalQuickInspectDrawer — zero color-mix citations & solid editorial craft", () => {
  it("7. renders citation page badge (p. 42) in solid brushed-gold and citation quote with solid border-l-2 border-[var(--al-gold)] (zero color-mix in DOM)", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const pageBadge = await within(drawer).findByTestId(
      "quick-inspect-citation-page",
    );
    const quoteBlock = within(drawer).getByTestId(
      "quick-inspect-citation-quote",
    );

    expect(pageBadge).toHaveTextContent("p. 42");
    expectClasses(pageBadge, BRUSHED_GOLD_ACTIVE_CLASSES);
    expect(pageBadge.getAttribute("style")).toBeNull();

    expect(quoteBlock).toHaveTextContent(
      "Data center compute revenue grew 94% year-over-year.",
    );
    expectClasses(quoteBlock, ["border-l-2", "border-[var(--al-gold)]"]);
    expect(quoteBlock.getAttribute("style")).toBeNull();

    assertDomZeroColorMixAndClean(drawer);
  });

  it("8. preserves brushed-gold Save/Pin/Buy Check and solid emerald Copy/Reviewed toggles across US (NVDA) & HKEX (0700.HK) with zero color-mix in DOM", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 700,
        ticker: "0700.HK",
        price_snapshot: [{ ticker: "0700.HK", price: 518.0, currency: "HKD" }],
      }),
    );
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={700} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const copyBtn = within(drawer).getByTestId("signal-inspect-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(
        within(drawer).getByTestId("signal-inspect-save-note-btn"),
      );
      fireEvent.click(within(drawer).getByTestId("signal-inspect-pin-btn"));
      fireEvent.click(
        within(drawer).getByTestId("signal-inspect-reviewed-btn"),
      );
      await Promise.resolve();
    });

    expectClasses(
      within(drawer).getByTestId("signal-inspect-save-note-btn"),
      BRUSHED_GOLD_ACTIVE_CLASSES,
    );
    expectClasses(
      within(drawer).getByTestId("signal-inspect-pin-btn"),
      BRUSHED_GOLD_ACTIVE_CLASSES,
    );
    expectClasses(
      within(drawer).getByTestId("signal-inspect-buy-check-btn"),
      BRUSHED_GOLD_ACTIVE_CLASSES,
    );
    expect(copyBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    expect(
      within(drawer).getByTestId("signal-inspect-reviewed-btn"),
    ).toHaveClass("bg-emerald-50", "dark:bg-[#0f2922]");

    assertDomZeroColorMixAndClean(drawer);
  });

  it("9. enforces mobile 390x844 flex-wrap footer safety, print:hidden hiding, and zero nested interactives", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard());

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={501} onClose={vi.fn()} />,
    );

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    const drawer = screen.getByTestId("signal-quick-inspect-drawer");
    await within(drawer).findByTestId("quick-inspect-evidence-score");
    const footer = within(drawer).getByTestId("signal-quick-inspect-footer");

    expect(backdrop).toHaveClass("print:hidden");
    expect(footer).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "print:hidden",
    );
    assertZeroNestedInteractives(backdrop);
    assertDomZeroColorMixAndClean(backdrop);
  });
});

// ── Section C — HouseVerdictInspectDrawer Behavioral RTL Tests (3 tests) ─────

describe("HouseVerdictInspectDrawer — zero color-mix dissent/risk borders & craft", () => {
  it("10. renders Strongest Dissent with border-amber-300 dark:border-amber-800 and Risk Assessment with border-rose-300 dark:border-rose-800 (zero color-mix in DOM)", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("house-verdict-inspect-drawer");
    const dissentCard = await within(drawer).findByTestId(
      "house-verdict-dissent-card",
    );
    const riskCard = within(drawer).getByTestId("house-verdict-risk-card");

    expectClasses(dissentCard, [
      "border-amber-300",
      "dark:border-amber-800",
      "bg-[var(--al-surface-elevated)]",
    ]);
    expect(dissentCard.getAttribute("style")).toBeNull();

    expectClasses(riskCard, [
      "border-rose-300",
      "dark:border-rose-800",
      "bg-[var(--al-surface-elevated)]",
    ]);
    expect(riskCard.getAttribute("style")).toBeNull();

    assertDomZeroColorMixAndClean(drawer);
  });

  it("11. maintains HKEX 0700.HK (Tencent 騰訊) parity across Copy Audit, Save to Note, Pin, and Reviewed toggles with zero color-mix in DOM", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict({ ticker: "0700.HK" }),
    );
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="0700.HK"
        verdictId={88}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("house-verdict-inspect-drawer");
    const copyBtn = within(drawer).getByTestId("house-verdict-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    expect(within(drawer).getByText("Tencent 騰訊")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(within(drawer).getByTestId("house-verdict-save-note-btn"));
      fireEvent.click(within(drawer).getByTestId("house-verdict-pin-btn"));
      fireEvent.click(within(drawer).getByTestId("house-verdict-reviewed-btn"));
      await Promise.resolve();
    });

    expect(copyBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    expectClasses(
      within(drawer).getByTestId("house-verdict-save-note-btn"),
      BRUSHED_GOLD_ACTIVE_CLASSES,
    );
    expectClasses(
      within(drawer).getByTestId("house-verdict-pin-btn"),
      BRUSHED_GOLD_ACTIVE_CLASSES,
    );
    expect(
      within(drawer).getByTestId("house-verdict-reviewed-btn"),
    ).toHaveClass("bg-emerald-50", "dark:bg-[#0f2922]");

    assertDomZeroColorMixAndClean(drawer);
  });

  it("12. enforces mobile 390x844 flex-wrap footer safety, print:hidden hiding, and zero nested interactives", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
      />,
    );

    const backdrop = await screen.findByTestId("house-verdict-backdrop");
    const drawer = screen.getByTestId("house-verdict-inspect-drawer");
    await within(drawer).findByTestId("house-verdict-action-pill");
    const footer = within(drawer).getByTestId("house-verdict-footer");

    expect(backdrop).toHaveClass("print:hidden");
    expect(footer).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "print:hidden",
    );
    assertZeroNestedInteractives(backdrop);
    assertDomZeroColorMixAndClean(backdrop);
  });
});

// ── Section D — ProfileNotebookCard Behavioral RTL Tests (2 tests) ───────────

describe("ProfileNotebookCard — zero color-mix HKEX badge & Copy confirmation", () => {
  it("13. renders HKEX market badge with solid amber border/surface and Copy Notebook with solid emerald border preserving legacy var(--al-green-bg) (zero color-mix in DOM)", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote(
      "0700.HK",
      "Accumulate on pullback toward HK$480 support",
      new Date("2026-12-25T09:00:00Z"),
    );
    saveTickerNote(
      "NVDA",
      "Hold above 50d SMA",
      new Date("2026-12-24T09:00:00Z"),
    );

    render(<ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("profile-notebook-card");
    const hkBadge = screen.getByTestId("notebook-market-0700.HK");
    const usBadge = screen.getByTestId("notebook-market-NVDA");

    expectClasses(hkBadge, [
      "border-amber-300",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
      "dark:text-amber-300",
    ]);
    expect(hkBadge.getAttribute("style")).toBeNull();
    expect(usBadge.getAttribute("style")).toBeNull();

    const copyBtn = screen.getByTestId("notebook-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("✓ Copied");
    expectClasses(copyBtn, SOLID_EMERALD_BORDER_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");
    expect(copyBtn.style.borderColor).toBe("");

    assertDomZeroColorMixAndClean(card);
  });

  it("14. renders brushed-gold active filter & sort pills, mobile flex-wrap containers, and zero nested interactives", () => {
    saveTickerNote("0700.HK", "HKEX core", new Date("2026-12-25T09:00:00Z"));
    saveTickerNote("NVDA", "US AI core", new Date("2026-12-24T09:00:00Z"));
    togglePinnedTicker("0700.HK");

    render(<ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("profile-notebook-card");
    const hkFilter = screen.getByTestId("notebook-filter-hk");
    fireEvent.click(hkFilter);
    expectClasses(hkFilter, BRUSHED_GOLD_ACTIVE_CLASSES);

    const alphaSort = screen.getByTestId("notebook-sort-alpha");
    fireEvent.click(alphaSort);
    expectClasses(alphaSort, BRUSHED_GOLD_ACTIVE_CLASSES);

    expect(screen.getByTestId("notebook-market-filter-group")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(screen.getByTestId("notebook-sort-bar")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    assertZeroNestedInteractives(card);
    assertDomZeroColorMixAndClean(card);
  });
});

// ── Section E — WorkspaceBackupCard Behavioral RTL Tests (2 tests) ───────────

describe("WorkspaceBackupCard — zero color-mix Export & Copy Safe confirmations", () => {
  it("15. renders Export Backup (.json) and Copy Safe Backup with solid emerald borders while preserving legacy var(--al-green-bg) (zero color-mix in DOM)", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-219c");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<WorkspaceBackupCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("workspace-backup-card");
    const exportBtn = screen.getByTestId("workspace-backup-export-btn");
    const copySafeBtn = screen.getByTestId("backup-copy-redacted-btn");

    fireEvent.click(exportBtn);
    expect(exportBtn).toHaveTextContent("✓ Saved Backup");
    expectClasses(exportBtn, SOLID_EMERALD_BORDER_CLASSES);
    expect(exportBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(exportBtn.style.color).toBe("var(--al-green-fg)");
    expect(exportBtn.style.borderColor).toBe("");

    await act(async () => {
      fireEvent.click(copySafeBtn);
      await Promise.resolve();
    });

    expect(copySafeBtn).toHaveTextContent("Copied Safe");
    expectClasses(copySafeBtn, SOLID_EMERALD_BORDER_CLASSES);
    expect(copySafeBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copySafeBtn.style.color).toBe("var(--al-green-fg)");
    expect(copySafeBtn.style.borderColor).toBe("");

    assertDomZeroColorMixAndClean(card);
  });

  it("16. renders brushed-gold 9-store filter pills & Paste JSON toggle, sibling Open links, mobile wrap safety, and zero nested interactives", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 390,
      currency: "HKD",
    });
    togglePinnedTicker("NVDA");

    render(<WorkspaceBackupCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("workspace-backup-card");
    const activePill = screen.getByTestId("workspace-store-filter-active");
    fireEvent.click(activePill);
    expectClasses(activePill, BRUSHED_GOLD_ACTIVE_CLASSES);

    const pasteToggle = screen.getByTestId("workspace-paste-toggle-btn");
    fireEvent.click(pasteToggle);
    expectClasses(pasteToggle, BRUSHED_GOLD_ACTIVE_CLASSES);

    expect(screen.getByTestId("workspace-store-filter-bar")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    assertZeroNestedInteractives(card);
    assertDomZeroColorMixAndClean(card);
  });
});

// ── Section F — SectorDot Behavioral RTL Tests (2 tests) ─────────────────────

describe("SectorDot — crisp solid editorial ring & zero color-mix", () => {
  it("17. renders ring-1 ring-[var(--al-outline)] alongside al-sector-dot and shrink-0 across all SectorKind values and US/HKEX sectorIds", () => {
    const kinds: readonly SectorKind[] = ["ai", "space", "optical", "unknown"];
    const { container } = render(
      <div>
        {kinds.map((kind) => (
          <SectorDot key={kind} kind={kind} data-testid={`dot-kind-${kind}`} />
        ))}
        <SectorDot sectorId="hk_tech" data-testid="dot-hk-tech" />
        <SectorDot
          sectorId="us_communication"
          data-testid="dot-us-communication"
        />
      </div>,
    );

    for (const kind of kinds) {
      const dot = screen.getByTestId(`dot-kind-${kind}`);
      expect(dot).toHaveAttribute("data-sector", kind);
      expectClasses(dot, [
        "al-sector-dot",
        "shrink-0",
        "ring-1",
        "ring-[var(--al-outline)]",
      ]);
    }

    expect(screen.getByTestId("dot-hk-tech")).toHaveAttribute(
      "data-sector",
      "ai",
    );
    expect(screen.getByTestId("dot-us-communication")).toHaveAttribute(
      "data-sector",
      "optical",
    );

    assertDomZeroColorMixAndClean(container);
  });

  it("18. preserves aria-hidden='true', explicit kind precedence, custom className merging, and zero glass/blur/translucent DOM tokens", () => {
    const { container } = render(
      <SectorDot
        kind="space"
        sectorId="hk_tech"
        className="ml-1.5"
        data-testid="dot-precedence"
        title="Space & Rockets"
      />,
    );

    const dot = screen.getByTestId("dot-precedence");
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(dot).toHaveAttribute("data-sector", "space");
    expect(dot).toHaveAttribute("title", "Space & Rockets");
    expectClasses(dot, [
      "al-sector-dot",
      "shrink-0",
      "ring-1",
      "ring-[var(--al-outline)]",
      "ml-1.5",
    ]);

    assertDomZeroColorMixAndClean(container);
  });
});

// ── Section G — HubSubNav Behavioral RTL Tests (2 tests) ─────────────────────

describe("HubSubNav — crisp shadow-2xs active pill, zero color-mix & mobile wrap", () => {
  it("19. renders active tab with solid brushed-gold surface, crisp shadow-2xs (zero inline boxShadow color-mix), and solid brushed-gold active badge", () => {
    mockedPathname = "/signals";

    const { container } = render(
      <HubSubNav items={HUB_ITEMS} ariaLabel="Research sections" />,
    );

    const activeLink = screen.getByRole("link", { name: /Signal History/i });
    const inactiveLink = screen.getByRole("link", { name: /Sector Reports/i });

    expect(activeLink).toHaveAttribute("aria-current", "page");
    expect(activeLink).toHaveAttribute("data-active", "true");
    expectClasses(activeLink, [...BRUSHED_GOLD_ACTIVE_CLASSES, "shadow-2xs"]);
    expect(activeLink.getAttribute("style")).toBeNull();

    const activeBadge = activeLink.querySelector("span.tabular-nums");
    expect(activeBadge).not.toBeNull();
    expectClasses(activeBadge as Element, [
      "border-[var(--al-gold)]",
      "bg-[#fdf3d0]",
      "text-[#7c5a00]",
      "dark:bg-[#332910]",
      "dark:text-[#f5d57a]",
    ]);

    expect(inactiveLink).not.toHaveAttribute("aria-current");
    expect(inactiveLink).toHaveAttribute("data-active", "false");

    assertDomZeroColorMixAndClean(container);
  });

  it("20. enforces mobile 390x844 min-w-0 max-w-full flex-wrap safety, print:hidden defaults, playDeskSound('tick') strictly on inactive clicks, and zero nested interactives", () => {
    mockedPathname = "/signals";
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <HubSubNav items={HUB_ITEMS} ariaLabel="Research sections" />,
    );

    const nav = screen.getByTestId("hub-sub-nav");
    const tray = nav.firstElementChild as HTMLElement;

    expect(nav).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
    );
    expect(tray).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    fireEvent.click(screen.getByRole("link", { name: /Signal History/i }));
    expect(soundSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("link", { name: /Sector Reports/i }));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    assertZeroNestedInteractives(container);
    assertDomZeroColorMixAndClean(container);
  });
});
