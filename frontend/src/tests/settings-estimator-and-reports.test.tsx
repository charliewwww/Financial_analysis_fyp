/**
 * Unit tests for Cycle 12B:
 * - SettingsPage: Per-preset & live 4-desk board cost estimator (~29k tok),
 *   preset switching preview updates, and instant deterministic Verify Configuration
 *   readiness checks (missing API key on cloud host vs keyless pass on localhost:11434,
 *   URL syntax/transport check, zero outbound secret leaks).
 * - ReportsPage: Archived sector reports with health strip, Archive Search filtering
 *   with clear button, and Validation Filter chips (Passed vs Warnings including
 *   "PASSED (1 warning)").
 */

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import type { ReportSummary } from "@/types/api";

let mockedPathname = "/settings";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchAgents: vi.fn().mockResolvedValue([]),
    fetchLocalLlmRuntime: vi.fn().mockResolvedValue({
      reachable: false,
      base_url: "http://127.0.0.1:11434/v1",
      server_provider: "openrouter",
      server_model: "google/gemma-4-31b-it",
      llm_max_concurrency: 2,
      deepseek_disabled: false,
      models: [],
    }),
    fetchMarketSectorCatalog: vi.fn().mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      sectors: [],
    }),
    fetchReports: vi.fn(),
    fetchSignals: vi.fn().mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    }),
  };
});

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 1,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-06-12T08:00:00Z",
    confidence_score: 9,
    validation_status: "PASSED",
    news_used: 14,
    status: "active",
    ...overrides,
  };
}

const originalFetch = globalThis.fetch;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  mockedPathname = "/settings";
  globalThis.fetch = vi.fn() as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  globalThis.fetch = originalFetch;
});

// ── SettingsPage (4-Desk Cost Estimator & Configuration Readiness Check) ──────

