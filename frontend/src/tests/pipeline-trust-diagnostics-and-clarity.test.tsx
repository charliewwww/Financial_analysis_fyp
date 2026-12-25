/**
 * Cycle 221 — Track 221B (294th Vitest Suite, 20 focused tests):
 * `<PipelineTrustBar />` clarity, transparent diagnostics & solid museum-editorial polish:
 * 1. Crisp live engine provider suffix (`· Ollama` / `· OpenRouter`) with model+latency title.
 * 2. Collapsible multi-error breakdown progressive disclosure (`+N more` / `Details` / `Hide`),
 *    affected US + HKEX tickers (`0700.HK`), and conditional `Settings →` + `Telemetry →` links.
 * 3. Concise average excess return alpha badge (`+2.4% α` / `-1.1% α` / `0.0% α`) on Verified Accuracy.
 * 4. Solid Light/Dark surfaces, retry classification recovery, health refresh, market scoping,
 *    zero nested interactives, and print-hidden hygiene.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  PipelineTrustBar,
  type PipelineTrustBarProps,
} from "@/components/PipelineTrustBar";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
} from "@/types/api";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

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

function renderTrustBar(props: PipelineTrustBarProps = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <PipelineTrustBar {...props} />
    </QueryClientProvider>,
  );
  return { ...utils, queryClient };
}

function readSource(relativeFromTests: string): string {
  return fs.readFileSync(path.resolve(__dirname, relativeFromTests), "utf8");
}

// ── 1. Static Hygiene & Solid Museum-Editorial Guardrails (3 tests) ──────────

describe("Cycle 221B — Static hygiene & solid museum-editorial polish", () => {
  it("1. enforces zero color-mix(, zero .al-glass, zero backdrop-blur, zero /10|/15|/20 washes, and zero dark:bg-*-950/ in PipelineTrustBar.tsx", () => {
    const source = readSource("../components/PipelineTrustBar.tsx");
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");
    const forbiddenColorMix = ["color", "mix("].join("-");

    expect(source).not.toContain(forbiddenColorMix);
    expect(source).not.toContain(forbiddenGlass);
    expect(source).not.toContain(forbiddenBlur);
    expect(source).not.toMatch(/\/(?:10|15|20)\b/);
    expect(source).not.toMatch(/dark:bg-[a-z]+-950\//);
  });

  it("2. enforces crisp solid Light/Dark classes and zero setState calls inside useEffect in PipelineTrustBar.tsx", () => {
    const source = readSource("../components/PipelineTrustBar.tsx");

    for (const solidToken of [
      "bg-white",
      "bg-slate-50",
      "dark:bg-[#161e2e]",
      "dark:bg-[#0f172a]",
      "dark:bg-[#0d241b]",
      "dark:bg-[#2a1219]",
      "border-emerald-300",
      "dark:border-emerald-800",
      "border-rose-300",
      "dark:border-rose-800",
    ]) {
      expect(source).toContain(solidToken);
    }

    const effectBlocks =
      source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });

  it("3. enforces zero private host filesystem paths across PipelineTrustBar.tsx, types/api.ts, and this test file", () => {
    const usersWord = ["Us", "ers"].join("");
    const homeWord = ["ho", "me"].join("");
    const dotHidden = ["\\.", "gem", "ini"].join("");
    const privatePathRe = new RegExp(
      `(?:\\/${usersWord}\\/|[A-Z]:\\\\${usersWord}\\\\|\\/${homeWord}\\/|\\\\${dotHidden}|\\/${dotHidden})`,
      "i",
    );

    for (const rel of [
      "../components/PipelineTrustBar.tsx",
      "../types/api.ts",
      "./pipeline-trust-diagnostics-and-clarity.test.tsx",
    ]) {
      expect(readSource(rel)).not.toMatch(privatePathRe);
    }
  });
});

// ── 2. Live Engine Provider Tag on Engine Ready (3 tests) ────────────────────

describe("Cycle 221B — Live engine provider tag on Engine Ready", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
      retried_count: 2,
      skipped_count: 0,
      runs: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("4. appends muted · Ollama provider suffix inside Engine Ready with model+latency title when non-compact", async () => {
    renderTrustBar();

    const bar = await screen.findByTestId("pipeline-trust-bar");
    const statusBadge = await screen.findByTestId("pipeline-engine-status");
    expect(statusBadge).toHaveAttribute("data-engine-ok", "true");
    expect(statusBadge).toHaveTextContent("Engine Ready");

    const providerTag = within(statusBadge).getByTestId(
      "pipeline-engine-provider",
    );
    expect(providerTag).toHaveTextContent("· Ollama");
    expect(providerTag).toHaveAttribute(
      "title",
      "Ollama · qwen3.5:9b · 42ms",
    );

    const words = (bar.textContent ?? "")
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0);
    expect(words.length).toBeLessThan(45);
  });

  it("5. renders · OpenRouter and title-cased custom provider names with full model and latency title", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: true,
        provider: "openrouter",
        model: "google/gemini-2.5-flash",
        latency_ms: 148,
      }),
    );

    const view = renderTrustBar();
    const openRouterTag = await screen.findByTestId("pipeline-engine-provider");
    expect(openRouterTag).toHaveTextContent("· OpenRouter");
    expect(openRouterTag).toHaveAttribute(
      "title",
      "OpenRouter · google/gemini-2.5-flash · 148ms",
    );
    view.unmount();

    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: true,
        provider: "custom_cloud",
        model: "custom-v2",
        latency_ms: 91,
      }),
    );
    renderTrustBar();
    const customTag = await screen.findByTestId("pipeline-engine-provider");
    expect(customTag).toHaveTextContent("· Custom Cloud");
    expect(customTag).toHaveAttribute("title", "Custom Cloud · custom-v2 · 91ms");
  });

  it("6. omits pipeline-engine-provider suffix in compact mode or when provider string is blank", async () => {
    const compactView = renderTrustBar({ compact: true });
    const compactStatus = await screen.findByTestId("pipeline-engine-status");
    expect(compactStatus).toHaveTextContent("Engine Ready");
    expect(screen.queryByTestId("pipeline-engine-provider")).toBeNull();
    compactView.unmount();

    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: true, provider: "   ", model: "qwen3.5:9b", latency_ms: 20 }),
    );
    renderTrustBar({ compact: false });
    const blankProviderStatus = await screen.findByTestId(
      "pipeline-engine-status",
    );
    expect(blankProviderStatus).toHaveTextContent("Engine Ready");
    expect(screen.queryByTestId("pipeline-engine-provider")).toBeNull();
  });
});

// ── 3. Collapsible Multi-Error Breakdown Disclosure (5 tests) ────────────────

describe("Cycle 221B — Collapsible multi-error breakdown disclosure", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
      retried_count: 3,
      skipped_count: 0,
      runs: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("7. keeps single-category failure strip ultra-concise with zero toggle or extra words when no failed tickers exist", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        reliability_pct: 90,
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 2,
            hint: "Start Ollama or switch provider in Settings.",
          },
        ],
        recent_failed_tickers: [],
      }),
    );

    renderTrustBar();

    const hintStrip = await screen.findByTestId("pipeline-trust-failure-hint");
    expect(hintStrip).toHaveTextContent(
      "Top error: Engine offline (2) — Start Ollama or switch provider in Settings.",
    );
    expect(
      screen.queryByTestId("pipeline-trust-error-breakdown-toggle"),
    ).toBeNull();
    expect(
      screen.queryByTestId("pipeline-trust-error-breakdown-list"),
    ).toBeNull();
  });

  it("8. toggles +2 more / Hide with aria-expanded and tick cue to reveal all failure buckets inside solid Light/Dark panel", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 6,
        reliability_pct: 70,
        recent_failed_run_ids: ["f-1", "f-2", "f-3"],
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

    renderTrustBar();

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

    // Expand
    fireEvent.click(toggle);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("Hide");

    const panel = within(hintStrip).getByTestId(
      "pipeline-trust-error-breakdown-list",
    );
    expect(panel.className).toContain("bg-white");
    expect(panel.className).toContain("border-rose-200");
    expect(panel.className).toContain("dark:bg-[#161e2e]");
    expect(panel.className).toContain("dark:border-rose-900");

    expect(panel).toHaveTextContent("Engine offline");
    expect(panel).toHaveTextContent("Start Ollama or switch provider.");
    expect(panel).toHaveTextContent("Request timeout");
    expect(panel).toHaveTextContent("Choose a faster model.");
    expect(panel).toHaveTextContent("Rate limit");
    expect(panel).toHaveTextContent("Wait 30s before retrying.");

    // Collapse cleanly
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("+2 more");
    expect(
      screen.queryByTestId("pipeline-trust-error-breakdown-list"),
    ).toBeNull();
  });

  it("9. renders Details toggle for 1 error category + US/HKEX recent_failed_tickers and displays deduplicated Affected row", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 3,
        reliability_pct: 85,
        top_failures: [
          {
            category: "timeout",
            label: "Model timeout",
            count: 3,
            hint: "Retry or pick a faster model.",
          },
        ],
        recent_failed_tickers: ["NVDA", "0700.HK", "NVDA", "9988.HK"],
      }),
    );

    renderTrustBar();

    const toggle = await screen.findByTestId(
      "pipeline-trust-error-breakdown-toggle",
    );
    expect(toggle).toHaveTextContent("Details");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);

    const panel = screen.getByTestId("pipeline-trust-error-breakdown-list");
    const affectedRow = within(panel).getByTestId(
      "pipeline-trust-failed-tickers",
    );
    expect(affectedRow).toHaveTextContent("Affected: NVDA, 0700.HK, 9988.HK");
  });

  it("10. displays conditional Settings → and Telemetry → links inside expanded breakdown for offline, auth, timeout, rate_limit, and quota errors", async () => {
    for (const category of [
      "offline",
      "auth",
      "timeout",
      "rate_limit",
      "quota",
    ]) {
      vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
        makeTrustSummary({
          failed_runs: 2,
          top_failures: [
            {
              category,
              label: `Category ${category}`,
              count: 2,
              hint: "Check provider settings.",
            },
          ],
          recent_failed_tickers: ["0700.HK"],
        }),
      );

      const view = renderTrustBar();
      const toggle = await screen.findByTestId(
        "pipeline-trust-error-breakdown-toggle",
      );
      fireEvent.click(toggle);

      const panel = screen.getByTestId("pipeline-trust-error-breakdown-list");
      const settingsLink = within(panel).getByTestId(
        "pipeline-trust-breakdown-settings-link",
      );
      expect(settingsLink).toHaveAttribute("href", "/settings");
      expect(settingsLink).toHaveTextContent("Settings →");

      const telemetryLink = within(panel).getByTestId(
        "pipeline-trust-breakdown-telemetry-link",
      );
      expect(telemetryLink).toHaveAttribute("href", "/observability");
      expect(telemetryLink).toHaveTextContent("Telemetry →");

      view.unmount();
    }
  });

  it("11. omits Settings → link inside breakdown for generic/unknown failure categories while preserving Telemetry →", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        top_failures: [
          {
            category: "unknown",
            label: "Unexpected parse issue",
            count: 1,
            hint: "Inspect stage payload in Telemetry.",
          },
          {
            category: "validation_error",
            label: "Schema mismatch",
            count: 1,
            hint: "Retry run to regenerate output.",
          },
        ],
        recent_failed_tickers: ["MSFT"],
      }),
    );

    renderTrustBar();

    fireEvent.click(
      await screen.findByTestId("pipeline-trust-error-breakdown-toggle"),
    );

    const panel = screen.getByTestId("pipeline-trust-error-breakdown-list");
    expect(
      within(panel).queryByTestId("pipeline-trust-breakdown-settings-link"),
    ).toBeNull();
    expect(
      within(panel).getByTestId("pipeline-trust-breakdown-telemetry-link"),
    ).toHaveAttribute("href", "/observability");
  });
});

// ── 4. Average Excess Alpha Badge on Verified Accuracy (3 tests) ─────────────

describe("Cycle 221B — Concise excess alpha badge on Verified Accuracy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  });

  afterEach(() => {
    cleanup();
  });

  it("12. renders emerald +2.4% α sub-pill beside accuracySub when accuracy_scored > 0 and avg_excess_return_pct is positive", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        accuracy_pct: 75.5,
        accuracy_correct: 9,
        accuracy_scored: 12,
        avg_excess_return_pct: 2.4,
      }),
    );

    renderTrustBar();

    const accuracyTile = await screen.findByTestId("trust-kpi-accuracy");
    expect(accuracyTile).toHaveTextContent("9/12 5d calls");

    const alphaBadge = within(accuracyTile).getByTestId(
      "trust-kpi-accuracy-excess",
    );
    expect(alphaBadge).toHaveTextContent("+2.4% α");
    expect(alphaBadge.className).toContain("bg-emerald-50");
    expect(alphaBadge.className).toContain("dark:bg-[#0d241b]");
    expect(alphaBadge.className).toContain("text-emerald-700");
    expect(alphaBadge.className).toContain("tabular-nums");
  });

  it("13. renders rose -1.1% α badge for negative excess return and slate 0.0% α badge for zero excess return", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({
        accuracy_scored: 10,
        accuracy_correct: 4,
        accuracy_pct: 40,
        avg_excess_return_pct: -1.1,
      }),
    );

    const negView = renderTrustBar();
    const negBadge = await screen.findByTestId("trust-kpi-accuracy-excess");
    expect(negBadge).toHaveTextContent("-1.1% α");
    expect(negBadge.className).toContain("bg-rose-50");
    expect(negBadge.className).toContain("dark:bg-[#2a1219]");
    expect(negBadge.className).toContain("text-rose-700");
    negView.unmount();

    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({
        accuracy_scored: 10,
        accuracy_correct: 5,
        accuracy_pct: 50,
        avg_excess_return_pct: -0,
      }),
    );

    renderTrustBar();
    const zeroBadge = await screen.findByTestId("trust-kpi-accuracy-excess");
    expect(zeroBadge).toHaveTextContent("0.0% α");
    expect(zeroBadge.className).toContain("bg-slate-100");
    expect(zeroBadge.className).toContain("dark:bg-slate-800");
    expect(zeroBadge.className).toContain("text-slate-600");
  });

  it("14. omits trust-kpi-accuracy-excess when avg_excess_return_pct is null, compact is true, or accuracy_scored === 0", async () => {
    // Case A: null avg_excess_return_pct
    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({ accuracy_scored: 12, avg_excess_return_pct: null }),
    );
    const viewNull = renderTrustBar();
    await screen.findByTestId("trust-kpi-accuracy");
    expect(screen.queryByTestId("trust-kpi-accuracy-excess")).toBeNull();
    viewNull.unmount();

    // Case B: compact mode
    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({ accuracy_scored: 12, avg_excess_return_pct: 2.4 }),
    );
    const viewCompact = renderTrustBar({ compact: true });
    await screen.findByTestId("trust-kpi-accuracy");
    expect(screen.queryByTestId("trust-kpi-accuracy-excess")).toBeNull();
    viewCompact.unmount();

    // Case C: accuracy_scored === 0
    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({
        accuracy_scored: 0,
        accuracy_correct: 0,
        accuracy_pending: 5,
        avg_excess_return_pct: 1.9,
      }),
    );
    renderTrustBar();
    await screen.findByTestId("trust-kpi-accuracy");
    expect(screen.queryByTestId("trust-kpi-accuracy-excess")).toBeNull();
  });
});

// ── 5. Retry Recovery, Health Refresh, Market Scope, A11y & Print (6 tests) ──

describe("Cycle 221B — Retry recovery, health refresh, market scope, a11y & print hygiene", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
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
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
      retried_count: 2,
      skipped_count: 0,
      runs: [],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("15. completes 1-click Retry Failed flow with query invalidation, complete cue, and single-icon Retried feedback", async () => {
    const { queryClient } = renderTrustBar();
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
    expect(retryBtn.className).toContain("dark:bg-[#0d241b]");
    expect(retryBtn.textContent).not.toContain("✓");
    expect(retryBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("16. renders classified 503 offline and 401 auth retry alerts with 1-click Settings → link", async () => {
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("503 Service Unavailable — Ollama unreachable"),
    );

    const offlineView = renderTrustBar();
    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));

    const offlineAlert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(offlineAlert).toHaveAttribute("role", "alert");
    expect(offlineAlert).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );
    expect(
      within(offlineAlert).getByTestId("pipeline-trust-retry-settings-link"),
    ).toHaveAttribute("href", "/settings");
    offlineView.unmount();

    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("401 Invalid API key"),
    );
    renderTrustBar();
    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));

    const authAlert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(authAlert).toHaveTextContent(
      "Invalid API key — verify your provider key in Settings.",
    );
    expect(
      within(authAlert).getByTestId("pipeline-trust-retry-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });

  it("17. classifies 429 rate-limit (without Settings link) and 504 timeout (with Settings link) and clears alert on recovery", async () => {
    vi.mocked(api.retryFailedPipelineRuns)
      .mockRejectedValueOnce(new Error("429 Rate limit exceeded"))
      .mockRejectedValueOnce(new Error("504 Gateway Timeout"))
      .mockResolvedValueOnce({ retried_count: 2, skipped_count: 0, runs: [] });

    renderTrustBar();
    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");

    // 429 rate limit
    fireEvent.click(retryBtn);
    const rateAlert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(rateAlert).toHaveTextContent(
      "Rate limit reached — wait 30s or switch to a free/local model.",
    );
    expect(
      within(rateAlert).queryByTestId("pipeline-trust-retry-settings-link"),
    ).toBeNull();

    // 504 timeout
    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(screen.getByTestId("pipeline-trust-retry-error")).toHaveTextContent(
        "Engine timed out — retry or choose a faster model.",
      );
    });
    expect(
      screen.getByTestId("pipeline-trust-retry-settings-link"),
    ).toHaveAttribute("href", "/settings");

    // Clean recovery clears error alert
    fireEvent.click(retryBtn);
    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 2");
    });
    expect(screen.queryByTestId("pipeline-trust-retry-error")).toBeNull();
  });

  it("18. refreshes live health with force=true and transitions cleanly from Engine Offline to Engine Ready · OpenRouter", async () => {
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
          latency_ms: 112,
        }),
      );

    renderTrustBar();

    expect(await screen.findByTestId("pipeline-engine-status")).toHaveTextContent(
      "Engine Offline",
    );

    fireEvent.click(screen.getByTestId("pipeline-health-refresh-btn"));

    await waitFor(() => {
      expect(api.fetchPipelineHealth).toHaveBeenCalledWith(true);
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    const providerTag = await screen.findByTestId("pipeline-engine-provider");
    expect(providerTag).toHaveTextContent("· OpenRouter");
    expect(providerTag).toHaveAttribute(
      "title",
      "OpenRouter · anthropic/claude-3.5-haiku · 112ms",
    );
  });

  it("19. forwards us and hk market scopes and renders solid opaque KPI tiles with mobile-safe min-w-0 max-w-full", async () => {
    const usView = renderTrustBar({ market: "us" });
    await screen.findByTestId("pipeline-trust-bar");
    expect(api.fetchPipelineTrust).toHaveBeenCalledWith("us");

    for (const testId of [
      "trust-kpi-judgement",
      "trust-kpi-accuracy",
      "trust-kpi-reliability",
    ]) {
      const tile = screen.getByTestId(testId);
      expect(tile.className).toContain("bg-slate-50");
      expect(tile.className).toContain("dark:bg-[#0f172a]");
      expect(tile.className).toContain("min-w-0");
      expect(tile.className).toContain("max-w-full");
      expect(tile.className).not.toContain("bg-slate-50/80");
      expect(tile.className).not.toContain("dark:bg-slate-900/60");
    }
    usView.unmount();

    renderTrustBar({ market: "hk" });
    await screen.findByTestId("pipeline-trust-bar");
    expect(api.fetchPipelineTrust).toHaveBeenCalledWith("hk");
  });

  it("20. enforces zero nested interactive elements and print:hidden hygiene across all controls including expanded breakdown", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        hint: "Start Ollama.",
      }),
    );
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 4,
        recent_failed_run_ids: ["f-1", "f-2"],
        recent_failed_tickers: ["NVDA", "0700.HK"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 3,
            hint: "Start Ollama.",
          },
          {
            category: "timeout",
            label: "Timeout",
            count: 1,
            hint: "Pick a faster model.",
          },
        ],
      }),
    );
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("503 Engine offline"),
    );

    const { container } = renderTrustBar();

    // Trigger retry alert AND expand multi-error breakdown so every interactive control is live
    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));
    await screen.findByTestId("pipeline-trust-retry-settings-link");

    const breakdownToggle = screen.getByTestId(
      "pipeline-trust-error-breakdown-toggle",
    );
    fireEvent.click(breakdownToggle);
    await screen.findByTestId("pipeline-trust-error-breakdown-list");

    // Zero nested interactive controls
    expect(
      container.querySelector("a button, button a, button button, a a"),
    ).toBeNull();

    // Print hygiene on all interactive action controls
    for (const testId of [
      "pipeline-health-refresh-btn",
      "pipeline-trust-retry-btn",
      "pipeline-trust-telemetry-link",
      "pipeline-trust-retry-error",
      "pipeline-trust-error-breakdown-toggle",
    ]) {
      const el = screen.getByTestId(testId);
      expect(el.className).toContain("al-print-hide");
      expect(el.className).toContain("print:hidden");
    }
    const breakdownFooter = screen
      .getByTestId("pipeline-trust-breakdown-settings-link")
      .parentElement as HTMLElement;
    expect(breakdownFooter.className).toContain("al-print-hide");
    expect(breakdownFooter.className).toContain("print:hidden");
  });
});
