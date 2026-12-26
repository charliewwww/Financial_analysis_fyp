/**
 * Cycle 245 — Track 245A (`363rd` Vitest Suite, EXACTLY `20` tests):
 * Backend `runner.py` Prediction Hardening & HKEX Canonicalization Contracts +
 * `<PipelineRunner />` Offline Trigger Error Diagnosis (`502`/`503`, `llm_health`,
 * `preflight`, `Failed to fetch`, `NetworkError`, `Load failed`, `ECONNRESET`,
 * `cannot connect`, and generic-error + offline-health fallback) + Non-Nested
 * `Settings →` Recovery Link + Full 13-Layer CI Fortress Compliance.
 *
 * - Block 1 — Backend `runner.py` Static Contracts & 5-Test Pytest Suite (5 tests):
 *   1. Imports `_canonicalize_ticker` & `_is_valid_price` from `prediction_resolver`
 *      and defines `_finite_real_or_none` rejecting `bool`/`NaN`/`Inf`.
 *   2. `_prediction_rows_from_state()` canonicalizes `primary`, `ai_by_ticker`, and
 *      snapshot `ticker`, validates price via `_is_valid_price`, and stores `float`.
 *   3. `_prediction_rows_from_state()` sanitizes `change_1w_at_report`, `probability_up`
 *      (clamped `[0.0, 1.0]`), `expected_move_pct`, and `stop_price` across horizon &
 *      standard paths.
 *   4. `_maybe_autogenerate_verdict()` canonicalizes `symbol = _canonicalize_ticker(ticker)`.
 *   5. `backend/tests/test_runner_prediction_hardening.py` defines exactly 5 pytest tests.
 *
 * - Block 2 — Pure Unit Tests for `diagnoseTriggerError(err, health?)` & Helpers (6 tests):
 *   6. Classifies HTTP `502` & `503` (ApiError status & message) as `Engine offline`.
 *   7. Classifies `llm_health` & `preflight` signals as `Engine offline` (preserving Timeout
 *      on `preflight timed out`).
 *   8. Classifies transport/proxy signals (`Failed to fetch`, `NetworkError`, `Load failed`,
 *      `ECONNRESET`, `cannot connect`) as `Engine offline`.
 *   9. Classifies generic/unclassified errors (`Could not queue the run.`, empty, generic `500`,
 *      scrubbed JSON) as `Engine offline · <hint>` when `health.ready === false` or `health.ok === false`.
 *  10. Preserves 100% 1-arg & online-health compatibility (keeps specific readable text,
 *      scrubs stack traces, classifies `401`/`403`/`429`/`504`).
 *  11. Preserves HKEX (`700.hk -> 0700.HK`, `5 -> 0005.HK`) & US ticker helpers.
 *
 * - Block 3 — Rendered `<PipelineRunner />` Offline Trigger Recovery & HKEX Submit (6 tests):
 *  12. Offline health (`ok: false`) + generic HTTP `500` trigger failure renders
 *      `"Engine offline"` + `Settings →` instead of `"Could not queue the run."`.
 *  13. HTTP `502` Bad Gateway trigger failure renders `"Engine offline"` + `Settings →`
 *      with zero raw HTTP jargon.
 *  14. Network `TypeError("Failed to fetch")` & `400 {"detail":"llm_health preflight failed"}`
 *      render `"Engine offline"` + `Settings →` with zero raw jargon.
 *  15. Custom offline `health.hint` flows cleanly into `pipeline-runner-trigger-error`
 *      when trigger fails generically while engine is offline.
 *  16. HKEX `700.hk` canonical chip (`→ 0700.HK`), canonical submission payload, and
 *      offline trigger error recovery while preserving canonical `"0700.HK"` payload.
 *  17. Non-nested `Settings →` link (`closest("button") === null`), print-hide classes,
 *      and `390×844` mobile wrapping on trigger error callout.
 *
 * - Block 4 — 13-Layer CI Fortress Static + Rendered DOM & Privacy Hygiene (3 tests):
 *  18. Static 13-Layer CI Fortress scan on `PipelineRunner.tsx` with non-vacuous proofs.
 *  19. Rendered DOM 13-Layer CI Fortress audit across offline bar + `700.hk` chip +
 *      classified offline trigger error (`0` nested interactives, `0` non-scrim alpha).
 *  20. Privacy & copy hygiene across all 4 Track 245A deliverables.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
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
import { clearLlmCreds } from "@/lib/llm-creds";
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
const BACKEND_RUNNER_PATH = path.resolve(
  __dirname,
  "../../../backend/app/pipeline/runner.py",
);
const BACKEND_RUNNER_PYTEST_PATH = path.resolve(
  __dirname,
  "../../../backend/tests/test_runner_prediction_hardening.py",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "runner-prediction-hardening-and-offline-trigger.test.tsx",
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
    latency_ms: 19,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "run-245a-0700",
    ticker: "0700.HK",
    sector_id: "hk_china_tech",
    status: "running",
    current_node: "fetch",
    error: null,
    created_at: "2026-12-25T12:00:00Z",
    started_at: "2026-12-25T12:00:01Z",
    finished_at: null,
    signal_card_id: null,
    node_executions: [],
    llm_prompt_tokens: 1200,
    llm_completion_tokens: 300,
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
          run_id: `run-245a-${String(parsed.ticker ?? "NVDA").toLowerCase()}`,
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
// BLOCK 1 — BACKEND runner.py HARDENING & PYTEST CONTRACTS (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend runner.py prediction hardening & pytest contracts (5 tests)", () => {
  // 1
  it("1. imports _canonicalize_ticker & _is_valid_price from prediction_resolver and defines _finite_real_or_none rejecting bool/NaN/Inf", () => {
    const source = fs.readFileSync(BACKEND_RUNNER_PATH, "utf8");
    const finiteFn = extractPythonFunctionBlock(source, "_finite_real_or_none");

    expect(source).toContain("from app.services.prediction_resolver import");
    expect(source).toContain("_canonicalize_ticker");
    expect(source).toContain("_is_valid_price");
    expect(source).toContain("import math");
    expect(finiteFn).toContain("isinstance(value, bool)");
    expect(finiteFn).toContain("math.isfinite(");
  });

  // 2
  it("2. _prediction_rows_from_state() canonicalizes primary, ai_by_ticker, and price tickers and validates prices via _is_valid_price", () => {
    const source = fs.readFileSync(BACKEND_RUNNER_PATH, "utf8");
    const fn = extractPythonFunctionBlock(source, "_prediction_rows_from_state");

    expect(fn).toContain("primary = _canonicalize_ticker(primary_ticker)");
    expect(fn).toContain('_canonicalize_ticker(pred.get("ticker"))');
    expect(fn).toContain('_canonicalize_ticker(price.get("ticker"))');
    expect(fn).toContain("_is_valid_price(price_val)");
    expect(fn).toContain("float(price_val)");
    expect(fn).not.toContain('not price.get("price")');
  });

  // 3
  it("3. _prediction_rows_from_state() sanitizes change_1w_at_report, probability_up, expected_move_pct, and stop_price", () => {
    const source = fs.readFileSync(BACKEND_RUNNER_PATH, "utf8");
    const fn = extractPythonFunctionBlock(source, "_prediction_rows_from_state");
    const probFn = extractPythonFunctionBlock(source, "_sanitize_probability");
    const stopFn = extractPythonFunctionBlock(source, "_positive_price_or_none");

    expect(probFn).toContain("_finite_real_or_none");
    expect(probFn).toContain("max(0.0, min(1.0,");
    expect(stopFn).toContain("_is_valid_price(value)");

    expect(fn).toContain('_finite_real_or_none(price.get("change_1w_pct"))');
    expect(fn).toContain('_finite_real_or_none(ai.get("expected_move_pct"))');
    expect(fn).toContain("_sanitize_probability(");
    expect(fn).toContain("_positive_price_or_none(");
  });

  // 4
  it("4. _maybe_autogenerate_verdict() canonicalizes ticker via _canonicalize_ticker instead of raw ticker.upper()", () => {
    const source = fs.readFileSync(BACKEND_RUNNER_PATH, "utf8");
    const fn = extractPythonFunctionBlock(source, "_maybe_autogenerate_verdict");

    expect(fn).toContain("symbol = _canonicalize_ticker(ticker)");
    expect(fn).not.toContain("symbol = ticker.upper()");
  });

  // 5
  it("5. backend/tests/test_runner_prediction_hardening.py defines exactly 5 pytest tests covering all Cycle 245A runner contracts", () => {
    const pytestSource = fs.readFileSync(BACKEND_RUNNER_PYTEST_PATH, "utf8");
    const testDefs =
      pytestSource.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(pytestSource).toContain("700.hk");
    expect(pytestSource).toContain("0700.HK");
    expect(pytestSource).toContain("_prediction_rows_from_state");
    expect(pytestSource).toContain("_maybe_autogenerate_verdict");
    expect(pytestSource).toContain("generate_verdict");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — PURE UNIT TESTS FOR diagnoseTriggerError & HELPERS (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Pure unit tests for diagnoseTriggerError(err, health?) & helpers (6 tests)", () => {
  // 6
  it("6. classifies HTTP 502 and 503 trigger errors (ApiError status & message) as Engine offline", () => {
    for (const err of [
      new ApiError(502, "The server hit a problem completing this request."),
      new ApiError(503, "The server hit a problem completing this request."),
      new Error("HTTP 502 Bad Gateway"),
      new Error("503 Service Unavailable"),
      { status: 502, detail: "Upstream proxy unavailable" },
    ]) {
      expect(diagnoseTriggerError(err)).toEqual({
        classified: true,
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
        message:
          "Engine offline · Start Ollama or switch provider in Settings.",
      });
    }
  });

  // 7
  it("7. classifies llm_health and preflight failures as Engine offline while keeping preflight timeout as Timeout", () => {
    for (const err of [
      new Error("llm_health check returned unhealthy"),
      new ApiError(400, '{"detail":"llm_health unavailable"}'),
      new Error("Preflight check failed before queuing run"),
      new ApiError(400, '{"detail":"LLM preflight rejected request"}'),
    ]) {
      expect(diagnoseTriggerError(err)).toMatchObject({
        classified: true,
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
      });
    }

    expect(
      diagnoseTriggerError(new Error("Preflight check timed out after 5s")),
    ).toMatchObject({
      classified: true,
      label: "Timeout",
      hint: "Retry or pick a faster model.",
    });
  });

  // 8
  it("8. classifies Failed to fetch, NetworkError, Load failed, ECONNRESET, and cannot connect as Engine offline", () => {
    for (const msg of [
      "Failed to fetch",
      "TypeError: NetworkError when attempting to fetch resource.",
      "Load failed",
      "read ECONNRESET",
      "Cannot connect to host 127.0.0.1:11434",
    ]) {
      expect(classifyClientPipelineError(msg)).toEqual({
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
      });
      expect(diagnoseTriggerError(new TypeError(msg))).toMatchObject({
        classified: true,
        label: "Engine offline",
        message:
          "Engine offline · Start Ollama or switch provider in Settings.",
      });
    }
  });

  // 9
  it("9. classifies unclassified/generic errors as Engine offline · <hint> whenever health.ready === false or health.ok === false", () => {
    const customHint = "Start local Ollama or switch to OpenRouter in Settings.";

    expect(
      diagnoseTriggerError(new Error("Could not queue the run."), {
        ready: false,
        hint: customHint,
      }),
    ).toEqual({
      classified: true,
      label: "Engine offline",
      hint: customHint,
      message: `Engine offline · ${customHint}`,
    });

    expect(
      diagnoseTriggerError(new Error(""), { ready: false }),
    ).toEqual({
      classified: true,
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
      message: "Engine offline · Start Ollama or switch provider in Settings.",
    });

    expect(
      diagnoseTriggerError(
        new ApiError(
          500,
          "The server hit a problem completing this request. Please try again shortly.",
        ),
        { ok: false, hint: customHint },
      ),
    ).toEqual({
      classified: true,
      label: "Engine offline",
      hint: customHint,
      message: `Engine offline · ${customHint}`,
    });

    expect(
      diagnoseTriggerError(new Error('{"detail":"unhandled error"}'), {
        ok: false,
      }),
    ).toMatchObject({
      classified: true,
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
    });
  });

  // 10
  it("10. preserves 1-arg and online-health compatibility for readable non-offline errors, scrubbed tracebacks, and 401/403/429/504", () => {
    expect(diagnoseTriggerError(new Error("Worker queue saturated"))).toEqual({
      classified: false,
      label: "Run failed",
      hint: "Retry or check Engine Health in Settings.",
      message: "Worker queue saturated",
    });

    expect(
      diagnoseTriggerError(new Error("Could not queue the run."), {
        ok: true,
        ready: true,
      }),
    ).toMatchObject({
      classified: false,
      message: "Could not queue the run.",
    });

    expect(
      diagnoseTriggerError(
        new Error('Traceback (most recent call last):\nRuntimeError: crash'),
      ),
    ).toMatchObject({
      classified: false,
      message: "Could not queue the run.",
    });

    expect(diagnoseTriggerError(new ApiError(401, "Unauthorized"))).toMatchObject({
      classified: true,
      label: "Invalid API key",
    });
    expect(diagnoseTriggerError(new ApiError(429, "Quota reached"))).toMatchObject({
      classified: true,
      label: "Rate limit",
    });
    expect(diagnoseTriggerError(new ApiError(504, "Upstream slow"))).toMatchObject({
      classified: true,
      label: "Timeout",
    });
  });

  // 11
  it("11. preserves HKEX (700.hk -> 0700.HK, 5 -> 0005.HK) and US ticker canonicalization helpers", () => {
    expect(normalizeRunnerTicker("700.hk")).toBe("0700.HK");
    expect(normalizeRunnerTicker("5")).toBe("0005.HK");
    expect(normalizeRunnerTicker("nvda")).toBe("NVDA");
    expect(isValidRunnerTicker("700.hk")).toBe(true);
    expect(isValidRunnerTicker("0700.HK")).toBe(true);
    expect(isValidRunnerTicker("0700 HK")).toBe(false);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — RENDERED <PipelineRunner /> OFFLINE TRIGGER RECOVERY (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <PipelineRunner /> offline trigger recovery & HKEX canonical submit (6 tests)", () => {
  // 12
  it("12. clicking Run analysis while health is offline and POST returns generic HTTP 500 renders Engine offline + Settings → instead of 'Could not queue the run.'", async () => {
    installApiFetchMock({
      health: () =>
        jsonResponse(
          makeHealth({
            ok: false,
            category: "provider_offline",
            label: "Engine offline",
            hint: "Start Ollama or switch provider in Settings.",
          }),
        ),
      trigger: () => textResponse("Internal Server Error", 500),
    });

    renderRunner();
    await screen.findByTestId("pipeline-runner-health-bar");
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("Engine offline");
    expect(alert).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );
    expect(alert.textContent).not.toContain("Could not queue the run.");
    expect(alert.textContent).not.toMatch(/500|Internal Server Error/i);

    const settingsLink = within(alert).getByTestId(
      "pipeline-runner-trigger-error-settings",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.closest("button")).toBeNull();
  });

  // 13
  it("13. clicking Run analysis when POST returns HTTP 502 Bad Gateway renders Engine offline + Settings → with zero raw HTTP jargon", async () => {
    installApiFetchMock({
      trigger: () => textResponse("502 Bad Gateway", 502),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveTextContent("Engine offline");
    expect(alert).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );
    expect(alert.textContent).not.toMatch(/502|Bad Gateway/i);
    expect(
      within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveAttribute("href", "/settings");
  });

  // 14
  it("14. clicking Run analysis on TypeError('Failed to fetch') or 400 llm_health/preflight JSON renders Engine offline + Settings →", async () => {
    let mode: "network" | "preflight" = "network";
    installApiFetchMock({
      trigger: () => {
        if (mode === "network") {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
        return jsonResponse({ detail: "llm_health preflight failed" }, 400);
      },
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const netAlert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(netAlert).toHaveTextContent("Engine offline");
    expect(netAlert).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );
    expect(netAlert.textContent).not.toContain("Failed to fetch");

    mode = "preflight";
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await waitFor(() => {
      const alert = screen.getByTestId("pipeline-runner-trigger-error");
      expect(alert).toHaveTextContent("Engine offline");
      expect(alert.textContent).not.toContain("llm_health");
      expect(
        within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
      ).toHaveAttribute("href", "/settings");
    });
  });

  // 15
  it("15. surfaces custom offline health hint cleanly in pipeline-runner-trigger-error when trigger fails generically", async () => {
    const customHint = "Start local Ollama on port 11434 or switch provider in Settings.";
    installApiFetchMock({
      health: () =>
        jsonResponse(
          makeHealth({
            ok: false,
            category: "provider_offline",
            label: "Engine offline",
            hint: customHint,
          }),
        ),
      trigger: () => jsonResponse({ detail: "Unexpected backend error" }, 400),
    });

    renderRunner();
    await screen.findByTestId("pipeline-runner-health-bar");
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveTextContent("Engine offline");
    expect(alert).toHaveTextContent(customHint);
    expect(alert.textContent).not.toContain("Could not queue the run.");
    expect(
      within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveAttribute("href", "/settings");
  });

  // 16
  it("16. submits HKEX 700.hk canonically as 0700.HK and classifies offline trigger failure cleanly while preserving canonical payload", async () => {
    let failOffline = true;
    const { triggerBodies } = installApiFetchMock({
      health: () =>
        jsonResponse(
          makeHealth({
            ok: false,
            category: "provider_offline",
            label: "Engine offline",
            hint: "Start Ollama or switch provider in Settings.",
          }),
        ),
      trigger: () =>
        failOffline
          ? textResponse("Internal Server Error", 500)
          : jsonResponse(
              {
                run_id: "run-245a-hk-0700",
                status: "pending",
                dry_run: false,
                agent_id: 1,
              },
              202,
            ),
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
    await screen.findByTestId("pipeline-runner-health-bar");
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
    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveTextContent("Engine offline");
    expect(triggerBodies).toEqual([
      { ticker: "0700.HK", sector_id: "hk_china_tech" },
    ]);

    failOffline = false;
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByTestId("pipeline-runner-stream");
    expect(
      await screen.findByTestId("pipeline-runner-ticker-pill"),
    ).toHaveTextContent("0700.HK");
  });

  // 17
  it("17. enforces non-nested Settings → link, print-hide classes, and mobile 390x844 overflow wrapping on trigger error callout", async () => {
    installApiFetchMock({
      health: () =>
        jsonResponse(
          makeHealth({
            ok: false,
            label: "Engine offline",
            hint: "Start Ollama or switch provider in Settings.",
          }),
        ),
      trigger: () => textResponse("502 Bad Gateway", 502),
    });

    renderRunner();
    await screen.findByTestId("pipeline-runner-health-bar");
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    const settingsLink = within(alert).getByTestId(
      "pipeline-runner-trigger-error-settings",
    );

    expect(alert.className).toContain("min-w-0");
    expect(alert.className).toContain("max-w-full");
    expect(alert.className).toContain("flex-wrap");
    expect(alert.className).toContain("bg-rose-50");
    expect(alert.className).toContain("dark:bg-[#2c1419]");

    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink.closest("button")).toBeNull();
    expect(settingsLink.querySelector("button, a")).toBeNull();
    expect(settingsLink.className).toContain("al-print-hide");
    expect(settingsLink.className).toContain("print:hidden");
    expect(settingsLink.className).toContain("max-w-full");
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
    expect(
      "border-[var(--al-gold)]/40".match(ANY_ALPHA_UTILITY_GLOBAL_RE),
    ).not.toBeNull();
    expect(
      LAYER_13A_RGBA_HSLA_RE.test(`${["rg", "ba"].join("")}(0,0,0,0.5)`),
    ).toBe(true);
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
  it("19. enforces 13-Layer CI Fortress rendered DOM hygiene across offline health bar, 700.hk canonical chip, and offline trigger error", async () => {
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
      trigger: () => textResponse("Internal Server Error", 500),
    });

    const { container } = renderRunner();
    await screen.findByTestId("pipeline-runner-health-bar");
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.change(screen.getByLabelText("Ticker"), {
      target: { value: "700.hk" },
    });
    expect(
      screen.getByTestId("runner-canonical-ticker-chip"),
    ).toHaveTextContent("→ 0700.HK");

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByTestId("pipeline-runner-trigger-error");

    const interactiveSelector = "a, button, input, select, textarea";
    const interactiveNodes = Array.from(
      container.querySelectorAll<HTMLElement>(interactiveSelector),
    );
    expect(interactiveNodes.length).toBeGreaterThanOrEqual(5);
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
      expect(
        Array.from(` ${cls} `.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)),
      ).toEqual([]);
    }
  });

  // 20
  it("20. enforces privacy & copy hygiene (0 local paths, 0 personal handles, 0 duplicate checkmarks) across all 4 Track 245A deliverables", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`path ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`mark ${DOUBLE_CHECKMARK}`).toContain(DOUBLE_CHECKMARK);

    for (const filePath of [
      BACKEND_RUNNER_PATH,
      BACKEND_RUNNER_PYTEST_PATH,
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
