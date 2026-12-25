/**
 * Cycle 224 — Track 224A (302nd Vitest Suite, EXACTLY 20 tests):
 * Live LLM Readiness & Blind-Spot Fix on `/admin/system`
 * (`src/app/admin/system/page.tsx`).
 *
 * - Block 1 — Static Hygiene & Compliance Guards (4 tests):
 *   1. Strict Next.js 16 default-only export on `admin/system/page.tsx` + `0` `setState` in `useEffect`.
 *   2. `0` `color-mix(`, `0` `.al-glass`, `0` `backdrop-blur` statically & in rendered DOM (ready + offline).
 *   3. `0` `/10|/15|/20`, `0` `dark:bg-*-950/`, and `0` non-scrim translucent `bg-<color>/[3-9][05]` washes.
 *   4. `0` private host paths/handles and `0` duplicate checkmarks across owned frontend files.
 * - Block 2 — Behavioral RTL Verification for Live LLM Readiness (16 tests):
 *   5–7. `llm_ready: true` (`Ready · <ms>ms`, `Ready` without latency, `Ready · 0ms`, `All Systems Ready`).
 *   8–11. `llm_ready: false` (`Attention Needed`, solid rose `Offline`, `llm_hint`, fallback hint, auth/rate-limit hints, `Settings →` link with `al-print-hide print:hidden`).
 *  12–13. Legacy `llm_ready: undefined` backward compatibility & `langgraph_ok: false` with ready LLM.
 *  14–16. `Copy Health` Markdown snapshot across ready, offline, and legacy `llm_ready: undefined` states.
 *  17–20. Live refresh transition, `ErrorState` recovery, `<PipelineTrustBar />` coexistence, mobile-safe classes, and `0` nested interactives.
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

import SystemHealthPage from "@/app/admin/system/page";
import type { SystemHealth } from "@/lib/api";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
} from "@/types/api";

const {
  mockFetchSystemHealth,
  mockFetchPipelineTrust,
  mockFetchPipelineHealth,
  mockRetryFailedPipelineRuns,
  mockCopyTextToClipboard,
  mockPlayDeskSound,
} = vi.hoisted(() => ({
  mockFetchSystemHealth: vi.fn<() => Promise<SystemHealth>>(),
  mockFetchPipelineTrust:
    vi.fn<(market?: "us" | "hk") => Promise<PipelineTrustSummary>>(),
  mockFetchPipelineHealth:
    vi.fn<(force?: boolean) => Promise<PipelineHealthResponse>>(),
  mockRetryFailedPipelineRuns: vi.fn(),
  mockCopyTextToClipboard: vi.fn<(text: string) => Promise<boolean>>(),
  mockPlayDeskSound: vi.fn<(cue: string) => boolean>(),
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
  fetchSystemHealth: () => mockFetchSystemHealth(),
  fetchPipelineTrust: (market?: "us" | "hk") => mockFetchPipelineTrust(market),
  fetchPipelineHealth: (force?: boolean) => mockFetchPipelineHealth(force),
  retryFailedPipelineRuns: (body?: unknown) =>
    mockRetryFailedPipelineRuns(body),
}));

vi.mock("@/lib/tear-sheet", () => ({
  copyTextToClipboard: (text: string) => mockCopyTextToClipboard(text),
}));

vi.mock("@/lib/desk-audio", () => ({
  playDeskSound: (cue: string) => mockPlayDeskSound(cue),
}));

// ── Static Hygiene Constants & Helpers ───────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const PAGE_PATH = path.join(SRC_ROOT, "app", "admin", "system", "page.tsx");
const OWNED_FILES = [
  path.join(SRC_ROOT, "lib", "api.ts"),
  PAGE_PATH,
  path.join(SRC_ROOT, "tests", "admin-system-live-llm-readiness.test.tsx"),
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertDomZeroHygieneViolations(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
  }
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);
}

function assertSolidEmeraldBadge(el: HTMLElement): void {
  expect(el.className).toContain("border-emerald-300");
  expect(el.className).toContain("dark:border-emerald-700");
  expect(el.className).toContain("bg-emerald-50");
  expect(el.className).toContain("text-emerald-700");
  expect(el.className).toContain("dark:bg-[#0d241b]");
  expect(el.className).toContain("dark:text-emerald-300");
  expect(el.querySelectorAll("svg")).toHaveLength(1);
  expect(el.textContent).not.toContain("✓");
}

function assertSolidRoseBadge(el: HTMLElement): void {
  expect(el.className).toContain("border-rose-300");
  expect(el.className).toContain("dark:border-rose-800");
  expect(el.className).toContain("bg-rose-50");
  expect(el.className).toContain("text-rose-700");
  expect(el.className).toContain("dark:bg-[#2a1219]");
  expect(el.className).toContain("dark:text-rose-300");
  expect(el.querySelectorAll("svg")).toHaveLength(1);
  expect(el.textContent).not.toContain("✗");
}

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

function makeSystemHealth(
  overrides: Partial<SystemHealth> = {},
): SystemHealth {
  return {
    llm_provider: "ollama",
    llm_model: "qwen3.5:9b",
    llm_ready: true,
    llm_latency_ms: 42,
    llm_hint: "",
    langgraph_ok: true,
    chromadb_docs: 14820,
    fred_key_set: true,
    sec_edgar_configured: true,
    ...overrides,
  };
}

function makeTrust(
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
    accuracy_pct: 74.0,
    accuracy_correct: 29,
    accuracy_scored: 39,
    accuracy_pending: 4,
    avg_excess_return_pct: 1.9,
    top_failures: [],
    recent_failed_run_ids: [],
    provider_name: "ollama",
    provider_model: "qwen3.5:9b",
    ...overrides,
  };
}

function makePipelineHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 28,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

const activeClients: QueryClient[] = [];

function renderSystemHealthPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
      },
    },
  });
  activeClients.push(queryClient);

  const view = render(
    <QueryClientProvider client={queryClient}>
      <SystemHealthPage />
    </QueryClientProvider>,
  );

  return { ...view, queryClient };
}

beforeEach(() => {
  mockFetchSystemHealth.mockReset();
  mockFetchPipelineTrust.mockReset();
  mockFetchPipelineHealth.mockReset();
  mockRetryFailedPipelineRuns.mockReset();
  mockCopyTextToClipboard.mockReset();
  mockPlayDeskSound.mockReset();

  mockFetchSystemHealth.mockResolvedValue(makeSystemHealth());
  mockFetchPipelineTrust.mockResolvedValue(makeTrust());
  mockFetchPipelineHealth.mockResolvedValue(makePipelineHealth());
  mockRetryFailedPipelineRuns.mockResolvedValue({
    retried_count: 1,
    skipped_count: 0,
    runs: [],
  });
  mockCopyTextToClipboard.mockResolvedValue(true);
  mockPlayDeskSound.mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  while (activeClients.length > 0) {
    activeClients.pop()?.clear();
  }
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Hygiene & Compliance Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Hygiene & Compliance Guards (4 tests)", () => {
  it("1. enforces strict Next.js 16 default-only export on admin/system/page.tsx and 0 setState inside useEffect", async () => {
    const mod = await import("@/app/admin/system/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const source = stripCommentsPreserveLines(
      fs.readFileSync(PAGE_PATH, "utf8"),
    );
    expect(source).not.toMatch(
      /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{|\*)/gm,
    );
    expect(source).toMatch(/^\s*export\s+default\s+function\s+SystemHealthPage/m);

    const effectBlocks =
      source.match(/(?:React\.)?useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ??
      [];
    expect(effectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("2. enforces 0 color-mix(, 0 .al-glass, and 0 backdrop-blur statically and across ready + offline rendered DOM", async () => {
    const source = fs.readFileSync(PAGE_PATH, "utf8");
    expect(source).not.toMatch(COLOR_MIX_RE);
    expect(source).not.toMatch(AL_GLASS_RE);
    expect(source).not.toMatch(BACKDROP_BLUR_RE);

    const readyView = renderSystemHealthPage();
    await screen.findByTestId("admin-system-llm-status");
    assertDomZeroHygieneViolations(readyView.container);
    readyView.unmount();

    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_latency_ms: 19,
        llm_hint: "Start Ollama or switch provider in Settings.",
      }),
    );
    const offlineView = renderSystemHealthPage();
    await screen.findByTestId("admin-system-llm-settings-link");
    assertDomZeroHygieneViolations(offlineView.container);
    offlineView.unmount();
  });

  it("3. enforces 0 /10|/15|/20, 0 dark:bg-*-950/, and 0 non-scrim translucent bg-*/[3-9][05] washes in admin/system/page.tsx", () => {
    const source = stripCommentsPreserveLines(
      fs.readFileSync(PAGE_PATH, "utf8"),
    );

    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/20")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-rose-50/80")).toBe(true);

    expect(source).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(source).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(source).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
  });

  it("4. enforces 0 private host paths/handles and 0 duplicate checkmarks across owned frontend files", () => {
    for (const filePath of OWNED_FILES) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(content).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification for Live LLM Readiness (16 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Behavioral RTL Verification for Live LLM Readiness (16 tests)", () => {
  it("5. renders solid emerald Ready · 42ms badge and All Systems Ready when llm_ready=true and langgraph_ok=true", async () => {
    renderSystemHealthPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("All Systems Ready");
    assertSolidEmeraldBadge(overallBadge);

    const llmCard = screen.getByTestId("system-health-card-llm");
    const llmStatus = within(llmCard).getByTestId("admin-system-llm-status");
    expect(llmStatus).toHaveTextContent("Ready · 42ms");
    expect(llmStatus.className).toContain("tabular-nums");
    assertSolidEmeraldBadge(llmStatus);

    expect(
      screen.queryByTestId("admin-system-llm-hint"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("admin-system-llm-settings-link"),
    ).not.toBeInTheDocument();
  });

  it("6. renders Ready without latency suffix when llm_ready=true and llm_latency_ms is omitted", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({ llm_ready: true, llm_latency_ms: undefined }),
    );

    renderSystemHealthPage();

    const llmStatus = await screen.findByTestId("admin-system-llm-status");
    expect(llmStatus).toHaveTextContent(/^Ready$/);
    assertSolidEmeraldBadge(llmStatus);
    expect(
      screen.getByTestId("system-health-overall-badge"),
    ).toHaveTextContent("All Systems Ready");
  });

  it("7. renders Ready · 0ms cleanly when llm_ready=true and cached probe completes in 0ms", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({ llm_ready: true, llm_latency_ms: 0 }),
    );

    renderSystemHealthPage();

    const llmStatus = await screen.findByTestId("admin-system-llm-status");
    expect(llmStatus).toHaveTextContent("Ready · 0ms");
    expect(llmStatus.className).toContain("tabular-nums");
    assertSolidEmeraldBadge(llmStatus);
  });

  it("8. flags Attention Needed overall when llm_ready=false even if langgraph_ok=true (fixes health blind spot)", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_latency_ms: 14,
        llm_hint: "Start Ollama or switch provider in Settings.",
        langgraph_ok: true,
      }),
    );

    renderSystemHealthPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("Attention Needed");
    assertSolidRoseBadge(overallBadge);

    // LangGraph badge still accurately reports ready
    const langgraphBadge = screen.getByTestId("system-health-langgraph-badge");
    expect(langgraphBadge).toHaveTextContent("ready");
    assertSolidEmeraldBadge(langgraphBadge);
  });

  it("9. renders solid rose Offline badge, actionable llm_hint, and 1-click print-hidden Settings → link when llm_ready=false", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_latency_ms: 21,
        llm_hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderSystemHealthPage();

    const llmCard = await screen.findByTestId("system-health-card-llm");
    const llmStatus = within(llmCard).getByTestId("admin-system-llm-status");
    expect(llmStatus).toHaveTextContent(/^Offline$/);
    assertSolidRoseBadge(llmStatus);

    const hint = within(llmCard).getByTestId("admin-system-llm-hint");
    expect(hint).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );

    const settingsLink = within(llmCard).getByTestId(
      "admin-system-llm-settings-link",
    );
    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink).toHaveClass("al-print-hide", "print:hidden");
  });

  it("10. displays fallback hint text when llm_ready=false and llm_hint is blank or omitted", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_latency_ms: 5,
        llm_hint: "   ",
      }),
    );

    renderSystemHealthPage();

    const hint = await screen.findByTestId("admin-system-llm-hint");
    expect(hint).toHaveTextContent("Check LLM provider settings.");
    expect(
      screen.getByTestId("admin-system-llm-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });

  it("11. surfaces classified auth (401) and rate-limit (429) hints without raw stack traces", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_provider: "openrouter",
        llm_ready: false,
        llm_latency_ms: 88,
        llm_hint: "Verify your API key in Settings.",
      }),
    );

    const first = renderSystemHealthPage();
    const authHint = await screen.findByTestId("admin-system-llm-hint");
    expect(authHint).toHaveTextContent("Verify your API key in Settings.");
    expect(authHint.textContent).not.toMatch(/Traceback|Error code/i);
    first.unmount();

    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_provider: "openrouter",
        llm_ready: false,
        llm_latency_ms: 63,
        llm_hint: "Wait 30s or switch to a free/local model.",
      }),
    );

    renderSystemHealthPage();
    const rateHint = await screen.findByTestId("admin-system-llm-hint");
    expect(rateHint).toHaveTextContent(
      "Wait 30s or switch to a free/local model.",
    );
    expect(rateHint.textContent).not.toMatch(/Traceback|429/i);
  });

  it("12. preserves 100% backward compatibility for legacy fixtures omitting llm_ready (stays All Systems Ready)", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce({
      llm_provider: "openai",
      llm_model: "gpt-4.1-mini",
      langgraph_ok: true,
      chromadb_docs: 9400,
      fred_key_set: true,
      sec_edgar_configured: true,
    });

    renderSystemHealthPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("All Systems Ready");
    assertSolidEmeraldBadge(overallBadge);

    expect(
      screen.queryByTestId("admin-system-llm-status"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("admin-system-llm-hint"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("admin-system-llm-settings-link"),
    ).not.toBeInTheDocument();
  });

  it("13. keeps overall Attention Needed when langgraph_ok=false even if llm_ready=true", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: true,
        llm_latency_ms: 31,
        langgraph_ok: false,
      }),
    );

    renderSystemHealthPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("Attention Needed");
    assertSolidRoseBadge(overallBadge);

    const llmStatus = screen.getByTestId("admin-system-llm-status");
    expect(llmStatus).toHaveTextContent("Ready · 31ms");
    assertSolidEmeraldBadge(llmStatus);
  });

  it("14. Copy Health Markdown snapshot reflects Ready LLM engine with latency and resets Copied after 2000ms", async () => {
    renderSystemHealthPage();
    const copyBtn = await screen.findByTestId("system-health-copy-btn");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(1);
    const md = mockCopyTextToClipboard.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("- **Overall Status:** All Systems Ready");
    expect(md).toContain("- **LLM Engine:** Ready (42ms)");
    expect(md).not.toMatch(/sk-|api[_-]?key=|bearer\s+/i);

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Health");
  });

  it("15. Copy Health Markdown snapshot reflects Attention Needed and Offline LLM Engine + hint when llm_ready=false", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_latency_ms: 17,
        llm_hint: "Start Ollama or switch provider in Settings.",
        langgraph_ok: true,
      }),
    );

    renderSystemHealthPage();
    const copyBtn = await screen.findByTestId("system-health-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const md = mockCopyTextToClipboard.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("- **Overall Status:** Attention Needed");
    expect(md).toContain(
      "- **LLM Engine:** Offline — Start Ollama or switch provider in Settings.",
    );
    expect(md).toContain("- **LangGraph:** Ready");
    expect(md).not.toMatch(/sk-|api[_-]?key=|bearer\s+/i);
  });

  it("16. Copy Health Markdown snapshot omits LLM Engine line when llm_ready is undefined in legacy fixtures", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce({
      llm_provider: "openai",
      llm_model: "gpt-4.1-mini",
      langgraph_ok: true,
      chromadb_docs: 1200,
      fred_key_set: true,
      sec_edgar_configured: true,
    });

    renderSystemHealthPage();
    const copyBtn = await screen.findByTestId("system-health-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const md = mockCopyTextToClipboard.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("- **Overall Status:** All Systems Ready");
    expect(md).not.toContain("- **LLM Engine:**");
  });

  it("17. Refresh recovers live from Offline (Attention Needed) to Ready · 18ms (All Systems Ready) and removes offline callout", async () => {
    mockFetchSystemHealth
      .mockResolvedValueOnce(
        makeSystemHealth({
          llm_ready: false,
          llm_latency_ms: 15,
          llm_hint: "Start Ollama or switch provider in Settings.",
        }),
      )
      .mockResolvedValueOnce(
        makeSystemHealth({
          llm_ready: true,
          llm_latency_ms: 18,
          llm_hint: "",
        }),
      );

    renderSystemHealthPage();

    expect(
      await screen.findByTestId("system-health-overall-badge"),
    ).toHaveTextContent("Attention Needed");
    expect(screen.getByTestId("admin-system-llm-status")).toHaveTextContent(
      "Offline",
    );
    expect(
      screen.getByTestId("admin-system-llm-settings-link"),
    ).toBeInTheDocument();

    mockPlayDeskSound.mockClear();
    fireEvent.click(screen.getByTestId("system-health-refresh-btn"));
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(mockFetchSystemHealth).toHaveBeenCalledTimes(2);
      expect(
        screen.getByTestId("system-health-overall-badge"),
      ).toHaveTextContent("All Systems Ready");
      expect(screen.getByTestId("admin-system-llm-status")).toHaveTextContent(
        "Ready · 18ms",
      );
    });
    expect(
      screen.queryByTestId("admin-system-llm-hint"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("admin-system-llm-settings-link"),
    ).not.toBeInTheDocument();
  });

  it("18. renders ErrorState on API failure and recovers into live offline readiness view on Try again", async () => {
    mockFetchSystemHealth
      .mockRejectedValueOnce(new Error("Health endpoint timeout"))
      .mockResolvedValueOnce(
        makeSystemHealth({
          llm_ready: false,
          llm_latency_ms: 11,
          llm_hint: "Start Ollama or switch provider in Settings.",
        }),
      );

    renderSystemHealthPage();

    const alert = await screen.findByTestId("error-state");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("Failed to load system status");
    expect(alert).toHaveTextContent("Health endpoint timeout");

    fireEvent.click(screen.getByTestId("error-state-retry-btn"));

    await waitFor(() => {
      expect(
        screen.getByTestId("system-health-overall-badge"),
      ).toHaveTextContent("Attention Needed");
      expect(screen.getByTestId("admin-system-llm-status")).toHaveTextContent(
        "Offline",
      );
    });
  });

  it("19. coexists cleanly with <PipelineTrustBar compact showTelemetryLink /> when both report offline engine", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_latency_ms: 19,
        llm_hint: "Start Ollama or switch provider in Settings.",
      }),
    );
    mockFetchPipelineHealth.mockResolvedValueOnce(
      makePipelineHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderSystemHealthPage();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Offline");
    expect(
      within(trustBar).getByTestId("pipeline-trust-telemetry-link"),
    ).toHaveAttribute("href", "/observability");

    const llmCard = screen.getByTestId("system-health-card-llm");
    expect(
      within(llmCard).getByTestId("admin-system-llm-status"),
    ).toHaveTextContent("Offline");
    expect(
      within(llmCard).getByTestId("admin-system-llm-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });

  it("20. enforces mobile-safe min-w-0 max-w-full flex-wrap classes and 0 nested interactives in ready and offline states", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_latency_ms: 25,
        llm_hint:
          "Start Ollama or switch provider in Settings to resume live analysis.",
      }),
    );

    const { container } = renderSystemHealthPage();

    const root = container.firstElementChild as HTMLElement;
    const header = container.querySelector("header") as HTMLElement;
    const llmCard = await screen.findByTestId("system-health-card-llm");
    const offlineCallout = screen.getByTestId(
      "admin-system-llm-offline-callout",
    );
    const settingsLink = screen.getByTestId("admin-system-llm-settings-link");

    for (const el of [root, header, llmCard, offlineCallout]) {
      expect(el).toHaveClass("min-w-0", "max-w-full");
    }
    expect(header).toHaveClass("flex-wrap");
    expect(offlineCallout).toHaveClass("flex-wrap");
    expect(settingsLink).toHaveClass("shrink-0");
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
    expect(settingsLink.querySelector("button, a")).toBeNull();
  });
});
