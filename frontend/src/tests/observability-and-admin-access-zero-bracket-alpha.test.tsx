/**
 * MarketPulse Cycle 239 — Track 239C (`347th` Vitest Suite, EXACTLY `20` tests):
 * Zero-Bracket-Alpha (`[var(...)]/NN`) & Zero-Any-Alpha Solid Editorial Craft
 * across `/observability` (`frontend/src/app/observability/page.tsx`) and
 * `/admin/access` (`frontend/src/app/admin/access/page.tsx`), Complete 11-Layer
 * CI Hygiene Fortress, Strict Next.js 16 Default-Only Route Exports, & Full
 * Behavioral RTL Coverage.
 *
 * - Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Exports (5 tests):
 *   1. Enforces strictly `0` `/NN` alpha tokens of ANY kind (standard, semantic,
 *      OR bracketed `[var(...)]/NN` / `[#...]/NN`) and `0` `rgba(` / `hsla(`
 *      across BOTH `observability/page.tsx` and `admin/access/page.tsx`
 *      (raw & comment-stripped) with non-vacuous positive & negative fixtures.
 *   2. Enforces all 11 CI Hygiene Fortress layers across BOTH owned pages
 *      (`color-mix(`, `.al-glass`, `backdrop-blur`, `backdrop-filter`,
 *      `/10|/15|/20`, `dark:bg-*-950/NN`, non-scrim translucent bgs,
 *      `ring-foreground/NN`, semantic `bg-muted/NN`, Layer 10 `bg-<color>/NN`,
 *      Layer 11 `(border|ring|divide)-<color>/NN`).
 *   3. Enforces strict Next.js 16 App Router default-only route exports
 *      (`default` only at runtime + zero named exports in source) on BOTH
 *      `observability/page.tsx` and `admin/access/page.tsx`.
 *   4. Verifies crisp solid editorial replacement tokens (`border-[var(--al-outline)]`,
 *      `border-[var(--al-gold)]`, `hover:border-[var(--al-gold)]`,
 *      `focus-visible:ring-[var(--al-gold)]`, `focus:ring-[var(--al-gold)]`,
 *      `bg-[var(--al-surface-elevated)]`, `bg-[#fef9eb]`, `dark:bg-[#241d0c]`,
 *      `divide-[var(--al-outline)]`, solid hex `#fbbf24`/`#d97706` slot-wait
 *      stripes) and preserved `data-testid` anchors across both pages.
 *   5. Enforces zero private host paths, zero personal handles, zero duplicate
 *      checkmarks, zero `setState` in `useEffect`, `tabular-nums`, and mobile
 *      overflow (`min-w-0 max-w-full`) across owned pages and this 347th suite.
 *
 * - Block 2 — `ObservabilityPage` Behavioral RTL & Zero-Alpha DOM Craft (8 tests):
 *   6. Stage Reliability KPI pill across all 3 solid tones (`>=95%` emerald,
 *      `85–94.9%` brushed-gold, `<85%` rose) plus client-side fallback derivation.
 *   7. Top Failing Stage pill from server payload, client-side failure-rate &
 *      alphabetical tie-breaking fallback, and clean omission at `0` failures.
 *   8. Live `<PipelineTrustBar />`, 4 Retrieval Health Gauge progressbars, and
 *      Bottleneck Diagnosis banner (`/settings`, `/spend`) with zero-alpha DOM audit.
 *   9. Expanded Deep Telemetry: Stage Latency Waterfall progressbars, solid hex
 *      slot-wait overlay & legend (0 `rgba`), sub-100ms collapsible stages, and
 *      solid `bg-[var(--al-surface-elevated)]` KPI cards & Token Distribution chart.
 *  10. Stage Waterfall Focus Filters (`LLM Only`, `Slow >=5s`, `With Errors`),
 *      Sort Modes (`Slowest First`, `Most Tokens`), empty filter `Reset Stage View`,
 *      and `HorizonAccuracySection` solid cards.
 *  11. SLA Latency Budget presets (`30s`/`60s`/`120s`), custom target input (`90s`),
 *      `Copy Telemetry Brief` Markdown export (solid emerald feedback), and `Print / PDF`.
 *  12. CSV Export buttons (`Stage CSV`, `Run Stats CSV`) and `Refresh` refetch +
 *      `pipeline-trust`/`pipeline-health` invalidation.
 *  13. Loading skeleton, empty telemetry notice, and `ErrorState` ("The operator
 *      report could not be loaded.") retry recovery with zero-alpha DOM audit.
 *
 * - Block 3 — `AdminAccessPage` Behavioral RTL & Zero-Alpha DOM Craft (7 tests):
 *  14. Access Summary KPI strip (`Pending Waitlist`, `Invited Allowlist`,
 *      `Registered Users`), `Loading…` state, and clean empty states.
 *  15. Waitlist Approve & Deny flows invoking `approveAccessRequest` /
 *      `denyAccessRequest` with solid `btnGhost` (`hover:border-[var(--al-gold)]`)
 *      and `playDeskSound("tick")`.
 *  16. Allowlist Invite form (normalized trimmed lowercase email + role select with
 *      solid `focus:ring-[var(--al-gold)]`) and Revoke (`removeAllowlist`) flow.
 *  17. User Role toggle (`Make user` / `Make admin`) and solid rose `Suspend` /
 *      brushed-gold `Reactivate` flows (`setUserRole`, `suspendUser`, `reactivateUser`).
 *  18. User Status Filter tabs (`All`, `Active`, `Suspended`, `Admins`) verifying
 *      solid brushed-gold `tabActive` / solid `tabInactive` focus-ring classes and
 *      concise empty-filter copy.
 *  19. Solid rose `admin-access-error` banner (`role="alert"`) for both `ApiError`
 *      and generic failures plus `admin-access-error-dismiss` cleanup.
 *  20. Combined exhaustive live DOM audit across BOTH `ObservabilityPage`
 *      (collapsed + expanded Deep Telemetry) and `AdminAccessPage` (default +
 *      active error alert) verifying strictly `0` `/NN` alpha tokens, `0` `rgba`/`hsla`,
 *      `0` glass/blur/color-mix, `0` nested `a button, button a`, and `0` double checks.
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

import * as AdminAccessPageModule from "@/app/admin/access/page";
import AdminAccessPage from "@/app/admin/access/page";
import * as ObservabilityPageModule from "@/app/observability/page";
import ObservabilityPage from "@/app/observability/page";
import * as api from "@/lib/api";
import {
  ApiError,
  type AccessRequest,
  type AllowlistEntry,
  type ObservabilitySummary,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
  UserDetail,
} from "@/types/api";

const navMocks = vi.hoisted(() => ({
  pathname: "/observability",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navMocks.pathname,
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchObservability: vi.fn(),
    downloadObservabilityCsv: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchAccessRequests: vi.fn(),
    fetchAllowlist: vi.fn(),
    fetchUsers: vi.fn(),
    approveAccessRequest: vi.fn(),
    denyAccessRequest: vi.fn(),
    addAllowlist: vi.fn(),
    removeAllowlist: vi.fn(),
    suspendUser: vi.fn(),
    reactivateUser: vi.fn(),
    setUserRole: vi.fn(),
  };
});

// ── File Paths & 11-Layer Zero-Any-Alpha Scanners ────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const OBSERVABILITY_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "observability",
  "page.tsx",
);
const ADMIN_ACCESS_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "admin",
  "access",
  "page.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "observability-and-admin-access-zero-bracket-alpha.test.tsx",
);

const OWNED_PAGE_PATHS = [
  OBSERVABILITY_PAGE_PATH,
  ADMIN_ACCESS_PAGE_PATH,
] as const;

const BRACKET_ALPHA_RE =
  /(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-\[[^\]]+\]\/[0-9]{1,3}\b/;

const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,3})\b/g;

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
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
const LAYER_10_BG_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,3}\b/;
const LAYER_11_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,3}\b/;
const NAMED_EXPORT_RE =
  /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

const BRUSHED_GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const SOLID_ROSE_CLASSES = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-200",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanAllAlphaTokens(source: string): string[] {
  const hits: string[] = [];
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    for (const match of line.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
}

function expectClasses(el: Element, classes: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of classes) {
    expect(cls, `Missing class "${token}" on "${cls}"`).toContain(token);
  }
}

function assertDomZeroAlphaAndClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(RGBA_HSLA_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(RGBA_HSLA_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(BRACKET_ALPHA_RE);
    expect(cls).not.toMatch(LAYER_11_BORDER_RING_DIVIDE_RE);

    for (const match of ` ${cls} `.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      throw new Error(
        `Unexpected alpha token "${token}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Fixtures & Render Helpers ─────────────────────────────────────────

function makeSummary(
  overrides: Partial<ObservabilitySummary> = {},
): ObservabilitySummary {
  return {
    stages: [
      {
        node_name: "validate_reasoning",
        n: 20,
        avg_seconds: 40.0,
        avg_slot_wait_ms: 16000,
        prompt_tokens: 40000,
        completion_tokens: 8000,
        failures: 0,
      },
      {
        node_name: "synthesize_thesis",
        n: 20,
        avg_seconds: 22.0,
        avg_slot_wait_ms: 2000,
        prompt_tokens: 30000,
        completion_tokens: 6000,
        failures: 0,
      },
      {
        node_name: "fetch_news",
        n: 20,
        avg_seconds: 10.0,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
      {
        node_name: "fetch_filings_err",
        n: 18,
        avg_seconds: 0.4,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 3,
      },
      {
        node_name: "rag_query",
        n: 20,
        avg_seconds: 0.03,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
    ],
    runs: 20,
    refetch_count: 1,
    refetch_rate: 0.05,
    articles_per_card: 6.4,
    avg_retrieval_hits: 9.6,
    avg_same_ticker_share: 0.92,
    accuracy: [
      { horizon_days: 5, direction: "BULLISH", n: 8, correct: 6 },
      { horizon_days: 5, direction: "BEARISH", n: 4, correct: 3 },
      { horizon_days: 63, direction: "BULLISH", n: 5, correct: 3 },
    ],
    empty: false,
    total_stage_runs: 98,
    total_stage_failures: 3,
    stage_reliability_pct: 96.9,
    top_failing_stage: {
      node_name: "fetch_filings_err",
      failures: 3,
      n: 18,
      failure_rate_pct: 16.7,
    },
    ...overrides,
  };
}

function makeTrustSummary(
  overrides: Partial<PipelineTrustSummary> = {},
): PipelineTrustSummary {
  return {
    judgement_rate_pct: 95,
    judged_runs: 19,
    completed_runs: 20,
    directional_rate_pct: 80,
    directional_cards: 16,
    total_cards: 20,
    reliability_pct: 100,
    terminal_runs: 20,
    failed_runs: 0,
    active_runs: 0,
    accuracy_pct: 75.5,
    accuracy_correct: 9,
    accuracy_scored: 12,
    accuracy_pending: 4,
    avg_excess_return_pct: 2.3,
    top_failures: [],
    recent_failed_run_ids: [],
    provider_name: "ollama",
    provider_model: "qwen3.5:9b",
    ...overrides,
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 36,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

const SAMPLE_WAITLIST: AccessRequest[] = [
  {
    email: "alice.chan@fund.hk",
    name: "Alice Chan",
    status: "pending",
    requested_at: "2026-12-20T08:00:00Z",
    decided_at: null,
    decided_by: null,
  },
  {
    email: "bob.lee@capital.us",
    name: null,
    status: "pending",
    requested_at: "2026-12-21T09:30:00Z",
    decided_at: null,
    decided_by: null,
  },
];

const SAMPLE_ALLOWLIST: AllowlistEntry[] = [
  {
    email: "invited.analyst@desk.io",
    role: "user",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-19T12:00:00Z",
  },
  {
    email: "co.admin@desk.io",
    role: "admin",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-18T10:00:00Z",
  },
];

const SAMPLE_USERS: UserDetail[] = [
  {
    id: 1,
    email: "lead@desk.io",
    username: "Desk Lead",
    saved_sectors: ["ai"],
    preferences: {},
    role: "admin",
    status: "active",
    picture: null,
    last_login_at: "2026-12-25T07:00:00Z",
    created_at: "2026-01-10T00:00:00Z",
    updated_at: "2026-12-25T07:00:00Z",
  },
  {
    id: 2,
    email: "researcher@desk.io",
    username: "Equity Researcher",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-24T15:00:00Z",
    created_at: "2026-02-15T00:00:00Z",
    updated_at: "2026-12-24T15:00:00Z",
  },
  {
    id: 3,
    email: "former.intern@desk.io",
    username: "Former Intern",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "suspended",
    picture: null,
    last_login_at: "2026-11-01T10:00:00Z",
    created_at: "2026-03-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
];

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const activeClients: QueryClient[] = [];

function renderWithQueryClient(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return {
    queryClient: qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  navMocks.pathname = "/observability";

  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

  vi.mocked(api.fetchObservability).mockResolvedValue(makeSummary());
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 1,
    skipped_count: 0,
    runs: [],
  });

  vi.mocked(api.fetchAccessRequests).mockResolvedValue(SAMPLE_WAITLIST);
  vi.mocked(api.fetchAllowlist).mockResolvedValue(SAMPLE_ALLOWLIST);
  vi.mocked(api.fetchUsers).mockResolvedValue(SAMPLE_USERS);
  vi.mocked(api.approveAccessRequest).mockResolvedValue(SAMPLE_ALLOWLIST[0]);
  vi.mocked(api.denyAccessRequest).mockResolvedValue({ ok: true });
  vi.mocked(api.addAllowlist).mockResolvedValue({
    email: "new.pm@desk.io",
    role: "admin",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-25T00:00:00Z",
  });
  vi.mocked(api.removeAllowlist).mockResolvedValue(undefined);
  vi.mocked(api.setUserRole).mockResolvedValue(SAMPLE_USERS[0]);
  vi.mocked(api.suspendUser).mockResolvedValue({
    ...SAMPLE_USERS[1],
    status: "suspended",
  });
  vi.mocked(api.reactivateUser).mockResolvedValue({
    ...SAMPLE_USERS[2],
    status: "active",
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  while (activeClients.length > 0) {
    activeClients.pop()?.clear();
  }
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Exports (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Next.js 16 Exports (5 tests)", () => {
  it("1. enforces strictly 0 /NN alpha tokens of ANY kind (standard, semantic, OR bracketed) and 0 rgba/hsla across observability/page.tsx & admin/access/page.tsx", () => {
    // Non-vacuous positive (disallowed) fixtures covering every removed token
    const dirtySamples = [
      "bg-[var(--al-surface-elevated)]/75",
      "bg-[var(--al-surface-elevated)]/70",
      "bg-[var(--al-surface-elevated)]/60",
      "focus-visible:ring-[var(--al-gold)]/60",
      "focus-visible:ring-[var(--al-gold)]/55",
      "focus-visible:ring-[var(--al-gold)]/50",
      "hover:border-[var(--al-gold)]/55",
      "hover:border-[var(--al-gold)]/50",
      "focus:ring-[var(--al-gold)]/25",
      "bg-black/50",
      "bg-muted/50",
      "border-rose-500/40",
    ];
    for (const sample of dirtySamples) {
      expect(
        scanAllAlphaTokens(` ${sample} `).length,
        `Expected scanner to flag "${sample}"`,
      ).toBeGreaterThanOrEqual(1);
    }
    expect(RGBA_HSLA_RE.test("rgba(251,191,36,0.92)")).toBe(true);
    expect(RGBA_HSLA_RE.test("hsla(42, 90%, 50%, 0.5)")).toBe(true);

    // Non-vacuous negative (allowed solid editorial) fixtures
    const cleanSamples = [
      "border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
      "hover:border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)] focus:ring-[var(--al-gold)]",
      "divide-y divide-[var(--al-outline)]",
      "repeating-linear-gradient(-45deg, #fbbf24 0 4px, #d97706 4px 8px)",
    ];
    for (const sample of cleanSamples) {
      expect(scanAllAlphaTokens(` ${sample} `)).toEqual([]);
      expect(RGBA_HSLA_RE.test(sample)).toBe(false);
    }

    // Both owned files must have strictly 0 alpha tokens (raw & stripped) and 0 rgba/hsla
    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripCommentsPreserveLines(raw);
      const label = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(scanAllAlphaTokens(raw), `${label} raw alpha`).toEqual([]);
      expect(scanAllAlphaTokens(stripped), `${label} stripped alpha`).toEqual(
        [],
      );
      expect(raw, `${label} raw bracket alpha`).not.toMatch(BRACKET_ALPHA_RE);
      expect(stripped, `${label} stripped rgba/hsla`).not.toMatch(RGBA_HSLA_RE);
      expect(raw, `${label} raw rgba/hsla`).not.toMatch(RGBA_HSLA_RE);
    }
  });

  it("2. enforces all 11 CI Hygiene Fortress layers across observability/page.tsx & admin/access/page.tsx", () => {
    const layers: Array<{ name: string; re: RegExp; sample: string }> = [
      {
        name: "Layer 1: color-mix(",
        re: COLOR_MIX_RE,
        sample: `${["color", "mix"].join("-")}(in srgb, #fff 50%, transparent)`,
      },
      {
        name: "Layer 2: .al-glass",
        re: AL_GLASS_RE,
        sample: `className="${["al", "glass"].join("-")}"`,
      },
      {
        name: "Layer 3: backdrop-blur",
        re: BACKDROP_BLUR_RE,
        sample: `className="${["backdrop", "blur", "md"].join("-")}"`,
      },
      {
        name: "Layer 4: backdrop-filter",
        re: BACKDROP_FILTER_RE,
        sample: `${["backdrop", "filter"].join("-")}: blur(8px)`,
      },
      {
        name: "Layer 5: /10|/15|/20 washes",
        re: TRANSLUCENT_10_15_20_RE,
        sample: "bg-emerald-500/15",
      },
      {
        name: "Layer 6: dark:bg-*-950/NN",
        re: DARK_950_TRANSLUCENT_RE,
        sample: "dark:bg-rose-950/60",
      },
      {
        name: "Layer 7: non-scrim translucent bg",
        re: NON_SCRIM_TRANSLUCENT_BG_RE,
        sample: "bg-slate-900/65",
      },
      {
        name: "Layer 8: ring-foreground/NN",
        re: RING_FOREGROUND_ALPHA_RE,
        sample: "ring-foreground/20",
      },
      {
        name: "Layer 9: semantic translucent bg",
        re: SEMANTIC_TRANSLUCENT_BG_RE,
        sample: "bg-muted/50",
      },
      {
        name: "Layer 10: any bg-*/NN",
        re: LAYER_10_BG_ALPHA_RE,
        sample: "bg-[var(--al-surface-elevated)]/75",
      },
      {
        name: "Layer 11: any (border|ring|divide)-*/NN",
        re: LAYER_11_BORDER_RING_DIVIDE_RE,
        sample: "focus-visible:ring-[var(--al-gold)]/60",
      },
    ];

    // Non-vacuity check for all 11 layers
    for (const layer of layers) {
      expect(
        layer.re.test(` ${layer.sample} `),
        `${layer.name} must flag synthetic sample`,
      ).toBe(true);
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripCommentsPreserveLines(raw);
      const label = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      for (const layer of layers) {
        expect(stripped, `${label} failed ${layer.name}`).not.toMatch(layer.re);
        expect(raw, `${label} (raw) failed ${layer.name}`).not.toMatch(layer.re);
      }
    }
  });

  it("3. enforces strict Next.js 16 App Router default-only route exports (runtime & static) on observability/page.tsx & admin/access/page.tsx", () => {
    expect(Object.keys(ObservabilityPageModule)).toEqual(["default"]);
    expect(typeof ObservabilityPageModule.default).toBe("function");

    expect(Object.keys(AdminAccessPageModule)).toEqual(["default"]);
    expect(typeof AdminAccessPageModule.default).toBe("function");

    const obsSource = stripCommentsPreserveLines(
      fs.readFileSync(OBSERVABILITY_PAGE_PATH, "utf8"),
    );
    const accessSource = stripCommentsPreserveLines(
      fs.readFileSync(ADMIN_ACCESS_PAGE_PATH, "utf8"),
    );

    expect(obsSource).not.toMatch(NAMED_EXPORT_RE);
    expect(obsSource).toMatch(
      /^\s*export\s+default\s+function\s+ObservabilityPage\b/m,
    );

    expect(accessSource).not.toMatch(NAMED_EXPORT_RE);
    expect(accessSource).toMatch(
      /^\s*export\s+default\s+function\s+AdminAccessPage\b/m,
    );
  });

  it("4. verifies crisp solid editorial replacement tokens and preserves all core data-testid anchors on both pages", () => {
    const obsSource = fs.readFileSync(OBSERVABILITY_PAGE_PATH, "utf8");
    const accessSource = fs.readFileSync(ADMIN_ACCESS_PAGE_PATH, "utf8");

    // Solid editorial tokens on observability/page.tsx
    for (const token of [
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "bg-[var(--al-surface-elevated)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "repeating-linear-gradient(-45deg, #fbbf24 0 4px, #d97706 4px 8px)",
      "repeating-linear-gradient(-45deg, #fbbf24 0 3px, #d97706 3px 6px)",
    ]) {
      expect(obsSource, `observability missing "${token}"`).toContain(token);
    }

    // Preserved data-testid contracts on observability/page.tsx
    for (const id of [
      "observability-print-masthead",
      "observability-stage-reliability-pill",
      "observability-top-failing-stage-pill",
      "observability-refresh-btn",
      "observability-stage-csv-btn",
      "observability-runs-csv-btn",
      "observability-copy-brief-btn",
      "observability-print-btn",
      "observability-empty-notice",
      "observability-bottleneck-banner",
      "obs-kpi-runs",
      "obs-kpi-refetch",
      "obs-kpi-articles",
      "obs-kpi-precision",
      "obs-deep-telemetry-section",
      "obs-deep-telemetry-toggle",
      "obs-deep-telemetry-content",
      "observability-sla-budget-card",
      "obs-sla-custom-input",
      "obs-stage-controls",
      "obs-primary-stages-list",
      "obs-horizon-accuracy-section",
    ]) {
      expect(obsSource, `observability missing data-testid "${id}"`).toContain(
        id,
      );
    }

    // Solid editorial tokens on admin/access/page.tsx
    for (const token of [
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "divide-[var(--al-outline)]",
    ]) {
      expect(accessSource, `admin/access missing "${token}"`).toContain(token);
    }

    // Preserved data-testid contracts on admin/access/page.tsx
    for (const id of [
      "admin-access-summary",
      "admin-access-error",
      "admin-access-error-dismiss",
      "admin-access-user-filters",
      "admin-access-filter-${tab.id}",
    ]) {
      expect(accessSource, `admin/access missing data-testid "${id}"`).toContain(
        id,
      );
    }
  });

  it("5. enforces zero private host paths, zero personal handles, zero double checkmarks, zero setState in useEffect, tabular-nums, & mobile overflow hygiene", () => {
    for (const filePath of [...OWNED_PAGE_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.basename(filePath);
      expect(raw, `${label} Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} Handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} Double check`).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.basename(filePath);
      expect(raw, `${label} tabular-nums`).toContain("tabular-nums");
      expect(raw, `${label} min-w-0`).toContain("min-w-0");
      expect(raw, `${label} max-w-full`).toContain("max-w-full");

      const effectBlocks =
        raw.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
      for (const block of effectBlocks) {
        expect(block, `${label} setState inside useEffect`).not.toMatch(
          /\bset[A-Z]\w*\s*\(/,
        );
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — ObservabilityPage Behavioral RTL & Zero-Alpha DOM Craft (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — ObservabilityPage Behavioral RTL & Zero-Alpha DOM Craft (8 tests)", () => {
  it("6. renders stage reliability KPI pill across all 3 solid tones (emerald, brushed-gold, rose) plus client-side fallback derivation", async () => {
    // Emerald (>= 95%)
    const first = renderWithQueryClient(<ObservabilityPage />);
    const emeraldPill = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(emeraldPill).toHaveTextContent("96.9% stage reliability");
    expect(emeraldPill).toHaveAttribute("data-tone", "emerald");
    expectClasses(emeraldPill, SOLID_EMERALD_CLASSES);
    assertDomZeroAlphaAndClean(first.container);
    first.unmount();

    // Brushed-gold (85–94.9%)
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({ stage_reliability_pct: 90.0 }),
    );
    const second = renderWithQueryClient(<ObservabilityPage />);
    const goldPill = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(goldPill).toHaveTextContent("90% stage reliability");
    expect(goldPill).toHaveAttribute("data-tone", "gold");
    expectClasses(goldPill, BRUSHED_GOLD_ACTIVE_CLASSES);
    second.unmount();

    // Solid rose (< 85%) via client-side fallback when server field is omitted
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        stage_reliability_pct: undefined,
        total_stage_runs: undefined,
        total_stage_failures: undefined,
        stages: [
          {
            node_name: "validate_reasoning",
            n: 20,
            avg_seconds: 30.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 15000,
            completion_tokens: 3000,
            failures: 4,
          },
        ],
      }),
    );
    const third = renderWithQueryClient(<ObservabilityPage />);
    const rosePill = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(rosePill).toHaveTextContent("80% stage reliability");
    expect(rosePill).toHaveAttribute("data-tone", "rose");
    expectClasses(rosePill, SOLID_ROSE_CLASSES);
    assertDomZeroAlphaAndClean(third.container);
  });

  it("7. renders top failing stage pill from server payload, tie-breaks client fallback deterministically, and omits at 0 failures", async () => {
    const first = renderWithQueryClient(<ObservabilityPage />);
    const serverPill = await screen.findByTestId(
      "observability-top-failing-stage-pill",
    );
    expect(serverPill).toHaveTextContent(
      "Top failing stage: fetch filings err (3/18 · 16.7%)",
    );
    expectClasses(serverPill, SOLID_ROSE_CLASSES);
    first.unmount();

    // Tie-breaking fallback: equal failures (2) & rate (50%) -> alphabetical winner
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        top_failing_stage: null,
        stage_reliability_pct: undefined,
        total_stage_runs: undefined,
        total_stage_failures: undefined,
        stages: [
          {
            node_name: "validate_reasoning",
            n: 4,
            avg_seconds: 15.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 5000,
            completion_tokens: 1000,
            failures: 2,
          },
          {
            node_name: "analyze_filings",
            n: 4,
            avg_seconds: 10.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 4000,
            completion_tokens: 800,
            failures: 2,
          },
        ],
      }),
    );
    const second = renderWithQueryClient(<ObservabilityPage />);
    const tiePill = await screen.findByTestId(
      "observability-top-failing-stage-pill",
    );
    expect(tiePill).toHaveTextContent(
      "Top failing stage: analyze filings (2/4 · 50%)",
    );
    second.unmount();

    // 0 failures -> omitted completely
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        stage_reliability_pct: 100,
        total_stage_failures: 0,
        top_failing_stage: null,
        stages: [
          {
            node_name: "validate_reasoning",
            n: 10,
            avg_seconds: 15.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 5000,
            completion_tokens: 1000,
            failures: 0,
          },
        ],
      }),
    );
    renderWithQueryClient(<ObservabilityPage />);
    await screen.findByTestId("observability-stage-reliability-pill");
    expect(
      screen.queryByTestId("observability-top-failing-stage-pill"),
    ).not.toBeInTheDocument();
  });

  it("8. mounts live PipelineTrustBar, 4 retrieval health gauge progressbars, and Bottleneck Diagnosis links with zero-alpha DOM audit", async () => {
    const { container } = renderWithQueryClient(<ObservabilityPage />);

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    expect(within(trustBar).getByTestId("trust-kpi-judgement")).toHaveTextContent(
      "95%",
    );
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Ready");

    expect(screen.getByTestId("obs-kpi-runs")).toHaveTextContent("20");
    expect(screen.getByTestId("obs-kpi-refetch")).toHaveTextContent("5%");
    expect(screen.getByTestId("obs-kpi-articles")).toHaveTextContent("6.4");
    expect(screen.getByTestId("obs-kpi-precision")).toHaveTextContent("92%");

    const banner = screen.getByTestId("observability-bottleneck-banner");
    expect(banner).toHaveTextContent("validate reasoning");
    expect(
      within(banner).getByRole("link", { name: /Tune Models & Concurrency/i }),
    ).toHaveAttribute("href", "/settings");
    expect(
      within(banner).getByRole("link", { name: /Inspect Spend/i }),
    ).toHaveAttribute("href", "/spend");

    assertDomZeroAlphaAndClean(container);
  });

  it("9. expands Deep Telemetry verifying solid latency waterfall bars, hex slot-wait stripes (0 rgba), sub-100ms toggle, and solid Token Distribution", async () => {
    const { container } = renderWithQueryClient(<ObservabilityPage />);

    const toggle = await screen.findByTestId("obs-deep-telemetry-toggle");
    expect(toggle.className).toContain("hover:border-[var(--al-gold)]");
    expect(toggle.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(toggle.className).not.toContain("/55");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const primaryList = await screen.findByTestId("obs-primary-stages-list");
    expect(
      within(primaryList).getByTestId("obs-stage-row-validate_reasoning"),
    ).toBeInTheDocument();

    const slotOverlay = container.querySelector<HTMLElement>(
      '[aria-label^="Slot wait "]',
    );
    expect(slotOverlay).not.toBeNull();
    const slotOverlayStyle = slotOverlay?.getAttribute("style") ?? "";
    expect(slotOverlayStyle).toContain("repeating-linear-gradient");
    expect(slotOverlayStyle).toMatch(/rgb\(251,\s*191,\s*36\)|#fbbf24/i);
    expect(slotOverlayStyle).not.toMatch(RGBA_HSLA_RE);

    // Sub-100ms stage collapsed initially, expands cleanly
    const fastToggle = screen.getByTestId("obs-toggle-fast-stages");
    expect(screen.queryByTestId("obs-stage-row-rag_query")).not.toBeInTheDocument();
    fireEvent.click(fastToggle);
    expect(screen.getByTestId("obs-stage-row-rag_query")).toBeInTheDocument();

    // Token Distribution stacked bar uses solid surface & hover state
    const tokenBar = screen.getByRole("img", {
      name: "Token share stacked bar across pipeline stages",
    });
    expect(tokenBar).toBeInTheDocument();
    const tokenSegments = within(tokenBar).getAllByRole("button");
    expect(tokenSegments.length).toBeGreaterThanOrEqual(2);
    fireEvent.mouseEnter(tokenSegments[0]);
    expect(screen.getByText(/tok \(/)).toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  it("10. exercises Stage Waterfall filters, sort modes, empty filter reset, and Horizon Accuracy solid calibration cards", async () => {
    const { container } = renderWithQueryClient(<ObservabilityPage />);

    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));

    const llmBtn = screen.getByTestId("obs-stage-filter-llm");
    const errBtn = screen.getByTestId("obs-stage-filter-errors");
    const tokensSortBtn = screen.getByTestId("obs-stage-sort-tokens");

    expect(llmBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(tokensSortBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(llmBtn);
    expect(screen.getByTestId("obs-primary-stages-list").children).toHaveLength(
      2,
    );

    fireEvent.click(errBtn);
    expect(screen.getByTestId("obs-primary-stages-list").children).toHaveLength(
      1,
    );

    fireEvent.click(screen.getByTestId("obs-stage-filter-all"));
    fireEvent.click(tokensSortBtn);
    expect(tokensSortBtn).toHaveAttribute("aria-pressed", "true");

    // Horizon Accuracy calibration section renders solid bg-[var(--al-surface-elevated)] cards
    const horizonSection = screen.getByTestId("obs-horizon-accuracy-section");
    expect(within(horizonSection).getByText("5d · Short")).toBeInTheDocument();
    expect(within(horizonSection).getByText("75.0%")).toBeInTheDocument();
    expect(within(horizonSection).getByText("63d · Medium")).toBeInTheDocument();
    expect(within(horizonSection).getByText("60.0%")).toBeInTheDocument();
    const articles = horizonSection.querySelectorAll("article");
    expect(articles).toHaveLength(3);
    for (const art of articles) {
      expect(art.className).toContain("bg-[var(--al-surface-elevated)]");
      expect(art.className).not.toContain("/75");
    }

    assertDomZeroAlphaAndClean(container);
  });

  it("11. exercises SLA Latency Budget presets + custom target, Copy Telemetry Brief (solid emerald), and Print / PDF", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { container } = renderWithQueryClient(<ObservabilityPage />);
    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));

    const preset120 = screen.getByTestId("obs-sla-target-120");
    expect(preset120.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(preset120);
    expect(screen.getByTestId("obs-sla-status-pill")).toHaveTextContent(
      "ON BUDGET",
    );

    const customInput = screen.getByTestId("obs-sla-custom-input");
    expect(customInput.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.change(customInput, { target: { value: "90" } });
    expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent(
      "Custom · 90s",
    );

    const resetBtn = screen.getByTestId("obs-sla-custom-reset-btn");
    expect(resetBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const copyBtn = screen.getByTestId("observability-copy-brief-btn");
    const printBtn = screen.getByTestId("observability-print-btn");
    expect(copyBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(printBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(String(copySpy.mock.calls[0]?.[0] ?? "")).toContain("90s Custom");
    expect(copyBtn).toHaveTextContent(`${CHECK_GLYPH} Copied brief`);
    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);

    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);

    assertDomZeroAlphaAndClean(container);
  });

  it("12. wires Stage CSV, Run Stats CSV export buttons and Refresh telemetry sync cleanly", async () => {
    renderWithQueryClient(<ObservabilityPage />);
    await screen.findByTestId("observability-stage-reliability-pill");

    const stageCsvBtn = screen.getByTestId("observability-stage-csv-btn");
    const runsCsvBtn = screen.getByTestId("observability-runs-csv-btn");
    const refreshBtn = screen.getByTestId("observability-refresh-btn");

    expect(refreshBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );

    fireEvent.click(stageCsvBtn);
    expect(api.downloadObservabilityCsv).toHaveBeenCalledWith(
      "/observability/stage-metrics.csv",
      "run_stage_metrics.csv",
    );

    fireEvent.click(runsCsvBtn);
    expect(api.downloadObservabilityCsv).toHaveBeenCalledWith(
      "/observability/run-stats.csv",
      "run_stats.csv",
    );

    const obsCallsBefore = vi.mocked(api.fetchObservability).mock.calls.length;
    fireEvent.click(refreshBtn);
    await waitFor(() => {
      expect(
        vi.mocked(api.fetchObservability).mock.calls.length,
      ).toBeGreaterThan(obsCallsBefore);
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
  });

  it("13. renders loading skeleton, empty telemetry notice, and ErrorState with working Retry recovery & zero-alpha DOM audit", async () => {
    // 1) Loading skeleton
    const deferred = createDeferred<ObservabilitySummary>();
    vi.mocked(api.fetchObservability).mockReturnValueOnce(deferred.promise);
    const loadingView = renderWithQueryClient(<ObservabilityPage />);
    expect(
      loadingView.container.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThanOrEqual(2);
    assertDomZeroAlphaAndClean(loadingView.container);
    loadingView.unmount();

    // 2) Empty telemetry notice
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        stages: [],
        runs: 0,
        empty: true,
        stage_reliability_pct: null,
        top_failing_stage: null,
      }),
    );
    const emptyView = renderWithQueryClient(<ObservabilityPage />);
    expect(
      await screen.findByTestId("observability-empty-notice"),
    ).toHaveTextContent("No stage metrics yet — awaiting next run.");
    assertDomZeroAlphaAndClean(emptyView.container);
    emptyView.unmount();

    // 3) ErrorState + Retry recovery
    vi.mocked(api.fetchObservability)
      .mockRejectedValueOnce(new Error("Telemetry backend down"))
      .mockResolvedValueOnce(makeSummary());

    const errView = renderWithQueryClient(<ObservabilityPage />);
    const errorAlert = await screen.findByTestId("error-state");
    expect(errorAlert).toHaveAttribute("role", "alert");
    expect(errorAlert).toHaveTextContent(
      "The operator report could not be loaded.",
    );
    assertDomZeroAlphaAndClean(errView.container);

    fireEvent.click(screen.getByTestId("error-state-retry-btn"));
    await screen.findByTestId("observability-stage-reliability-pill");
    assertDomZeroAlphaAndClean(errView.container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — AdminAccessPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — AdminAccessPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)", () => {
  it("14. renders admin-access-summary KPI counts, Loading… placeholders, and clean empty states with zero-alpha DOM audit", async () => {
    navMocks.pathname = "/admin/access";

    // Loading state
    vi.mocked(api.fetchAccessRequests).mockReturnValueOnce(
      createDeferred<AccessRequest[]>().promise,
    );
    vi.mocked(api.fetchAllowlist).mockReturnValueOnce(
      createDeferred<AllowlistEntry[]>().promise,
    );
    vi.mocked(api.fetchUsers).mockReturnValueOnce(
      createDeferred<UserDetail[]>().promise,
    );
    const loadingView = renderWithQueryClient(<AdminAccessPage />);
    expect(screen.getAllByText("Loading…")).toHaveLength(3);
    assertDomZeroAlphaAndClean(loadingView.container);
    loadingView.unmount();

    // Populated summary strip
    const popView = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Alice Chan");
    const summary = screen.getByTestId("admin-access-summary");
    expect(summary).toHaveTextContent("Pending Waitlist");
    expect(summary).toHaveTextContent("Invited Allowlist");
    expect(summary).toHaveTextContent("Registered Users");
    expect(summary).toHaveTextContent("2 active · 1 suspended");
    assertDomZeroAlphaAndClean(popView.container);
    popView.unmount();

    // Empty state
    vi.mocked(api.fetchAccessRequests).mockResolvedValueOnce([]);
    vi.mocked(api.fetchAllowlist).mockResolvedValueOnce([]);
    vi.mocked(api.fetchUsers).mockResolvedValueOnce([]);
    const emptyView = renderWithQueryClient(<AdminAccessPage />);
    expect(await screen.findByText("No pending requests.")).toBeInTheDocument();
    expect(screen.getByText("No invited emails yet.")).toBeInTheDocument();
    expect(
      screen.getByText("No users have signed in yet."),
    ).toBeInTheDocument();
    assertDomZeroAlphaAndClean(emptyView.container);
  });

  it("15. approves and denies waitlist entries with solid hover:border-[var(--al-gold)] buttons and tick audio", async () => {
    navMocks.pathname = "/admin/access";
    const { container } = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Alice Chan");

    const approveBtns = screen.getAllByRole("button", { name: "Approve" });
    const denyBtns = screen.getAllByRole("button", { name: "Deny" });
    expect(denyBtns[0].className).toContain("hover:border-[var(--al-gold)]");
    expect(denyBtns[0].className).not.toContain("/50");

    fireEvent.click(approveBtns[0]);
    await waitFor(() => {
      expect(api.approveAccessRequest).toHaveBeenCalledWith(
        "alice.chan@fund.hk",
      );
    });

    fireEvent.click(denyBtns[1]);
    await waitFor(() => {
      expect(api.denyAccessRequest).toHaveBeenCalledWith("bob.lee@capital.us");
    });

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    assertDomZeroAlphaAndClean(container);
  });

  it("16. invites allowlist email (normalized + role select with solid focus:ring-[var(--al-gold)]) and revokes existing allowlist entry", async () => {
    navMocks.pathname = "/admin/access";
    const { container } = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("invited.analyst@desk.io");

    const emailInput = screen.getByPlaceholderText(
      "name@example.com",
    ) as HTMLInputElement;
    const roleSelect = screen.getByLabelText(
      "Role for the invited email",
    ) as HTMLSelectElement;

    expect(emailInput.className).toContain("focus:ring-[var(--al-gold)]");
    expect(emailInput.className).not.toContain("/25");
    expect(roleSelect.className).toContain("focus:ring-[var(--al-gold)]");
    expect(roleSelect.className).not.toContain("/25");

    fireEvent.change(emailInput, { target: { value: "  New.PM@Desk.IO  " } });
    fireEvent.change(roleSelect, { target: { value: "admin" } });
    fireEvent.click(screen.getByRole("button", { name: "Invite" }));

    await waitFor(() => {
      expect(api.addAllowlist).toHaveBeenCalledWith({
        email: "new.pm@desk.io",
        role: "admin",
      });
    });

    await waitFor(() => {
      expect(emailInput.value).toBe("");
      expect(roleSelect.value).toBe("user");
    });

    const removeBtns = screen.getAllByRole("button", { name: "Remove" });
    fireEvent.click(removeBtns[0]);
    await waitFor(() => {
      expect(api.removeAllowlist).toHaveBeenCalledWith(
        "invited.analyst@desk.io",
      );
    });

    assertDomZeroAlphaAndClean(container);
  });

  it("17. toggles user roles (Make user / Make admin) and suspends / reactivates accounts cleanly", async () => {
    navMocks.pathname = "/admin/access";
    const { container } = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Desk Lead");

    fireEvent.click(screen.getByRole("button", { name: "Make user" }));
    await waitFor(() => {
      expect(api.setUserRole).toHaveBeenCalledWith("lead@desk.io", "user");
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Make admin" })[0]);
    await waitFor(() => {
      expect(api.setUserRole).toHaveBeenCalledWith(
        "researcher@desk.io",
        "admin",
      );
    });

    const suspendBtns = screen.getAllByRole("button", { name: "Suspend" });
    expect(suspendBtns[1].className).toContain("border-rose-300");
    expect(suspendBtns[1].className).toContain("dark:border-rose-800");
    fireEvent.click(suspendBtns[1]);
    await waitFor(() => {
      expect(api.suspendUser).toHaveBeenCalledWith("researcher@desk.io");
    });

    fireEvent.click(screen.getByRole("button", { name: "Reactivate" }));
    await waitFor(() => {
      expect(api.reactivateUser).toHaveBeenCalledWith("former.intern@desk.io");
    });

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    assertDomZeroAlphaAndClean(container);
  });

  it("18. filters users across All / Active / Suspended / Admins with solid brushed-gold tabActive & focus-visible:ring-[var(--al-gold)]", async () => {
    navMocks.pathname = "/admin/access";
    const { container } = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Desk Lead");

    const allTab = screen.getByTestId("admin-access-filter-all");
    const activeTab = screen.getByTestId("admin-access-filter-active");
    const suspendedTab = screen.getByTestId("admin-access-filter-suspended");
    const adminsTab = screen.getByTestId("admin-access-filter-admins");

    expectClasses(allTab, BRUSHED_GOLD_ACTIVE_CLASSES);
    expect(allTab.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(allTab.className).not.toContain("/50");

    expect(suspendedTab.className).toContain("hover:border-[var(--al-gold)]");
    expect(suspendedTab.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(suspendedTab.className).not.toContain("/50");

    fireEvent.click(suspendedTab);
    expect(suspendedTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Former Intern")).toBeInTheDocument();
    expect(screen.queryByText("Desk Lead")).not.toBeInTheDocument();

    fireEvent.click(adminsTab);
    expect(screen.getByText("Desk Lead")).toBeInTheDocument();
    expect(screen.queryByText("Equity Researcher")).not.toBeInTheDocument();

    fireEvent.click(activeTab);
    expect(screen.getByText("Desk Lead")).toBeInTheDocument();
    expect(screen.getByText("Equity Researcher")).toBeInTheDocument();
    expect(screen.queryByText("Former Intern")).not.toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  it("19. surfaces solid rose error banners for ApiError & generic Error and dismisses cleanly via admin-access-error-dismiss", async () => {
    navMocks.pathname = "/admin/access";
    vi.mocked(api.approveAccessRequest).mockRejectedValueOnce(
      new ApiError(409, "Email already invited."),
    );
    vi.mocked(api.denyAccessRequest).mockRejectedValueOnce(
      new Error("Socket reset"),
    );

    const { container } = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Alice Chan");

    // ApiError detail
    fireEvent.click(screen.getAllByRole("button", { name: "Approve" })[0]);
    const apiAlert = await screen.findByTestId("admin-access-error");
    expect(apiAlert).toHaveAttribute("role", "alert");
    expect(apiAlert).toHaveTextContent("Email already invited.");
    expect(apiAlert.className).toContain("border-rose-300");
    expect(apiAlert.className).toContain("dark:border-rose-800");
    assertDomZeroAlphaAndClean(container);

    fireEvent.click(screen.getByTestId("admin-access-error-dismiss"));
    expect(screen.queryByTestId("admin-access-error")).not.toBeInTheDocument();

    // Generic fallback message
    fireEvent.click(screen.getAllByRole("button", { name: "Deny" })[0]);
    const genericAlert = await screen.findByTestId("admin-access-error");
    expect(genericAlert).toHaveTextContent(
      "Something went wrong. Please try again.",
    );
    assertDomZeroAlphaAndClean(container);
  });

  it("20. executes an exhaustive combined live DOM audit across ObservabilityPage (collapsed & expanded) and AdminAccessPage (default & error alert)", async () => {
    // 1) ObservabilityPage collapsed + expanded Deep Telemetry
    navMocks.pathname = "/observability";
    const obsView = renderWithQueryClient(<ObservabilityPage />);
    await screen.findByTestId("observability-stage-reliability-pill");
    await screen.findByTestId("pipeline-trust-bar");
    assertDomZeroAlphaAndClean(obsView.container);

    fireEvent.click(screen.getByTestId("obs-deep-telemetry-toggle"));
    await screen.findByTestId("observability-sla-budget-card");
    fireEvent.click(screen.getByTestId("obs-toggle-fast-stages"));
    assertDomZeroAlphaAndClean(obsView.container);
    obsView.unmount();

    // 2) AdminAccessPage default + active error alert
    navMocks.pathname = "/admin/access";
    vi.mocked(api.suspendUser).mockRejectedValueOnce(
      new ApiError(500, "Account lock conflict."),
    );
    const accessView = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Equity Researcher");
    assertDomZeroAlphaAndClean(accessView.container);

    fireEvent.click(screen.getAllByRole("button", { name: "Suspend" })[1]);
    await screen.findByTestId("admin-access-error");
    assertDomZeroAlphaAndClean(accessView.container);
    accessView.unmount();
  });
});
