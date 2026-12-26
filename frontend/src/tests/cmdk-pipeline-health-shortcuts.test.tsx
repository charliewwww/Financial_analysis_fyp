/**
 * 250th Historic Vitest Suite (Cycle 205 — Track 205B):
 * CommandPalette (⌘K) Bilingual Pipeline Health (/observability) &
 * Engine Recovery / Model Settings (/settings) Shortcuts.
 *
 * Covers:
 * - English & Traditional Chinese diagnostic queries for /observability and /settings
 * - Zero duplicate route rows, zero empty-query clutter, zero bogus ticker rows
 * - Enter & click navigation routing + opt-in desk audio tick + clean close
 * - Solid opaque Light & Dark surfaces + High-Contrast Brushed-Gold active pill standard
 * - Mobile 390×844 width safety, zero nested interactives, zero glass/blur,
 *   zero direct setState in useEffect, and zero private paths
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as deskAudio from "@/lib/desk-audio";
import { resetGuidedDemoWorkspace } from "@/lib/demo-workspace-seed";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  CommandPalette,
  RECENT_CMDK_STORAGE_KEY,
} from "@/components/CommandPalette";

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");

function renderPalette() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <CommandPalette />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function openPalette() {
  fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
  const dialog = screen.getByRole("dialog", { name: /command palette/i });
  const input = within(dialog).getByLabelText(/search commands and tickers/i);
  return { dialog, input };
}

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  resetGuidedDemoWorkspace();
  clearPortfolioState();
  clearPinnedTickers();
  clearAllLevelAlerts();
  clearTickerNotes();
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 40,
  });
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  resetGuidedDemoWorkspace();
  clearPortfolioState();
  clearPinnedTickers();
  clearAllLevelAlerts();
  clearTickerNotes();
  window.localStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("CommandPalette bilingual Pipeline Health & Engine Recovery shortcuts (250th suite)", () => {
  it("1. renders Pipeline Health & Telemetry (/observability) and Model & Engine Settings (/settings) once each on empty query with crisp descriptions and zero Workflows clutter", () => {
    renderPalette();
    const { dialog } = openPalette();

    expect(
      within(dialog).queryByRole("group", { name: "Workflows" }),
    ).not.toBeInTheDocument();

    const allOptions = within(dialog).getAllByRole("option");
    const hrefs = allOptions
      .map((opt) => opt.getAttribute("href"))
      .filter((href): href is string => Boolean(href));
    expect(new Set(hrefs).size).toBe(hrefs.length);

    const obsOptions = allOptions.filter(
      (opt) => opt.getAttribute("href") === "/observability",
    );
    expect(obsOptions).toHaveLength(1);
    expect(obsOptions[0]).toHaveTextContent("Pipeline Health & Telemetry");
    expect(obsOptions[0]).toHaveTextContent(
      "Judgement rate, reliability, and failed-run retry.",
    );

    const settingsOptions = allOptions.filter(
      (opt) => opt.getAttribute("href") === "/settings",
    );
    expect(settingsOptions).toHaveLength(1);
    expect(settingsOptions[0]).toHaveTextContent("Model & Engine Settings");
    expect(settingsOptions[0]).toHaveTextContent(
      "Test connection, switch provider, or configure Ollama.",
    );
  });

  it("2. matches English Pipeline Health diagnostic phrases (pipeline health, judgement rate, retry failed, reliability) to /observability as top selected option", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of [
      "pipeline health",
      "judgement rate",
      "retry failed",
      "reliability",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      expect(options[0], `expected top option for "${term}"`).toHaveAttribute(
        "href",
        "/observability",
      );
      expect(options[0]).toHaveTextContent("Pipeline Health & Telemetry");
      expect(options[0]).toHaveTextContent(
        "Judgement rate, reliability, and failed-run retry.",
      );
      expect(options[0]).toHaveAttribute("aria-selected", "true");
    }
  });

  it("3. matches British & American judgment spellings plus single-word telemetry terms (pipeline, health, retry, failed, telemetry, error) to /observability", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of [
      "pipeline",
      "health",
      "judgement",
      "judgment",
      "judgment rate",
      "retry",
      "failed",
      "telemetry",
      "error",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      expect(options[0], `expected /observability first for "${term}"`).toHaveAttribute(
        "href",
        "/observability",
      );
      expect(options[0]).toHaveTextContent("Pipeline Health & Telemetry");
      expect(options[0]).toHaveAttribute("aria-selected", "true");
    }
  });

  it("4. matches Traditional Chinese Pipeline Health queries (管線, 健康, 管線健康, 可靠, 重試, 錯誤, 監控) to /observability cleanly", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of ["管線", "健康", "管線健康", "可靠", "重試", "錯誤", "監控"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      expect(options, `expected /observability match for "${term}"`).toHaveLength(1);
      expect(options[0]).toHaveAttribute("href", "/observability");
      expect(options[0]).toHaveTextContent("Pipeline Health & Telemetry");
      expect(options[0]).toHaveTextContent(
        "Judgement rate, reliability, and failed-run retry.",
      );
      expect(options[0]).toHaveAttribute("aria-selected", "true");
    }
  });

  it("5. matches English Engine Recovery & Provider queries (engine offline, test connection, openrouter, api key, provider) to Model & Engine Settings (/settings)", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of [
      "engine offline",
      "test connection",
      "openrouter",
      "api key",
      "provider",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      expect(options[0], `expected /settings first for "${term}"`).toHaveAttribute(
        "href",
        "/settings",
      );
      expect(options[0]).toHaveTextContent("Model & Engine Settings");
      expect(options[0]).toHaveTextContent(
        "Test connection, switch provider, or configure Ollama.",
      );
      expect(options[0]).toHaveAttribute("aria-selected", "true");
    }
  });

  it("6. matches single-word engine, offline, and ollama queries cleanly to a single /settings option", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of ["engine", "offline", "ollama"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      expect(options[0], `expected /settings first for "${term}"`).toHaveAttribute(
        "href",
        "/settings",
      );
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(
        options.filter((opt) => opt.getAttribute("href") === "/settings"),
      ).toHaveLength(1);
    }
  });

  it("7. matches Traditional Chinese Engine & Settings queries (離線, 連線, 引擎, 設定, 模型, 引擎離線, 測試連線) to /settings cleanly", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of ["離線", "連線", "引擎", "設定", "模型", "引擎離線", "測試連線"]) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      expect(options[0], `expected /settings first for "${term}"`).toHaveAttribute(
        "href",
        "/settings",
      );
      expect(options[0]).toHaveAttribute("aria-selected", "true");
      expect(
        options.filter((opt) => opt.getAttribute("href") === "/settings"),
      ).toHaveLength(1);
    }
  });

  it("8. guarantees zero duplicate /observability or /settings route rows across empty, English, and Traditional Chinese diagnostic queries", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    const queries = [
      "",
      "pipeline health",
      "judgement rate",
      "retry failed",
      "reliability",
      "telemetry",
      "管線",
      "管線健康",
      "重試",
      "engine offline",
      "test connection",
      "ollama",
      "provider",
      "Model Settings",
      "離線",
      "連線",
      "設定",
      "模型",
    ];

    for (const term of queries) {
      fireEvent.change(input, { target: { value: term } });
      const options = within(dialog).getAllByRole("option");
      const hrefs = options
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));

      expect(
        hrefs.filter((href) => href === "/observability").length,
        `duplicate /observability for "${term}"`,
      ).toBeLessThanOrEqual(1);
      expect(
        hrefs.filter((href) => href === "/settings").length,
        `duplicate /settings for "${term}"`,
      ).toBeLessThanOrEqual(1);
      expect(new Set(hrefs).size, `duplicate route for "${term}"`).toBe(
        hrefs.length,
      );
    }
  });

  it("9. suppresses bogus Analyze ticker rows on multi-word diagnostic queries", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of [
      "engine offline",
      "retry failed",
      "judgement rate",
      "pipeline health",
      "test connection",
      "api key",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      expect(
        within(dialog).queryByText(/Analyze .* on Decision Desk/i),
        `unexpected bogus ticker row for "${term}"`,
      ).not.toBeInTheDocument();
      expect(
        within(dialog).queryByText(/Compare .* vs /i),
        `unexpected bogus compare row for "${term}"`,
      ).not.toBeInTheDocument();
    }
  });

  it("10. suppresses bogus Analyze ticker rows on short single-word diagnostic keywords in both lowercase and uppercase", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of [
      "retry",
      "RETRY",
      "failed",
      "FAILED",
      "error",
      "ERROR",
      "health",
      "HEALTH",
      "engine",
      "ENGINE",
      "ollama",
      "OLLAMA",
    ]) {
      fireEvent.change(input, { target: { value: term } });
      expect(
        within(dialog).queryByText(
          new RegExp(`Analyze ${term.toUpperCase()}`, "i"),
        ),
        `unexpected bogus Analyze row for "${term}"`,
      ).not.toBeInTheDocument();
    }
  });

  it("11. routes to /observability on click with playDeskSound('tick'), closes palette, and leaves Recent history untouched", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPalette();
    const { dialog, input } = openPalette();

    fireEvent.change(input, { target: { value: "pipeline health" } });
    const obsLink = within(dialog).getByRole("option", {
      name: /Pipeline Health & Telemetry/i,
    });
    expect(obsLink).toHaveAttribute("href", "/observability");

    soundSpy.mockClear();
    fireEvent.click(obsLink);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
    expect(window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY)).toBeNull();
  });

  it("12. routes to /settings on click with playDeskSound('tick'), closes palette, and leaves Recent history untouched", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPalette();
    const { dialog, input } = openPalette();

    fireEvent.change(input, { target: { value: "engine offline" } });
    const settingsLink = within(dialog).getByRole("option", {
      name: /Model & Engine Settings/i,
    });
    expect(settingsLink).toHaveAttribute("href", "/settings");

    soundSpy.mockClear();
    fireEvent.click(settingsLink);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
    expect(window.localStorage.getItem(RECENT_CMDK_STORAGE_KEY)).toBeNull();
  });

  it("13. supports Enter keyboard activation on 'retry failed' (/observability) and 'engine offline' (/settings) with tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPalette();

    // 1. "retry failed" -> /observability
    let { dialog, input } = openPalette();
    fireEvent.change(input, { target: { value: "retry failed" } });
    const retryOpt = within(dialog).getAllByRole("option")[0];
    expect(retryOpt).toHaveAttribute("href", "/observability");
    expect(retryOpt).toHaveAttribute("aria-selected", "true");

    soundSpy.mockClear();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();

    // 2. "engine offline" -> /settings
    ({ dialog, input } = openPalette());
    fireEvent.change(input, { target: { value: "engine offline" } });
    const offlineOpt = within(dialog).getAllByRole("option")[0];
    expect(offlineOpt).toHaveAttribute("href", "/settings");
    expect(offlineOpt).toHaveAttribute("aria-selected", "true");

    soundSpy.mockClear();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
  });

  it("14. supports Enter keyboard activation on Traditional Chinese '管線健康' (/observability) and '離線' (/settings) with tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPalette();

    // 1. "管線健康" -> /observability
    let { dialog, input } = openPalette();
    fireEvent.change(input, { target: { value: "管線健康" } });
    const zhObsOpt = within(dialog).getAllByRole("option")[0];
    expect(zhObsOpt).toHaveAttribute("href", "/observability");
    expect(zhObsOpt).toHaveAttribute("aria-selected", "true");

    soundSpy.mockClear();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();

    // 2. "離線" -> /settings
    ({ dialog, input } = openPalette());
    fireEvent.change(input, { target: { value: "離線" } });
    const zhSettingsOpt = within(dialog).getAllByRole("option")[0];
    expect(zhSettingsOpt).toHaveAttribute("href", "/settings");
    expect(zhSettingsOpt).toHaveAttribute("aria-selected", "true");

    soundSpy.mockClear();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
  });

  it("15. renders solid opaque Light & Dark dialog surfaces (bg-white, dark:bg-[#161e2e], isolation: isolate) with crisp zero-blur scrim", () => {
    renderPalette();
    const { dialog } = openPalette();
    const backdrop = screen.getByTestId("cmdk-backdrop");

    expect(backdrop).toHaveClass("bg-black/45", "dark:bg-black/65");
    expect(backdrop.className).not.toContain(FORBIDDEN_BLUR_TOKEN);
    expect(backdrop.className).not.toContain(FORBIDDEN_GLASS_TOKEN);

    expect(dialog).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-slate-200",
      "dark:border-slate-700",
    );
    expect(dialog.style.opacity).toBe("1");
    expect(dialog.style.isolation).toBe("isolate");
  });

  it("16. applies High-Contrast Solid Brushed-Gold Active styling to selected diagnostic options and shifts highlight cleanly on ArrowDown", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    // Single diagnostic match is selected with solid brushed-gold classes
    fireEvent.change(input, { target: { value: "pipeline health" } });
    const obsRow = within(dialog).getAllByRole("option")[0];
    expect(obsRow).toHaveAttribute("aria-selected", "true");
    expect(obsRow).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    // Multi-match query ("provider" -> /settings then /spend): ArrowDown moves brushed-gold highlight from row 0 to row 1
    fireEvent.change(input, { target: { value: "provider" } });
    const rows = within(dialog).getAllByRole("option");
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0]).toHaveAttribute("href", "/settings");
    expect(rows[0]).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(rows[1]).not.toHaveClass("bg-[#fef9eb]");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(rows[0]).toHaveAttribute("aria-selected", "false");
    expect(rows[0]).not.toHaveClass("bg-[#fef9eb]");
    expect(rows[1]).toHaveAttribute("aria-selected", "true");
    expect(rows[1]).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
  });

  it("17. enforces mobile 390×844 width safety (max-w-[calc(100vw-1.5rem)], min-w-0, overflow-hidden, truncate copy)", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    expect(dialog).toHaveClass(
      "w-full",
      "min-w-0",
      "max-w-[calc(100vw-1.5rem)]",
      "overflow-hidden",
    );
    expect(input).toHaveClass("min-w-0", "w-full", "flex-1");

    for (const term of ["pipeline health", "engine offline"]) {
      fireEvent.change(input, { target: { value: term } });
      const row = within(dialog).getAllByRole("option")[0];
      expect(row).toHaveClass("w-full", "min-w-0");
      const subtitle = row.querySelector("p");
      expect(subtitle).not.toBeNull();
      expect(subtitle).toHaveClass("truncate");
    }
  });

  it("18. contains zero nested interactive controls and zero duplicate checkmarks across diagnostic result states", () => {
    renderPalette();
    const { dialog, input } = openPalette();

    for (const term of ["", "pipeline health", "engine offline", "管線健康", "離線"]) {
      fireEvent.change(input, { target: { value: term } });
      const interactives = Array.from(
        dialog.querySelectorAll("a, button, input"),
      );
      for (const el of interactives) {
        expect(
          el.querySelector("a, button, input"),
          `nested interactive found inside ${el.tagName} for "${term}"`,
        ).toBeNull();
        expect(el.textContent ?? "").not.toContain("✓");
      }
    }
  });

  it("19. enforces zero forbidden glass or blur tokens across both the live portal DOM and CommandPalette.tsx source", () => {
    renderPalette();
    const { input } = openPalette();

    for (const term of ["", "pipeline health", "engine offline"]) {
      fireEvent.change(input, { target: { value: term } });
      const backdrop = screen.getByTestId("cmdk-backdrop");
      const allNodes = [backdrop, ...Array.from(backdrop.querySelectorAll("*"))];
      for (const node of allNodes) {
        const cls = node.getAttribute("class") ?? "";
        expect(cls).not.toContain(FORBIDDEN_GLASS_TOKEN);
        expect(cls).not.toContain(FORBIDDEN_BLUR_TOKEN);
      }
    }

    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/CommandPalette.tsx",
    );
    const source = readFileSync(sourcePath, "utf8");
    expect(source).not.toContain(FORBIDDEN_GLASS_TOKEN);
    expect(source).not.toContain(FORBIDDEN_BLUR_TOKEN);
  });

  it("20. audits CommandPalette.tsx source for zero direct setState inside useEffect bodies and zero private personal paths", () => {
    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/CommandPalette.tsx",
    );
    const source = readFileSync(sourcePath, "utf8");

    // Extract every React.useEffect block and ensure zero direct React state setter calls
    const effectMatches = source.matchAll(
      /useEffect\(\(\)\s*=>\s*\{([\s\S]*?)\},\s*\[/g,
    );
    const effects = Array.from(effectMatches);
    expect(effects.length).toBeGreaterThan(0);

    for (const match of effects) {
      const body = match[1] ?? "";
      expect(body).not.toMatch(
        /\b(setOpen|setQuery|setActiveIndex|setRecentItems|setSignalSnapshots)\s*\(/,
      );
    }

    // Zero hardcoded personal filesystem paths
    expect(source).not.toMatch(/[A-Za-z]:\\Users\\|\/Users\/|\/home\//);
  });
});
