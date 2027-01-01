/**
 * Cycle 204 — Track 204B (247th Vitest Suite):
 * RunProgressDock concise classified failure diagnosis + direct `Settings ->`
 * recovery link alongside 1-click Retry Failed (N), plus HubSubNav solid
 * brushed-gold active pill contrast, mobile 390x844 wrap & print hygiene.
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
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RunProgressDock,
  classifyDockFailureError,
  deriveDockFailureHint,
} from "@/components/RunProgressDock";
import { HubSubNav, type HubSubNavItem } from "@/components/HubSubNav";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type { RunStatus, RunSummary } from "@/types/api";

let mockedPathname: string | null = "/signals";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...props}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchRuns: vi.fn(),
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

function makeRun(
  runId: string,
  ticker: string,
  status: RunStatus,
  error: string | null = null,
): RunSummary {
  const nowIso = new Date().toISOString();
  const isActive = status === "pending" || status === "running";
  return {
    run_id: runId,
    ticker,
    sector_id: ticker.endsWith(".HK") ? "china_internet" : "ai_semiconductors",
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    status,
    current_node: status === "running" ? "analyze" : "publish",
    error,
    created_at: nowIso,
    started_at: nowIso,
    finished_at: isActive ? null : nowIso,
    signal_card_id: status === "completed" ? 101 : null,
  };
}

function renderDock() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={qc}>
      <RunProgressDock />
    </QueryClientProvider>,
  );
  return { ...utils, queryClient: qc };
}

const HUB_ITEMS: readonly HubSubNavItem[] = [
  { href: "/signals", label: "Signal History", badge: 12 },
  { href: "/reports", label: "Sector Reports", badge: 4 },
  { href: "/observability", label: "Telemetry & Latency Diagnostics" },
  { href: "/settings", label: "Model Settings" },
];

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  mockedPathname = "/signals";
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 48,
  });
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 2,
    skipped_count: 0,
    runs: [
      {
        run_id: "retry-1",
        ticker: "NVDA",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
      {
        run_id: "retry-2",
        ticker: "0700.HK",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
    ],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// ── 1. Pure failure classification helpers (4 tests) ─────────────────────────

describe("RunProgressDock pure failure classification helpers", () => {
  it("1. classifies connection refused and Ollama offline errors into the engine-offline hint", () => {
    for (const msg of [
      "Connection refused to Ollama engine",
      "ECONNREFUSED 127.0.0.1:11434",
      "Cannot connect to local engine",
      "Ollama is offline — start daemon",
    ]) {
      expect(classifyDockFailureError(msg)).toEqual({
        category: "engine_offline",
        hint: "Engine offline — start Ollama or switch provider.",
      });
    }
  });

  it("2. classifies HTTP 429, rate-limit, quota, and overloaded errors into the rate-limit hint", () => {
    for (const msg of [
      "HTTP 429 Too Many Requests",
      "Provider rate limit exceeded",
      "Monthly quota exhausted for provider",
      "Upstream model overloaded",
    ]) {
      expect(classifyDockFailureError(msg)).toEqual({
        category: "rate_limit",
        hint: "Rate limit hit — retry in a moment.",
      });
    }
  });

  it("3. classifies timeout and auth/API key errors into distinct actionable hints", () => {
    for (const timeoutMsg of [
      "Model timeout after 120s",
      "Request timed out while waiting for completion",
      "HTTP 504 gateway deadline exceeded",
    ]) {
      expect(classifyDockFailureError(timeoutMsg)).toEqual({
        category: "timeout",
        hint: "Model timeout — retry or switch to faster model.",
      });
    }

    for (const authMsg of [
      "401 Unauthorized: invalid API key",
      "403 Forbidden: authentication failed",
      "Missing OPENAI_API_KEY in environment",
      "DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled",
    ]) {
      expect(classifyDockFailureError(authMsg)).toEqual({
        category: "auth",
        hint: "API key or provider auth issue — check Settings.",
      });
    }
  });

  it("4. falls back to generic hint for empty/unknown errors and derives classified hints including error_message payloads", () => {
    expect(classifyDockFailureError(null)).toEqual({
      category: "generic",
      hint: "Check engine status and retry.",
    });
    expect(classifyDockFailureError("   ")).toEqual({
      category: "generic",
      hint: "Check engine status and retry.",
    });
    expect(classifyDockFailureError("Unexpected JSON parse failure")).toEqual({
      category: "generic",
      hint: "Check engine status and retry.",
    });

    expect(deriveDockFailureHint([])).toBeNull();

    // Prefers a classified cause over an earlier generic error in the same batch
    const mixedFailed = [
      makeRun("f-1", "NVDA", "failed", "Unexpected runtime failure"),
      makeRun("f-2", "0700.HK", "failed", "HTTP 429 rate limit exceeded"),
    ];
    expect(deriveDockFailureHint(mixedFailed)).toEqual({
      category: "rate_limit",
      hint: "Rate limit hit — retry in a moment.",
    });

    // Supports payloads carrying `error_message` when `error` is null
    const withErrorMessage = {
      ...makeRun("f-3", "MSFT", "failed", null),
      error_message: "Connection refused on localhost:11434",
    } as RunSummary;
    expect(deriveDockFailureHint([withErrorMessage])).toEqual({
      category: "engine_offline",
      hint: "Engine offline — start Ollama or switch provider.",
    });
  });
});

// ── 2. RunProgressDock failure diagnosis & Settings recovery (9 tests) ───────

describe("RunProgressDock failure diagnosis, Settings -> link & 1-click retry", () => {
  it("5. surfaces concise 1-line engine-offline hint on a 12-run failed pipeline batch", async () => {
    const twelveFailed = Array.from({ length: 12 }, (_, idx) =>
      makeRun(
        `r-fail-${idx + 1}`,
        idx % 2 === 0 ? "NVDA" : "0700.HK",
        "failed",
        "Connection refused to Ollama engine",
      ),
    );
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: twelveFailed,
      total: 12,
      page: 1,
      page_size: 48,
    });

    renderDock();

    expect(await screen.findByText("12 runs failed")).toBeInTheDocument();
    const hint = screen.getByTestId("run-dock-failure-hint");
    expect(hint).toHaveAttribute("data-failure-category", "engine_offline");
    expect(hint).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );
  });

  it("6. surfaces concise 1-line rate-limit hint when failed runs hit HTTP 429", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun("r-429-1", "NVDA", "failed", "HTTP 429: Rate limit exceeded"),
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderDock();

    const hint = await screen.findByTestId("run-dock-failure-hint");
    expect(hint).toHaveAttribute("data-failure-category", "rate_limit");
    expect(hint).toHaveTextContent("Rate limit hit — retry in a moment.");
  });

  it("7. surfaces concise 1-line timeout hint when failed runs hit model timeout", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun(
          "r-timeout-1",
          "0700.HK",
          "failed",
          "Upstream LLM request timed out after 90s",
        ),
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderDock();

    const hint = await screen.findByTestId("run-dock-failure-hint");
    expect(hint).toHaveAttribute("data-failure-category", "timeout");
    expect(hint).toHaveTextContent(
      "Model timeout — retry or switch to faster model.",
    );
  });

  it("8. surfaces concise 1-line auth key hint when failed runs hit 401 / invalid API key", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun(
          "r-auth-1",
          "MSFT",
          "failed",
          "401 Unauthorized: invalid API key supplied",
        ),
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderDock();

    const hint = await screen.findByTestId("run-dock-failure-hint");
    expect(hint).toHaveAttribute("data-failure-category", "auth");
    expect(hint).toHaveTextContent(
      "API key or provider auth issue — check Settings.",
    );
  });

  it("9. surfaces concise generic fallback hint even when failed run error is null", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeRun("r-generic-1", "AAPL", "failed", null)],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderDock();

    const hint = await screen.findByTestId("run-dock-failure-hint");
    expect(hint).toHaveAttribute("data-failure-category", "generic");
    expect(hint).toHaveTextContent("Check engine status and retry.");
  });

  it("10. renders direct non-nested Settings -> link (href='/settings') alongside brushed-gold Retry Failed (N) and preserves Open analysis board", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun("r-s-1", "NVDA", "failed", "Connection refused"),
        makeRun("r-s-2", "0700.HK", "failed", "Connection refused"),
        makeRun("r-s-3", "MSFT", "failed", "Connection refused"),
      ],
      total: 3,
      page: 1,
      page_size: 48,
    });

    renderDock();

    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    const settingsLink = screen.getByTestId("run-dock-settings-link");

    expect(retryBtn).toHaveTextContent("Retry Failed (3)");
    expect(retryBtn.className).toContain("border-[var(--al-gold)]");
    expect(retryBtn.className).toContain("bg-[#fef9eb]");
    expect(retryBtn.className).toContain("text-[#7c5a00]");
    expect(retryBtn.className).toContain("dark:bg-[#241d0c]");
    expect(retryBtn.className).toContain("dark:text-[#f5d57a]");

    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.className).toContain("al-print-hide");
    expect(settingsLink.className).toContain("print:hidden");

    // Siblings inside a mobile-safe flex-wrap action bar (zero nested interactives)
    const actionBar = retryBtn.parentElement as HTMLElement;
    expect(actionBar).toBe(settingsLink.parentElement);
    expect(actionBar.className).toContain("min-w-0");
    expect(actionBar.className).toContain("max-w-full");
    expect(actionBar.className).toContain("flex-wrap");

    // Primary footer navigation link stays intact
    expect(
      screen.getByRole("link", { name: /Open analysis board/i }),
    ).toHaveAttribute("href", "/tickers");
  });

  it("11. executes 1-click Retry Failed (N), plays tick cue, invalidates runs & pipeline-trust, and displays single-check emerald feedback without literal ✓", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun("r-ok-1", "NVDA", "failed", "Model timeout"),
        makeRun("r-ok-2", "0700.HK", "failed", "Model timeout"),
      ],
      total: 2,
      page: 1,
      page_size: 48,
    });

    const { queryClient } = renderDock();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(api.retryFailedPipelineRuns).toHaveBeenCalledWith({
        run_ids: ["r-ok-1", "r-ok-2"],
      });
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["runs"] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["pipeline-trust"],
    });

    const feedback = await screen.findByTestId("dock-retry-feedback");
    expect(feedback).toHaveTextContent("Retried 2 runs");
    expect(feedback.className).toContain("emerald");
    expect(feedback.textContent).not.toContain("✓");
    expect(feedback.querySelectorAll("svg")).toHaveLength(1);
  });

  it("12. handles retry rejection resiliently with accessible role='alert' feedback and re-enables Retry button", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeRun("r-err-1", "NVDA", "failed", "Connection refused")],
      total: 1,
      page: 1,
      page_size: 48,
    });
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValue(
      new Error("Engine still unreachable on port 11434"),
    );

    renderDock();

    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    fireEvent.click(retryBtn);

    const errBanner = await screen.findByTestId("dock-retry-error");
    expect(errBanner).toHaveAttribute("role", "alert");
    expect(errBanner).toHaveTextContent(
      "Engine still unreachable on port 11434",
    );
    expect(retryBtn).not.toBeDisabled();
    expect(retryBtn).toHaveTextContent("Retry Failed (1)");
  });

  it("13. hides run-dock-failure-hint during active running states (both pure active and mixed running+failed batches)", async () => {
    // 1. Pure active running batch -> no failure hint, no retry button, no settings link
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeRun("r-live-1", "NVDA", "running", null)],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const activeView = renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(screen.queryByTestId("run-dock-failure-hint")).toBeNull();
    expect(screen.queryByTestId("dock-retry-failed-btn")).toBeNull();
    expect(screen.queryByTestId("run-dock-settings-link")).toBeNull();
    activeView.unmount();

    // 2. Mixed running + failed batch -> failure hint remains hidden while active runs execute
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun("r-live-2", "NVDA", "running", null),
        makeRun("r-fail-mix", "0700.HK", "failed", "Connection refused"),
      ],
      total: 2,
      page: 1,
      page_size: 48,
    });

    renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(screen.queryByTestId("run-dock-failure-hint")).toBeNull();
  });
});

// ── 3. HubSubNav brushed-gold contrast & mobile/print polish (4 tests) ───────

describe("HubSubNav brushed-gold active pill, mobile wrap & print polish", () => {
  it("14. renders solid Light & Dark brushed-gold active pill contrast and exclusive aria-current='page'", () => {
    mockedPathname = "/reports";
    render(<HubSubNav items={HUB_ITEMS} ariaLabel="Research sections" />);

    const activeLink = screen.getByRole("link", { name: /Sector Reports/i });
    const inactiveLink = screen.getByRole("link", { name: /Signal History/i });

    expect(activeLink).toHaveAttribute("aria-current", "page");
    expect(activeLink).toHaveAttribute("data-active", "true");
    expect(activeLink.className).toContain("border-[var(--al-gold)]");
    expect(activeLink.className).toContain("bg-[#fef9eb]");
    expect(activeLink.className).toContain("text-[#7c5a00]");
    expect(activeLink.className).toContain("dark:bg-[#241d0c]");
    expect(activeLink.className).toContain("dark:text-[#f5d57a]");

    expect(inactiveLink).not.toHaveAttribute("aria-current");
    expect(inactiveLink).toHaveAttribute("data-active", "false");
    expect(inactiveLink.className).not.toContain("bg-[#fef9eb]");
    expect(inactiveLink.className).not.toContain("dark:bg-[#241d0c]");
  });

  it("15. enforces mobile 390x844 overflow-safe min-w-0 max-w-full flex-wrap classes across nav, tray, and tab links", () => {
    mockedPathname = "/observability";
    render(<HubSubNav items={HUB_ITEMS} ariaLabel="System sections" />);

    const nav = screen.getByTestId("hub-sub-nav");
    expect(nav).toHaveClass("min-w-0", "max-w-full");

    const tray = nav.firstElementChild as HTMLElement;
    expect(tray).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    for (const link of screen.getAllByRole("link")) {
      expect(link).toHaveClass("min-w-0", "max-w-full");
      const labelSpan = link.querySelector("span.truncate");
      expect(labelSpan).not.toBeNull();
    }
  });

  it("16. applies al-print-hide and print:hidden by default while merging custom className cleanly", () => {
    const { rerender } = render(<HubSubNav items={HUB_ITEMS} />);
    const defaultNav = screen.getByTestId("hub-sub-nav");
    expect(defaultNav).toHaveClass("al-print-hide", "print:hidden");

    rerender(<HubSubNav items={HUB_ITEMS} className="mt-3" />);
    const customNav = screen.getByTestId("hub-sub-nav");
    expect(customNav).toHaveClass("al-print-hide", "print:hidden", "mt-3");
  });

  it("17. uses solid opaque bg-white dark:bg-[#161e2e] tray and plays tick cue strictly on inactive tab clicks", () => {
    mockedPathname = "/signals";
    render(<HubSubNav items={HUB_ITEMS} />);

    const tray = screen.getByTestId("hub-sub-nav")
      .firstElementChild as HTMLElement;
    expect(tray.className).toContain("bg-white");
    expect(tray.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(screen.getByRole("link", { name: /Signal History/i }));
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("link", { name: /Model Settings/i }));
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
  });
});

// ── 4. Combined craft, accessibility & static architecture guards (3 tests) ──

describe("Combined craft, accessibility & architecture guardrails", () => {
  it("18. enforces zero nested interactive controls and zero literal ✓ checkmarks across RunProgressDock and HubSubNav", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun("r-guard-1", "NVDA", "failed", "Connection refused"),
        makeRun("r-guard-2", "0700.HK", "failed", "Connection refused"),
      ],
      total: 2,
      page: 1,
      page_size: 48,
    });

    const dockView = renderDock();
    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    expect(
      dockView.container.querySelector("a button, button a, a a, button button"),
    ).toBeNull();
    expect(dockView.container.textContent).not.toContain("✓");

    fireEvent.click(retryBtn);
    await screen.findByTestId("dock-retry-feedback");
    expect(
      dockView.container.querySelector("a button, button a, a a, button button"),
    ).toBeNull();
    expect(dockView.container.textContent).not.toContain("✓");
    dockView.unmount();

    const navView = render(<HubSubNav items={HUB_ITEMS} />);
    expect(
      navView.container.querySelector("a button, button a, a a, button button"),
    ).toBeNull();
    expect(navView.container.textContent).not.toContain("✓");
  });

  it("19. enforces zero forbidden glass/blur tokens and solid Light/Dark surfaces in DOM and source of both components", async () => {
    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeRun("r-solid-1", "NVDA", "failed", "Connection refused")],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const dockView = renderDock();
    const dock = await screen.findByTestId("run-progress-dock");
    expect(dock.className).toContain("bg-white");
    expect(dock.className).toContain("dark:bg-[#161e2e]");
    expect(dockView.container.innerHTML).not.toContain(forbiddenGlassToken);
    expect(dockView.container.innerHTML).not.toContain(forbiddenBlurToken);
    dockView.unmount();

    const navView = render(<HubSubNav items={HUB_ITEMS} />);
    expect(navView.container.innerHTML).not.toContain(forbiddenGlassToken);
    expect(navView.container.innerHTML).not.toContain(forbiddenBlurToken);
    navView.unmount();

    const dockSource = fs.readFileSync(
      path.resolve(__dirname, "../components/RunProgressDock.tsx"),
      "utf8",
    );
    const navSource = fs.readFileSync(
      path.resolve(__dirname, "../components/HubSubNav.tsx"),
      "utf8",
    );

    for (const source of [dockSource, navSource]) {
      expect(source).not.toContain(forbiddenGlassToken);
      expect(source).not.toContain(forbiddenBlurToken);
      expect(source).toContain("bg-white");
      expect(source).toContain("dark:bg-[#161e2e]");
    }
  });

  it("20. enforces zero synchronous setState in useEffect and zero private names or local filesystem paths", () => {
    const dockSource = fs.readFileSync(
      path.resolve(__dirname, "../components/RunProgressDock.tsx"),
      "utf8",
    );
    const navSource = fs.readFileSync(
      path.resolve(__dirname, "../components/HubSubNav.tsx"),
      "utf8",
    );
    const testSource = fs.readFileSync(
      path.resolve(
        __dirname,
        "../tests/run-progress-dock-and-hub-nav-polish.test.tsx",
      ),
      "utf8",
    );

    // HubSubNav uses pure derived useMemo with zero useEffect hooks
    expect(navSource).not.toMatch(/\buseEffect\s*\(/);

    // RunProgressDock never calls synchronous top-level setState directly inside a useEffect body
    // (state updates inside useEffect live strictly within async DOM event or setInterval callbacks)
    expect(dockSource).not.toMatch(
      /useEffect\s*\(\s*\(\)\s*=>\s*\{\s*set[A-Z]\w*\s*\(/,
    );

    // Zero private Windows/macOS/Linux home paths or private names across all 3 owned files
    const privatePathPatterns = [
      new RegExp("[A-Za-z]:\\\\Users\\\\", "i"),
      new RegExp("/Users/[A-Za-z0-9._-]+/"),
      new RegExp("/home/[A-Za-z0-9._-]+/"),
    ];

    for (const source of [dockSource, navSource, testSource]) {
      for (const re of privatePathPatterns) {
        expect(source).not.toMatch(re);
      }
    }
  });
});
