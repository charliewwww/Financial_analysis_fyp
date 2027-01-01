/**
 * Cycle 221 — Track 221C (295th Vitest Suite, 20 focused tests):
 * `PipelineRunner` Clarity, Preflight Readiness, Classified Error Recovery,
 * US & HKEX (`0700.HK`) Submission, Optimistic Feedback, BYO Credential
 * Forwarding & Museum-Editorial Solid-Surface Craft Guards.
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
  RetryFailedRunsResponse,
  RunStartResponse,
  Sector,
} from "@/types/api";

const PIPELINE_RUNNER_PATH = path.resolve(
  __dirname,
  "../components/PipelineRunner.tsx",
);

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_COLOR_MIX = ["color", "mix("].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";

const DARK_TRANSLUCENT_950_RE =
  /\bdark:bg-(?:emerald|rose|red|amber|green|slate)-950\/\d+\b/;
const LOW_ALPHA_MODIFIER_RE =
  /\b(?:dark:|hover:|focus:|focus-visible:)?(?:bg|border|text|ring)-[a-z0-9[\]()-]+\/(?:10|15|20)\b/;
const LOW_ALPHA_BG_DOM_RE =
  /\b(?:dark:|hover:|focus:|focus-visible:)?bg-[a-z0-9[\]()-]+\/(?:10|15|20)\b/;
const BANNED_WASH_MODIFIER_RE =
  /\b(?:dark:|hover:|focus:|focus-visible:)?(?:bg|border|ring)-[a-z0-9[\]()-]+\/(?:30|60|80)\b/;
const LEGACY_BLUE_RE = /\b(?:bg|text|border)-blue-\d+\b/;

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
    tickers: ["0700.HK", "9988.HK", "1299.HK"],
  },
];

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 24,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

function makeRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "run-221c-nvda",
    ticker: "NVDA",
    sector_id: "ai_semiconductors",
    status: "running",
    current_node: "fetch",
    error: null,
    created_at: "2026-12-25T09:00:00Z",
    started_at: "2026-12-25T09:00:01Z",
    finished_at: null,
    signal_card_id: null,
    node_executions: [],
    llm_prompt_tokens: 1500,
    llm_completion_tokens: 400,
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
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function extractTopLevelUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\buseEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let topLevel = "";

    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
      } else if (depth === 1) {
        topLevel += ch;
      }
      idx += 1;
    }
    bodies.push(topLevel);
  }
  return bodies;
}

interface FetchHandlers {
  sectors?: () => Promise<Response> | Response;
  health?: (force: boolean) => Promise<Response> | Response;
  trigger?: (
    body: Record<string, unknown>,
  ) => Promise<Response> | Response;
  getRun?: (runId: string) => Promise<Response> | Response;
  retryFailed?: (
    body: Record<string, unknown>,
  ) => Promise<Response> | Response;
}

function installApiFetchMock(handlers: FetchHandlers = {}) {
  const triggerBodies: Array<Record<string, unknown>> = [];
  const retryBodies: Array<Record<string, unknown>> = [];
  const healthCalls: boolean[] = [];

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
        healthCalls.push(force);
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
          run_id: `run-221c-${String(parsed.ticker ?? "NVDA").toLowerCase()}`,
          status: "pending",
          dry_run: false,
          agent_id: 1,
        };
        return jsonResponse(startResp, 202);
      }

      if (
        url.endsWith("/api/v1/pipeline/runs/retry-failed") &&
        method === "POST"
      ) {
        const parsed = init?.body
          ? (JSON.parse(String(init.body)) as Record<string, unknown>)
          : {};
        retryBodies.push(parsed);
        if (handlers.retryFailed) return await handlers.retryFailed(parsed);
        const retryResp: RetryFailedRunsResponse = {
          retried_count: 1,
          skipped_count: 0,
          runs: [
            {
              run_id: "run-221c-retry-ok",
              ticker: "0700.HK",
              agent_id: 1,
              agent_name: "Supply Chain Analyst",
            },
          ],
        };
        return jsonResponse(retryResp, 202);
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
  return { fetchMock, triggerBodies, retryBodies, healthCalls };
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

// ── 1. Pure helpers: ticker validation & error diagnosis (4 tests) ───────────

describe("Track 221C — Pure ticker validation & trigger error diagnosis", () => {
  it("1. normalizes and validates US and HKEX tickers while rejecting malformed symbols", () => {
    expect(normalizeRunnerTicker("  0700.hk  ")).toBe("0700.HK");
    expect(normalizeRunnerTicker(" brk.b ")).toBe("BRK.B");

    for (const valid of ["NVDA", "0700.HK", "9988.hk", "BRK.B", "BF-B", "0005.HK"]) {
      expect(isValidRunnerTicker(valid)).toBe(true);
    }

    for (const invalid of [
      "",
      "   ",
      "NVDA!!",
      "0700 HK",
      "<script>",
      ".NVDA",
      "ABCDEFGHIJKLMNOPQ",
    ]) {
      expect(isValidRunnerTicker(invalid)).toBe(false);
    }
  });

  it("2. classifies 503 offline and prioritizes rate-limit/auth messages even when Ollama is mentioned", () => {
    expect(classifyClientPipelineError("HTTP 503 Service Unavailable")).toEqual({
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
    });

    expect(
      classifyClientPipelineError(
        "LLM provider authentication failed. Check the OpenRouter API key or switch to local Ollama before rerunning.",
      ),
    ).toEqual({
      label: "Invalid API key",
      hint: "Verify your key in Settings.",
    });

    expect(
      classifyClientPipelineError(
        "LLM provider quota exceeded. Rotate the API key, or use local Ollama before rerunning.",
      ),
    ).toEqual({
      label: "Rate limit",
      hint: "Wait 30s or switch to a free/local model.",
    });
  });

  it("3. diagnoseTriggerError maps typed ApiError status codes (503/401/403/429/504) cleanly", () => {
    expect(
      diagnoseTriggerError(
        new ApiError(503, "The server hit a problem completing this request."),
      ),
    ).toMatchObject({
      classified: true,
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
    });

    expect(
      diagnoseTriggerError(new ApiError(401, "You're not signed in.")),
    ).toMatchObject({
      classified: true,
      label: "Invalid API key",
      hint: "Verify your key in Settings.",
    });

    expect(
      diagnoseTriggerError(new ApiError(403, "Action not permitted.")),
    ).toMatchObject({
      classified: true,
      label: "Invalid API key",
      hint: "Verify your key in Settings.",
    });

    expect(
      diagnoseTriggerError(new ApiError(429, "Service busy.")),
    ).toMatchObject({
      classified: true,
      label: "Rate limit",
      hint: "Wait 30s or switch to a free/local model.",
    });

    expect(
      diagnoseTriggerError(new ApiError(504, "Gateway problem.")),
    ).toMatchObject({
      classified: true,
      label: "Timeout",
      hint: "Retry or pick a faster model.",
    });
  });

  it("4. diagnoseTriggerError keeps readable short fallback text while scrubbing stack traces and HTTP JSON blobs", () => {
    expect(
      diagnoseTriggerError(new Error("Worker queue saturated")),
    ).toEqual({
      classified: false,
      label: "Run failed",
      hint: "Retry or check Engine Health in Settings.",
      message: "Worker queue saturated",
    });

    expect(
      diagnoseTriggerError(
        new Error(
          'Traceback (most recent call last):\n  File "pipeline.py", line 91\nRuntimeError: boom',
        ),
      ),
    ).toMatchObject({
      classified: false,
      message: "Could not queue the run.",
    });

    expect(
      diagnoseTriggerError(new Error('{"detail":"Internal crash"}')),
    ).toMatchObject({
      classified: false,
      message: "Could not queue the run.",
    });
  });
});

// ── 2. Behavioral RTL: validation, US/HKEX submit & optimistic UX (4 tests) ──

describe("Track 221C — Ticker validation, US/HKEX submission & optimistic feedback", () => {
  it("5. flags malformed ticker inline with solid rose alert, aria-invalid, disabled submit, and clears once valid", async () => {
    const { triggerBodies } = installApiFetchMock();
    renderRunner();

    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    const tickerInput = screen.getByLabelText("Ticker");
    const submitBtn = screen.getByRole("button", { name: /run analysis/i });

    fireEvent.change(tickerInput, { target: { value: "NVDA!!$" } });

    expect(tickerInput).toHaveAttribute("aria-invalid", "true");
    expect(submitBtn).toBeDisabled();

    const tickerErr = screen.getByTestId("pipeline-runner-ticker-error");
    expect(tickerErr).toHaveAttribute("role", "alert");
    expect(tickerErr).toHaveTextContent(/valid US or HKEX symbol/i);
    expect(tickerErr.className).toContain("border-rose-300");
    expect(tickerErr.className).toContain("bg-rose-50");
    expect(tickerErr.className).toContain("dark:bg-[#2c1419]");

    fireEvent.submit(tickerInput.closest("form")!);
    expect(triggerBodies).toHaveLength(0);

    fireEvent.change(tickerInput, { target: { value: "0700.HK" } });
    expect(tickerInput).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByTestId("pipeline-runner-ticker-error")).toBeNull();
    expect(submitBtn).not.toBeDisabled();
  });

  it("6. submits US ticker with instant brushed-gold optimistic feedback and streams the queued run", async () => {
    let resolveTrigger!: (resp: Response) => void;
    const { triggerBodies } = installApiFetchMock({
      trigger: () =>
        new Promise<Response>((resolve) => {
          resolveTrigger = resolve;
        }),
      getRun: (runId) => jsonResponse(makeRun({ run_id: runId, ticker: "NVDA" })),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.change(screen.getByLabelText("Ticker"), {
      target: { value: "  nvda " },
    });
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    const optimistic = await screen.findByTestId(
      "pipeline-runner-optimistic-status",
    );
    expect(optimistic).toHaveAttribute("role", "status");
    expect(optimistic).toHaveTextContent(
      "Queuing NVDA — checking engine readiness…",
    );
    expect(optimistic.className).toContain("border-[var(--al-gold)]");
    expect(optimistic.className).toContain("bg-[#fef9eb]");
    expect(optimistic.className).toContain("dark:bg-[#241d0c]");
    expect(screen.getByRole("button", { name: /queuing/i })).toBeDisabled();

    await act(async () => {
      resolveTrigger(
        jsonResponse(
          {
            run_id: "run-us-nvda-221c",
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
      { ticker: "NVDA", sector_id: "ai_semiconductors" },
    ]);
    expect(
      await screen.findByTestId("pipeline-runner-ticker-pill"),
    ).toHaveTextContent("NVDA");
    expect(screen.queryByTestId("pipeline-runner-optimistic-status")).toBeNull();
  });

  it("7. submits HKEX ticker 0700.HK with uppercase normalization, optimistic status, and HKEX stream pill", async () => {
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
      target: { value: "  0700.hk " },
    });
    fireEvent.change(screen.getByLabelText("Sector context"), {
      target: { value: "hk_china_tech" },
    });
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const optimistic = await screen.findByTestId(
      "pipeline-runner-optimistic-status",
    );
    expect(optimistic).toHaveTextContent(
      "Queuing 0700.HK — checking engine readiness…",
    );

    await act(async () => {
      resolveTrigger(
        jsonResponse(
          {
            run_id: "run-hk-0700-221c",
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

  it("8. displays solid Engine Offline preflight bar, keeps submit enabled, and refreshes Offline -> Ready on force recheck", async () => {
    let online = false;
    const { healthCalls } = installApiFetchMock({
      health: () =>
        jsonResponse(
          online
            ? makeHealth({ ok: true, model: "qwen3.5:9b" })
            : makeHealth({
                ok: false,
                category: "provider_offline",
                label: "Engine offline",
                hint: "Start Ollama or switch provider in Settings.",
              }),
        ),
    });

    renderRunner();

    const bar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(bar).toHaveAttribute("data-engine-ok", "false");
    expect(bar.className).toContain("border-rose-300");
    expect(bar.className).toContain("bg-rose-50");
    expect(bar.className).toContain("dark:bg-[#2c1419]");
    expect(screen.getByTestId("pipeline-runner-health-settings")).toHaveAttribute(
      "href",
      "/settings",
    );

    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    expect(
      screen.getByRole("button", { name: /run analysis/i }),
    ).not.toBeDisabled();

    online = true;
    fireEvent.click(screen.getByTestId("pipeline-runner-health-refresh"));

    await waitFor(() =>
      expect(
        screen.getByTestId("pipeline-runner-health-bar"),
      ).toHaveAttribute("data-engine-ok", "true"),
    );
    expect(screen.getByTestId("pipeline-runner-health-bar").className).toContain(
      "border-emerald-300",
    );
    expect(healthCalls).toEqual([false, true]);
  });
});

// ── 3. Classified 503/auth/rate-limit/timeout trigger recovery (5 tests) ─────

describe("Track 221C — Classified trigger error recovery + Settings → link", () => {
  it("9. maps HTTP 503 offline trigger failure to crisp Engine offline hint + Settings → link with zero raw jargon", async () => {
    installApiFetchMock({
      trigger: () =>
        textResponse(
          "503 Service Unavailable: [WinError 10061] Connection refused\nTraceback (most recent call last):",
          503,
        ),
    });

    renderRunner();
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
    expect(alert.textContent).not.toMatch(/503|WinError|Traceback|Service Unavailable/i);
    expect(alert.className).toContain("border-rose-300");
    expect(alert.className).toContain("bg-rose-50");
    expect(alert.className).toContain("dark:bg-[#2c1419]");

    const settingsLink = within(alert).getByTestId(
      "pipeline-runner-trigger-error-settings",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.closest("button")).toBeNull();
  });

  it("10. maps HTTP 401 auth failure to crisp Invalid API key hint + Settings → link with zero raw HTTP jargon", async () => {
    installApiFetchMock({
      trigger: () => textResponse("401 Unauthorized: invalid_api_key", 401),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveTextContent("Invalid API key");
    expect(alert).toHaveTextContent("Verify your key in Settings.");
    expect(alert.textContent).not.toMatch(/401|Traceback|invalid_api_key/i);
    expect(
      within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveAttribute("href", "/settings");
  });

  it("11. maps HTTP 429 rate-limit failure to crisp Rate limit hint + Settings → link with zero raw HTTP jargon", async () => {
    installApiFetchMock({
      trigger: () => textResponse("429 Too Many Requests: quota hit", 429),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveTextContent("Rate limit");
    expect(alert).toHaveTextContent(
      "Wait 30s or switch to a free/local model.",
    );
    expect(alert.textContent).not.toMatch(/429|Traceback/i);
    expect(
      within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveTextContent("Settings →");
  });

  it("12. maps HTTP 504 timeout failure to crisp Timeout hint + Settings → link with zero raw HTTP jargon", async () => {
    installApiFetchMock({
      trigger: () => textResponse("504 Gateway Timeout: deadline exceeded", 504),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveTextContent("Timeout");
    expect(alert).toHaveTextContent("Retry or pick a faster model.");
    expect(alert.textContent).not.toMatch(/504|Traceback/i);
    expect(
      within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveAttribute("href", "/settings");
  });

  it("13. scrubs raw stack trace 400 errors to clean fallback copy while keeping Settings → recovery link", async () => {
    installApiFetchMock({
      trigger: () =>
        textResponse(
          'Traceback (most recent call last):\n  File "worker.py", line 14\nValueError: bad state',
          400,
        ),
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveTextContent("Could not queue the run.");
    expect(alert.textContent).not.toContain("Traceback");
    expect(alert.textContent).not.toContain("worker.py");
    expect(
      within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveAttribute("href", "/settings");
  });
});

// ── 4. End-to-end BYO credential forwarding (3 tests) ────────────────────────

describe("Track 221C — End-to-end BYO credential forwarding", () => {
  it("14. attaches browser-saved BYO api_key, base_url, and model onto POST /api/v1/pipeline/runs for 0700.HK", async () => {
    writeLlmCreds({
      apiKey: "sk-byo-221c-secret",
      baseUrl: "https://byo.example.com/v1",
      model: "custom/qwen-hk-fast",
    });

    const { triggerBodies } = installApiFetchMock({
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
      target: { value: "0700.HK" },
    });
    fireEvent.change(screen.getByLabelText("Sector context"), {
      target: { value: "hk_china_tech" },
    });
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("pipeline-runner-stream");
    expect(triggerBodies).toEqual([
      {
        ticker: "0700.HK",
        sector_id: "hk_china_tech",
        api_key: "sk-byo-221c-secret",
        base_url: "https://byo.example.com/v1",
        model: "custom/qwen-hk-fast",
      },
    ]);
  });

  it("15. omits api_key, base_url, and model from POST /api/v1/pipeline/runs when no BYO credentials are stored", async () => {
    clearLlmCreds();
    const { triggerBodies } = installApiFetchMock();

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByTestId("pipeline-runner-stream");

    expect(triggerBodies).toEqual([
      {
        ticker: "NVDA",
        sector_id: "ai_semiconductors",
      },
    ]);
    expect(triggerBodies[0]).not.toHaveProperty("api_key");
    expect(triggerBodies[0]).not.toHaveProperty("base_url");
    expect(triggerBodies[0]).not.toHaveProperty("model");
  });

  it("16. forwards browser-saved BYO credentials onto POST /api/v1/pipeline/runs/retry-failed and switches to replacement stream", async () => {
    writeLlmCreds({
      apiKey: "sk-byo-retry-key",
      baseUrl: "https://retry-byo.example.com/v1",
      model: "custom/retry-fast",
    });

    const { retryBodies } = installApiFetchMock({
      trigger: () =>
        jsonResponse(
          {
            run_id: "run-221c-failed-hk",
            status: "pending",
            dry_run: false,
            agent_id: 1,
          },
          202,
        ),
      getRun: (runId) => {
        if (runId === "run-221c-retry-ok") {
          return jsonResponse(
            makeRun({
              run_id: "run-221c-retry-ok",
              ticker: "0700.HK",
              sector_id: "hk_china_tech",
              status: "running",
              error: null,
            }),
          );
        }
        return jsonResponse(
          makeRun({
            run_id: "run-221c-failed-hk",
            ticker: "0700.HK",
            sector_id: "hk_china_tech",
            status: "failed",
            error: "503 Service Unavailable: Ollama unreachable",
          }),
        );
      },
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const retryBtn = await screen.findByTestId("pipeline-runner-retry-btn");
    fireEvent.click(retryBtn);

    await waitFor(() =>
      expect(screen.getByText("run-221c-retry-ok")).toBeInTheDocument(),
    );

    expect(retryBodies).toEqual([
      {
        run_ids: ["run-221c-failed-hk"],
        api_key: "sk-byo-retry-key",
        base_url: "https://retry-byo.example.com/v1",
        model: "custom/retry-fast",
      },
    ]);
  });
});

// ── 5. Static craft, solid-surface, mobile & zero-nesting guards (4 tests) ───

describe("Track 221C — Solid-surface hygiene, mobile safety & zero nested controls", () => {
  it("17. enforces ZERO color-mix(, ZERO .al-glass, ZERO backdrop-blur, ZERO /10|/15|/20, ZERO /30|/60|/80, ZERO dark:bg-*-950/, and ZERO legacy blue in PipelineRunner.tsx", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(PIPELINE_RUNNER_PATH, "utf8"),
    );

    expect(stripped).not.toContain(FORBIDDEN_COLOR_MIX);
    expect(stripped).not.toMatch(new RegExp(`\\b${FORBIDDEN_GLASS}\\b`));
    expect(stripped).not.toMatch(new RegExp(`\\b${FORBIDDEN_BLUR}\\b`));
    expect(stripped).not.toMatch(LOW_ALPHA_MODIFIER_RE);
    expect(stripped).not.toMatch(BANNED_WASH_MODIFIER_RE);
    expect(stripped).not.toMatch(DARK_TRANSLUCENT_950_RE);
    expect(stripped).not.toMatch(LEGACY_BLUE_RE);
  });

  it("18. enforces ZERO private paths, ZERO personal handles, ZERO raw checkmarks, and clean React useEffect hygiene in PipelineRunner.tsx", () => {
    const raw = fs.readFileSync(PIPELINE_RUNNER_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
    expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
    expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
    expect(raw).not.toContain(FORBIDDEN_HANDLE);
    expect(raw).not.toContain(RAW_CHECKMARK);

    const bodies = extractTopLevelUseEffectBodies(stripped);
    expect(bodies.length).toBeGreaterThanOrEqual(1);
    for (const body of bodies) {
      const withoutInlineArrowCallbacks = body.replace(/=>\s*[^;]+/g, "=>");
      expect(withoutInlineArrowCallbacks).not.toMatch(
        /\bset(?!(?:Interval|Timeout)\b)[A-Z]\w*\s*\(/,
      );
    }
  });

  it("19. guarantees ZERO nested interactive controls and solid opaque Light/Dark classes across offline health, 503 trigger error, and failed stream states", async () => {
    let shouldFailTrigger = false;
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
      trigger: () =>
        shouldFailTrigger
          ? textResponse("503 Service Unavailable", 503)
          : jsonResponse(
              {
                run_id: "run-221c-dom-audit",
                status: "pending",
                dry_run: false,
                agent_id: 1,
              },
              202,
            ),
      getRun: () =>
        jsonResponse(
          makeRun({
            run_id: "run-221c-dom-audit",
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

    // Trigger once to open failed stream
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByTestId("pipeline-runner-error-banner");

    // Trigger again with 503 so BOTH trigger-error and failed-stream banners render together
    shouldFailTrigger = true;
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

    const allNodes = [
      container,
      ...Array.from(container.querySelectorAll<HTMLElement>("*")),
    ];
    for (const el of allNodes) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toContain(FORBIDDEN_GLASS);
      expect(cls).not.toContain(FORBIDDEN_BLUR);
      expect(cls).not.toContain(FORBIDDEN_COLOR_MIX);
      expect(cls).not.toMatch(LOW_ALPHA_BG_DOM_RE);
      expect(cls).not.toMatch(DARK_TRANSLUCENT_950_RE);
    }
  });

  it("20. enforces mobile 390x844 overflow wrapping and print-hiding on all recovery and preflight controls", async () => {
    installApiFetchMock({
      health: () =>
        jsonResponse(
          makeHealth({
            ok: false,
            label: "Engine offline",
            hint: "Start Ollama or switch provider in Settings.",
          }),
        ),
      trigger: () => textResponse("503 Service Unavailable", 503),
    });

    renderRunner();
    const healthBar = await screen.findByTestId("pipeline-runner-health-bar");
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    const triggerErr = await screen.findByTestId(
      "pipeline-runner-trigger-error",
    );
    const settingsLink = within(triggerErr).getByTestId(
      "pipeline-runner-trigger-error-settings",
    );

    expect(healthBar.className).toContain("al-print-hide");
    expect(healthBar.className).toContain("print:hidden");
    expect(healthBar.className).toContain("min-w-0");
    expect(healthBar.className).toContain("max-w-full");
    expect(healthBar.className).toContain("flex-wrap");

    expect(triggerErr.className).toContain("min-w-0");
    expect(triggerErr.className).toContain("max-w-full");
    expect(triggerErr.className).toContain("flex-wrap");

    expect(settingsLink.className).toContain("al-print-hide");
    expect(settingsLink.className).toContain("print:hidden");
    expect(settingsLink.className).toContain("max-w-full");
  });
});
