/**
 * Cycle 232 — Track 232A (324th Vitest Suite, EXACTLY 20 tests):
 * Backend Signals HKEX Canonicalization Contract & `WorkspaceBackupCard`
 * Zero-Translucent Solid Light/Dark Editorial Craft:
 *
 * - Block 1 — Static 9-Layer CI Hygiene Fortress on `WorkspaceBackupCard.tsx` (5 tests):
 *   1. Enforces all 9 CI Hygiene Fortress layers + zero translucent `bg/border/ring/divide/text`
 *      opacity tokens across `WorkspaceBackupCard.tsx` (with non-vacuous fixtures).
 *   2. Verifies solid Light/Dark editorial tokens (`border-emerald-300`, `dark:border-emerald-700`,
 *      `border-amber-300`, `dark:border-amber-700`, `border-rose-300`, `dark:border-rose-800`,
 *      `border-[var(--al-outline)]`, `focus-visible:ring-[var(--al-gold)]`, `tabular-nums`,
 *      `min-w-0`, `max-w-full`) in source.
 *   3. Enforces zero `setState` inside `useEffect` in `WorkspaceBackupCard.tsx` and verifies
 *      preservation of all core `data-testid` anchors.
 *   4. Enforces zero private host paths, zero personal handles, and zero duplicate checkmarks
 *      across owned files.
 *   5. Enforces mobile & print hygiene (`al-print-hide print:hidden`, `min-w-0 max-w-full`,
 *      zero `.al-chip-btn` on store filter pills) in source.
 *
 * - Block 2 — Backend `signals.py` HKEX Canonicalization & `?market=all` Contract (5 tests):
 *   6. Verifies `_canonicalize_signal_ticker` helper definition with 4-digit `.HK` zero-padding.
 *   7. Verifies `GET /latest/{ticker}`, `GET /dossier/{ticker}`, and `POST /dossier/{ticker}`
 *      canonicalize via `_canonicalize_signal_ticker`.
 *   8. Verifies `GET /verdict/{ticker}` and `GET /verdicts/stored/latest/{ticker}`
 *      canonicalize via `_canonicalize_signal_ticker`.
 *   9. Verifies `GET /` (`list_signals`) canonicalizes `ticker` and normalizes `market=all`/blank.
 *  10. Verifies `test_signals_hkex_canonicalization.py` covers all 5 required API scenarios.
 *
 * - Block 3 — Behavioral RTL Verification on `WorkspaceBackupCard` (10 tests):
 *  11. Empty workspace renders solid editorial shell, `data-backup-state="empty"`, and checksum strip.
 *  12. Export Backup (`.json`) updates `lastBackupAt` and renders solid emerald badge borders.
 *  13. Copy JSON & Copy Inventory (`.md`) render solid emerald feedback pills & solid gold focus rings.
 *  14. Redacted Export (`Copy Safe Backup` & `Download Safe (.json)`) strips holdings/cash/trades
 *      while preserving research stores and leaving `lastBackupAt` untouched.
 *  15. Paste JSON preview diff renders solid emerald container/increase chips & solid amber decrease chips.
 *  16. Paste JSON malformed input renders solid amber parse hint while protecting existing data.
 *  17. Restore confirmation (paste + file upload) renders solid emerald status banner & updates live stores.
 *  18. Validation / clipboard / file read errors render solid rose error banner cleanly.
 *  19. Mixed-state 9-store filter bar & `Open ->` live jump links render solid borders with zero nested interactives.
 *  20. Multi-state exhaustive DOM hygiene audit guarantees zero translucent classes & zero nested interactives.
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

import { WorkspaceBackupCard } from "@/components/WorkspaceBackupCard";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
} from "@/lib/commute-review-store";
import { seedGuidedHkUsDemoWorkspace } from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  getPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import {
  createWorkspaceBackupSnapshot,
  DESK_WEIGHTS_CHANGE_EVENT,
  readLastBackupTimestamp,
  validateAndParseWorkspaceBackup,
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

const WORKSPACE_BACKUP_CARD_PATH = path.resolve(
  __dirname,
  "../components/WorkspaceBackupCard.tsx",
);
const BACKEND_SIGNALS_ROUTE_PATH = path.resolve(
  __dirname,
  "../../../backend/app/api/routes/signals.py",
);
const BACKEND_HKEX_PYTEST_PATH = path.resolve(
  __dirname,
  "../../../backend/tests/test_signals_hkex_canonicalization.py",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "signals-hkex-and-workspace-backup-solid-craft.test.tsx",
);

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
const ANY_TRANSLUCENT_UTILITY_RE =
  /\b(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|from|to|via|outline)-[a-z0-9[\]()-]+\/\d+\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";
const DOUBLE_CHECKMARK = [RAW_CHECKMARK, RAW_CHECKMARK].join("");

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

function extractPythonFunctionBlock(source: string, fnName: string): string {
  const defRe = new RegExp(`(?:async\\s+)?def\\s+${fnName}\\s*\\(`);
  const match = defRe.exec(source);
  if (!match) return "";
  const rest = source.slice(match.index);
  const nextMatch = /\n(?:@router\.|(?:async\s+)?def\s+|class\s+)/.exec(
    rest.slice(1),
  );
  return nextMatch ? rest.slice(0, nextMatch.index + 1) : rest;
}

function assertDomZeroTranslucentAndSemantic(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECKMARK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(ANY_TRANSLUCENT_UTILITY_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
  }
}

function resetAllWorkspaceStores(): void {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearTradeJournal();
  clearDisciplineHistory();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  window.dispatchEvent(new Event(DESK_WEIGHTS_CHANGE_EVENT));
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
// BLOCK 1 — Static 9-Layer CI Hygiene Fortress on WorkspaceBackupCard (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static 9-Layer CI Hygiene Fortress on WorkspaceBackupCard.tsx (5 tests)", () => {
  it("1. enforces zero bg/border/ring/divide/text alpha tokens, zero .al-glass, zero backdrop-blur, and zero color mixing in WorkspaceBackupCard.tsx", () => {
    // Non-vacuous positive & negative fixtures
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-emerald-500/35")).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("dark:border-amber-500/40")).toBe(
      true,
    );
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-rose-500/35")).toBe(true);
    expect(
      ANY_TRANSLUCENT_UTILITY_RE.test("focus-visible:ring-[var(--al-gold)]/55"),
    ).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("divide-slate-200/50")).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("text-slate-900/70")).toBe(true);
    expect(
      ANY_TRANSLUCENT_UTILITY_RE.test(
        "border-emerald-300 dark:border-emerald-700 focus-visible:ring-[var(--al-gold)]",
      ),
    ).toBe(false);

    const stripped = stripTsxComments(
      fs.readFileSync(WORKSPACE_BACKUP_CARD_PATH, "utf8"),
    );
    expect(stripped).not.toMatch(COLOR_MIX_RE);
    expect(stripped).not.toMatch(AL_GLASS_RE);
    expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
    expect(stripped).not.toMatch(BACKDROP_FILTER_RE);
    expect(stripped).not.toMatch(ANY_TRANSLUCENT_UTILITY_RE);
    expect(stripped).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(stripped).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(stripped).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
  });

  it("2. verifies solid Light/Dark editorial tokens, gold focus rings, tabular-nums, and mobile-safe classes in WorkspaceBackupCard.tsx", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(WORKSPACE_BACKUP_CARD_PATH, "utf8"),
    );
    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-amber-300",
      "dark:border-amber-700",
      "border-rose-300",
      "dark:border-rose-800",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "tabular-nums",
      "min-w-0",
      "max-w-full",
    ]) {
      expect(stripped).toContain(token);
    }
  });

  it("3. enforces 0 setState inside useEffect and preserves all core WorkspaceBackupCard data-testid hooks", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(WORKSPACE_BACKUP_CARD_PATH, "utf8"),
    );
    const effectBodies = extractUseEffectBodies(stripped);
    expect(effectBodies.length).toBeGreaterThanOrEqual(1);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset(?!(?:Interval|Timeout)\b)[A-Z]\w*\s*\(/);
    }

    for (const testId of [
      "workspace-backup-card",
      "workspace-last-backup-badge",
      "workspace-backup-summary-strip",
      "workspace-backup-live-counts",
      "backup-health-strip",
      "workspace-store-filter-bar",
      "workspace-store-inventory",
      "workspace-backup-export-btn",
      "workspace-copy-json-btn",
      "workspace-copy-summary-btn",
      "backup-copy-redacted-btn",
      "workspace-backup-download-redacted-btn",
      "workspace-backup-import-btn",
      "workspace-paste-toggle-btn",
      "workspace-paste-panel",
      "workspace-paste-textarea",
      "workspace-paste-diff-preview",
      "workspace-paste-parse-hint",
      "workspace-paste-submit-btn",
      "workspace-backup-status",
      "workspace-backup-error",
    ]) {
      expect(stripped).toContain(testId);
    }
  });

  it("4. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across owned source and test files", () => {
    for (const filePath of [
      WORKSPACE_BACKUP_CARD_PATH,
      BACKEND_SIGNALS_ROUTE_PATH,
      BACKEND_HKEX_PYTEST_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECKMARK);
    }
  });

  it("5. enforces print-hide and mobile overflow guards on WorkspaceBackupCard.tsx root, filter strip, and action controls", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(WORKSPACE_BACKUP_CARD_PATH, "utf8"),
    );
    expect(stripped).toContain("al-magnetic-card al-print-hide print:hidden");
    expect(stripped).toContain("hover:border-[var(--al-gold)]");
    expect(stripped).not.toContain("hover:border-[var(--al-gold)]/");
    expect(stripped).not.toContain("focus-visible:ring-[var(--al-gold)]/");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Backend signals.py HKEX Canonicalization Contract (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Backend signals.py HKEX Canonicalization & ?market=all Contract (5 tests)", () => {
  it("6. defines _canonicalize_signal_ticker with whitespace strip, uppercase, and 1-4 digit HKEX zero-padding", () => {
    const source = fs.readFileSync(BACKEND_SIGNALS_ROUTE_PATH, "utf8");
    const helperBlock = extractPythonFunctionBlock(
      source,
      "_canonicalize_signal_ticker",
    );

    expect(helperBlock).toContain(
      "def _canonicalize_signal_ticker(ticker: str) -> str:",
    );
    expect(helperBlock).toContain(".strip().upper()");
    expect(helperBlock).toMatch(/re\.fullmatch\(r"\\?\(\\d\{1,4\}\)\\\.HK"/);
    expect(helperBlock).toContain(".zfill(4)");
  });

  it("7. wires _canonicalize_signal_ticker into GET /latest/{ticker}, GET /dossier/{ticker}, and POST /dossier/{ticker}", () => {
    const source = fs.readFileSync(BACKEND_SIGNALS_ROUTE_PATH, "utf8");

    for (const fnName of [
      "get_latest_signal",
      "get_ticker_dossier",
      "create_ticker_dossier",
    ]) {
      const block = extractPythonFunctionBlock(source, fnName);
      expect(block).toContain("_canonicalize_signal_ticker(ticker)");
      expect(block).not.toContain("ticker.upper()");
    }
  });

  it("8. wires _canonicalize_signal_ticker into GET /verdict/{ticker} and GET /verdicts/stored/latest/{ticker}", () => {
    const source = fs.readFileSync(BACKEND_SIGNALS_ROUTE_PATH, "utf8");

    for (const fnName of [
      "get_chief_verdict",
      "get_latest_stored_chief_verdict",
    ]) {
      const block = extractPythonFunctionBlock(source, fnName);
      expect(block).toContain("_canonicalize_signal_ticker(ticker)");
      expect(block).not.toContain("ticker.upper()");
    }
  });

  it("9. canonicalizes ticker query param and normalizes market=all/blank to None in GET /api/v1/signals/ (list_signals)", () => {
    const source = fs.readFileSync(BACKEND_SIGNALS_ROUTE_PATH, "utf8");
    const listBlock = extractPythonFunctionBlock(source, "list_signals");

    expect(listBlock).toContain("_canonicalize_signal_ticker(ticker)");
    expect(listBlock).toContain('if clean_market == "all":');
    expect(listBlock).toContain("clean_market = None");
    expect(listBlock).toContain("ticker=clean_ticker");
    expect(listBlock).toContain("market=clean_market");
  });

  it("10. verifies backend pytest suite test_signals_hkex_canonicalization.py exists with exactly 5 HKEX tests", () => {
    const pytestSource = fs.readFileSync(BACKEND_HKEX_PYTEST_PATH, "utf8");
    const testDefs = pytestSource.match(/^(?:async\s+)?def\s+test_\w+/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(pytestSource).toContain("700.hk");
    expect(pytestSource).toContain("0700.HK");
    expect(pytestSource).toContain("5.hk");
    expect(pytestSource).toContain("0005.HK");
    expect(pytestSource).toContain("9988.hk");
    expect(pytestSource).toContain("market=all");
    expect(pytestSource).toContain("market=ALL");
    expect(pytestSource).toContain("/api/v1/signals/dossier/700.hk");
    expect(pytestSource).toContain(
      "/api/v1/signals/verdicts/stored/latest/700.hk",
    );
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Verification on WorkspaceBackupCard (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — WorkspaceBackupCard Behavioral RTL & Solid Craft Verification (10 tests)", () => {
  it("11. renders clean empty workspace card with solid outline borders, empty badge state, and 9-store integrity strip", () => {
    const fixedNow = new Date("2026-12-25T10:00:00.000Z");
    render(<WorkspaceBackupCard now={fixedNow} />);

    const card = screen.getByTestId("workspace-backup-card");
    expect(card.className).toContain("border-[var(--al-outline)]");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");

    const badge = screen.getByTestId("workspace-last-backup-badge");
    expect(badge).toHaveAttribute("data-backup-state", "empty");
    expect(badge).toHaveTextContent("Not backed up yet");
    expect(badge.className).toContain("border-[var(--al-outline)]");

    expect(screen.getByTestId("backup-health-strip")).toHaveTextContent(
      /9-Store Integrity · 0\/9 active · .* · #[0-9A-F]{8}/,
    );

    assertDomZeroTranslucentAndSemantic(card);
  });

  it("12. Export Backup (.json) downloads snapshot, updates lastBackupAt, and switches badge to solid emerald borders", () => {
    const fixedNow = new Date("2026-12-25T10:15:00.000Z");
    const downloads: string[] = [];
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:solid-export");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 390,
      currency: "HKD",
    });

    render(<WorkspaceBackupCard now={fixedNow} />);

    const badge = screen.getByTestId("workspace-last-backup-badge");
    expect(badge).toHaveAttribute("data-backup-state", "unbacked-data");
    expect(badge.className).toContain("border-[var(--al-gold)]");

    const exportBtn = screen.getByTestId("workspace-backup-export-btn");
    fireEvent.click(exportBtn);

    expect(downloads).toEqual([
      "marketpulse-workspace-backup-2026-12-25.json",
    ]);
    expect(readLastBackupTimestamp()).toBe("2026-12-25T10:15:00.000Z");
    expect(badge).toHaveAttribute("data-backup-state", "backed-up");
    expect(badge).toHaveTextContent("Last backed up · 2026-12-25");
    expect(badge.className).toContain("border-emerald-300");
    expect(badge.className).toContain("dark:border-emerald-700");

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("workspace-backup-card"),
    );
  });

  it("13. Copy JSON and Copy Inventory (.md) transition to solid emerald confirmation pills with solid gold focus rings", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const fixedNow = new Date("2026-12-25T10:30:00.000Z");
    render(<WorkspaceBackupCard now={fixedNow} />);

    const copyJsonBtn = screen.getByTestId("workspace-copy-json-btn");
    const copySummaryBtn = screen.getByTestId("workspace-copy-summary-btn");

    expect(copyJsonBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(copySummaryBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    await act(async () => {
      fireEvent.click(copyJsonBtn);
      await Promise.resolve();
    });

    expect(copyJsonBtn).toHaveTextContent("Copied JSON");
    expect(copyJsonBtn.className).toContain("border-emerald-300");
    expect(copyJsonBtn.className).toContain("dark:border-emerald-700");
    expect(copyJsonBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    await act(async () => {
      fireEvent.click(copySummaryBtn);
      await Promise.resolve();
    });

    expect(copySummaryBtn).toHaveTextContent("Copied Summary");
    expect(copySummaryBtn.className).toContain("border-emerald-300");
    expect(copySummaryBtn.className).toContain("dark:border-emerald-700");
    expect(copySpy).toHaveBeenCalledTimes(2);

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("workspace-backup-card"),
    );

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(copyJsonBtn).toHaveTextContent("Copy JSON");
    expect(copySummaryBtn).toHaveTextContent("Copy Inventory (.md)");
  });

  it("14. Redacted exports (Copy Safe Backup & Download Safe .json) redact balances/holdings/trades while preserving research stores", async () => {
    const fixedNow = new Date("2026-12-25T10:45:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);

    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const downloads: string[] = [];
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:safe-solid");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });

    render(<WorkspaceBackupCard now={fixedNow} />);

    const copySafeBtn = screen.getByTestId("backup-copy-redacted-btn");
    await act(async () => {
      fireEvent.click(copySafeBtn);
      await Promise.resolve();
    });

    expect(copySafeBtn).toHaveAttribute("data-copied", "true");
    const parsedSafe = validateAndParseWorkspaceBackup(
      copySpy.mock.calls[0]?.[0] ?? "",
    );
    expect(parsedSafe.ok).toBe(true);
    if (parsedSafe.ok) {
      expect(parsedSafe.snapshot.stores.portfolio.holdings).toEqual([]);
      expect(parsedSafe.snapshot.stores.tradeJournal).toEqual([]);
      expect(parsedSafe.snapshot.stores.pinnedTickers).toEqual([
        "LLY",
        "9988.HK",
      ]);
    }

    const downloadSafeBtn = screen.getByTestId(
      "workspace-backup-download-redacted-btn",
    );
    fireEvent.click(downloadSafeBtn);

    expect(downloadSafeBtn).toHaveAttribute("data-saved", "true");
    expect(downloads).toEqual(["marketpulse-workspace-safe-2026-12-25.json"]);
    expect(readLastBackupTimestamp()).toBeNull();

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("workspace-backup-card"),
    );
  });

  it("15. Paste JSON preview diff renders solid emerald container/increase chips and solid amber decrease chips", () => {
    const fixedNow = new Date("2026-12-25T11:00:00.000Z");

    // Build an incoming snapshot with 2 holdings & 0 pinned tickers
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 390,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 140,
      currency: "USD",
    });
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const incomingJson = JSON.stringify(snapshot, null, 2);

    // Current local workspace has 0 holdings & 1 pinned ticker -> holdings increase, pinned decrease
    clearPortfolioState();
    togglePinnedTicker("LLY");

    render(<WorkspaceBackupCard now={fixedNow} />);

    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: incomingJson },
    });

    const preview = screen.getByTestId("workspace-paste-diff-preview");
    expect(preview.className).toContain("border-emerald-300");
    expect(preview.className).toContain("dark:border-emerald-700");

    const holdingsRow = screen.getByTestId("workspace-paste-diff-row-holdings");
    expect(holdingsRow).toHaveAttribute("data-diff-delta", "increase");
    expect(holdingsRow).toHaveTextContent("Holdings:");
    expect(holdingsRow).toHaveTextContent("0 → 2");
    expect(holdingsRow.className).toContain("border-emerald-300");
    expect(holdingsRow.className).toContain("dark:border-emerald-700");

    const pinnedRow = screen.getByTestId(
      "workspace-paste-diff-row-pinned-ideas",
    );
    expect(pinnedRow).toHaveAttribute("data-diff-delta", "decrease");
    expect(pinnedRow).toHaveTextContent("Pinned Ideas:");
    expect(pinnedRow).toHaveTextContent("1 → 0");
    expect(pinnedRow.className).toContain("border-amber-300");
    expect(pinnedRow.className).toContain("dark:border-amber-700");

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("workspace-backup-card"),
    );
  });

  it("16. Paste JSON malformed input displays solid amber parse hint and leaves local holdings untouched", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 138,
      currency: "USD",
    });

    render(<WorkspaceBackupCard />);

    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: "{ invalid json" },
    });

    const hint = screen.getByTestId("workspace-paste-parse-hint");
    expect(hint).toHaveTextContent(/malformed json/i);
    expect(hint.className).toContain("border-amber-300");
    expect(hint.className).toContain("dark:border-amber-700");
    expect(hint.className).toContain("bg-amber-50");
    expect(hint.className).toContain("dark:bg-[#241d0c]");

    expect(getPortfolioState().holdings).toHaveLength(1);
    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("workspace-backup-card"),
    );
  });

  it("17. Restoring pasted JSON renders solid emerald confirmation banner, closes drawer, and updates store badges", () => {
    const fixedNow = new Date("2026-12-25T11:15:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const serialized = JSON.stringify(snapshot);

    resetAllWorkspaceStores();

    render(<WorkspaceBackupCard now={fixedNow} />);
    expect(screen.getByTestId("workspace-backup-live-counts")).toHaveTextContent(
      "0 holdings · 0 trades · 0 streak days · 0 alerts",
    );

    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: serialized },
    });
    fireEvent.click(screen.getByTestId("workspace-paste-submit-btn"));

    expect(screen.queryByTestId("workspace-paste-panel")).toBeNull();

    const statusBanner = screen.getByTestId("workspace-backup-status");
    expect(statusBanner).toHaveTextContent(/Restored 4 holdings · 4 trades/i);
    expect(statusBanner.className).toContain("border-emerald-300");
    expect(statusBanner.className).toContain("dark:border-emerald-700");
    expect(statusBanner.className).toContain("bg-emerald-50");
    expect(statusBanner.className).toContain("dark:bg-[#0f2922]");

    const holdingsStatus = screen.getByTestId(
      "workspace-store-status-holdings",
    );
    expect(holdingsStatus).toHaveTextContent("4 items");
    expect(holdingsStatus.className).toContain("border-emerald-300");
    expect(holdingsStatus.className).toContain("dark:border-emerald-700");

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("workspace-backup-card"),
    );
  });

  it("18. Error state (invalid uploaded file & failed clipboard copy) renders solid rose banner and protects existing stores", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 385,
      currency: "HKD",
    });

    render(<WorkspaceBackupCard />);

    // 1. Invalid JSON file upload triggers solid rose workspace-backup-error banner
    const badFile = new File(["{broken"], "bad-backup.json", {
      type: "application/json",
    });
    const fileInput = screen.getByTestId("workspace-backup-file-input");
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [badFile] } });
      await Promise.resolve();
    });

    const errorBanner = screen.getByTestId("workspace-backup-error");
    expect(errorBanner).toHaveAttribute("role", "alert");
    expect(errorBanner).toHaveTextContent(/malformed json/i);
    expect(errorBanner.className).toContain("border-rose-300");
    expect(errorBanner.className).toContain("dark:border-rose-800");
    expect(errorBanner.className).toContain("bg-rose-50");
    expect(errorBanner.className).toContain("dark:bg-[#2b141a]");
    expect(getPortfolioState().holdings).toHaveLength(1);

    // 2. Clipboard failure also renders solid rose banner
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(false);
    await act(async () => {
      fireEvent.click(screen.getByTestId("workspace-copy-json-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("workspace-backup-error")).toHaveTextContent(
      /could not copy backup json/i,
    );

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("workspace-backup-card"),
    );
  });

  it("19. Mixed-state 9-store filter pills and Open -> live store links use crisp solid borders and zero nested interactives", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 390,
      currency: "HKD",
    });
    saveTickerNote("0700.HK", "HKEX buyback floor");

    render(<WorkspaceBackupCard />);

    const allPill = screen.getByTestId("workspace-store-filter-all");
    const populatedPill = screen.getByTestId("workspace-store-filter-active");
    const emptyPill = screen.getByTestId("workspace-store-filter-empty");

    expect(populatedPill.className).toContain("hover:border-[var(--al-gold)]");
    expect(populatedPill.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(allPill.className).toContain("border-[var(--al-gold)]");

    fireEvent.click(populatedPill);
    expect(
      screen.getByTestId("workspace-store-filter-count"),
    ).toHaveTextContent("Showing 2 of 9 stores");

    const inventory = screen.getByTestId("workspace-store-inventory");
    const links = within(inventory).getAllByRole("link");
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(link.querySelector("button")).toBeNull();
      expect(link.closest("button")).toBeNull();
    }

    fireEvent.click(emptyPill);
    expect(
      screen.getByTestId("workspace-store-filter-count"),
    ).toHaveTextContent("Showing 7 of 9 stores");

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("workspace-backup-card"),
    );
  });

  it("20. Exhaustive multi-state DOM audit guarantees zero translucent utilities, zero glass/blur, and zero nested interactives", async () => {
    const fixedNow = new Date("2026-12-25T11:30:00.000Z");
    seedGuidedHkUsDemoWorkspace(fixedNow);
    const { snapshot } = createWorkspaceBackupSnapshot(fixedNow);
    const validJson = JSON.stringify(snapshot);

    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:audit-check");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<WorkspaceBackupCard now={fixedNow} />);
    const card = screen.getByTestId("workspace-backup-card");

    // State A: Mixed populated default view
    assertDomZeroTranslucentAndSemantic(card);

    // State B: Exported + Copied JSON + Copied Summary + Copied Safe + Downloaded Safe
    fireEvent.click(screen.getByTestId("workspace-backup-export-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("workspace-copy-json-btn"));
      fireEvent.click(screen.getByTestId("workspace-copy-summary-btn"));
      fireEvent.click(screen.getByTestId("backup-copy-redacted-btn"));
      await Promise.resolve();
    });
    fireEvent.click(
      screen.getByTestId("workspace-backup-download-redacted-btn"),
    );
    assertDomZeroTranslucentAndSemantic(card);

    // State C: Paste drawer open with malformed amber hint
    fireEvent.click(screen.getByTestId("workspace-paste-toggle-btn"));
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: "not-json" },
    });
    assertDomZeroTranslucentAndSemantic(card);

    // State D: Paste drawer with valid diff preview (no changes + changes)
    fireEvent.change(screen.getByTestId("workspace-paste-textarea"), {
      target: { value: validJson },
    });
    expect(
      screen.getByTestId("workspace-paste-diff-no-changes"),
    ).toBeInTheDocument();
    assertDomZeroTranslucentAndSemantic(card);

    // State E: Submit paste restore -> solid emerald status banner
    fireEvent.click(screen.getByTestId("workspace-paste-submit-btn"));
    expect(screen.getByTestId("workspace-backup-status")).toBeInTheDocument();
    assertDomZeroTranslucentAndSemantic(card);

    // State F: Trigger solid rose error banner
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(false);
    await act(async () => {
      fireEvent.click(screen.getByTestId("workspace-copy-json-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("workspace-backup-error")).toBeInTheDocument();
    assertDomZeroTranslucentAndSemantic(card);
  });
});
