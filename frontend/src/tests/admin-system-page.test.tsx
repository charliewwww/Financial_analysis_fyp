/**
 * Track 153A (104th Vitest suite) — Unit & component tests for
 * `src/app/admin/system/page.tsx` (`SystemHealthPage`):
 * - Loading skeleton, pending Refresh spinner + disabled guard
 * - Error state with retry + desk audio cue
 * - Ready state (`All Systems Ready`, provider/model/ChromaDB/FRED/SEC cards &
 *   high-contrast solid Light/Dark editorial pills with single Lucide SVGs)
 * - Degraded state (`langgraph_ok: false` -> `Attention Needed` + rose badge)
 *   and unset external API states
 * - `Refresh` button (`playDeskSound("tick")`, triggers refetch, disables & spins
 *   while `isFetching`)
 * - `Copy Health` button (structured `# MarketPulse System Health Snapshot`
 *   Markdown with zero secrets, single-SVG emerald `<Check />` + `Copied`,
 *   zero literal `"✓ "`, `2000ms` reset, mid-window timer reset, clipboard
 *   failure guard, and unmount cleanup)
 * - Strict Next.js 16 default-only export compliance and static + rendered DOM
 *   zero `.al-glass` / zero `backdrop-blur` craft invariants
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SystemHealthPage from "@/app/admin/system/page";
import type { SystemHealth } from "@/lib/api";
import { formatClock } from "@/lib/format";

const {
  mockFetchSystemHealth,
  mockCopyTextToClipboard,
  mockPlayDeskSound,
} = vi.hoisted(() => ({
  mockFetchSystemHealth: vi.fn<() => Promise<SystemHealth>>(),
  mockCopyTextToClipboard: vi.fn<(text: string) => Promise<boolean>>(),
  mockPlayDeskSound: vi.fn<(cue: string) => boolean>(),
}));

vi.mock("@/lib/api", () => ({
  fetchSystemHealth: () => mockFetchSystemHealth(),
}));

vi.mock("@/lib/tear-sheet", () => ({
  copyTextToClipboard: (text: string) => mockCopyTextToClipboard(text),
}));

vi.mock("@/lib/desk-audio", () => ({
  playDeskSound: (cue: string) => mockPlayDeskSound(cue),
}));

const READY_HEALTH: SystemHealth = {
  llm_provider: "openai",
  llm_model: "gpt-4.1-mini",
  langgraph_ok: true,
  chromadb_docs: 12450,
  fred_key_set: true,
  sec_edgar_configured: true,
};

const DEGRADED_HEALTH: SystemHealth = {
  llm_provider: "anthropic",
  llm_model: "claude-sonnet-4-5",
  langgraph_ok: false,
  chromadb_docs: 0,
  fred_key_set: false,
  sec_edgar_configured: false,
};

const activeClients: QueryClient[] = [];

function renderSystemHealthPage() {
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

function assertSolidEmeraldBadge(el: HTMLElement) {
  expect(el.className).toContain("border-emerald-300");
  expect(el.className).toContain("dark:border-emerald-700");
  expect(el.className).toContain("bg-emerald-50");
  expect(el.className).toContain("text-emerald-700");
  expect(el.className).toContain("dark:bg-[#0d241b]");
  expect(el.className).toContain("dark:text-emerald-300");
  expect(el.className).not.toContain("bg-emerald-500/20");
  expect(el.querySelectorAll("svg")).toHaveLength(1);
  expect(el.textContent).not.toContain("✓");
}

function assertSolidRoseBadge(el: HTMLElement) {
  expect(el.className).toContain("border-rose-300");
  expect(el.className).toContain("dark:border-rose-800");
  expect(el.className).toContain("bg-rose-50");
  expect(el.className).toContain("text-rose-700");
  expect(el.className).toContain("dark:bg-[#2a1219]");
  expect(el.className).toContain("dark:text-rose-300");
  expect(el.className).not.toContain("bg-red-500/20");
  expect(el.querySelectorAll("svg")).toHaveLength(1);
  expect(el.textContent).not.toContain("✗");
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
  mockFetchSystemHealth.mockReset();
  mockCopyTextToClipboard.mockReset();
  mockPlayDeskSound.mockReset();
  mockCopyTextToClipboard.mockResolvedValue(true);
  mockPlayDeskSound.mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  while (activeClients.length > 0) {
    activeClients.pop()?.clear();
  }
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// ── 1. Loading & Error States ────────────────────────────────────────────────

describe("<SystemHealthPage /> loading & error states", () => {
  it("renders operator header, loading skeleton, spinning disabled Refresh, and omits overall badge and Copy Health while loading", () => {
    mockFetchSystemHealth.mockReturnValue(new Promise<SystemHealth>(() => {}));

    renderSystemHealthPage();

    expect(screen.getByText("Operator console")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "System Health" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Auto-refreshes every 30s\./),
    ).toBeInTheDocument();

    expect(screen.getByTestId("system-health-loading")).toBeInTheDocument();
    expect(
      screen.queryByTestId("system-health-overall-badge"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("system-health-copy-btn"),
    ).not.toBeInTheDocument();

    const refreshBtn = screen.getByTestId("system-health-refresh-btn");
    expect(refreshBtn).toBeDisabled();
    const icon = refreshBtn.querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon?.getAttribute("class") ?? "").toContain("animate-spin");
  });

  it("renders ErrorState on fetch failure and recovers when Try again is clicked", async () => {
    mockFetchSystemHealth
      .mockRejectedValueOnce(new Error("Upstream health probe timed out"))
      .mockResolvedValueOnce(READY_HEALTH);

    renderSystemHealthPage();

    const alert = await screen.findByTestId("error-state");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("Failed to load system status");
    expect(alert).toHaveTextContent("Upstream health probe timed out");
    expect(
      screen.queryByTestId("system-health-overall-badge"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("system-health-copy-btn"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("error-state-retry-btn"));

    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(mockFetchSystemHealth).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByTestId("system-health-overall-badge"),
    ).toHaveTextContent("All Systems Ready");
  });
});

// ── 2. Ready, Degraded & External API States ─────────────────────────────────

describe("<SystemHealthPage /> ready & degraded health snapshots", () => {
  it("renders All Systems Ready overall badge with high-contrast Light/Dark emerald classes and Updated clock stamp", async () => {
    mockFetchSystemHealth.mockResolvedValue(READY_HEALTH);

    const { queryClient } = renderSystemHealthPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("All Systems Ready");
    assertSolidEmeraldBadge(overallBadge);

    const updatedAt = queryClient.getQueryState([
      "system",
      "health",
    ])?.dataUpdatedAt;
    expect(updatedAt).toBeTruthy();
    expect(
      screen.getByText(new RegExp(`Updated ${formatClock(updatedAt)}\\.`)),
    ).toBeInTheDocument();
  });

  it("renders LLM, Pipeline & vectors, and External APIs solid editorial cards with accurate metrics and high-contrast badges", async () => {
    mockFetchSystemHealth.mockResolvedValue(READY_HEALTH);

    renderSystemHealthPage();

    const llmCard = await screen.findByTestId("system-health-card-llm");
    const pipelineCard = screen.getByTestId("system-health-card-pipeline");
    const apisCard = screen.getByTestId("system-health-card-apis");

    for (const card of [llmCard, pipelineCard, apisCard]) {
      expect(card).toHaveClass("min-w-0", "max-w-full", "bg-white");
      expect(card.className).toContain("dark:bg-[#161e2e]");
      expect(card.className).toContain("border-[var(--al-outline)]");
    }

    expect(llmCard).toHaveTextContent("LLM");
    expect(llmCard).toHaveTextContent("openai");
    expect(llmCard).toHaveTextContent("gpt-4.1-mini");

    expect(pipelineCard).toHaveTextContent("Pipeline & vectors");
    expect(pipelineCard).toHaveTextContent("12,450");
    const langgraphBadge = screen.getByTestId("system-health-langgraph-badge");
    expect(langgraphBadge).toHaveTextContent("ready");
    assertSolidEmeraldBadge(langgraphBadge);

    expect(apisCard).toHaveTextContent("External APIs");
    const fredBadge = screen.getByTestId("system-health-fred-badge");
    const secBadge = screen.getByTestId("system-health-sec-badge");
    expect(fredBadge).toHaveTextContent("FRED API key · Set");
    expect(secBadge).toHaveTextContent("SEC EDGAR email · Configured");
    assertSolidEmeraldBadge(fredBadge);
    assertSolidEmeraldBadge(secBadge);
  });

  it("renders Attention Needed and rose high-contrast badges when langgraph_ok is false", async () => {
    mockFetchSystemHealth.mockResolvedValue(DEGRADED_HEALTH);

    renderSystemHealthPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("Attention Needed");
    assertSolidRoseBadge(overallBadge);

    const langgraphBadge = screen.getByTestId("system-health-langgraph-badge");
    expect(langgraphBadge).toHaveTextContent("down");
    assertSolidRoseBadge(langgraphBadge);

    expect(screen.getByTestId("system-health-card-llm")).toHaveTextContent(
      "anthropic",
    );
    expect(screen.getByTestId("system-health-card-llm")).toHaveTextContent(
      "claude-sonnet-4-5",
    );
    expect(screen.getByTestId("system-health-card-pipeline")).toHaveTextContent(
      "0",
    );
  });

  it("renders rose Unset badges for FRED and SEC while preserving All Systems Ready when langgraph_ok is true", async () => {
    mockFetchSystemHealth.mockResolvedValue({
      ...READY_HEALTH,
      fred_key_set: false,
      sec_edgar_configured: false,
    });

    renderSystemHealthPage();

    const overallBadge = await screen.findByTestId(
      "system-health-overall-badge",
    );
    expect(overallBadge).toHaveTextContent("All Systems Ready");
    assertSolidEmeraldBadge(overallBadge);

    const fredBadge = screen.getByTestId("system-health-fred-badge");
    const secBadge = screen.getByTestId("system-health-sec-badge");
    expect(fredBadge).toHaveTextContent("FRED API key · Unset");
    expect(secBadge).toHaveTextContent("SEC EDGAR email · Unset");
    assertSolidRoseBadge(fredBadge);
    assertSolidRoseBadge(secBadge);
  });

  it("uses responsive flex header layout and print:hidden action bar housing Refresh and Copy Health", async () => {
    mockFetchSystemHealth.mockResolvedValue(READY_HEALTH);

    const { container } = renderSystemHealthPage();

    await screen.findByTestId("system-health-copy-btn");

    const header = container.querySelector("header");
    expect(header).not.toBeNull();
    expect(header).toHaveClass(
      "flex",
      "flex-wrap",
      "items-start",
      "justify-between",
      "gap-3",
    );

    const actions = screen.getByTestId("system-health-actions");
    expect(actions).toHaveClass(
      "flex",
      "flex-wrap",
      "items-center",
      "gap-2",
      "print:hidden",
    );
    expect(actions).toContainElement(
      screen.getByTestId("system-health-refresh-btn"),
    );
    expect(actions).toContainElement(
      screen.getByTestId("system-health-copy-btn"),
    );
  });
});

// ── 3. Refresh Action ────────────────────────────────────────────────────────

describe("<SystemHealthPage /> Refresh control", () => {
  it("plays tick audio and triggers refetch on Refresh click, rendering refreshed snapshot", async () => {
    mockFetchSystemHealth
      .mockResolvedValueOnce(READY_HEALTH)
      .mockResolvedValueOnce({
        ...READY_HEALTH,
        llm_model: "gpt-4.1",
        chromadb_docs: 13001,
      });

    renderSystemHealthPage();

    const refreshBtn = await screen.findByTestId("system-health-refresh-btn");
    await screen.findByTestId("system-health-copy-btn");
    expect(refreshBtn).not.toBeDisabled();

    fireEvent.click(refreshBtn);

    expect(mockPlayDeskSound).toHaveBeenCalledTimes(1);
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(mockFetchSystemHealth).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("system-health-card-llm")).toHaveTextContent(
        "gpt-4.1",
      );
      expect(
        screen.getByTestId("system-health-card-pipeline"),
      ).toHaveTextContent("13,001");
    });
  });

  it("disables Refresh and spins RotateCw while a manual refetch is in flight, then restores idle state", async () => {
    let resolveRefetch!: (value: SystemHealth) => void;
    mockFetchSystemHealth.mockResolvedValueOnce(READY_HEALTH).mockImplementationOnce(
      () =>
        new Promise<SystemHealth>((resolve) => {
          resolveRefetch = resolve;
        }),
    );

    renderSystemHealthPage();

    await screen.findByTestId("system-health-copy-btn");
    const refreshBtn = screen.getByTestId("system-health-refresh-btn");
    expect(refreshBtn).not.toBeDisabled();
    expect(refreshBtn.querySelector("svg")?.getAttribute("class") ?? "").not.toContain(
      "animate-spin",
    );

    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(refreshBtn).toBeDisabled();
      expect(refreshBtn.querySelector("svg")?.getAttribute("class") ?? "").toContain(
        "animate-spin",
      );
    });

    await act(async () => {
      resolveRefetch({ ...READY_HEALTH, chromadb_docs: 12999 });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(refreshBtn).not.toBeDisabled();
      expect(refreshBtn.querySelector("svg")?.getAttribute("class") ?? "").not.toContain(
        "animate-spin",
      );
    });
  });
});

// ── 4. Copy Health Action ────────────────────────────────────────────────────

describe("<SystemHealthPage /> Copy Health control", () => {
  it("copies structured ready Markdown snapshot (zero secrets), plays tick, flips to single-SVG emerald Copied without '✓ ', and resets at 2000ms", async () => {
    mockFetchSystemHealth.mockResolvedValue(READY_HEALTH);

    const { queryClient } = renderSystemHealthPage();
    const copyBtn = await screen.findByTestId("system-health-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Health");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    const updatedAt = queryClient.getQueryState([
      "system",
      "health",
    ])?.dataUpdatedAt;

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(1);
    const copiedMarkdown = mockCopyTextToClipboard.mock.calls[0]?.[0] ?? "";
    expect(copiedMarkdown).toBe(
      [
        "# MarketPulse System Health Snapshot",
        "",
        "- **Overall Status:** All Systems Ready",
        "- **Provider:** openai",
        "- **Model:** gpt-4.1-mini",
        "- **LangGraph:** Ready",
        "- **ChromaDB Docs:** 12,450",
        "- **FRED API Key:** Set",
        "- **SEC EDGAR:** Configured",
        `- **Updated:** ${formatClock(updatedAt)}`,
      ].join("\n"),
    );
    expect(copiedMarkdown).not.toMatch(/sk-|api[_-]?key=|bearer\s+/i);

    expect(mockPlayDeskSound).toHaveBeenCalledTimes(1);
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-700");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:text-emerald-300");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Health");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).not.toContain("bg-emerald-50");
  });

  it("copies degraded & unset status flags cleanly in Markdown when services are down or unconfigured", async () => {
    mockFetchSystemHealth.mockResolvedValue(DEGRADED_HEALTH);

    renderSystemHealthPage();
    const copyBtn = await screen.findByTestId("system-health-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(1);
    const copiedMarkdown = mockCopyTextToClipboard.mock.calls[0]?.[0] ?? "";
    expect(copiedMarkdown).toContain("# MarketPulse System Health Snapshot");
    expect(copiedMarkdown).toContain("- **Overall Status:** Attention Needed");
    expect(copiedMarkdown).toContain("- **Provider:** anthropic");
    expect(copiedMarkdown).toContain("- **Model:** claude-sonnet-4-5");
    expect(copiedMarkdown).toContain("- **LangGraph:** Down");
    expect(copiedMarkdown).toContain("- **ChromaDB Docs:** 0");
    expect(copiedMarkdown).toContain("- **FRED API Key:** Unset");
    expect(copiedMarkdown).toContain("- **SEC EDGAR:** Unset");
  });

  it("ignores failed clipboard writes (false resolution and rejected promise) without flipping state or playing desk audio", async () => {
    mockFetchSystemHealth.mockResolvedValue(READY_HEALTH);
    mockCopyTextToClipboard
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard write blocked"));

    renderSystemHealthPage();
    const copyBtn = await screen.findByTestId("system-health-copy-btn");

    // Case 1: resolves false
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(mockPlayDeskSound).not.toHaveBeenCalled();
    expect(copyBtn).toHaveTextContent("Copy Health");
    expect(copyBtn.className).not.toContain("bg-emerald-50");

    // Case 2: rejects
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(2);
    expect(mockPlayDeskSound).not.toHaveBeenCalled();
    expect(copyBtn).toHaveTextContent("Copy Health");
    expect(copyBtn.className).not.toContain("bg-emerald-50");
  });

  it("restarts the 2000ms reset window cleanly when Copy Health is clicked again mid-window", async () => {
    mockFetchSystemHealth.mockResolvedValue(READY_HEALTH);

    renderSystemHealthPage();
    const copyBtn = await screen.findByTestId("system-health-copy-btn");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(2);
    expect(mockPlayDeskSound).toHaveBeenCalledTimes(2);

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(copyBtn).toHaveTextContent("Copy Health");
  });

  it("cleans up pending 2000ms timeout on unmount and ignores clipboard resolution if unmounted mid-flight", async () => {
    mockFetchSystemHealth.mockResolvedValue(READY_HEALTH);

    // Part A: unmount while 2000ms timeout is active
    const first = renderSystemHealthPage();
    const firstCopyBtn = await screen.findByTestId("system-health-copy-btn");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    const timersBeforeClick = vi.getTimerCount();

    await act(async () => {
      fireEvent.click(firstCopyBtn);
      await Promise.resolve();
    });
    expect(firstCopyBtn).toHaveTextContent("Copied");
    expect(vi.getTimerCount()).toBe(timersBeforeClick + 1);

    first.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(timersBeforeClick);

    act(() => {
      vi.advanceTimersByTime(2500);
    });

    clearTimeoutSpy.mockRestore();
    vi.useRealTimers();

    // Part B: unmount while async clipboard promise is still unresolved
    let resolvePending!: (ok: boolean) => void;
    mockCopyTextToClipboard.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          resolvePending = resolve;
        }),
    );
    mockPlayDeskSound.mockClear();

    const second = renderSystemHealthPage();
    const secondCopyBtn = await screen.findByTestId("system-health-copy-btn");

    vi.useFakeTimers();
    const timersBeforePending = vi.getTimerCount();

    fireEvent.click(secondCopyBtn);
    second.unmount();

    await act(async () => {
      resolvePending(true);
      await Promise.resolve();
    });

    expect(mockPlayDeskSound).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(timersBeforePending);

    vi.useRealTimers();
  });
});

// ── 5. Next.js 16 Compliance & Museum-Editorial Craft Guards ─────────────────

describe("Next.js 16 export compliance & zero-glass / zero-blur craft guards", () => {
  it("enforces strict Next.js 16 default-only export on src/app/admin/system/page.tsx", async () => {
    const mod = await import("@/app/admin/system/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/admin/system/page.tsx"),
      "utf8",
    );
    const namedExports = source.match(
      /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|type|interface|\{|\*)/gm,
    );
    expect(namedExports).toBeNull();
  });

  it("enforces zero .al-glass, zero backdrop-blur, and zero legacy translucent status badges statically and in rendered DOM", async () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/admin/system/page.tsx"),
      "utf8",
    );
    expect(
      source,
      "src/app/admin/system/page.tsx must contain zero .al-glass",
    ).not.toMatch(/\bal-glass\b/);
    expect(
      source,
      "src/app/admin/system/page.tsx must contain zero backdrop-blur",
    ).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    expect(source).not.toContain("bg-emerald-500/20");
    expect(source).not.toContain("bg-red-500/20");

    mockFetchSystemHealth.mockResolvedValueOnce(READY_HEALTH);
    const readyView = renderSystemHealthPage();
    await screen.findByTestId("system-health-overall-badge");
    assertDomZeroGlassOrBlur(readyView.container);
    readyView.unmount();

    mockFetchSystemHealth.mockResolvedValueOnce(DEGRADED_HEALTH);
    const degradedView = renderSystemHealthPage();
    await screen.findByTestId("system-health-overall-badge");
    assertDomZeroGlassOrBlur(degradedView.container);
    degradedView.unmount();
  });
});
