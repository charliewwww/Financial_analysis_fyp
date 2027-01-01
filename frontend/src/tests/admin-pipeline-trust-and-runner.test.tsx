/**
 * Historic Cycle 223 — Track 223A (299th Vitest Suite, EXACTLY 20 tests):
 * Dedicated Pipeline Control Room (`/admin/pipeline`) surfacing flagship
 * `<PipelineTrustBar />` directly above `<PipelineRunner />` with ultra-concise
 * editorial copy, live engine readiness, collapsible failure breakdown, 1-click
 * retry recovery, US + HKEX (`0700.HK`) submission, classified trigger error
 * handling, and museum-editorial solid-surface + accessibility craft guards.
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

import PipelinePage, * as PipelinePageModule from "@/app/admin/pipeline/page";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type {
  PipelineHealthResponse,
  PipelineRun,
  PipelineTrustSummary,
  RunStartResponse,
  Sector,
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchSectors: vi.fn(),
    triggerRun: vi.fn(),
    fetchRun: vi.fn(),
    sseStreamUrl: vi.fn(
      (runId: string) =>
        `/api/v1/pipeline/runs/${encodeURIComponent(runId)}/stream`,
    ),
  };
});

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

const PIPELINE_PAGE_PATH = path.resolve(
  __dirname,
  "../app/admin/pipeline/page.tsx",
);
const THIS_TEST_PATH = path.resolve(
  __dirname,
  "./admin-pipeline-trust-and-runner.test.tsx",
);

const FORBIDDEN_COLOR_MIX_RE = new RegExp(
  `${["color", "mix"].join("-")}\\s*\\(`,
  "i",
);
const FORBIDDEN_AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const FORBIDDEN_BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const FORBIDDEN_LOW_ALPHA_SOURCE_RE = /\/(?:10|15|20)\b/;
const FORBIDDEN_LOW_ALPHA_DOM_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const FORBIDDEN_DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\//;
const FORBIDDEN_NON_SCRIM_BG_SOURCE_RE = /\bbg-[^\s"'`]+\/[3-9][05]\b/;
const FORBIDDEN_NON_SCRIM_BG_DOM_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate-\d+|zinc-\d+|amber-\d+|emerald-\d+|rose-\d+|red-\d+|green-\d+)\/[3-9][05]\b/;

const PRIVATE_PATH_RE = new RegExp(
  `(?:\\/${["Us", "ers"].join("")}\\/|[A-Z]:\\\\${["Us", "ers"].join("")}\\\\|\\/${["ho", "me"].join("")}\\/|\\\\\\.${["gem", "ini"].join("")}|\\/\\.${["gem", "ini"].join("")}|\\b${["pkb", "ccw"].join("")}\\b)`,
  "i",
);

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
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
    avg_excess_return_pct: 2.4,
    top_failures: [],
    recent_failed_run_ids: [],
    recent_failed_tickers: [],
    last_failure_at: null,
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
    latency_ms: 42,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "run-223a-nvda",
    ticker: "NVDA",
    sector_id: "ai_semiconductors",
    status: "running",
    current_node: "fetch",
    error: null,
    created_at: "2026-12-25T16:00:00Z",
    started_at: "2026-12-25T16:00:01Z",
    finished_at: null,
    signal_card_id: null,
    node_executions: [],
    llm_prompt_tokens: 1400,
    llm_completion_tokens: 360,
    llm_model: "qwen3.5:9b",
    ...overrides,
  };
}

const originalEventSource = globalThis.EventSource;
let activeQueryClients: QueryClient[] = [];

function renderPipelinePage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeQueryClients.push(queryClient);
  const view = render(
    <QueryClientProvider client={queryClient}>
      <PipelinePage />
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
}

function assertDomSolidAndClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(FORBIDDEN_COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(FORBIDDEN_COLOR_MIX_RE);
    expect(cls).not.toMatch(FORBIDDEN_AL_GLASS_RE);
    expect(cls).not.toMatch(FORBIDDEN_BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(FORBIDDEN_LOW_ALPHA_DOM_RE);
    expect(cls).not.toMatch(FORBIDDEN_DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(FORBIDDEN_NON_SCRIM_BG_DOM_RE);
  }
}

// ── Block 1: Static Hygiene & Editorial Contract Guards (4 tests) ────────────

describe("Cycle 223A — Block 1: Static hygiene & Next.js 16 route contract", () => {
  it("1. keeps admin/pipeline/page.tsx a clean Next.js 16 Server Component with metadata + default PipelinePage export only", () => {
    const raw = fs.readFileSync(PIPELINE_PAGE_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    expect(stripped).not.toMatch(/["']use client["']/);
    expect(stripped).toMatch(
      /export\s+const\s+metadata\s*=\s*\{\s*title:\s*["']Analysis Pipeline - MarketPulse["']\s*\}/,
    );
    expect(stripped).toMatch(/export\s+default\s+function\s+PipelinePage\s*\(/);

    expect(PipelinePageModule.metadata).toEqual({
      title: "Analysis Pipeline - MarketPulse",
    });
    expect(typeof PipelinePageModule.default).toBe("function");
    expect(Object.keys(PipelinePageModule).sort()).toEqual([
      "default",
      "metadata",
    ]);
  });

  it("2. mounts PipelineTrustBar directly above PipelineRunner in a mobile-safe shell with concise <= 8 word subtitle", () => {
    const raw = fs.readFileSync(PIPELINE_PAGE_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    expect(stripped).toContain(
      'import { PipelineTrustBar } from "@/components/PipelineTrustBar"',
    );
    expect(stripped).toContain(
      'import { PipelineRunner } from "@/components/PipelineRunner"',
    );
    expect(stripped).toContain("min-w-0 max-w-full space-y-4");
    expect(stripped).toContain(
      "text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100",
    );

    const trustBarPos = stripped.indexOf("<PipelineTrustBar");
    const runnerPos = stripped.indexOf("<PipelineRunner");
    expect(trustBarPos).toBeGreaterThan(-1);
    expect(runnerPos).toBeGreaterThan(trustBarPos);

    const subtitleMatch = stripped.match(/<p[^>]*>([\s\S]*?)<\/p>/);
    expect(subtitleMatch).not.toBeNull();
    const subtitleText = (subtitleMatch?.[1] ?? "").replace(/\s+/g, " ").trim();
    const words = subtitleText.split(" ").filter(Boolean);
    expect(subtitleText).toBe("Run live analysis and track reliability.");
    expect(words.length).toBeLessThanOrEqual(8);
  });

  it("3. enforces zero forbidden glass, blur, translucency, dark-950, and non-scrim wash tokens in admin/pipeline/page.tsx", () => {
    const raw = fs.readFileSync(PIPELINE_PAGE_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(FORBIDDEN_COLOR_MIX_RE);
      expect(content).not.toMatch(FORBIDDEN_AL_GLASS_RE);
      expect(content).not.toMatch(FORBIDDEN_BACKDROP_BLUR_RE);
      expect(content).not.toMatch(FORBIDDEN_LOW_ALPHA_SOURCE_RE);
      expect(content).not.toMatch(FORBIDDEN_DARK_950_TRANSLUCENT_RE);
      expect(content).not.toMatch(FORBIDDEN_NON_SCRIM_BG_SOURCE_RE);
    }
  });

  it("4. enforces zero private host filesystem paths or handles across admin/pipeline/page.tsx and this suite", () => {
    for (const filePath of [PIPELINE_PAGE_PATH, THIS_TEST_PATH]) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).not.toMatch(PRIVATE_PATH_RE);
    }
  });
});

// ── Block 2: Behavioral RTL Integration on /admin/pipeline (16 tests) ────────

describe("Cycle 223A — Block 2: Behavioral RTL coverage of PipelinePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    MockEventSource.instances = [];
    (
      globalThis as unknown as { EventSource: typeof MockEventSource }
    ).EventSource = MockEventSource;

    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
    vi.mocked(api.fetchSectors).mockResolvedValue(SAMPLE_SECTORS);
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
      retried_count: 2,
      skipped_count: 0,
      runs: [],
    });
    vi.mocked(api.triggerRun).mockImplementation(async (body) => ({
      run_id: `run-223a-${body.ticker.toLowerCase()}`,
      status: "pending",
      dry_run: false,
      agent_id: 1,
    }));
    vi.mocked(api.fetchRun).mockImplementation(async (runId) =>
      makeRun({ run_id: runId }),
    );
  });

  afterEach(() => {
    cleanup();
    for (const qc of activeQueryClients) {
      qc.clear();
    }
    activeQueryClients = [];
    (globalThis as unknown as { EventSource: typeof EventSource }).EventSource =
      originalEventSource;
  });

  it("5. renders header, crisp 6-word subtitle, and PipelineTrustBar strictly above PipelineRunner in DOM order", async () => {
    renderPipelinePage();

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Analysis Pipeline",
    });
    expect(heading.className).toContain("text-2xl");
    expect(heading.className).toContain("font-bold");
    expect(heading.className).toContain("tracking-tight");

    const subtitle = screen.getByTestId("admin-pipeline-subtitle");
    expect(subtitle).toHaveTextContent(
      "Run live analysis and track reliability.",
    );

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const runner = screen.getByTestId("pipeline-runner");

    expect(
      Boolean(
        heading.compareDocumentPosition(trustBar) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        trustBar.compareDocumentPosition(runner) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
  });

  it("6. surfaces Judgement Rate %, Verified Accuracy % (+ alpha sub-pill), Reliability %, Engine Ready · Ollama, and Telemetry → link", async () => {
    renderPipelinePage();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");

    const judgementTile = within(trustBar).getByTestId("trust-kpi-judgement");
    expect(judgementTile).toHaveTextContent("Judgement Rate");
    expect(judgementTile).toHaveTextContent("95%");
    expect(judgementTile).toHaveTextContent("19/20 runs");

    const accuracyTile = within(trustBar).getByTestId("trust-kpi-accuracy");
    expect(accuracyTile).toHaveTextContent("Verified Accuracy");
    expect(accuracyTile).toHaveTextContent("75.5%");
    expect(accuracyTile).toHaveTextContent("9/12 5d calls");

    const alphaPill = within(accuracyTile).getByTestId(
      "trust-kpi-accuracy-excess",
    );
    expect(alphaPill).toHaveTextContent("+2.4% α");
    expect(alphaPill.className).toContain("bg-emerald-50");
    expect(alphaPill.className).toContain("dark:bg-[#0d241b]");

    const reliabilityTile = within(trustBar).getByTestId(
      "trust-kpi-reliability",
    );
    expect(reliabilityTile).toHaveTextContent("Reliability");
    expect(reliabilityTile).toHaveTextContent("100%");
    expect(reliabilityTile).toHaveTextContent("20/20 clean");

    const statusBadge = within(trustBar).getByTestId("pipeline-engine-status");
    expect(statusBadge).toHaveAttribute("data-engine-ok", "true");
    expect(statusBadge).toHaveTextContent("Engine Ready");

    const providerSuffix = within(statusBadge).getByTestId(
      "pipeline-engine-provider",
    );
    expect(providerSuffix).toHaveTextContent("· Ollama");
    expect(providerSuffix).toHaveAttribute(
      "title",
      "Ollama · qwen3.5:9b · 42ms",
    );

    const telemetryLink = within(trustBar).getByTestId(
      "pipeline-trust-telemetry-link",
    );
    expect(telemetryLink).toHaveAttribute("href", "/observability");
    expect(telemetryLink).toHaveTextContent("Telemetry →");
  });

  it("7. renders rose negative alpha (-1.2% α), neutral zero alpha (0.0% α), and omits alpha sub-pill when no calls are scored", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({
        accuracy_pct: 42.5,
        accuracy_correct: 5,
        accuracy_scored: 12,
        avg_excess_return_pct: -1.2,
      }),
    );

    const negView = renderPipelinePage();
    const negAlpha = await screen.findByTestId("trust-kpi-accuracy-excess");
    expect(negAlpha).toHaveTextContent("-1.2% α");
    expect(negAlpha.className).toContain("bg-rose-50");
    expect(negAlpha.className).toContain("dark:bg-[#2a1219]");
    negView.unmount();

    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({
        accuracy_pct: 50,
        accuracy_correct: 5,
        accuracy_scored: 10,
        avg_excess_return_pct: 0,
      }),
    );
    const zeroView = renderPipelinePage();
    const zeroAlpha = await screen.findByTestId("trust-kpi-accuracy-excess");
    expect(zeroAlpha).toHaveTextContent("0.0% α");
    expect(zeroAlpha.className).toContain("bg-slate-100");
    zeroView.unmount();

    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({
        accuracy_pct: null,
        accuracy_correct: 0,
        accuracy_scored: 0,
        accuracy_pending: 6,
        avg_excess_return_pct: 1.5,
      }),
    );
    renderPipelinePage();
    const pendingTile = await screen.findByTestId("trust-kpi-accuracy");
    expect(pendingTile).toHaveTextContent("6 pending");
    expect(screen.queryByTestId("trust-kpi-accuracy-excess")).toBeNull();
  });

  it("8. surfaces Engine Offline + Settings link on both TrustBar and Runner preflight while keeping submit enabled", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        provider: "ollama",
        category: "provider_offline",
        label: "Engine Offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderPipelinePage();

    const trustStatus = await screen.findByTestId("pipeline-engine-status");
    expect(trustStatus).toHaveAttribute("data-engine-ok", "false");
    expect(trustStatus).toHaveTextContent("Engine Offline");
    expect(trustStatus).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );
    const trustSettingsLink = within(trustStatus).getByRole("link", {
      name: "Settings",
    });
    expect(trustSettingsLink).toHaveAttribute("href", "/settings");

    const runnerBar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(runnerBar).toHaveAttribute("data-engine-ok", "false");
    expect(runnerBar).toHaveTextContent("Engine Offline");
    expect(
      within(runnerBar).getByTestId("pipeline-runner-health-settings"),
    ).toHaveAttribute("href", "/settings");

    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    expect(
      screen.getByRole("button", { name: /run analysis/i }),
    ).not.toBeDisabled();
  });

  it("9. toggles collapsible multi-error breakdown (+2 more / Hide) with deduplicated Affected US+HKEX tickers and Settings/Telemetry links", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 6,
        reliability_pct: 70,
        recent_failed_run_ids: ["run-f1", "run-f2", "run-f3"],
        recent_failed_tickers: ["NVDA", "0700.HK", "NVDA", "9988.HK"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 3,
            hint: "Start Ollama or switch provider.",
          },
          {
            category: "timeout",
            label: "Request timeout",
            count: 2,
            hint: "Choose a faster model.",
          },
          {
            category: "rate_limit",
            label: "Rate limit",
            count: 1,
            hint: "Wait 30s before retrying.",
          },
        ],
      }),
    );

    renderPipelinePage();

    const hintStrip = await screen.findByTestId("pipeline-trust-failure-hint");
    expect(hintStrip).toHaveTextContent(
      "Top error: Engine offline (3) — Start Ollama or switch provider.",
    );

    const toggle = within(hintStrip).getByTestId(
      "pipeline-trust-error-breakdown-toggle",
    );
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("+2 more");
    expect(
      screen.queryByTestId("pipeline-trust-error-breakdown-list"),
    ).toBeNull();

    fireEvent.click(toggle);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("Hide");

    const breakdown = within(hintStrip).getByTestId(
      "pipeline-trust-error-breakdown-list",
    );
    expect(breakdown).toHaveTextContent("Engine offline");
    expect(breakdown).toHaveTextContent("Request timeout");
    expect(breakdown).toHaveTextContent("Rate limit");
    expect(
      within(breakdown).getByTestId("pipeline-trust-failed-tickers"),
    ).toHaveTextContent("Affected: NVDA, 0700.HK, 9988.HK");
    expect(
      within(breakdown).getByTestId("pipeline-trust-breakdown-settings-link"),
    ).toHaveAttribute("href", "/settings");
    expect(
      within(breakdown).getByTestId("pipeline-trust-breakdown-telemetry-link"),
    ).toHaveAttribute("href", "/observability");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("+2 more");
    expect(
      screen.queryByTestId("pipeline-trust-error-breakdown-list"),
    ).toBeNull();
  });

  it("10. executes 1-click Retry Failed on /admin/pipeline with query invalidation, complete cue, and Retried 2 feedback", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        reliability_pct: 90,
        recent_failed_run_ids: ["run-f1", "run-f2"],
        recent_failed_tickers: ["NVDA", "0700.HK"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 2,
            hint: "Start Ollama or switch provider.",
          },
        ],
      }),
    );

    const { queryClient } = renderPipelinePage();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry Failed (2)");

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(api.retryFailedPipelineRuns).toHaveBeenCalledWith({
        run_ids: ["run-f1", "run-f2"],
      });
    });

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["runs"] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["pipeline-trust"],
    });

    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 2");
    });
    expect(retryBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("11. surfaces classified 503 retry error alert with Settings → link and clears alert on recovery", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        reliability_pct: 90,
        recent_failed_run_ids: ["run-503-a", "run-503-b"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 2,
            hint: "Start Ollama or switch provider.",
          },
        ],
      }),
    );
    vi.mocked(api.retryFailedPipelineRuns)
      .mockRejectedValueOnce(
        new Error("503 Service Unavailable — Ollama unreachable"),
      )
      .mockResolvedValueOnce({ retried_count: 2, skipped_count: 0, runs: [] });

    renderPipelinePage();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);

    const alert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );
    expect(
      within(alert).getByTestId("pipeline-trust-retry-settings-link"),
    ).toHaveAttribute("href", "/settings");

    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 2");
    });
    expect(screen.queryByTestId("pipeline-trust-retry-error")).toBeNull();
  });

  it("12. syncs live health refresh from TrustBar across both TrustBar and Runner via shared query cache", async () => {
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          provider: "ollama",
          label: "Engine Offline",
          hint: "Start Ollama.",
        }),
      )
      .mockResolvedValueOnce(
        makeHealth({
          ok: true,
          provider: "openrouter",
          model: "anthropic/claude-3.5-haiku",
          latency_ms: 118,
        }),
      );

    renderPipelinePage();

    expect(
      await screen.findByTestId("pipeline-engine-status"),
    ).toHaveAttribute("data-engine-ok", "false");
    expect(
      await screen.findByTestId("pipeline-runner-health-bar"),
    ).toHaveAttribute("data-engine-ok", "false");

    fireEvent.click(screen.getByTestId("pipeline-health-refresh-btn"));

    await waitFor(() => {
      expect(api.fetchPipelineHealth).toHaveBeenCalledWith(true);
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    const providerTag = await screen.findByTestId("pipeline-engine-provider");
    expect(providerTag).toHaveTextContent("· OpenRouter");
    expect(screen.getByTestId("pipeline-runner-health-bar")).toHaveAttribute(
      "data-engine-ok",
      "true",
    );
    expect(screen.getByTestId("pipeline-runner-health-model")).toHaveTextContent(
      "anthropic/claude-3.5-haiku",
    );
  });

  it("13. triggers force health recheck from Runner preflight bar and flips Offline -> Ready across the page", async () => {
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          provider: "ollama",
          label: "Engine Offline",
          hint: "Start Ollama.",
        }),
      )
      .mockResolvedValueOnce(
        makeHealth({
          ok: true,
          provider: "ollama",
          model: "qwen3.5:9b",
          latency_ms: 35,
        }),
      );

    renderPipelinePage();

    const runnerBar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(runnerBar).toHaveAttribute("data-engine-ok", "false");

    fireEvent.click(screen.getByTestId("pipeline-runner-health-refresh"));

    await waitFor(() => {
      expect(api.fetchPipelineHealth).toHaveBeenCalledWith(true);
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(screen.getByTestId("pipeline-runner-health-bar")).toHaveAttribute(
        "data-engine-ok",
        "true",
      );
    });
    expect(screen.getByTestId("pipeline-engine-status")).toHaveAttribute(
      "data-engine-ok",
      "true",
    );
    expect(screen.getByTestId("pipeline-engine-provider")).toHaveTextContent(
      "· Ollama",
    );
  });

  it("14. validates invalid ticker !!! inline with role=alert, blocks submission, and clears for NVDA and 0700.HK", async () => {
    renderPipelinePage();

    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    const tickerInput = screen.getByLabelText("Ticker");
    const submitBtn = screen.getByRole("button", { name: /run analysis/i });

    fireEvent.change(tickerInput, { target: { value: "!!!" } });
    expect(tickerInput).toHaveAttribute("aria-invalid", "true");
    expect(submitBtn).toBeDisabled();

    const alert = screen.getByTestId("pipeline-runner-ticker-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(/valid US or HKEX symbol/i);

    fireEvent.submit(tickerInput.closest("form")!);
    expect(api.triggerRun).not.toHaveBeenCalled();

    fireEvent.change(tickerInput, { target: { value: "0700.HK" } });
    expect(tickerInput).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByTestId("pipeline-runner-ticker-error")).toBeNull();
    expect(submitBtn).not.toBeDisabled();

    fireEvent.change(tickerInput, { target: { value: "NVDA" } });
    expect(tickerInput).toHaveAttribute("aria-invalid", "false");
    expect(submitBtn).not.toBeDisabled();
  });

  it("15. submits US ticker NVDA with optimistic queueing status and mounts live stream view", async () => {
    let resolveTrigger!: (resp: RunStartResponse) => void;
    vi.mocked(api.triggerRun).mockImplementationOnce(
      () =>
        new Promise<RunStartResponse>((resolve) => {
          resolveTrigger = resolve;
        }),
    );
    vi.mocked(api.fetchRun).mockResolvedValueOnce(
      makeRun({
        run_id: "run-us-nvda-223a",
        ticker: "NVDA",
        sector_id: "ai_semiconductors",
      }),
    );

    renderPipelinePage();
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

    await act(async () => {
      resolveTrigger({
        run_id: "run-us-nvda-223a",
        status: "pending",
        dry_run: false,
        agent_id: 1,
      });
      await Promise.resolve();
    });

    await screen.findByTestId("pipeline-runner-stream");
    expect(api.triggerRun).toHaveBeenCalledWith({
      ticker: "NVDA",
      sector_id: "ai_semiconductors",
    });
    expect(
      await screen.findByTestId("pipeline-runner-ticker-pill"),
    ).toHaveTextContent("NVDA");
    expect(MockEventSource.instances).toHaveLength(1);
    expect(MockEventSource.instances[0]?.url).toContain("run-us-nvda-223a");
  });

  it("16. submits HKEX ticker 0700.HK with uppercase normalization, sector context, and live HKEX stream pill", async () => {
    vi.mocked(api.triggerRun).mockResolvedValueOnce({
      run_id: "run-hk-0700-223a",
      status: "pending",
      dry_run: false,
      agent_id: 1,
    });
    vi.mocked(api.fetchRun).mockResolvedValueOnce(
      makeRun({
        run_id: "run-hk-0700-223a",
        ticker: "0700.HK",
        sector_id: "hk_china_tech",
      }),
    );

    renderPipelinePage();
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

    await screen.findByTestId("pipeline-runner-stream");
    expect(api.triggerRun).toHaveBeenCalledWith({
      ticker: "0700.HK",
      sector_id: "hk_china_tech",
    });
    expect(
      await screen.findByTestId("pipeline-runner-ticker-pill"),
    ).toHaveTextContent("0700.HK");
  });

  it("17. maps 503 trigger failure to crisp Engine offline alert + Settings → link without raw HTTP jargon", async () => {
    vi.mocked(api.triggerRun).mockRejectedValueOnce(
      new ApiError(503, "503 Service Unavailable: WinError 10061 refused"),
    );

    renderPipelinePage();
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
    expect(alert.textContent).not.toMatch(/503|WinError|Service Unavailable/i);

    const settingsLink = within(alert).getByTestId(
      "pipeline-runner-trigger-error-settings",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
  });

  it("18. maps 401 trigger failure to crisp Invalid API key alert + Settings → link without raw HTTP jargon", async () => {
    vi.mocked(api.triggerRun).mockRejectedValueOnce(
      new ApiError(401, "401 Unauthorized: invalid_api_key"),
    );

    renderPipelinePage();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("Invalid API key");
    expect(alert).toHaveTextContent("Verify your key in Settings.");
    expect(alert.textContent).not.toMatch(/401|invalid_api_key/i);
    expect(
      within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveAttribute("href", "/settings");
  });

  it("19. maps 429 trigger failure to crisp Rate limit alert + Settings → link without raw HTTP jargon", async () => {
    vi.mocked(api.triggerRun).mockRejectedValueOnce(
      new ApiError(429, "429 Too Many Requests: quota exhausted"),
    );

    renderPipelinePage();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("Rate limit");
    expect(alert).toHaveTextContent(
      "Wait 30s or switch to a free/local model.",
    );
    expect(alert.textContent).not.toMatch(/429|Too Many Requests/i);
    expect(
      within(alert).getByTestId("pipeline-runner-trigger-error-settings"),
    ).toHaveTextContent("Settings →");
  });

  it("20. enforces mobile-safe classes, solid surface DOM hygiene, and zero nested interactive controls (a button, button a)", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 3,
        reliability_pct: 85,
        recent_failed_run_ids: ["f-1", "f-2", "f-3"],
        recent_failed_tickers: ["NVDA", "0700.HK"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 2,
            hint: "Start Ollama or switch provider.",
          },
          {
            category: "timeout",
            label: "Request timeout",
            count: 1,
            hint: "Pick a faster model.",
          },
        ],
      }),
    );

    const { container } = renderPipelinePage();

    const pageRoot = await screen.findByTestId("admin-pipeline-page");
    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const runner = screen.getByTestId("pipeline-runner");

    expect(pageRoot.className).toContain("min-w-0");
    expect(pageRoot.className).toContain("max-w-full");
    expect(trustBar.className).toContain("min-w-0");
    expect(trustBar.className).toContain("max-w-full");
    expect(runner.className).toContain("min-w-0");
    expect(runner.className).toContain("max-w-full");

    // Expand failure breakdown so every interactive control is mounted
    fireEvent.click(
      await screen.findByTestId("pipeline-trust-error-breakdown-toggle"),
    );
    await screen.findByTestId("pipeline-trust-error-breakdown-list");

    assertDomSolidAndClean(container);
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });
});
