import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RunProgressDock,
  buildRunDockSummaryMarkdown,
} from "@/components/RunProgressDock";
import { emitRunProgressFailed, emitRunProgressStart } from "@/lib/run-dock-events";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type { RunSummary } from "@/types/api";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchRuns: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async () => {
  const actual = await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async () => {
  const actual = await vi.importActual<typeof import("@/lib/tear-sheet")>("@/lib/tear-sheet");
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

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

describe("RunProgressDock", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 48,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("appears instantaneously on frame 1 when emitRunProgressStart fires before backend returns", async () => {
    renderDock();
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();

    // Emit optimistic launch while fetchRuns still returns empty []
    act(() => {
      emitRunProgressStart({ tickers: ["NVDA", "LLY", "MSFT"], analystCount: 4 });
    });

    // Must render synchronously without waiting for any polling timer
    expect(screen.getByTestId("run-progress-dock")).toBeInTheDocument();
    expect(screen.getByText("3 stocks running at once")).toBeInTheDocument();
    expect(screen.getByText("Starting…")).toBeInTheDocument();
    expect(screen.getByText("NVDA")).toBeInTheDocument();
    expect(screen.getByText("LLY")).toBeInTheDocument();
    expect(screen.getByText("MSFT")).toBeInTheDocument();
  });

  it("clears optimistic rows immediately when emitRunProgressFailed fires", async () => {
    renderDock();
    let token = "";
    act(() => {
      token = emitRunProgressStart({ tickers: ["NVDA"], analystCount: 4 });
    });
    expect(screen.getByTestId("run-progress-dock")).toBeInTheDocument();

    act(() => {
      emitRunProgressFailed(token);
    });
    await waitFor(() => {
      expect(screen.queryByTestId("run-progress-dock")).toBeNull();
    });
  });

  it("displays concise failure cause and Model Settings link when runs fail due to LLM config", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-fail-1",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "failed",
          current_node: "analyze",
          error:
            "Analyst step stopped: DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled.. The run ended here instead of sitting on this stage. Start it again.",
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderDock();
    await waitFor(() => {
      expect(screen.getByTestId("run-dock-error-detail")).toBeInTheDocument();
    });
    expect(screen.getByText(/DeepSeek LLM calls are blocked/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Check Model Settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByTestId("run-dock-dismiss-btn")).toHaveAttribute(
      "aria-label",
      "Dismiss completed runs",
    );
  });

  it("renders active backend runs immediately expanded with live progress and no dismiss button", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-active-1",
          ticker: "0700.HK",
          sector_id: "china_internet",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "running",
          current_node: "analyze",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: null,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderDock();
    const dock = await screen.findByTestId("run-progress-dock");
    expect(dock).toBeInTheDocument();
    expect(dock.className).toContain("bg-white");
    expect(dock.className).toContain("dark:bg-[#161e2e]");
    expect(screen.queryByTestId("run-dock-compact-pill")).toBeNull();
    expect(screen.queryByTestId("run-dock-dismiss-btn")).toBeNull();
    expect(screen.getByText("Analyzing — 1 run active")).toBeInTheDocument();
    expect(screen.getByText("0700.HK")).toBeInTheDocument();
    expect(screen.getByText(/1 analyst · analyze/i)).toBeInTheDocument();
  });

  it("renders completed runs in compact pill mode with 1-click dismiss, stays dismissed across polls, and re-opens on new run", async () => {
    const nowIso = new Date().toISOString();
    const completedResponse = {
      items: [
        {
          run_id: "r-done-0700",
          ticker: "0700.HK",
          sector_id: "china_internet",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "completed" as const,
          current_node: "publish",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: 101,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    };
    vi.mocked(api.fetchRuns).mockResolvedValue(completedResponse);

    const { queryClient, unmount } = renderDock();

    // Completed runs with 0 active runs default cleanly to the sleek compact pill
    const pill = await screen.findByTestId("run-dock-compact-pill");
    expect(pill).toBeInTheDocument();
    expect(pill.className).toContain("bg-white");
    expect(pill.className).toContain("dark:bg-[#161e2e]");
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();
    expect(screen.getByText("1 run ready")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View/i })).toHaveAttribute("href", "/tickers");

    const dismissInPill = screen.getByTestId("run-dock-dismiss-btn");
    expect(dismissInPill).toHaveAttribute("aria-label", "Dismiss completed runs");

    // User can expand details on demand and still dismiss or collapse back
    fireEvent.click(screen.getByTestId("run-dock-expand-btn"));
    expect(screen.getByTestId("run-progress-dock")).toBeInTheDocument();
    expect(screen.getByText("0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("run-dock-dismiss-btn")).toHaveAttribute(
      "aria-label",
      "Dismiss completed runs",
    );

    // Collapse back to compact pill, then dismiss via 1-click ×
    fireEvent.click(screen.getByTestId("run-dock-collapse-btn"));
    expect(screen.getByTestId("run-dock-compact-pill")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("run-dock-dismiss-btn"));
    expect(screen.queryByTestId("run-dock-compact-pill")).toBeNull();
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();

    // Subsequent poll returning the exact same finished batch must NOT resurrect the banner
    const callsBeforePoll = vi.mocked(api.fetchRuns).mock.calls.length;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["runs", "dock"] });
    });
    expect(vi.mocked(api.fetchRuns).mock.calls.length).toBeGreaterThan(callsBeforePoll);
    expect(screen.queryByTestId("run-dock-compact-pill")).toBeNull();
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();

    // Remounting within the same session keeps the dismissed batch hidden (sessionStorage)
    unmount();
    renderDock();
    await waitFor(() => {
      expect(vi.mocked(api.fetchRuns).mock.calls.length).toBeGreaterThan(callsBeforePoll + 1);
    });
    expect(screen.queryByTestId("run-dock-compact-pill")).toBeNull();
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();

    // Starting a brand-new run (even for the exact same ticker) immediately re-opens expanded!
    act(() => {
      emitRunProgressStart({ tickers: ["0700.HK"], analystCount: 2 });
    });
    expect(screen.getByTestId("run-progress-dock")).toBeInTheDocument();
    expect(screen.getByText("Analyzing — 2 runs active")).toBeInTheDocument();
    expect(screen.getByText("0700.HK")).toBeInTheDocument();
  });

  it("auto-compacts into the sleek pill when an active run transitions to ready", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValueOnce({
      items: [
        {
          run_id: "r-live-0700",
          ticker: "0700.HK",
          sector_id: "china_internet",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "running",
          current_node: "analyze",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: null,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const { queryClient } = renderDock();
    expect(await screen.findByTestId("run-progress-dock")).toBeInTheDocument();
    expect(screen.queryByTestId("run-dock-compact-pill")).toBeNull();

    // Next poll reports the run finished -> automatically transitions to compact pill
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-live-0700",
          ticker: "0700.HK",
          sector_id: "china_internet",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "completed",
          current_node: "publish",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: 202,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["runs", "dock"] });
    });

    expect(await screen.findByTestId("run-dock-compact-pill")).toBeInTheDocument();
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();
    expect(screen.getByText("1 run ready")).toBeInTheDocument();
    expect(screen.getByTestId("run-dock-dismiss-btn")).toBeInTheDocument();
  });

  it("allows collapsing failed runs to compact pill and dismissing them cleanly", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-fail-dismiss",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "failed",
          current_node: "analyze",
          error: "Provider rate limit hit",
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const { queryClient } = renderDock();
    expect(await screen.findByTestId("run-dock-error-detail")).toBeInTheDocument();

    // Collapse failed card into compact pill
    fireEvent.click(screen.getByTestId("run-dock-collapse-btn"));
    expect(screen.getByTestId("run-dock-compact-pill")).toBeInTheDocument();
    expect(screen.getByText("1 run failed")).toBeInTheDocument();

    // Dismiss from compact pill and verify subsequent poll keeps it dismissed
    fireEvent.click(screen.getByTestId("run-dock-dismiss-btn"));
    expect(screen.queryByTestId("run-dock-compact-pill")).toBeNull();
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["runs", "dock"] });
    });
    expect(screen.queryByTestId("run-dock-compact-pill")).toBeNull();
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();
  });

  it("renders clickable per-ticker desk jump links for NVDA and 0700.HK in the expanded dock", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-link-nvda",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "completed",
          current_node: "publish",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: 301,
        },
        {
          run_id: "r-link-0700",
          ticker: "0700.HK",
          sector_id: "china_internet",
          agent_id: 2,
          agent_name: "Macro Analyst",
          status: "completed",
          current_node: "publish",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: 302,
        },
      ],
      total: 2,
      page: 1,
      page_size: 48,
    });

    renderDock();
    await screen.findByTestId("run-dock-compact-pill");
    fireEvent.click(screen.getByTestId("run-dock-expand-btn"));

    const nvdaLink = screen.getByTestId("run-dock-ticker-link-NVDA");
    expect(nvdaLink.tagName).toBe("A");
    expect(nvdaLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaLink.className).toContain("font-mono");
    expect(nvdaLink.className).toContain("font-semibold");

    const hkLink = screen.getByTestId("run-dock-ticker-link-0700.HK");
    expect(hkLink.tagName).toBe("A");
    expect(hkLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("renders synthetic BATCH ticker as a plain non-link span", async () => {
    renderDock();
    act(() => {
      emitRunProgressStart({ tickers: ["BATCH"], analystCount: 2 });
    });

    expect(screen.getByTestId("run-progress-dock")).toBeInTheDocument();
    const batchEl = screen.getByText("BATCH");
    expect(batchEl.tagName).toBe("SPAN");
    expect(batchEl.closest("a")).toBeNull();
    expect(screen.queryByTestId("run-dock-ticker-link-BATCH")).toBeNull();
  });

  it("hides run-dock-copy-summary-btn while runs are actively executing", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-active-hide-copy",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "running",
          current_node: "analyze",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: null,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(screen.queryByTestId("run-dock-copy-summary-btn")).toBeNull();
  });

  it("copies Markdown summary, plays tick sound, flips to emerald single-check Copied for 2s with zero duplicate checkmarks, and resets", async () => {
    const nowIso = new Date().toISOString();
    const finishedItems: RunSummary[] = [
      {
        run_id: "r-copy-nvda",
        ticker: "NVDA",
        sector_id: "ai_semiconductors",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        status: "completed",
        current_node: "publish",
        error: null,
        created_at: nowIso,
        started_at: nowIso,
        finished_at: nowIso,
        signal_card_id: 401,
        llm_model: "deepseek-chat",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_000,
      },
      {
        run_id: "r-copy-0700",
        ticker: "0700.HK",
        sector_id: "china_internet",
        agent_id: 2,
        agent_name: "Macro Analyst",
        status: "completed",
        current_node: "publish",
        error: null,
        created_at: nowIso,
        started_at: nowIso,
        finished_at: nowIso,
        signal_card_id: 402,
        llm_model: "deepseek-chat",
        llm_prompt_tokens: 5_000,
        llm_completion_tokens: 1_000,
      },
    ];
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: finishedItems,
      total: 2,
      page: 1,
      page_size: 48,
    });

    renderDock();
    await screen.findByTestId("run-dock-compact-pill");
    fireEvent.click(screen.getByTestId("run-dock-expand-btn"));

    const copyBtn = screen.getByTestId("run-dock-copy-summary-btn");
    expect(copyBtn).toBeInTheDocument();
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Summary");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(
      buildRunDockSummaryMarkdown(finishedItems),
    );
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    // Emerald single-check Copied state with ZERO duplicate "✓" glyphs
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("emerald");

    // Remains Copied just before 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Resets back to Copy Summary at 2000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Summary");
  });

  it("cleans up the 2000ms copy reset timer on unmount without errors", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-unmount-copy",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "completed",
          current_node: "publish",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: 410,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const { unmount } = renderDock();
    await screen.findByTestId("run-dock-compact-pill");
    fireEvent.click(screen.getByTestId("run-dock-expand-btn"));

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(screen.getByTestId("run-dock-copy-summary-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("run-dock-copy-summary-btn")).toHaveTextContent("Copied");

    clearTimeoutSpy.mockClear();
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();

    clearTimeoutSpy.mockRestore();
  });

  it("fires opt-in playDeskSound('complete') once when active runs transition to completed", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValueOnce({
      items: [
        {
          run_id: "r-sound-1",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "running",
          current_node: "analyze",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: null,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const { queryClient } = renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("complete");

    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-sound-1",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "completed",
          current_node: "publish",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: 501,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["runs", "dock"] });
    });

    await screen.findByTestId("run-dock-compact-pill");
    const completeCallsAfterDone = vi
      .mocked(deskAudio.playDeskSound)
      .mock.calls.filter(([cue]) => cue === "complete");
    expect(completeCallsAfterDone).toHaveLength(1);

    // Subsequent poll with the same completed run must NOT replay the cue
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["runs", "dock"] });
    });
    const completeCallsAfterRepoll = vi
      .mocked(deskAudio.playDeskSound)
      .mock.calls.filter(([cue]) => cue === "complete");
    expect(completeCallsAfterRepoll).toHaveLength(1);
  });

  it("does NOT fire playDeskSound('complete') on initial mount with already-completed runs", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-already-done",
          ticker: "0700.HK",
          sector_id: "china_internet",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "completed",
          current_node: "publish",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: 502,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderDock();
    await screen.findByTestId("run-dock-compact-pill");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("complete");
  });

  it("does NOT fire playDeskSound('complete') when active runs transition to all failed", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValueOnce({
      items: [
        {
          run_id: "r-all-fail",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "running",
          current_node: "analyze",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: null,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const { queryClient } = renderDock();
    await screen.findByTestId("run-progress-dock");

    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-all-fail",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "failed",
          current_node: "analyze",
          error: "Provider rate limit hit",
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["runs", "dock"] });
    });

    await screen.findByTestId("run-dock-error-detail");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("complete");
  });

  it("enforces zero .al-glass and zero backdrop-blur across active, minimized, compact pill, and expanded finished states", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValueOnce({
      items: [
        {
          run_id: "r-glass-check",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "running",
          current_node: "analyze",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: null,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const { container, queryClient } = renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Minimized orb state
    fireEvent.click(screen.getByRole("button", { name: "Minimize progress" }));
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Transition to completed -> compact pill -> expanded finished with Copy Summary
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-glass-check",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "completed",
          current_node: "publish",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: nowIso,
          signal_card_id: 601,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["runs", "dock"] });
    });

    await screen.findByTestId("run-dock-compact-pill");
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    fireEvent.click(screen.getByTestId("run-dock-expand-btn"));
    expect(screen.getByTestId("run-dock-copy-summary-btn")).toBeInTheDocument();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
  });
});

