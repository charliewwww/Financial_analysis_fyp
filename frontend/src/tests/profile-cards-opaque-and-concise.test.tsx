/**
 * Milestone Cycle 210 — Track 210A (`263rd` Vitest Suite, EXACTLY 20 focused tests):
 * Profile Cards Solid Opaque Dark Surfaces, Brushed-Gold Active Craft & Concise Copy:
 * - `PersonalRiskDefaultsCard`: solid `dark:bg-[#0d241b]` & `dark:bg-[#241d0c]` across
 *   synced, copy-rules, cap-clamped, drawdown resilience/elevated, and HKEX board-lot
 *   affordability badges; zero `dark:bg-emerald-950/` or `dark:bg-amber-950/`; solid
 *   brushed-gold active toggles; concise subtitles; `Hide $` privacy safety; wrap & DOM hygiene
 * - `ProfileNotebookCard`: concise header/subtitle, solid opaque empty/search-empty surfaces,
 *   brushed-gold filter & sort active pills, per-row Pin/Copy/Desk actions, zero nested
 *   interactives, mobile-safe wrapping & `print:hidden`
 * - `WorkspaceBackupCard`: concise 4–10 word subtitle, 9-store inventory render & sibling
 *   `Open →` links, brushed-gold filter & Paste JSON active states, solid opaque diff/status/error
 *   banners, zero translucent/glass/blur classes, zero nested interactives
 * - Static source hygiene guards across all 3 components: 0 translucent semantic dark classes,
 *   0 `/10`/`/15`/`/20` translucent semantic fills, 0 glass/blur tokens, 0 private host paths,
 *   0 synchronous `setState` inside `useEffect`, and 0 duplicate checkmarks beside `<Check />`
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

import { PersonalRiskDefaultsCard } from "@/components/PersonalRiskDefaultsCard";
import { ProfileNotebookCard } from "@/components/ProfileNotebookCard";
import {
  WorkspaceBackupCard,
  WORKSPACE_STORE_ROUTES,
  type WorkspaceStoreInventoryId,
} from "@/components/WorkspaceBackupCard";
import { COMMUTE_REVIEWED_CHANGED_EVENT } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  recordDailyDisciplineProgress,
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
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";
import {
  createWorkspaceBackupSnapshot,
  WORKSPACE_LAST_BACKUP_EVENT,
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

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const COMPONENT_FILES = [
  "../components/PersonalRiskDefaultsCard.tsx",
  "../components/ProfileNotebookCard.tsx",
  "../components/WorkspaceBackupCard.tsx",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DARK_TRANSLUCENT_SEMANTIC_RE =
  /\bdark:bg-(?:emerald|rose|red|amber|green)-950\/\d+\b/;
const SEMANTIC_ALPHA_FILL_RE =
  /\bbg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
const TRANSLUCENT_BG_ALPHA_RE =
  /\b(?:dark:|hover:)?bg-(?:slate|zinc|gray|neutral|\[#[0-9a-fA-F]{6}\])(?:-\d+)?\/(?:60|70|80)\b/;

function countWords(text: string | null | undefined): number {
  const cleaned = (text ?? "").replace(/[—–·→←↗()]/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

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

function assertGoldActive(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of GOLD_ACTIVE_CLASSES) {
    expect(cls).toContain(token);
  }
}

function assertZeroForbiddenSurfaceClasses(root: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  expect(root.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
    expect(cls).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
    expect(cls).not.toMatch(SEMANTIC_ALPHA_FILL_RE);
    expect(cls).not.toMatch(TRANSLUCENT_BG_ALPHA_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertNoDuplicateCheckmark(root: HTMLElement): void {
  const doubleCheck = ["✓", "✓"].join("");
  const altCheck = "✔";
  for (const el of Array.from(root.querySelectorAll("button, span, div"))) {
    const text = el.textContent ?? "";
    expect(text).not.toContain(doubleCheck);
    if (el.tagName === "BUTTON") {
      const hasRawCheck = text.includes("✓") || text.includes(altCheck);
      if (hasRawCheck) {
        const svgs = Array.from(el.querySelectorAll("svg"));
        const hasLucideCheck = svgs.some((svg) =>
          (svg.getAttribute("class") ?? "").includes("lucide-check"),
        );
        expect(hasLucideCheck).toBe(false);
      }
    }
  }
}

function resetAllStores(): void {
  window.localStorage.clear();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  window.dispatchEvent(new Event(WORKSPACE_LAST_BACKUP_EVENT));
}

beforeEach(() => {
  resetAllStores();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetAllStores();
});

// ── 1. PersonalRiskDefaultsCard (7 tests) ───────────────────────────────────

describe("PersonalRiskDefaultsCard — opaque surfaces, brushed-gold craft & concise copy", () => {
  it("1. renders solid opaque Light/Dark root card and concise 4–10 word header & section subtitles", () => {
    render(<PersonalRiskDefaultsCard />);

    const card = screen.getByTestId("personal-risk-defaults-card");
    expect(card).toHaveClass("bg-white", "dark:bg-[#161e2e]");
    expect(card).toHaveTextContent(
      "PERSONAL EXECUTION DEFAULTS · SYNCED TO TRADE PLANNER",
    );

    const heading = within(card).getByRole("heading", {
      name: "Personal Risk & Broker Defaults",
    });
    const subtitle = heading.nextElementSibling;
    expect(subtitle?.tagName).toBe("P");
    const subtitleWords = countWords(subtitle?.textContent);
    expect(subtitleWords).toBeGreaterThanOrEqual(4);
    expect(subtitleWords).toBeLessThanOrEqual(10);

    const matrix = screen.getByTestId("risk-profile-sizing-matrix");
    const matrixSubtitle = matrix.querySelector("p");
    expect(countWords(matrixSubtitle?.textContent)).toBeLessThanOrEqual(12);

    const survival = screen.getByTestId("risk-profile-drawdown-survival");
    const survivalSubtitle = survival.querySelector("p");
    expect(countWords(survivalSubtitle?.textContent)).toBeLessThanOrEqual(12);

    const lotCheck = screen.getByTestId("risk-defaults-hkex-lot-check");
    const lotSubtitle = lotCheck.querySelector("p");
    expect(countWords(lotSubtitle?.textContent)).toBeLessThanOrEqual(12);

    assertZeroForbiddenSurfaceClasses(card);
  });

  it("2. uses solid dark:bg-[#0d241b] on Synced badge and Copy Risk Rules confirmation with single Lucide Check", async () => {
    vi.useFakeTimers();
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(<PersonalRiskDefaultsCard />);

    // Trigger Synced indicator via broker click
    fireEvent.click(screen.getByTestId("risk-profile-broker-IBKR"));
    const synced = screen.getByTestId("risk-profile-synced-indicator");
    expect(synced).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    expect(synced.className).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
    expect(synced.textContent).not.toContain("✓");
    expect(synced.querySelectorAll("svg")).toHaveLength(1);

    // Trigger Copy Risk Rules confirmation
    const copyBtn = screen.getByTestId("risk-profile-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied Rules");
    expect(copyBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    expect(copyBtn.className).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    assertNoDuplicateCheckmark(
      screen.getByTestId("personal-risk-defaults-card"),
    );
  });

  it("3. applies crisp solid brushed-gold active styling across account presets, risk pills, cap pills, broker pills & personas", () => {
    render(<PersonalRiskDefaultsCard />);

    assertGoldActive(screen.getByTestId("risk-persona-balanced"));
    assertGoldActive(screen.getByTestId("risk-profile-us-preset-25000"));
    assertGoldActive(screen.getByTestId("risk-profile-hk-preset-250000"));
    assertGoldActive(screen.getByTestId("risk-profile-risk-1"));
    assertGoldActive(screen.getByTestId("risk-profile-cap-30"));
    assertGoldActive(screen.getByTestId("risk-profile-broker-Futu / Moomoo"));

    // Inactive siblings stay neutral solid and switch cleanly on click
    const us50k = screen.getByTestId("risk-profile-us-preset-50000");
    expect(us50k).toHaveAttribute("aria-pressed", "false");
    expect(us50k.className).not.toContain("bg-[#fef9eb]");

    fireEvent.click(us50k);
    assertGoldActive(us50k);
    expect(screen.getByTestId("risk-profile-us-preset-25000")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    const cap20 = screen.getByTestId("risk-profile-cap-20");
    fireEvent.click(cap20);
    assertGoldActive(cap20);

    const brokerIbkr = screen.getByTestId("risk-profile-broker-IBKR");
    fireEvent.click(brokerIbkr);
    assertGoldActive(brokerIbkr);
  });

  it("4. uses solid dark:bg-[#241d0c] on Cap clamped badges in both the 5%/8%/10% matrix and custom stop preview", () => {
    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 2,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    render(<PersonalRiskDefaultsCard />);

    // At 2% risk & 20% cap: 5% stop -> raw 40% clamped to 20%
    const usClamped = screen.getByTestId("risk-matrix-us-5-clamped");
    const hkClamped = screen.getByTestId("risk-matrix-hk-5-clamped");
    for (const badge of [usClamped, hkClamped]) {
      expect(badge).toHaveClass(
        "bg-amber-50",
        "text-amber-800",
        "dark:bg-[#241d0c]",
        "dark:text-amber-200",
      );
      expect(badge.className).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
    }

    // Trigger custom 4% stop quick preset -> also clamped with solid dark:bg-[#241d0c]
    fireEvent.click(screen.getByTestId("risk-matrix-custom-stop-preset-4"));
    const customUsClamped = screen.getByTestId("risk-matrix-custom-us-clamped");
    const customHkClamped = screen.getByTestId("risk-matrix-custom-hk-clamped");
    for (const badge of [customUsClamped, customHkClamped]) {
      expect(badge).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");
      expect(badge.className).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
    }

    assertZeroForbiddenSurfaceClasses(
      screen.getByTestId("personal-risk-defaults-card"),
    );
  });

  it("5. renders solid opaque Drawdown Survival tier pills across Resilient, Balanced, and Elevated risk tiers", () => {
    render(<PersonalRiskDefaultsCard />);

    // Default 1.0% -> 10-loss drawdown 9.6% -> Resilient (solid dark:bg-[#0d241b])
    const tierBadge = screen.getByTestId("risk-survival-tier");
    expect(tierBadge).toHaveAttribute("data-tier", "resilient");
    expect(tierBadge).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    expect(tierBadge.className).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);

    // 1.5% -> 10-loss drawdown 14.0% -> Balanced (brushed gold)
    fireEvent.click(screen.getByTestId("risk-profile-risk-1.5"));
    expect(tierBadge).toHaveAttribute("data-tier", "balanced");
    assertGoldActive(tierBadge);

    // 2.0% -> 10-loss drawdown 18.3% -> Elevated (solid dark:bg-[#241d0c])
    fireEvent.click(screen.getByTestId("risk-profile-risk-2"));
    expect(tierBadge).toHaveAttribute("data-tier", "elevated");
    expect(tierBadge).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");
    expect(tierBadge.className).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
  });

  it("6. renders solid dark:bg-[#0d241b] and dark:bg-[#241d0c] on HKEX Board-Lot Cap Check summary and verdict pills", () => {
    render(<PersonalRiskDefaultsCard />);

    // Default HK$250k / 30% cap -> 4/4 fit cap (solid emerald dark:bg-[#0d241b])
    const summary = screen.getByTestId("hkex-lot-check-summary");
    expect(summary).toHaveTextContent("4/4 fit cap");
    expect(summary).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    expect(summary.className).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);

    const tencentFit = screen.getByTestId("hkex-lot-verdict-0700.HK");
    expect(tencentFit).toHaveAttribute("data-over-cap", "false");
    expect(tencentFit).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");

    // Lower HK account to HK$100k + 20% cap -> 2/4 fit cap (mixed emerald + amber)
    fireEvent.click(screen.getByTestId("risk-profile-hk-preset-100000"));
    fireEvent.click(screen.getByTestId("risk-profile-cap-20"));

    expect(summary).toHaveTextContent("2/4 fit cap");
    expect(summary).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");
    expect(summary.className).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);

    const tencentOver = screen.getByTestId("hkex-lot-verdict-0700.HK");
    expect(tencentOver).toHaveAttribute("data-over-cap", "true");
    expect(tencentOver).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");

    const alibabaFit = screen.getByTestId("hkex-lot-verdict-9988.HK");
    expect(alibabaFit).toHaveAttribute("data-over-cap", "false");
    expect(alibabaFit).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
  });

  it("7. masks dollar figures cleanly under Hide $, enforces mobile wrap safety, and has zero nested interactives", () => {
    render(<PersonalRiskDefaultsCard />);

    const card = screen.getByTestId("personal-risk-defaults-card");
    const privacyBtn = screen.getByTestId("risk-profile-privacy-btn");
    fireEvent.click(privacyBtn);
    assertGoldActive(privacyBtn);

    const lotCheck = screen.getByTestId("risk-defaults-hkex-lot-check");
    expect(lotCheck.textContent).not.toMatch(/\$\d/);
    expect(lotCheck.textContent).not.toContain("HK$");

    const matrix = screen.getByTestId("risk-profile-sizing-matrix");
    expect(matrix.textContent).not.toMatch(/\$\d/);

    expect(card).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");
    assertZeroNestedInteractives(card);
    assertZeroForbiddenSurfaceClasses(card);
  });
});

// ── 2. ProfileNotebookCard (5 tests) ────────────────────────────────────────

describe("ProfileNotebookCard — solid surfaces, filter/sort active craft & DOM hygiene", () => {
  it("8. renders concise header/subtitle and solid opaque empty state (bg-slate-50 dark:bg-[#0f172a])", () => {
    render(<ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("profile-notebook-card");
    expect(card).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const heading = within(card).getByRole("heading", {
      name: "Private Investment Notebook",
    });
    const subtitle = heading.parentElement?.nextElementSibling;
    expect(subtitle?.tagName).toBe("P");
    const subtitleWords = countWords(subtitle?.textContent);
    expect(subtitleWords).toBeGreaterThanOrEqual(4);
    expect(subtitleWords).toBeLessThanOrEqual(10);

    const emptyState = screen.getByTestId("notebook-empty-state");
    expect(emptyState).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");
    expect(emptyState.className).not.toContain("/70");
    assertZeroForbiddenSurfaceClasses(card);
  });

  it("9. applies brushed-gold active styling across All, HKEX, US, In Book, and Pinned market filters", () => {
    saveTickerNote(
      "NVDA",
      "Accumulate on 20d SMA retest",
      new Date("2026-12-24T10:00:00Z"),
    );
    saveTickerNote(
      "0700.HK",
      "Hold core Tencent above HK$400",
      new Date("2026-12-25T10:00:00Z"),
    );
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 390,
      currency: "HKD",
    });
    togglePinnedTicker("NVDA");

    render(<ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />);

    const allBtn = screen.getByTestId("notebook-filter-all");
    const hkBtn = screen.getByTestId("notebook-filter-hk");
    const usBtn = screen.getByTestId("notebook-filter-us");
    const inBookBtn = screen.getByTestId("notebook-filter-in-book");
    const pinnedBtn = screen.getByTestId("notebook-filter-pinned");

    assertGoldActive(allBtn);

    fireEvent.click(hkBtn);
    assertGoldActive(hkBtn);
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-NVDA")).toBeNull();

    fireEvent.click(usBtn);
    assertGoldActive(usBtn);
    expect(screen.getByTestId("notebook-row-NVDA")).toBeInTheDocument();
    expect(screen.queryByTestId("notebook-row-0700.HK")).toBeNull();

    fireEvent.click(inBookBtn);
    assertGoldActive(inBookBtn);
    expect(screen.getByTestId("notebook-row-0700.HK")).toBeInTheDocument();

    fireEvent.click(pinnedBtn);
    assertGoldActive(pinnedBtn);
    expect(screen.getByTestId("notebook-row-NVDA")).toBeInTheDocument();
  });

  it("10. applies brushed-gold active styling across Sort bar pills and reorders rows cleanly", () => {
    saveTickerNote("NVDA", "Short thesis", new Date("2026-12-24T10:00:00Z"));
    saveTickerNote(
      "0700.HK",
      "Much longer conviction thesis on Tencent gaming and WeChat ads",
      new Date("2026-12-23T10:00:00Z"),
    );
    togglePinnedTicker("0700.HK");

    render(<ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />);

    assertGoldActive(screen.getByTestId("notebook-sort-newest"));

    const alphaBtn = screen.getByTestId("notebook-sort-alpha");
    fireEvent.click(alphaBtn);
    assertGoldActive(alphaBtn);

    const pinnedSortBtn = screen.getByTestId("notebook-sort-pinned");
    fireEvent.click(pinnedSortBtn);
    assertGoldActive(pinnedSortBtn);

    const longestBtn = screen.getByTestId("notebook-sort-longest");
    fireEvent.click(longestBtn);
    assertGoldActive(longestBtn);

    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveAttribute("data-testid", "notebook-row-0700.HK");
    expect(items[1]).toHaveAttribute("data-testid", "notebook-row-NVDA");
  });

  it("11. renders solid search-empty state and per-row Pin, Copy (<Check />, zero raw ✓) & sibling Desk link with zero nested interactives", async () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    saveTickerNote(
      "NVDA",
      "Blackwell rack ramp thesis",
      new Date("2026-12-24T10:00:00Z"),
    );
    saveTickerNote(
      "0700.HK",
      "Tencent buyback floor thesis",
      new Date("2026-12-25T10:00:00Z"),
    );

    render(<ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("profile-notebook-card");
    const pinBtn = screen.getByTestId("notebook-pin-btn-NVDA");
    fireEvent.click(pinBtn);
    assertGoldActive(pinBtn);

    const copyRowBtn = screen.getByTestId("notebook-copy-row-NVDA");
    await act(async () => {
      fireEvent.click(copyRowBtn);
      await Promise.resolve();
    });
    expect(copyRowBtn).toHaveTextContent("Copied");
    expect(copyRowBtn.textContent).not.toContain("✓");
    expect(copyRowBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0f2922]");

    const deskLink = screen.getByTestId("notebook-desk-link-NVDA");
    expect(deskLink.tagName).toBe("A");
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    assertZeroNestedInteractives(card);
    assertNoDuplicateCheckmark(card);

    // Search with zero matches -> solid opaque empty card
    const searchInput = screen.getByTestId("notebook-search-input");
    fireEvent.change(searchInput, { target: { value: "ZZZZ_NOMATCH" } });
    const searchEmpty = screen.getByTestId("notebook-search-empty");
    expect(searchEmpty).toHaveClass("bg-slate-50", "dark:bg-[#0f172a]");
    expect(searchEmpty.className).not.toContain("/70");
    assertZeroForbiddenSurfaceClasses(card);
  });

  it("12. enforces mobile-safe wrapping, print:hidden controls, and zero translucent/glass/blur classes on ProfileNotebookCard", () => {
    saveTickerNote("NVDA", "AI leader thesis", new Date("2026-12-24T10:00:00Z"));
    saveTickerNote(
      "0700.HK",
      "HKEX flagship thesis",
      new Date("2026-12-25T10:00:00Z"),
    );

    render(<ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("profile-notebook-card");
    expect(card).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");

    const filterGroup = screen.getByTestId("notebook-market-filter-group");
    const sortBar = screen.getByTestId("notebook-sort-bar");
    for (const bar of [filterGroup, sortBar]) {
      expect(bar).toHaveClass(
        "min-w-0",
        "max-w-full",
        "flex-wrap",
        "print:hidden",
      );
    }

    assertZeroForbiddenSurfaceClasses(card);
    assertZeroNestedInteractives(card);
  });
});

// ── 3. WorkspaceBackupCard (5 tests) ────────────────────────────────────────

describe("WorkspaceBackupCard — 9-store inventory, active craft & DOM hygiene", () => {
  it("13. renders concise 4–10 word subtitle, solid surfaces, and all 9 workspace store inventory tiles with sibling Open links", () => {
    render(<WorkspaceBackupCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("workspace-backup-card");
    expect(card).toHaveClass("bg-white", "dark:bg-[#161e2e]");
    expect(card).toHaveTextContent(
      "PRIVATE LOCAL STORAGE · ZERO-SERVER WORKSPACE PORTABILITY",
    );

    const heading = within(card).getByRole("heading", {
      name: "Private Workspace Backup & Instant Restore",
    });
    const subtitle = heading.nextElementSibling;
    expect(subtitle?.tagName).toBe("P");
    const words = countWords(subtitle?.textContent);
    expect(words).toBeGreaterThanOrEqual(4);
    expect(words).toBeLessThanOrEqual(10);

    const expectedIds = Object.keys(
      WORKSPACE_STORE_ROUTES,
    ) as WorkspaceStoreInventoryId[];
    expect(expectedIds).toHaveLength(9);

    for (const id of expectedIds) {
      const tile = screen.getByTestId(`workspace-store-item-${id}`);
      expect(tile).toHaveClass("bg-slate-50", "dark:bg-[#1e293b]");
      const link = screen.getByTestId(`workspace-store-link-${id}`);
      expect(link.tagName).toBe("A");
      expect(link).toHaveAttribute("href", WORKSPACE_STORE_ROUTES[id]);
    }

    assertZeroNestedInteractives(card);
    assertZeroForbiddenSurfaceClasses(card);
  });

  it("14. applies solid brushed-gold active styling across 9-store filter pills (All / Populated / Empty)", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 140,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Core AI leader");
    togglePinnedTicker("NVDA");

    render(<WorkspaceBackupCard now={new Date("2026-12-25T10:00:00Z")} />);

    const allPill = screen.getByTestId("workspace-store-filter-all");
    const activePill = screen.getByTestId("workspace-store-filter-active");
    const emptyPill = screen.getByTestId("workspace-store-filter-empty");

    assertGoldActive(allPill);
    expect(allPill).toHaveTextContent("All (9)");
    expect(activePill).toHaveTextContent("Populated (3)");
    expect(emptyPill).toHaveTextContent("Empty (6)");

    fireEvent.click(activePill);
    assertGoldActive(activePill);
    expect(
      screen.getByTestId("workspace-store-inventory").children,
    ).toHaveLength(3);

    fireEvent.click(emptyPill);
    assertGoldActive(emptyPill);
    expect(
      screen.getByTestId("workspace-store-inventory").children,
    ).toHaveLength(6);
  });

  it("15. toggles Paste JSON drawer with brushed-gold active styling and renders solid opaque diff & parse-hint surfaces", () => {
    const { snapshot } = createWorkspaceBackupSnapshot(
      new Date("2026-12-25T10:00:00Z"),
    );
    snapshot.stores.portfolio.holdings = [
      {
        id: "h-nvda-1",
        ticker: "NVDA",
        shares: 25,
        avgCost: 130,
        currency: "USD",
        addedAt: "2026-12-25T10:00:00.000Z",
      },
    ];
    snapshot.stores.riskProfile.customized = true;

    render(<WorkspaceBackupCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("workspace-backup-card");
    const toggleBtn = screen.getByTestId("workspace-paste-toggle-btn");
    fireEvent.click(toggleBtn);
    assertGoldActive(toggleBtn);

    const textarea = screen.getByTestId("workspace-paste-textarea");
    fireEvent.change(textarea, { target: { value: JSON.stringify(snapshot) } });

    const diffPreview = screen.getByTestId("workspace-paste-diff-preview");
    expect(diffPreview).toHaveClass("bg-white", "dark:bg-[#161e2e]");
    const holdingsRow = screen.getByTestId(
      "workspace-paste-diff-row-holdings",
    );
    expect(holdingsRow).toHaveClass("bg-emerald-50", "dark:bg-[#0f2922]");
    const riskRow = screen.getByTestId("workspace-paste-diff-row-risk-rules");
    expect(riskRow).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");

    // Corrupt JSON shows solid amber parse hint
    fireEvent.change(textarea, { target: { value: "{ invalid-json" } });
    const parseHint = screen.getByTestId("workspace-paste-parse-hint");
    expect(parseHint).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");
    assertZeroForbiddenSurfaceClasses(card);
  });

  it("16. renders solid restore confirmation/error banners and single-icon feedback on Copy JSON & Copy Safe Backup", async () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { snapshot } = createWorkspaceBackupSnapshot(
      new Date("2026-12-25T10:00:00Z"),
    );
    snapshot.stores.portfolio.holdings = [
      {
        id: "h-0700-1",
        ticker: "0700.HK",
        shares: 100,
        avgCost: 380,
        currency: "HKD",
        addedAt: "2026-12-25T10:00:00.000Z",
      },
    ];

    render(<WorkspaceBackupCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("workspace-backup-card");

    // Copy JSON -> solid emerald single Check icon
    const copyJsonBtn = screen.getByTestId("workspace-copy-json-btn");
    await act(async () => {
      fireEvent.click(copyJsonBtn);
      await Promise.resolve();
    });
    expect(copyJsonBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0f2922]");
    expect(copyJsonBtn.textContent).not.toContain("✓");

    // Copy Safe Backup -> single Check icon
    const copySafeBtn = screen.getByTestId("backup-copy-redacted-btn");
    await act(async () => {
      fireEvent.click(copySafeBtn);
      await Promise.resolve();
    });
    expect(copySafeBtn).toHaveTextContent("Copied Safe");
    expect(copySafeBtn.textContent).not.toContain("✓");

    // Restore valid pasted JSON -> solid emerald status banner
    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: JSON.stringify(snapshot) },
    });
    fireEvent.click(screen.getByTestId("workspace-paste-submit-btn"));
    const statusBanner = screen.getByTestId("workspace-backup-status");
    expect(statusBanner).toHaveClass("bg-emerald-50", "dark:bg-[#0f2922]");

    // Corrupt paste submit -> solid rose error banner
    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: "{bad" },
    });
    fireEvent.click(screen.getByTestId("workspace-paste-submit-btn"));
    const errorBanner = screen.getByTestId("workspace-backup-error");
    expect(errorBanner).toHaveClass("bg-rose-50", "dark:bg-[#2b141a]");

    assertNoDuplicateCheckmark(card);
    assertZeroForbiddenSurfaceClasses(card);
  });

  it("17. enforces zero nested interactives, mobile-safe wrapping, and zero translucent/glass/blur classes on populated WorkspaceBackupCard", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 135,
      currency: "USD",
    });
    addTradeJournalEntry({
      id: "t-210a",
      ticker: "NVDA",
      stance: "BULLISH",
      entryPrice: 135,
      stopPrice: 125,
      targetPrice: 160,
      plannedRr: 2.5,
      shares: 15,
      notional: 2025,
      riskAmount: 150,
      riskPct: 1,
      status: "open",
    });
    recordDailyDisciplineProgress("2026-12-25", 3);
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Stop",
      price: 125,
      direction: "below",
      currencyPrefix: "$",
    });

    render(<WorkspaceBackupCard now={new Date("2026-12-25T10:00:00Z")} />);

    const card = screen.getByTestId("workspace-backup-card");
    expect(card).toHaveClass(
      "min-w-0",
      "max-w-full",
      "overflow-hidden",
      "print:hidden",
    );
    expect(screen.getByTestId("workspace-store-filter-bar")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    assertZeroNestedInteractives(card);
    assertZeroForbiddenSurfaceClasses(card);
  });
});

// ── 4. Static Source & Combined Hygiene Guards Across All 3 Components (3 tests)

describe("Static source & combined hygiene guards across all 3 profile card components", () => {
  it("18. enforces 0 translucent dark semantic surfaces (dark:bg-*-950/*) and 0 bg-*-500/(10|15|20) classes across all 3 source files", () => {
    for (const relPath of COMPONENT_FILES) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(code).not.toMatch(DARK_TRANSLUCENT_SEMANTIC_RE);
      expect(code).not.toMatch(SEMANTIC_ALPHA_FILL_RE);
    }
  });

  it("19. enforces 0 .al-glass, 0 backdrop-blur, 0 translucent /60|/70|/80 slate backgrounds, and 0 private host paths or handles", () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const relPath of COMPONENT_FILES) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      const code = stripTsxComments(raw);
      expect(code).not.toMatch(glassRe);
      expect(code).not.toMatch(blurRe);
      expect(code).not.toMatch(TRANSLUCENT_BG_ALPHA_RE);
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    }
  });

  it("20. enforces 0 synchronous setState calls inside useEffect hooks and 0 duplicate checkmarks across all 3 components", () => {
    const doubleCheck = ["✓", "✓"].join("");

    for (const relPath of COMPONENT_FILES) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      const code = stripTsxComments(raw);
      expect(raw).not.toContain(doubleCheck);
      // Guard against <Check ... /> followed immediately by a raw ✓ or ✔ in the same JSX block
      expect(code).not.toMatch(/<Check\b[^>]*\/>\s*<span[^>]*>\s*[✓✔]/);

      const effectBodies = extractUseEffectBodies(code);
      expect(effectBodies.length).toBeGreaterThanOrEqual(1);
      for (const body of effectBodies) {
        // Only timer/cleanup logic inside unmount callbacks; zero top-level synchronous setState
        expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }

    const { container } = render(
      <>
        <PersonalRiskDefaultsCard />
        <ProfileNotebookCard now={new Date("2026-12-25T10:00:00Z")} />
        <WorkspaceBackupCard now={new Date("2026-12-25T10:00:00Z")} />
      </>,
    );
    assertNoDuplicateCheckmark(container);
    assertZeroNestedInteractives(container);
    assertZeroForbiddenSurfaceClasses(container);
  });
});
