import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ObservabilitySummary } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import ObservabilityPage from "@/app/observability/page";

const mockFetchObservability = vi.fn();
const mockDownloadObservabilityCsv = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/observability",
}));

vi.mock("@/lib/api", () => ({
  fetchObservability: (...args: unknown[]) => mockFetchObservability(...args),
  downloadObservabilityCsv: (...args: unknown[]) => mockDownloadObservabilityCsv(...args),
}));

function renderWithQueryClient(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

async function expandDeepTelemetry() {
  const toggle = await screen.findByTestId("obs-deep-telemetry-toggle");
  if (toggle.getAttribute("aria-expanded") !== "true") {
    fireEvent.click(toggle);
  }
  return toggle;
}

function makeSummary(
  stages: ObservabilitySummary["stages"],
  overrides: Partial<ObservabilitySummary> = {},
): ObservabilitySummary {
  return {
    stages,
    runs: 24,
    refetch_count: 1,
    refetch_rate: 0.04,
    articles_per_card: 6.5,
    avg_retrieval_hits: 9.8,
    avg_same_ticker_share: 0.92,
    accuracy: [],
    empty: stages.length === 0,
    ...overrides,
  };
}

/**
 * Clean 72.0s total pipeline fixture:
 * - 60s default -> 120% (clamped 100), OVER SLA (+12.0s over), ~50 / ~100 boards/hr, target pace ~60/hr, top stage 67%
 * - 45s custom  -> 160% (clamped 100), OVER SLA (+27.0s over), target pace ~80/hr, top stage 89%
 * - 80s custom  -> 90%, NEAR LIMIT (8.0s headroom), target pace ~45/hr, top stage 50%
 * - 180s custom -> 40%, ON BUDGET (108.0s headroom), target pace ~20/hr, top stage 22%
 */
const PIPELINE_72S_SUMMARY: ObservabilitySummary = makeSummary([
  {
    node_name: "validate_reasoning",
    n: 24,
    avg_seconds: 40.0,
    avg_slot_wait_ms: 8000,
    prompt_tokens: 38000,
    completion_tokens: 7200,
    failures: 0,
  },
  {
    node_name: "synthesize_thesis",
    n: 24,
    avg_seconds: 20.0,
    avg_slot_wait_ms: 2000,
    prompt_tokens: 26000,
    completion_tokens: 5400,
    failures: 0,
  },
  {
    node_name: "fetch_news",
    n: 24,
    avg_seconds: 12.0,
    avg_slot_wait_ms: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    failures: 0,
  },
]);

beforeEach(() => {
  mockFetchObservability.mockResolvedValue(PIPELINE_72S_SUMMARY);
  mockDownloadObservabilityCsv.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Cycle 176C: ObservabilityPage Interactive Custom SLA Target Input (10s–600s)", () => {
  it("1. enforces strict Next.js 16 default-only export on app/observability/page.tsx", async () => {
    const observabilityModule = await import("@/app/observability/page");
    expect(Object.keys(observabilityModule)).toEqual(["default"]);
    expect(typeof observabilityModule.default).toBe("function");

    const pageSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/observability/page.tsx"),
      "utf8",
    );
    const namedExports = pageSource.match(/^export\s+(?!default\b)/gm) ?? [];
    expect(namedExports).toHaveLength(0);
  });

  it("2. renders obs-sla-custom-group directly below presets inside observability-sla-budget-card with label, numeric input attributes, and s suffix adornment", async () => {
    renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();

    const card = await screen.findByTestId("observability-sla-budget-card");
    const presetGroup = within(card).getByRole("group", {
      name: "Target SLA latency presets",
    });
    const customGroup = within(card).getByTestId("obs-sla-custom-group");

    expect(
      presetGroup.compareDocumentPosition(customGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(within(customGroup).getByText("Custom target (10–600s)")).toBeInTheDocument();

    const input = within(customGroup).getByTestId("obs-sla-custom-input") as HTMLInputElement;
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveAttribute("inputMode", "numeric");
    expect(input).toHaveAttribute("min", "10");
    expect(input).toHaveAttribute("max", "600");
    expect(input).toHaveAttribute("step", "5");
    expect(input).toHaveAttribute("aria-label", "Custom SLA latency target in seconds");

    const suffix = input.nextElementSibling as HTMLElement | null;
    expect(suffix).not.toBeNull();
    expect(suffix?.textContent).toBe("s");
    expect(suffix).toHaveAttribute("aria-hidden", "true");
    expect(suffix?.className).toContain("pointer-events-none");
  });

  it("3. syncs custom input to initial 60s preset, hides custom badge & reset button on standard preset, and omits card when stages are empty", async () => {
    const { unmount } = renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();

    const card = await screen.findByTestId("observability-sla-budget-card");
    const input = within(card).getByTestId("obs-sla-custom-input") as HTMLInputElement;

    expect(input.value).toBe("60");
    expect(screen.getByTestId("obs-sla-target-60")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("obs-sla-custom-active-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-sla-custom-reset-btn")).not.toBeInTheDocument();

    unmount();

    mockFetchObservability.mockResolvedValueOnce(makeSummary([]));
    renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    await screen.findByText("No stages recorded.");
    expect(screen.queryByTestId("observability-sla-budget-card")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-sla-custom-input")).not.toBeInTheDocument();
  });

  it("4. entering tighter custom target (45) recomputes OVER SLA, headroom, utilization, throughput pace, top stage share, shows custom badge/reset, unpresses presets, and plays tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      const card = await screen.findByTestId("observability-sla-budget-card");
      const input = within(card).getByTestId("obs-sla-custom-input") as HTMLInputElement;

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "45" } });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(input.value).toBe("45");

      expect(screen.getByTestId("obs-sla-target-30")).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByTestId("obs-sla-target-60")).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByTestId("obs-sla-target-120")).toHaveAttribute("aria-pressed", "false");

      const badge = screen.getByTestId("obs-sla-custom-active-badge");
      expect(badge).toHaveTextContent("Custom · 45s");
      expect(screen.getByTestId("obs-sla-custom-reset-btn")).toHaveTextContent("Reset 60s");

      const statusPill = screen.getByTestId("obs-sla-status-pill");
      expect(statusPill).toHaveTextContent("OVER SLA");
      expect(statusPill).toHaveTextContent("+27.0s over");
      expect(statusPill.className).toContain("red");

      expect(screen.getByTestId("obs-sla-progressbar")).toHaveAttribute("aria-valuenow", "100");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 45s");
      expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~50 / ~100 boards/hr");
      expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~80/hr");
      expect(screen.getByTestId("obs-sla-top-stage")).toHaveTextContent(
        "validate reasoning (89% of SLA)",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("5. entering custom target (80) transitions live into amber NEAR LIMIT with 8.0s headroom, 90% progressbar, and 45/hr target pace", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "80" } });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      const statusPill = screen.getByTestId("obs-sla-status-pill");
      expect(statusPill).toHaveTextContent("NEAR LIMIT");
      expect(statusPill).toHaveTextContent("8.0s headroom");
      expect(statusPill.className).toContain("amber");

      expect(screen.getByTestId("obs-sla-progressbar")).toHaveAttribute("aria-valuenow", "90");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 80s");
      expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~45/hr");
      expect(screen.getByTestId("obs-sla-top-stage")).toHaveTextContent(
        "validate reasoning (50% of SLA)",
      );
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 80s");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("6. entering generous custom target (180) transitions live into emerald ON BUDGET with 108.0s headroom, 40% progressbar, and 20/hr target pace", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "180" } });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      const statusPill = screen.getByTestId("obs-sla-status-pill");
      expect(statusPill).toHaveTextContent("ON BUDGET");
      expect(statusPill).toHaveTextContent("108.0s headroom");
      expect(statusPill.className).toContain("emerald");

      expect(screen.getByTestId("obs-sla-progressbar")).toHaveAttribute("aria-valuenow", "40");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 180s");
      expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~50 / ~100 boards/hr");
      expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~20/hr");
      expect(screen.getByTestId("obs-sla-top-stage")).toHaveTextContent(
        "validate reasoning (22% of SLA)",
      );
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 180s");
      expect(screen.getByTestId("obs-sla-custom-reset-btn")).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("7. rounds decimal in-range custom input (89.6 -> 90s) live and normalizes display on blur without double-firing tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "89.6" } });

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(input.value).toBe("89.6");
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 90s");
      expect(screen.getByTestId("obs-sla-progressbar")).toHaveAttribute("aria-valuenow", "80");
      expect(screen.getByTestId("obs-sla-status-pill")).toHaveTextContent("ON BUDGET");
      expect(screen.getByTestId("obs-sla-status-pill")).toHaveTextContent("18.0s headroom");

      fireEvent.blur(input);
      expect(input.value).toBe("90");
      expect(soundSpy).toHaveBeenCalledTimes(1);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("8. preserves below-minimum draft (5) while typing and clamps cleanly to 10s on blur", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "5" } });

      // Draft preserved while typing; active target remains 60s
      expect(input.value).toBe("5");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 60s");
      expect(screen.queryByTestId("obs-sla-custom-active-badge")).not.toBeInTheDocument();
      expect(soundSpy).not.toHaveBeenCalled();

      // Blur clamps 5 -> 10
      fireEvent.blur(input);
      expect(input.value).toBe("10");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 10s");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 10s");
      expect(screen.getByTestId("obs-sla-status-pill")).toHaveTextContent("+62.0s over");
      expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~360/hr");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("9. preserves above-maximum draft (999) while typing and clamps cleanly to 600s on blur", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "999" } });

      expect(input.value).toBe("999");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 60s");
      expect(soundSpy).not.toHaveBeenCalled();

      fireEvent.blur(input);
      expect(input.value).toBe("600");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 600s");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 600s");
      expect(screen.getByTestId("obs-sla-progressbar")).toHaveAttribute("aria-valuenow", "12");
      expect(screen.getByTestId("obs-sla-status-pill")).toHaveTextContent("ON BUDGET");
      expect(screen.getByTestId("obs-sla-status-pill")).toHaveTextContent("528.0s headroom");
      expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~6/hr");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("10. clamps out-of-bounds drafts (5 -> 10, 999 -> 600) cleanly on Enter key press", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "5" } });
      expect(input.value).toBe("5");
      fireEvent.keyDown(input, { key: "Enter" });
      expect(input.value).toBe("10");
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 10s");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "999" } });
      expect(input.value).toBe("999");
      fireEvent.keyDown(input, { key: "Enter" });
      expect(input.value).toBe("600");
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 600s");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 600s");
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("11. reverts blank or invalid input cleanly to active slaTargetSeconds on blur without changing target or firing audio", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      // Blank from default 60s
      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "" } });
      expect(input.value).toBe("");
      fireEvent.blur(input);
      expect(input.value).toBe("60");
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 60s");
      expect(soundSpy).not.toHaveBeenCalled();

      // Set custom 90s, then clear / enter non-numeric and blur -> reverts cleanly to 90
      fireEvent.change(input, { target: { value: "90" } });
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 90s");

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "" } });
      expect(input.value).toBe("");
      fireEvent.blur(input);
      expect(input.value).toBe("90");
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 90s");
      expect(soundSpy).not.toHaveBeenCalled();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("12. discards uncommitted out-of-bounds draft on Escape key press without altering active target", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      fireEvent.change(input, { target: { value: "150" } });
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 150s");

      soundSpy.mockClear();
      fireEvent.change(input, { target: { value: "5" } });
      expect(input.value).toBe("5");
      fireEvent.keyDown(input, { key: "Escape" });

      expect(input.value).toBe("150");
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 150s");
      expect(soundSpy).not.toHaveBeenCalled();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("13. typing a standard preset value (120 or 30) into the custom input activates that preset and hides custom badge/reset", async () => {
    renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    await screen.findByTestId("observability-sla-budget-card");
    const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "75" } });
    expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 75s");

    fireEvent.change(input, { target: { value: "120" } });
    expect(screen.getByTestId("obs-sla-target-120")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("obs-sla-target-60")).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("obs-sla-custom-active-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-sla-custom-reset-btn")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "30" } });
    expect(screen.getByTestId("obs-sla-target-30")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("obs-sla-custom-active-badge")).not.toBeInTheDocument();
  });

  it("14. clicking a standard preset (obs-sla-target-*) clears any draft, syncs input value, hides custom badge/reset, and plays tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      fireEvent.change(input, { target: { value: "180" } });
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 180s");

      // Also leave an uncommitted draft before clicking preset
      fireEvent.change(input, { target: { value: "999" } });
      expect(input.value).toBe("999");

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("obs-sla-target-120"));

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(input.value).toBe("120");
      expect(screen.getByTestId("obs-sla-target-120")).toHaveAttribute("aria-pressed", "true");
      expect(screen.queryByTestId("obs-sla-custom-active-badge")).not.toBeInTheDocument();
      expect(screen.queryByTestId("obs-sla-custom-reset-btn")).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId("obs-sla-target-30"));
      expect(input.value).toBe("30");
      expect(screen.getByTestId("obs-sla-target-30")).toHaveAttribute("aria-pressed", "true");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("15. clicking obs-sla-custom-reset-btn restores default 60s preset, clears draft, syncs input, hides custom badge/reset, and plays tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

      fireEvent.change(input, { target: { value: "45" } });
      expect(screen.getByTestId("obs-sla-custom-active-badge")).toHaveTextContent("Custom · 45s");

      const resetBtn = screen.getByTestId("obs-sla-custom-reset-btn");
      expect(resetBtn).toHaveTextContent("Reset 60s");

      soundSpy.mockClear();
      fireEvent.click(resetBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(input.value).toBe("60");
      expect(screen.getByTestId("obs-sla-target-60")).toHaveAttribute("aria-pressed", "true");
      expect(screen.queryByTestId("obs-sla-custom-active-badge")).not.toBeInTheDocument();
      expect(screen.queryByTestId("obs-sla-custom-reset-btn")).not.toBeInTheDocument();
      expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("72.0s / 60s");
      expect(screen.getByTestId("obs-sla-status-pill")).toHaveTextContent("+12.0s over");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("16. Copy Brief includes the active custom SLA target seconds & recomputed SLA metrics in copied Markdown", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");
      const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;
      const copyBtn = screen.getByTestId("observability-copy-brief-btn");

      // Custom 45s -> OVER SLA
      fireEvent.change(input, { target: { value: "45" } });
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      const md45 = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md45).toContain("## SLA Budget & Throughput Forecast");
      expect(md45).toContain("| Active SLA Target | 45s Custom |");
      expect(md45).toContain("| Status | OVER SLA · +27.0s over |");
      expect(md45).toContain("| Budget Utilization | 160% (72.0s / 45s) |");
      expect(md45).toContain("| Top Budget Consumer | validate reasoning (89% of SLA) |");

      // Custom 180s -> ON BUDGET
      fireEvent.change(input, { target: { value: "180" } });
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      const md180 = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(md180).toContain("| Active SLA Target | 180s Custom |");
      expect(md180).toContain("| Status | ON BUDGET · 108.0s headroom |");
      expect(md180).toContain("| Budget Utilization | 40% (72.0s / 180s) |");
      expect(md180).toContain("| Top Budget Consumer | validate reasoning (22% of SLA) |");

      // Reset to 60s -> restores preset label
      fireEvent.click(screen.getByTestId("obs-sla-custom-reset-btn"));
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      const md60 = String(writeText.mock.calls[2]?.[0] ?? "");
      expect(md60).toContain("| Active SLA Target | 60s Standard |");
      expect(md60).toContain("| Budget Utilization | 120% (72.0s / 60s) |");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("17. applies high-contrast brushed-gold Light/Dark styling to active custom badge & input, zero .al-chip-btn, zero duplicate checkmarks", async () => {
    renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    await screen.findByTestId("observability-sla-budget-card");
    const input = screen.getByTestId("obs-sla-custom-input") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "180" } });

    const badge = screen.getByTestId("obs-sla-custom-active-badge");
    const resetBtn = screen.getByTestId("obs-sla-custom-reset-btn");

    for (const el of [badge, input]) {
      expect(el.className).toContain("border-[var(--al-gold)]");
      expect(el.className).toContain("bg-[#fef9eb]");
      expect(el.className).toContain("text-[#7c5a00]");
      expect(el.className).toContain("dark:bg-[#241d0c]");
      expect(el.className).toContain("dark:text-[#f5d57a]");
      expect(el.className).not.toContain("al-chip-btn");
    }

    expect(resetBtn.className).not.toContain("al-chip-btn");
    expect(resetBtn.className).toContain("focus-visible:ring-2");
    expect(input.className).toContain("focus-visible:ring-2");
    expect(badge.textContent).not.toContain("✓");
    expect(screen.getByTestId("obs-sla-status-pill").textContent).not.toContain("✓");
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, print:hidden, mobile-safe flex-wrap containers, and zero setState in useEffect", async () => {
    const { container } = renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    const card = await screen.findByTestId("observability-sla-budget-card");
    const customGroup = within(card).getByTestId("obs-sla-custom-group");

    // DOM editorial & mobile-safe guards
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(customGroup).toHaveClass("al-print-hide");
    expect(customGroup).toHaveClass("print:hidden");
    expect(customGroup.className).toContain("min-w-0");
    expect(customGroup.className).toContain("max-w-full");
    expect(customGroup.className).toContain("flex-wrap");
    expect(customGroup.className).not.toContain("al-glass");
    expect(customGroup.className).not.toContain("backdrop-blur");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    // Static source guards on app/observability/page.tsx
    const pageSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/observability/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toContain("al-glass");
    expect(pageSource).not.toContain("backdrop-blur");

    // Confirm zero setCustomSlaDraft / setSlaTargetSeconds inside any useEffect block
    const useEffectBlocks = pageSource.match(/useEffect\s*\([\s\S]*?\n\s*\},\s*\[[^\]]*\]\);/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toContain("setCustomSlaDraft");
      expect(block).not.toContain("setSlaTargetSeconds");
    }
  });
});
