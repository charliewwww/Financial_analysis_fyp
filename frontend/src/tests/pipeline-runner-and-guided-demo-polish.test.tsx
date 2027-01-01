/**
 * Cycle 213 — Track 213A (`271st` Vitest Suite, 21 focused tests):
 * `PipelineRunner` & `GuidedDemoLauncher` Solid Opaque Light/Dark Craft,
 * Brushed-Gold Active Pills, Inline `Settings →` Failure Recovery, Mobile
 * `390×844` Safety & Zero Nested Interactive Controls:
 * - Behavioral RTL tests on `<PipelineRunner />` (9 tests):
 *   engine offline / rate limit / auth / timeout classification with inline
 *   `Settings →` recovery link + 1-click Retry button, seamless stream switch
 *   on retry, solid emerald/rose Engine Health preflight bar + model badge,
 *   `Copy Trace (.md)` solid emerald single-SVG confirmation & 2000ms reset,
 *   solid opaque stage ledger & live event borders, mobile `390×844` wrapping
 *   and zero nested interactive controls
 * - Behavioral RTL tests on `<GuidedDemoLauncher />` (8 tests):
 *   solid brushed-gold icon medallion & solid outline dividers, 3-persona
 *   selector brushed-gold active/inactive states, 1-click load with solid
 *   emerald active border + compare link, 3-way persona hot-swap & no-op
 *   guard, clean Reset Demo back to default, `inline` vs `banner` variants,
 *   mobile `390×844` wrapping safety, and zero nested interactives in DOM
 * - Static source hygiene guards on BOTH components (4 tests):
 *   zero `.al-glass`, zero `backdrop-blur`, zero `/10`/`/15`/`/20`, zero
 *   `dark:bg-*-950/`, zero `/30` gold-container medallion or `/60` outline
 *   dividers, zero private host paths / raw `\u2713`, brushed-gold active
 *   token parity, and strict React `useEffect` hygiene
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

import { GuidedDemoLauncher } from "@/components/GuidedDemoLauncher";
import { PipelineRunner } from "@/components/PipelineRunner";
import {
  DEFAULT_GUIDED_DEMO_PERSONA,
  GUIDED_DEMO_PERSONAS,
  getGuidedDemoPersona,
  isGuidedDemoActive,
  resetGuidedDemoWorkspace,
} from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers, readPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState, getPortfolioState } from "@/lib/portfolio-store";
import {
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type {
  PipelineHealthResponse,
  PipelineRun,
  RetryFailedRunsResponse,
  Sector,
} from "@/types/api";

const PIPELINE_RUNNER_PATH = path.resolve(
  __dirname,
  "../components/PipelineRunner.tsx",
);
const GUIDED_DEMO_PATH = path.resolve(
  __dirname,
  "../components/GuidedDemoLauncher.tsx",
);

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";

const DARK_TRANSLUCENT_950_RE =
  /\bdark:bg-(?:emerald|rose|red|amber|green|slate)-950\/\d+\b/;
const LOW_ALPHA_MODIFIER_RE =
  /\b(?:dark:|hover:)?(?:bg|border|text)-[a-z0-9[\]()-]+\/(?:10|15|20)\b/;
const LOW_ALPHA_BG_RE =
  /\b(?:dark:|hover:)?bg-[a-z0-9[\]()-]+\/(?:10|15|20)\b/;
const OUTLINE_ALPHA_60_RE = /\bborder-\[var\(--al-outline\)\]\/60\b/;

const apiControl = vi.hoisted(() => ({
  fetchSectors: vi.fn(),
  triggerRun: vi.fn(),
  fetchRun: vi.fn(),
  sseStreamUrl: vi.fn((runId: string) => `/api/v1/runs/${runId}/stream`),
  fetchPipelineHealth: vi.fn(),
  retryFailedPipelineRuns: vi.fn(),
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
  get fetchSectors() {
    return apiControl.fetchSectors;
  },
  get triggerRun() {
    return apiControl.triggerRun;
  },
  get fetchRun() {
    return apiControl.fetchRun;
  },
  get sseStreamUrl() {
    return apiControl.sseStreamUrl;
  },
  get fetchPipelineHealth() {
    return apiControl.fetchPipelineHealth;
  },
  get retryFailedPipelineRuns() {
    return apiControl.retryFailedPipelineRuns;
  },
}));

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

  emit(type: string, payload: unknown) {
    const event = new MessageEvent(type, { data: JSON.stringify(payload) });
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  triggerError() {
    this.onerror?.(new Event("error"));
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
    tickers: ["0700.HK", "9988.HK"],
  },
];

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 26,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "run-213a-0001",
    ticker: "0700.HK",
    sector_id: "hk_china_tech",
    status: "failed",
    current_node: "analyze",
    error: "[WinError 10061] Ollama connection refused",
    created_at: "2026-12-25T08:00:00Z",
    started_at: "2026-12-25T08:00:02Z",
    finished_at: "2026-12-25T08:00:19Z",
    signal_card_id: null,
    node_executions: [
      {
        node: "fetch",
        status: "completed",
        started_at: "2026-12-25T08:00:02Z",
        finished_at: "2026-12-25T08:00:14Z",
        duration_seconds: 12,
        error: null,
      },
      {
        node: "analyze",
        status: "failed",
        started_at: "2026-12-25T08:00:14Z",
        finished_at: "2026-12-25T08:00:19Z",
        duration_seconds: 5,
        error: "[WinError 10061] Ollama connection refused",
      },
    ],
    llm_prompt_tokens: 4200,
    llm_completion_tokens: 800,
    llm_model: "qwen3.5:9b",
    ...overrides,
  };
}

function makeRetryResponse(
  overrides: Partial<RetryFailedRunsResponse> = {},
): RetryFailedRunsResponse {
  return {
    retried_count: 1,
    skipped_count: 0,
    runs: [
      {
        run_id: "run-213a-retry-0002",
        ticker: "0700.HK",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
    ],
    ...overrides,
  };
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

function assertCleanCraftDom(root: HTMLElement): void {
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

  expect(root.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  expect(root.textContent ?? "").not.toContain(RAW_CHECKMARK);

  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
    expect(cls).not.toMatch(DARK_TRANSLUCENT_950_RE);
    expect(cls).not.toMatch(LOW_ALPHA_BG_RE);
    expect(cls).not.toMatch(OUTLINE_ALPHA_60_RE);
  }

  const interactiveSelector = "a, button, input, select, textarea";
  const interactiveNodes = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactiveNodes) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

const originalEventSource = globalThis.EventSource;
let activeQueryClients: QueryClient[] = [];

function renderPipelineRunner() {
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

async function launchPipelineRunFromForm() {
  await waitFor(() =>
    expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
  await screen.findByTestId("pipeline-runner-stream");
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetGuidedDemoWorkspace();

  MockEventSource.instances = [];
  (globalThis as unknown as { EventSource: typeof MockEventSource }).EventSource =
    MockEventSource;

  apiControl.fetchSectors.mockResolvedValue(SAMPLE_SECTORS);
  apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());
  apiControl.triggerRun.mockResolvedValue({
    run_id: "run-213a-0001",
    status: "pending",
    dry_run: false,
    agent_id: 1,
  });
  apiControl.fetchRun.mockResolvedValue(makeRun());
  apiControl.retryFailedPipelineRuns.mockResolvedValue(makeRetryResponse());
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  (globalThis as unknown as { EventSource: typeof EventSource }).EventSource =
    originalEventSource;
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearDisciplineHistory();
  resetPersonalRiskProfile();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. PipelineRunner Behavioral RTL Polish Tests (9 tests) ──────────────────

describe("Track 213A — PipelineRunner editorial craft, recovery & mobile polish", () => {
  it("1. classifies Engine offline failures with solid rose banner, inline Settings → recovery link, and brushed-gold Retry Run button", async () => {
    renderPipelineRunner();
    await launchPipelineRunFromForm();

    const banner = await screen.findByTestId("pipeline-runner-error-banner");
    expect(banner.className).toContain("bg-rose-50");
    expect(banner.className).toContain("dark:bg-[#2c1419]");
    expect(banner.className).toContain("min-w-0");
    expect(banner.className).toContain("max-w-full");
    expect(banner.className).toContain("flex-wrap");

    const hint = within(banner).getByTestId("pipeline-runner-error-hint");
    expect(hint).toHaveTextContent("Engine offline");
    expect(hint).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );

    const settingsLink = within(banner).getByTestId(
      "pipeline-runner-error-settings",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.closest("button")).toBeNull();
    expect(settingsLink.className).toContain("bg-white");
    expect(settingsLink.className).toContain("dark:bg-[#161e2e]");

    const retryBtn = within(banner).getByTestId("pipeline-runner-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry Run");
    expect(retryBtn.className).toContain("al-print-hide");
    expect(retryBtn.className).toContain("print:hidden");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(retryBtn.className).toContain(cls);
    }
    expect(retryBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("2. classifies Rate limit (429) failures cleanly with inline Settings → recovery and 1-click Retry Run", async () => {
    apiControl.fetchRun.mockResolvedValueOnce(
      makeRun({
        error: "HTTP 429 Too Many Requests — provider quota reached",
      }),
    );

    renderPipelineRunner();
    await launchPipelineRunFromForm();

    const hint = await screen.findByTestId("pipeline-runner-error-hint");
    expect(hint).toHaveTextContent("Rate limit");
    expect(hint).toHaveTextContent(
      "Wait 30s or switch to a free/local model.",
    );
    expect(
      screen.getByTestId("pipeline-runner-error-settings"),
    ).toHaveAttribute("href", "/settings");
    expect(screen.getByTestId("pipeline-runner-retry-btn")).toBeEnabled();
  });

  it("3. classifies Auth (401 / Invalid API key) failures cleanly with inline Settings → recovery and 1-click Retry Run", async () => {
    apiControl.fetchRun.mockResolvedValueOnce(
      makeRun({
        error: "401 Unauthorized: invalid api_key rejected by provider",
      }),
    );

    renderPipelineRunner();
    await launchPipelineRunFromForm();

    const hint = await screen.findByTestId("pipeline-runner-error-hint");
    expect(hint).toHaveTextContent("Invalid API key");
    expect(hint).toHaveTextContent("Verify your key in Settings.");
    const settingsLink = screen.getByTestId("pipeline-runner-error-settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(screen.getByTestId("pipeline-runner-retry-btn")).toBeEnabled();
  });

  it("4. classifies Timeout (504 / deadline exceeded) failures cleanly with inline Settings → recovery and 1-click Retry Run", async () => {
    apiControl.fetchRun.mockResolvedValueOnce(
      makeRun({
        error: "HTTP 504 Gateway Timeout: LLM deadline exceeded after 90s",
      }),
    );

    renderPipelineRunner();
    await launchPipelineRunFromForm();

    const hint = await screen.findByTestId("pipeline-runner-error-hint");
    expect(hint).toHaveTextContent("Timeout");
    expect(hint).toHaveTextContent("Retry or pick a faster model.");
    expect(
      screen.getByTestId("pipeline-runner-error-settings"),
    ).toHaveTextContent("Settings →");
    expect(screen.getByTestId("pipeline-runner-retry-btn")).toBeEnabled();
  });

  it("5. executes 1-click Retry Run recovery, switches to replacement stream, and clears failure banner & Settings → link", async () => {
    apiControl.fetchRun.mockImplementation(async (runId: string) => {
      if (runId === "run-213a-retry-0002") {
        return makeRun({
          run_id: "run-213a-retry-0002",
          status: "running",
          current_node: "fetch",
          error: null,
          finished_at: null,
          node_executions: [],
        });
      }
      return makeRun();
    });

    renderPipelineRunner();
    await launchPipelineRunFromForm();

    const retryBtn = await screen.findByTestId("pipeline-runner-retry-btn");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    await act(async () => {
      fireEvent.click(retryBtn);
      await Promise.resolve();
    });

    expect(apiControl.retryFailedPipelineRuns).toHaveBeenCalledWith({
      run_ids: ["run-213a-0001"],
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    await waitFor(() =>
      expect(screen.getByText("run-213a-retry-0002")).toBeInTheDocument(),
    );

    const statusBadge = screen.getByTestId("pipeline-runner-status-badge");
    expect(statusBadge).toHaveTextContent("running");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(statusBadge.className).toContain(cls);
    }

    expect(screen.queryByTestId("pipeline-runner-error-banner")).toBeNull();
    expect(screen.queryByTestId("pipeline-runner-error-settings")).toBeNull();
  });

  it("6. renders solid emerald Engine Ready model badge and solid rose Engine Offline preflight bar with Settings → link", async () => {
    renderPipelineRunner();

    const readyBar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(readyBar).toHaveAttribute("data-engine-ok", "true");
    expect(readyBar.className).toContain("bg-emerald-50");
    expect(readyBar.className).toContain("dark:bg-[#0f2922]");

    const modelBadge = screen.getByTestId("pipeline-runner-health-model");
    expect(modelBadge).toHaveTextContent("qwen3.5:9b");
    expect(modelBadge.className).toContain("border-emerald-300");
    expect(modelBadge.className).toContain("dark:border-emerald-700");
    expect(modelBadge.className).not.toContain("/30");
    expect(modelBadge.className).not.toContain("/40");

    cleanup();
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        label: "Engine Offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderPipelineRunner();
    const offlineBar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(offlineBar).toHaveAttribute("data-engine-ok", "false");
    expect(offlineBar.className).toContain("bg-rose-50");
    expect(offlineBar.className).toContain("dark:bg-[#2c1419]");

    const settingsLink = screen.getByTestId("pipeline-runner-health-settings");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
  });

  it("7. Copy Trace (.md) copies HKEX run Markdown, flips to solid emerald single-SVG Copied with zero raw checkmark, and resets at 2000ms", async () => {
    renderPipelineRunner();
    await launchPipelineRunFromForm();
    await screen.findByTestId("pipeline-runner-error-banner");

    const copyBtn = screen.getByTestId("pipeline-runner-copy-trace-btn");
    expect(copyBtn).toHaveAttribute("title", "Copy Trace (.md)");
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("max-w-full");

    vi.mocked(deskAudio.playDeskSound).mockClear();
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const copiedMd = vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0][0];
    expect(copiedMd).toContain("# MarketPulse Pipeline Run Trace — 0700.HK");
    expect(copiedMd).toContain("- **Run ID:** run-213a-0001");
    expect(copiedMd).toContain("> **Error:** [WinError 10061] Ollama connection refused");

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain(RAW_CHECKMARK);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(copyBtn.className).toContain("text-white");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Trace");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
  });

  it("8. renders solid border-[var(--al-outline)] cards in Stage ledger and Live events (zero /60 outline opacity)", async () => {
    apiControl.fetchRun.mockResolvedValueOnce(
      makeRun({ status: "running", error: null, node_executions: [] }),
    );

    const { container } = renderPipelineRunner();
    await launchPipelineRunFromForm();

    // Empty live events placeholder has solid border + mobile-safe classes
    const emptyEvents = screen.getByText("Waiting for first node event.");
    expect(emptyEvents.className).toContain("border-[var(--al-outline)]");
    expect(emptyEvents.className).toContain("min-w-0");
    expect(emptyEvents.className).toContain("max-w-full");
    expect(emptyEvents.className).not.toMatch(OUTLINE_ALPHA_60_RE);

    // Emit live SSE events and verify rendered live-event rows also use solid outline borders
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    act(() => {
      es.emit("node_started", {
        event: "node_started",
        data: { node: "fetch", started_at: "2026-12-25T08:00:00Z" },
      });
      es.emit("node_completed", {
        event: "node_completed",
        data: { node: "fetch", duration_seconds: 14 },
      });
    });

    await waitFor(() =>
      expect(screen.queryByText("Waiting for first node event.")).toBeNull(),
    );
    expect(container.innerHTML).not.toMatch(OUTLINE_ALPHA_60_RE);
  });

  it("9. enforces mobile 390×844 wrapping classes and zero nested interactives across all PipelineRunner surfaces", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Start Ollama or switch provider in Settings." }),
    );
    apiControl.triggerRun
      .mockResolvedValueOnce({
        run_id: "run-213a-first",
        status: "pending",
        dry_run: false,
        agent_id: 1,
      })
      .mockResolvedValueOnce({
        run_id: "run-213a-0001",
        status: "pending",
        dry_run: false,
        agent_id: 1,
      });
    apiControl.retryFailedPipelineRuns.mockRejectedValueOnce(
      new Error("Provider still offline"),
    );

    const { container } = renderPipelineRunner();
    await screen.findByTestId("pipeline-runner-health-bar");

    await launchPipelineRunFromForm();
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByText("run-213a-0001");

    // Trigger SSE fallback and inline retry error so every banner renders simultaneously
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    act(() => {
      es.triggerError();
    });
    await screen.findByTestId("pipeline-runner-stream-issue");

    fireEvent.click(await screen.findByTestId("pipeline-runner-retry-btn"));
    await screen.findByTestId("pipeline-runner-retry-error");

    const root = screen.getByTestId("pipeline-runner");
    const healthBar = screen.getByTestId("pipeline-runner-health-bar");
    const errorBanner = screen.getByTestId("pipeline-runner-error-banner");
    const errorHint = screen.getByTestId("pipeline-runner-error-hint");
    const sessionRuns = screen.getByTestId("pipeline-runner-session-runs");

    for (const el of [root, healthBar, errorBanner, errorHint, sessionRuns]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }
    expect(errorBanner.className).toContain("flex-wrap");
    expect(healthBar.className).toContain("flex-wrap");

    assertCleanCraftDom(container);
  });
});

// ── 2. GuidedDemoLauncher Behavioral RTL Polish Tests (8 tests) ──────────────

describe("Track 213A — GuidedDemoLauncher brushed-gold medallion, persona chips & mobile polish", () => {
  it("10. renders solid brushed-gold icon medallion and solid outline divider when inactive without auto-seeding stores", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    const medallion = screen.getByTestId("guided-demo-icon-medallion");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(medallion.className).toContain(cls);
    }
    expect(medallion.className).not.toContain("al-gold-container");
    expect(medallion.className).not.toContain("/30");
    expect(medallion.className).not.toContain("/35");
    expect(medallion.querySelectorAll("svg")).toHaveLength(1);

    const personaBar = screen.getByTestId("guided-demo-persona-bar");
    expect(personaBar.className).toContain("border-t");
    expect(personaBar.className).toContain("border-[var(--al-outline)]");
    expect(personaBar.className).not.toMatch(OUTLINE_ALPHA_60_RE);

    expect(isGuidedDemoActive()).toBe(false);
    expect(getPortfolioState().holdings).toHaveLength(0);
  });

  it("11. cycles brushed-gold active styling across all 3 inactive persona chips and updates preview & CTA", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    const commuterBtn = screen.getByTestId("guided-demo-persona-hk-commuter");
    const incomeBtn = screen.getByTestId("guided-demo-persona-dividend-income");
    const growthBtn = screen.getByTestId("guided-demo-persona-us-growth");

    // Default hk-commuter selected with solid brushed-gold tokens
    expect(commuterBtn).toHaveAttribute("aria-pressed", "true");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(commuterBtn.className).toContain(cls);
    }
    expect(incomeBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(incomeBtn.className).not.toContain("hover:border-[var(--al-gold)]/55");

    // Select HKEX Dividend Builder
    fireEvent.click(incomeBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(incomeBtn).toHaveAttribute("aria-pressed", "true");
    expect(commuterBtn).toHaveAttribute("aria-pressed", "false");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(incomeBtn.className).toContain(cls);
    }
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (HKEX Income)",
    );

    // Select US AI & Growth Swing
    fireEvent.click(growthBtn);
    expect(growthBtn).toHaveAttribute("aria-pressed", "true");
    expect(incomeBtn).toHaveAttribute("aria-pressed", "false");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(growthBtn.className).toContain(cls);
    }
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (US Swing)",
    );
    expect(screen.getByTestId("guided-demo-selected-preview")).toHaveTextContent(
      "US AI & Growth Swing",
    );
  });

  it("12. loads Guided Demo in 1 click with solid emerald active border, brushed-gold active badge/compare link, and solid switcher divider", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

    expect(isGuidedDemoActive()).toBe(true);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-active", "true");
    expect(launcher.className).toContain("border-emerald-400");
    expect(launcher.className).toContain("dark:border-emerald-700");
    expect(launcher.className).not.toContain("al-bullish)]/40");

    const activeBadge = screen.getByTestId("guided-demo-active-persona");
    const compareLink = screen.getByTestId("guided-demo-compare-link");
    for (const el of [activeBadge, compareLink]) {
      for (const cls of GOLD_ACTIVE_CLASSES) {
        expect(el.className).toContain(cls);
      }
    }
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );

    const switcher = screen.getByTestId("guided-demo-active-persona-switcher");
    expect(switcher.className).toContain("border-[var(--al-outline)]");
    expect(switcher.className).not.toMatch(OUTLINE_ALPHA_60_RE);
  });

  it("13. supports 1-click hot-swapping across all 3 personas with brushed-gold active pill transfer and no-op on current persona", () => {
    render(<GuidedDemoLauncher variant="banner" />);

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    vi.mocked(deskAudio.playDeskSound).mockClear();

    // Clicking already-active hk-commuter is a strict no-op
    fireEvent.click(screen.getByTestId("guided-demo-switch-hk-commuter"));
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    // Hot-swap to dividend-income
    fireEvent.click(screen.getByTestId("guided-demo-switch-dividend-income"));
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
    expect(getGuidedDemoPersona()).toBe("dividend-income");

    const incomeSwitch = screen.getByTestId("guided-demo-switch-dividend-income");
    expect(incomeSwitch).toHaveAttribute("aria-pressed", "true");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(incomeSwitch.className).toContain(cls);
    }
    expect(screen.getByTestId("guided-demo-compare-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=0005.HK&compare=1299.HK",
    );
    expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
      "0700.HK",
    ]);

    // Hot-swap to us-growth
    fireEvent.click(screen.getByTestId("guided-demo-switch-us-growth"));
    expect(getGuidedDemoPersona()).toBe("us-growth");
    const growthSwitch = screen.getByTestId("guided-demo-switch-us-growth");
    expect(growthSwitch).toHaveAttribute("aria-pressed", "true");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(growthSwitch.className).toContain(cls);
    }
    expect(screen.getByTestId("guided-demo-compare-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=MSFT",
    );
    expect(readPersonalRiskProfile().preferredBroker).toBe("IBKR");
    expect(readPinnedTickers()).toEqual(["AVGO", "TSM"]);
  });

  it("14. resets demo cleanly back to default selector, restores brushed-gold medallion, and clears stores", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    fireEvent.click(screen.getByTestId("guided-demo-persona-us-growth"));
    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    vi.mocked(deskAudio.playDeskSound).mockClear();

    const resetBtn = screen.getByTestId("reset-guided-demo-btn");
    expect(resetBtn.className).toContain("bg-white");
    expect(resetBtn.className).toContain("dark:bg-[#0f172a]");
    expect(resetBtn.className).not.toContain("bg-transparent");

    fireEvent.click(resetBtn);

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(isGuidedDemoActive()).toBe(false);
    expect(getPortfolioState().holdings).toHaveLength(0);
    expect(screen.getByTestId("guided-demo-icon-medallion")).toBeInTheDocument();
    expect(
      screen.getByTestId(`guided-demo-persona-${DEFAULT_GUIDED_DEMO_PERSONA}`),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (HK/US)",
    );
  });

  it("15. renders inline and banner variants with solid opaque Light/Dark cards and distinct banner eyebrow/hairline", () => {
    const { rerender } = render(<GuidedDemoLauncher variant="inline" />);

    const inlineLauncher = screen.getByTestId("guided-demo-launcher");
    expect(inlineLauncher).toHaveAttribute("data-variant", "inline");
    expect(inlineLauncher.className).toContain("bg-white");
    expect(inlineLauncher.className).toContain("dark:bg-[#161e2e]");
    expect(inlineLauncher.className).toContain("al-print-hide");
    expect(inlineLauncher.className).toContain("print:hidden");
    expect(screen.queryByText("1-Click Interactive Test Drive")).toBeNull();

    rerender(<GuidedDemoLauncher variant="banner" />);

    const bannerLauncher = screen.getByTestId("guided-demo-launcher");
    expect(bannerLauncher).toHaveAttribute("data-variant", "banner");
    expect(bannerLauncher.className).toContain("bg-white");
    expect(bannerLauncher.className).toContain("dark:bg-[#161e2e]");
    expect(
      screen.getByText("1-Click Interactive Test Drive"),
    ).toBeInTheDocument();
  });

  it("16. enforces mobile 390×844 wrapping safety classes across inactive and active states in both variants", () => {
    for (const variant of ["inline", "banner"] as const) {
      cleanup();
      resetGuidedDemoWorkspace();
      render(<GuidedDemoLauncher variant={variant} />);

      const launcher = screen.getByTestId("guided-demo-launcher");
      const personaBar = screen.getByTestId("guided-demo-persona-bar");
      const preview = screen.getByTestId("guided-demo-selected-preview");

      expect(launcher.className).toContain("min-w-0");
      expect(launcher.className).toContain("max-w-full");
      expect(personaBar.className).toContain("flex-wrap");
      expect(preview.className).toContain("break-words");

      fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

      const activeSubtitle = screen.getByTestId("guided-demo-active-subtitle");
      const switcher = screen.getByTestId("guided-demo-active-persona-switcher");
      expect(activeSubtitle.className).toContain("min-w-0");
      expect(activeSubtitle.className).toContain("max-w-full");
      expect(activeSubtitle.className).toContain("break-words");
      expect(switcher.className).toContain("min-w-0");
      expect(switcher.className).toContain("max-w-full");
      expect(switcher.className).toContain("flex-wrap");
    }
  });

  it("17. guarantees zero nested interactives, zero glass/blur, zero /10|/15|/20, and zero raw checkmarks in rendered GuidedDemoLauncher DOM", () => {
    const { container } = render(<GuidedDemoLauncher variant="banner" />);
    assertCleanCraftDom(container);

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    assertCleanCraftDom(container);

    for (const persona of GUIDED_DEMO_PERSONAS) {
      fireEvent.click(screen.getByTestId(`guided-demo-switch-${persona.id}`));
      assertCleanCraftDom(container);
    }
  });
});

// ── 3. Static Source Hygiene Guards on BOTH Components (4 tests) ─────────────

describe("Track 213A — Static source hygiene guards on PipelineRunner & GuidedDemoLauncher", () => {
  it("18. enforces ZERO .al-glass, ZERO backdrop-blur, ZERO /10|/15|/20, and ZERO dark:bg-*-950/ in BOTH components", () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}\\b`);

    for (const filePath of [PIPELINE_RUNNER_PATH, GUIDED_DEMO_PATH]) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped).not.toMatch(glassRe);
      expect(stripped).not.toMatch(blurRe);
      expect(stripped).not.toMatch(LOW_ALPHA_MODIFIER_RE);
      expect(stripped).not.toMatch(DARK_TRANSLUCENT_950_RE);
    }
  });

  it("19. enforces ZERO translucent /30 gold-container medallion, ZERO /60 outline dividers, and ZERO bg-slate-50/80 in BOTH components", () => {
    const runnerStripped = stripTsxComments(
      fs.readFileSync(PIPELINE_RUNNER_PATH, "utf8"),
    );
    const demoStripped = stripTsxComments(
      fs.readFileSync(GUIDED_DEMO_PATH, "utf8"),
    );

    expect(runnerStripped).not.toMatch(OUTLINE_ALPHA_60_RE);
    expect(runnerStripped).not.toContain("bg-slate-50/80");
    expect(runnerStripped).not.toContain("al-gold-container");

    expect(demoStripped).not.toMatch(OUTLINE_ALPHA_60_RE);
    expect(demoStripped).not.toContain("al-gold-container");
    expect(demoStripped).not.toContain("bg-slate-50/80");
    expect(demoStripped).not.toContain("border-[var(--al-bullish)]/40");
  });

  it("20. enforces ZERO private host paths, ZERO personal handles, and ZERO raw checkmarks across BOTH components", () => {
    for (const filePath of [PIPELINE_RUNNER_PATH, GUIDED_DEMO_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(RAW_CHECKMARK);
    }
  });

  it("21. verifies brushed-gold active token parity and strict React hook hygiene across BOTH components", () => {
    const runnerStripped = stripTsxComments(
      fs.readFileSync(PIPELINE_RUNNER_PATH, "utf8"),
    );
    const demoStripped = stripTsxComments(
      fs.readFileSync(GUIDED_DEMO_PATH, "utf8"),
    );

    for (const source of [runnerStripped, demoStripped]) {
      for (const cls of GOLD_ACTIVE_CLASSES) {
        expect(source).toContain(cls);
      }
    }

    // GuidedDemoLauncher remains pure useSyncExternalStore + useState with zero useEffect
    expect(demoStripped).not.toMatch(/\buseEffect\b/);

    // PipelineRunner never calls synchronous setState at the top level of any useEffect
    // (event callbacks like `es.onopen = () => setStreamIssue(null)` are async handlers)
    const effectBodies = extractTopLevelUseEffectBodies(runnerStripped);
    expect(effectBodies.length).toBeGreaterThanOrEqual(1);
    for (const body of effectBodies) {
      const withoutInlineArrowCallbacks = body.replace(/=>\s*[^;]+/g, "=>");
      expect(withoutInlineArrowCallbacks).not.toMatch(
        /\bset(?!(?:Interval|Timeout)\b)[A-Z]\w*\s*\(/,
      );
    }
  });
});
