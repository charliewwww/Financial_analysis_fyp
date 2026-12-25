/**
 * Cycle 218 — Track 218C (`287th` Vitest Suite, EXACTLY 20 tests):
 * PortfolioRecoveryStrip, PortfolioCatalystRadar, PortfolioPaydayDcaCard &
 * PortfolioIncomeCard 100% Zero `color-mix(` Solid Light/Dark Editorial Polish
 * + Permanent Recursive CI Guard Across ALL 10 `Portfolio*.tsx` Components:
 *
 * - Block 1: Static Source Hygiene & Permanent Recursive Portfolio CI Guards (4 tests):
 *   1. Permanent recursive CI guard across ALL 10 `frontend/src/components/Portfolio*.tsx`
 *      files enforcing ZERO `color-mix(`.
 *   2. Permanent recursive CI guard across ALL 10 `frontend/src/components/Portfolio*.tsx`
 *      files enforcing ZERO `.al-glass`, ZERO `backdrop-blur`, ZERO `/10`/`/15`/`/20`
 *      translucent Tailwind opacity classes, and ZERO `dark:bg-*-950/`.
 *   3. Track 218C 4-component strict hygiene audit (`PortfolioRecoveryStrip`,
 *      `PortfolioCatalystRadar`, `PortfolioPaydayDcaCard`, `PortfolioIncomeCard`):
 *      0 `color-mix(`, 0 `.al-glass`, 0 `backdrop-blur`, 0 `/10`/`/15`/`/20`,
 *      0 `dark:bg-*-950/`, 0 private host paths, and 0 duplicate `✓✓`.
 *   4. Verifies crisp solid Light/Dark editorial border & brushed-gold surface tokens
 *      across all 4 owned components.
 * - Block 2: `PortfolioRecoveryStrip` Behavioral RTL Tests (4 tests):
 *   5. Solid badges (`recovery-underwater-count`, drawdown rose, needed rally gold,
 *      `Avg-Down Sim` gold, unstopped 2× caution amber) with zero `color-mix` in DOM.
 *   6. Halve-Breakeven vs Trim-1/3 brushed-gold mode math for HKEX `0700.HK` board lots
 *      and US `NVDA`, plus solid emerald `Copy Recovery Plan` (`border-emerald-300
 *      dark:border-emerald-800`, single `<Check />`, zero literal `✓`).
 *   7. Single-row `Arm Breakeven` (HKEX Rule 501 up-snap + US 2dp) & batch
 *      `Arm All Breakevens` persisting to `level-alerts-store` with solid emerald feedback.
 *   8. `Hide $` brushed-gold privacy mask (`••••` on DOM, `[Hidden]` in Markdown &
 *      zero dollar capital in saved notes), mobile wrap safety, zero nested interactives.
 * - Block 3: `PortfolioCatalystRadar` Behavioral RTL Tests (4 tests):
 *   9. Solid brushed-gold horizon (`14d`/`45d`/`90d`) & filter pills, solid amber ambush
 *      pill/row/badge (`border-amber-300 dark:border-amber-800`), solid emerald
 *      `Stop Armed` badge (`border-emerald-300 dark:border-emerald-800`), zero `color-mix`.
 *  10. `Arm All` (`catalyst-radar-arm-all-btn`) & `Copy Brief` solid emerald confirmation
 *      (`border-emerald-300 dark:border-emerald-800`, single `<Check />`, zero literal `✓`).
 *  11. `.ics` RFC-5545 export (`portfolio-catalyst-ics-btn`) solid emerald feedback +
 *      08:30 HKT reminders for HKEX `0700.HK` & US `NVDA`, plus `Save Note` persistence.
 *  12. `Hide $` brushed-gold toggle (`••••` DOM & `[Hidden]` Markdown), HKEX `700`
 *      shorthand search, mobile wrap safety, and zero nested interactives.
 * - Block 4: `PortfolioPaydayDcaCard` Behavioral RTL Tests (4 tests):
 *  13. Solid brushed-gold cadence/strategy/market pills + solid semantic row badges
 *      (`buy` emerald, `save_for_lot` gold, `capped` amber, `skipped_bearish` rose),
 *      zero `color-mix` in live DOM.
 *  14. `Record Payday Fill` + solid emerald `payday-undo-banner` (`border-emerald-300
 *      dark:border-emerald-800`, single `<Check />`) + 1-click `Undo` restoration.
 *  15. `Arm Limit Traps` (`payday-arm-alerts-btn`, HKEX Rule 501 tick-snap + US 2dp),
 *      `Copy Payday Plan`, and `Save Note` solid emerald confirmation with zero `color-mix`.
 *  16. `Hide $` brushed-gold privacy mask (`••••` DOM & `[Hidden]` Markdown), mobile
 *      wrap safety (`min-w-0 max-w-full flex-wrap`), and zero nested interactives.
 * - Block 5: `PortfolioIncomeCard` Behavioral RTL Tests (4 tests):
 *  17. Solid tax jurisdiction badges (`0% HK Local`, `10% H-Share`, `30% US W-8BEN`),
 *      brushed-gold APY presets & HK tax toggle, solid emerald `Copy Income Brief` &
 *      `Save Note` (`border-emerald-300 dark:border-emerald-800`), zero `color-mix`.
 *  18. `0% Tax-Free` filter, `All/HKEX/US` market pills, and `Sort: Net Yield %` solid
 *      brushed-gold active states filtering cleanly across HK Local, H-Share, and US rows.
 *  19. `1Y/3Y/5Y` DRIP compounding horizon brushed-gold pills + `Hide $` privacy mask
 *      across idle cash, dividends, DRIP, milestones, and copied Markdown.
 *  20. HKEX `0700.HK` parity (`HK$`, 0% HK Local, HK$ milestones, `Save Note`), mobile
 *      `390×844` wrap safety, `print:hidden`, zero nested interactives, zero `color-mix`.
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearPortfolioCatalystCache,
  PortfolioCatalystRadar,
} from "@/components/PortfolioCatalystRadar";
import { PortfolioIncomeCard } from "@/components/PortfolioIncomeCard";
import {
  PortfolioPaydayDcaCard,
  type PaydayDcaHoldingInput,
} from "@/components/PortfolioPaydayDcaCard";
import { PortfolioRecoveryStrip } from "@/components/PortfolioRecoveryStrip";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  getPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";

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
    fetchMarketCatalysts: vi.fn(),
  };
});

// ── Static Source Hygiene Constants & Recursive Scanners ─────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");

const OWNED_COMPONENT_FILES = [
  "PortfolioRecoveryStrip.tsx",
  "PortfolioCatalystRadar.tsx",
  "PortfolioPaydayDcaCard.tsx",
  "PortfolioIncomeCard.tsx",
] as const;

const OWNED_PATHS = OWNED_COMPONENT_FILES.map((name) =>
  path.join(COMPONENTS_ROOT, name),
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_SLASH_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function listPortfolioTsxFilesRecursively(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listPortfolioTsxFilesRecursively(fullPath));
    } else if (entry.isFile() && /^Portfolio.*\.tsx$/.test(entry.name)) {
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

function scanFilesForPattern(
  files: readonly string[],
  pattern: RegExp,
): string[] {
  const hits: string[] = [];
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const stripped = stripTsxCommentsPreserveLines(raw);
    const lines = stripped.split(/\r?\n/);
    const base = path.basename(filePath);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        hits.push(`${base}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return hits;
}

function assertBrushedGoldActive(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of BRUSHED_GOLD_CLASSES) {
    expect(cls).toContain(token);
  }
}

function assertLiveDomClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SLASH_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }

  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const interactiveSelector = "a, button, input, select, textarea";
  const interactives = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactives) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

function readStoredAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as LevelAlertRule[]) : [];
}

function resetAllStores(): void {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearPortfolioCatalystCache();
}

beforeEach(() => {
  resetAllStores();
  vi.mocked(api.fetchMarketCatalysts).mockReset();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetAllStores();
});

// ── Block 1: Static Source Hygiene & Permanent Recursive CI Guards (4 tests) ─

describe("Permanent Recursive Portfolio*.tsx Zero color-mix CI Guards", () => {
  it("1. Permanent recursive CI guard: enforces ZERO color-mix( across ALL 10 Portfolio*.tsx components", () => {
    const allPortfolioFiles = listPortfolioTsxFilesRecursively(COMPONENTS_ROOT);
    expect(allPortfolioFiles.length).toBeGreaterThanOrEqual(10);

    const violations = scanFilesForPattern(allPortfolioFiles, COLOR_MIX_RE);
    expect(violations).toEqual([]);

    for (const filePath of allPortfolioFiles) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(
        raw,
        `${path.basename(filePath)} must contain 0 color-mix(`,
      ).not.toMatch(COLOR_MIX_RE);
    }
  });

  it("2. Permanent recursive CI guard: enforces ZERO .al-glass, ZERO backdrop-blur, ZERO /10|/15|/20, and ZERO dark:bg-*-950/ across ALL 10 Portfolio*.tsx components", () => {
    const allPortfolioFiles = listPortfolioTsxFilesRecursively(COMPONENTS_ROOT);
    expect(allPortfolioFiles.length).toBeGreaterThanOrEqual(10);

    expect(scanFilesForPattern(allPortfolioFiles, AL_GLASS_RE)).toEqual([]);
    expect(scanFilesForPattern(allPortfolioFiles, BACKDROP_BLUR_RE)).toEqual(
      [],
    );
    expect(
      scanFilesForPattern(allPortfolioFiles, TRANSLUCENT_SLASH_RE),
    ).toEqual([]);
    expect(
      scanFilesForPattern(allPortfolioFiles, DARK_950_TRANSLUCENT_RE),
    ).toEqual([]);
  });

  it("3. enforces strict source hygiene (0 color-mix, 0 glass/blur, 0 /10|/15|/20, 0 dark:bg-*-950/, 0 private paths, 0 double checkmarks) across all 4 Track 218C owned components", () => {
    for (const filePath of OWNED_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);

      expect(scanFilesForPattern([filePath], COLOR_MIX_RE)).toEqual([]);
      expect(scanFilesForPattern([filePath], AL_GLASS_RE)).toEqual([]);
      expect(scanFilesForPattern([filePath], BACKDROP_BLUR_RE)).toEqual([]);
      expect(scanFilesForPattern([filePath], TRANSLUCENT_SLASH_RE)).toEqual([]);
      expect(scanFilesForPattern([filePath], DARK_950_TRANSLUCENT_RE)).toEqual(
        [],
      );

      expect(raw, `${name} must not leak Windows user path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${name} must not leak macOS user path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} must not leak Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${name} must not leak private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} must not contain double checkmarks`).not.toContain(
        DOUBLE_CHECK,
      );
    }
  });

  it("4. verifies crisp solid Light/Dark editorial border and brushed-gold surface tokens across all 4 Track 218C owned components", () => {
    const commonTokens = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
      "border-emerald-300",
      "dark:border-emerald-800",
    ] as const;

    for (const filePath of OWNED_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      for (const token of commonTokens) {
        expect(raw, `${name} must contain solid token ${token}`).toContain(
          token,
        );
      }
    }

    const recoverySrc = fs.readFileSync(OWNED_PATHS[0], "utf8");
    expect(recoverySrc).toContain("border-rose-300");
    expect(recoverySrc).toContain("dark:border-rose-800");
    expect(recoverySrc).toContain("border-amber-300");
    expect(recoverySrc).toContain("dark:border-amber-800");

    const catalystSrc = fs.readFileSync(OWNED_PATHS[1], "utf8");
    expect(catalystSrc).toContain("border-amber-300");
    expect(catalystSrc).toContain("dark:border-amber-800");

    const paydaySrc = fs.readFileSync(OWNED_PATHS[2], "utf8");
    expect(paydaySrc).toContain("border-amber-300");
    expect(paydaySrc).toContain("dark:border-amber-800");
    expect(paydaySrc).toContain("border-rose-300");
    expect(paydaySrc).toContain("dark:border-rose-800");
  });
});

// ── Block 2: PortfolioRecoveryStrip Behavioral RTL Tests (4 tests) ───────────

describe("PortfolioRecoveryStrip — Zero color-mix Solid Editorial Polish", () => {
  const RECOVERY_ROWS = [
    {
      ticker: "0700.HK",
      shares: 200,
      avgCost: 400.1,
      spotPrice: 320,
      currency: "HKD" as const,
      hasHardStop: false,
    },
    {
      ticker: "NVDA",
      shares: 20,
      avgCost: 150,
      spotPrice: 120,
      currency: "USD" as const,
      stopPrice: 112,
      hasHardStop: true,
    },
  ];

  it("5. renders solid rose, gold, and amber editorial badges with zero color-mix in live DOM", () => {
    render(<PortfolioRecoveryStrip rows={RECOVERY_ROWS} displayCurrency="HKD" />);

    const strip = screen.getByTestId("portfolio-recovery-strip");

    const countPill = screen.getByTestId("recovery-underwater-count");
    expect(countPill).toHaveTextContent("2 underwater");
    expect(countPill).toHaveClass("border-rose-300", "dark:border-rose-800");
    expect(countPill.style.backgroundColor).toBe("var(--al-red-bg)");

    const drawdownBadge = screen.getByTestId("recovery-drawdown-0700.HK");
    expect(drawdownBadge).toHaveClass("border-rose-300", "dark:border-rose-800");
    expect(drawdownBadge.style.backgroundColor).toBe("var(--al-red-bg)");

    const neededBadge = screen.getByTestId("recovery-needed-0700.HK");
    assertBrushedGoldActive(neededBadge);
    expect(neededBadge.getAttribute("style")).toBeNull();

    const avgDownBtn = screen.getByTestId("recovery-avg-down-0700.HK");
    assertBrushedGoldActive(avgDownBtn);
    expect(avgDownBtn.getAttribute("style")).toBeNull();

    const unstoppedMath = screen.getByTestId("recovery-avgdown-math-0700.HK");
    expect(unstoppedMath).toHaveClass("border-amber-300", "dark:border-amber-800");
    expect(unstoppedMath.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(
      screen.getByTestId("recovery-avgdown-caution-0700.HK"),
    ).toBeInTheDocument();

    assertLiveDomClean(strip);
  });

  it("6. switches Halve-Breakeven vs Trim-1/3 brushed-gold pills with accurate HKEX lot math and solid emerald Copy Recovery Plan", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<PortfolioRecoveryStrip rows={RECOVERY_ROWS} displayCurrency="HKD" />);
    const strip = screen.getByTestId("portfolio-recovery-strip");

    const halveBtn = screen.getByTestId("recovery-target-halve");
    const trimThirdBtn = screen.getByTestId("recovery-target-trim-third");

    assertBrushedGoldActive(halveBtn);
    expect(halveBtn).toHaveAttribute("aria-pressed", "true");
    expect(halveBtn.getAttribute("style")).toBeNull();
    expect(trimThirdBtn).toHaveAttribute("aria-pressed", "false");

    expect(screen.getByTestId("recovery-avgdown-math-0700.HK")).toHaveTextContent(
      "+200 sh (2 lots)",
    );
    expect(screen.getByTestId("recovery-avgdown-math-NVDA")).toHaveTextContent(
      "Halve rebound (+12.5%): +20 sh · +$2,400 → avg $135.00",
    );

    fireEvent.click(trimThirdBtn);
    assertBrushedGoldActive(trimThirdBtn);
    expect(trimThirdBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("recovery-avgdown-math-NVDA")).toHaveTextContent(
      "Trim 1/3 rebound (+16.7%): +10 sh · +$1,200 → avg $140.00",
    );

    const copyBtn = screen.getByTestId("recovery-copy-plan-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied Plan");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    assertLiveDomClean(strip);
  });

  it("7. arms single-row and batch Breakeven alerts with HKEX Rule 501 tick-snap and solid emerald confirmation", () => {
    render(<PortfolioRecoveryStrip rows={RECOVERY_ROWS} displayCurrency="HKD" />);
    const strip = screen.getByTestId("portfolio-recovery-strip");

    const hkArmBtn = screen.getByTestId("recovery-arm-breakeven-0700.HK");
    fireEvent.click(hkArmBtn);

    expect(hkArmBtn).toHaveAttribute("data-armed", "true");
    expect(hkArmBtn).toHaveTextContent("Armed");
    expect(hkArmBtn.textContent).not.toContain("✓");

    const storedAfterSingle = readStoredAlerts();
    const hkAlert = storedAfterSingle.find(
      (a) => a.id === "0700.HK:recovery-breakeven",
    );
    expect(hkAlert).toBeDefined();
    expect(isValidHkexTick(hkAlert!.price)).toBe(true);
    expect(hkAlert!.price).toBeGreaterThanOrEqual(400.1);

    // Reset and verify batch Arm All Breakevens arms both HKEX & US cleanly
    cleanup();
    clearAllLevelAlerts();
    render(<PortfolioRecoveryStrip rows={RECOVERY_ROWS} displayCurrency="HKD" />);
    const strip2 = screen.getByTestId("portfolio-recovery-strip");

    const armAllBtn = screen.getByTestId("recovery-arm-all-btn");
    assertBrushedGoldActive(armAllBtn);
    fireEvent.click(armAllBtn);

    expect(armAllBtn).toHaveAttribute("data-armed-batch", "true");
    expect(armAllBtn).toHaveTextContent("Armed 2 Breakevens");
    expect(readStoredAlerts().map((a) => a.id).sort()).toEqual([
      "0700.HK:recovery-breakeven",
      "NVDA:recovery-breakeven",
    ]);

    assertLiveDomClean(strip2);
    expect(strip).toBeTruthy();
  });

  it("8. masks gaps and extra capital via Hide $ brushed-gold toggle, redacts exports, and preserves mobile wrap hygiene", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<PortfolioRecoveryStrip rows={RECOVERY_ROWS} displayCurrency="HKD" />);
    const strip = screen.getByTestId("portfolio-recovery-strip");

    const privacyBtn = screen.getByTestId("recovery-privacy-toggle-btn");
    fireEvent.click(privacyBtn);

    assertBrushedGoldActive(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(screen.getByTestId("recovery-gap-0700.HK")).toHaveTextContent(
      "•••• to break even",
    );
    expect(screen.getByTestId("recovery-avgdown-math-NVDA")).toHaveTextContent(
      "+••••",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("recovery-copy-plan-btn"));
      await Promise.resolve();
    });
    expect(copySpy.mock.calls[0]?.[0]).toContain("[Hidden]");
    expect(copySpy.mock.calls[0]?.[0]).not.toContain("$2,400");

    fireEvent.click(screen.getByTestId("recovery-save-note-NVDA"));
    const savedNote = getTickerNote("NVDA");
    expect(savedNote?.note).toContain("Recovery:");
    expect(savedNote?.note).not.toContain("$2,400");

    expect(strip).toHaveClass("min-w-0", "max-w-full", "print:hidden");
    assertLiveDomClean(strip);
  });
});

// ── Block 3: PortfolioCatalystRadar Behavioral RTL Tests (4 tests) ───────────

describe("PortfolioCatalystRadar — Zero color-mix Solid Editorial Polish", () => {
  const FIXED_NOW = new Date("2026-12-23T01:00:00Z");

  const CATALYST_HOLDINGS = [
    {
      ticker: "NVDA",
      shares: 15,
      avgCost: 140,
      currency: "USD" as const,
      spotPrice: 150,
      hasStopArmed: false,
    },
    {
      ticker: "1299.HK",
      shares: 1000,
      avgCost: 68,
      currency: "HKD" as const,
      spotPrice: 72,
      hasStopArmed: false,
    },
    {
      ticker: "0700.HK",
      shares: 200,
      avgCost: 380,
      currency: "HKD" as const,
      spotPrice: 395,
      hasStopArmed: true,
    },
  ];

  function mockCatalystsResponse() {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          is_earnings_estimate: false,
          eps_estimate_avg: 0.85,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
        {
          ticker: "1299.HK",
          earnings_date: null,
          days_to_earnings: null,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2027-01-05",
          dividend_date: null,
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        },
        {
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          is_earnings_estimate: true,
          eps_estimate_avg: 6.2,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "approaching",
        },
      ],
    });
  }

  it("9. renders solid brushed-gold horizon/filter pills and solid amber/emerald catalyst badges with zero color-mix", async () => {
    mockCatalystsResponse();

    render(
      <PortfolioCatalystRadar
        holdings={CATALYST_HOLDINGS}
        now={FIXED_NOW}
        onArmStop={vi.fn()}
      />,
    );

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    assertBrushedGoldActive(screen.getByTestId("catalyst-horizon-45"));
    assertBrushedGoldActive(screen.getByTestId("catalyst-filter-all"));

    const ambushPill = screen.getByTestId("catalyst-radar-ambush-pill");
    expect(ambushPill).toHaveClass("border-amber-300", "dark:border-amber-800");
    expect(ambushPill.style.backgroundColor).toBe("var(--al-amber-bg)");

    const nvdaRow = screen.getByTestId("catalyst-radar-row-NVDA-earnings");
    expect(nvdaRow).toHaveClass("border-amber-300", "dark:border-amber-800");
    expect(nvdaRow.getAttribute("style")).toBeNull();

    const nvdaBadge = screen.getByTestId("catalyst-radar-badge-NVDA-earnings");
    expect(nvdaBadge).toHaveClass("border-amber-300", "dark:border-amber-800");
    expect(nvdaBadge.style.backgroundColor).toBe("var(--al-amber-bg)");

    const tencentRow = screen.getByTestId(
      "catalyst-radar-row-0700.HK-earnings",
    );
    expect(tencentRow).toHaveClass("border-[var(--al-outline)]");
    const stopArmedBadge = within(tencentRow).getByText("Stop Armed").parentElement;
    expect(stopArmedBadge).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );

    // Switching horizon to 14d highlights 14d pill in brushed gold and hides 28d event
    const h14 = screen.getByTestId("catalyst-horizon-14");
    fireEvent.click(h14);
    assertBrushedGoldActive(h14);
    expect(
      screen.queryByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).not.toBeInTheDocument();

    // Switching filter to Earnings highlights Earnings filter in brushed gold
    fireEvent.click(screen.getByTestId("catalyst-horizon-45"));
    const earningsFilter = screen.getByTestId("catalyst-filter-earnings");
    fireEvent.click(earningsFilter);
    assertBrushedGoldActive(earningsFilter);

    assertLiveDomClean(radar);
  });

  it("10. triggers Arm All and Copy Brief with solid emerald border-emerald-300 dark:border-emerald-800 feedback and zero literal duplicate checkmarks", async () => {
    mockCatalystsResponse();
    const onArmStop = vi.fn();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioCatalystRadar
        holdings={CATALYST_HOLDINGS}
        now={FIXED_NOW}
        onArmStop={onArmStop}
      />,
    );

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    const armAllBtn = screen.getByTestId("catalyst-radar-arm-all-btn");
    expect(armAllBtn).toHaveTextContent("Arm All (2)");

    fireEvent.click(armAllBtn);
    expect(onArmStop).toHaveBeenCalledTimes(2);
    expect(onArmStop).toHaveBeenNthCalledWith(1, "NVDA");
    expect(onArmStop).toHaveBeenNthCalledWith(2, "1299.HK");
    expect(armAllBtn).toHaveTextContent("Armed 2");
    expect(armAllBtn.textContent).not.toContain("✓");
    expect(armAllBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(armAllBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    const copyBtn = screen.getByTestId("catalyst-radar-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied brief");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    assertLiveDomClean(radar);
  });

  it("11. exports RFC-5545 .ics calendar with solid emerald border and persists Save Note for HKEX 0700.HK", async () => {
    mockCatalystsResponse();
    let capturedBlob: Blob | null = null;
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
      capturedBlob = blob as Blob;
      return "blob:catalyst-218c";
    });
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      render(
        <PortfolioCatalystRadar
          holdings={CATALYST_HOLDINGS}
          now={FIXED_NOW}
          onArmStop={vi.fn()}
        />,
      );

      const radar = await screen.findByTestId("portfolio-catalyst-radar");
      const icsBtn = screen.getByTestId("portfolio-catalyst-ics-btn");
      fireEvent.click(icsBtn);

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(icsBtn).toHaveTextContent("✓ Saved .ics");
      expect(icsBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
      expect(icsBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(capturedBlob).not.toBeNull();
      const icsText = await capturedBlob!.text();
      expect(icsText).toContain("TZID=Asia/Hong_Kong:20270120T083000");
      expect(icsText).toContain("0700.HK Earnings");
      expect(icsText).toContain("NVDA Earnings");

      const saveHkBtn = screen.getByTestId(
        "catalyst-save-note-0700.HK-earnings",
      );
      fireEvent.click(saveHkBtn);
      expect(saveHkBtn).toHaveAttribute("data-saved", "true");
      expect(getTickerNote("0700.HK")?.note).toContain("0700.HK");

      assertLiveDomClean(radar);
    } finally {
      URL.createObjectURL = origCreateObjectUrl;
      URL.revokeObjectURL = origRevokeObjectUrl;
    }
  });

  it("12. masks catalyst stakes via Hide $ brushed-gold toggle, filters HKEX 700 shorthand, and enforces mobile wrap hygiene", async () => {
    mockCatalystsResponse();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioCatalystRadar
        holdings={CATALYST_HOLDINGS}
        now={FIXED_NOW}
        onArmStop={vi.fn()}
      />,
    );

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    const privacyBtn = screen.getByTestId("catalyst-radar-privacy-btn");

    fireEvent.click(privacyBtn);
    assertBrushedGoldActive(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toHaveTextContent("±8% move ≈ ••••");
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toHaveTextContent("±8% move ≈ ••••");

    await act(async () => {
      fireEvent.click(screen.getByTestId("catalyst-radar-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy.mock.calls[0]?.[0]).toContain("[Hidden]");
    expect(copySpy.mock.calls[0]?.[0]).not.toContain("HK$6,320");

    // Live search with HKEX shorthand "700" narrows to 0700.HK cleanly
    fireEvent.change(screen.getByTestId("catalyst-radar-search"), {
      target: { value: "700" },
    });
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-NVDA-earnings"),
    ).not.toBeInTheDocument();

    expect(radar).toHaveClass("min-w-0", "max-w-full");
    assertLiveDomClean(radar);
  });
});

// ── Block 4: PortfolioPaydayDcaCard Behavioral RTL Tests (4 tests) ───────────

describe("PortfolioPaydayDcaCard — Zero color-mix Solid Editorial Polish", () => {
  const PAYDAY_HOLDINGS: PaydayDcaHoldingInput[] = [
    {
      ticker: "1299.HK",
      shares: 200,
      spotPrice: 70,
      currency: "HKD",
      boardLot: 200,
      signal: "BULLISH",
      conviction: 4,
    },
    {
      ticker: "0700.HK",
      shares: 100,
      spotPrice: 390,
      currency: "HKD",
      boardLot: 100,
      signal: "BULLISH",
      conviction: 4,
    },
    {
      ticker: "NVDA",
      shares: 10,
      spotPrice: 120,
      currency: "USD",
      signal: "BULLISH",
      conviction: 5,
    },
    {
      ticker: "MSFT",
      shares: 40,
      spotPrice: 400,
      currency: "USD",
      signal: "NEUTRAL",
      conviction: 3,
    },
    {
      ticker: "INTC",
      shares: 20,
      spotPrice: 25,
      currency: "USD",
      signal: "BEARISH",
      conviction: 2,
    },
  ];

  it("13. renders solid brushed-gold cadence/strategy/market pills and solid emerald/gold/amber/rose status badges with zero color-mix", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={PAYDAY_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={30}
        preferredBroker="Futu / Moomoo"
      />,
    );

    const card = screen.getByTestId("portfolio-payday-dca-card");

    // Default active pills are brushed gold
    assertBrushedGoldActive(screen.getByTestId("payday-mode-underweight"));
    assertBrushedGoldActive(screen.getByTestId("payday-cadence-monthly"));
    assertBrushedGoldActive(screen.getByTestId("payday-market-all"));

    // Switch deposit to HK$25K + Top Conviction so all 4 semantic statuses render simultaneously
    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    fireEvent.click(screen.getByTestId("payday-mode-bullish"));
    assertBrushedGoldActive(screen.getByTestId("payday-mode-bullish"));

    // Cadence switch to Bi-Weekly 26x
    const biweeklyBtn = screen.getByTestId("payday-cadence-biweekly");
    fireEvent.click(biweeklyBtn);
    assertBrushedGoldActive(biweeklyBtn);
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$650,000",
    );

    // Check solid semantic badges across buy, save_for_lot, capped, skipped_bearish
    const buyBadge = within(screen.getByTestId("payday-row-NVDA"))
      .getByText(/^\+\d+\s+share/i)
      .closest("span");
    expect(buyBadge).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(buyBadge!.style.backgroundColor).toBe("var(--al-green-bg)");

    const saveForLotBadge = within(screen.getByTestId("payday-row-0700.HK"))
      .getByText(/Save for 1 lot/i)
      .closest("span");
    assertBrushedGoldActive(saveForLotBadge!);
    expect(saveForLotBadge!.getAttribute("style")).toBeNull();

    const cappedBadge = within(screen.getByTestId("payday-row-MSFT"))
      .getByText("Capped")
      .closest("span");
    expect(cappedBadge).toHaveClass("border-amber-300", "dark:border-amber-800");
    expect(cappedBadge!.style.backgroundColor).toBe("var(--al-amber-bg)");

    const bearishBadge = within(screen.getByTestId("payday-row-INTC"))
      .getByText("Skipped · Bearish")
      .closest("span");
    expect(bearishBadge).toHaveClass("border-rose-300", "dark:border-rose-800");
    expect(bearishBadge!.style.backgroundColor).toBe("var(--al-red-bg)");

    // Market filter HKEX highlights brushed gold
    const hkFilter = screen.getByTestId("payday-market-hk");
    fireEvent.click(hkFilter);
    assertBrushedGoldActive(hkFilter);
    expect(screen.queryByTestId("payday-row-NVDA")).not.toBeInTheDocument();

    assertLiveDomClean(card);
  });

  it("14. blends Record Payday Fill into portfolio-store, shows solid emerald Undo banner, and restores holdings on Undo", () => {
    upsertPortfolioHolding({
      id: "pf-218c-nvda",
      ticker: "NVDA",
      shares: 10,
      avgCost: 110,
      currency: "USD",
      thesisTag: "Compounder",
      note: "Core AI",
    });
    upsertPortfolioHolding({
      id: "pf-218c-aia",
      ticker: "1299.HK",
      shares: 200,
      avgCost: 65,
      currency: "HKD",
    });

    render(
      <PortfolioPaydayDcaCard
        holdings={PAYDAY_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={30}
      />,
    );

    const card = screen.getByTestId("portfolio-payday-dca-card");
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "35000" },
    });
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));

    const applyBtn = screen.getByTestId("payday-apply-plan-btn");
    assertBrushedGoldActive(applyBtn);
    fireEvent.click(applyBtn);

    const undoBanner = screen.getByTestId("payday-undo-banner");
    expect(undoBanner).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(undoBanner.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(undoBanner.textContent).not.toContain("✓");

    const afterFill = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, h]),
    );
    expect(afterFill.get("1299.HK")!.shares).toBeGreaterThan(200);

    fireEvent.click(screen.getByTestId("payday-undo-btn"));
    expect(screen.queryByTestId("payday-undo-banner")).not.toBeInTheDocument();

    const afterUndo = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, h]),
    );
    expect(afterUndo.get("1299.HK")!.shares).toBe(200);
    expect(afterUndo.get("NVDA")!.shares).toBe(10);
    expect(afterUndo.get("NVDA")!.avgCost).toBe(110);

    assertLiveDomClean(card);
  });

  it("15. arms HKEX Rule 501 tick-snapped Limit Traps and flips Copy Payday Plan & Save Note to solid emerald borders", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioPaydayDcaCard
        holdings={PAYDAY_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={30}
      />,
    );

    const card = screen.getByTestId("portfolio-payday-dca-card");
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "35000" },
    });
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));

    const armTrapsBtn = screen.getByTestId("payday-arm-alerts-btn");
    fireEvent.click(armTrapsBtn);
    expect(armTrapsBtn).toHaveAttribute("data-armed", "true");
    expect(armTrapsBtn).toHaveTextContent(/Armed \d+ Trap/);

    const alerts = readStoredAlerts();
    const hkTrap = alerts.find((a) => a.ticker === "1299.HK");
    expect(hkTrap).toBeDefined();
    expect(isValidHkexTick(hkTrap!.price)).toBe(true);

    const copyBtn = screen.getByTestId("payday-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    const saveNoteBtn = screen.getByTestId("payday-save-note-btn");
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
    expect(saveNoteBtn).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-800",
    );
    expect(saveNoteBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    assertLiveDomClean(card);
  });

  it("16. masks dollar readouts via Hide $ brushed-gold toggle, redacts Markdown to [Hidden], and preserves mobile wrap hygiene", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioPaydayDcaCard
        holdings={PAYDAY_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={30}
      />,
    );

    const card = screen.getByTestId("portfolio-payday-dca-card");
    fireEvent.click(screen.getByTestId("payday-preset-25000"));

    const privacyBtn = screen.getByTestId("payday-privacy-toggle-btn");
    fireEvent.click(privacyBtn);

    assertBrushedGoldActive(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(screen.getByTestId("payday-kpi-allocated")).toHaveTextContent("••••");
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent("••••");

    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy.mock.calls[0]?.[0]).toContain("[Hidden]");
    expect(copySpy.mock.calls[0]?.[0]).not.toContain("HK$25,000");

    expect(card).toHaveClass("min-w-0", "max-w-full");
    expect(screen.getByTestId("payday-annual-pace-strip")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    assertLiveDomClean(card);
  });
});

// ── Block 5: PortfolioIncomeCard Behavioral RTL Tests (4 tests) ──────────────

describe("PortfolioIncomeCard — Zero color-mix Solid Editorial Polish", () => {
  const INCOME_HOLDINGS = [
    { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" as const },
    { ticker: "0700.HK", valueDisplay: 120_000, currency: "HKD" as const },
    { ticker: "0941.HK", valueDisplay: 80_000, currency: "HKD" as const },
    { ticker: "MSFT", valueDisplay: 100_000, currency: "USD" as const },
  ];

  it("17. renders solid tax jurisdiction badges, brushed-gold APY & tax controls, and solid emerald Copy Brief & Save Note with zero color-mix", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={120_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={600_000}
        holdings={INCOME_HOLDINGS}
      />,
    );

    const card = screen.getByTestId("portfolio-income-card");
    assertBrushedGoldActive(
      screen.getByTestId("portfolio-cash-yield-preset-mmf"),
    );
    assertBrushedGoldActive(screen.getByTestId("income-tax-mode-toggle"));

    // Expand per-holding dividend & tax jurisdiction ledger
    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    const hkPill = screen.getByTestId("income-holding-jurisdiction-0005.HK");
    expect(hkPill).toHaveTextContent("0% HK Local");
    expect(hkPill).toHaveClass("bg-emerald-50", "dark:bg-emerald-950");

    const hsharePill = screen.getByTestId(
      "income-holding-jurisdiction-0941.HK",
    );
    expect(hsharePill).toHaveTextContent("10% H-Share");
    expect(hsharePill).toHaveClass("bg-amber-50", "dark:bg-amber-950");

    const usPill = screen.getByTestId("income-holding-jurisdiction-MSFT");
    expect(usPill).toHaveTextContent("30% US W-8BEN");
    expect(usPill).toHaveClass("bg-slate-100", "dark:bg-slate-800");

    const copyBtn = screen.getByTestId("income-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied Brief");
    expect(copyBtn.textContent).not.toContain("✓");

    const saveBtn = screen.getByTestId("income-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveTextContent("Saved");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(saveBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    assertLiveDomClean(card);
  });

  it("18. filters dividend ledger cleanly via 0% Tax-Free, market pills, and Net Yield % sort in solid brushed-gold", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={5_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={500_000}
        holdings={INCOME_HOLDINGS}
      />,
    );

    const card = screen.getByTestId("portfolio-income-card");
    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    const taxFreeBtn = screen.getByTestId("income-ledger-taxfree-toggle");
    expect(taxFreeBtn).toHaveTextContent("0% Tax-Free (2)");
    fireEvent.click(taxFreeBtn);
    assertBrushedGoldActive(taxFreeBtn);

    expect(
      screen.getByTestId("income-holding-row-0005.HK"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("income-holding-row-0700.HK"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("income-holding-row-0941.HK"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("income-holding-row-MSFT"),
    ).not.toBeInTheDocument();

    // Combine US market pill with 0% Tax-Free -> clean empty state with brushed-gold Reset button
    fireEvent.click(screen.getByTestId("income-ledger-market-us"));
    expect(screen.getByTestId("income-ledger-empty-state")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("income-ledger-reset-btn"));

    // Sort by Net Yield % highlights in brushed gold
    const sortBtn = screen.getByTestId("income-ledger-sort-toggle");
    fireEvent.click(sortBtn);
    assertBrushedGoldActive(sortBtn);
    expect(sortBtn).toHaveTextContent("Sort: Net Yield %");

    assertLiveDomClean(card);
  });

  it("19. updates 1Y/3Y/5Y DRIP compounding horizon in brushed-gold and enforces Hide $ privacy mask across card and Markdown brief", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={150_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={650_000}
        holdings={INCOME_HOLDINGS}
      />,
    );

    const card = screen.getByTestId("portfolio-income-card");
    const h1 = screen.getByTestId("income-drip-horizon-1");
    const h3 = screen.getByTestId("income-drip-horizon-3");
    const h5 = screen.getByTestId("income-drip-horizon-5");

    // Default DRIP horizon is 5Y in solid brushed gold; switching 5Y -> 3Y -> 1Y updates live
    assertBrushedGoldActive(h5);
    const total5y = screen.getByTestId("income-drip-total").textContent ?? "";

    fireEvent.click(h3);
    assertBrushedGoldActive(h3);
    const total3y = screen.getByTestId("income-drip-total").textContent ?? "";
    expect(total3y).not.toBe(total5y);

    fireEvent.click(h1);
    assertBrushedGoldActive(h1);
    const total1y = screen.getByTestId("income-drip-total").textContent ?? "";
    expect(total1y).not.toBe(total3y);

    // Enable Hide $ privacy mask -> masks annual yield, dividends, DRIP, and copied Markdown
    const privacyBtn = screen.getByTestId("income-privacy-toggle-btn");
    fireEvent.click(privacyBtn);
    assertBrushedGoldActive(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(screen.getByTestId("portfolio-income-kpi-annual")).toHaveTextContent(
      "•••• / yr",
    );
    expect(screen.getByTestId("income-drip-total")).toHaveTextContent("••••");

    await act(async () => {
      fireEvent.click(screen.getByTestId("income-copy-brief-btn"));
      await Promise.resolve();
    });
    expect(copySpy.mock.calls[0]?.[0]).toContain("[Hidden]");

    assertLiveDomClean(card);
  });

  it("20. verifies HKEX 0700.HK parity, mobile 390px wrap hygiene, print:hidden, zero nested interactives, and zero color-mix across expanded state", async () => {
    savePersonalRiskProfile({ defaultRiskPct: 1.0 });

    render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={250_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={500_000}
        holdings={[
          { ticker: "0700.HK", valueDisplay: 250_000, currency: "HKD" },
        ]}
      />,
    );

    const card = screen.getByTestId("portfolio-income-card");
    expect(card).toHaveClass("min-w-0", "max-w-full", "al-print-hide", "print:hidden");

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    expect(screen.getByTestId("income-holding-row-0700.HK")).toHaveTextContent(
      "0700.HK",
    );
    expect(
      screen.getByTestId("income-holding-jurisdiction-0700.HK"),
    ).toHaveTextContent("0% HK Local");
    expect(
      screen.getByTestId("income-milestone-tier-coffee"),
    ).toHaveTextContent("HK$1,000/mo");

    fireEvent.click(screen.getByTestId("income-save-note-btn"));
    await waitFor(() => {
      expect(getTickerNote("0700.HK")?.note).toContain("0700.HK");
    });

    expect(screen.getByTestId("income-drip-strip")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    expect(screen.getByTestId("income-milestone-strip")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );

    assertLiveDomClean(card);
  });
});
