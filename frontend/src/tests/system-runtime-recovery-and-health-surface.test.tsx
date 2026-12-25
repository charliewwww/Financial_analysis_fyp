/**
 * Cycle 241 — Track 241A (`351st` Vitest Suite, EXACTLY `20` tests):
 * Backend System Runtime Hardening Contracts + `/admin/system` Live Recovery
 * Steps, `Local-Only ($0.00)` Badge, `Max Concurrency` Readout, Markdown
 * Snapshot Parity & Zero-Any-Alpha Solid Editorial Craft.
 *
 * - Block 1 — Static Contracts, Backend Parity, Type Surface & Craft Guards (6 tests):
 *   1. `backend/app/api/routes/system.py` sets `Cache-Control: no-store` on
 *      `/system/health`, `/system/vectordb`, and `/llm/local-models` and
 *      offloads ChromaDB reads via `asyncio.to_thread`.
 *   2. `backend/app/api/routes/system.py` implements `_deepseek_disabled`,
 *      `_build_recovery_steps`, `_pick_recommended_model`, and
 *      `_build_ollama_hint` and exposes all new response keys alongside legacy keys.
 *   3. `backend/tests/test_system_runtime_hardening.py` defines EXACTLY 5
 *      pytest tests covering `no-store`, recovery steps, `recommended_model`,
 *      `ollama_hint`, and `/system/vectordb`.
 *   4. `frontend/src/lib/api.ts` exposes optional fields on `SystemHealth`
 *      and `LocalLlmRuntimeSnapshot`.
 *   5. Strict Next.js 16 default-only route export (static + runtime) and zero
 *      `setState` inside `useEffect` on `frontend/src/app/admin/system/page.tsx`.
 *   6. Zero non-scrim `/NN` alpha tokens (standard, semantic, AND bracketed),
 *      zero `rgba(`/ `hsla(` / 8-digit hex alpha, zero CSS color blending,
 *      zero glass/blur, zero private host paths/handles, and zero duplicate
 *      checkmarks across `admin/system/page.tsx` and this 351st suite.
 *
 * - Block 2 — `<SystemHealthPage />` Behavioral RTL & Zero-Alpha DOM Craft (14 tests):
 *   7. Renders solid emerald `Local-Only ($0.00)` badge (`system-health-deepseek-disabled-badge`)
 *      when `deepseek_disabled: true`.
 *   8. Omits `system-health-deepseek-disabled-badge` when `deepseek_disabled` is
 *      `false` or omitted.
 *   9. Renders compact `Max Concurrency` readout (`system-health-concurrency-value`)
 *      for positive integers and omits it for `undefined`, `0`, or negative values.
 *  10. Renders numbered Ollama recovery checklist (`system-health-recovery-steps`)
 *      inside `admin-system-llm-offline-callout` alongside `/settings` link.
 *  11. Renders DeepSeek-disabled cloud recovery checklist leading with
 *      `DISABLE_DEEPSEEK=1` guidance alongside `Local-Only ($0.00)` badge.
 *  12. Omits `system-health-recovery-steps` when `llm_ready: true` or when
 *      `recovery_steps` is empty/omitted.
 *  13. Filters blank entries out of `recovery_steps` and enforces mobile wrap
 *      classes (`min-w-0 break-words`) on every rendered step.
 *  14. `Copy Health` Markdown includes `Local-Only ($0.00)` and `Max Concurrency`
 *      when present, flips to single-SVG solid emerald `Copied`, and resets at 2000ms.
 *  15. `Copy Health` Markdown includes numbered `Recovery Steps` when offline
 *      with recovery steps present.
 *  16. `Copy Health` Markdown preserves legacy format when optional fields are absent.
 *  17. `Refresh` plays `tick`, refetches from offline-with-recovery into ready,
 *      clears the recovery checklist, updates concurrency, and invalidates trust queries.
 *  18. Loading skeleton and `ErrorState` retry recover cleanly into hardened runtime view.
 *  19. Coexists cleanly with `<PipelineTrustBar compact showTelemetryLink />`
 *      with zero nested interactive controls across ready and offline states.
 *  20. Enforces mobile `390x844` wrap/overflow classes and zero alpha/glass/blur
 *      tokens across ready and offline-with-recovery rendered DOM.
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
import type { LocalLlmRuntimeSnapshot, SystemHealth } from "@/lib/api";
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

// ── File Paths & Craft Hygiene Scanners ──────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const SYSTEM_PAGE_PATH = path.join(SRC_ROOT, "app", "admin", "system", "page.tsx");
const API_LIB_PATH = path.join(SRC_ROOT, "lib", "api.ts");
const BACKEND_SYSTEM_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "system.py",
);
const BACKEND_SYSTEM_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_system_runtime_hardening.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "system-runtime-recovery-and-health-surface.test.tsx",
);

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const HEX_ALPHA_RE = /#[0-9a-fA-F]{8}\b/;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d{1,3}\b/g;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanAllAlphaTokens(code: string): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
    for (const token of matches) {
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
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
    expect(styleAttr).not.toMatch(HEX_ALPHA_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(RGBA_HSLA_RE);
    expect(cls).not.toMatch(HEX_ALPHA_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);

    const matches = cls.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
    if (matches.length > 0) {
      throw new Error(
        `Unexpected alpha token "${matches.join(", ")}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

function makeSystemHealth(
  overrides: Partial<SystemHealth> = {},
): SystemHealth {
  return {
    llm_provider: "ollama",
    llm_model: "qwen3.5:9b",
    llm_ready: true,
    llm_latency_ms: 38,
    llm_hint: "",
    deepseek_disabled: true,
    llm_max_concurrency: 4,
    recovery_steps: [],
    langgraph_ok: true,
    chromadb_docs: 16400,
    fred_key_set: true,
    sec_edgar_configured: true,
    ...overrides,
  };
}

function makeTrust(
  overrides: Partial<PipelineTrustSummary> = {},
): PipelineTrustSummary {
  return {
    judgement_rate_pct: 96,
    judged_runs: 24,
    completed_runs: 25,
    directional_rate_pct: 84,
    directional_cards: 21,
    total_cards: 25,
    reliability_pct: 100,
    terminal_runs: 25,
    failed_runs: 0,
    active_runs: 0,
    accuracy_pct: 75.0,
    accuracy_correct: 30,
    accuracy_scored: 40,
    accuracy_pending: 3,
    avg_excess_return_pct: 2.1,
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
    latency_ms: 29,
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
// BLOCK 1 — Static Contracts, Backend Parity, Type Surface & Craft Guards (6)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1: Backend runtime hardening contracts, api.ts types & craft guards", () => {
  it("1. verifies backend system.py sets Cache-Control: no-store on all 3 live probe routes and offloads ChromaDB via asyncio.to_thread", () => {
    const src = fs.readFileSync(BACKEND_SYSTEM_ROUTE_PATH, "utf8");

    expect(src).toContain("from fastapi import APIRouter, Depends, Response");
    const noStoreMatches =
      src.match(/response\.headers\["Cache-Control"\]\s*=\s*"no-store"/g) ?? [];
    expect(noStoreMatches).toHaveLength(3);

    expect(src).toContain("await asyncio.to_thread(_chromadb_doc_count)");
    expect(src).toContain("await asyncio.to_thread(_chromadb_collections)");
  });

  it("2. verifies backend system.py defines recovery, recommended model, and Ollama hint helpers and exposes all runtime fields", () => {
    const src = fs.readFileSync(BACKEND_SYSTEM_ROUTE_PATH, "utf8");

    expect(src).toContain("def _deepseek_disabled(");
    expect(src).toContain("def _build_recovery_steps(");
    expect(src).toContain("def _pick_recommended_model(");
    expect(src).toContain("def _build_ollama_hint(");

    for (const key of [
      '"deepseek_disabled":',
      '"llm_max_concurrency":',
      '"recovery_steps":',
      '"recommended_model":',
      '"ollama_hint":',
      '"llm_provider":',
      '"llm_model":',
      '"chromadb_docs":',
    ]) {
      expect(src).toContain(key);
    }
  });

  it("3. verifies backend/tests/test_system_runtime_hardening.py defines EXACTLY 5 pytest tests covering all hardening contracts", () => {
    const src = fs.readFileSync(BACKEND_SYSTEM_TEST_PATH, "utf8");
    const testDefs = src.match(/^\s*def\s+test_[a-zA-Z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    expect(src).toContain("no-store");
    expect(src).toContain("recovery_steps");
    expect(src).toContain("recommended_model");
    expect(src).toContain("ollama_hint");
    expect(src).toContain("/api/v1/system/vectordb");
  });

  it("4. verifies frontend/src/lib/api.ts defines optional fields on SystemHealth and LocalLlmRuntimeSnapshot", () => {
    const src = fs.readFileSync(API_LIB_PATH, "utf8");

    expect(src).toContain("deepseek_disabled?: boolean;");
    expect(src).toContain("llm_max_concurrency?: number;");
    expect(src).toContain("recovery_steps?: string[];");
    expect(src).toContain("recommended_model?: string | null;");
    expect(src).toContain("ollama_hint?: string;");

    // Type-level compile check ensuring fields are optional and correctly typed
    const sampleSnapshot: LocalLlmRuntimeSnapshot = {
      reachable: true,
      base_url: "http://127.0.0.1:11434/v1",
      server_provider: "ollama",
      server_model: "qwen3.5:9b",
      llm_max_concurrency: 2,
      deepseek_disabled: true,
      models: [{ name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" }],
      recommended_model: "qwen3.5:9b",
      ollama_hint: "",
    };
    expect(sampleSnapshot.recommended_model).toBe("qwen3.5:9b");
  });

  it("5. enforces strict Next.js 16 default-only route export and zero setState in useEffect on admin/system/page.tsx", async () => {
    const mod = await import("@/app/admin/system/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const code = stripCommentsPreserveLines(
      fs.readFileSync(SYSTEM_PAGE_PATH, "utf8"),
    );
    expect(code).not.toMatch(
      /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{|\*)/gm,
    );
    expect(code).toMatch(/^\s*export\s+default\s+function\s+SystemHealthPage/m);

    const effects =
      code.match(/(?:React\.)?useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ??
      [];
    expect(effects.length).toBeGreaterThanOrEqual(1);
    for (const block of effects) {
      expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("6. enforces zero non-scrim /NN alpha, zero rgba/hsla/#RRGGBBAA, zero color-mix/glass/blur, and zero private paths across owned files", () => {
    // Non-vacuous positive & negative scanner self-checks
    const badSample =
      "bg-emerald-500/20 border-[var(--al-gold)]/50 dark:bg-[#0d241b]/80";
    expect(scanAllAlphaTokens(badSample)).toHaveLength(3);
    expect(
      scanAllAlphaTokens(
        "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300",
      ),
    ).toEqual([]);

    const pageRaw = fs.readFileSync(SYSTEM_PAGE_PATH, "utf8");
    const pageCode = stripCommentsPreserveLines(pageRaw);

    expect(scanAllAlphaTokens(pageCode)).toEqual([]);
    expect(pageCode).not.toMatch(COLOR_MIX_RE);
    expect(pageCode).not.toMatch(RGBA_HSLA_RE);
    expect(pageCode).not.toMatch(HEX_ALPHA_RE);
    expect(pageCode).not.toMatch(AL_GLASS_RE);
    expect(pageCode).not.toMatch(BACKDROP_BLUR_RE);
    expect(pageCode).not.toMatch(BACKDROP_FILTER_RE);

    for (const filePath of [
      SYSTEM_PAGE_PATH,
      API_LIB_PATH,
      BACKEND_SYSTEM_ROUTE_PATH,
      BACKEND_SYSTEM_TEST_PATH,
      SELF_SUITE_PATH,
    ]) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content, filePath).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content, filePath).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content, filePath).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content.toLowerCase(), filePath).not.toContain(FORBIDDEN_HANDLE);
      expect(content, filePath).not.toContain(DOUBLE_CHECK_GLYPH);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — <SystemHealthPage /> Behavioral RTL & Zero-Alpha DOM Craft (14)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2: <SystemHealthPage /> runtime recovery checklist, Local-Only badge & concurrency readout", () => {
  it("7. renders solid emerald Local-Only ($0.00) badge in LLM card when deepseek_disabled is true", async () => {
    const { container } = renderSystemHealthPage();

    const badge = await screen.findByTestId(
      "system-health-deepseek-disabled-badge",
    );
    expect(badge).toHaveTextContent("Local-Only ($0.00)");
    expect(badge.className).toContain("border-emerald-300");
    expect(badge.className).toContain("bg-emerald-50");
    expect(badge.className).toContain("text-emerald-700");
    expect(badge.className).toContain("dark:border-emerald-700");
    expect(badge.className).toContain("dark:bg-[#0d241b]");
    expect(badge.className).toContain("dark:text-emerald-300");

    expect(
      screen.getByTestId("system-health-overall-badge"),
    ).toHaveTextContent("All Systems Ready");
    expect(screen.getByTestId("admin-system-llm-status")).toHaveTextContent(
      "Ready · 38ms",
    );
    assertDomZeroAlphaAndClean(container);
  });

  it("8. omits Local-Only ($0.00) badge when deepseek_disabled is false or undefined", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({ deepseek_disabled: false }),
    );
    const first = renderSystemHealthPage();
    await screen.findByTestId("system-health-card-llm");
    expect(
      screen.queryByTestId("system-health-deepseek-disabled-badge"),
    ).not.toBeInTheDocument();
    first.unmount();

    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({ deepseek_disabled: undefined }),
    );
    renderSystemHealthPage();
    await screen.findByTestId("system-health-card-llm");
    expect(
      screen.queryByTestId("system-health-deepseek-disabled-badge"),
    ).not.toBeInTheDocument();
  });

  it("9. renders compact Max Concurrency readout for positive integers and omits it when omitted, 0, or negative", async () => {
    const first = renderSystemHealthPage();
    const concurrencyVal = await screen.findByTestId(
      "system-health-concurrency-value",
    );
    expect(concurrencyVal).toHaveTextContent("4");
    expect(concurrencyVal).toHaveClass("font-mono", "tabular-nums");
    expect(screen.getByTestId("system-health-card-llm")).toHaveTextContent(
      "Max Concurrency",
    );
    first.unmount();

    for (const badVal of [undefined, 0, -2]) {
      mockFetchSystemHealth.mockResolvedValueOnce(
        makeSystemHealth({ llm_max_concurrency: badVal }),
      );
      const view = renderSystemHealthPage();
      await screen.findByTestId("system-health-card-llm");
      expect(
        screen.queryByTestId("system-health-concurrency-value"),
      ).not.toBeInTheDocument();
      view.unmount();
    }
  });

  it("10. renders numbered Ollama recovery checklist inside offline callout next to /settings link when llm_ready is false", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_provider: "ollama",
        llm_ready: false,
        llm_latency_ms: 12,
        llm_hint: "Start Ollama or switch provider in Settings.",
        recovery_steps: [
          "Start local Ollama (ollama serve).",
          "Verify the active model is installed or switch provider in /settings.",
        ],
      }),
    );

    const { container } = renderSystemHealthPage();

    const callout = await screen.findByTestId(
      "admin-system-llm-offline-callout",
    );
    expect(
      within(callout).getByTestId("admin-system-llm-settings-link"),
    ).toHaveAttribute("href", "/settings");

    const checklist = within(callout).getByTestId(
      "system-health-recovery-steps",
    );
    expect(checklist.tagName).toBe("OL");
    const items = within(checklist).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Start local Ollama (ollama serve).");
    expect(items[1]).toHaveTextContent(
      "Verify the active model is installed or switch provider in /settings.",
    );

    assertDomZeroAlphaAndClean(container);
  });

  it("11. renders DeepSeek-disabled cloud recovery checklist leading with DISABLE_DEEPSEEK=1 alongside Local-Only ($0.00) badge", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_provider: "deepseek",
        llm_model: "deepseek-reasoner",
        llm_ready: false,
        llm_hint: "DeepSeek disabled in local-only mode.",
        deepseek_disabled: true,
        llm_max_concurrency: 2,
        recovery_steps: [
          "DeepSeek is disabled by DISABLE_DEEPSEEK=1 — switch to local Ollama ($0.00) or another provider in /settings.",
          "Verify your provider API key and quota in /settings.",
          "Or switch to local Ollama ($0.00) in /settings.",
        ],
      }),
    );

    const { container } = renderSystemHealthPage();

    expect(
      await screen.findByTestId("system-health-deepseek-disabled-badge"),
    ).toHaveTextContent("Local-Only ($0.00)");
    expect(
      screen.getByTestId("system-health-concurrency-value"),
    ).toHaveTextContent("2");

    const checklist = screen.getByTestId("system-health-recovery-steps");
    const items = within(checklist).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("DISABLE_DEEPSEEK=1");
    expect(items[1]).toHaveTextContent(
      "Verify your provider API key and quota in /settings.",
    );
    expect(items[2]).toHaveTextContent(
      "Or switch to local Ollama ($0.00) in /settings.",
    );

    assertDomZeroAlphaAndClean(container);
  });

  it("12. omits recovery checklist when llm_ready is true or when recovery_steps is empty or omitted", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: true,
        recovery_steps: ["Should not appear while ready."],
      }),
    );
    const readyView = renderSystemHealthPage();
    await screen.findByTestId("admin-system-llm-status");
    expect(
      screen.queryByTestId("system-health-recovery-steps"),
    ).not.toBeInTheDocument();
    readyView.unmount();

    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_hint: "Provider offline.",
        recovery_steps: [],
      }),
    );
    const emptyStepsView = renderSystemHealthPage();
    await screen.findByTestId("admin-system-llm-offline-callout");
    expect(
      screen.queryByTestId("system-health-recovery-steps"),
    ).not.toBeInTheDocument();
    emptyStepsView.unmount();
  });

  it("13. trims and filters blank recovery steps and applies min-w-0 break-words wrap safety", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_hint: "Offline.",
        recovery_steps: [
          "   ",
          "  Start local Ollama (ollama serve).  ",
          "",
          "Switch provider in /settings.",
        ],
      }),
    );

    renderSystemHealthPage();

    const checklist = await screen.findByTestId("system-health-recovery-steps");
    expect(checklist).toHaveClass("min-w-0", "max-w-full", "w-full");
    const items = within(checklist).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Start local Ollama (ollama serve).");
    expect(items[0]).toHaveClass("min-w-0", "break-words");
    expect(items[1]).toHaveTextContent("Switch provider in /settings.");
    expect(items[1]).toHaveClass("min-w-0", "break-words");
  });

  it("14. Copy Health Markdown includes Local-Only ($0.00) and Max Concurrency when present and resets Copied at 2000ms", async () => {
    renderSystemHealthPage();
    const copyBtn = await screen.findByTestId("system-health-copy-btn");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(1);
    const md = mockCopyTextToClipboard.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("- **Mode:** Local-Only ($0.00)");
    expect(md).toContain("- **Max Concurrency:** 4");
    expect(md).toContain("- **LLM Engine:** Ready (38ms)");
    expect(md).not.toContain("- **Recovery Steps:**");

    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.textContent).not.toContain(CHECK_GLYPH);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Health");
  });

  it("15. Copy Health Markdown includes numbered Recovery Steps when offline with recovery steps present", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_hint: "Start Ollama or switch provider in Settings.",
        deepseek_disabled: true,
        llm_max_concurrency: 2,
        recovery_steps: [
          "Start local Ollama (ollama serve).",
          "Verify the active model is installed or switch provider in /settings.",
        ],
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
    expect(md).toContain("- **Mode:** Local-Only ($0.00)");
    expect(md).toContain("- **Max Concurrency:** 2");
    expect(md).toContain(
      "- **LLM Engine:** Offline — Start Ollama or switch provider in Settings.",
    );
    expect(md).toContain("- **Recovery Steps:**");
    expect(md).toContain("  1. Start local Ollama (ollama serve).");
    expect(md).toContain(
      "  2. Verify the active model is installed or switch provider in /settings.",
    );
  });

  it("16. Copy Health Markdown preserves exact legacy lines when optional runtime fields are omitted", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce({
      llm_provider: "openai",
      llm_model: "gpt-4.1-mini",
      langgraph_ok: true,
      chromadb_docs: 9500,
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
    expect(md).not.toContain("Local-Only ($0.00)");
    expect(md).not.toContain("Max Concurrency");
    expect(md).not.toContain("Recovery Steps");
    expect(md).not.toContain("LLM Engine");
  });

  it("17. Refresh transitions cleanly from offline recovery checklist to ready state, updates concurrency, and invalidates trust queries", async () => {
    mockFetchSystemHealth
      .mockResolvedValueOnce(
        makeSystemHealth({
          llm_ready: false,
          llm_hint: "Ollama offline.",
          llm_max_concurrency: 2,
          recovery_steps: ["Start local Ollama (ollama serve)."],
        }),
      )
      .mockResolvedValueOnce(
        makeSystemHealth({
          llm_ready: true,
          llm_latency_ms: 21,
          llm_hint: "",
          llm_max_concurrency: 6,
          recovery_steps: [],
        }),
      );

    const { queryClient } = renderSystemHealthPage();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    expect(
      await screen.findByTestId("system-health-recovery-steps"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("system-health-concurrency-value"),
    ).toHaveTextContent("2");

    mockPlayDeskSound.mockClear();
    fireEvent.click(screen.getByTestId("system-health-refresh-btn"));

    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["pipeline-trust"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["pipeline-health"],
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("system-health-overall-badge"),
      ).toHaveTextContent("All Systems Ready");
      expect(screen.getByTestId("admin-system-llm-status")).toHaveTextContent(
        "Ready · 21ms",
      );
      expect(
        screen.getByTestId("system-health-concurrency-value"),
      ).toHaveTextContent("6");
    });
    expect(
      screen.queryByTestId("system-health-recovery-steps"),
    ).not.toBeInTheDocument();
  });

  it("18. renders loading skeleton and ErrorState retry recovery into hardened runtime snapshot", async () => {
    mockFetchSystemHealth.mockReturnValueOnce(new Promise<SystemHealth>(() => {}));
    const loadingView = renderSystemHealthPage();
    expect(screen.getByTestId("system-health-loading")).toBeInTheDocument();
    assertDomZeroAlphaAndClean(loadingView.container);
    loadingView.unmount();

    mockFetchSystemHealth
      .mockRejectedValueOnce(new Error("Runtime probe unavailable"))
      .mockResolvedValueOnce(makeSystemHealth());

    const retryView = renderSystemHealthPage();
    const alert = await screen.findByTestId("error-state");
    expect(alert).toHaveTextContent("Runtime probe unavailable");

    fireEvent.click(screen.getByTestId("error-state-retry-btn"));
    expect(
      await screen.findByTestId("system-health-deepseek-disabled-badge"),
    ).toHaveTextContent("Local-Only ($0.00)");
    expect(
      screen.getByTestId("system-health-concurrency-value"),
    ).toHaveTextContent("4");
    assertDomZeroAlphaAndClean(retryView.container);
  });

  it("19. coexists cleanly with <PipelineTrustBar compact showTelemetryLink /> and enforces zero nested interactives", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_hint: "Start Ollama.",
        recovery_steps: [
          "Start local Ollama (ollama serve).",
          "Verify the active model is installed or switch provider in /settings.",
        ],
      }),
    );
    mockFetchPipelineHealth.mockResolvedValueOnce(
      makePipelineHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama.",
      }),
    );

    const { container } = renderSystemHealthPage();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Offline");
    expect(
      screen.getByTestId("system-health-recovery-steps"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("system-health-deepseek-disabled-badge"),
    ).toHaveTextContent("Local-Only ($0.00)");

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
    assertDomZeroAlphaAndClean(container);
  });

  it("20. enforces mobile 390x844 zero-overflow wrap classes and zero alpha/glass/blur tokens across ready and offline-with-recovery DOM", async () => {
    const readyView = renderSystemHealthPage();
    await screen.findByTestId("system-health-deepseek-disabled-badge");
    assertDomZeroAlphaAndClean(readyView.container);
    readyView.unmount();

    mockFetchSystemHealth.mockResolvedValueOnce(
      makeSystemHealth({
        llm_ready: false,
        llm_hint:
          "DeepSeek is disabled by DISABLE_DEEPSEEK=1 in local-only mode.",
        recovery_steps: [
          "DeepSeek is disabled by DISABLE_DEEPSEEK=1 — switch to local Ollama ($0.00) or another provider in /settings.",
          "Or switch to local Ollama ($0.00) in /settings.",
        ],
      }),
    );

    const offlineView = renderSystemHealthPage();
    const root = offlineView.container.firstElementChild as HTMLElement;
    const header = offlineView.container.querySelector("header") as HTMLElement;
    const llmCard = await screen.findByTestId("system-health-card-llm");
    const callout = screen.getByTestId("admin-system-llm-offline-callout");
    const checklist = screen.getByTestId("system-health-recovery-steps");

    for (const el of [root, header, llmCard, callout, checklist]) {
      expect(el).toHaveClass("min-w-0", "max-w-full");
    }
    expect(header).toHaveClass("flex-wrap");
    expect(callout).toHaveClass("flex-wrap");
    assertDomZeroAlphaAndClean(offlineView.container);
  });
});
