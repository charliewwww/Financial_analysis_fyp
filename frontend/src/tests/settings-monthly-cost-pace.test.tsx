/**
 * Unit & component tests for Cycle 177 Track 177A (171st Vitest suite):
 * Interactive Monthly Runs Pace Selector (`10 / 30 / 60 / 150 boards/mo`) &
 * Live Monthly Est. API Spend inside `settings-cost-estimator-card` on `/settings`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as deskAudio from "@/lib/desk-audio";
import { clearLlmCreds, writeLlmCreds } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { applyTheme } from "@/lib/theme";

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchLocalLlmRuntime: vi.fn().mockResolvedValue({
      reachable: false,
      base_url: "http://127.0.0.1:11434/v1",
      server_provider: "openrouter",
      server_model: "google/gemma-4-31b-it",
      llm_max_concurrency: 2,
      deepseek_disabled: false,
      models: [],
    }),
    fetchPipelineHealth: vi.fn().mockResolvedValue({
      ok: true,
      provider: "openrouter",
      model: "google/gemma-4-31b-it",
      latency_ms: 42,
      category: null,
      label: "Engine Ready",
      hint: "",
    }),
  };
});

function openWorkspaceTab() {
  fireEvent.click(screen.getByTestId("settings-tab-workspace"));
}

function openEngineTab() {
  fireEvent.click(screen.getByTestId("settings-tab-engine"));
}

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

const originalFetch = globalThis.fetch;

beforeEach(() => {
  applyTheme("light");
  deskAudio.setDeskSoundEnabled(false);
  resetPersonalRiskProfile();
  clearLlmCreds();
  window.localStorage.clear();
  window.sessionStorage.clear();
  globalThis.fetch = vi.fn() as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  globalThis.fetch = originalFetch;
});

describe("SettingsPage Monthly Runs Pace Selector & Live Monthly Est. API Spend", () => {
  it("enforces strict Next.js 16 default-only export on app/settings/page.tsx (runtime + static)", async () => {
    const settingsModule = await import("@/app/settings/page");
    expect(Object.keys(settingsModule)).toEqual(["default"]);
    expect(typeof settingsModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/settings/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/export\s+(function|const|let|var|class|interface|type)\s+/);
    expect(source).toMatch(/export\s+default\s+function\s+SettingsPage\b/);
  });

  it("renders settings-monthly-pace-strip inside settings-cost-estimator-card below per-board estimate with 10/mo, 30/mo (default active), 60/mo, and 150/mo pills", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);
    openWorkspaceTab();

    const estimatorCard = screen.getByTestId("settings-cost-estimator-card");
    const perBoardBadge = within(estimatorCard).getByTestId("live-board-cost-estimate");
    const paceStrip = within(estimatorCard).getByTestId("settings-monthly-pace-strip");

    // Monthly pace strip appears after the per-board cost estimate in DOM order
    expect(
      Boolean(perBoardBadge.compareDocumentPosition(paceStrip) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);

    const paceGroup = within(paceStrip).getByRole("group", {
      name: "Monthly board run pace",
    });

    const pace10 = within(paceGroup).getByTestId("settings-pace-10");
    const pace30 = within(paceGroup).getByTestId("settings-pace-30");
    const pace60 = within(paceGroup).getByTestId("settings-pace-60");
    const pace150 = within(paceGroup).getByTestId("settings-pace-150");

    expect(pace10).toHaveTextContent("10/mo");
    expect(pace30).toHaveTextContent("30/mo");
    expect(pace60).toHaveTextContent("60/mo");
    expect(pace150).toHaveTextContent("150/mo");

    expect(pace30).toHaveAttribute("aria-pressed", "true");
    expect(pace30).toHaveAttribute("data-active", "true");
    expect(pace10).toHaveAttribute("aria-pressed", "false");
    expect(pace60).toHaveAttribute("aria-pressed", "false");
    expect(pace150).toHaveAttribute("aria-pressed", "false");
  });

  it("applies high-contrast brushed-gold Light/Dark active classes and solid slate/dark inactive classes on pace pills", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);
    openWorkspaceTab();

    const pace10 = screen.getByTestId("settings-pace-10");
    const pace30 = screen.getByTestId("settings-pace-30");
    const pace60 = screen.getByTestId("settings-pace-60");
    const pace150 = screen.getByTestId("settings-pace-150");

    // Default active 30/mo pill: explicit brushed-gold Light/Dark tokens, zero .al-chip-btn clash
    expect(pace30.className).toContain("border-[var(--al-gold)]");
    expect(pace30.className).toContain("bg-[#fef9eb]");
    expect(pace30.className).toContain("text-[#7c5a00]");
    expect(pace30.className).toContain("dark:bg-[#241d0c]");
    expect(pace30.className).toContain("dark:text-[#f5d57a]");
    expect(pace30.className).not.toContain("al-chip-btn");

    // Inactive pills: solid slate light / deep navy dark surfaces
    for (const inactivePill of [pace10, pace60, pace150]) {
      expect(inactivePill.className).toContain("border-[var(--al-outline)]");
      expect(inactivePill.className).toContain("bg-slate-50");
      expect(inactivePill.className).toContain("text-slate-600");
      expect(inactivePill.className).toContain("hover:border-[var(--al-gold)]");
      expect(inactivePill.className).not.toContain("hover:border-[var(--al-gold)]/60");
      expect(inactivePill.className).toContain("hover:text-slate-900");
      expect(inactivePill.className).toContain("dark:bg-[#0f172a]");
      expect(inactivePill.className).toContain("dark:text-slate-300");
      expect(inactivePill.className).toContain("dark:hover:text-white");
      expect(inactivePill.className).not.toContain("al-chip-btn");
    }

    // Switching active pace transfers brushed-gold classes cleanly
    fireEvent.click(pace60);
    expect(pace60.className).toContain("bg-[#fef9eb]");
    expect(pace60.className).toContain("text-[#7c5a00]");
    expect(pace60.className).toContain("dark:bg-[#241d0c]");
    expect(pace60.className).toContain("dark:text-[#f5d57a]");
    expect(pace30.className).toContain("bg-slate-50");
    expect(pace30.className).toContain("dark:bg-[#0f172a]");
  });

  it("renders Platform Default managed fallback as Server quota and updates board count across all 4 paces", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);
    openWorkspaceTab();

    const readout = screen.getByTestId("settings-monthly-cost-readout");
    const pill = readout.querySelector(".al-pill");
    expect(pill).toHaveAttribute("data-variant", "green");
    expect(readout).toHaveTextContent("Server quota · 30 boards/mo");
    expect(readout).toHaveTextContent("Managed platform routing");
    expect(screen.queryByTestId("settings-monthly-cost-odometer")).toBeNull();

    for (const pace of [10, 60, 150, 30] as const) {
      fireEvent.click(screen.getByTestId(`settings-pace-${pace}`));
      expect(readout).toHaveTextContent(`Server quota · ${pace} boards/mo`);
    }
  });

  it("switches to Google Gemini cloud preset and renders live scaled monthly spend across 10, 30, 60, and 150 boards/mo", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    // gemini-2.5-flash: 24k * $0.15/M + 4.8k * $0.60/M = $0.00648 / board
    fireEvent.click(screen.getByTestId("settings-preset-gemini"));
    openWorkspaceTab();

    const readout = screen.getByTestId("settings-monthly-cost-readout");
    const pill = readout.querySelector(".al-pill");
    expect(pill).toHaveAttribute("data-variant", "gold");

    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.19");
    expect(readout).toHaveTextContent("~$0.19 / mo");
    expect(readout).toHaveTextContent("30 boards/mo · est. cloud API spend");

    fireEvent.click(screen.getByTestId("settings-pace-10"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.06");
    expect(readout).toHaveTextContent("~$0.06 / mo");
    expect(readout).toHaveTextContent("10 boards/mo · est. cloud API spend");

    fireEvent.click(screen.getByTestId("settings-pace-60"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.39");
    expect(readout).toHaveTextContent("~$0.39 / mo");
    expect(readout).toHaveTextContent("60 boards/mo · est. cloud API spend");

    fireEvent.click(screen.getByTestId("settings-pace-150"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.97");
    expect(readout).toHaveTextContent("~$0.97 / mo");
    expect(readout).toHaveTextContent("150 boards/mo · est. cloud API spend");
  });

  it("switches to OpenRouter preset and scales monthly API spend accurately across all 4 paces", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    fireEvent.click(screen.getByTestId("settings-preset-openrouter"));
    openWorkspaceTab();

    const readout = screen.getByTestId("settings-monthly-cost-readout");
    expect(readout.querySelector(".al-pill")).toHaveAttribute("data-variant", "gold");
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.19");

    const expectedByPace: Array<[10 | 30 | 60 | 150, string]> = [
      [10, "$0.06"],
      [30, "$0.19"],
      [60, "$0.39"],
      [150, "$0.97"],
    ];

    for (const [pace, expectedUsd] of expectedByPace) {
      fireEvent.click(screen.getByTestId(`settings-pace-${pace}`));
      expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent(
        expectedUsd,
      );
      expect(readout).toHaveTextContent(`${expectedUsd} / mo`);
    }
  });

  it("scales multi-dollar priced cloud models (gpt-4o, claude-3.5-sonnet, gemini-2.5-pro) cleanly into formatted monthly USD totals", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    const baseUrlInput = screen.getByPlaceholderText("https://openrouter.ai/api/v1");
    const modelInput = screen.getByPlaceholderText("e.g. google/gemini-2.5-flash");

    // gpt-4o: 24k * $2.50/M + 4.8k * $10/M = $0.108 / board
    fireEvent.change(baseUrlInput, { target: { value: "https://api.openai.com/v1" } });
    fireEvent.change(modelInput, { target: { value: "gpt-4o" } });
    openWorkspaceTab();

    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$3.24");
    fireEvent.click(screen.getByTestId("settings-pace-10"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$1.08");
    fireEvent.click(screen.getByTestId("settings-pace-60"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$6.48");
    fireEvent.click(screen.getByTestId("settings-pace-150"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$16.20");

    // claude-3.5-sonnet: 24k * $3/M + 4.8k * $15/M = $0.144 / board
    openEngineTab();
    fireEvent.change(screen.getByPlaceholderText("e.g. google/gemini-2.5-flash"), {
      target: { value: "claude-3.5-sonnet" },
    });
    openWorkspaceTab();
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$21.60");
    fireEvent.click(screen.getByTestId("settings-pace-30"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$4.32");

    // gemini-2.5-pro: 24k * $1.25/M + 4.8k * $10/M = $0.078 / board
    openEngineTab();
    fireEvent.change(screen.getByPlaceholderText("e.g. google/gemini-2.5-flash"), {
      target: { value: "gemini-2.5-pro" },
    });
    openWorkspaceTab();
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$2.34");
    fireEvent.click(screen.getByTestId("settings-pace-150"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$11.70");
  });

  it("renders Local Ollama preset as $0.00 / mo · Local emerald pill with zero cloud API spend across all 4 paces", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    fireEvent.click(screen.getByTestId("settings-preset-ollama"));
    openWorkspaceTab();

    const readout = screen.getByTestId("settings-monthly-cost-readout");
    expect(readout.querySelector(".al-pill")).toHaveAttribute("data-variant", "green");
    expect(screen.queryByTestId("settings-monthly-cost-odometer")).toBeNull();

    for (const pace of [30, 10, 60, 150] as const) {
      fireEvent.click(screen.getByTestId(`settings-pace-${pace}`));
      expect(readout).toHaveTextContent("$0.00 / mo · Local");
      expect(readout).toHaveTextContent(`${pace} boards/mo · zero cloud API spend`);
    }
  });

  it("flips monthly readout immediately to $0.00 / mo · Local when selecting a live detected local Ollama model chip", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce({
      reachable: true,
      base_url: "http://127.0.0.1:11434/v1",
      server_provider: "ollama",
      server_model: "qwen3.5:9b",
      llm_max_concurrency: 2,
      deepseek_disabled: true,
      models: [{ name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" }],
    });

    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    // Start on Gemini priced cloud preset
    fireEvent.click(screen.getByTestId("settings-preset-gemini"));
    openWorkspaceTab();
    fireEvent.click(screen.getByTestId("settings-pace-60"));
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.39");

    // 1-click live detected Ollama model chip flips monthly readout to $0.00 Local while keeping 60/mo
    openEngineTab();
    const qwenChip = await screen.findByTestId("settings-ollama-model-qwen3.5:9b");
    fireEvent.click(qwenChip);
    openWorkspaceTab();

    const readout = screen.getByTestId("settings-monthly-cost-readout");
    expect(readout.querySelector(".al-pill")).toHaveAttribute("data-variant", "green");
    expect(readout).toHaveTextContent("$0.00 / mo · Local");
    expect(readout).toHaveTextContent("60 boards/mo · zero cloud API spend");
  });

  it("renders Custom pricing amber fallback for unknown custom models and scales across all 4 paces", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    fireEvent.change(screen.getByPlaceholderText("https://openrouter.ai/api/v1"), {
      target: { value: "https://api.custom-inference.example/v1" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. google/gemini-2.5-flash"), {
      target: { value: "acme-private-alpha-70b" },
    });
    openWorkspaceTab();

    const readout = screen.getByTestId("settings-monthly-cost-readout");
    expect(readout.querySelector(".al-pill")).toHaveAttribute("data-variant", "amber");
    expect(readout).toHaveTextContent("Custom pricing · 30 boards/mo");
    expect(readout).toHaveTextContent("Billed at your provider's rate");
    expect(screen.queryByTestId("settings-monthly-cost-odometer")).toBeNull();

    for (const pace of [10, 60, 150] as const) {
      fireEvent.click(screen.getByTestId(`settings-pace-${pace}`));
      expect(readout).toHaveTextContent(`Custom pricing · ${pace} boards/mo`);
    }
  });

  it("renders Custom pricing fallback when a custom cloud Base URL is provided before entering a model ID", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    fireEvent.change(screen.getByPlaceholderText("https://openrouter.ai/api/v1"), {
      target: { value: "https://api.custom-gateway.example/v1" },
    });
    openWorkspaceTab();

    const readout = screen.getByTestId("settings-monthly-cost-readout");
    expect(readout.querySelector(".al-pill")).toHaveAttribute("data-variant", "amber");
    expect(readout).toHaveTextContent("Custom pricing · 30 boards/mo");

    fireEvent.click(screen.getByTestId("settings-pace-150"));
    expect(readout).toHaveTextContent("Custom pricing · 150 boards/mo");
  });

  it("preserves the selected monthly pace across preset switches (Managed -> Gemini -> Ollama -> Unknown -> Platform Default)", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    openWorkspaceTab();
    fireEvent.click(screen.getByTestId("settings-pace-150"));
    expect(screen.getByTestId("settings-pace-150")).toHaveAttribute("aria-pressed", "true");

    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "Server quota · 150 boards/mo",
    );

    openEngineTab();
    fireEvent.click(screen.getByTestId("settings-preset-gemini"));
    openWorkspaceTab();
    expect(screen.getByTestId("settings-pace-150")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent("~$0.97 / mo");
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "150 boards/mo · est. cloud API spend",
    );

    openEngineTab();
    fireEvent.click(screen.getByTestId("settings-preset-ollama"));
    openWorkspaceTab();
    expect(screen.getByTestId("settings-pace-150")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "$0.00 / mo · Local",
    );
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "150 boards/mo · zero cloud API spend",
    );

    openEngineTab();
    fireEvent.change(screen.getByPlaceholderText("https://openrouter.ai/api/v1"), {
      target: { value: "https://api.custom-vendor.example/v1" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. google/gemini-2.5-flash"), {
      target: { value: "unlisted-model-v1" },
    });
    openWorkspaceTab();
    expect(screen.getByTestId("settings-pace-150")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "Custom pricing · 150 boards/mo",
    );

    openEngineTab();
    fireEvent.click(screen.getByTestId("settings-preset-default"));
    openWorkspaceTab();
    expect(screen.getByTestId("settings-pace-150")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "Server quota · 150 boards/mo",
    );
  });

  it("fires playDeskSound('tick') on every pace pill click and maintains strict aria-pressed exclusivity", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithProviders(<SettingsPage />);
      openWorkspaceTab();
      soundSpy.mockClear();

      const paces = [10, 60, 150, 30] as const;
      for (const targetPace of paces) {
        fireEvent.click(screen.getByTestId(`settings-pace-${targetPace}`));
        expect(soundSpy).toHaveBeenLastCalledWith("tick");

        for (const candidate of [10, 30, 60, 150] as const) {
          const btn = screen.getByTestId(`settings-pace-${candidate}`);
          expect(btn).toHaveAttribute(
            "aria-pressed",
            candidate === targetPace ? "true" : "false",
          );
        }
      }

      expect(soundSpy).toHaveBeenCalledTimes(paces.length);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("keeps settings-monthly-cost-odometer mounted and animates smoothly via requestAnimationFrame when changing pace on a priced preset", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");

    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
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

    try {
      renderWithProviders(<SettingsPage />);

      fireEvent.click(screen.getByTestId("settings-preset-gemini"));
      openWorkspaceTab();
      const odometerAt30 = screen.getByTestId("settings-monthly-cost-odometer");
      expect(odometerAt30).toHaveTextContent("$0.19");

      fireEvent.click(screen.getByTestId("settings-pace-150"));
      const odometerAt150 = screen.getByTestId("settings-monthly-cost-odometer");
      expect(odometerAt150).toBe(odometerAt30);
      expect(odometerAt150).toHaveTextContent("$0.97");
      expect(rafSpy).toHaveBeenCalled();

      fireEvent.click(screen.getByTestId("settings-pace-10"));
      const odometerAt10 = screen.getByTestId("settings-monthly-cost-odometer");
      expect(odometerAt10).toBe(odometerAt30);
      expect(odometerAt10).toHaveTextContent("$0.06");
    } finally {
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });

  it("snaps settings-monthly-cost-odometer immediately with zero rAF calls when prefers-reduced-motion: reduce is active", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");

    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)",
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const rafSpy = vi.spyOn(window, "requestAnimationFrame");

    try {
      renderWithProviders(<SettingsPage />);

      fireEvent.click(screen.getByTestId("settings-preset-gemini"));
      openWorkspaceTab();
      expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.19");

      fireEvent.click(screen.getByTestId("settings-pace-60"));
      expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.39");

      fireEvent.click(screen.getByTestId("settings-pace-150"));
      expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.97");

      expect(rafSpy).not.toHaveBeenCalled();
    } finally {
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });

  it("hydrates saved browser-local priced credentials into the monthly odometer on initial mount and resets cleanly to Server quota on Clear", async () => {
    writeLlmCreds({
      apiKey: "sk-saved-monthly-test-123",
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o",
    });

    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);
    openWorkspaceTab();

    // gpt-4o @ 30 boards/mo = $3.24
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$3.24");
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "~$3.24 / mo",
    );

    // Clear returns routing to Platform Default -> Server quota · 30 boards/mo
    openEngineTab();
    fireEvent.click(screen.getByRole("button", { name: /^clear$/i }));
    openWorkspaceTab();
    expect(screen.queryByTestId("settings-monthly-cost-odometer")).toBeNull();
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "Server quota · 30 boards/mo",
    );
  });

  it("preserves live-board-cost-estimate, live-board-cost-odometer, and Verify Configuration without regression alongside the monthly pace strip", async () => {
    const { default: SettingsPage } = await import("@/app/settings/page");
    renderWithProviders(<SettingsPage />);

    fireEvent.click(screen.getByTestId("settings-preset-gemini"));
    openWorkspaceTab();
    fireEvent.click(screen.getByTestId("settings-pace-60"));

    // Per-board estimate stays intact alongside scaled monthly estimate
    expect(screen.getByTestId("live-board-cost-estimate")).toHaveTextContent(
      "~$0.0065 / board",
    );
    expect(screen.getByTestId("live-board-cost-odometer")).toHaveTextContent("$0.0065");
    expect(screen.getByTestId("settings-monthly-cost-odometer")).toHaveTextContent("$0.39");

    // Verify Configuration still produces deterministic readiness report with zero outbound fetch
    fireEvent.click(screen.getByRole("button", { name: /verify configuration/i }));

    let results = screen.getByRole("region", { name: /configuration verification results/i });
    expect(results).toHaveTextContent("Action needed");
    expect(results).toHaveTextContent(/api key missing for cloud host/i);
    expect(screen.getByTestId("settings-pace-60")).toHaveAttribute("aria-pressed", "true");

    // Switch to Ollama + Verify Configuration -> Ready to run + $0.00 / mo · Local
    openEngineTab();
    fireEvent.click(screen.getByTestId("settings-preset-ollama"));
    openWorkspaceTab();
    fireEvent.click(screen.getByRole("button", { name: /verify configuration/i }));

    results = screen.getByRole("region", { name: /configuration verification results/i });
    expect(results).toHaveTextContent("Ready to run");
    expect(screen.getByTestId("live-board-cost-estimate")).toHaveTextContent("$0.00 · Local");
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "$0.00 / mo · Local",
    );
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "60 boards/mo · zero cloud API spend",
    );
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, solid opaque surface, and mobile-safe min-w-0 max-w-full flex-wrap layout (static + DOM)", async () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/settings/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    const effectBlocks = source.match(/useEffect\([\s\S]*?\n\s*\}, \[[^\]]*\]\);/g) ?? [];
    expect(effectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    const { default: SettingsPage } = await import("@/app/settings/page");
    const { container } = renderWithProviders(<SettingsPage />);
    openWorkspaceTab();

    expect(container.querySelector(".al-glass")).toBeNull();

    const paceStrip = screen.getByTestId("settings-monthly-pace-strip");
    expect(paceStrip.className).toContain("min-w-0");
    expect(paceStrip.className).toContain("max-w-full");
    expect(paceStrip.className).toContain("flex-wrap");
    expect(paceStrip.className).toContain("bg-white");
    expect(paceStrip.className).toContain("dark:bg-[#161e2e]");
    expect(paceStrip.className).toContain("border-[var(--al-outline)]");
    expect(paceStrip.className).not.toContain("al-glass");
    expect(paceStrip.className).not.toContain("backdrop-blur");
    expect(paceStrip.textContent).not.toContain("✓");

    const allDescendants = [paceStrip, ...Array.from(paceStrip.querySelectorAll("*"))];
    for (const el of allDescendants) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toContain("al-glass");
      expect(cls).not.toContain("backdrop-blur");
    }
  });
});
