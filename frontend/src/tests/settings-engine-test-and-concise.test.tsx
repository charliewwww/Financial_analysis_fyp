/**
 * Unit & integration tests for Cycle 198 — Track 198A (230th Vitest Suite):
 * Live Engine Connection Tester + Clean 2-Tab Concise Overhaul of `/settings`
 * (`frontend/src/app/settings/page.tsx`).
 *
 * Covers:
 * - Strict Next.js 16 default-only export, zero forbidden glass/blur tokens,
 *   and zero `setState` inside `useEffect`.
 * - Compact solid-opaque Live Engine Health Banner (`settings-engine-health-bar`)
 *   with Emerald Ready (model + latency ms), Rose Offline (1-line hint), and
 *   1-Click brushed-gold `Test Connection` button (`settings-test-engine-btn`)
 *   calling `api.fetchPipelineHealth(true)` to bypass the 30s cache.
 * - Graceful handling of rejected probes, unmount-mid-flight safety, and legacy
 *   partial `@/lib/api` mocks omitting `fetchPipelineHealth`.
 * - Clean 2-tab workspace (`settings-workspace-tabs`: `Model & Engine` default
 *   vs `Workspace & Costs`) with WAI-ARIA roles, `ArrowLeft`/`ArrowRight`/`Home`/
 *   `End` keyboard navigation, brushed-gold Light/Dark tokens, strict `tick`
 *   audio on tab change only, and cross-tab draft/pace state preservation.
 * - Concise 4–8 word copy diet + measurable visible word-count & DOM reduction
 *   on initial load, zero duplicate checkmarks, zero nested interactive controls,
 *   and mobile 390x844 overflow safety across both tabs.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearLlmCreds } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { applyTheme, getThemeSnapshot } from "@/lib/theme";
import type { PipelineHealthResponse } from "@/types/api";

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

const BRUSHED_GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchLocalLlmRuntime: vi.fn(),
    fetchPipelineHealth: vi.fn(),
  };
});

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen2.5:14b",
    latency_ms: 42,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function renderSettingsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return import("@/app/settings/page").then(({ default: SettingsPage }) => ({
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MarketProvider>
          <SettingsPage />
        </MarketProvider>
      </QueryClientProvider>,
    ),
  }));
}

function countVisibleWords(el: HTMLElement): number {
  return (el.textContent ?? "")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
}

beforeEach(() => {
  applyTheme("light");
  deskAudio.setDeskSoundEnabled(false);
  resetPersonalRiskProfile();
  clearLlmCreds();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.clearAllMocks();

  vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue({
    reachable: false,
    base_url: "http://127.0.0.1:11434/v1",
    server_provider: "ollama",
    server_model: "qwen2.5:14b",
    llm_max_concurrency: 2,
    deepseek_disabled: false,
    models: [],
  });
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("SettingsPage — Live Engine Tester & Clean 2-Tab Concise Hub (Cycle 198A)", () => {
  it("1. enforces strict Next.js 16 default-only export, zero forbidden glass/blur tokens, and zero setState in useEffect", async () => {
    const settingsModule = await import("@/app/settings/page");
    expect(Object.keys(settingsModule)).toEqual(["default"]);
    expect(typeof settingsModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/settings/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|interface|type|enum|\{)/m,
    );
    expect(source).toMatch(/^\s*export\s+default\s+function\s+SettingsPage\b/m);
    expect(source).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(source).not.toContain(FORBIDDEN_BLUR_TOKEN);

    const effectBlocks =
      source.match(/useEffect\([\s\S]*?\n\s*\}, \[[^\]]*\]\);/g) ?? [];
    expect(effectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });

  it("2. mounts solid-opaque settings-engine-health-bar directly beneath header and above settings-workspace-tabs", async () => {
    await renderSettingsPage();

    const heading = screen.getByRole("heading", {
      level: 1,
      name: /your api keys & model/i,
    });
    const header = heading.closest("header") as HTMLElement;
    const healthBar = screen.getByTestId("settings-engine-health-bar");
    const tablist = screen.getByTestId("settings-workspace-tabs");

    expect(
      Boolean(
        header.compareDocumentPosition(healthBar) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        healthBar.compareDocumentPosition(tablist) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    expect(healthBar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(healthBar.className).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(healthBar.className).not.toContain(FORBIDDEN_BLUR_TOKEN);
  });

  it("3. renders emerald dot + Engine Ready + model & latency ms when pipeline health is ok", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: true,
        provider: "ollama",
        model: "qwen3.5:9b",
        latency_ms: 37.6,
      }),
    );

    await renderSettingsPage();

    const healthBar = screen.getByTestId("settings-engine-health-bar");
    await waitFor(() => {
      expect(
        within(healthBar).getByTestId("settings-engine-health-status"),
      ).toHaveAttribute("data-engine-ok", "true");
    });

    const dot = within(healthBar).getByTestId("settings-engine-status-dot");
    expect(dot.className).toContain("bg-emerald-500");
    expect(healthBar).toHaveTextContent("Engine Ready");
    expect(healthBar).toHaveTextContent("qwen3.5:9b");
    expect(healthBar).toHaveTextContent("38 ms");
  });

  it("4. renders rose dot + Engine Offline + crisp 1-line hint when pipeline health fails", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        provider: "ollama",
        model: "qwen2.5:14b",
        latency_ms: 0,
        category: "ollama_offline",
        label: "Engine Offline",
        hint: "Start Ollama on localhost:11434 or add a cloud key.",
      }),
    );

    await renderSettingsPage();

    const healthBar = screen.getByTestId("settings-engine-health-bar");
    await waitFor(() => {
      expect(
        within(healthBar).getByTestId("settings-engine-health-status"),
      ).toHaveAttribute("data-engine-ok", "false");
    });

    const dot = within(healthBar).getByTestId("settings-engine-status-dot");
    expect(dot.className).toContain("bg-rose-500");
    expect(healthBar).toHaveTextContent("Engine Offline");
    expect(healthBar).toHaveTextContent(
      "Start Ollama on localhost:11434 or add a cloud key.",
    );
  });

  it("5. 1-click brushed-gold Test Connection button fires tick audio, calls fetchPipelineHealth(true), shows checking state, and flips Offline to Ready immediately", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    let resolveFresh!: (value: PipelineHealthResponse) => void;
    const freshPromise = new Promise<PipelineHealthResponse>((resolve) => {
      resolveFresh = resolve;
    });

    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          hint: "Ollama service stopped.",
        }),
      )
      .mockImplementationOnce(() => freshPromise);

    await renderSettingsPage();

    const healthBar = screen.getByTestId("settings-engine-health-bar");
    await waitFor(() => {
      expect(healthBar).toHaveTextContent("Engine Offline");
    });

    const testBtn = within(healthBar).getByTestId("settings-test-engine-btn");
    expect(testBtn).toHaveTextContent("Test Connection");
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(testBtn).toHaveClass(cls);
    }

    soundSpy.mockClear();
    fireEvent.click(testBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(api.fetchPipelineHealth).toHaveBeenLastCalledWith(true);
    expect(testBtn).toBeDisabled();
    expect(testBtn).toHaveAttribute("aria-busy", "true");
    expect(testBtn).toHaveTextContent("Testing…");
    expect(healthBar).toHaveTextContent("Testing connection…");

    await act(async () => {
      resolveFresh(
        makeHealth({
          ok: true,
          provider: "ollama",
          model: "qwen3.5:9b",
          latency_ms: 29,
        }),
      );
      await freshPromise;
    });

    await waitFor(() => {
      expect(testBtn).not.toBeDisabled();
      expect(testBtn).toHaveAttribute("aria-busy", "false");
      expect(testBtn).toHaveTextContent("Test Connection");
      expect(healthBar).toHaveTextContent("Engine Ready");
      expect(healthBar).toHaveTextContent("qwen3.5:9b");
      expect(healthBar).toHaveTextContent("29 ms");
    });
  });

  it("6. Test Connection updates banner from Ready to Offline on degraded response and handles network rejection gracefully", async () => {
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(makeHealth({ ok: true, model: "gemini-2.5-flash", latency_ms: 55 }))
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          hint: "API key rejected by upstream provider.",
        }),
      )
      .mockRejectedValueOnce(new Error("ECONNREFUSED 127.0.0.1:8000"));

    await renderSettingsPage();

    const healthBar = screen.getByTestId("settings-engine-health-bar");
    const testBtn = within(healthBar).getByTestId("settings-test-engine-btn");

    await waitFor(() => {
      expect(healthBar).toHaveTextContent("Engine Ready");
    });

    // Degraded response flips banner immediately to Engine Offline + hint
    await act(async () => {
      fireEvent.click(testBtn);
    });
    await waitFor(() => {
      expect(healthBar).toHaveTextContent("Engine Offline");
      expect(healthBar).toHaveTextContent("API key rejected by upstream provider.");
    });

    // Rejected promise surfaces error message without crashing
    await act(async () => {
      fireEvent.click(testBtn);
    });
    await waitFor(() => {
      expect(healthBar).toHaveTextContent("Engine Offline");
      expect(healthBar).toHaveTextContent("ECONNREFUSED 127.0.0.1:8000");
      expect(testBtn).not.toBeDisabled();
    });
  });

  it("7. survives legacy partial @/lib/api mocks lacking fetchPipelineHealth and unmounts cleanly mid-test with zero React warnings", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // 1. Unmount mid-flight during Test Connection -> zero state-update warnings
    let resolveInFlight!: (value: PipelineHealthResponse) => void;
    const inFlight = new Promise<PipelineHealthResponse>((resolve) => {
      resolveInFlight = resolve;
    });
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(makeHealth())
      .mockImplementationOnce(() => inFlight);

    const first = await renderSettingsPage();
    await waitFor(() => {
      expect(screen.getByTestId("settings-engine-health-bar")).toHaveTextContent(
        "Engine Ready",
      );
    });
    fireEvent.click(screen.getByTestId("settings-test-engine-btn"));
    first.unmount();

    await act(async () => {
      resolveInFlight(makeHealth({ ok: false, hint: "Late response" }));
      await inFlight;
    });
    expect(errorSpy).not.toHaveBeenCalled();

    // 2. Partial mock where api.fetchPipelineHealth is undefined -> graceful disabled state
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      api,
      "fetchPipelineHealth",
    );
    Object.defineProperty(api, "fetchPipelineHealth", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    try {
      await renderSettingsPage();
      const bar = screen.getByTestId("settings-engine-health-bar");
      expect(
        within(bar).getByTestId("settings-engine-health-status"),
      ).toHaveAttribute("data-engine-ok", "unavailable");
      expect(bar).toHaveTextContent("Engine probe unavailable");
      expect(within(bar).getByTestId("settings-test-engine-btn")).toBeDisabled();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(api, "fetchPipelineHealth", originalDescriptor);
      }
      errorSpy.mockRestore();
    }
  });

  it("8. renders WAI-ARIA 2-tab workspace bar with Model & Engine default and Workspace & Costs secondary tab", async () => {
    await renderSettingsPage();

    const tablist = screen.getByTestId("settings-workspace-tabs");
    expect(tablist).toHaveAttribute("role", "tablist");
    expect(tablist).toHaveAttribute("aria-label", "Settings sections");
    expect(tablist).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    const tabs = within(tablist).getAllByRole("tab");
    expect(tabs).toHaveLength(2);

    const engineTab = screen.getByTestId("settings-tab-engine");
    const workspaceTab = screen.getByTestId("settings-tab-workspace");

    expect(engineTab).toHaveTextContent("Model & Engine");
    expect(engineTab).toHaveAttribute("aria-selected", "true");
    expect(engineTab).toHaveAttribute("tabIndex", "0");
    expect(engineTab).toHaveAttribute("aria-controls", "settings-tabpanel-engine");

    expect(workspaceTab).toHaveTextContent("Workspace & Costs");
    expect(workspaceTab).toHaveAttribute("aria-selected", "false");
    expect(workspaceTab).toHaveAttribute("tabIndex", "-1");
    expect(workspaceTab).toHaveAttribute(
      "aria-controls",
      "settings-tabpanel-workspace",
    );

    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("id", "settings-tabpanel-engine");
    expect(panel).toHaveAttribute("aria-labelledby", "settings-tab-engine");
  });

  it("9. mounts Local Ollama detector, provider presets, and BYO key form on default Model & Engine tab while keeping secondary Workspace & Cost cards unmounted", async () => {
    await renderSettingsPage();

    // Primary Engine setup controls front & center
    expect(screen.getByTestId("settings-local-ollama-probe")).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /provider quick presets/i }),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("sk-...")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("https://openrouter.ai/api/v1"),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("e.g. google/gemini-2.5-flash"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeInTheDocument();

    // Secondary Workspace & Costs cards cleanly unmounted on initial load
    expect(screen.queryByTestId("settings-cost-estimator-card")).toBeNull();
    expect(screen.queryByTestId("settings-monthly-pace-strip")).toBeNull();
    expect(screen.queryByTestId("settings-desk-experience-card")).toBeNull();
    expect(screen.queryByTestId("settings-theme-strip")).toBeNull();
    expect(screen.queryByTestId("settings-audio-palette")).toBeNull();
  });

  it("10. switches to Workspace & Costs tab mounting Cost Estimator, Theme, Audio, Workspace Defaults, and Snapshot/Reset controls while unmounting Engine form", async () => {
    await renderSettingsPage();

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));

    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("id", "settings-tabpanel-workspace");
    expect(panel).toHaveAttribute("aria-labelledby", "settings-tab-workspace");

    expect(screen.getByTestId("settings-cost-estimator-card")).toBeInTheDocument();
    expect(screen.getByTestId("settings-monthly-pace-strip")).toBeInTheDocument();
    expect(screen.getByTestId("settings-desk-experience-card")).toBeInTheDocument();
    expect(screen.getByTestId("settings-theme-strip")).toBeInTheDocument();
    expect(screen.getByTestId("settings-audio-palette")).toBeInTheDocument();
    expect(screen.getByTestId("settings-workspace-defaults")).toBeInTheDocument();
    expect(screen.getByTestId("settings-desk-utilities-strip")).toBeInTheDocument();

    // Tab 1 Engine controls cleanly unmounted
    expect(screen.queryByTestId("settings-local-ollama-probe")).toBeNull();
    expect(screen.queryByPlaceholderText("sk-...")).toBeNull();
  });

  it("11. applies high-contrast brushed-gold Light/Dark active styling on active tab and fires playDeskSound('tick') strictly on tab change", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await renderSettingsPage();

    const engineTab = screen.getByTestId("settings-tab-engine");
    const workspaceTab = screen.getByTestId("settings-tab-workspace");

    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(engineTab).toHaveClass(cls);
    }
    expect(workspaceTab.className).not.toContain("bg-[#fef9eb]");

    // Clicking already-active tab is a no-op with zero audio ticks
    soundSpy.mockClear();
    fireEvent.click(engineTab);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Workspace & Costs fires exactly 1 tick and transfers brushed-gold classes
    fireEvent.click(workspaceTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(workspaceTab).toHaveClass(cls);
    }
    expect(engineTab.className).not.toContain("bg-[#fef9eb]");

    // Clicking active Workspace & Costs again does not fire tick
    fireEvent.click(workspaceTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching back fires 2nd tick
    fireEvent.click(engineTab);
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("12. supports full WAI-ARIA ArrowRight, ArrowLeft, Home, and End keyboard navigation with wrap-around and focus sync", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await renderSettingsPage();

    const tablist = screen.getByTestId("settings-workspace-tabs");
    const engineTab = screen.getByTestId("settings-tab-engine");
    const workspaceTab = screen.getByTestId("settings-tab-workspace");

    engineTab.focus();
    soundSpy.mockClear();

    // ArrowRight: Engine -> Workspace
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(workspaceTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(workspaceTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // ArrowRight wrap-around: Workspace -> Engine
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(engineTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(engineTab);
    expect(soundSpy).toHaveBeenCalledTimes(2);

    // ArrowLeft wrap-around: Engine -> Workspace
    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    expect(workspaceTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(workspaceTab);
    expect(soundSpy).toHaveBeenCalledTimes(3);

    // End while already on Workspace does not fire extra tick
    fireEvent.keyDown(tablist, { key: "End" });
    expect(workspaceTab).toHaveAttribute("aria-selected", "true");
    expect(soundSpy).toHaveBeenCalledTimes(3);

    // Home jumps to Engine
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(engineTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(engineTab);
    expect(soundSpy).toHaveBeenCalledTimes(4);

    // End jumps to Workspace
    fireEvent.keyDown(tablist, { key: "End" });
    expect(workspaceTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(workspaceTab);
    expect(soundSpy).toHaveBeenCalledTimes(5);
  });

  it("13. keeps Live Engine Health Banner and 1-Click Test Connection accessible across both tabs", async () => {
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(makeHealth({ ok: true, model: "qwen2.5:14b", latency_ms: 40 }))
      .mockResolvedValueOnce(makeHealth({ ok: true, model: "qwen3.5:9b", latency_ms: 21 }));

    await renderSettingsPage();

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    const healthBar = screen.getByTestId("settings-engine-health-bar");
    expect(healthBar).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(within(healthBar).getByTestId("settings-test-engine-btn"));
    });

    await waitFor(() => {
      expect(healthBar).toHaveTextContent("qwen3.5:9b");
      expect(healthBar).toHaveTextContent("21 ms");
    });
    // Still on Workspace & Costs tab
    expect(screen.getByTestId("settings-tab-workspace")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("14. preserves unsaved draft provider credentials and selected monthly pace seamlessly across tab switches", async () => {
    await renderSettingsPage();

    // Select Gemini preset on Tab 1 without saving
    fireEvent.click(screen.getByTestId("settings-preset-gemini"));

    // Switch to Tab 2 -> live cost estimator reflects draft Gemini preset and select 150/mo
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    expect(screen.getByTestId("live-board-cost-estimate")).toHaveTextContent(
      "~$0.0065 / board",
    );
    fireEvent.click(screen.getByTestId("settings-pace-150"));
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "~$0.97 / mo",
    );

    // Round-trip back to Tab 1 -> draft values preserved
    fireEvent.click(screen.getByTestId("settings-tab-engine"));
    expect(
      (screen.getByPlaceholderText("e.g. google/gemini-2.5-flash") as HTMLInputElement)
        .value,
    ).toBe("gemini-2.5-flash");

    // Round-trip back to Tab 2 -> 150/mo pace preserved
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    expect(screen.getByTestId("settings-pace-150")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("settings-monthly-cost-readout")).toHaveTextContent(
      "~$0.97 / mo",
    );
  });

  it("15. toggles Light and Dark surface theme on Workspace & Costs tab with brushed-gold active state and tick strictly on change", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    await renderSettingsPage();

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    soundSpy.mockClear();

    const lightBtn = screen.getByTestId("settings-theme-light-btn");
    const darkBtn = screen.getByTestId("settings-theme-dark-btn");

    expect(lightBtn).toHaveAttribute("aria-pressed", "true");
    expect(darkBtn).toHaveAttribute("aria-pressed", "false");
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(lightBtn).toHaveClass(cls);
    }

    // Clicking already-active Light theme does not play tick
    fireEvent.click(lightBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Dark plays tick, updates theme store, and moves brushed-gold active styling
    fireEvent.click(darkBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(getThemeSnapshot()).toBe("dark");
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    expect(lightBtn).toHaveAttribute("aria-pressed", "false");
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(darkBtn).toHaveClass(cls);
    }
  });

  it("16. applies concise 4-8 word copy diet across /settings and removes verbose multi-sentence explanations", async () => {
    await renderSettingsPage();

    // Concise Tab 1 & header labels
    expect(
      screen.getByText("Configure your AI engine and API keys."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Built-in routing active. Select a preset below."),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("settings-tabpanel-engine"),
    ).toHaveTextContent("Keys stay local in this browser only.");
    expect(
      screen.getByText("OpenAI-compatible endpoint URL."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Any model ID your provider supports."),
    ).toBeInTheDocument();

    // Verbose legacy multi-sentence walls of text are gone
    expect(
      screen.queryByText(/Bring your own OpenAI-compatible LLM provider/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/They are never saved on the server and never written to logs/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/the curated allow-list no longer applies/i),
    ).not.toBeInTheDocument();

    // Concise Tab 2 copy
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    expect(
      screen.getByText("Audio cues, workspace defaults, diagnostics, and reset."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Local Web Audio · muted by default."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Toggle opt-in Web Audio API cues, audition tactile desk feedback/i),
    ).not.toBeInTheDocument();
  });

  it("17. delivers significant visible word-count and DOM clutter reduction on initial Model & Engine tab vs both tabs combined", async () => {
    await renderSettingsPage();

    const enginePanel = screen.getByTestId("settings-tabpanel-engine");
    const engineWords = countVisibleWords(enginePanel);
    const engineNodes = enginePanel.querySelectorAll("*").length;

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    const workspacePanel = screen.getByTestId("settings-tabpanel-workspace");
    const workspaceWords = countVisibleWords(workspacePanel);
    const workspaceNodes = workspacePanel.querySelectorAll("*").length;

    const combinedWords = engineWords + workspaceWords;
    const combinedNodes = engineNodes + workspaceNodes;
    const wordReductionRatio = 1 - engineWords / combinedWords;
    const nodeReductionRatio = 1 - engineNodes / combinedNodes;

    expect(workspaceWords).toBeGreaterThan(80);
    expect(wordReductionRatio).toBeGreaterThan(0.35);
    expect(nodeReductionRatio).toBeGreaterThan(0.4);
  });

  it("18. queries fetchPipelineHealth(false) once on initial mount (30s cache) and bypasses cache via fetchPipelineHealth(true) on Test Connection", async () => {
    await renderSettingsPage();

    await waitFor(() => {
      expect(api.fetchPipelineHealth).toHaveBeenCalledTimes(1);
    });
    expect(api.fetchPipelineHealth).toHaveBeenCalledWith(false);

    await act(async () => {
      fireEvent.click(screen.getByTestId("settings-test-engine-btn"));
    });

    expect(api.fetchPipelineHealth).toHaveBeenCalledTimes(2);
    expect(api.fetchPipelineHealth).toHaveBeenLastCalledWith(true);
  });

  it("19. enforces zero duplicate checkmarks across engine health banner, tabs, diagnostics copy, and reset notice", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      await renderSettingsPage();

      const healthBar = screen.getByTestId("settings-engine-health-bar");
      const tablist = screen.getByTestId("settings-workspace-tabs");
      expect(healthBar.textContent).not.toContain("✓");
      expect(tablist.textContent).not.toContain("✓");

      fireEvent.click(screen.getByTestId("settings-tab-workspace"));
      const copyDiagBtn = screen.getByTestId("settings-copy-diagnostics-btn");
      const resetBtn = screen.getByTestId("settings-reset-ui-btn");

      await act(async () => {
        fireEvent.click(copyDiagBtn);
      });
      fireEvent.click(resetBtn);

      expect(copyDiagBtn.textContent).not.toContain("✓");
      expect(copyDiagBtn.querySelectorAll("svg")).toHaveLength(1);

      const resetNotice = screen.getByTestId("settings-reset-ui-notice");
      expect(resetNotice.textContent).not.toContain("✓");
      expect(resetNotice.querySelectorAll("svg")).toHaveLength(1);
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("20. enforces mobile 390x844 overflow safety, zero duplicate DOM IDs, zero nested interactive controls, and zero forbidden glass/blur across both tabs", async () => {
    const { container } = await renderSettingsPage();

    const healthBar = screen.getByTestId("settings-engine-health-bar");
    const tablist = screen.getByTestId("settings-workspace-tabs");
    expect(healthBar).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(tablist).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    for (const tabTestId of [
      "settings-tab-engine",
      "settings-tab-workspace",
    ] as const) {
      fireEvent.click(screen.getByTestId(tabTestId));

      // Zero forbidden glass/blur tokens in rendered DOM
      expect(container.querySelector(`.${FORBIDDEN_GLASS_TOKEN}`)).toBeNull();
      for (const el of Array.from(container.querySelectorAll("*"))) {
        const cls = el.getAttribute("class") ?? "";
        expect(cls).not.toContain(FORBIDDEN_GLASS_TOKEN);
        expect(cls).not.toContain(FORBIDDEN_BLUR_TOKEN);
      }

      // Zero duplicate DOM IDs
      const ids = Array.from(container.querySelectorAll("[id]")).map(
        (el) => el.id,
      );
      expect(new Set(ids).size).toBe(ids.length);

      // Zero nested interactive controls
      expect(container.querySelectorAll("a a")).toHaveLength(0);
      expect(container.querySelectorAll("a button")).toHaveLength(0);
      expect(container.querySelectorAll("button a")).toHaveLength(0);
      expect(container.querySelectorAll("button button")).toHaveLength(0);
    }
  });
});
