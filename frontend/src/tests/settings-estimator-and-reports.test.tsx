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

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import type { ReportSummary, SignalCard } from "@/types/api";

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
  deskAudio.setDeskSoundEnabled(false);
  resetPersonalRiskProfile();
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

  it("renders the Zero-Key $0.00 Local Proof strip, copies active/detected Ollama .env snippet with emerald fallback confirmation, and exports only default", async () => {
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

    // Next.js 16 page.tsx contract: strictly export default ONLY
    const settingsModule = await import("@/app/settings/page");
    expect(Object.keys(settingsModule)).toEqual(["default"]);
    const SettingsPage = settingsModule.default;

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const originalExecCommand = Object.getOwnPropertyDescriptor(document, "execCommand");
    const execCommandMock = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: execCommandMock,
    });

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = renderWithProviders(<SettingsPage />);

      const probeCard = screen.getByTestId("settings-local-ollama-probe");
      const llamaChip = await within(probeCard).findByTestId(
        "settings-ollama-model-llama3.2:8b",
      );

      const proofStrip = within(probeCard).getByTestId("settings-ollama-proof-strip");
      expect(proofStrip).toHaveTextContent(
        "Zero-key $0.00 proof: 91% evidence on 0700.HK (6/6 HK$ claims) · 89% on NVDA (7/7 claims, live SEC filings + 6 macro indicators)",
      );
      expect(proofStrip.className).toContain("flex-wrap");
      expect(proofStrip.className).toContain("min-w-0");
      expect(proofStrip.className).toContain("max-w-full");

      const copyBtn = within(proofStrip).getByTestId("settings-copy-ollama-env-btn");
      expect(copyBtn).toHaveTextContent("Copy Local .env");

      vi.useFakeTimers();

      // 1. Copies detected model (qwen3.5:9b) via navigator.clipboard and flips to emerald
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      const expectedQwenSnippet = [
        "# MarketPulse — Zero-Key $0.00 Local Ollama Setup",
        "# SEC EDGAR filings & 6-indicator macro fallback work out of the box (no paid keys required)",
        "LLM_PROVIDER=ollama",
        "OLLAMA_BASE_URL=http://127.0.0.1:11434/v1",
        "REASONING_MODEL=qwen3.5:9b",
        "FAST_MODEL=qwen3.5:9b",
        "DISABLE_DEEPSEEK=1",
      ].join("\n");

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(writeTextMock).toHaveBeenLastCalledWith(expectedQwenSnippet);
      expect(copyBtn).toHaveTextContent("✓ Copied .env");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Confirmation reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Local .env");

      // 2. Selecting another detected model updates the snippet and clipboard rejection
      //    still falls back to focused-textarea execCommand + emerald confirmation
      fireEvent.click(llamaChip);
      writeTextMock.mockRejectedValueOnce(new Error("Clipboard permission denied"));

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      const copiedLlamaSnippet = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(copiedLlamaSnippet).toContain("LLM_PROVIDER=ollama");
      expect(copiedLlamaSnippet).toContain("OLLAMA_BASE_URL=http://127.0.0.1:11434/v1");
      expect(copiedLlamaSnippet).toContain("REASONING_MODEL=llama3.2:8b");
      expect(copiedLlamaSnippet).toContain("FAST_MODEL=llama3.2:8b");
      expect(copiedLlamaSnippet).toContain("DISABLE_DEEPSEEK=1");
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(copyBtn).toHaveTextContent("✓ Copied .env");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // 3. Unmounting mid-timer cleans up timeout cleanly without React warnings
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        delete (document as { execCommand?: unknown }).execCommand;
      }
    }
  });

  it("falls back to qwen3.5:9b in Copy Local .env when Ollama is offline and no local model is selected", async () => {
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

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const { default: SettingsPage } = await import("@/app/settings/page");
      renderWithProviders(<SettingsPage />);

      const proofStrip = screen.getByTestId("settings-ollama-proof-strip");
      const copyBtn = within(proofStrip).getByTestId("settings-copy-ollama-env-btn");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      const copiedSnippet = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(copiedSnippet).toContain("LLM_PROVIDER=ollama");
      expect(copiedSnippet).toContain("REASONING_MODEL=qwen3.5:9b");
      expect(copiedSnippet).toContain("FAST_MODEL=qwen3.5:9b");
      expect(copiedSnippet).toContain("DISABLE_DEEPSEEK=1");
      expect(copyBtn).toHaveTextContent("✓ Copied .env");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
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

// ── Cycle 78B: Zero-Glass Craft, Magnetic Hover, Odometers & Desk Audio ───────

function makeSpendCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-spend-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Strong hyperscaler demand.",
    key_catalyst: "CoWoS expansion",
    key_risk: "Export controls",
    confidence: 0.85,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    llm_model: "qwen3.5:9b",
    llm_prompt_tokens: 10_000,
    llm_completion_tokens: 2_500,
    created_at: new Date().toISOString(),
    status: "active",
    ...overrides,
  };
}

