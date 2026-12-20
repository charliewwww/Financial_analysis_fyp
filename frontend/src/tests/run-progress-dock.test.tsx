import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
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
  return render(
    <QueryClientProvider client={qc}>
      <RunProgressDock />
    </QueryClientProvider>,
  );
}

describe("RunProgressDock", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
  });
});