describe("buildRunDockSummaryMarkdown", () => {
  const baseTs = "2026-12-24T04:00:00.000Z";

  function makeRun(overrides: Partial<RunSummary> = {}): RunSummary {
    return {
      run_id: "r-1",
      ticker: "NVDA",
      sector_id: "ai_semiconductors",
      agent_id: 1,
      agent_name: "Supply Chain Analyst",
      status: "completed",
      current_node: "publish",
      error: null,
      created_at: baseTs,
      started_at: baseTs,
      finished_at: baseTs,
      signal_card_id: 1,
      ...overrides,
    };
  }

  it("returns an empty string when runs array is empty", () => {
    expect(buildRunDockSummaryMarkdown([])).toBe("");
  });

  it("builds a clean Markdown summary for a completed multi-ticker batch with estimated cloud spend", () => {
    const md = buildRunDockSummaryMarkdown([
      makeRun({
        run_id: "r-nvda-1",
        ticker: "NVDA",
        agent_name: "Supply Chain Analyst",
        llm_model: "deepseek-chat",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_000,
      }),
      makeRun({
        run_id: "r-nvda-2",
        ticker: "NVDA",
        agent_name: "Valuation Analyst",
        llm_model: "deepseek-chat",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_000,
      }),
      makeRun({
        run_id: "r-hk-1",
        ticker: "0700.HK",
        sector_id: "china_internet",
        agent_name: "Macro Analyst",
        llm_model: "deepseek-chat",
        llm_prompt_tokens: 5_000,
        llm_completion_tokens: 1_000,
      }),
    ]);

    expect(md).toContain("# MarketPulse Run Summary");
    expect(md).toContain("3 completed · 0 failed · 0 active");
    expect(md).toContain("3 runs across 2 tickers");
    // 25k input @ $0.15/M = $0.00375; 5k output @ $0.60/M = $0.003 => $0.00675 -> $0.0068
    expect(md).toContain("$0.0068");
    expect(md).toContain("30,000 tokens · estimate");
    expect(md).toContain("| Ticker | Status | Runs | Detail |");
    expect(md).toContain("| NVDA | Completed | 2 |");
    expect(md).toContain("Supply Chain Analyst, Valuation Analyst");
    expect(md).toContain("| 0700.HK | Completed | 1 |");
    expect(md).not.toContain("> **Failure Summary:**");
  });

  it("includes mixed counts, per-ticker failure detail, and a failure summary quote when any run failed", () => {
    const md = buildRunDockSummaryMarkdown([
      makeRun({
        run_id: "r-ok",
        ticker: "0700.HK",
        status: "completed",
        agent_name: "Macro Analyst",
        llm_model: "deepseek-chat",
        llm_prompt_tokens: 4_000,
        llm_completion_tokens: 1_000,
      }),
      makeRun({
        run_id: "r-bad",
        ticker: "NVDA",
        status: "failed",
        current_node: "analyze",
        error:
          "Analyst step stopped: DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled.. The run ended here instead of sitting on this stage. Start it again.",
        signal_card_id: null,
      }),
    ]);

    expect(md).toContain("1 completed · 1 failed · 0 active");
    expect(md).toContain("| 0700.HK | Completed | 1 |");
    expect(md).toContain(
      "| NVDA | Failed | 1 | DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled |",
    );
    expect(md).toContain(
      "> **Failure Summary:** DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled",
    );
  });

  it("formats $0.00 estimated spend cleanly for zero-cost local Ollama/Qwen model runs", () => {
    const md = buildRunDockSummaryMarkdown([
      makeRun({
        run_id: "r-local-1",
        ticker: "NVDA",
        agent_name: "Local Desk Analyst",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 6_500,
        llm_completion_tokens: 1_500,
      }),
    ]);

    expect(md).toContain("1 completed · 0 failed · 0 active");
    expect(md).toContain("**Estimated Spend:** $0.00 (8,000 tokens · estimate)");
    expect(md).toContain("| NVDA | Completed | 1 | Local Desk Analyst · $0.00 |");
    expect(md).not.toContain("> **Failure Summary:**");
  });

  it("summarizes active runs and escapes pipe characters in errors without breaking table columns", () => {
    const md = buildRunDockSummaryMarkdown([
      makeRun({
        run_id: "r-live",
        ticker: "LLY",
        status: "running",
        current_node: "fetch_data",
        finished_at: null,
        signal_card_id: null,
      }),
      makeRun({
        run_id: "r-pipe-err",
        ticker: "MSFT",
        status: "failed",
        error: "Rate limit | quota exceeded\nretry later",
        signal_card_id: null,
      }),
    ]);

    expect(md).toContain("0 completed · 1 failed · 1 active");
    expect(md).toContain("**Estimated Spend:** Pending");
    expect(md).toContain("| LLY | Active | 1 | 1 active (fetch_data) |");
    expect(md).toContain("| MSFT | Failed | 1 | Rate limit \\| quota exceeded retry later |");
    expect(md).toContain("> **Failure Summary:** Rate limit | quota exceeded retry later");
  });
});