describe("Cycle 78B: /settings & SpendBoard zero-glass craft, magnetic specular hover, AnimatedNumber odometers, desk audio & default-only exports", () => {
  it("enforces default-only export on /settings, zero .al-glass, .al-magnetic-card on presets & cost estimator, smooth AnimatedNumber cost transitions, and tick/complete desk audio", async () => {
    mockedPathname = "/settings";
    const settingsModule = await import("@/app/settings/page");
    expect(Object.keys(settingsModule)).toEqual(["default"]);
    expect(typeof settingsModule.default).toBe("function");
    const SettingsPage = settingsModule.default;

    let reduceMotion = false;
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches:
          query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    let rafNow = 0;
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        rafNow += 300;
        cb(rafNow);
        return rafNow;
      });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { container } = renderWithProviders(<SettingsPage />);

      // Zero legacy .al-glass anywhere on /settings
      expect(container.querySelector(".al-glass")).toBeNull();

      // Preset cards and Live 4-Desk Cost Estimator card carry .al-magnetic-card
      for (const presetId of ["gemini", "openrouter", "ollama", "default"]) {
        const presetBtn = screen.getByTestId(`settings-preset-${presetId}`);
        expect(presetBtn).toHaveClass("al-magnetic-card");
        expect(presetBtn.className).not.toContain("al-glass");
      }

      const estimatorCard = screen.getByTestId("settings-cost-estimator-card");
      expect(estimatorCard).toHaveClass("al-magnetic-card");
      expect(estimatorCard.className).toContain("bg-[var(--al-surface-card)]");
      expect(estimatorCard.className).toContain("border-[var(--al-outline)]");
      expect(estimatorCard.className).not.toContain("al-glass");

      // Specular pointer tracking updates --mx/--my and honors prefers-reduced-motion
      vi.spyOn(estimatorCard, "getBoundingClientRect").mockReturnValue({
        left: 20,
        top: 40,
        right: 420,
        bottom: 200,
        width: 400,
        height: 160,
        x: 20,
        y: 40,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(estimatorCard, { clientX: 140, clientY: 110 });
      expect(estimatorCard.style.getPropertyValue("--mx")).toBe("120px");
      expect(estimatorCard.style.getPropertyValue("--my")).toBe("70px");

      reduceMotion = true;
      fireEvent.mouseMove(estimatorCard, { clientX: 220, clientY: 150 });
      expect(estimatorCard.style.getPropertyValue("--mx")).toBe("120px");
      expect(estimatorCard.style.getPropertyValue("--my")).toBe("70px");
      reduceMotion = false;

      // Preset clicks fire opt-in playDeskSound("tick") and roll AnimatedNumber cost odometer
      const geminiPreset = screen.getByTestId("settings-preset-gemini");
      const ollamaPreset = screen.getByTestId("settings-preset-ollama");
      const liveCost = screen.getByTestId("live-board-cost-estimate");

      soundSpy.mockClear();
      fireEvent.click(geminiPreset);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      const odometerAfterGemini = screen.getByTestId("live-board-cost-odometer");
      expect(odometerAfterGemini).toHaveTextContent("$0.0065");
      expect(liveCost).toHaveTextContent("~$0.0065 / board");

      // Switching from Gemini ($0.0065) to Ollama ($0.00) keeps the same odometer node and rolls cleanly
      soundSpy.mockClear();
      fireEvent.click(ollamaPreset);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      const odometerAfterOllama = screen.getByTestId("live-board-cost-odometer");
      expect(odometerAfterOllama).toBe(odometerAfterGemini);
      expect(odometerAfterOllama).toHaveTextContent("$0.00");
      expect(liveCost).toHaveTextContent("$0.00 · Local");

      // Save fires opt-in playDeskSound("complete")
      soundSpy.mockClear();
      fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
      expect(soundSpy).toHaveBeenCalledWith("complete");
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });

  it("renders SpendBoard with zero .al-glass, .al-magnetic-card on top KPI summary cards, rolling AnimatedNumber KPI figures, and opt-in tick on time-range and tier filters", async () => {
    mockedPathname = "/spend";
    const api = await import("@/lib/api");
    const nowIso = new Date().toISOString();
    const cards: SignalCard[] = [
      makeSpendCard({
        id: 701,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        created_at: nowIso,
      }),
      makeSpendCard({
        id: 702,
        ticker: "MSFT",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        created_at: nowIso,
      }),
      makeSpendCard({
        id: 703,
        ticker: "AAPL",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        created_at: nowIso,
      }),
      makeSpendCard({
        id: 704,
        ticker: "LLY",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        created_at: nowIso,
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    let reduceMotion = false;
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches:
          query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    let rafNow = 0;
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        rafNow += 300;
        cb(rafNow);
        return rafNow;
      });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { SpendBoard } = await import("@/components/SpendBoard");
      const { container } = renderWithProviders(<SpendBoard />);

      await screen.findByTestId("spend-unit-economics");

      // Zero legacy .al-glass anywhere in SpendBoard
      expect(container.querySelector(".al-glass")).toBeNull();

      // Top 4 KPI summary cards carry .al-magnetic-card on solid editorial surfaces
      for (const cardId of [
        "spend-kpi-card-total",
        "spend-kpi-card-today",
        "spend-kpi-card-tokens",
        "spend-kpi-card-avg",
      ]) {
        const card = screen.getByTestId(cardId);
        expect(card).toHaveClass("al-magnetic-card");
        expect(card.className).toContain("bg-[var(--al-surface-card)]");
        expect(card.className).toContain("border-[var(--al-outline)]");
        expect(card.className).not.toContain("al-glass");
      }

      // Specular pointer tracking respects prefers-reduced-motion
      const totalCard = screen.getByTestId("spend-kpi-card-total");
      vi.spyOn(totalCard, "getBoundingClientRect").mockReturnValue({
        left: 15,
        top: 25,
        right: 265,
        bottom: 145,
        width: 250,
        height: 120,
        x: 15,
        y: 25,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(totalCard, { clientX: 95, clientY: 85 });
      expect(totalCard.style.getPropertyValue("--mx")).toBe("80px");
      expect(totalCard.style.getPropertyValue("--my")).toBe("60px");

      reduceMotion = true;
      fireEvent.mouseMove(totalCard, { clientX: 195, clientY: 125 });
      expect(totalCard.style.getPropertyValue("--mx")).toBe("80px");
      expect(totalCard.style.getPropertyValue("--my")).toBe("60px");
      reduceMotion = false;

      // Headline AnimatedNumber KPI values render exact formatted figures
      expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("$0.0060");
      expect(screen.getByTestId("spend-kpi-total-tokens")).toHaveTextContent("50,000");
      expect(screen.getByTestId("spend-kpi-avg-cost")).toHaveTextContent("$0.0015");

      // Time-range & cost-tier filter toggles fire opt-in playDeskSound("tick") and roll odometers
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("spend-range-7d"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("spend-range-7d")).toHaveAttribute("aria-pressed", "true");

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("spend-tier-local"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("$0.00");
      expect(screen.getByTestId("spend-kpi-total-tokens")).toHaveTextContent("25,000");

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("spend-tier-all"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("$0.0060");
      expect(screen.getByTestId("spend-kpi-total-tokens")).toHaveTextContent("50,000");
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });
});

// ── Cycle 101C: Desk Experience, Audio Sound-Check Palette & Active Defaults ─

describe("Cycle 101C: /settings Desk Experience, Audio Sound-Check Palette & Active Workspace Preferences", () => {
  it("renders settings-desk-experience-card with live US defaults, broker fee engine, risk budget, and 1-click Profile deep links", async () => {
    mockedPathname = "/settings";
    const { default: SettingsPage } = await import("@/app/settings/page");

    renderWithProviders(<SettingsPage />);

    const card = screen.getByTestId("settings-desk-experience-card");
    const defaultsStrip = within(card).getByTestId("settings-workspace-defaults");

    expect(within(defaultsStrip).getByTestId("settings-default-market-tile")).toHaveTextContent(
      "Active Desk Market",
    );
    expect(within(defaultsStrip).getByTestId("settings-default-market-tile")).toHaveTextContent(
      "US Equities",
    );

    expect(within(defaultsStrip).getByTestId("settings-default-broker-tile")).toHaveTextContent(
      "Preferred Broker & Fee Engine",
    );
    expect(within(defaultsStrip).getByTestId("settings-default-broker-tile")).toHaveTextContent(
      "Futu / Moomoo",
    );

    expect(within(defaultsStrip).getByTestId("settings-default-risk-tile")).toHaveTextContent(
      "Risk Budget & Single-Name Cap",
    );
    expect(within(defaultsStrip).getByTestId("settings-default-risk-tile")).toHaveTextContent(
      "1% risk · 30% cap",
    );

    const riskLink = within(defaultsStrip).getByRole("link", {
      name: /tune risk & broker rules/i,
    });
    const backupLink = within(defaultsStrip).getByRole("link", {
      name: /9-store workspace backup/i,
    });
    expect(riskLink).toHaveAttribute("href", "/profile#risk-defaults");
    expect(backupLink).toHaveAttribute("href", "/profile#workspace-backup");
  });

  it("reflects HKEX active market and live updates to Personal Risk Profile broker & risk caps", async () => {
    mockedPathname = "/settings";
    window.localStorage.setItem("marketpulse-market", "hk");
    savePersonalRiskProfile({
      preferredBroker: "IBKR",
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 25,
      hkAccountHkd: 400_000,
    });

    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    const defaultsStrip = screen.getByTestId("settings-workspace-defaults");
    expect(within(defaultsStrip).getByTestId("settings-default-market-tile")).toHaveTextContent(
      "HKEX Hong Kong",
    );
    expect(within(defaultsStrip).getByTestId("settings-default-broker-tile")).toHaveTextContent(
      "IBKR",
    );
    expect(within(defaultsStrip).getByTestId("settings-default-risk-tile")).toHaveTextContent(
      "1.5% risk · 25% cap",
    );
    expect(within(defaultsStrip).getByTestId("settings-default-risk-tile")).toHaveTextContent(
      "HK$400,000 base",
    );

    // Live store update propagates reactively without remounting
    act(() => {
      savePersonalRiskProfile({
        preferredBroker: "SoFi / Saxo",
        defaultRiskPct: 0.5,
        maxSingleNameCapPct: 20,
      });
    });

    expect(within(defaultsStrip).getByTestId("settings-default-broker-tile")).toHaveTextContent(
      "SoFi / Saxo",
    );
    expect(within(defaultsStrip).getByTestId("settings-default-risk-tile")).toHaveTextContent(
      "0.5% risk · 20% cap",
    );
  });

  it("toggles opt-in Desk Audio ON/OFF and persists preference via desk-audio storage across remounts", async () => {
    mockedPathname = "/settings";
    const { default: SettingsPage } = await import("@/app/settings/page");

    const { unmount } = renderWithProviders(<SettingsPage />);

    const toggleBtn = screen.getByTestId("settings-audio-toggle-btn");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveTextContent("Desk Audio: Muted");
    expect(deskAudio.isDeskSoundEnabled()).toBe(false);

    // Toggle ON -> persists to localStorage and desk-audio store
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(toggleBtn).toHaveTextContent("Desk Audio: ON");
    expect(deskAudio.isDeskSoundEnabled()).toBe(true);
    expect(window.localStorage.getItem(deskAudio.DESK_SOUND_STORAGE_KEY)).toBe("true");

    // Remounting reads persisted ON state immediately
    unmount();
    renderWithProviders(<SettingsPage />);
    const remountedToggle = screen.getByTestId("settings-audio-toggle-btn");
    expect(remountedToggle).toHaveAttribute("aria-pressed", "true");
    expect(remountedToggle).toHaveTextContent("Desk Audio: ON");

    // Toggle OFF -> returns cleanly to muted
    fireEvent.click(remountedToggle);
    expect(remountedToggle).toHaveAttribute("aria-pressed", "false");
    expect(remountedToggle).toHaveTextContent("Desk Audio: Muted");
    expect(deskAudio.isDeskSoundEnabled()).toBe(false);
    expect(window.localStorage.getItem(deskAudio.DESK_SOUND_STORAGE_KEY)).toBe("false");
  });

  it("keeps all 3 sound-check cue buttons muted when Desk Audio is OFF and surfaces an inline enable hint", async () => {
    mockedPathname = "/settings";
    const { default: SettingsPage } = await import("@/app/settings/page");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      renderWithProviders(<SettingsPage />);

      const palette = screen.getByTestId("settings-audio-palette");
      const tickBtn = within(palette).getByTestId("settings-sound-test-tick");
      const armBtn = within(palette).getByTestId("settings-sound-test-arm");
      const completeBtn = within(palette).getByTestId("settings-sound-test-complete");

      expect(tickBtn).toHaveTextContent("Preview Tick (880Hz)");
      expect(armBtn).toHaveTextContent("Preview Arm Alert (660→990Hz)");
      expect(completeBtn).toHaveTextContent("Preview Complete Triad (C–E–G)");

      fireEvent.click(tickBtn);
      fireEvent.click(armBtn);
      fireEvent.click(completeBtn);

      expect(soundSpy).not.toHaveBeenCalled();
      expect(within(palette).queryByTestId("settings-audio-playing-badge")).toBeNull();
      expect(within(palette).getByTestId("settings-audio-muted-hint")).toHaveTextContent(
        "Enable Desk Audio above to audition tactile cues",
      );

      // Enabling Desk Audio clears the muted hint cleanly
      fireEvent.click(within(palette).getByTestId("settings-audio-toggle-btn"));
      expect(within(palette).queryByTestId("settings-audio-muted-hint")).toBeNull();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("auditions tick, arm, and complete cues via playDeskSound when enabled, highlights the active cue badge, and clears timers cleanly on unmount", async () => {
    mockedPathname = "/settings";
    const { default: SettingsPage } = await import("@/app/settings/page");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      vi.useFakeTimers();
      const { unmount } = renderWithProviders(<SettingsPage />);

      const palette = screen.getByTestId("settings-audio-palette");
      fireEvent.click(within(palette).getByTestId("settings-audio-toggle-btn"));

      const tickBtn = within(palette).getByTestId("settings-sound-test-tick");
      const armBtn = within(palette).getByTestId("settings-sound-test-arm");
      const completeBtn = within(palette).getByTestId("settings-sound-test-complete");

      // 1. Tick cue
      fireEvent.click(tickBtn);
      expect(soundSpy).toHaveBeenLastCalledWith("tick");
      expect(tickBtn).toHaveAttribute("data-active", "true");
      expect(tickBtn).toHaveAttribute("aria-pressed", "true");
      expect(within(palette).getByTestId("settings-audio-playing-badge")).toHaveTextContent(
        "Playing: Tick",
      );

      // 2. Arm Alert cue
      fireEvent.click(armBtn);
      expect(soundSpy).toHaveBeenLastCalledWith("arm");
      expect(armBtn).toHaveAttribute("data-active", "true");
      expect(tickBtn).toHaveAttribute("data-active", "false");
      expect(within(palette).getByTestId("settings-audio-playing-badge")).toHaveTextContent(
        "Playing: Arm Alert",
      );

      // 3. Complete Triad cue
      fireEvent.click(completeBtn);
      expect(soundSpy).toHaveBeenLastCalledWith("complete");
      expect(completeBtn).toHaveAttribute("data-active", "true");
      expect(within(palette).getByTestId("settings-audio-playing-badge")).toHaveTextContent(
        "Playing: Complete Triad",
      );
      expect(soundSpy).toHaveBeenCalledTimes(3);

      // Active cue badge clears cleanly after timeout
      act(() => {
        vi.advanceTimersByTime(1550);
      });
      expect(within(palette).queryByTestId("settings-audio-playing-badge")).toBeNull();
      expect(completeBtn).toHaveAttribute("data-active", "false");

      // Unmounting while a cue timer is active cleans up cleanly with zero warnings
      fireEvent.click(tickBtn);
      expect(within(palette).getByTestId("settings-audio-playing-badge")).toHaveTextContent(
        "Playing: Tick",
      );
      unmount();
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("applies explicit high-contrast Light & Dark Mode brushed-gold active styling with solid opaque surfaces and zero .al-chip-btn clash", async () => {
    mockedPathname = "/settings";
    const { default: SettingsPage } = await import("@/app/settings/page");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<SettingsPage />);

      const card = screen.getByTestId("settings-desk-experience-card");
      expect(card.className).toContain("bg-white");
      expect(card.className).toContain("dark:bg-[#161e2e]");
      expect(card.className).toContain("border-[var(--al-outline)]");
      expect(card.className).toContain("shadow-xs");
      expect(card.className).not.toContain("al-glass");
      expect(card.className).not.toContain("backdrop-blur");

      // Read-only summary tiles use solid opaque slate/dark surfaces
      for (const tileId of [
        "settings-default-market-tile",
        "settings-default-broker-tile",
        "settings-default-risk-tile",
      ]) {
        const tile = screen.getByTestId(tileId);
        expect(tile.className).toContain("bg-slate-50");
        expect(tile.className).toContain("dark:bg-[#1e293b]");
        expect(tile.className).toContain("border-[var(--al-outline)]");
      }

      const toggleBtn = screen.getByTestId("settings-audio-toggle-btn");
      expect(toggleBtn.className).not.toContain("al-chip-btn");
      expect(toggleBtn.className).toContain("bg-white");
      expect(toggleBtn.className).toContain("dark:bg-[#161e2e]");

      // Toggle ON -> explicit high-contrast brushed-gold styling in both light & dark modes
      fireEvent.click(toggleBtn);
      expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
      expect(toggleBtn.className).toContain("bg-[#fef9eb]");
      expect(toggleBtn.className).toContain("text-[#7c5a00]");
      expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
      expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");
      expect(toggleBtn.className).not.toContain("al-chip-btn");

      // Active cue button and playing badge carry the same high-contrast brushed-gold tokens
      const tickBtn = screen.getByTestId("settings-sound-test-tick");
      fireEvent.click(tickBtn);
      expect(tickBtn.className).toContain("border-[var(--al-gold)]");
      expect(tickBtn.className).toContain("bg-[#fef9eb]");
      expect(tickBtn.className).toContain("text-[#7c5a00]");
      expect(tickBtn.className).toContain("dark:bg-[#241d0c]");
      expect(tickBtn.className).toContain("dark:text-[#f5d57a]");
      expect(tickBtn.className).not.toContain("al-chip-btn");

      const badge = screen.getByTestId("settings-audio-playing-badge");
      expect(badge.className).toContain("border-[var(--al-gold)]");
      expect(badge.className).toContain("bg-[#fef9eb]");
      expect(badge.className).toContain("text-[#7c5a00]");
      expect(badge.className).toContain("dark:bg-[#241d0c]");
      expect(badge.className).toContain("dark:text-[#f5d57a]");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces Next.js 16 default-only export, zero .al-glass / backdrop-blur, and mobile 390px overflow-safe layout on settings/page.tsx", async () => {
    const settingsModule = await import("@/app/settings/page");
    expect(Object.keys(settingsModule)).toEqual(["default"]);
    expect(typeof settingsModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/settings/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    const SettingsPage = settingsModule.default;
    const { container } = renderWithProviders(<SettingsPage />);
    expect(container.querySelector(".al-glass")).toBeNull();

    const card = screen.getByTestId("settings-desk-experience-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).toContain("overflow-hidden");

    const defaultsStrip = screen.getByTestId("settings-workspace-defaults");
    const grid = defaultsStrip.querySelector(".grid");
    expect(grid?.className).toContain("grid-cols-1");
    expect(grid?.className).toContain("sm:grid-cols-3");
  });
});
