/**
 * Cycle 199 — Track 199A (233rd Vitest Suite):
 * Instant Engine Health Probe UX in <PipelineTrustBar /> — calm
 * "Checking engine…" loading pill, zero-flash swap to Engine Ready / Offline,
 * SSR-safe `showTelemetryLink` prop (`Telemetry →` to /observability),
 * <45-word conciseness budget, mobile wrap safety, and museum-editorial guardrails.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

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
    latency_ms: 18,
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

function countVisibleWords(el: HTMLElement): number {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  let current = walker.nextNode();
  while (current !== null) {
    const chunk = (current.textContent ?? "").trim();
    if (chunk.length > 0) parts.push(chunk);
    current = walker.nextNode();
  }
  return parts
    .join(" ")
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
}

describe("Cycle 199A — PipelineTrustBar instant health loading & telemetry link", () => {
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

  it("1. renders calm neutral Checking engine… status pill while healthQuery.isLoading is true", async () => {
    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);

    renderTrustBar();

    const checkingBadge = await screen.findByTestId("pipeline-engine-checking");
    expect(checkingBadge).toHaveAttribute("role", "status");
    expect(checkingBadge).toHaveTextContent("Checking engine…");
    expect(countVisibleWords(checkingBadge)).toBe(2);
    expect(checkingBadge.querySelector("svg")).not.toBeNull();
    expect(screen.queryByTestId("pipeline-engine-status")).toBeNull();

    await act(async () => {
      pendingHealth.resolve(makeHealth());
      await pendingHealth.promise;
    });
  });

  it("2. transitions cleanly with zero flash from Checking engine… to Engine Ready", async () => {
    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);

    renderTrustBar();

    expect(
      await screen.findByTestId("pipeline-engine-checking"),
    ).toHaveTextContent("Checking engine…");
    expect(screen.queryByTestId("pipeline-engine-status")).toBeNull();

    await act(async () => {
      pendingHealth.resolve(makeHealth({ ok: true, label: "Engine Ready" }));
      await pendingHealth.promise;
    });

    const readyBadge = await screen.findByTestId("pipeline-engine-status");
    expect(readyBadge).toHaveAttribute("data-engine-ok", "true");
    expect(readyBadge).toHaveTextContent("Engine Ready");
    expect(screen.queryByTestId("pipeline-engine-checking")).toBeNull();
  });

  it("3. transitions cleanly from Checking engine… to Engine Offline with hint and /settings link", async () => {
    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);

    renderTrustBar();

    await screen.findByTestId("pipeline-engine-checking");

    await act(async () => {
      pendingHealth.resolve(
        makeHealth({
          ok: false,
          category: "provider_offline",
          label: "Engine offline",
          hint: "Start Ollama or switch provider in Settings.",
        }),
      );
      await pendingHealth.promise;
    });

    const offlineBadge = await screen.findByTestId("pipeline-engine-status");
    expect(offlineBadge).toHaveAttribute("data-engine-ok", "false");
    expect(offlineBadge).toHaveTextContent("Engine Offline");
    expect(offlineBadge).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.queryByTestId("pipeline-engine-checking")).toBeNull();
  });

  it("4. clears Checking engine… cleanly without stuck spinner when fetchPipelineHealth rejects", async () => {
    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);

    renderTrustBar();

    await screen.findByTestId("pipeline-engine-checking");

    await act(async () => {
      pendingHealth.reject(new Error("Network error"));
      try {
        await pendingHealth.promise;
      } catch {
        // Expected rejection handled inside PipelineTrustBar queryFn.
      }
    });

    await waitFor(() => {
      expect(screen.queryByTestId("pipeline-engine-checking")).toBeNull();
    });
    expect(screen.queryByTestId("pipeline-engine-status")).toBeNull();
  });

  it("5. aligns pill geometry between Checking engine… and Engine Ready to eliminate layout shift", async () => {
    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);

    renderTrustBar();

    const checkingBadge = await screen.findByTestId("pipeline-engine-checking");
    const checkingClasses = checkingBadge.className;
    for (const token of ["rounded-full", "px-2", "py-0.5", "text-[11px]", "inline-flex"]) {
      expect(checkingClasses).toContain(token);
    }

    await act(async () => {
      pendingHealth.resolve(makeHealth({ ok: true }));
      await pendingHealth.promise;
    });

    const readyBadge = await screen.findByTestId("pipeline-engine-status");
    for (const token of ["rounded-full", "px-2", "py-0.5", "text-[11px]", "inline-flex"]) {
      expect(readyBadge.className).toContain(token);
    }
  });

  it("6. keeps resolved Engine Ready badge visible during manual refresh without flashing Checking engine…", async () => {
    const manualRefresh = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(makeHealth({ ok: true }))
      .mockReturnValueOnce(manualRefresh.promise);

    renderTrustBar();

    expect(await screen.findByTestId("pipeline-engine-status")).toHaveTextContent(
      "Engine Ready",
    );

    const refreshBtn = screen.getByTestId("pipeline-health-refresh-btn");
    fireEvent.click(refreshBtn);

    expect(refreshBtn).toBeDisabled();
    expect(screen.getByTestId("pipeline-engine-status")).toHaveTextContent(
      "Engine Ready",
    );
    expect(screen.queryByTestId("pipeline-engine-checking")).toBeNull();

    await act(async () => {
      manualRefresh.resolve(makeHealth({ ok: true, latency_ms: 12 }));
      await manualRefresh.promise;
    });

    await waitFor(() => {
      expect(refreshBtn).not.toBeDisabled();
    });
  });

  it("7. shows Checking engine… during manual refresh when prior health probe had settled to null", async () => {
    const manualRefresh = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth)
      .mockRejectedValueOnce(new Error("Temporary hiccup"))
      .mockReturnValueOnce(manualRefresh.promise);

    renderTrustBar();

    await screen.findByTestId("pipeline-trust-bar");
    await waitFor(() => {
      expect(screen.queryByTestId("pipeline-engine-checking")).toBeNull();
    });
    expect(screen.queryByTestId("pipeline-engine-status")).toBeNull();

    fireEvent.click(screen.getByTestId("pipeline-health-refresh-btn"));

    expect(await screen.findByTestId("pipeline-engine-checking")).toHaveTextContent(
      "Checking engine…",
    );

    await act(async () => {
      manualRefresh.resolve(makeHealth({ ok: true }));
      await manualRefresh.promise;
    });

    expect(await screen.findByTestId("pipeline-engine-status")).toHaveTextContent(
      "Engine Ready",
    );
    expect(screen.queryByTestId("pipeline-engine-checking")).toBeNull();
  });

  it("8. renders quiet right-aligned Telemetry → link to /observability by default when compact is false", async () => {
    renderTrustBar();

    const link = await screen.findByTestId("pipeline-trust-telemetry-link");
    expect(link.tagName).toBe("A");
    expect(link).toHaveAttribute("href", "/observability");
    expect(link).toHaveTextContent("Telemetry →");
  });

  it("9. omits Telemetry → link automatically when compact is true", async () => {
    renderTrustBar({ compact: true });

    const bar = await screen.findByTestId("pipeline-trust-bar");
    expect(bar).toHaveAttribute("data-compact", "true");
    expect(screen.queryByTestId("pipeline-trust-telemetry-link")).toBeNull();
  });

  it("10. omits Telemetry → link when showTelemetryLink is explicitly false even when compact is false", async () => {
    renderTrustBar({ compact: false, showTelemetryLink: false });

    const bar = await screen.findByTestId("pipeline-trust-bar");
    expect(bar).toHaveAttribute("data-compact", "false");
    expect(screen.queryByTestId("pipeline-trust-telemetry-link")).toBeNull();
  });

  it("11. respects explicit showTelemetryLink={true} override even when compact is true", async () => {
    renderTrustBar({ compact: true, showTelemetryLink: true });

    await screen.findByTestId("pipeline-trust-bar");
    const link = screen.getByTestId("pipeline-trust-telemetry-link");
    expect(link).toHaveAttribute("href", "/observability");
    expect(link).toHaveTextContent("Telemetry →");
  });

  it("12. styles Telemetry → with print-hidden classes, Light/Dark brushed-gold hover, and focus-visible ring", async () => {
    renderTrustBar();

    const link = await screen.findByTestId("pipeline-trust-telemetry-link");
    for (const token of [
      "al-print-hide",
      "print:hidden",
      "hover:border-[var(--al-gold)]/55",
      "hover:bg-[#fef9eb]",
      "hover:text-[#7c5a00]",
      "dark:hover:bg-[#241d0c]",
      "dark:hover:text-[#f5d57a]",
      "focus-visible:ring-2",
    ]) {
      expect(link.className).toContain(token);
    }
  });

  it("13. keeps total visible word count strictly < 45 words with Telemetry → in both Checking engine… and Engine Ready states", async () => {
    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);

    renderTrustBar();

    const bar = await screen.findByTestId("pipeline-trust-bar");
    await screen.findByTestId("pipeline-engine-checking");
    expect(screen.getByTestId("pipeline-trust-telemetry-link")).toBeInTheDocument();

    const loadingWords = countVisibleWords(bar);
    expect(loadingWords).toBeGreaterThan(15);
    expect(loadingWords).toBeLessThan(45);

    await act(async () => {
      pendingHealth.resolve(makeHealth({ ok: true }));
      await pendingHealth.promise;
    });

    await screen.findByTestId("pipeline-engine-status");
    const readyWords = countVisibleWords(bar);
    expect(readyWords).toBeGreaterThan(15);
    expect(readyWords).toBeLessThan(45);
  });

  it("14. renders Retry Failed and Telemetry → side-by-side inside a mobile-wrap-safe flex container", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 3,
        reliability_pct: 85,
        recent_failed_run_ids: ["f-1", "f-2", "f-3"],
      }),
    );

    renderTrustBar();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    const telemetryLink = screen.getByTestId("pipeline-trust-telemetry-link");

    expect(retryBtn.parentElement).toBe(telemetryLink.parentElement);
    const group = retryBtn.parentElement as HTMLElement;
    expect(group.className).toContain("flex-wrap");
    expect(group.className).toContain("min-w-0");
    expect(group.className).toContain("max-w-full");
    expect(retryBtn.className).toContain("whitespace-nowrap");
    expect(telemetryLink.className).toContain("whitespace-nowrap");
  });

  it("15. preserves Telemetry → beside emerald Retried feedback with single icon checkmark and zero duplicate checkmarks", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        recent_failed_run_ids: ["f-1", "f-2"],
      }),
    );

    renderTrustBar();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 2");
    });

    expect(screen.getByTestId("pipeline-trust-telemetry-link")).toHaveTextContent(
      "Telemetry →",
    );
    expect(retryBtn.textContent).not.toContain("✓");
    expect(retryBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(screen.getByTestId("pipeline-trust-bar").textContent ?? "").not.toContain(
      "✓✓",
    );
  });

  it("16. omits empty right-side action wrapper when failed_runs is 0 and Telemetry → is hidden", async () => {
    renderTrustBar({ showTelemetryLink: false });

    const bar = await screen.findByTestId("pipeline-trust-bar");
    const headerRow = bar.firstElementChild as HTMLElement;
    expect(headerRow.children).toHaveLength(1);
    expect(screen.queryByTestId("pipeline-trust-retry-btn")).toBeNull();
    expect(screen.queryByTestId("pipeline-trust-telemetry-link")).toBeNull();
  });

  it("17. stays 100% SSR-safe and deterministic without reading window.location or usePathname in render", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PipelineTrustBar.tsx"),
      "utf8",
    );
    expect(source).not.toContain("window.location");
    expect(source).not.toContain("usePathname");
    expect(source).toContain("showTelemetryLink");
  });

  it("18. enforces zero nested interactive elements across loading, Engine Ready, and Engine Offline + Retry + Telemetry states", async () => {
    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        recent_failed_run_ids: ["fail-a", "fail-b"],
      }),
    );

    const { container } = renderTrustBar();

    await screen.findByTestId("pipeline-engine-checking");
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();

    await act(async () => {
      pendingHealth.resolve(
        makeHealth({
          ok: false,
          label: "Engine offline",
          hint: "Start Ollama.",
        }),
      );
      await pendingHealth.promise;
    });

    await screen.findByTestId("pipeline-engine-status");
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByTestId("pipeline-trust-retry-btn")).toBeInTheDocument();
    expect(screen.getByTestId("pipeline-trust-telemetry-link")).toBeInTheDocument();
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
  });

  it("19. enforces zero forbidden glass/blur tokens and solid opaque mobile-safe classes across DOM and source", async () => {
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");

    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);

    const { container } = renderTrustBar();
    const bar = await screen.findByTestId("pipeline-trust-bar");
    await screen.findByTestId("pipeline-engine-checking");

    expect(bar.className).toContain("bg-white");
    expect(bar.className).toContain("dark:bg-[#161e2e]");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(container.innerHTML).not.toContain(forbiddenGlass);
    expect(container.innerHTML).not.toContain(forbiddenBlur);

    await act(async () => {
      pendingHealth.resolve(makeHealth({ ok: true }));
      await pendingHealth.promise;
    });

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PipelineTrustBar.tsx"),
      "utf8",
    );
    expect(source).not.toContain(forbiddenGlass);
    expect(source).not.toContain(forbiddenBlur);
  });

  it("20. enforces zero setState in useEffect and handles unmount while manual health refresh is in flight", async () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PipelineTrustBar.tsx"),
      "utf8",
    );
    const effectBlocks =
      source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    const manualRefresh = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(makeHealth({ ok: true }))
      .mockReturnValueOnce(manualRefresh.promise);

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const view = renderTrustBar();
      await screen.findByTestId("pipeline-engine-status");
      fireEvent.click(screen.getByTestId("pipeline-health-refresh-btn"));

      view.unmount();

      await act(async () => {
        manualRefresh.resolve(makeHealth({ ok: false, hint: "Stopped" }));
        await manualRefresh.promise;
      });

      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
