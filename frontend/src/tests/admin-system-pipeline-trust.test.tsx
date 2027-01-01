/**
 * Cycle 202 — Track 202B (242nd Vitest Suite, 20 focused tests):
 * Live <PipelineTrustBar compact showTelemetryLink /> on `/admin/system`
 * (`src/app/admin/system/page.tsx`).
 *
 * Verifies:
 * 1. Above-the-fold `<PipelineTrustBar compact showTelemetryLink />` mounted
 *    directly beneath `<header>` displaying Judgement Rate %, Verified
 *    Accuracy %, Reliability %, `Engine Ready` / `Engine Offline`, non-blocking
 *    `Checking engine…`, `Telemetry →` link, 1-click `Retry Failed` recovery,
 *    and 1-click `Recheck` (`force=true`).
 * 2. Concise 7-word header subtitle (`"Live LLM, vector store, and API
 *    readiness."`) while preserving `Auto-refreshes every 30s.` and `Updated`
 *    clock stamp.
 * 3. `Refresh` and `Copy Health` snapshot interactions (including query
 *    invalidation for `pipeline-trust` & `pipeline-health`, Markdown snapshot
 *    zero-secret check, single-SVG `Copied`, and 2000ms reset).
 * 4. Safe partial-mock API guard (`hasApiExport`) so legacy tests partially
 *    mocking `@/lib/api` without `fetchPipelineTrust` / `fetchPipelineHealth`
 *    never crash.
 * 5. Strict Next.js 16 default-only export on `src/app/admin/system/page.tsx`,
 *    zero `.al-glass` / `backdrop-blur`, zero `setState` in `useEffect`, zero
 *    nested interactive controls, mobile `390x844` wrap/overflow classes, and
 *    zero private machine paths.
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
import { formatClock } from "@/lib/format";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
  RetryFailedRunsResponse,
} from "@/types/api";

const {
  mockFetchSystemHealth,
  mockFetchPipelineTrust,
  mockFetchPipelineHealth,
  mockRetryFailedPipelineRuns,
  mockCopyTextToClipboard,
  mockPlayDeskSound,
  mockControl,
} = vi.hoisted(() => ({
  mockFetchSystemHealth: vi.fn<() => Promise<SystemHealth>>(),
  mockFetchPipelineTrust:
    vi.fn<(market?: "us" | "hk") => Promise<PipelineTrustSummary>>(),
  mockFetchPipelineHealth:
    vi.fn<(force?: boolean) => Promise<PipelineHealthResponse>>(),
  mockRetryFailedPipelineRuns:
    vi.fn<
      (body?: {
        run_ids?: string[];
        limit?: number;
      }) => Promise<RetryFailedRunsResponse>
    >(),
  mockCopyTextToClipboard: vi.fn<(text: string) => Promise<boolean>>(),
  mockPlayDeskSound: vi.fn<(cue: string) => boolean>(),
  mockControl: { partialApiMockThrows: false },
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => {
  const mod: Record<string, unknown> = {
    fetchSystemHealth: () => mockFetchSystemHealth(),
  };

  Object.defineProperty(mod, "fetchPipelineTrust", {
    enumerable: true,
    get() {
      if (mockControl.partialApiMockThrows) {
        throw new Error(
          '[vitest] No "fetchPipelineTrust" export is defined on the "@/lib/api" mock.',
        );
      }
      return (market?: "us" | "hk") => mockFetchPipelineTrust(market);
    },
  });

  Object.defineProperty(mod, "fetchPipelineHealth", {
    enumerable: true,
    get() {
      if (mockControl.partialApiMockThrows) {
        throw new Error(
          '[vitest] No "fetchPipelineHealth" export is defined on the "@/lib/api" mock.',
        );
      }
      return (force?: boolean) => mockFetchPipelineHealth(force);
    },
  });

  Object.defineProperty(mod, "retryFailedPipelineRuns", {
    enumerable: true,
    get() {
      if (mockControl.partialApiMockThrows) {
        throw new Error(
          '[vitest] No "retryFailedPipelineRuns" export is defined on the "@/lib/api" mock.',
        );
      }
      return (body?: { run_ids?: string[]; limit?: number }) =>
        mockRetryFailedPipelineRuns(body);
    },
  });

  return mod;
});

vi.mock("@/lib/tear-sheet", () => ({
  copyTextToClipboard: (text: string) => mockCopyTextToClipboard(text),
}));

vi.mock("@/lib/desk-audio", () => ({
  playDeskSound: (cue: string) => mockPlayDeskSound(cue),
}));

const READY_SYSTEM: SystemHealth = {
  llm_provider: "ollama",
  llm_model: "qwen3.5:9b",
  langgraph_ok: true,
  chromadb_docs: 14820,
  fred_key_set: true,
  sec_edgar_configured: true,
};

const DEGRADED_SYSTEM: SystemHealth = {
  llm_provider: "ollama",
  llm_model: "qwen3.5:9b",
  langgraph_ok: false,
  chromadb_docs: 0,
  fred_key_set: false,
  sec_edgar_configured: false,
};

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
    accuracy_pct: 72.5,
    accuracy_correct: 29,
    accuracy_scored: 40,
    accuracy_pending: 6,
    avg_excess_return_pct: 1.8,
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
    latency_ms: 24,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

const activeClients: QueryClient[] = [];

function renderAdminSystemPage() {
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

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function assertDomZeroGlassOrBlur(container: HTMLElement): void {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

beforeEach(() => {
  mockControl.partialApiMockThrows = false;
  mockFetchSystemHealth.mockReset();
  mockFetchPipelineTrust.mockReset();
  mockFetchPipelineHealth.mockReset();
  mockRetryFailedPipelineRuns.mockReset();
  mockCopyTextToClipboard.mockReset();
  mockPlayDeskSound.mockReset();

  mockFetchSystemHealth.mockResolvedValue(READY_SYSTEM);
  mockFetchPipelineTrust.mockResolvedValue(makeTrust());
  mockFetchPipelineHealth.mockResolvedValue(makeHealth());
  mockRetryFailedPipelineRuns.mockResolvedValue({
    retried_count: 3,
    skipped_count: 0,
    runs: [],
  });
  mockCopyTextToClipboard.mockResolvedValue(true);
  mockPlayDeskSound.mockReturnValue(true);
});

afterEach(() => {
  mockControl.partialApiMockThrows = false;
  cleanup();
  while (activeClients.length > 0) {
    activeClients.pop()?.clear();
  }
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Cycle 202B — /admin/system live PipelineTrustBar, concise copy & reliability guards", () => {
  it("1. mounts <PipelineTrustBar compact showTelemetryLink /> directly beneath <header> and above System Health cards", async () => {
    const { container } = renderAdminSystemPage();

    const header = container.querySelector("header") as HTMLElement;
    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const llmCard = await screen.findByTestId("system-health-card-llm");

    expect(trustBar).toHaveAttribute("data-compact", "true");
    expect(
      header.compareDocumentPosition(trustBar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      trustBar.compareDocumentPosition(llmCard) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await waitFor(() => {
      expect(mockFetchPipelineTrust).toHaveBeenCalledWith(undefined);
      expect(mockFetchPipelineHealth).toHaveBeenCalledWith(false);
    });
  });

  it("2. displays live Judgement Rate, Verified Accuracy, Reliability, and Engine Ready status inside /admin/system", async () => {
    renderAdminSystemPage();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");

    expect(within(trustBar).getByTestId("trust-kpi-judgement")).toHaveTextContent(
      "95%",
    );
    expect(within(trustBar).getByTestId("trust-kpi-judgement")).toHaveTextContent(
      "19/20 runs",
    );
    expect(within(trustBar).getByTestId("trust-kpi-accuracy")).toHaveTextContent(
      "72.5%",
    );
    expect(within(trustBar).getByTestId("trust-kpi-accuracy")).toHaveTextContent(
      "29/40 5d calls",
    );
    expect(
      within(trustBar).getByTestId("trust-kpi-reliability"),
    ).toHaveTextContent("100%");
    expect(
      within(trustBar).getByTestId("trust-kpi-reliability"),
    ).toHaveTextContent("20/20 clean");

    const statusBadge = await within(trustBar).findByTestId(
      "pipeline-engine-status",
    );
    expect(statusBadge).toHaveAttribute("data-engine-ok", "true");
    expect(statusBadge).toHaveTextContent("Engine Ready");
  });

  it("3. displays Engine Offline warning with actionable hint, Settings link, and top failure strip on /admin/system", async () => {
    mockFetchPipelineHealth.mockResolvedValue(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );
    mockFetchPipelineTrust.mockResolvedValue(
      makeTrust({
        reliability_pct: 85,
        completed_runs: 17,
        terminal_runs: 20,
        failed_runs: 3,
        recent_failed_run_ids: ["sys-fail-1", "sys-fail-2", "sys-fail-3"],
        top_failures: [
          {
            category: "provider_offline",
            label: "Engine offline",
            count: 3,
            hint: "Start Ollama or switch provider in Settings.",
          },
        ],
      }),
    );

    renderAdminSystemPage();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const statusBadge = await within(trustBar).findByTestId(
      "pipeline-engine-status",
    );

    expect(statusBadge).toHaveAttribute("data-engine-ok", "false");
    expect(statusBadge).toHaveTextContent("Engine Offline");
    expect(statusBadge).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );
    expect(
      within(trustBar).getByRole("link", { name: "Settings" }),
    ).toHaveAttribute("href", "/settings");

    const failureHint = within(trustBar).getByTestId(
      "pipeline-trust-failure-hint",
    );
    expect(failureHint).toHaveTextContent("Top error: Engine offline (3)");
  });

  it("4. exposes Telemetry → link pointing to /observability despite compact mode", async () => {
    renderAdminSystemPage();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const telemetryLink = within(trustBar).getByTestId(
      "pipeline-trust-telemetry-link",
    );

    expect(telemetryLink).toHaveTextContent("Telemetry →");
    expect(telemetryLink).toHaveAttribute("href", "/observability");
  });

  it("5. supports 1-click Retry Failed recovery right from /admin/system with complete desk audio and zero duplicate checkmarks", async () => {
    mockFetchPipelineTrust.mockResolvedValue(
      makeTrust({
        reliability_pct: 80,
        completed_runs: 12,
        terminal_runs: 15,
        failed_runs: 3,
        recent_failed_run_ids: ["fail-a", "fail-b", "fail-c"],
      }),
    );

    renderAdminSystemPage();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry Failed (3)");

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(mockRetryFailedPipelineRuns).toHaveBeenCalledWith({
        run_ids: ["fail-a", "fail-b", "fail-c"],
      });
    });
    expect(mockPlayDeskSound).toHaveBeenCalledWith("complete");
    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 3");
    });
    expect(retryBtn.textContent).not.toContain("✓");
  });

  it("6. surfaces accessible alert banner when Retry Failed rejects from /admin/system", async () => {
    mockFetchPipelineTrust.mockResolvedValue(
      makeTrust({
        failed_runs: 2,
        recent_failed_run_ids: ["fail-1", "fail-2"],
      }),
    );
    mockRetryFailedPipelineRuns.mockRejectedValueOnce(
      new Error("Daily quota reached"),
    );

    renderAdminSystemPage();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);

    const errBanner = await screen.findByTestId("pipeline-trust-retry-error");
    expect(errBanner).toHaveAttribute("role", "alert");
    expect(errBanner).toHaveTextContent("Daily quota reached");
  });

  it("7. refreshes live engine health with force=true via PipelineTrustBar Recheck button and plays tick cue", async () => {
    mockFetchPipelineHealth
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          category: "provider_offline",
          label: "Engine offline",
          hint: "Start Ollama.",
        }),
      )
      .mockResolvedValueOnce(
        makeHealth({ ok: true, label: "Engine ready", hint: "" }),
      );

    renderAdminSystemPage();

    const statusBadge = await screen.findByTestId("pipeline-engine-status");
    expect(statusBadge).toHaveTextContent("Engine Offline");

    mockPlayDeskSound.mockClear();
    fireEvent.click(screen.getByTestId("pipeline-health-refresh-btn"));

    await waitFor(() => {
      expect(mockFetchPipelineHealth).toHaveBeenCalledWith(true);
    });
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(screen.getByTestId("pipeline-engine-status")).toHaveTextContent(
        "Engine Ready",
      );
    });
  });

  it("8. shows non-blocking Checking engine… status pill while live health probe is in flight", async () => {
    mockFetchPipelineHealth.mockReturnValue(
      new Promise<PipelineHealthResponse>(() => {}),
    );

    renderAdminSystemPage();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const checkingPill = within(trustBar).getByTestId(
      "pipeline-engine-checking",
    );
    expect(checkingPill).toHaveAttribute("role", "status");
    expect(checkingPill).toHaveTextContent("Checking engine…");
    expect(
      await screen.findByTestId("system-health-card-llm"),
    ).toBeInTheDocument();
  });

  it("9. renders concise 7-word header subtitle while preserving Auto-refreshes every 30s and Updated clock stamp", async () => {
    const { queryClient } = renderAdminSystemPage();

    await screen.findByTestId("system-health-overall-badge");

    expect(
      screen.getByText("Live LLM, vector store, and API readiness."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Auto-refreshes every 30s\./),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Live snapshot of LLM provider/i),
    ).not.toBeInTheDocument();

    const updatedAt = queryClient.getQueryState([
      "system",
      "health",
    ])?.dataUpdatedAt;
    expect(updatedAt).toBeTruthy();
    expect(
      screen.getByText(new RegExp(`Updated ${formatClock(updatedAt)}\\.`)),
    ).toBeInTheDocument();
  });

  it("10. Refresh button plays tick cue, refetches System Health, and invalidates PipelineTrustBar queries", async () => {
    mockFetchSystemHealth
      .mockResolvedValueOnce(READY_SYSTEM)
      .mockResolvedValueOnce({
        ...READY_SYSTEM,
        llm_model: "qwen3.5:32b",
        chromadb_docs: 15200,
      });
    mockFetchPipelineTrust
      .mockResolvedValueOnce(makeTrust({ judgement_rate_pct: 90 }))
      .mockResolvedValueOnce(makeTrust({ judgement_rate_pct: 98 }));

    renderAdminSystemPage();

    expect(await screen.findByTestId("trust-kpi-judgement")).toHaveTextContent(
      "90%",
    );
    expect(
      await screen.findByTestId("system-health-card-llm"),
    ).toHaveTextContent("qwen3.5:9b");

    mockPlayDeskSound.mockClear();
    fireEvent.click(screen.getByTestId("system-health-refresh-btn"));

    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(mockFetchSystemHealth).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("system-health-card-llm")).toHaveTextContent(
        "qwen3.5:32b",
      );
      expect(screen.getByTestId("trust-kpi-judgement")).toHaveTextContent(
        "98%",
      );
    });
  });

  it("11. Copy Health snapshot exports clean Markdown with zero secrets, flips to single-SVG Copied, and resets after 2000ms", async () => {
    renderAdminSystemPage();

    const copyBtn = await screen.findByTestId("system-health-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Health");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(1);
    const markdown = mockCopyTextToClipboard.mock.calls[0]?.[0] ?? "";
    expect(markdown).toContain("# MarketPulse System Health Snapshot");
    expect(markdown).toContain("- **Overall Status:** All Systems Ready");
    expect(markdown).toContain("- **Provider:** ollama");
    expect(markdown).toContain("- **Model:** qwen3.5:9b");
    expect(markdown).toContain("- **ChromaDB Docs:** 14,820");
    expect(markdown).not.toMatch(/sk-|api[_-]?key=|bearer\s+/i);

    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Health");
  });

  it("12. gracefully skips PipelineTrustBar without crashing when partial @/lib/api mocks omit fetchPipelineTrust and fetchPipelineHealth", async () => {
    mockControl.partialApiMockThrows = true;

    renderAdminSystemPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("All Systems Ready");
    expect(screen.getByTestId("system-health-card-llm")).toHaveTextContent(
      "qwen3.5:9b",
    );
    expect(screen.queryByTestId("pipeline-trust-bar")).not.toBeInTheDocument();
    expect(mockFetchPipelineTrust).not.toHaveBeenCalled();
    expect(mockFetchPipelineHealth).not.toHaveBeenCalled();

    // Refresh still works cleanly under partial mock
    fireEvent.click(screen.getByTestId("system-health-refresh-btn"));
    await waitFor(() => {
      expect(mockFetchSystemHealth).toHaveBeenCalledTimes(2);
    });
  });

  it("13. degrades cleanly with zero console errors when fetchPipelineTrust and fetchPipelineHealth reject", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockFetchPipelineTrust.mockRejectedValue(new Error("Trust offline"));
    mockFetchPipelineHealth.mockRejectedValue(new Error("Health offline"));

    try {
      renderAdminSystemPage();

      await screen.findByTestId("system-health-card-apis");
      await waitFor(() => {
        expect(mockFetchPipelineTrust).toHaveBeenCalledTimes(1);
      });

      expect(
        screen.queryByTestId("pipeline-trust-bar"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("system-health-card-llm")).toBeInTheDocument();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("14. renders degraded System Health (Attention Needed) alongside Engine Offline PipelineTrustBar", async () => {
    mockFetchSystemHealth.mockResolvedValue(DEGRADED_SYSTEM);
    mockFetchPipelineHealth.mockResolvedValue(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderAdminSystemPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("Attention Needed");
    expect(overallBadge.className).toContain("bg-rose-50");
    expect(overallBadge.className).toContain("dark:bg-[#2a1219]");

    const engineBadge = await screen.findByTestId("pipeline-engine-status");
    expect(engineBadge).toHaveAttribute("data-engine-ok", "false");
    expect(engineBadge).toHaveTextContent("Engine Offline");
    expect(screen.getByTestId("system-health-fred-badge")).toHaveTextContent(
      "FRED API key · Unset",
    );
  });

  it("15. renders ErrorState with Try again recovery while keeping PipelineTrustBar operational", async () => {
    mockFetchSystemHealth
      .mockRejectedValueOnce(new Error("Admin health endpoint unreachable"))
      .mockResolvedValueOnce(READY_SYSTEM);

    renderAdminSystemPage();

    const alert = await screen.findByTestId("error-state");
    expect(alert).toHaveTextContent("Failed to load system status");
    expect(alert).toHaveTextContent("Admin health endpoint unreachable");
    expect(await screen.findByTestId("pipeline-trust-bar")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("error-state-retry-btn"));
    expect(
      await screen.findByTestId("system-health-overall-badge"),
    ).toHaveTextContent("All Systems Ready");
  });

  it("16. enforces strict Next.js 16 default-only export on src/app/admin/system/page.tsx", async () => {
    const mod = await import("@/app/admin/system/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const source = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../app/admin/system/page.tsx"),
        "utf8",
      ),
    );
    expect(source).not.toMatch(
      /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{|\*)/gm,
    );
    expect(source).toMatch(/^\s*export\s+default\s+function\s+SystemHealthPage/m);
  });

  it("17. enforces zero .al-glass and zero backdrop-blur statically and across rendered DOM (ready and offline states)", async () => {
    const source = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../app/admin/system/page.tsx"),
        "utf8",
      ),
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);

    const readyView = renderAdminSystemPage();
    await screen.findByTestId("pipeline-engine-status");
    await screen.findByTestId("system-health-card-apis");
    assertDomZeroGlassOrBlur(readyView.container);
    readyView.unmount();

    mockFetchSystemHealth.mockResolvedValueOnce(DEGRADED_SYSTEM);
    mockFetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Start Ollama." }),
    );
    mockFetchPipelineTrust.mockResolvedValueOnce(
      makeTrust({
        failed_runs: 2,
        recent_failed_run_ids: ["f1", "f2"],
        top_failures: [
          {
            category: "provider_offline",
            label: "Engine offline",
            count: 2,
            hint: "Start Ollama.",
          },
        ],
      }),
    );

    const offlineView = renderAdminSystemPage();
    await screen.findByTestId("pipeline-trust-failure-hint");
    await screen.findByTestId("system-health-card-apis");
    assertDomZeroGlassOrBlur(offlineView.container);
    offlineView.unmount();
  });

  it("18. enforces zero setState calls inside useEffect in src/app/admin/system/page.tsx", () => {
    const source = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../app/admin/system/page.tsx"),
        "utf8",
      ),
    );

    const effectMatches = Array.from(
      source.matchAll(/(?:React\.)?useEffect\s*\([\s\S]*?\n\s*\},\s*\[[^\]]*\]\s*\);/g),
    );
    expect(effectMatches.length).toBeGreaterThanOrEqual(1);
    for (const match of effectMatches) {
      expect(match[0]).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("19. enforces zero nested interactive controls and zero duplicate checkmarks across rendered /admin/system DOM", async () => {
    mockFetchPipelineHealth.mockResolvedValue(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama.",
      }),
    );
    mockFetchPipelineTrust.mockResolvedValue(
      makeTrust({
        failed_runs: 3,
        recent_failed_run_ids: ["r1", "r2", "r3"],
      }),
    );

    const { container } = renderAdminSystemPage();

    await screen.findByTestId("pipeline-trust-retry-btn");
    await screen.findByTestId("system-health-copy-btn");

    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");
  });

  it("20. enforces mobile 390x844 zero-overflow wrap classes and zero private machine paths in source", async () => {
    const { container } = renderAdminSystemPage();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const rootEl = container.firstElementChild as HTMLElement;
    const header = container.querySelector("header") as HTMLElement;
    const actions = screen.getByTestId("system-health-actions");
    const llmCard = await screen.findByTestId("system-health-card-llm");
    const pipelineCard = screen.getByTestId("system-health-card-pipeline");
    const apisCard = screen.getByTestId("system-health-card-apis");

    for (const el of [rootEl, header, trustBar, llmCard, pipelineCard, apisCard]) {
      expect(el).toHaveClass("min-w-0", "max-w-full");
    }
    expect(header).toHaveClass("flex-wrap");
    expect(actions).toHaveClass("flex-wrap");

    const systemSource = fs.readFileSync(
      path.resolve(__dirname, "../app/admin/system/page.tsx"),
      "utf8",
    );
    const privatePathPattern = new RegExp(
      String.raw`(?:\/[U]sers\/|[A-Z]:\\[U]sers\\|\/[h]ome\/|\\\.gemini|\/\.gemini)`,
      "i",
    );
    expect(systemSource).not.toMatch(privatePathPattern);
  });
});
