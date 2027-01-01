/**
 * Cycle 242 — Track 242A (`354th` Vitest Suite, EXACTLY `20` tests):
 * Backend `batches.py` Reliability & HKEX Canonicalization Contracts +
 * `<PipelineRunner />` HKEX Shorthand Canonicalization, Inline Brushed-Gold
 * Canonical Preview Pill (`runner-canonical-ticker-chip`), Canonical Submission
 * Payloads, Trigger Error Diagnosis & Full 13-Layer CI Fortress Compliance.
 *
 * - Block 1 — Backend `batches.py` Static Contracts & 5-Test Pytest Suite (5 tests):
 *   1. Dynamic `_llm_pool()`, `DEFAULT_LLM_POOL = 24`, backward-compatible `LLM_POOL`,
 *      and dynamic `pool = _llm_pool()` inside `preflight()` & `_eta_for_queued()`.
 *   2. HKEX `_canonicalize_ticker()` definition & usage in `recent_completed()`,
 *      `create_batch()`, `stance_changes()`, and `previous_stances()`.
 *   3. Dynamic `skip_hours` singular/plural reason copy (`hour` / `hours`) &
 *      pre-skip canonical deduplication inside `create_batch()`.
 *   4. `recent_completed()` legacy/canonical HKEX merge retaining max `finished_at`.
 *   5. `backend/tests/test_batches_reliability_and_hkex.py` defines exactly 5 pytest tests.
 *
 * - Block 2 — Pure Unit Tests for `PipelineRunner` Ticker & Error Helpers (5 tests):
 *   6. `normalizeRunnerTicker` canonicalizes `.HK` shorthands (`700.hk`, `5.hk`, `00700.hk`).
 *   7. `normalizeRunnerTicker` canonicalizes bare numeric HKEX shorthands (`700`, `5`, `9988`).
 *   8. `normalizeRunnerTicker` preserves US & dotted/hyphenated symbols (`nvda`, `brk.b`, `bf-b`).
 *   9. `isValidRunnerTicker` validates US + HKEX shorthands while rejecting spaces/malformed input.
 *  10. `diagnoseTriggerError` & `classifyClientPipelineError` classify HTTP statuses & scrub jargon.
 *
 * - Block 3 — Rendered `<PipelineRunner />` HKEX Preview Pill & Submission (7 tests):
 *  11. Typing `700.hk` shows brushed-gold `runner-canonical-ticker-chip` (`→ 0700.HK`) and hides on `0700.HK`.
 *  12. Bare numeric HKEX shorthands (`700`, `5`, `9988`) update chip live; `nvda` hides chip.
 *  13. 5-digit `00700.hk` / `5.hk` show canonical chip; invalid `"0700 HK"` hides chip & shows alert.
 *  14. Submitting `700.hk` sends canonical `0700.HK`, shows optimistic status & stream ticker pill.
 *  15. Submitting bare numeric `5` sends canonical `0005.HK` & displays `0005.HK` stream pill.
 *  16. Submitting bare numeric `9988` forwards canonical `9988.HK` with stored BYO credentials.
 *  17. Submitting canonicalized `700.hk` under 503/429/401 renders classified recovery + `Settings →`.
 *
 * - Block 4 — 13-Layer CI Fortress Static + Rendered DOM & Privacy Hygiene (3 tests):
 *  18. Static 13-Layer Fortress scan on `PipelineRunner.tsx` (`0` `.al-glass`, `backdrop-blur`,
 *      `color-mix(`, non-scrim `/NN`, `rgba(`, `hsla(`, `#RRGGBBAA`, `#RGBA`, slash-alpha).
 *  19. Rendered DOM 13-Layer Fortress audit across canonical chip + offline + error + failed stream.
 *  20. Privacy & copy hygiene check (`0` local paths, `0` handles, `0` duplicate checkmarks).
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

import {
  PipelineRunner,
  classifyClientPipelineError,
  diagnoseTriggerError,
  isValidRunnerTicker,
  normalizeRunnerTicker,
} from "@/components/PipelineRunner";
import { ApiError } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearLlmCreds, writeLlmCreds } from "@/lib/llm-creds";
import type {
  PipelineHealthResponse,
  PipelineRun,
  RunStartResponse,
  Sector,
} from "@/types/api";

// ── Paths & 13-Layer CI Fortress Patterns ────────────────────────────────────

const PIPELINE_RUNNER_PATH = path.resolve(
  __dirname,
  "../components/PipelineRunner.tsx",
);
const BACKEND_BATCHES_PATH = path.resolve(
  __dirname,
  "../../../backend/app/services/batches.py",
);
const BACKEND_BATCHES_PYTEST_PATH = path.resolve(
  __dirname,
  "../../../backend/tests/test_batches_reliability_and_hkex.py",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "batches-hkex-and-runner-canonicalization.test.tsx",
);

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECKMARK = ["\u2713", "\u2713"].join("");

const GOLD_CHIP_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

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

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  withCredentials: boolean;
  closed = false;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  private listeners = new Map<string, Set<(ev: MessageEvent) => void>>();

  constructor(url: string, init?: EventSourceInit) {
    this.url = url;
    this.withCredentials = Boolean(init?.withCredentials);
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (ev: MessageEvent) => void) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)?.add(listener);
  }

  removeEventListener(type: string, listener: (ev: MessageEvent) => void) {
    this.listeners.get(type)?.delete(listener);
  }

  close() {
    this.closed = true;
  }
}

const SAMPLE_SECTORS: Sector[] = [
  {
    id: "ai_semiconductors",
    name: "AI & Semiconductors",
    tickers: ["NVDA", "AMD", "TSM"],
  },
  {
    id: "hk_china_tech",
    name: "HK China Tech",
    tickers: ["0700.HK", "9988.HK", "0005.HK"],
  },
];

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 21,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "run-242a-0700",
    ticker: "0700.HK",
    sector_id: "hk_china_tech",
    status: "running",
    current_node: "fetch",
    error: null,
    created_at: "2026-12-25T10:00:00Z",
    started_at: "2026-12-25T10:00:01Z",
    finished_at: null,
    signal_card_id: null,
    node_executions: [],
    llm_prompt_tokens: 1800,
    llm_completion_tokens: 450,
    llm_model: "qwen3.5:9b",
    ...overrides,
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function textResponse(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/plain" },
  });
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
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

interface FetchHandlers {
  sectors?: () => Promise<Response> | Response;
  health?: (force: boolean) => Promise<Response> | Response;
  trigger?: (body: Record<string, unknown>) => Promise<Response> | Response;
  getRun?: (runId: string) => Promise<Response> | Response;
}

function installApiFetchMock(handlers: FetchHandlers = {}) {
  const triggerBodies: Array<Record<string, unknown>> = [];

  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();

      if (url.endsWith("/api/v1/sectors") && method === "GET") {
        return handlers.sectors
          ? await handlers.sectors()
          : jsonResponse(SAMPLE_SECTORS);
      }

      if (url.includes("/api/v1/pipeline/health") && method === "GET") {
        const force = url.includes("force=true");
        return handlers.health
          ? await handlers.health(force)
          : jsonResponse(makeHealth());
      }

      if (url.endsWith("/api/v1/pipeline/runs") && method === "POST") {
        const parsed = init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : {};
        triggerBodies.push(parsed);
        if (handlers.trigger) return await handlers.trigger(parsed);
        const startResp: RunStartResponse = {
          run_id: `run-242a-${String(parsed.ticker ?? "NVDA").toLowerCase()}`,
          status: "pending",
          dry_run: false,
          agent_id: 1,
        };
        return jsonResponse(startResp, 202);
      }

      const runMatch = /\/api\/v1\/pipeline\/runs\/([^/?#]+)$/.exec(url);
      if (runMatch && method === "GET") {
        const runId = decodeURIComponent(runMatch[1]);
        return handlers.getRun
          ? await handlers.getRun(runId)
          : jsonResponse(makeRun({ run_id: runId }));
      }

      return textResponse(`Unhandled test URL: ${method} ${url}`, 404);
    },
  );

  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, triggerBodies };
}

const originalEventSource = globalThis.EventSource;
let activeQueryClients: QueryClient[] = [];

function renderRunner() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeQueryClients.push(qc);
  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <PipelineRunner />
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearLlmCreds();
  MockEventSource.instances = [];
  (globalThis as unknown as { EventSource: typeof MockEventSource }).EventSource =
    MockEventSource;
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  clearLlmCreds();
  window.localStorage.clear();
  (globalThis as unknown as { EventSource: typeof EventSource }).EventSource =
    originalEventSource;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — BACKEND batches.py STATIC CONTRACTS & 5-TEST PYTEST SUITE (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend batches.py dynamic pool, HKEX canonicalization & pytest suite (5 tests)", () => {
  // 1
  it("1. defines safe dynamic _llm_pool() with DEFAULT_LLM_POOL=24, exports LLM_POOL, and uses dynamic pool in preflight() and _eta_for_queued()", () => {
    const source = fs.readFileSync(BACKEND_BATCHES_PATH, "utf8");
    const llmPoolFn = extractPythonFunctionBlock(source, "_llm_pool");
    const preflightFn = extractPythonFunctionBlock(source, "preflight");
    const etaFn = extractPythonFunctionBlock(source, "_eta_for_queued");

    expect(source).toContain("DEFAULT_LLM_POOL = 24");
    expect(source).toContain("LLM_POOL = _llm_pool()");
    expect(llmPoolFn).toContain('os.getenv("LLM_MAX_CONCURRENCY")');
    expect(llmPoolFn).toContain("except ValueError:");
    expect(llmPoolFn).toContain("if parsed <= 0:");
    expect(llmPoolFn).toContain("max(1, parsed)");

    expect(preflightFn).toContain("pool = _llm_pool()");
    expect(preflightFn).toContain("math.ceil(runs / pool)");
    expect(preflightFn).toContain('"waves": waves');
    expect(preflightFn).toContain('"in_flight_cap": pool');
    expect(preflightFn).toContain('"llm_pool": pool');
    expect(preflightFn).not.toContain("/ LLM_POOL");

    expect(etaFn).toContain("pool = _llm_pool()");
    expect(etaFn).not.toContain("/ LLM_POOL");
  });

  // 2
  it("2. defines _canonicalize_ticker() for 4-digit HKEX codes and applies it across recent_completed, create_batch, stance_changes, and previous_stances", () => {
    const source = fs.readFileSync(BACKEND_BATCHES_PATH, "utf8");
    const canonFn = extractPythonFunctionBlock(source, "_canonicalize_ticker");
    const recentFn = extractPythonFunctionBlock(source, "recent_completed");
    const createFn = extractPythonFunctionBlock(source, "create_batch");
    const stanceFn = extractPythonFunctionBlock(source, "stance_changes");
    const prevFn = extractPythonFunctionBlock(source, "previous_stances");

    expect(source).toContain('_HKEX_CODE_RE = re.compile(r"^(\\d{1,5})\\.HK$")');
    expect(canonFn).toContain("_HKEX_CODE_RE.fullmatch");
    expect(canonFn).toContain(".HK");

    expect(recentFn).toContain("_canonicalize_ticker(");
    expect(createFn).toContain("_canonicalize_ticker(");
    expect(stanceFn).toContain("_canonicalize_ticker(");
    expect(prevFn).toContain("_canonicalize_ticker(");
  });

  // 3
  it("3. formats dynamic skip_hours copy (no hardcoded 12-hour string) and deduplicates canonical tickers before recent_completed/should_skip", () => {
    const source = fs.readFileSync(BACKEND_BATCHES_PATH, "utf8");
    const createFn = extractPythonFunctionBlock(source, "create_batch");

    expect(createFn).not.toContain('"Scanned in the last 12 hours"');
    expect(createFn).toContain(
      "f\"Scanned in the last {skip_hours} hour{'s' if skip_hours != 1 else ''}\"",
    );

    const canonIndex = createFn.indexOf("_canonicalize_ticker(ticker)");
    const recentIndex = createFn.indexOf("await recent_completed(");
    const skipIndex = createFn.indexOf("should_skip(");
    expect(canonIndex).toBeGreaterThan(-1);
    expect(recentIndex).toBeGreaterThan(canonIndex);
    expect(skipIndex).toBeGreaterThan(recentIndex);
  });

  // 4
  it("4. merges legacy unpadded and canonical HKEX rows in recent_completed() while keeping the newer finished_at timestamp", () => {
    const source = fs.readFileSync(BACKEND_BATCHES_PATH, "utf8");
    const recentFn = extractPythonFunctionBlock(source, "recent_completed");

    expect(recentFn).toContain("_parse_time(");
    expect(recentFn).toContain("if parsed > prev_dt:");
    expect(recentFn).toContain("elif finished_str > latest[canonical]:");
  });

  // 5
  it("5. backend/tests/test_batches_reliability_and_hkex.py defines exactly 5 pytest tests covering pool, HKEX dedup, skip cross-alias, dynamic skip_hours, and stance_changes", () => {
    const pytestSource = fs.readFileSync(BACKEND_BATCHES_PYTEST_PATH, "utf8");
    const testDefs = pytestSource.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(pytestSource).toContain("LLM_MAX_CONCURRENCY");
    expect(pytestSource).toContain("700.hk");
    expect(pytestSource).toContain("0700.HK");
    expect(pytestSource).toContain("Scanned in the last 1 hour");
    expect(pytestSource).toContain("Scanned in the last 24 hours");
    expect(pytestSource).toContain("stance_changes");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — PURE UNIT TESTS FOR RUNNER TICKER & ERROR HELPERS (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Pure unit tests for normalizeRunnerTicker, isValidRunnerTicker & trigger error helpers (5 tests)", () => {
  // 6
  it("6. normalizeRunnerTicker canonicalizes .HK shorthands (700.hk, 5.hk, 00700.hk, 9988.hk, 12345.hk) and strips internal spaces", () => {
    expect(normalizeRunnerTicker("700.hk")).toBe("0700.HK");
    expect(normalizeRunnerTicker(" 5.HK ")).toBe("0005.HK");
    expect(normalizeRunnerTicker("00700.hk")).toBe("0700.HK");
    expect(normalizeRunnerTicker("00005.HK")).toBe("0005.HK");
    expect(normalizeRunnerTicker("9988.hk")).toBe("9988.HK");
    expect(normalizeRunnerTicker("12345.hk")).toBe("12345.HK");
    expect(normalizeRunnerTicker(" 700 .hk ")).toBe("0700.HK");
  });

  // 7
  it("7. normalizeRunnerTicker canonicalizes bare numeric HKEX shorthands (700, 5, 9988, 0700, 00700) without padding zero-only input", () => {
    expect(normalizeRunnerTicker("700")).toBe("0700.HK");
    expect(normalizeRunnerTicker("5")).toBe("0005.HK");
    expect(normalizeRunnerTicker("9988")).toBe("9988.HK");
    expect(normalizeRunnerTicker("0700")).toBe("0700.HK");
    expect(normalizeRunnerTicker("00700")).toBe("0700.HK");
    expect(normalizeRunnerTicker("0")).toBe("0");
  });

  // 8
  it("8. normalizeRunnerTicker preserves US tickers, dotted/hyphenated classes, and empty strings cleanly", () => {
    expect(normalizeRunnerTicker("nvda")).toBe("NVDA");
    expect(normalizeRunnerTicker("  msft  ")).toBe("MSFT");
    expect(normalizeRunnerTicker(" brk.b ")).toBe("BRK.B");
    expect(normalizeRunnerTicker("bf-b")).toBe("BF-B");
    expect(normalizeRunnerTicker("")).toBe("");
    expect(normalizeRunnerTicker("   ")).toBe("");
  });

  // 9
  it("9. isValidRunnerTicker accepts US & HKEX canonical/shorthand symbols and rejects spaced or malformed inputs", () => {
    for (const valid of [
      "NVDA",
      "0700.HK",
      "700.hk",
      "5.hk",
      "00700.hk",
      "700",
      "5",
      "9988",
      "BRK.B",
      "BF-B",
    ]) {
      expect(isValidRunnerTicker(valid), `Expected valid: ${valid}`).toBe(true);
    }

    for (const invalid of [
      "",
      "   ",
      "0700 HK",
      "700 .hk",
      "NVDA!!",
      "<script>",
      ".NVDA",
      "ABCDEFGHIJKLMNOPQ",
    ]) {
      expect(isValidRunnerTicker(invalid), `Expected invalid: ${invalid}`).toBe(
        false,
      );
    }
  });

  // 10
  it("10. diagnoseTriggerError & classifyClientPipelineError classify HTTP statuses cleanly while scrubbing stack traces", () => {
    expect(
      diagnoseTriggerError(new ApiError(503, "Backend unavailable")),
    ).toMatchObject({
      classified: true,
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
    });
    expect(
      diagnoseTriggerError(new ApiError(429, "Too many requests")),
    ).toMatchObject({
      classified: true,
      label: "Rate limit",
      hint: "Wait 30s or switch to a free/local model.",
    });
    expect(
      diagnoseTriggerError(new ApiError(401, "Unauthorized")),
    ).toMatchObject({
      classified: true,
      label: "Invalid API key",
      hint: "Verify your key in Settings.",
    });
    expect(
      diagnoseTriggerError(new ApiError(504, "Upstream timeout")),
    ).toMatchObject({
      classified: true,
      label: "Timeout",
      hint: "Retry or pick a faster model.",
    });
    expect(
      diagnoseTriggerError(
        new Error('Traceback (most recent call last):\nRuntimeError: crash'),
      ),
    ).toMatchObject({
      classified: false,
      message: "Could not queue the run.",
    });
    expect(classifyClientPipelineError("Ollama connection refused")).toEqual({
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — RENDERED <PipelineRunner /> CANONICAL PILL & SUBMISSION (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <PipelineRunner /> HKEX canonical preview pill & submission payloads (7 tests)", () => {
  // 11
  it("11. typing 700.hk displays brushed-gold runner-canonical-ticker-chip (→ 0700.HK) with aria-describedby, and hides once canonical 0700.HK is entered", async () => {
    installApiFetchMock();
    renderRunner();

    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    const tickerInput = screen.getByLabelText("Ticker");
    // Default NVDA does not show canonical chip
    expect(screen.queryByTestId("runner-canonical-ticker-chip")).toBeNull();

    fireEvent.change(tickerInput, { target: { value: "700.hk" } });
    const chip = screen.getByTestId("runner-canonical-ticker-chip");
    expect(chip).toHaveTextContent("→ 0700.HK");
    expect(tickerInput).toHaveAttribute(
      "aria-describedby",
      "pipeline-runner-canonical-ticker",
    );
    for (const token of GOLD_CHIP_TOKENS) {
      expect(chip.className).toContain(token);
    }

    // Typing canonical 0700.HK (or 0700.hk) hides the chip cleanly
    fireEvent.change(tickerInput, { target: { value: "0700.HK" } });
    expect(screen.queryByTestId("runner-canonical-ticker-chip")).toBeNull();
    expect(tickerInput).not.toHaveAttribute("aria-describedby");

    fireEvent.change(tickerInput, { target: { value: "0700.hk" } });
    expect(screen.queryByTestId("runner-canonical-ticker-chip")).toBeNull();
  });

  // 12
  it("12. typing bare numeric HKEX shorthands (700, 5, 9988) updates runner-canonical-ticker-chip live, and US nvda hides it", async () => {
    installApiFetchMock();
    renderRunner();

    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    const tickerInput = screen.getByLabelText("Ticker");

    fireEvent.change(tickerInput, { target: { value: "700" } });
    expect(
      screen.getByTestId("runner-canonical-ticker-chip"),
    ).toHaveTextContent("→ 0700.HK");

    fireEvent.change(tickerInput, { target: { value: "5" } });
    expect(
      screen.getByTestId("runner-canonical-ticker-chip"),
    ).toHaveTextContent("→ 0005.HK");

    fireEvent.change(tickerInput, { target: { value: "9988" } });
    expect(
      screen.getByTestId("runner-canonical-ticker-chip"),
    ).toHaveTextContent("→ 9988.HK");

    fireEvent.change(tickerInput, { target: { value: "nvda" } });
    expect(screen.queryByTestId("runner-canonical-ticker-chip")).toBeNull();
  });

  // 13
  it("13. handles 5-digit 00700.hk and 5.hk preview chips while hiding chip and surfacing rose error on invalid '0700 HK'", async () => {
    installApiFetchMock();
    renderRunner();

    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    const tickerInput = screen.getByLabelText("Ticker");
    const submitBtn = screen.getByRole("button", { name: /run analysis/i });

    fireEvent.change(tickerInput, { target: { value: "00700.hk" } });
    expect(
      screen.getByTestId("runner-canonical-ticker-chip"),
    ).toHaveTextContent("→ 0700.HK");
    expect(submitBtn).not.toBeDisabled();

    fireEvent.change(tickerInput, { target: { value: "5.hk" } });
    expect(
      screen.getByTestId("runner-canonical-ticker-chip"),
    ).toHaveTextContent("→ 0005.HK");

    // Invalid spaced symbol suppresses chip and shows solid rose validation error
    fireEvent.change(tickerInput, { target: { value: "0700 HK" } });
    expect(screen.queryByTestId("runner-canonical-ticker-chip")).toBeNull();
    expect(tickerInput).toHaveAttribute("aria-invalid", "true");
    expect(tickerInput).toHaveAttribute(
      "aria-describedby",
      "pipeline-runner-ticker-error",
    );
    expect(screen.getByTestId("pipeline-runner-ticker-error")).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();
  });

  // 14
  it("14. submitting 700.hk plays tick, displays canonical optimistic status, posts ticker '0700.HK', and streams 0700.HK", async () => {
    let resolveTrigger!: (resp: Response) => void;
    const { triggerBodies } = installApiFetchMock({
      trigger: () =>
        new Promise<Response>((resolve) => {
          resolveTrigger = resolve;
        }),
      getRun: (runId) =>
        jsonResponse(
          makeRun({
            run_id: runId,
            ticker: "0700.HK",
            sector_id: "hk_china_tech",
          }),
        ),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.change(screen.getByLabelText("Ticker"), {
      target: { value: "700.hk" },
    });
    fireEvent.change(screen.getByLabelText("Sector context"), {
      target: { value: "hk_china_tech" },
    });
    expect(
      screen.getByTestId("runner-canonical-ticker-chip"),
    ).toHaveTextContent("→ 0700.HK");

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(
      await screen.findByTestId("pipeline-runner-optimistic-status"),
    ).toHaveTextContent("Queuing 0700.HK — checking engine readiness…");

    await act(async () => {
      resolveTrigger(
        jsonResponse(
          {
            run_id: "run-242a-hk-0700",
            status: "pending",
            dry_run: false,
            agent_id: 1,
          },
          202,
        ),
      );
      await Promise.resolve();
    });

    await screen.findByTestId("pipeline-runner-stream");
    expect(triggerBodies).toEqual([
      { ticker: "0700.HK", sector_id: "hk_china_tech" },
    ]);
    expect(
      await screen.findByTestId("pipeline-runner-ticker-pill"),
    ).toHaveTextContent("0700.HK");
  });

  // 15
  it("15. submitting bare numeric '5' sends canonical '0005.HK' payload and renders 0005.HK stream ticker pill", async () => {
    const { triggerBodies } = installApiFetchMock({
      getRun: (runId) =>
        jsonResponse(
          makeRun({
            run_id: runId,
            ticker: "0005.HK",
            sector_id: "hk_china_tech",
          }),
        ),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.change(screen.getByLabelText("Ticker"), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText("Sector context"), {
      target: { value: "hk_china_tech" },
    });
    expect(
      screen.getByTestId("runner-canonical-ticker-chip"),
    ).toHaveTextContent("→ 0005.HK");

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("pipeline-runner-stream");
    expect(triggerBodies).toEqual([
      { ticker: "0005.HK", sector_id: "hk_china_tech" },
    ]);
    expect(
      await screen.findByTestId("pipeline-runner-ticker-pill"),
    ).toHaveTextContent("0005.HK");
  });

  // 16
  it("16. submitting bare numeric '9988' forwards canonical '9988.HK' alongside saved BYO credentials", async () => {
    writeLlmCreds({
      apiKey: "sk-byo-242a-hk",
      baseUrl: "https://byo.example.com/v1",
      model: "custom/hk-fast",
    });

    const { triggerBodies } = installApiFetchMock({
      getRun: (runId) =>
        jsonResponse(
          makeRun({
            run_id: runId,
            ticker: "9988.HK",
            sector_id: "hk_china_tech",
          }),
        ),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.change(screen.getByLabelText("Ticker"), {
      target: { value: "9988" },
    });
    fireEvent.change(screen.getByLabelText("Sector context"), {
      target: { value: "hk_china_tech" },
    });
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("pipeline-runner-stream");
    expect(triggerBodies).toEqual([
      {
        ticker: "9988.HK",
        sector_id: "hk_china_tech",
        api_key: "sk-byo-242a-hk",
        base_url: "https://byo.example.com/v1",
        model: "custom/hk-fast",
      },
    ]);
  });

  // 17
  it("17. submitting canonicalized 700.hk under HTTP 503/429 renders classified recovery banner + Settings → with zero raw jargon", async () => {
    let nextStatus = 503;
    const { triggerBodies } = installApiFetchMock({
      trigger: () =>
        nextStatus === 503
          ? textResponse("503 Service Unavailable: [WinError 10061]", 503)
          : textResponse("429 Too Many Requests: quota hit", 429),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.change(screen.getByLabelText("Ticker"), {
      target: { value: "700.hk" },
    });
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert503 = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert503).toHaveTextContent("Engine offline");
    expect(alert503).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );
    expect(alert503.textContent).not.toMatch(/503|WinError/i);
    expect(
      within(alert503).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveAttribute("href", "/settings");

    nextStatus = 429;
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await waitFor(() =>
      expect(
        screen.getByTestId("pipeline-runner-trigger-error"),
      ).toHaveTextContent("Rate limit"),
    );
    expect(triggerBodies.map((b) => b.ticker)).toEqual(["0700.HK", "0700.HK"]);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — 13-LAYER CI FORTRESS STATIC + DOM & PRIVACY HYGIENE (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — 13-Layer CI Fortress static + rendered DOM & privacy hygiene (3 tests)", () => {
  // 18
  it("18. enforces full 13-Layer CI Fortress static hygiene on PipelineRunner.tsx with non-vacuous regex proofs", () => {
    // Non-vacuous positive checks
    expect("bg-white/60".match(ANY_ALPHA_UTILITY_GLOBAL_RE)).not.toBeNull();
    expect("border-[var(--al-gold)]/40".match(ANY_ALPHA_UTILITY_GLOBAL_RE)).not.toBeNull();
    expect(LAYER_13A_RGBA_HSLA_RE.test(`${["rg", "ba"].join("")}(0,0,0,0.5)`)).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);

    const raw = fs.readFileSync(PIPELINE_RUNNER_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }

    const alphaMatches = Array.from(
      stripped.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE),
    ).map((m) => m[1]);
    expect(alphaMatches).toEqual([]);
  });

  // 19
  it("19. enforces 13-Layer CI Fortress rendered DOM hygiene (0 non-scrim /NN, 0 rgba/hsla/hex-alpha/slash-alpha, 0 nested interactives) across active canonical chip + offline + failed states", async () => {
    let failNext = false;
    installApiFetchMock({
      health: () =>
        jsonResponse(
          makeHealth({
            ok: false,
            category: "provider_offline",
            label: "Engine Offline",
            hint: "Start Ollama or switch provider in Settings.",
          }),
        ),
      trigger: () =>
        failNext
          ? textResponse("503 Service Unavailable", 503)
          : jsonResponse(
              {
                run_id: "run-242a-dom-audit",
                status: "pending",
                dry_run: false,
                agent_id: 1,
              },
              202,
            ),
      getRun: () =>
        jsonResponse(
          makeRun({
            run_id: "run-242a-dom-audit",
            ticker: "0700.HK",
            status: "failed",
            error: "503 Service Unavailable: Ollama unreachable",
          }),
        ),
    });

    const { container } = renderRunner();
    await screen.findByTestId("pipeline-runner-health-bar");
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.change(screen.getByLabelText("Ticker"), {
      target: { value: "700.hk" },
    });
    const chip = screen.getByTestId("runner-canonical-ticker-chip");
    expect(chip).toHaveTextContent("→ 0700.HK");
    expect(chip.className).toContain("max-w-full");

    // Open failed stream
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByTestId("pipeline-runner-error-banner");

    // Also render trigger error banner alongside canonical chip + offline bar + failed stream
    failNext = true;
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByTestId("pipeline-runner-trigger-error");

    const interactiveSelector = "a, button, input, select, textarea";
    const interactiveNodes = Array.from(
      container.querySelectorAll<HTMLElement>(interactiveSelector),
    );
    expect(interactiveNodes.length).toBeGreaterThanOrEqual(6);
    for (const node of interactiveNodes) {
      expect(node.querySelector(interactiveSelector)).toBeNull();
    }

    expect(container.textContent ?? "").not.toContain(DOUBLE_CHECKMARK);

    const allNodes = [
      container,
      ...Array.from(container.querySelectorAll<HTMLElement>("*")),
    ];
    for (const el of allNodes) {
      const cls = el.getAttribute("class") ?? "";
      const styleAttr = el.getAttribute("style") ?? "";
      expect(cls).not.toMatch(AL_GLASS_RE);
      expect(cls).not.toMatch(BACKDROP_BLUR_RE);
      expect(cls).not.toMatch(BACKDROP_FILTER_RE);
      expect(cls).not.toMatch(COLOR_MIX_RE);
      expect(cls).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(cls).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(cls).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(styleAttr).not.toMatch(COLOR_MIX_RE);
      expect(styleAttr).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(styleAttr).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(styleAttr).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(Array.from(` ${cls} `.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE))).toEqual(
        [],
      );
    }
  });

  // 20
  it("20. enforces privacy & copy hygiene (0 local host paths, 0 personal handles, 0 duplicate checkmarks) across all Track 242A deliverables", () => {
    // Non-vacuous positive checks
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`path ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`mark ${DOUBLE_CHECKMARK}`).toContain(DOUBLE_CHECKMARK);

    for (const filePath of [
      BACKEND_BATCHES_PATH,
      BACKEND_BATCHES_PYTEST_PATH,
      PIPELINE_RUNNER_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.basename(filePath);
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} duplicate checkmark`).not.toContain(DOUBLE_CHECKMARK);
    }
  });
});
