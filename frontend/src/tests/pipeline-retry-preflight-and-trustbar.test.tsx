/**
 * Cycle 209 — Track 209B (261st Vitest Suite, 20 focused tests):
 * Classified retry error recovery (`classifyTrustRetryError`), inline 1-click
 * `/settings` link inside `PipelineTrustBar` retry alerts, and solid opaque
 * dark semantic surfaces (`dark:bg-[#0d241b]`, `dark:bg-[#2a1219]`).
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
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  PipelineTrustBar,
  classifyTrustRetryError,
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
    judgement_rate_pct: 90,
    judged_runs: 18,
    completed_runs: 20,
    directional_rate_pct: 80,
    directional_cards: 16,
    total_cards: 20,
    reliability_pct: 85,
    terminal_runs: 20,
    failed_runs: 3,
    active_runs: 0,
    accuracy_pct: 75,
    accuracy_correct: 9,
    accuracy_scored: 12,
    accuracy_pending: 4,
    avg_excess_return_pct: 2.1,
    top_failures: [
      {
        category: "provider_offline",
        label: "Engine offline",
        count: 3,
        hint: "Start Ollama or switch provider in Settings.",
      },
    ],
    recent_failed_run_ids: ["fail-209-1", "fail-209-2", "fail-209-3"],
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
    latency_ms: 24,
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

describe("Cycle 209B — classifyTrustRetryError pure helper", () => {
  it("1. classifies HTTP 503 offline responses with crisp hint and showSettingsLink=true", () => {
    const res = classifyTrustRetryError(
      "503 Service Unavailable — LLM provider is not reachable right now.",
    );
    expect(res).toEqual({
      category: "offline",
      message: "Engine offline — start Ollama or switch provider.",
      showSettingsLink: true,
    });
  });

  it("2. classifies ECONNREFUSED, WinError 10061, Engine offline, and Ollama errors as offline", () => {
    for (const raw of [
      "connect ECONNREFUSED 127.0.0.1:11434",
      "[WinError 10061] No connection could be made",
      "Engine offline",
      "Ollama daemon not running",
      "httpx.ConnectError: connection refused",
    ]) {
      const res = classifyTrustRetryError(raw);
      expect(res.category).toBe("offline");
      expect(res.message).toBe(
        "Engine offline — start Ollama or switch provider.",
      );
      expect(res.showSettingsLink).toBe(true);
    }
  });

  it("3. preserves already-human em-dash offline hints while still enabling showSettingsLink", () => {
    const res = classifyTrustRetryError(
      "Provider offline — start Ollama first.",
    );
    expect(res).toEqual({
      category: "offline",
      message: "Provider offline — start Ollama first.",
      showSettingsLink: true,
    });
  });

  it("4. classifies 401, 403, and API key errors as auth with showSettingsLink=true", () => {
    for (const raw of [
      "401 Invalid API key",
      "HTTP 401 Unauthorized",
      "403 Forbidden",
      "Missing or invalid api_key for OpenRouter",
      "LLM provider authentication failed.",
    ]) {
      const res = classifyTrustRetryError(raw);
      expect(res).toEqual({
        category: "auth",
        message: "Invalid API key — verify your provider key in Settings.",
        showSettingsLink: true,
      });
    }
  });

  it("5. classifies 429, rate limit, too many requests, and overloaded errors cleanly", () => {
    for (const raw of [
      "429 Rate limit",
      "Error code: 429 - Too Many Requests",
      "OpenRouter rate-limit exceeded",
      "Error code: 403 - Key limit exceeded",
      "Model overloaded right now",
    ]) {
      const res = classifyTrustRetryError(raw);
      expect(res).toEqual({
        category: "rate_limit",
        message:
          "Rate limit reached — wait 30s or switch to a free/local model.",
        showSettingsLink: false,
      });
    }
  });

  it("6. classifies 504, timeout, timed out, and deadline exceeded as timeout with showSettingsLink=true", () => {
    for (const raw of [
      "504 Gateway Timeout",
      "APITimeoutError: Request timed out after 30s",
      "Read timeout waiting for inference",
      "Deadline exceeded contacting provider",
    ]) {
      const res = classifyTrustRetryError(raw);
      expect(res).toEqual({
        category: "timeout",
        message: "Engine timed out — retry or choose a faster model.",
        showSettingsLink: true,
      });
    }
  });

  it("7. keeps non-provider generic errors (like Daily quota reached) readable without Settings link", () => {
    expect(classifyTrustRetryError("Daily quota reached")).toEqual({
      category: "generic",
      message: "Daily quota reached",
      showSettingsLink: false,
    });
    expect(classifyTrustRetryError("Unexpected validation mismatch")).toEqual({
      category: "generic",
      message: "Unexpected validation mismatch",
      showSettingsLink: false,
    });
  });

  it("8. handles null, undefined, empty, and whitespace-only strings safely", () => {
    for (const raw of [null, undefined, "", "   \n\t "]) {
      expect(classifyTrustRetryError(raw)).toEqual({
        category: "generic",
        message: "Could not retry failed runs.",
        showSettingsLink: false,
      });
    }
  });

  it("9. prioritizes explicit offline connection refused over timeout when both appear", () => {
    const res = classifyTrustRetryError(
      "Engine offline: ECONNREFUSED after 1s timeout",
    );
    expect(res.category).toBe("offline");
    expect(res.showSettingsLink).toBe(true);
  });
});

describe("Cycle 209B — PipelineTrustBar classified retry alert & 1-click Settings recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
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

  it("10. renders classified offline hint and inline Settings → link to /settings on 503 offline rejection", async () => {
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("503 LLM provider is not reachable right now."),
    );

    renderTrustBar();

    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));

    const alert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );

    const settingsLink = within(alert).getByTestId(
      "pipeline-trust-retry-settings-link",
    );
    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("complete");
  });

  it("11. renders classified auth hint and inline Settings → link on 401 Invalid API key rejection", async () => {
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("401 Invalid API key"),
    );

    renderTrustBar();

    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));

    const alert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Invalid API key — verify your provider key in Settings.",
    );

    const settingsLink = within(alert).getByTestId(
      "pipeline-trust-retry-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
  });

  it("12. renders concise rate-limit hint cleanly without Settings link on 429 Rate limit rejection", async () => {
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("429 Rate limit"),
    );

    renderTrustBar();

    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));

    const alert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Rate limit reached — wait 30s or switch to a free/local model.",
    );
    expect(
      within(alert).queryByTestId("pipeline-trust-retry-settings-link"),
    ).toBeNull();
  });

  it("13. renders timeout hint and inline Settings → link on 504 timeout rejection", async () => {
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("504 Gateway Timeout"),
    );

    renderTrustBar();

    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));

    const alert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(alert).toHaveTextContent(
      "Engine timed out — retry or choose a faster model.",
    );
    expect(
      within(alert).getByTestId("pipeline-trust-retry-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });

  it("14. renders non-provider generic error message cleanly without Settings link", async () => {
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("Daily quota reached"),
    );

    renderTrustBar();

    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));

    const alert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(alert).toHaveTextContent("Daily quota reached");
    expect(
      within(alert).queryByTestId("pipeline-trust-retry-settings-link"),
    ).toBeNull();
  });

  it("15. clears retry error alert immediately when a subsequent Retry Failed succeeds", async () => {
    vi.mocked(api.retryFailedPipelineRuns)
      .mockRejectedValueOnce(new Error("503 Service Unavailable"))
      .mockResolvedValueOnce({
        retried_count: 3,
        skipped_count: 0,
        runs: [],
      });

    renderTrustBar();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);

    expect(
      await screen.findByTestId("pipeline-trust-retry-error"),
    ).toBeInTheDocument();

    fireEvent.click(retryBtn);

    await screen.findByText("Retried 3");
    expect(screen.queryByTestId("pipeline-trust-retry-error")).toBeNull();
  });

  it("16. renders zero nested interactive elements when Engine Offline badge, Retry alert Settings link, and Telemetry → coexist", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama.",
      }),
    );
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("503 Engine offline"),
    );

    const { container } = renderTrustBar();

    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));
    await screen.findByTestId("pipeline-trust-retry-settings-link");

    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
  });
});

describe("Cycle 209B — Solid opaque dark semantic surfaces & museum-editorial guardrails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValue(
      new Error("503 Engine offline"),
    );
  });

  afterEach(() => {
    cleanup();
  });

  it("17. applies solid opaque dark emerald surface dark:bg-[#0d241b] on Engine Ready and Retried feedback", async () => {
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValueOnce({
      retried_count: 3,
      skipped_count: 0,
      runs: [],
    });

    renderTrustBar();

    const readyBadge = await screen.findByTestId("pipeline-engine-status");
    expect(readyBadge.className).toContain("dark:bg-[#0d241b]");
    expect(readyBadge.className).not.toContain("dark:bg-emerald-950/");

    const retryBtn = screen.getByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);

    await screen.findByText("Retried 3");
    expect(retryBtn.className).toContain("dark:bg-[#0d241b]");
    expect(retryBtn.className).not.toContain("dark:bg-emerald-950/");
  });

  it("18. applies solid opaque dark rose surface dark:bg-[#2a1219] on Engine Offline badge, retry alert, and top failure strip", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama.",
      }),
    );

    renderTrustBar();

    const offlineBadge = await screen.findByTestId("pipeline-engine-status");
    expect(offlineBadge.className).toContain("dark:bg-[#2a1219]");
    expect(offlineBadge.className).not.toContain("dark:bg-rose-950/");

    const topHint = screen.getByTestId("pipeline-trust-failure-hint");
    expect(topHint.className).toContain("dark:bg-[#2a1219]");
    expect(topHint.className).not.toContain("dark:bg-rose-950/");

    fireEvent.click(screen.getByTestId("pipeline-trust-retry-btn"));
    const retryAlert = await screen.findByTestId("pipeline-trust-retry-error");
    expect(retryAlert.className).toContain("dark:bg-[#2a1219]");
    expect(retryAlert.className).not.toContain("dark:bg-rose-950/");
    expect(retryAlert.className).toContain("al-print-hide");
    expect(retryAlert.className).toContain("print:hidden");
    expect(retryAlert.className).toContain("min-w-0");
    expect(retryAlert.className).toContain("max-w-full");
  });

  it("19. enforces zero translucent dark emerald/rose tokens, zero /10 opacity, zero .al-glass, and zero backdrop-blur in PipelineTrustBar.tsx", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PipelineTrustBar.tsx"),
      "utf8",
    );
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");

    expect(source).toContain("dark:bg-[#0d241b]");
    expect(source).toContain("dark:bg-[#2a1219]");
    expect(source).not.toContain("dark:bg-emerald-950/");
    expect(source).not.toContain("dark:bg-rose-950/");
    expect(source).not.toMatch(/\/10\b/);
    expect(source).not.toContain(forbiddenGlass);
    expect(source).not.toContain(forbiddenBlur);
  });

  it("20. preserves zero setState in useEffect and zero private local machine paths in PipelineTrustBar.tsx", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PipelineTrustBar.tsx"),
      "utf8",
    );
    const effectBlocks =
      source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
    const privatePathRe = new RegExp(
      String.raw`(?:\/[U]sers\/|[A-Z]:\\[U]sers\\|\/[h]ome\/|\\\.gemini|\/\.gemini)`,
      "i",
    );
    expect(source).not.toMatch(privatePathRe);
  });
});
