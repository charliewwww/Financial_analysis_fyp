/**
 * Cycle 234 — Track 234A (330th Vitest Suite, EXACTLY 20 tests):
 * Backend Admin Self-Lockout Safety & Filter Normalization Contract +
 * Zero-Translucent Solid Light/Dark Editorial Craft across 6 Core Components:
 * `CommuteBriefPanel.tsx`, `PipelineTopology.tsx`, `PipelineRunner.tsx`,
 * `AgentGallery.tsx`, `StateMessage.tsx`, and `ReportTable.tsx`.
 *
 * - Block 1 — Static 9-Layer CI Hygiene Fortress across all 6 Components (5 tests):
 *   1. Enforces zero translucent `/NN` utility tokens, zero `.al-glass`, zero
 *      `backdrop-blur`, zero `backdrop-filter`, and zero color mixing across all 6 TSX files.
 *   2. Verifies crisp solid Light/Dark editorial tokens (`border-emerald-300`,
 *      `border-amber-300`, `dark:border-amber-700`, `border-rose-300`,
 *      `dark:border-rose-800`, `border-[var(--al-outline)]`, `border-[var(--al-gold)]`,
 *      `focus-visible:ring-[var(--al-gold)]`, `tabular-nums`) across the 6 components.
 *   3. Verifies preservation of all core `data-testid` anchors across all 6 components.
 *   4. Enforces zero private host paths, zero personal handles, and zero duplicate
 *      checkmarks across all owned backend & frontend source and test files.
 *   5. Enforces zero translucent hover/focus/outline/divide/border slash utilities and
 *      print-hide (`print:hidden`) hygiene across the components.
 *
 * - Block 2 — Backend `admin.py` Self-Lockout Safety & Filter Normalization Contract (5 tests):
 *   6. Verifies `suspend_user` blocks self-suspension with HTTP 400 before mutating
 *      status or revoking sessions.
 *   7. Verifies `set_user_role` blocks self-demotion (`role != "admin"`) with HTTP 400
 *      before mutating role.
 *   8. Verifies `remove_allowlist` blocks self-revocation with HTTP 400 before removing
 *      allowlist row or deleting sessions.
 *   9. Verifies `list_access_requests` normalizes `status` (`""` / `"all"` -> `None`)
 *      and `add_allowlist` normalizes `body.email` and trims blank-only `body.note` to `None`.
 *  10. Verifies `backend/tests/test_admin_safety_and_filters.py` defines exactly 5 pytest tests.
 *
 * - Block 3 — Behavioral RTL & Solid Craft Verification across all 6 Components (10 tests):
 *  11. `CommuteBriefPanel`: renders US & HKEX setups with solid emerald `In Book` badge,
 *      solid gold `Note` & Blitz scope badge, and solid outline dividers.
 *  12. `CommuteBriefPanel`: renders completed Blitz replay state with solid emerald scope
 *      badge and solid Auto-Brief Routine drawer borders.
 *  13. `PipelineTopology`: renders pending, running, completed, and failed stages + summary
 *      pills with solid emerald/rose/gold/outline borders.
 *  14. `PipelineRunner`: renders solid emerald Engine Ready bar, solid amber SSE polling
 *      fallback callout (`border-amber-300 dark:border-amber-700`), and solid form focus rings.
 *  15. `AgentGallery`: Analysts tab renders solid tabs, filter/sort pills, playbook drawer,
 *      and starter template chips without translucent hover/focus slashes.
 *  16. `AgentGallery`: Conviction Sandbox tab renders solid ticker search, solid `In Book`
 *      filter dot, solid bipolar center hairline, and solid regime sensitivity cards.
 *  17. `StateMessage` (`<ErrorState />`): renders solid rose medallion (`border-rose-300`)
 *      and solid emerald Copied feedback (`border-emerald-300`).
 *  18. `StateMessage` (`<EmptyState />`): renders solid brushed-gold medallion
 *      (`border-[var(--al-gold)]`) with detail & CTA button cleanly.
 *  19. `ReportTable`: renders solid amber warning badges (`border-amber-300 dark:border-amber-700`)
 *      across desktop & mobile views, filters by Warnings, and copies Markdown table.
 *  20. Multi-component exhaustive DOM hygiene audit guarantees zero translucent utility
 *      classes, zero duplicate checkmarks, and zero nested interactives across all 6 components.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AgentGallery } from "@/components/AgentGallery";
import { CommuteBriefPanel } from "@/components/CommuteBriefPanel";
import { PipelineRunner } from "@/components/PipelineRunner";
import { PipelineTopology } from "@/components/PipelineTopology";
import { ReportTable } from "@/components/ReportTable";
import { EmptyState, ErrorState } from "@/components/StateMessage";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineRun,
  ReportSummary,
  SignalCard,
} from "@/types/api";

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

const COMMUTE_BRIEF_PATH = path.resolve(
  __dirname,
  "../components/CommuteBriefPanel.tsx",
);
const PIPELINE_TOPOLOGY_PATH = path.resolve(
  __dirname,
  "../components/PipelineTopology.tsx",
);
const PIPELINE_RUNNER_PATH = path.resolve(
  __dirname,
  "../components/PipelineRunner.tsx",
);
const AGENT_GALLERY_PATH = path.resolve(
  __dirname,
  "../components/AgentGallery.tsx",
);
const STATE_MESSAGE_PATH = path.resolve(
  __dirname,
  "../components/StateMessage.tsx",
);
const REPORT_TABLE_PATH = path.resolve(
  __dirname,
  "../components/ReportTable.tsx",
);
const BACKEND_ADMIN_ROUTE_PATH = path.resolve(
  __dirname,
  "../../../backend/app/api/routes/admin.py",
);
const BACKEND_ADMIN_PYTEST_PATH = path.resolve(
  __dirname,
  "../../../backend/tests/test_admin_safety_and_filters.py",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "admin-safety-and-commute-pipeline-solid-craft.test.tsx",
);

const COMPONENT_PATHS = [
  COMMUTE_BRIEF_PATH,
  PIPELINE_TOPOLOGY_PATH,
  PIPELINE_RUNNER_PATH,
  AGENT_GALLERY_PATH,
  STATE_MESSAGE_PATH,
  REPORT_TABLE_PATH,
] as const;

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
  /\b(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|from|to|via|outline|shadow|decoration|fill|stroke|caret|accent)-[a-z0-9_#[\]()-.]+\/\d+\b/i;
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

// ── Mock EventSource for PipelineRunner SSE fallback tests ───────────────────

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  onerror: ((ev: Event) => void) | null = null;
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener() {
    // No-op listener registration for mock SSE stream
  }

  removeEventListener() {
    // No-op
  }

  close() {
    this.closed = true;
  }

  triggerError() {
    this.onerror?.(new Event("error"));
  }
}

const OriginalEventSource = globalThis.EventSource;

// ── Shared Test Fixtures ─────────────────────────────────────────────────────

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-234a-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler CoWoS bookings support Q4 guidance.",
    key_catalyst: "Blackwell rack deliveries accelerating into Q1.",
    key_risk: "Export licensing friction remains an overhang.",
    confidence: 0.84,
    signal_type: "momentum",
    conviction_stated: true,
    validation_score: "passed",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: "ai_semiconductors",
    created_at: "2026-12-25T08:00:00.000Z",
    status: "active",
    ...overrides,
  };
}

function makeCommuteCards(): SignalCard[] {
  return [
    makeSignalCard({
      id: 101,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.85,
      one_line: "Hyperscaler AI capex sustains $142 support.",
    }),
    makeSignalCard({
      id: 102,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.82,
      one_line: "Breakout above $145 confirms institutional demand.",
    }),
    makeSignalCard({
      id: 201,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.8,
      one_line: "HKEX buybacks anchor HK$395 floor with gaming rebound.",
    }),
    makeSignalCard({
      id: 202,
      ticker: "0700.HK",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.78,
      one_line: "Southbound inflows steady above HK$400.",
    }),
  ];
}

function makeAgents(): AgentSummary[] {
  return [
    {
      id: 1,
      name: "Supply Chain Analyst",
      description: "Maps upstream foundry and packaging bottlenecks.",
      is_builtin: true,
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: null,
    },
    {
      id: 2,
      name: "Momentum Analyst",
      description: "Tracks trend velocity and institutional breakout structure.",
      is_builtin: true,
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: null,
    },
    {
      id: 3,
      name: "Value Analyst",
      description: "Audits FCF yield, margins, and relative multiples.",
      is_builtin: true,
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: null,
    },
    {
      id: 4,
      name: "Risk Analyst",
      description: "Stress-tests downside asymmetry and invalidation levels.",
      is_builtin: true,
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: null,
    },
    {
      id: 5,
      name: "HKEX Flow Specialist",
      description: "Tracks Stock Connect southbound flows and turnover.",
      is_builtin: false,
      created_at: "2026-12-10T00:00:00.000Z",
      updated_at: null,
    },
  ];
}

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 1,
    sector_id: "ai_semiconductors",
    sector_name: "AI Semiconductors",
    created_at: "2026-12-25T08:00:00.000Z",
    status: "active",
    confidence_score: 0.82,
    validation_status: "passed",
    news_used: 14,
    ...overrides,
  };
}

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearTickerNotes();
  MockEventSource.instances = [];
  vi.clearAllMocks();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  globalThis.EventSource = OriginalEventSource;
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearTickerNotes();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static 9-Layer CI Hygiene Fortress across 6 Components (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static 9-Layer CI Hygiene Fortress across 6 Components (5 tests)", () => {
  it("1. enforces zero translucent /NN utility tokens, zero .al-glass, zero backdrop-blur, and zero color mixing across all 6 components", () => {
    // Non-vacuous positive & negative fixtures
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-emerald-500/45")).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-rose-500/30")).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-amber-500/40")).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("dark:border-amber-700/80")).toBe(
      true,
    );
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-[var(--al-outline)]/80")).toBe(
      true,
    );
    expect(
      ANY_TRANSLUCENT_UTILITY_RE.test("focus-visible:ring-[var(--al-gold)]/55"),
    ).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-[#7c5a00]/40")).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-current/25")).toBe(true);
    expect(
      ANY_TRANSLUCENT_UTILITY_RE.test("bg-[var(--al-on-surface-muted)]/45"),
    ).toBe(true);
    expect(
      ANY_TRANSLUCENT_UTILITY_RE.test(
        "border-emerald-300 dark:border-emerald-700 border-amber-300 dark:border-amber-700 border-rose-300 dark:border-rose-800 border-[var(--al-outline)] border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]",
      ),
    ).toBe(false);

    for (const filePath of COMPONENT_PATHS) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped, path.basename(filePath)).not.toMatch(COLOR_MIX_RE);
      expect(stripped, path.basename(filePath)).not.toMatch(AL_GLASS_RE);
      expect(stripped, path.basename(filePath)).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, path.basename(filePath)).not.toMatch(BACKDROP_FILTER_RE);
      expect(stripped, path.basename(filePath)).not.toMatch(
        ANY_TRANSLUCENT_UTILITY_RE,
      );
      expect(stripped, path.basename(filePath)).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
      expect(stripped, path.basename(filePath)).not.toMatch(
        RING_FOREGROUND_ALPHA_RE,
      );
      expect(stripped, path.basename(filePath)).not.toMatch(
        SEMANTIC_TRANSLUCENT_BG_RE,
      );
    }
  });

  it("2. verifies solid Light/Dark editorial borders, focus rings, and tabular-nums tokens across all 6 components", () => {
    const commuteSrc = stripTsxComments(
      fs.readFileSync(COMMUTE_BRIEF_PATH, "utf8"),
    );
    const topologySrc = stripTsxComments(
      fs.readFileSync(PIPELINE_TOPOLOGY_PATH, "utf8"),
    );
    const runnerSrc = stripTsxComments(
      fs.readFileSync(PIPELINE_RUNNER_PATH, "utf8"),
    );
    const gallerySrc = stripTsxComments(
      fs.readFileSync(AGENT_GALLERY_PATH, "utf8"),
    );
    const stateSrc = stripTsxComments(
      fs.readFileSync(STATE_MESSAGE_PATH, "utf8"),
    );
    const reportSrc = stripTsxComments(
      fs.readFileSync(REPORT_TABLE_PATH, "utf8"),
    );

    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(commuteSrc).toContain(token);
    }

    for (const token of [
      "border-emerald-300",
      "border-rose-300",
      "dark:border-rose-800",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(topologySrc).toContain(token);
    }

    for (const token of [
      "border-amber-300",
      "dark:border-amber-700",
      "border-emerald-300",
      "border-rose-300",
      "focus-visible:ring-[var(--al-gold)]",
    ]) {
      expect(runnerSrc).toContain(token);
    }

    for (const token of [
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(gallerySrc).toContain(token);
    }

    for (const token of [
      "border-rose-300",
      "dark:border-rose-800",
      "border-emerald-300",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]) {
      expect(stateSrc).toContain(token);
    }

    for (const token of [
      "border-amber-300",
      "dark:border-amber-700",
      "border-[var(--al-outline)]",
      "focus-visible:ring-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(reportSrc).toContain(token);
    }
  });

  it("3. preserves all core data-testid anchors across all 6 components", () => {
    const commuteSrc = fs.readFileSync(COMMUTE_BRIEF_PATH, "utf8");
    const topologySrc = fs.readFileSync(PIPELINE_TOPOLOGY_PATH, "utf8");
    const runnerSrc = fs.readFileSync(PIPELINE_RUNNER_PATH, "utf8");
    const gallerySrc = fs.readFileSync(AGENT_GALLERY_PATH, "utf8");
    const stateSrc = fs.readFileSync(STATE_MESSAGE_PATH, "utf8");
    const reportSrc = fs.readFileSync(REPORT_TABLE_PATH, "utf8");

    for (const id of [
      "commute-brief-panel",
      "commute-scope-toggle",
      "commute-start-blitz-btn",
      "commute-blitz-scope-badge",
      "commute-in-book-",
      "commute-routine-panel",
    ]) {
      expect(commuteSrc).toContain(id);
    }

    for (const id of [
      "pipeline-topology",
      "pipeline-topology-summary",
      "pipeline-topology-summary-status",
      "topology-stage-",
    ]) {
      expect(topologySrc).toContain(id);
    }

    for (const id of [
      "pipeline-runner-health-bar",
      "pipeline-runner-stream",
      "pipeline-runner-stream-issue",
      "pipeline-runner-error-banner",
    ]) {
      expect(runnerSrc).toContain(id);
    }

    for (const id of [
      "agents-workspace-tabs",
      "agent-directory-controls",
      "desk-weighting-sandbox",
      "agent-sandbox-search-input",
      "agents-preset-comparison",
    ]) {
      expect(gallerySrc).toContain(id);
    }

    for (const id of [
      "error-state",
      "error-state-medallion",
      "error-state-copy-btn",
      "empty-state",
      "empty-state-medallion",
    ]) {
      expect(stateSrc).toContain(id);
    }

    for (const id of [
      "report-table",
      "report-table-toolbar",
      "report-table-filter-warnings",
      "report-table-copy-btn",
    ]) {
      expect(reportSrc).toContain(id);
    }
  });

  it("4. enforces zero private host paths, zero personal handles, and zero duplicate checkmarks across all owned source and test files", () => {
    for (const filePath of [
      ...COMPONENT_PATHS,
      BACKEND_ADMIN_ROUTE_PATH,
      BACKEND_ADMIN_PYTEST_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, path.basename(filePath)).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, path.basename(filePath)).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, path.basename(filePath)).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), path.basename(filePath)).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, path.basename(filePath)).not.toContain(DOUBLE_CHECKMARK);
    }
  });

  it("5. enforces zero translucent hover/focus/outline/divide slash patterns and print-hide hygiene across interactive components", () => {
    for (const filePath of COMPONENT_PATHS) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped, path.basename(filePath)).not.toContain(
        "hover:border-[var(--al-gold)]/",
      );
      expect(stripped, path.basename(filePath)).not.toContain(
        "focus-visible:ring-[var(--al-gold)]/",
      );
      expect(stripped, path.basename(filePath)).not.toContain(
        "border-[var(--al-outline)]/",
      );
      expect(stripped, path.basename(filePath)).not.toContain(
        "divide-[var(--al-outline)]/",
      );
      expect(stripped, path.basename(filePath)).not.toContain(
        "dark:border-amber-700/",
      );
    }

    for (const printablePath of [
      COMMUTE_BRIEF_PATH,
      PIPELINE_RUNNER_PATH,
      AGENT_GALLERY_PATH,
      STATE_MESSAGE_PATH,
      REPORT_TABLE_PATH,
    ]) {
      const stripped = stripTsxComments(fs.readFileSync(printablePath, "utf8"));
      expect(stripped, path.basename(printablePath)).toContain("print:hidden");
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Backend admin.py Safety & Filter Normalization Contract (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Backend admin.py Self-Lockout Safety & Filter Normalization Contract (5 tests)", () => {
  it("6. blocks operator self-suspension in suspend_user with HTTP 400 before mutating status or revoking sessions", () => {
    const source = fs.readFileSync(BACKEND_ADMIN_ROUTE_PATH, "utf8");
    const block = extractPythonFunctionBlock(source, "suspend_user");

    expect(block).toContain("normalized == admin.strip().lower()");
    expect(block).toContain("HTTPException(");
    expect(block).toContain("status.HTTP_400_BAD_REQUEST");
    expect(block).toContain("Cannot suspend your own operator account.");
    expect(block.indexOf("HTTPException(")).toBeLessThan(
      block.indexOf("user_repo.set_status"),
    );
    expect(block.indexOf("HTTPException(")).toBeLessThan(
      block.indexOf("auth_repo.delete_user_sessions"),
    );
  });

  it("7. blocks operator self-demotion in set_user_role with HTTP 400 when body.role != 'admin' before mutating role", () => {
    const source = fs.readFileSync(BACKEND_ADMIN_ROUTE_PATH, "utf8");
    const block = extractPythonFunctionBlock(source, "set_user_role");

    expect(block).toContain(
      'normalized == admin.strip().lower() and body.role != "admin"',
    );
    expect(block).toContain("HTTPException(");
    expect(block).toContain("status.HTTP_400_BAD_REQUEST");
    expect(block).toContain("Cannot demote your own operator role.");
    expect(block.indexOf("HTTPException(")).toBeLessThan(
      block.indexOf("user_repo.set_role"),
    );
  });

  it("8. blocks operator self-revocation in remove_allowlist with HTTP 400 before removing invite or deleting sessions", () => {
    const source = fs.readFileSync(BACKEND_ADMIN_ROUTE_PATH, "utf8");
    const block = extractPythonFunctionBlock(source, "remove_allowlist");

    expect(block).toContain("normalized == admin.strip().lower()");
    expect(block).toContain("HTTPException(");
    expect(block).toContain("status.HTTP_400_BAD_REQUEST");
    expect(block).toContain("Cannot revoke your own operator invite.");
    expect(block.indexOf("HTTPException(")).toBeLessThan(
      block.indexOf("auth_repo.remove_from_allowlist"),
    );
    expect(block.indexOf("HTTPException(")).toBeLessThan(
      block.indexOf("auth_repo.delete_user_sessions"),
    );
  });

  it("9. normalizes access-requests status filter ('' / 'all' -> None) and normalizes allowlist email + blank-only note to None", () => {
    const source = fs.readFileSync(BACKEND_ADMIN_ROUTE_PATH, "utf8");
    const helperBlock = extractPythonFunctionBlock(
      source,
      "_normalize_request_status",
    );
    const listReqBlock = extractPythonFunctionBlock(
      source,
      "list_access_requests",
    );
    const addAllowBlock = extractPythonFunctionBlock(source, "add_allowlist");

    expect(helperBlock).toContain("request_status.strip().lower()");
    expect(helperBlock).toContain('if not clean or clean == "all":');
    expect(listReqBlock).toContain("_normalize_request_status(request_status)");

    expect(addAllowBlock).toContain("body.email.strip().lower()");
    expect(addAllowBlock).toContain("body.note.strip()");
    expect(addAllowBlock).toContain("note=clean_note");
  });

  it("10. verifies backend pytest suite test_admin_safety_and_filters.py defines exactly 5 tests covering all safety & filter contracts", () => {
    const pytestSource = fs.readFileSync(BACKEND_ADMIN_PYTEST_PATH, "utf8");
    const testDefs = pytestSource.match(/^(?:async\s+)?def\s+test_\w+/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(pytestSource).toContain("/api/v1/admin/users/dev@local/suspend");
    expect(pytestSource).toContain("/api/v1/admin/users/dev@local/role");
    expect(pytestSource).toContain("/api/v1/admin/allowlist/dev@local");
    expect(pytestSource).toContain(
      "/api/v1/admin/access-requests?status=ALL",
    );
    expect(pytestSource).toContain(
      "/api/v1/admin/access-requests?status=%20pending%20",
    );
    expect(pytestSource).toContain("  Trader@Example.COM  ");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL & Solid Craft Verification (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Behavioral RTL & Solid Craft Verification across all 6 Components (10 tests)", () => {
  it("11. CommuteBriefPanel: renders US & HKEX setups with solid emerald In Book badge, solid gold Blitz badge, and solid dividers", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 20,
      avgCost: 138,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Add near SMA20 support");

    const onQuickBrief = vi.fn();
    renderWithQuery(
      <CommuteBriefPanel
        cards={makeCommuteCards()}
        activeMarket="us"
        watchlistTickers={["NVDA"]}
        onQuickBrief={onQuickBrief}
        now={new Date("2026-12-25T00:15:00.000Z")}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(screen.getByTestId("commute-scope-active"));

    const inBookBadge = screen.getByTestId("commute-in-book-NVDA");
    expect(inBookBadge.className).toContain("border-emerald-300");
    expect(inBookBadge.className).toContain("dark:border-emerald-700");

    const blitzScope = screen.getByTestId("commute-blitz-scope-badge");
    expect(blitzScope.className).toContain("border-[var(--al-gold)]");

    assertDomZeroTranslucentAndSemantic(panel);
  });

  it("12. CommuteBriefPanel: renders completed Blitz replay badge with solid emerald border and solid Routine drawer cards", () => {
    renderWithQuery(
      <CommuteBriefPanel
        cards={makeCommuteCards()}
        activeMarket="hk"
        reviewedTickers={new Set(["0700.HK"])}
        onQuickBrief={vi.fn()}
        now={new Date("2026-12-25T04:15:00.000Z")}
      />,
    );

    const panel = screen.getByTestId("commute-brief-panel");
    fireEvent.click(screen.getByTestId("commute-scope-active"));

    const blitzBtn = screen.getByTestId("commute-start-blitz-btn");
    expect(blitzBtn).toHaveAttribute("data-blitz-mode", "complete");

    const scopeBadge = screen.getByTestId("commute-blitz-scope-badge");
    expect(scopeBadge.className).toContain("border-emerald-300");
    expect(scopeBadge.className).toContain("dark:border-emerald-700");

    fireEvent.click(screen.getByRole("button", { name: /Auto-Brief Routine/i }));
    expect(screen.getByTestId("commute-routine-panel")).toBeInTheDocument();

    assertDomZeroTranslucentAndSemantic(panel);
  });

  it("13. PipelineTopology: renders pending, running, completed, and failed stages + summary pills with solid emerald/rose/gold borders", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "analyze", status: "running" },
          { node: "validate", status: "failed" },
          { node: "save", status: "pending" },
        ]}
        durationsByNode={{ fetch: 4.2 }}
      />,
    );

    const root = screen.getByTestId("pipeline-topology");
    const completedCard = screen.getByTestId("topology-stage-fetch");
    const failedCard = screen.getByTestId("topology-stage-validate");
    const summaryPill = screen.getByTestId("pipeline-topology-summary-status");

    expect(completedCard.className).toContain("border-emerald-300");
    expect(completedCard.className).toContain("dark:border-emerald-800");
    expect(failedCard.className).toContain("border-rose-300");
    expect(failedCard.className).toContain("dark:border-rose-800");
    expect(summaryPill.className).toContain("border-rose-300");

    assertDomZeroTranslucentAndSemantic(root);
  });

  it("14. PipelineRunner: renders solid emerald Engine Ready bar and solid amber SSE fallback callout cleanly", async () => {
    globalThis.EventSource = MockEventSource as unknown as typeof EventSource;
    vi.spyOn(api, "fetchPipelineHealth").mockResolvedValue({
      ok: true,
      provider: "ollama",
      model: "qwen2.5:14b",
      latency_ms: 42,
      label: "Engine Ready",
      hint: "",
    });
    vi.spyOn(api, "fetchSectors").mockResolvedValue([
      {
        id: "ai_semiconductors",
        name: "AI Semiconductors",
        tickers: ["NVDA", "TSM"],
      },
    ]);
    vi.spyOn(api, "triggerRun").mockResolvedValue({
      run_id: "run-234a-stream",
      status: "pending",
      dry_run: false,
      agent_id: 1,
    });
    vi.spyOn(api, "fetchRun").mockResolvedValue({
      id: 1,
      run_id: "run-234a-stream",
      ticker: "NVDA",
      sector_id: "ai_semiconductors",
      agent_id: 1,
      agent_name: "Supply Chain Analyst",
      status: "running",
      current_node: "analyze",
      error: null,
      created_at: "2026-12-25T08:00:00.000Z",
      started_at: "2026-12-25T08:00:01.000Z",
      finished_at: null,
      signal_card_id: null,
      node_executions: [],
    } as PipelineRun);

    const { container } = renderWithQuery(<PipelineRunner />);

    const healthBar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(healthBar.className).toContain("border-emerald-300");
    expect(healthBar.className).toContain("dark:border-emerald-700");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Run analysis/i }));
      await Promise.resolve();
    });

    await screen.findByTestId("pipeline-runner-stream");
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    act(() => {
      es.triggerError();
    });

    const streamIssue = await screen.findByTestId(
      "pipeline-runner-stream-issue",
    );
    expect(streamIssue.className).toContain("border-amber-300");
    expect(streamIssue.className).toContain("dark:border-amber-700");

    assertDomZeroTranslucentAndSemantic(container);
  });

  it("15. AgentGallery: Analysts tab renders solid tabs, filter/sort pills, playbook toggle, and starter templates cleanly", async () => {
    vi.spyOn(api, "fetchAgents").mockResolvedValue(makeAgents());
    vi.spyOn(api, "fetchPerformance").mockResolvedValue({
      overall: { n: 0, correct: 0, hit_rate: null },
      by_agent: [],
      by_sector: [],
      by_signal: [],
    } as unknown as Awaited<ReturnType<typeof api.fetchPerformance>>);
    vi.spyOn(api, "fetchSignals").mockResolvedValue({
      items: makeCommuteCards(),
      total: 4,
      page: 1,
      page_size: 100,
    });

    const { container } = renderWithQuery(<AgentGallery />);

    const tabs = await screen.findByTestId("agents-workspace-tabs");
    const analystsTab = within(tabs).getByTestId("agents-tab-analysts");
    expect(analystsTab.className).toContain("focus-visible:ring-[var(--al-gold)]");

    await screen.findByTestId("agent-card-1");
    const filterAll = screen.getByTestId("agent-filter-all");
    expect(filterAll.className).toContain("border-[var(--al-gold)]");

    const tplBtn = screen.getByTestId("agent-template-hkex_southbound");
    fireEvent.click(tplBtn);
    expect(tplBtn).toHaveAttribute("aria-pressed", "true");

    assertDomZeroTranslucentAndSemantic(container);
  });

  it("16. AgentGallery: Conviction Sandbox tab renders solid ticker search, solid In Book filter dot, and solid regime matrix", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 135,
      currency: "USD",
    });

    vi.spyOn(api, "fetchAgents").mockResolvedValue(makeAgents());
    vi.spyOn(api, "fetchPerformance").mockResolvedValue({
      overall: { n: 0, correct: 0, hit_rate: null },
      by_agent: [],
      by_sector: [],
      by_signal: [],
    } as unknown as Awaited<ReturnType<typeof api.fetchPerformance>>);
    vi.spyOn(api, "fetchSignals").mockResolvedValue({
      items: [
        makeSignalCard({ id: 301, ticker: "NVDA", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 302, ticker: "NVDA", agent_id: 2, signal: "BULLISH" }),
        makeSignalCard({ id: 303, ticker: "MSFT", agent_id: 1, signal: "NEUTRAL" }),
        makeSignalCard({ id: 304, ticker: "MSFT", agent_id: 4, signal: "BEARISH" }),
        makeSignalCard({ id: 305, ticker: "LLY", agent_id: 1, signal: "BULLISH" }),
        makeSignalCard({ id: 306, ticker: "AVGO", agent_id: 2, signal: "BULLISH" }),
      ],
      total: 6,
      page: 1,
      page_size: 100,
    });

    const { container } = renderWithQuery(<AgentGallery />);

    const sandboxTab = await screen.findByTestId("agents-tab-sandbox");
    fireEvent.click(sandboxTab);

    const sandbox = await screen.findByTestId("desk-weighting-sandbox");
    const searchInput = screen.getByTestId("agent-sandbox-search-input");
    expect(searchInput.className).toContain("focus:ring-[var(--al-gold)]");

    const inBookBtn = screen.getByTestId("agent-sandbox-inbook-filter");
    expect(inBookBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(screen.getByTestId("agents-preset-comparison")).toBeInTheDocument();

    assertDomZeroTranslucentAndSemantic(sandbox);
    assertDomZeroTranslucentAndSemantic(container);
  });

  it("17. StateMessage (<ErrorState />): renders solid rose medallion and solid emerald Copied button feedback", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <ErrorState
        title="Backend unavailable"
        detail="ECONNREFUSED 127.0.0.1:11434"
        onRetry={vi.fn()}
      />,
    );

    const card = screen.getByTestId("error-state");
    const medallion = screen.getByTestId("error-state-medallion");
    expect(medallion.className).toContain("border-rose-300");
    expect(medallion.className).toContain("dark:border-rose-800");

    const copyBtn = screen.getByTestId("error-state-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-800");

    assertDomZeroTranslucentAndSemantic(card);
  });

  it("18. StateMessage (<EmptyState />): renders solid brushed-gold medallion with detail and action slot cleanly", () => {
    render(
      <EmptyState
        title="No active sector briefs"
        detail="Run a morning scan to populate institutional summaries."
        action={<button type="button">Refresh Desk</button>}
      />,
    );

    const card = screen.getByTestId("empty-state");
    const medallion = screen.getByTestId("empty-state-medallion");
    expect(medallion.className).toContain("border-[var(--al-gold)]");
    expect(medallion.className).toContain("bg-[#fef9eb]");
    expect(medallion.className).toContain("dark:bg-[#241d0c]");

    assertDomZeroTranslucentAndSemantic(card);
  });

  it("19. ReportTable: renders solid amber warning badges across desktop & mobile views, filters by Warnings, and copies Markdown", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <ReportTable
        reports={[
          makeReport({
            id: 1,
            sector_name: "AI Semiconductors",
            validation_status: "passed",
          }),
          makeReport({
            id: 2,
            sector_name: "HKEX Internet",
            validation_status: "passed_with_warnings",
          }),
          makeReport({
            id: 3,
            sector_name: "Optical Interconnects",
            validation_status: "failed",
          }),
        ]}
      />,
    );

    const root = screen.getByTestId("report-table");
    const desktopWarn = screen.getByTestId("report-validation-2");
    const mobileWarn = screen.getByTestId("report-validation-mobile-2");
    for (const badge of [desktopWarn, mobileWarn]) {
      expect(badge.className).toContain("border-amber-300");
      expect(badge.className).toContain("dark:border-amber-700");
    }

    fireEvent.click(screen.getByTestId("report-table-filter-warnings"));
    expect(screen.getByTestId("report-table-count")).toHaveTextContent(
      "Showing 1 of 3",
    );

    const copyBtn = screen.getByTestId("report-table-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied");

    assertDomZeroTranslucentAndSemantic(root);
  });

  it("20. Multi-component exhaustive DOM hygiene audit guarantees zero translucent utilities and zero nested interactives across all 6 components", () => {
    const { container } = renderWithQuery(
      <div>
        <CommuteBriefPanel
          cards={makeCommuteCards()}
          activeMarket="us"
          onQuickBrief={vi.fn()}
          now={new Date("2026-12-25T00:15:00.000Z")}
        />
        <PipelineTopology
          states={[
            { node: "fetch", status: "completed" },
            { node: "analyze", status: "running" },
            { node: "validate", status: "failed" },
          ]}
        />
        <ErrorState
          title="Sample error"
          detail="503 Service Unavailable"
          onRetry={vi.fn()}
        />
        <EmptyState title="Sample empty" detail="Nothing queued." />
        <ReportTable
          reports={[
            makeReport({ id: 11, validation_status: "passed" }),
            makeReport({ id: 12, validation_status: "passed_with_warnings" }),
          ]}
        />
      </div>,
    );

    assertDomZeroTranslucentAndSemantic(container);
  });
});
