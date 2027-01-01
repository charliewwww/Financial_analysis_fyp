/**
 * Cycle 210 — Track 210B (`264th` Vitest Suite, EXACTLY 20 focused tests):
 * Solid Dark Mode Semantic Surface Sweep across Portfolio Co-Pilot, AppNav & Docks:
 * - Permanent Portfolio-wide Solid Dark Guards (4 tests): scans EVERY
 *   `frontend/src/components/Portfolio*.tsx` file (all Portfolio Co-Pilot components)
 *   enforcing 0 `dark:bg-(emerald|rose|red|amber|green)-950/*`, 0 translucent
 *   `/10`/`/15`/`/20` surfaces, 0 `.al-glass`, and 0 `backdrop-blur`, plus solid
 *   dark hex verification & private-path / duplicate-checkmark hygiene.
 * - Navigation & Docks Static Source Guards (3 tests): scans `AppNav.tsx`,
 *   `RunProgressDock.tsx`, and `overnight/OvernightDock.tsx` enforcing 0
 *   `dark:bg-(emerald|rose|red|amber|green)-950/*`, 0 `.al-glass`, 0 `backdrop-blur`,
 *   solid dark hex tokens (`#0d241b`, `#241d0c`, `#2a1219`), and hygiene.
 * - `AppNav` Behavioral RTL Tests (3 tests): Tools dropdown Engine Ready (`dark:bg-[#0d241b]`),
 *   Engine Offline (`dark:bg-[#2a1219]`), and neutral loading state (`dark:bg-[#1e293b]`)
 *   with zero glass/blur and zero nested interactive controls.
 * - `RunProgressDock` Behavioral RTL Tests (4 tests): classified failure banner
 *   (`dark:bg-[#2a1219]`), retry success (`dark:bg-[#0d241b]`), retry error alert
 *   (`dark:bg-[#2a1219]`), and Copy Summary copied button (`dark:bg-[#0d241b]`).
 * - `OvernightDock` Behavioral RTL Tests (2 tests): warning banner (`dark:bg-[#241d0c]`)
 *   and Copy Summary copied button (`dark:bg-[#0d241b]`).
 * - `PortfolioPaydayDcaCard` & `PortfolioRebalanceCard` Behavioral RTL Tests (4 tests):
 *   non-tech sector pills (`1299.HK`, `LLY`) using `dark:bg-[#0d241b]`, tech cluster pills
 *   (`NVDA`, `0700.HK`) using `dark:bg-[#161e2e]`, and `Order Copied` button on HKEX
 *   (`0700.HK`) & US (`NVDA`) using solid `dark:bg-[#0d241b]`.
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

import { AppNav } from "@/components/AppNav";
import {
  PortfolioPaydayDcaCard,
  type PaydayDcaHoldingInput,
} from "@/components/PortfolioPaydayDcaCard";
import {
  PortfolioRebalanceCard,
  REBALANCE_COPY_FEEDBACK_MS,
  type RebalanceHoldingInput,
} from "@/components/PortfolioRebalanceCard";
import { RunProgressDock } from "@/components/RunProgressDock";
import type { OvernightStatus } from "@/components/overnight/OvernightContext";
import { OvernightDock } from "@/components/overnight/OvernightDock";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  PipelineHealthResponse,
  RunStatus,
  RunSummary,
} from "@/types/api";

let mockedPathname = "/portfolio";

const { mockUseOvernight } = vi.hoisted(() => ({
  mockUseOvernight: vi.fn(() => ({
    status: {
      running: false,
      mode: null,
      label: null,
      tickers: [],
      currentTicker: null,
      currentIndex: 0,
      cycle: 0,
      completedRuns: 0,
      failedRuns: 0,
      startedAt: null,
      lastError: null,
    } as OvernightStatus,
    start: vi.fn(),
    stop: vi.fn(),
  })),
}));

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

vi.mock("@/components/overnight/OvernightContext", () => ({
  useOvernight: () => mockUseOvernight(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchMarketQuotes: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    fetchRuns: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tear-sheet")>();
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const APP_NAV_PATH = path.join(COMPONENTS_ROOT, "AppNav.tsx");
const RUN_DOCK_PATH = path.join(COMPONENTS_ROOT, "RunProgressDock.tsx");
const OVERNIGHT_DOCK_PATH = path.join(
  COMPONENTS_ROOT,
  "overnight",
  "OvernightDock.tsx",
);
const PAYDAY_CARD_PATH = path.join(COMPONENTS_ROOT, "PortfolioPaydayDcaCard.tsx");
const REBALANCE_CARD_PATH = path.join(
  COMPONENTS_ROOT,
  "PortfolioRebalanceCard.tsx",
);

const NAV_AND_DOCK_PATHS = [
  APP_NAV_PATH,
  RUN_DOCK_PATH,
  OVERNIGHT_DOCK_PATH,
] as const;

const TRANSLUCENT_DARK_950_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;
const TRANSLUCENT_LOW_OPACITY_RE = /\/(?:10|15|20)\b/;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

function listAllPortfolioComponentFiles(): string[] {
  return fs
    .readdirSync(COMPONENTS_ROOT)
    .filter((name) => /^Portfolio.*\.tsx$/.test(name))
    .sort()
    .map((name) => path.join(COMPONENTS_ROOT, name));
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
  const violations: string[] = [];
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const stripped = stripTsxCommentsPreserveLines(raw);
    const lines = stripped.split(/\r?\n/);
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

function assertDomZeroGlassBlurAndNoNestedInteractive(root: HTMLElement): void {
  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
  }
  const interactiveSelector = "a, button, input, select, textarea";
  const interactiveNodes = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactiveNodes) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 38,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

function makeRun(
  runId: string,
  ticker: string,
  status: RunStatus,
  error: string | null = null,
): RunSummary {
  const nowIso = new Date().toISOString();
  const isActive = status === "pending" || status === "running";
  return {
    run_id: runId,
    ticker,
    sector_id: ticker.endsWith(".HK") ? "china_internet" : "ai_semiconductors",
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    status,
    current_node: status === "running" ? "analyze" : "publish",
    error,
    created_at: nowIso,
    started_at: nowIso,
    finished_at: isActive ? null : nowIso,
    signal_card_id: status === "completed" ? 210 : null,
  };
}

function makeOvernightStatus(
  overrides: Partial<OvernightStatus> = {},
): OvernightStatus {
  return {
    running: false,
    mode: null,
    label: null,
    tickers: [],
    currentTicker: null,
    currentIndex: 0,
    cycle: 0,
    completedRuns: 0,
    failedRuns: 0,
    startedAt: null,
    lastError: null,
    ...overrides,
  };
}

const PAYDAY_SAMPLE_HOLDINGS: PaydayDcaHoldingInput[] = [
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
    ticker: "1299.HK",
    shares: 400,
    spotPrice: 70,
    currency: "HKD",
    boardLot: 200,
    signal: "BULLISH",
    conviction: 4,
  },
  {
    ticker: "NVDA",
    shares: 15,
    spotPrice: 150,
    currency: "USD",
    signal: "BULLISH",
    conviction: 5,
  },
  {
    ticker: "LLY",
    shares: 5,
    spotPrice: 820,
    currency: "USD",
    signal: "BULLISH",
    conviction: 4,
  },
];

const HKEX_REBALANCE_HOLDING: RebalanceHoldingInput = {
  id: "h-0700",
  ticker: "0700.HK",
  shares: 200,
  avgCost: 350,
  spotPrice: 392.4,
  currency: "HKD",
  market: "HKEX",
  boardLot: 100,
};

const US_REBALANCE_HOLDING: RebalanceHoldingInput = {
  id: "h-nvda",
  ticker: "NVDA",
  shares: 80,
  avgCost: 110,
  spotPrice: 145,
  currency: "USD",
  market: "US",
  boardLot: null,
};

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  mockedPathname = "/portfolio";
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  resetPersonalRiskProfile();

  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1_766_500_000,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 48,
  });
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 2,
    skipped_count: 0,
    runs: [
      {
        run_id: "retry-210-1",
        ticker: "NVDA",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
      {
        run_id: "retry-210-2",
        ticker: "0700.HK",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
    ],
  });
  mockUseOvernight.mockReturnValue({
    status: makeOvernightStatus(),
    start: vi.fn(),
    stop: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  resetPersonalRiskProfile();
});

// ── 1. Permanent Portfolio-Wide Solid Dark Guards (4 tests) ──────────────────

describe("Permanent Portfolio-wide solid dark hygiene guards", () => {
  it("1. scans EVERY Portfolio*.tsx component and enforces 0 dark:bg-(emerald|rose|red|amber|green)-950/* surfaces", () => {
    const portfolioFiles = listAllPortfolioComponentFiles();
    expect(portfolioFiles.length).toBeGreaterThanOrEqual(10);
    expect(portfolioFiles).toContain(PAYDAY_CARD_PATH);
    expect(portfolioFiles).toContain(REBALANCE_CARD_PATH);

    const violations = scanFilesForPattern(
      portfolioFiles,
      TRANSLUCENT_DARK_950_RE,
    );
    expect(violations).toEqual([]);
  });

  it("2. scans EVERY Portfolio*.tsx component and enforces 0 translucent /10, /15, or /20 surfaces", () => {
    const portfolioFiles = listAllPortfolioComponentFiles();
    expect(portfolioFiles.length).toBeGreaterThanOrEqual(10);

    const violations = scanFilesForPattern(
      portfolioFiles,
      TRANSLUCENT_LOW_OPACITY_RE,
    );
    expect(violations).toEqual([]);
  });

  it("3. scans EVERY Portfolio*.tsx component and enforces 0 .al-glass and 0 backdrop-blur tokens", () => {
    const portfolioFiles = listAllPortfolioComponentFiles();
    expect(portfolioFiles.length).toBeGreaterThanOrEqual(10);

    const glassViolations = scanFilesForPattern(portfolioFiles, AL_GLASS_RE);
    const blurViolations = scanFilesForPattern(portfolioFiles, BACKDROP_BLUR_RE);
    expect(glassViolations).toEqual([]);
    expect(blurViolations).toEqual([]);
  });

  it("4. confirms PortfolioPaydayDcaCard.tsx and PortfolioRebalanceCard.tsx use solid dark:bg-[#0d241b] with clean hygiene", () => {
    for (const filePath of [PAYDAY_CARD_PATH, REBALANCE_CARD_PATH]) {
      const source = fs.readFileSync(filePath, "utf8");
      expect(source).toContain("dark:bg-[#0d241b]");
      expect(source).not.toMatch(TRANSLUCENT_DARK_950_RE);
      expect(source).not.toContain(FORBIDDEN_WIN_PATH);
      expect(source).not.toContain(FORBIDDEN_MAC_PATH);
      expect(source).not.toContain(FORBIDDEN_HOME_PATH);
      expect(source).not.toContain(FORBIDDEN_HANDLE);
      expect(source).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ── 2. Navigation & Docks Static Source Hygiene Guards (3 tests) ─────────────

describe("Navigation and docks static source hygiene guards", () => {
  it("5. enforces 0 dark:bg-(emerald|rose|red|amber|green)-950/* across AppNav, RunProgressDock, and OvernightDock", () => {
    const violations = scanFilesForPattern(
      NAV_AND_DOCK_PATHS,
      TRANSLUCENT_DARK_950_RE,
    );
    expect(violations).toEqual([]);
  });

  it("6. enforces 0 .al-glass and 0 backdrop-blur across AppNav, RunProgressDock, and OvernightDock", () => {
    const glassViolations = scanFilesForPattern(NAV_AND_DOCK_PATHS, AL_GLASS_RE);
    const blurViolations = scanFilesForPattern(
      NAV_AND_DOCK_PATHS,
      BACKDROP_BLUR_RE,
    );
    expect(glassViolations).toEqual([]);
    expect(blurViolations).toEqual([]);
  });

  it("7. confirms solid dark hex tokens (#0d241b, #241d0c, #2a1219) and zero private paths or duplicate checkmarks", () => {
    const appNavSrc = fs.readFileSync(APP_NAV_PATH, "utf8");
    const runDockSrc = fs.readFileSync(RUN_DOCK_PATH, "utf8");
    const overnightSrc = fs.readFileSync(OVERNIGHT_DOCK_PATH, "utf8");

    expect(appNavSrc).toContain("dark:bg-[#0d241b]");
    expect(appNavSrc).toContain("dark:bg-[#2a1219]");

    expect(runDockSrc).toContain("dark:bg-[#0d241b]");
    expect(runDockSrc).toContain("dark:bg-[#2a1219]");

    expect(overnightSrc).toContain("dark:bg-[#241d0c]");
    expect(overnightSrc).toContain("dark:bg-[#0d241b]");

    for (const src of [appNavSrc, runDockSrc, overnightSrc]) {
      expect(src).not.toContain(FORBIDDEN_WIN_PATH);
      expect(src).not.toContain(FORBIDDEN_MAC_PATH);
      expect(src).not.toContain(FORBIDDEN_HOME_PATH);
      expect(src).not.toContain(FORBIDDEN_HANDLE);
      expect(src).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ── 3. AppNav Tools Dropdown Engine Status Pills (3 tests) ───────────────────

describe("AppNav Tools dropdown solid dark engine status pills", () => {
  it("8. renders Engine Ready pill with solid bg-emerald-50 + dark:bg-[#0d241b] and zero dark:bg-emerald-950/*", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
    );

    const qc = createTestQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <AppNav />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const menu = screen.getByRole("menu", { name: /workspace tools/i });
    const statusPill = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );

    await waitFor(() => {
      expect(statusPill).toHaveAttribute("data-engine-state", "ready");
    });

    expect(statusPill).toHaveTextContent("Engine Ready");
    expect(statusPill.className).toContain("bg-emerald-50");
    expect(statusPill.className).toContain("text-emerald-800");
    expect(statusPill.className).toContain("dark:bg-[#0d241b]");
    expect(statusPill.className).toContain("dark:text-emerald-200");
    expect(statusPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("9. renders Engine Offline pill with solid bg-rose-50 + dark:bg-[#2a1219] and zero dark:bg-rose-950/*", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        provider: "ollama",
        model: "qwen3.5:9b",
        category: "engine_offline",
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    const qc = createTestQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <AppNav />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const menu = screen.getByRole("menu", { name: /workspace tools/i });
    const statusPill = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );

    await waitFor(() => {
      expect(statusPill).toHaveAttribute("data-engine-state", "offline");
    });

    expect(statusPill).toHaveTextContent("Engine Offline");
    expect(statusPill.className).toContain("bg-rose-50");
    expect(statusPill.className).toContain("text-rose-800");
    expect(statusPill.className).toContain("dark:bg-[#2a1219]");
    expect(statusPill.className).toContain("dark:text-rose-200");
    expect(statusPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("10. preserves neutral solid dark:bg-[#1e293b] loading state, zero glass/blur, and zero nested interactive controls", async () => {
    let resolveHealth: ((value: PipelineHealthResponse) => void) | null = null;
    vi.mocked(api.fetchPipelineHealth).mockImplementation(
      () =>
        new Promise<PipelineHealthResponse>((resolve) => {
          resolveHealth = resolve;
        }),
    );

    const qc = createTestQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <AppNav />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const menu = screen.getByRole("menu", { name: /workspace tools/i });
    const statusPill = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );

    expect(statusPill).toHaveAttribute("data-engine-state", "loading");
    expect(statusPill.className).toContain("bg-slate-50");
    expect(statusPill.className).toContain("dark:bg-[#1e293b]");
    expect(statusPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
    assertDomZeroGlassBlurAndNoNestedInteractive(menu);

    await act(async () => {
      resolveHealth?.(makeHealth({ ok: true }));
    });

    await waitFor(() => {
      expect(statusPill).toHaveAttribute("data-engine-state", "ready");
    });
    assertDomZeroGlassBlurAndNoNestedInteractive(menu);
  });
});

// ── 4. RunProgressDock Solid Dark Surfaces (4 tests) ─────────────────────────

describe("RunProgressDock solid dark failure, retry, and copy surfaces", () => {
  it("11. renders classified failure banner (run-dock-failure-hint) with solid bg-rose-50 + dark:bg-[#2a1219]", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun(
          "r-210-fail-hk",
          "0700.HK",
          "failed",
          "Connection refused to Ollama engine on 127.0.0.1:11434",
        ),
        makeRun(
          "r-210-fail-us",
          "NVDA",
          "failed",
          "Connection refused to Ollama engine on 127.0.0.1:11434",
        ),
      ],
      total: 2,
      page: 1,
      page_size: 48,
    });

    const qc = createTestQueryClient();
    const { container } = render(
      <QueryClientProvider client={qc}>
        <RunProgressDock />
      </QueryClientProvider>,
    );

    const failureBanner = await screen.findByTestId("run-dock-failure-hint");
    expect(failureBanner).toHaveAttribute(
      "data-failure-category",
      "engine_offline",
    );
    expect(failureBanner.className).toContain("bg-rose-50");
    expect(failureBanner.className).toContain("text-rose-800");
    expect(failureBanner.className).toContain("dark:bg-[#2a1219]");
    expect(failureBanner.className).toContain("dark:text-rose-200");
    expect(failureBanner.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
    assertDomZeroGlassBlurAndNoNestedInteractive(container);
  });

  it("12. renders retry success banner (dock-retry-feedback) with solid bg-emerald-50 + dark:bg-[#0d241b]", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun("r-210-retry-ok-1", "NVDA", "failed", "HTTP 429 rate limit exceeded"),
        makeRun("r-210-retry-ok-2", "0700.HK", "failed", "HTTP 429 rate limit exceeded"),
      ],
      total: 2,
      page: 1,
      page_size: 48,
    });

    const qc = createTestQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <RunProgressDock />
      </QueryClientProvider>,
    );

    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    fireEvent.click(retryBtn);

    const feedback = await screen.findByTestId("dock-retry-feedback");
    expect(feedback).toHaveTextContent("Retried 2 runs");
    expect(feedback.className).toContain("bg-emerald-50");
    expect(feedback.className).toContain("text-emerald-700");
    expect(feedback.className).toContain("dark:bg-[#0d241b]");
    expect(feedback.className).toContain("dark:text-emerald-300");
    expect(feedback.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("13. renders retry error alert (dock-retry-error) with solid bg-rose-50 + dark:bg-[#2a1219]", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun("r-210-retry-err", "NVDA", "failed", "Model timeout after 120s"),
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("Provider unavailable — check Model Settings"),
    );

    const qc = createTestQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <RunProgressDock />
      </QueryClientProvider>,
    );

    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    fireEvent.click(retryBtn);

    const errorAlert = await screen.findByTestId("dock-retry-error");
    expect(errorAlert).toHaveAttribute("role", "alert");
    expect(errorAlert).toHaveTextContent(
      "Provider unavailable — check Model Settings",
    );
    expect(errorAlert.className).toContain("bg-rose-50");
    expect(errorAlert.className).toContain("text-rose-800");
    expect(errorAlert.className).toContain("dark:bg-[#2a1219]");
    expect(errorAlert.className).toContain("dark:text-rose-200");
    expect(errorAlert.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("14. transitions run-dock-copy-summary-btn to solid bg-emerald-50 + dark:bg-[#0d241b] Copied state with 2s reset", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeRun("r-210-copy-done", "0700.HK", "completed", null)],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const qc = createTestQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <RunProgressDock />
      </QueryClientProvider>,
    );

    const expandBtn = await screen.findByTestId("run-dock-expand-btn");
    fireEvent.click(expandBtn);

    vi.useFakeTimers();
    const copyBtn = screen.getByTestId("run-dock-copy-summary-btn");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Summary");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-700");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:text-emerald-300");
    expect(copyBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Summary");
  });
});

// ── 5. OvernightDock Solid Dark Surfaces (2 tests) ───────────────────────────

describe("OvernightDock solid dark warning and copy surfaces", () => {
  it("15. renders overnight-dock-error warning banner with solid bg-amber-50 + dark:bg-[#241d0c] and zero dark:bg-amber-950/*", () => {
    mockUseOvernight.mockReturnValue({
      status: makeOvernightStatus({
        running: true,
        mode: "once",
        label: "HKEX & US Desk Sweep",
        tickers: ["0700.HK", "NVDA"],
        currentTicker: "NVDA",
        currentIndex: 1,
        cycle: 1,
        completedRuns: 1,
        failedRuns: 1,
        startedAt: Date.now() - 45_000,
        lastError: "NVDA timed out — retrying next cycle",
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    const { container } = render(<OvernightDock />);
    const warningBanner = screen.getByTestId("overnight-dock-error");

    expect(warningBanner).toHaveTextContent(
      "NVDA timed out — retrying next cycle",
    );
    expect(warningBanner.className).toContain("bg-amber-50");
    expect(warningBanner.className).toContain("text-amber-700");
    expect(warningBanner.className).toContain("dark:bg-[#241d0c]");
    expect(warningBanner.className).toContain("dark:text-amber-300");
    expect(warningBanner.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
    assertDomZeroGlassBlurAndNoNestedInteractive(container);
  });

  it("16. transitions overnight-dock-copy-btn to solid bg-emerald-50 + dark:bg-[#0d241b] Copied state with 2s reset", async () => {
    vi.useFakeTimers();
    mockUseOvernight.mockReturnValue({
      status: makeOvernightStatus({
        running: true,
        mode: "once",
        label: "HKEX Close Batch",
        tickers: ["0700.HK", "1299.HK"],
        currentTicker: "1299.HK",
        currentIndex: 1,
        cycle: 1,
        completedRuns: 1,
        failedRuns: 0,
        startedAt: Date.now() - 20_000,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    render(<OvernightDock />);
    const copyBtn = screen.getByTestId("overnight-dock-copy-btn");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Summary");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-700");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:text-emerald-300");
    expect(copyBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Summary");
  });
});

// ── 6. PortfolioPaydayDcaCard & PortfolioRebalanceCard Behavioral Tests (4) ──

describe("PortfolioPaydayDcaCard and PortfolioRebalanceCard solid dark surfaces", () => {
  it("17. renders PortfolioPaydayDcaCard non-tech sector pills (1299.HK & LLY) with solid bg-emerald-50 + dark:bg-[#0d241b]", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={PAYDAY_SAMPLE_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const aiaRow = screen.getByTestId("payday-row-1299.HK");
    const aiaSectorPill = within(aiaRow).getByText("Financials & Insurance");
    expect(aiaSectorPill.className).toContain("bg-emerald-50");
    expect(aiaSectorPill.className).toContain("text-emerald-700");
    expect(aiaSectorPill.className).toContain("dark:bg-[#0d241b]");
    expect(aiaSectorPill.className).toContain("dark:text-emerald-300");
    expect(aiaSectorPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);

    const llyRow = screen.getByTestId("payday-row-LLY");
    const llySectorPill = within(llyRow).getByText("Healthcare & Biotech");
    expect(llySectorPill.className).toContain("bg-emerald-50");
    expect(llySectorPill.className).toContain("dark:bg-[#0d241b]");
    expect(llySectorPill.className).toContain("dark:text-emerald-300");
    expect(llySectorPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("18. renders PortfolioPaydayDcaCard tech cluster pills (NVDA & 0700.HK) with solid dark:bg-[#161e2e] and clean DOM", () => {
    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={PAYDAY_SAMPLE_HOLDINGS}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const nvdaRow = screen.getByTestId("payday-row-NVDA");
    const nvdaSectorPill = within(nvdaRow).getByText(
      "Semiconductors & AI Hardware",
    );
    expect(nvdaSectorPill.className).toContain("bg-white");
    expect(nvdaSectorPill.className).toContain("dark:bg-[#161e2e]");
    expect(nvdaSectorPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);

    const tencentRow = screen.getByTestId("payday-row-0700.HK");
    const tencentSectorPill = within(tencentRow).getByText(
      "China Internet & Platform",
    );
    expect(tencentSectorPill.className).toContain("bg-white");
    expect(tencentSectorPill.className).toContain("dark:bg-[#161e2e]");
    expect(tencentSectorPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);

    assertDomZeroGlassBlurAndNoNestedInteractive(container);
  });

  it("19. transitions PortfolioRebalanceCard Order Copied button for HKEX (0700.HK) to solid bg-emerald-50 + dark:bg-[#0d241b]", async () => {
    vi.useFakeTimers();

    const { container } = render(
      <PortfolioRebalanceCard
        holdings={[HKEX_REBALANCE_HOLDING]}
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Broker Order");
    expect(copyBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Order Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-800");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:text-emerald-200");
    expect(copyBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
    assertDomZeroGlassBlurAndNoNestedInteractive(container);

    act(() => {
      vi.advanceTimersByTime(REBALANCE_COPY_FEEDBACK_MS);
    });
    expect(copyBtn).toHaveTextContent("Copy Broker Order");
  });

  it("20. transitions PortfolioRebalanceCard Order Copied button for US (NVDA) Add mode to solid dark:bg-[#0d241b] with clean DOM", async () => {
    const { container } = render(
      <PortfolioRebalanceCard
        holdings={[US_REBALANCE_HOLDING]}
        idleCashUsd={20_000}
        idleCashHkd={155_600}
        totalPortfolioEquityDisplay={80_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "20" },
    });

    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");
    expect(copyBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Order Copied");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-800");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:text-emerald-200");
    expect(copyBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
    assertDomZeroGlassBlurAndNoNestedInteractive(container);
  });
});