describe("SettingsPage (4-Desk Cost Estimator & Configuration Readiness Check)", () => {
  it("displays estimated 4-desk board costs on presets and updates live preview when switching presets or entering custom models", async () => {
    mockedPathname = "/settings";
    const { default: SettingsPage } = await import("@/app/settings/page");

    renderWithProviders(<SettingsPage />);

    const presetGroup = screen.getByRole("group", { name: /provider quick presets/i });
    const geminiBtn = within(presetGroup).getByRole("button", { name: /google gemini/i });
    const openRouterBtn = within(presetGroup).getByRole("button", { name: /openrouter/i });
    const ollamaBtn = within(presetGroup).getByRole("button", { name: /local ollama/i });
    const defaultBtn = within(presetGroup).getByRole("button", { name: /platform default/i });

    expect(geminiBtn).toHaveTextContent("~$0.0065 / board");
    expect(openRouterBtn).toHaveTextContent("~$0.0065 / board");
    expect(ollamaBtn).toHaveTextContent("$0.00 · Local");
    expect(defaultBtn).toHaveTextContent("Managed");

    const previewSection = screen.getByRole("region", {
      name: /routing readiness & cost preview/i,
    });
    expect(previewSection).toHaveTextContent("Est. 4-desk board (~29k tok)");

    const liveCost = within(previewSection).getByTestId("live-board-cost-estimate");
    expect(liveCost).toHaveTextContent("Managed");

    // Select Google Gemini -> live estimate updates to priced USD estimate
    fireEvent.click(geminiBtn);
    expect(liveCost).toHaveTextContent("~$0.0065 / board");
    expect(previewSection).toHaveTextContent("gemini-2.5-flash");

    // Select Local Ollama -> live estimate switches to $0.00 · Local
    fireEvent.click(ollamaBtn);
    expect(liveCost).toHaveTextContent("$0.00 · Local");
    expect(previewSection).toHaveTextContent("qwen2.5:14b");

    // Custom unpriced model on a cloud host -> Custom / unpriced
    fireEvent.change(screen.getByPlaceholderText("https://openrouter.ai/api/v1"), {
      target: { value: "https://api.custom-inference.example/v1" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. google/gemini-2.5-flash"), {
      target: { value: "acme-private-alpha-70b" },
    });
    expect(liveCost).toHaveTextContent("Custom / unpriced");
  });

  it("runs Verify Configuration with deterministic cloud missing-key warning vs keyless pass on localhost:11434 and zero outbound requests", async () => {
    mockedPathname = "/settings";
    const { default: SettingsPage } = await import("@/app/settings/page");

    renderWithProviders(<SettingsPage />);

    const presetGroup = screen.getByRole("group", { name: /provider quick presets/i });
    const geminiBtn = within(presetGroup).getByRole("button", { name: /google gemini/i });
    const ollamaBtn = within(presetGroup).getByRole("button", { name: /local ollama/i });
    const verifyBtn = screen.getByRole("button", { name: /verify configuration/i });

    // 1. Cloud host (Gemini) without API key -> Action needed + missing API key warning
    fireEvent.click(geminiBtn);
    fireEvent.click(verifyBtn);

    let results = screen.getByRole("region", { name: /configuration verification results/i });
    expect(results).toHaveTextContent("Action needed");
    expect(results).toHaveTextContent(/valid https endpoint/i);
    expect(results).toHaveTextContent(/model configured:\s*gemini-2\.5-flash/i);
    expect(results).toHaveTextContent(/api key missing for cloud host/i);
    expect(results).toHaveTextContent(/browser-local storage verified/i);

    // 2. Supply API key on cloud host -> Ready to run
    fireEvent.change(screen.getByPlaceholderText("sk-..."), {
      target: { value: "sk-demo-test-key-12345" },
    });
    fireEvent.click(verifyBtn);

    results = screen.getByRole("region", { name: /configuration verification results/i });
    expect(results).toHaveTextContent("Ready to run");
    expect(results).toHaveTextContent(/api key present for cloud host/i);

    // 3. Clear key and select Local Ollama (http://localhost:11434/v1) -> Keyless OK pass
    fireEvent.change(screen.getByPlaceholderText("sk-..."), {
      target: { value: "" },
    });
    fireEvent.click(ollamaBtn);
    fireEvent.click(verifyBtn);

    results = screen.getByRole("region", { name: /configuration verification results/i });
    expect(results).toHaveTextContent("Ready to run");
    expect(results).toHaveTextContent(/local loopback endpoint verified \(localhost:11434\)/i);
    expect(results).toHaveTextContent(/keyless ok/i);

    // 4. Non-local plain http:// endpoint triggers transport warning
    fireEvent.change(screen.getByPlaceholderText("https://openrouter.ai/api/v1"), {
      target: { value: "http://remote-gateway.example/v1" },
    });
    fireEvent.click(verifyBtn);
    results = screen.getByRole("region", { name: /configuration verification results/i });
    expect(results).toHaveTextContent("Action needed");
    expect(results).toHaveTextContent(/use https:\/\/ for remote host/i);

    // Zero outbound network calls during local verification (zero secret leaks)
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("renders live detected local Ollama models, 1-click populates Base URL + Model to $0.00 estimate, and links to observability/spend", async () => {
    mockedPathname = "/settings";
    const api = await import("@/lib/api");
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue({
      reachable: true,
      base_url: "http://127.0.0.1:11434/v1",
      server_provider: "ollama",
      server_model: "qwen3.5:9b",
      llm_max_concurrency: 2,
      deepseek_disabled: true,
      models: [
        { name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" },
        { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
      ],
    });

    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    const probeCard = screen.getByTestId("settings-local-ollama-probe");
    const qwenChip = await within(probeCard).findByTestId("settings-ollama-model-qwen3.5:9b");

    expect(probeCard).toHaveTextContent("Server: ollama · qwen3.5:9b");
    expect(probeCard).toHaveTextContent("Concurrency: 2 slots");
    expect(probeCard).toHaveTextContent("Ollama live · 2 local models");
    expect(qwenChip).toHaveTextContent("qwen3.5:9b · 6.1 GB · $0.00");

    // 1-click model chip populates Base URL + Model and flips estimator to $0.00
    fireEvent.click(qwenChip);

    const baseUrlInput = screen.getByPlaceholderText(
      "https://openrouter.ai/api/v1",
    ) as HTMLInputElement;
    const modelInput = screen.getByPlaceholderText(
      "e.g. google/gemini-2.5-flash",
    ) as HTMLInputElement;

    expect(baseUrlInput.value).toBe("http://127.0.0.1:11434/v1");
    expect(modelInput.value).toBe("qwen3.5:9b");
    expect(qwenChip).toHaveAttribute("data-active", "true");

    const liveCost = screen.getByTestId("live-board-cost-estimate");
    expect(liveCost).toHaveTextContent("$0.00");

    // Queue Latency & Concurrency Note links back to /observability and /spend
    const obsLink = within(probeCard).getByRole("link", { name: /inspect queue latency/i });
    const spendLink = within(probeCard).getByRole("link", { name: /inspect spend/i });
    expect(obsLink).toHaveAttribute("href", "/observability");
    expect(spendLink).toHaveAttribute("href", "/spend");

    // Refresh probe button triggers a fresh backend probe
    const callsBeforeRefresh = vi.mocked(api.fetchLocalLlmRuntime).mock.calls.length;
    fireEvent.click(within(probeCard).getByRole("button", { name: /refresh probe/i }));
    expect(vi.mocked(api.fetchLocalLlmRuntime).mock.calls.length).toBeGreaterThan(
      callsBeforeRefresh,
    );
  });

  it("renders a calm offline state when local Ollama is unreachable and preserves qwen2.5:14b preset fallback", async () => {
    mockedPathname = "/settings";
    const api = await import("@/lib/api");
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue({
      reachable: false,
      base_url: "http://127.0.0.1:11434/v1",
      server_provider: "openrouter",
      server_model: "google/gemma-4-31b-it",
      llm_max_concurrency: 2,
      deepseek_disabled: false,
      models: [],
    });

    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    const probeCard = screen.getByTestId("settings-local-ollama-probe");
    expect(
      await within(probeCard).findByText(
        /local ollama not detected on this host — start ollama or choose a cloud preset below/i,
      ),
    ).toBeInTheDocument();
    expect(probeCard).toHaveTextContent("Server: openrouter · google/gemma-4-31b-it");
    expect(probeCard).toHaveTextContent("Concurrency: 2 slots");
    expect(within(probeCard).queryByTestId("settings-ollama-model-qwen3.5:9b")).not.toBeInTheDocument();

    const presetGroup = screen.getByRole("group", { name: /provider quick presets/i });
    const ollamaBtn = within(presetGroup).getByRole("button", { name: /local ollama/i });
    fireEvent.click(ollamaBtn);

    const modelInput = screen.getByPlaceholderText(
      "e.g. google/gemini-2.5-flash",
    ) as HTMLInputElement;
    expect(modelInput.value).toBe("qwen2.5:14b");
  });
});

// ── ReportsPage (Archive Health Strip, Search & Validation Chips) ─────────────

describe("ReportsPage (Archive Health Strip, Search & Validation Filter Chips)", () => {
  it("renders archived reports with health strip, filters by search query, and filters by Passed vs Warnings chips", async () => {
    mockedPathname = "/reports";
    const api = await import("@/lib/api");

    const seededReports: ReportSummary[] = [
      makeReport({
        id: 101,
        sector_id: "ai_semiconductors",
        sector_name: "AI & Semiconductors",
        confidence_score: 9,
        validation_status: "PASSED",
        news_used: 14,
      }),
      makeReport({
        id: 102,
        sector_id: "cloud_enterprise",
        sector_name: "Cloud & Enterprise",
        confidence_score: 8,
        validation_status: "PASSED",
        news_used: 11,
      }),
      makeReport({
        id: 103,
        sector_id: "hk_financials",
        sector_name: "HK Financials",
        confidence_score: 7,
        validation_status: "PASSED (1 warning)",
        news_used: 9,
      }),
    ];

    vi.mocked(api.fetchReports).mockResolvedValue({
      items: seededReports,
      total: seededReports.length,
      page: 1,
      page_size: 15,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderWithProviders(<ReportsPage />);

    // Archive health strip renders total, passed count/rate, and avg confidence (8.0/10)
    const healthStrip = await screen.findByRole("region", { name: /archive health/i });
    expect(healthStrip).toHaveTextContent("Total archived");
    expect(healthStrip).toHaveTextContent("3");
    expect(healthStrip).toHaveTextContent("Passed validation");
    expect(healthStrip).toHaveTextContent("67%");
    expect(healthStrip).toHaveTextContent("8.0/10");

    // All three reports initially visible
    expect(screen.getByRole("link", { name: /AI & Semiconductors/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Cloud & Enterprise/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /HK Financials/i })).toBeInTheDocument();

    // Archive Search: typing "Cloud" shows only "Cloud & Enterprise"
    const searchInput = screen.getByPlaceholderText("Search archived memos by sector...");
    fireEvent.change(searchInput, { target: { value: "Cloud" } });

    expect(screen.getByRole("link", { name: /Cloud & Enterprise/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /AI & Semiconductors/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /HK Financials/i })).not.toBeInTheDocument();

    // Clear search restores all reports
    const clearBtn = screen.getByRole("button", { name: /clear archive search/i });
    fireEvent.click(clearBtn);
    expect(screen.getByRole("link", { name: /AI & Semiconductors/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /HK Financials/i })).toBeInTheDocument();

    // Validation Filter chips: Passed vs Warnings
    const filterGroup = screen.getByRole("group", {
      name: /filter reports by validation status/i,
    });
    const passedChip = within(filterGroup).getByRole("button", { name: /passed/i });
    const warningsChip = within(filterGroup).getByRole("button", { name: /warnings/i });

    fireEvent.click(passedChip);
    expect(passedChip).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("link", { name: /AI & Semiconductors/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Cloud & Enterprise/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /HK Financials/i })).not.toBeInTheDocument();

    fireEvent.click(warningsChip);
    expect(warningsChip).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("link", { name: /HK Financials/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /AI & Semiconductors/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Cloud & Enterprise/i })).not.toBeInTheDocument();

    // Non-matching search shows empty-filter reset CTA
    fireEvent.change(searchInput, { target: { value: "NonExistentSector" } });
    expect(screen.getByText(/no reports match/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /show all reports/i }));
    expect(screen.getByRole("link", { name: /AI & Semiconductors/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /HK Financials/i })).toBeInTheDocument();
  });
});
