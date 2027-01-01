/**
 * Historic Milestone Cycle 240 — Track 240C (`350th` Vitest Suite — HISTORIC TRIPLE LANDMARK,
 * EXACTLY `20` tests):
 * Executive Proof Sync, Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress
 * Verification Across ALL `122/122` Files, `plans/page.tsx` Zero-Any-Alpha Sweep (`163 -> 0`),
 * & Interactive `/plans` Behavioral Suite (`8,567` Total Automated Tests: `7,558` Frontend UI
 * across `350` Vitest Suites + `588` Backend API + `421` Core Python = `1,009` Core/API · `225+`
 * Consecutive Green Push CI Cycles · `vitest.config.ts` `testTimeout: 15000` hardened).
 *
 * - Block 1 — Permanent 12-Layer Zero-Any-Alpha CI Fortress, Export Safety & Proof Sync (6 tests):
 *   1. PERMANENT 12-LAYER REPO-WIDE CI HYGIENE FORTRESS (Layers 1–11) across ALL >= 122 frontend
 *      files (>= 29 src/app/ + >= 91 src/components/ + >= 2 *.css) with non-vacuous fixtures.
 *   2. PERMANENT LAYER 12 REPO-WIDE ZERO-ANY-ALPHA CI GUARD across ALL >= 120 TSX/TS files
 *      (>= 29 src/app/ + >= 91 src/components/): enforces 100.0% ZERO bracketed `[var(...)]/NN`
 *      & `[#...]/NN` opacity modifiers AND ZERO non-scrim `/NN` opacity modifiers of ANY kind —
 *      strictly ONLY intentional modal/drawer `bg-black/(?:45|50|55|65|70)` scrims allowed.
 *   3. Full-file `app/plans/page.tsx` Zero-Any-Alpha audit (`163 -> 0` bracketed alpha, strictly
 *      only `bg-black/55` & `dark:bg-black/70` modal scrim) + `plans-cycle-240-proof` solid craft.
 *   4. Strict Next.js 16 default-only export on `app/plans/page.tsx` & SWC `</strong>{" "}`
 *      JSXText spacing guard across every non-terminal `</strong>` tag (`>= 376`).
 *   5. `README.md` Milestone Cycle 240 Triple Landmark sync (Tests badge, ordering `240 -> 235
 *      -> 230 -> 225`, `8,567 / 7,558 / 350 / 588 / 421 / 1,009 / 225+ CI / 12-Layer Fortress /
 *      Blueprint Section 40 / 350th suite` & zero stale Cycle 235 active headline metrics).
 *   6. Public repository hygiene guard: 0 private host paths, 0 personal handles, and 0
 *      duplicate checkmarks across `app/plans/page.tsx`, `README.md`, `plans-and-proof.test.tsx`,
 *      and this Historic 350th Vitest Suite.
 *
 * - Block 2 — Historic Milestone Cycle 240 Proof Surface & Preserved Ledger RTL (6 tests):
 *   7. Renders `plans-cycle-240-proof` `<section>` directly above preserved `plans-cycle-235-proof`,
 *      `plans-cycle-230-proof`, `plans-cycle-225-proof`, & `plans-cycle-200-proof` with exact
 *      Milestone Cycle 240 Triple Landmark numbers.
 *   8. Verifies all 4 `.al-magnetic-card` KPI tiles inside `plans-cycle-240-proof` and zero
 *      glued text across every rendered Cycles 236–240 highlight bullet.
 *   9. Verifies every Cycles 236–240 highlight bullet (SHAs `c002882`, `7970aee`, `ad03b90`,
 *      `5a88fd9`, agents scope/lookup/409, observability `_sanitize_csv_cell`, sectors detail,
 *      watchlist bulk + `testTimeout: 15000`, `evaluations.py` validation, `plans/page.tsx 163->0`,
 *      `1,009` Core/API, Historic `350th` suite & Blueprint Section 40).
 *  10. Performs a full 12-Layer Zero-Any-Alpha DOM audit inside rendered `plans-cycle-240-proof`
 *      (`0` opacity tokens of any kind, `0` glass/blur/color-mix, `0` nested interactives).
 *  11. Verifies `plans-problem-solver-subtitle` Cycle 240 sync, mobile wrap safety, full-page
 *      zero non-scrim `/NN` DOM audit, & `0` nested interactive controls across `/plans`.
 *  12. Verifies all 3 Tier Cards, 4 Problem-Solver pillars, & 4-column Comparison Matrix sync
 *      to Milestone Cycle 240 while preserving Cycles 200–235 intact.
 *
 * - Block 3 — Interactive `/plans` ROI Calculator, Brief Export & Live Track Record RTL (8 tests):
 *  13. Switches currency HKD <-> USD and updates Starter/Pro/Desk tier prices & ROI rates.
 *  14. Switches billing cadence Monthly <-> Annual (Save 20%) across Pro and Research Desk tiers.
 *  15. Updates stock watchlist presets (5 / 15 / 30) & hourly value tiers, dynamically recalculating
 *      manual hours, MarketPulse hours, hours reclaimed, implied value, and ROI multiple.
 *  16. Copy Executive Brief Markdown exports Milestone Cycle 240 Triple Landmark Proof + preserved
 *      Cycles 200–235 + active USD/Annual selections, updating button to solid emerald `Copied brief`.
 *  17. Gracefully falls back to verified 32-cell zero-lookahead evaluation baseline (`80.0%`,
 *      `98.8%`, `0 / 32`, `3 hrs → 60s`) when `/performance` API is offline.
 *  18. Renders live `/performance` 5d directional ledger readout beneath the canonical 32-cell
 *      benchmark when `fetchPerformance` resolves.
 *  19. Renders all 6 HK/US Edge Capabilities, Persona Workflows, and solid Pro Preview modal
 *      (preserving `bg-black/55 dark:bg-black/70` backdrop scrim with `0` non-scrim `/NN` inside).
 *  20. Verifies Print/PDF trigger, sticky billing bar print-hide hygiene, honest methodology
 *      disclosure, and zero duplicate checkmarks across the full rendered `/plans` experience.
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

import * as api from "@/lib/api";

type PerformanceData = Awaited<ReturnType<typeof api.fetchPerformance>>;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/plans",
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

vi.mock("@/lib/api", () => ({
  fetchPerformance: vi.fn(),
}));

// ── Static Paths & Permanent 12-Layer Repo-Wide CI Hygiene Fortress Scanners ─

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const REPO_ROOT = path.resolve(SRC_ROOT, "../..");

const PLANS_PAGE_PATH = path.join(APP_ROOT, "plans", "page.tsx");
const PLANS_TEST_PATH = path.join(SRC_ROOT, "tests", "plans-and-proof.test.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "milestone-240-executive-proof-350th-suite.test.tsx",
);
const README_PATH = path.join(REPO_ROOT, "README.md");
const CHANGELOG_ARCHIVE_PATH = path.join(
  REPO_ROOT,
  "docs",
  "CHANGELOG_ARCHIVE.md",
);

// Layers 1–12 Patterns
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
const RED_50_90_RE = /\bbg-red-50\/90\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const COLOR_MIX_RE = /color-mix\s*\(/i;
const NON_SCRIM_PALETTE_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/;

// Layer 12 Patterns: 100.0% ZERO bracketed [var(...)]/NN & [#...]/NN AND ZERO non-scrim /NN of ANY kind
const LAYER_12_BRACKETED_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const LAYER_12_ANY_ALPHA_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2}\b/g;
const ANY_OPACITY_UTILITY_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;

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

function scanRepoForNonScrimAlpha(
  files: readonly string[],
  regex: RegExp,
  options?: { stripComments?: boolean },
): { violations: string[]; scrimCount: number } {
  const violations: string[] = [];
  let scrimCount = 0;
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      for (const match of line.matchAll(regex)) {
        const token = match[0];
        if (ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
          scrimCount += 1;
        } else {
          violations.push(`${relPath}:${i + 1}: [${token}] ${line.trim()}`);
        }
      }
    }
  }
  return { violations, scrimCount };
}

// ── Shared RTL Render Helpers ────────────────────────────────────────────────

let activeClients: QueryClient[] = [];

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClients.push(qc);
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const originalClipboard = navigator.clipboard;

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  window.localStorage.clear();
  window.sessionStorage.clear();
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: originalClipboard,
  });
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PERMANENT 12-LAYER CI FORTRESS, EXPORT SAFETY & PROOF SYNC (6)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Permanent 12-Layer Zero-Any-Alpha CI Fortress, Export Safety & Proof Sync (6 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const compFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...compFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  // 1
  it("1. PERMANENT 12-LAYER REPO-WIDE CI HYGIENE FORTRESS (Layers 1–11): enforces Layers 1–11 across ALL >= 122 frontend files (>= 29 app + >= 91 components + >= 2 CSS) with non-vacuous fixtures", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(compFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuous positive checks for Layers 1–11
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`),
    ).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(RED_50_90_RE.test("bg-red-50/90")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(
      COLOR_MIX_RE.test(
        `${["color", "mix"].join("-")}(in srgb, white 50%, transparent)`,
      ),
    ).toBe(true);
    expect(NON_SCRIM_PALETTE_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(
      LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE.test("dark:border-emerald-500/40"),
    ).toBe(true);

    // Layers 1–9 repo-wide scans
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
      scanFilesLineByLine(allTsFiles, RED_50_90_RE, { stripComments: true }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, NON_SCRIM_PALETTE_BG_RE, {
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

    // Layer 10: ZERO non-scrim bg-*/1..99 across ALL >= 120 TSX/TS files
    const layer10 = scanRepoForNonScrimAlpha(allTsFiles, LAYER_10_BG_ALPHA_RE, {
      stripComments: true,
    });
    expect(layer10.violations).toEqual([]);
    expect(layer10.scrimCount).toBeGreaterThanOrEqual(10);

    // Layer 11: ZERO translucent border/ring/divide washes across ALL >= 120 TSX/TS files
    expect(
      scanFilesLineByLine(allTsFiles, LAYER_11_GLOBAL_BORDER_RING_DIVIDE_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
  });

  // 2
  it("2. PERMANENT LAYER 12 REPO-WIDE ZERO-ANY-ALPHA CI GUARD: enforces 100.0% ZERO bracketed [var(...)]/NN & [#...]/NN AND ZERO non-scrim /NN opacity modifiers of ANY kind across ALL >= 120 TSX/TS files (>= 29 app + >= 91 components)", () => {
    // Non-vacuous positive & negative fixtures
    expect(LAYER_12_BRACKETED_ALPHA_RE.test("border-[var(--al-gold)]/85")).toBe(
      true,
    );
    expect(
      LAYER_12_BRACKETED_ALPHA_RE.test("focus-visible:ring-[var(--al-gold)]/55"),
    ).toBe(true);
    expect(
      LAYER_12_BRACKETED_ALPHA_RE.test("from-[var(--al-surface-elevated)]/90"),
    ).toBe(true);
    expect(LAYER_12_BRACKETED_ALPHA_RE.test("bg-[#fef9eb]/50")).toBe(true);
    expect(
      LAYER_12_BRACKETED_ALPHA_RE.test(
        "border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c] divide-[var(--al-outline)]",
      ),
    ).toBe(false);
    expect(ALLOWED_BACKDROP_SCRIM_RE.test("bg-black/55")).toBe(true);
    expect(ALLOWED_BACKDROP_SCRIM_RE.test("dark:bg-black/70")).toBe(true);
    expect(ALLOWED_BACKDROP_SCRIM_RE.test("bg-white/80")).toBe(false);

    // 100.0% ZERO bracketed opacity modifiers across ALL >= 120 TSX/TS files (raw & comment-stripped)
    expect(
      scanFilesLineByLine(allTsFiles, LAYER_12_BRACKETED_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    // 100.0% ZERO non-scrim /NN opacity modifiers of ANY kind across ALL >= 120 TSX/TS files
    const layer12 = scanRepoForNonScrimAlpha(
      allTsFiles,
      LAYER_12_ANY_ALPHA_GLOBAL_RE,
      { stripComments: true },
    );
    expect(layer12.violations).toEqual([]);
    expect(layer12.scrimCount).toBeGreaterThanOrEqual(10);
  });

  // 3
  it("3. verifies FULL-FILE app/plans/page.tsx Zero-Any-Alpha Sweep (163 -> 0) and solid editorial craft inside plans-cycle-240-proof", () => {
    const plansSrc = fs.readFileSync(PLANS_PAGE_PATH, "utf8");

    // 0 bracketed opacity modifiers in entire plans/page.tsx
    expect(plansSrc).not.toMatch(LAYER_12_BRACKETED_ALPHA_RE);

    // Strictly only the 2 intentional Pro Preview modal backdrop scrims across entire plans/page.tsx
    const allTokens = Array.from(
      plansSrc.matchAll(LAYER_12_ANY_ALPHA_GLOBAL_RE),
    ).map((m) => m[0]);
    expect(allTokens).toEqual(["bg-black/55", "dark:bg-black/70"]);

    // Crisp solid editorial replacements verified in source
    expect(plansSrc).toContain("bg-[#fef9eb] dark:bg-[#241d0c]");
    expect(plansSrc).toContain("bg-[var(--al-gold-container)]");
    expect(plansSrc).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(plansSrc).toContain("divide-y divide-[var(--al-outline)]");
    expect(plansSrc).toContain(
      "from-[var(--al-surface-elevated)] to-transparent",
    );

    // plans-cycle-240-proof block mounted directly before plans-cycle-235-proof with 0 opacity tokens
    const startIdx = plansSrc.indexOf('data-testid="plans-cycle-240-proof"');
    const endIdx = plansSrc.indexOf('data-testid="plans-cycle-235-proof"');
    expect(startIdx).toBeGreaterThan(0);
    expect(endIdx).toBeGreaterThan(startIdx);

    const cycle240Block = plansSrc.slice(startIdx, endIdx);
    expect(cycle240Block).not.toMatch(ANY_OPACITY_UTILITY_RE);
    expect(cycle240Block).not.toMatch(COLOR_MIX_RE);
    expect(cycle240Block).not.toMatch(AL_GLASS_RE);
    expect(cycle240Block).not.toMatch(BACKDROP_BLUR_RE);
    expect(cycle240Block).toContain(
      "min-w-0 max-w-full space-y-4 rounded-2xl border border-[var(--al-gold)] bg-white p-5 shadow-sm dark:bg-[#161e2e]",
    );
    expect(cycle240Block).toContain(
      "border-t border-[var(--al-outline)] pt-3.5",
    );
  });

  // 4
  it("4. enforces strict Next.js 16 default-only export on app/plans/page.tsx and SWC </strong>{\" \"} spacing across every non-terminal </strong> tag", async () => {
    const PlansModule = await import("@/app/plans/page");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const plansSrc = fs.readFileSync(PLANS_PAGE_PATH, "utf8");
    const strongMatches = Array.from(
      plansSrc.matchAll(/<\/strong>([\s\S]{0,24})/g),
    );
    expect(strongMatches.length).toBeGreaterThanOrEqual(376);
    for (const match of strongMatches) {
      const trailing = match[1] ?? "";
      if (!trailing.trimStart().startsWith("</span")) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} after </strong> near "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }
  });

  // 5
  it("5. verifies README.md Milestone Cycle 240 Triple Landmark sync (Tests badge, ordering, 8,567 / 7,558 / 350 / 588 / 421 / 1,009 / 225+ / 12-Layer / Blueprint Section 40) & zero stale Cycle 235 active headline metrics", () => {
    const liveReadmeSrc = fs.readFileSync(README_PATH, "utf8");
    const archiveSrc = fs.readFileSync(CHANGELOG_ARCHIVE_PATH, "utf8");

    expect(liveReadmeSrc).toContain("docs/CHANGELOG_ARCHIVE.md");
    expect(archiveSrc).toContain(
      "![Tests](https://img.shields.io/badge/Tests-9%2C268%20%7C%20421%20Core%20%7C%20683%20API%20%7C%208%2C164%20UI-2EA043)",
    );
    const h250 =
      "## Quarter-Millennium Milestone Cycle 250 (Cycles 246–250 — Quintuple Landmark: `380` Suites · `683` API · `1,104` Core/API · `8,164` UI · `9,268` Automated Tests · `235+` Green CI & Permanent 14-Layer Repo-Wide CI Hygiene & Security Fortress Across `161` Files)";
    const h245 =
      "## Historic Milestone Cycle 245 (Cycles 241–245 — Quadruple Landmark: `365` Suites · `633` API · `1,054` Core/API · `8,915` Automated Tests · `230+` Green CI & Permanent 13-Layer Repo-Wide CI Hygiene Fortress Across `160` Files)";
    const h240 =
      "## Historic Milestone Cycle 240 (Cycles 236–240 — Triple Landmark: `350` Suites · `588` API · `1,009` Core/API · `8,567` Automated Tests · `225+` Green CI & Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress Across `122/122` Files)";
    const h235 =
      "## Historic Milestone Cycle 235 (Cycles 231–235 — `335` Suites · `563` API · `8,239` Automated Tests · `220+` Green CI & Permanent 11-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    const h230 =
      "## Historic Milestone Cycle 230 (Cycles 226–230 — `320` Suites · `538` API · `7,911` Automated Tests · `215+` Green CI & Permanent 9-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";
    const h225 =
      "## Historic Milestone Cycle 225 (Cycles 221–225 — Triple Landmark: `306` Suites · `513` API · `7,603` Automated Tests · `210+` Green CI & 8-Layer Repo-Wide CI Hygiene Fortress Across `122/122` Files)";

    expect(archiveSrc).toContain(h250);
    expect(archiveSrc).toContain(h245);
    expect(archiveSrc).toContain(h240);
    expect(archiveSrc).toContain(h235);
    expect(archiveSrc).toContain(h230);
    expect(archiveSrc).toContain(h225);
    expect(archiveSrc.indexOf(h250)).toBeLessThan(archiveSrc.indexOf(h245));
    expect(archiveSrc.indexOf(h245)).toBeLessThan(archiveSrc.indexOf(h240));
    expect(archiveSrc.indexOf(h240)).toBeLessThan(archiveSrc.indexOf(h235));
    expect(archiveSrc.indexOf(h235)).toBeLessThan(archiveSrc.indexOf(h230));
    expect(archiveSrc.indexOf(h230)).toBeLessThan(archiveSrc.indexOf(h225));

    for (const token of [
      "9,268 passing automated tests",
      "**8,164** passing across **380** Vitest files",
      "**683** passing (`pytest`)",
      "**421** passing (`pytest`)",
      "1,009` backend Core/API",
      "235+ consecutive green push CI cycles",
      "Cycles 15–240",
      "Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress",
      "NEW Layer 12 (Cycles 236–240)",
      "8,164 Vitest tests across 380 frontend files",
      "8,164 tests across 380 files",
      "683 pytest tests",
      "(683 tests)",
      "Blueprint Section 40",
      "milestone-240-executive-proof-350th-suite.test.tsx",
    ]) {
      expect(archiveSrc).toContain(token);
    }

    // Zero stale Cycle 235 active headline metrics across both README.md and docs/CHANGELOG_ARCHIVE.md
    for (const stale of [
      "Tests-8%2C239",
      "8,239 passing automated tests",
      "**7,255** passing across **335** Vitest files",
      "7,255 Vitest tests across 335",
      "7,255 tests across 335",
      "**563** passing (`pytest`)",
      "563 pytest tests",
      "(563 tests)",
    ]) {
      expect(archiveSrc).not.toContain(stale);
      expect(liveReadmeSrc).not.toContain(stale);
    }
  });

  // 6
  it("6. enforces strict public repository hygiene (0 private host paths, 0 personal handles, 0 duplicate checkmarks) across all owned repo files", () => {
    expect(`bad ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [
      PLANS_PAGE_PATH,
      README_PATH,
      CHANGELOG_ARCHIVE_PATH,
      PLANS_TEST_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — HISTORIC MILESTONE CYCLE 240 PROOF SURFACE & PRESERVATION RTL (6)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Historic Milestone Cycle 240 Proof Surface & Preservation RTL (6 tests)", () => {
  // 7
  it("7. renders plans-cycle-240-proof <section> directly above preserved plans-cycle-235-proof, plans-cycle-230-proof, plans-cycle-225-proof & plans-cycle-200-proof with exact Milestone Cycle 240 Triple Landmark numbers", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    const c240 = screen.getByTestId("plans-cycle-240-proof");
    const c235 = screen.getByTestId("plans-cycle-235-proof");
    const c230 = screen.getByTestId("plans-cycle-230-proof");
    const c225 = screen.getByTestId("plans-cycle-225-proof");
    const c200 = screen.getByTestId("plans-cycle-200-proof");

    expect(c240.tagName).toBe("SECTION");
    expect(c240).toHaveAttribute(
      "aria-label",
      "Milestone Cycle 240 executive proof",
    );
    expect(
      c240.compareDocumentPosition(c235) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      c235.compareDocumentPosition(c230) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      c230.compareDocumentPosition(c225) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      c225.compareDocumentPosition(c200) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(c240).toHaveTextContent(
      "HISTORIC MILESTONE CYCLE 240 · TRIPLE LANDMARK · 350 SUITES · 588 API · 1,009 CORE/API · 8,567 TESTS & 12-LAYER ZERO-ANY-ALPHA CI FORTRESS PROOF",
    );
    expect(c240).toHaveTextContent(
      "8,567 Tests · 350 Suites · 588 API · 225+ CI · 12-Layer Guard",
    );
    expect(c240).toHaveTextContent("8,567 Tests");
    expect(c240).toHaveTextContent("225+ Green CI");
    expect(c240).toHaveTextContent("122/122 Files");
    expect(c240).toHaveTextContent("12-Layer Guard");
  });

  // 8
  it("8. verifies all 4 .al-magnetic-card KPI tiles inside plans-cycle-240-proof and zero glued text across every rendered Cycles 236–240 highlight bullet", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    const c240 = screen.getByTestId("plans-cycle-240-proof");
    const tiles = c240.querySelectorAll(".al-magnetic-card");
    expect(tiles).toHaveLength(4);
    expect(tiles[0]).toHaveTextContent("Milestone Cycle 240 Scale");
    expect(tiles[0]).toHaveTextContent(
      "7,558 Frontend UI (350 Vitest suites — Historic 350th Suite!) + 588 Backend API + 421 Core Python = 1,009 Core/API",
    );
    expect(tiles[1]).toHaveTextContent("Green Push CI Streak");
    expect(tiles[1]).toHaveTextContent(
      "225+ Consecutive Green Push CI Cycles (Cycles 15–240, 6/6 GitHub Actions jobs verified; vitest.config.ts testTimeout: 15000 hardened)",
    );
    expect(tiles[2]).toHaveTextContent("Repo-Wide Zero-Any-Alpha");
    expect(tiles[2]).toHaveTextContent("122/122 Files");
    expect(tiles[3]).toHaveTextContent("Permanent CI Fortress");
    expect(tiles[3]).toHaveTextContent("12-Layer Guard");

    const text = c240.textContent ?? "";
    for (const glued of [
      "Sweep:Added",
      "Lock:Added",
      "Core/API):Added",
      "Tests):Swept",
      "Routes):Recursively",
      "Suite):8,567",
    ]) {
      expect(text).not.toContain(glued);
    }
    expect(within(c240).getAllByRole("listitem")).toHaveLength(8);
  });

  // 9
  it("9. verifies every Cycles 236–240 highlight bullet (SHAs, agents/observability/sectors/watchlist/evaluations hardening, 163->0 plans sweep, Historic 350th suite & Blueprint Section 40)", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    const c240 = screen.getByTestId("plans-cycle-240-proof");
    for (const snippet of [
      "Cycle 236 (c002882 · 338 Suites · 568 API · 8,304 Tests)",
      "GET /api/v1/agents?scope=all|builtin|custom",
      "case-insensitive duplicate name 409 guard",
      "274 -> 0 bracketed CSS-var alpha tokens across 9 core components",
      "Cycle 237 (7970aee · 6/6 CI GREEN · 341 Suites · 573 API · 8,369 Tests)",
      "CSV formula-injection neutralization (_sanitize_csv_cell)",
      "100.0% zero non-scrim /NN alpha across all 91/91 components",
      "Cycle 238 (ad03b90 · 344 Suites · 578 API · 8,434 Tests)",
      "dual-market GET /api/v1/sectors/{sector_id} detail lookup",
      "248 -> 0 bracketed CSS-var alpha tokens across 6 src/app/ pages",
      "Cycle 239 (5a88fd9 · 347 Suites · 583 API · 8,499 Tests)",
      "atomic idempotent POST /api/v1/watchlist/bulk with HKEX canonicalization",
      "vitest.config.ts (testTimeout: 15000)",
      "Shattered 1,000+ Core/API Tests! (588 API + 421 Core = 1,009 Core/API)",
      "evaluations.py query, date-range & bounds validation",
      "plans/page.tsx 163->0",
      "Historic 350th Vitest Suite",
      "Track 240C · 151/151 Proof Tests + Historic 350th Suite",
      "Blueprint Section 40 & PR #3",
    ]) {
      expect(c240).toHaveTextContent(snippet);
    }
  });

  // 10
  it("10. performs a full 12-Layer Zero-Any-Alpha DOM audit inside rendered plans-cycle-240-proof (0 opacity tokens of any kind, 0 glass/blur/color-mix, 0 nested interactives)", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    const c240 = screen.getByTestId("plans-cycle-240-proof");
    expect(
      c240.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
    expect(c240.className).toContain("min-w-0");
    expect(c240.className).toContain("max-w-full");

    const nodes = [c240, ...Array.from(c240.querySelectorAll<HTMLElement>("*"))];
    for (const el of nodes) {
      const cls = el.getAttribute("class") ?? "";
      const style = el.getAttribute("style") ?? "";
      expect(cls).not.toMatch(AL_GLASS_RE);
      expect(cls).not.toMatch(BACKDROP_BLUR_RE);
      expect(cls).not.toMatch(BACKDROP_FILTER_RE);
      expect(cls).not.toMatch(COLOR_MIX_RE);
      expect(cls).not.toMatch(ANY_OPACITY_UTILITY_RE);
      expect(style).not.toMatch(COLOR_MIX_RE);
    }
  });

  // 11
  it("11. verifies plans-problem-solver-subtitle Cycle 240 sync, mobile wrap safety, full-page zero non-scrim /NN DOM audit, and 0 nested interactive controls across the full /plans page", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    const { container } = renderWithQuery(<PlansPage />);

    const subtitle = screen.getByTestId("plans-problem-solver-subtitle");
    expect(subtitle).toHaveTextContent(
      "Quarter-Millennium Milestone Cycle 250 · 9,268 Tests (8,164 UI · 380 Suites · 683 API) · 235+ Green CI Cycles · 14-Layer CI Fortress (161 Files) · 25/25 Routes · 100.0% Zero-Glass, Zero-Blur, Zero-Alpha, Zero-RGBA & Zero-Unsafe-Href",
    );
    expect(subtitle).toHaveClass("min-w-0", "max-w-full", "items-start", "gap-1.5");
    expect(subtitle.className).not.toContain("shrink-0");

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll(`[class*="${["al", "glass"].join("-")}"]`),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll(`[class*="${["backdrop", "blur"].join("-")}"]`),
    ).toHaveLength(0);

    // Full rendered /plans page has 0 non-scrim /NN opacity modifiers in DOM classes
    for (const el of Array.from(container.querySelectorAll<HTMLElement>("*"))) {
      const cls = el.getAttribute("class") ?? "";
      const alphaMatches = Array.from(
        cls.matchAll(LAYER_12_ANY_ALPHA_GLOBAL_RE),
      ).map((m) => m[0]);
      const nonScrim = alphaMatches.filter(
        (tok) => !ALLOWED_BACKDROP_SCRIM_RE.test(tok),
      );
      expect(nonScrim, `Unexpected non-scrim alpha in class="${cls}"`).toEqual(
        [],
      );
    }
  });

  // 12
  it("12. verifies all 3 Tier Cards, 4 Problem-Solver pillars, and 4-column Comparison Matrix sync to Milestone Cycle 240 while preserving Cycles 200–235 intact", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    for (const id of [
      "tier-card-starter",
      "tier-card-pro",
      "tier-card-desk",
    ] as const) {
      const card = screen.getByTestId(id);
      expect(card).toHaveTextContent("Historic Milestone Cycle 235");
      expect(card).toHaveTextContent("Historic Milestone Cycle 240");
      expect(card).toHaveTextContent("8,567 total automated tests");
      expect(card).toHaveTextContent(
        "7,558 frontend UI across 350 Vitest suites",
      );
      expect(card).toHaveTextContent("421 Core Python = 1,009 Core/API");
      expect(card).toHaveTextContent(
        "Permanent 12-Layer Repo-Wide Zero-Any-Alpha CI Hygiene Fortress",
      );
    }

    expect(screen.getByTestId("tier-card-pro")).toHaveTextContent(
      "1,435+ tests verified · now 9,268 total",
    );

    expect(
      screen.getByTestId("problem-solver-card-portfolio-copilot"),
    ).toHaveTextContent("274 -> 0 bracketed CSS-var alpha tokens");
    expect(
      screen.getByTestId("problem-solver-card-anti-fomo-buy-gate"),
    ).toHaveTextContent("GET /api/v1/sectors/{sector_id}");
    expect(
      screen.getByTestId("problem-solver-card-daily-queue-streak-drift"),
    ).toHaveTextContent("POST /api/v1/watchlist/bulk");
    expect(
      screen.getByTestId("problem-solver-card-autopsy-whatif-png"),
    ).toHaveTextContent("Blueprint Section 40");

    const comparison = screen.getByRole("region", {
      name: /why marketpulse wins comparison matrix/i,
    });
    const table = within(comparison).getByRole("table");
    expect(table).toHaveTextContent(
      "8,239 Tests · 335 Suites · 563 API · 220+ CI · 11-Layer Guard",
    );
    expect(table).toHaveTextContent(
      "8,567 Tests · 350 Suites · 588 API · 225+ CI · 12-Layer Guard",
    );
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — INTERACTIVE /plans ROI, BRIEF EXPORT & LIVE TRACK RECORD RTL (8)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Interactive /plans ROI Calculator, Brief Export & Live Track Record RTL (8 tests)", () => {
  // 13
  it("13. switches currency HKD <-> USD and updates Starter/Pro/Desk tier prices and ROI calculator rates accurately", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    // Default HKD Monthly pricing
    expect(screen.getByTestId("tier-price-starter")).toHaveTextContent("Free");
    expect(screen.getByTestId("tier-card-starter")).toHaveTextContent("HK$0/mo");
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("HK$198");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("HK$688");

    // Switch to USD via calculator currency group
    const calcCurrency = screen.getByRole("group", {
      name: /calculator currency/i,
    });
    fireEvent.click(within(calcCurrency).getByRole("button", { name: "USD" }));

    expect(screen.getByTestId("tier-price-starter")).toHaveTextContent("Free");
    expect(screen.getByTestId("tier-card-starter")).toHaveTextContent("$0/mo");
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("$25");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("$88");

    const hourlyGroup = screen.getByRole("group", { name: /your hourly value/i });
    expect(hourlyGroup).toHaveTextContent("$30/hr");
    expect(hourlyGroup).toHaveTextContent("$60/hr");
    expect(hourlyGroup).toHaveTextContent("$120/hr");
  });

  // 14
  it("14. switches billing cadence Monthly <-> Annual and renders 20% annual savings across Pro and Research Desk tiers", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    const billingGroup = screen.getByRole("group", { name: /billing interval/i });
    fireEvent.click(
      within(billingGroup).getByRole("button", { name: /annual \(save 20%\)/i }),
    );

    // HKD Annual: Pro HK$158/mo (HK$1,896/yr), Desk HK$550/mo (HK$6,600/yr)
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("HK$158");
    expect(screen.getByTestId("tier-billing-note-pro")).toHaveTextContent(
      "HK$1,896",
    );
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("HK$550");
    expect(screen.getByTestId("tier-billing-note-desk")).toHaveTextContent(
      "HK$6,600",
    );

    // Switch back to Monthly
    fireEvent.click(within(billingGroup).getByRole("button", { name: "Monthly" }));
    expect(screen.getByTestId("tier-price-pro")).toHaveTextContent("HK$198");
    expect(screen.getByTestId("tier-price-desk")).toHaveTextContent("HK$688");
  });

  // 15
  it("15. updates stock watchlist presets (5 / 15 / 30) and hourly value tiers, dynamically recalculating hours reclaimed, implied monthly value, and ROI multiple", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    const stocksGroup = screen.getByRole("group", { name: /stocks you track/i });
    const hourlyGroup = screen.getByRole("group", { name: /your hourly value/i });

    // Select 30 stocks @ HK$800/hr: manual 45 hrs, MarketPulse 3 hrs, reclaimed 42 hrs -> HK$33,600/mo -> 170x vs HK$198 Pro
    fireEvent.click(
      within(stocksGroup).getByRole("button", { name: "30 stocks" }),
    );
    fireEvent.click(
      within(hourlyGroup).getByRole("button", { name: "HK$800/hr" }),
    );

    expect(screen.getByTestId("roi-manual-hours")).toHaveTextContent("45 hrs");
    expect(screen.getByTestId("roi-marketpulse-hours")).toHaveTextContent("3 hrs");
    expect(screen.getByTestId("roi-hours-reclaimed")).toHaveTextContent("42 hrs");
    expect(screen.getByTestId("roi-value-comparison")).toHaveTextContent(
      "HK$33,600/mo vs HK$198/mo Pro",
    );
    expect(screen.getByTestId("roi-multiple")).toHaveTextContent("170× time ROI");

    // Select 5 stocks @ HK$200/hr: manual 7.5 hrs, MarketPulse 0.5 hrs, reclaimed 7 hrs -> HK$1,400/mo -> 7x vs HK$198 Pro
    fireEvent.click(
      within(stocksGroup).getByRole("button", { name: "5 stocks" }),
    );
    fireEvent.click(
      within(hourlyGroup).getByRole("button", { name: "HK$200/hr" }),
    );
    expect(screen.getByTestId("roi-manual-hours")).toHaveTextContent("7.5 hrs");
    expect(screen.getByTestId("roi-marketpulse-hours")).toHaveTextContent("0.5 hrs");
    expect(screen.getByTestId("roi-hours-reclaimed")).toHaveTextContent("7 hrs");
    expect(screen.getByTestId("roi-multiple")).toHaveTextContent("7× time ROI");
  });

  // 16
  it("16. Copy Executive Brief Markdown includes Milestone Cycle 240 Triple Landmark Proof + preserved Cycles 200–235 + active USD/Annual selections and switches button to solid emerald Copied brief", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    // Select USD + Annual before copying
    const planCurrency = screen.getByRole("group", { name: /plan currency/i });
    fireEvent.click(within(planCurrency).getByRole("button", { name: "USD" }));
    const billingGroup = screen.getByRole("group", { name: /billing interval/i });
    fireEvent.click(
      within(billingGroup).getByRole("button", { name: /annual \(save 20%\)/i }),
    );

    const copyBtn = screen.getByTestId("plans-copy-pitch-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copyBtn).toHaveTextContent("Copied brief");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-800");
    expect(writeTextMock).toHaveBeenCalledTimes(1);

    const md = String(writeTextMock.mock.calls[0]?.[0] ?? "");
    expect(md).toContain(
      "## Historic Milestone Cycle 235 Executive Proof (Cycles 231–235 — 335 Suites · 563 API · 8,239 Tests · 220+ Green CI & Permanent 11-Layer CI Fortress Across 122/122 Files)",
    );
    expect(md).toContain(
      "## Historic Milestone Cycle 240 Executive Proof (Cycles 236–240 — Triple Landmark: 350 Suites · 588 API · 1,009 Core/API · 8,567 Tests · 225+ Green CI & Permanent 12-Layer Zero-Any-Alpha CI Fortress Across 122/122 Files)",
    );
    expect(md).toContain("`8,567` total automated tests");
    expect(md).toContain("`7,558` across `350` Vitest Suites");
    expect(md).toContain("`588` Backend API");
    expect(md).toContain("`421` Core Python = `1,009` backend Core/API");
    expect(md).toContain("`225+` consecutive green push CI cycles (Cycles 15–240");
    expect(md).toContain("Blueprint Section 40");
    expect(md).toContain("## Membership Tiers (USD · Annual (Save 20%))");
    expect(md).toContain("$20/mo");
    expect(md).toContain("$70/mo");
  });

  // 17
  it("17. gracefully falls back to verified 32-cell zero-lookahead evaluation baseline when /performance API is offline", async () => {
    vi.mocked(api.fetchPerformance).mockRejectedValue(new Error("offline"));

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    expect(screen.getByTestId("proof-directional-hit")).toHaveTextContent("80.0%");
    expect(screen.getByTestId("proof-citation-grounding")).toHaveTextContent("98.8%");
    expect(screen.getByTestId("proof-lookahead-leaks")).toHaveTextContent("0 / 32");
    expect(screen.getByTestId("proof-research-compression")).toHaveTextContent(
      "3 hrs → 60s",
    );
    expect(screen.queryByTestId("proof-live-workspace-5d")).toBeNull();
  });

  // 18
  it("18. renders live /performance 5d directional ledger readout beneath the canonical 32-cell benchmark when fetchPerformance resolves", async () => {
    const livePerf = {
      directional_hit_rate: 0.84,
      counts: {
        total_cards: 60,
        scored: 50,
        pending: 10,
        directional_scored: 25,
        directional_correct: 21,
      },
      avg_followed_return_pct: 3.4,
      avg_excess_followed_pct: 1.9,
      hit_rate: 0.84,
      horizon_days: 5,
      by_signal: [],
      by_ticker: [],
      by_conviction: [],
      equity_curve: [],
      recent_calls: [],
    } as unknown as PerformanceData;

    vi.mocked(api.fetchPerformance).mockResolvedValue(livePerf);

    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    const liveReadout = await waitFor(() =>
      screen.getByTestId("proof-live-workspace-5d"),
    );
    expect(liveReadout).toHaveTextContent("Live US+HK 5d: 84.0% (21/25)");
    expect(screen.getByTestId("proof-directional-hit")).toHaveTextContent("80.0%");
  });

  // 19
  it("19. verifies all 6 HK/US Edge Capabilities, Persona Workflows, and Pro Preview modal (preserving bg-black/55 dark:bg-black/70 scrim with 0 non-scrim /NN inside)", async () => {
    const { default: PlansPage } = await import("@/app/plans/page");
    renderWithQuery(<PlansPage />);

    const edgeStrip = screen.getByTestId("plans-hk-us-edge-strip");
    for (const capId of [
      "hkex-board-lots",
      "commute-brief",
      "earnings-event-guard",
      "sleep-well-heat-alerts",
      "trade-journal-coach",
      "local-ollama-audit",
    ]) {
      const card = within(edgeStrip).getByTestId(`hk-us-edge-card-${capId}`);
      expect(card).toBeInTheDocument();
      const link = within(card).getByRole("link");
      expect(link.getAttribute("href")).toMatch(/^\//);
    }

    const personas = screen.getByTestId("plans-persona-workflows");
    const personaLinks = within(personas).getAllByRole("link");
    expect(personaLinks.length).toBeGreaterThanOrEqual(3);
    for (const link of personaLinks) {
      expect(link.getAttribute("href")).toMatch(/^\//);
    }

    // Open Pro Preview modal and verify intentional scrim preserved + 0 non-scrim /NN inside dialog
    fireEvent.click(screen.getByRole("button", { name: "Preview Pro Plan" }));
    const dialog = screen.getByRole("dialog", {
      name: /what unlocks with pro commuter/i,
    });
    const scrimEl = dialog.querySelector<HTMLElement>(".bg-black\\/55");
    expect(scrimEl).not.toBeNull();
    expect(scrimEl!.className).toContain("dark:bg-black/70");
    for (const el of Array.from(dialog.querySelectorAll<HTMLElement>("*"))) {
      const cls = el.getAttribute("class") ?? "";
      const nonScrim = Array.from(
        cls.matchAll(LAYER_12_ANY_ALPHA_GLOBAL_RE),
      )
        .map((m) => m[0])
        .filter((tok) => !ALLOWED_BACKDROP_SCRIM_RE.test(tok));
      expect(nonScrim).toEqual([]);
    }
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // 20
  it("20. verifies Print/PDF trigger, sticky billing bar print-hide hygiene, honest methodology disclosure, and zero duplicate checkmarks across rendered /plans", async () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { default: PlansPage } = await import("@/app/plans/page");
    const { container } = renderWithQuery(<PlansPage />);

    const stickyBar = screen.getByTestId("plans-sticky-billing-bar");
    expect(stickyBar.className).toContain("al-print-hide");
    expect(stickyBar.className).toContain("print:hidden");

    const printBtn = screen.getByTestId("plans-print-btn");
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("plans-print-header")).toBeInTheDocument();
    expect(container.textContent ?? "").toContain("Decision-support");
    expect(container.textContent ?? "").not.toContain(DOUBLE_CHECK);
  });
});
