import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RunProgressDock } from "@/components/RunProgressDock";
import { emitRunProgressFailed, emitRunProgressStart } from "@/lib/run-dock-events";
import * as api from "@/lib/api";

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
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 48,
    });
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
});
