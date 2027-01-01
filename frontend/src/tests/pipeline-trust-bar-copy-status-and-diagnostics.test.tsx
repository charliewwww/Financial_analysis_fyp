/**
 * Cycle 242 — Track 242C (356th Vitest Suite, EXACTLY 20 tests):
 * `<PipelineTrustBar />` 1-Click `Copy Status` Reliability Proof Export,
 * `buildPipelineTrustMarkdown` Pure Formatter, Enhanced Failure Diagnostics
 * Summary, and Full 13-Layer CI Fortress Verification.
 *
 * - Block 1 (5 tests): Pure `buildPipelineTrustMarkdown` formatter across healthy US,
 *   offline HKEX + failure buckets, global scope + zero-failure omission, partial/null
 *   inputs, and privacy/immutability guarantees.
 * - Block 2 (7 tests): Rendered `pipeline-trust-copy-btn` visibility, compact/loading
 *   suppression, clipboard Markdown payload + tick audio + 2s solid emerald `Copied`
 *   timer/reset/unmount cleanup, rejection/false safety, HKEX offline copy, and
 *   copy-while-health-checking resilience.
 * - Block 3 (3 tests): Expanded Failure Details concise 1-line primary-cause summary,
 *   conditional `/settings` recovery link, and inline `Copy Diagnostics` trigger
 *   (including in compact mode).
 * - Block 4 (5 tests): Static & rendered DOM 13-Layer CI Fortress audits, zero nested
 *   interactives, zero duplicate checkmarks, mobile 390x844 wrap/overflow safety,
 *   and zero private paths/handles.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PipelineTrustBar,
  buildPipelineTrustMarkdown,
  type PipelineTrustBarProps,
} from "@/components/PipelineTrustBar";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
} from "@/types/api";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/tear-sheet")>("@/lib/tear-sheet");
  return {
    ...actual,
    copyTextToClipboard: vi.fn(),
  };
});

// ── 13-Layer CI Fortress Regexes ─────────────────────────────────────────────

const COMPONENT_PATH = path.resolve(
  __dirname,
  "../components/PipelineTrustBar.tsx",
);
const SELF_TEST_PATH = path.resolve(
  __dirname,
  "./pipeline-trust-bar-copy-status-and-diagnostics.test.tsx",
);

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const DARK_950_ALPHA_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const LAYER_13A_RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function makeTrustSummary(
  overrides: Partial<PipelineTrustSummary> = {},
): PipelineTrustSummary {
  return {
    judgement_rate_pct: 95,
    judged_runs: 19,
    completed_runs: 20,
    directional_rate_pct: 80,
    directional_cards: 16,
    total_cards: 20,
    reliability_pct: 100,
    terminal_runs: 20,
    failed_runs: 0,
    active_runs: 0,
    accuracy_pct: 75.5,
    accuracy_correct: 9,
    accuracy_scored: 12,
    accuracy_pending: 4,
    avg_excess_return_pct: 2.4,
    top_failures: [],
    recent_failed_run_ids: [],
    recent_failed_tickers: [],
    last_failure_at: null,
    provider_name: "ollama",
    provider_model: "qwen3.5:9b",
    ...overrides,
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 42,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function renderTrustBar(props: PipelineTrustBarProps = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <PipelineTrustBar {...props} />
    </QueryClientProvider>,
  );
  return { ...utils, queryClient };
}

function countVisibleWords(el: HTMLElement): number {
  return (el.textContent ?? "")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const html = root.innerHTML;
  expect(html).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  expect(html).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  expect(html).not.toMatch(COLOR_MIX_RE);
  expect(html).not.toMatch(AL_GLASS_RE);
  expect(html).not.toMatch(BACKDROP_BLUR_RE);
  expect(html).not.toMatch(BACKDROP_FILTER_RE);

  let hasSolidLight = false;
  let hasSolidDark = false;

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    if (/\bbg-white\b/.test(cls)) hasSolidLight = true;
    if (/(?:^|\s)dark:bg-\[#(?:161e2e|0f172a|0d241b|2a1219)\](?=\s|$)/.test(cls)) {
      hasSolidDark = true;
    }

    for (const value of [cls, styleAttr]) {
      expect(value).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(value).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(value).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(value).not.toMatch(COLOR_MIX_RE);
      expect(value).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(DARK_950_ALPHA_RE);
    expect(cls).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);

    for (const match of ` ${cls} `.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      throw new Error(
        `Unexpected /NN alpha token "${match[1]}" on <${el.tagName.toLowerCase()}>`,
      );
    }
  }

  expect(hasSolidLight).toBe(true);
  expect(hasSolidDark).toBe(true);
}

// ── Block 1: Pure `buildPipelineTrustMarkdown` Formatter (5 tests) ───────────

describe("Cycle 242C — Block 1: buildPipelineTrustMarkdown pure formatter", () => {
  it("1. formats healthy US ready snapshot with Judgement Rate, Directional Accuracy + alpha, Reliability, Live Engine, and zero failure section", () => {
    const md = buildPipelineTrustMarkdown({
      trust: makeTrustSummary(),
      health: makeHealth(),
      market: "us",
    });

    expect(md).toContain("## MarketPulse Pipeline Status (US)");
    expect(md).toContain("- **Market Scope:** US");
    expect(md).toContain("- **Judgement Rate:** 95% (19/20 runs)");
    expect(md).toContain(
      "- **Directional Accuracy:** 75.5% (9/12 5d calls · +2.4% α)",
    );
    expect(md).toContain("- **Pipeline Reliability:** 100% (20/20 clean)");
    expect(md).toContain(
      "- **Live Engine:** Ready · Ollama · qwen3.5:9b · 42ms",
    );
    expect(md).not.toContain("Top Failure Breakdown");
    expect(md).not.toContain("Affected Tickers");
  });

  it("2. formats offline HKEX snapshot with offline hint, Top Failure Breakdown bullets, and deduplicated HKEX/US affected tickers", () => {
    const md = buildPipelineTrustMarkdown({
      market: "hk",
      trust: makeTrustSummary({
        judgement_rate_pct: 80,
        judged_runs: 12,
        completed_runs: 15,
        accuracy_pct: 66.7,
        accuracy_correct: 6,
        accuracy_scored: 9,
        avg_excess_return_pct: -0.8,
        reliability_pct: 75,
        terminal_runs: 20,
        failed_runs: 5,
        recent_failed_tickers: ["0700.HK", "9988.HK", "0700.HK", "  "],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 3,
            hint: "Start Ollama or switch provider in Settings.",
          },
          {
            category: "timeout",
            label: "Request timeout",
            count: 2,
            hint: "Choose a faster model.",
          },
        ],
      }),
      health: makeHealth({
        ok: false,
        provider: "ollama",
        model: "qwen3.5:9b",
        latency_ms: 120.4,
        hint: "Start Ollama or switch provider in Settings.",
      }),
    });

    expect(md).toContain("## MarketPulse Pipeline Status (HKEX)");
    expect(md).toContain("- **Market Scope:** HKEX");
    expect(md).toContain("- **Judgement Rate:** 80% (12/15 runs)");
    expect(md).toContain(
      "- **Directional Accuracy:** 66.7% (6/9 5d calls · -0.8% α)",
    );
    expect(md).toContain(
      "- **Pipeline Reliability:** 75% (15/20 completed · 5 failed)",
    );
    expect(md).toContain(
      "- **Live Engine:** Offline · Ollama · qwen3.5:9b · 120ms — Start Ollama or switch provider in Settings.",
    );
    expect(md).toContain("### Top Failure Breakdown");
    expect(md).toContain(
      "- **Engine offline** (3) — Start Ollama or switch provider in Settings.",
    );
    expect(md).toContain(
      "- **Request timeout** (2) — Choose a faster model.",
    );
    expect(md).toContain("- **Affected Tickers:** 0700.HK, 9988.HK");
  });

  it("3. formats global US & HKEX scope, neutral 0.0% alpha, and omits failure breakdown cleanly when failed_runs is 0", () => {
    const md = buildPipelineTrustMarkdown({
      market: null,
      trust: makeTrustSummary({
        avg_excess_return_pct: -0,
        failed_runs: 0,
        top_failures: [
          {
            category: "timeout",
            label: "Stale error",
            count: 1,
            hint: "Should not render when failed_runs === 0.",
          },
        ],
        recent_failed_tickers: ["NVDA"],
      }),
      health: makeHealth({
        ok: true,
        provider: "openrouter",
        model: "google/gemini-2.5-flash",
        latency_ms: 148,
        hint: "Ignored hint while healthy",
      }),
    });

    expect(md).toContain("## MarketPulse Pipeline Status (US & HKEX)");
    expect(md).toContain("- **Market Scope:** US & HKEX");
    expect(md).toContain("(9/12 5d calls · 0.0% α)");
    expect(md).toContain(
      "- **Live Engine:** Ready · OpenRouter · google/gemini-2.5-flash · 148ms",
    );
    expect(md).not.toContain("Ignored hint while healthy");
    expect(md).not.toContain("Top Failure Breakdown");
    expect(md).not.toContain("Stale error");
  });

  it("4. handles partial, pending, null, non-finite, and multiline inputs cleanly without crashing", () => {
    const pendingMd = buildPipelineTrustMarkdown({
      trust: makeTrustSummary({
        judgement_rate_pct: null,
        judged_runs: 0,
        completed_runs: 0,
        accuracy_pct: Number.NaN,
        accuracy_correct: 0,
        accuracy_scored: 0,
        accuracy_pending: 5,
        avg_excess_return_pct: null,
        reliability_pct: null,
        terminal_runs: 0,
        failed_runs: 0,
        provider_name: "deepseek",
        provider_model: "deepseek-chat\n  v3",
      }),
      health: null,
    });

    expect(pendingMd).toContain("- **Judgement Rate:** — (No runs yet)");
    expect(pendingMd).toContain("- **Directional Accuracy:** — (5 pending)");
    expect(pendingMd).toContain("- **Pipeline Reliability:** — (No runs yet)");
    expect(pendingMd).toContain(
      "- **Live Engine:** Unchecked · DeepSeek · deepseek-chat v3",
    );

    const healthOnlyMd = buildPipelineTrustMarkdown({
      trust: null,
      health: makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b", latency_ms: 19 }),
      market: "us",
    });
    expect(healthOnlyMd).toContain("- **Judgement Rate:** —");
    expect(healthOnlyMd).toContain("- **Directional Accuracy:** —");
    expect(healthOnlyMd).toContain("- **Pipeline Reliability:** —");
    expect(healthOnlyMd).toContain(
      "- **Live Engine:** Ready · Ollama · qwen3.5:9b · 19ms",
    );

    const emptyMd = buildPipelineTrustMarkdown();
    expect(emptyMd).toContain("## MarketPulse Pipeline Status (US & HKEX)");
    expect(emptyMd).toContain("- **Live Engine:** Unchecked");
  });

  it("5. preserves input immutability and emits strictly privacy-safe copy without secrets or host paths", () => {
    const frozenTrust = Object.freeze(
      makeTrustSummary({
        top_failures: Object.freeze([
          Object.freeze({
            category: "auth",
            label: "API key invalid",
            count: 2,
            hint: "Verify provider key in Settings.",
          }),
        ]) as PipelineTrustSummary["top_failures"],
        recent_failed_tickers: Object.freeze(["NVDA", "0700.HK"]) as string[],
        failed_runs: 2,
      }),
    );
    const frozenHealth = Object.freeze(makeHealth({ ok: false, hint: "Check Settings." }));

    const md = buildPipelineTrustMarkdown({
      trust: frozenTrust,
      health: frozenHealth,
      market: "us",
    });

    expect(md).toContain("API key invalid");
    expect(md).not.toMatch(/sk-[a-z0-9]|bearer\s+/i);
    expect(md).not.toContain(FORBIDDEN_WIN_PATH);
    expect(md).not.toContain(FORBIDDEN_MAC_PATH);
    expect(md).not.toContain(FORBIDDEN_HOME_PATH);
    expect(md.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
  });
});

// ── Block 2: Rendered `Copy Status` Button UX & Lifecycle (7 tests) ──────────

describe("Cycle 242C — Block 2: Rendered pipeline-trust-copy-btn UX & lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
      retried_count: 2,
      skipped_count: 0,
      runs: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("6. mounts Copy Status pill in right-aligned utility strip with solid editorial classes, print:hidden, and < 45 total words", async () => {
    renderTrustBar({ market: "us" });

    const bar = await screen.findByTestId("pipeline-trust-bar");
    const copyBtn = await screen.findByTestId("pipeline-trust-copy-btn");
    const telemetryLink = screen.getByTestId("pipeline-trust-telemetry-link");

    expect(copyBtn.parentElement).toBe(telemetryLink.parentElement);
    expect(copyBtn).toHaveAttribute("type", "button");
    expect(copyBtn).toHaveTextContent("Copy Status");
    expect(copyBtn).toHaveAttribute("aria-label", "Copy pipeline status summary");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    for (const token of [
      "al-print-hide",
      "print:hidden",
      "shrink-0",
      "whitespace-nowrap",
      "hover:border-[var(--al-gold)]",
      "hover:bg-[#fef9eb]",
      "hover:text-[#7c5a00]",
      "dark:hover:bg-[#241d0c]",
      "dark:hover:text-[#f5d57a]",
    ]) {
      expect(copyBtn.className).toContain(token);
    }

    expect(countVisibleWords(bar)).toBeLessThan(45);
  });

  it("7. suppresses pipeline-trust-copy-btn in compact mode, while loading trust summary, and when showTelemetryLink is false", async () => {
    // Loading state -> trust bar returns null, no button rendered
    const pendingTrust = createDeferred<PipelineTrustSummary>();
    vi.mocked(api.fetchPipelineTrust).mockReturnValueOnce(pendingTrust.promise);
    const loadingView = renderTrustBar();
    expect(screen.queryByTestId("pipeline-trust-bar")).toBeNull();
    expect(screen.queryByTestId("pipeline-trust-copy-btn")).toBeNull();
    loadingView.unmount();

    // Compact mode (even with showTelemetryLink=true) -> omitted
    const compactView = renderTrustBar({ compact: true, showTelemetryLink: true });
    await screen.findByTestId("pipeline-trust-bar");
    expect(screen.queryByTestId("pipeline-trust-copy-btn")).toBeNull();
    compactView.unmount();

    // Explicit showTelemetryLink=false -> omitted to keep right strip empty
    renderTrustBar({ showTelemetryLink: false });
    await screen.findByTestId("pipeline-trust-bar");
    expect(screen.queryByTestId("pipeline-trust-copy-btn")).toBeNull();
  });

  it("8. copies formatted US reliability Markdown on click, plays tick cue, and displays solid emerald single-SVG Copied confirmation", async () => {
    renderTrustBar({ market: "us" });

    const copyBtn = await screen.findByTestId("pipeline-trust-copy-btn");
    await screen.findByTestId("pipeline-engine-status");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const copiedText = vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "";
    expect(copiedText).toContain("## MarketPulse Pipeline Status (US)");
    expect(copiedText).toContain("- **Judgement Rate:** 95% (19/20 runs)");
    expect(copiedText).toContain(
      "- **Directional Accuracy:** 75.5% (9/12 5d calls · +2.4% α)",
    );
    expect(copiedText).toContain("- **Pipeline Reliability:** 100% (20/20 clean)");
    expect(copiedText).toContain(
      "- **Live Engine:** Ready · Ollama · qwen3.5:9b · 42ms",
    );

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveAttribute("aria-label", "Pipeline status copied");
    expect(copyBtn.textContent).not.toContain("\u2713");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("dark:border-emerald-800");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
  });

  it("9. reverts Copied to Copy Status after 2000ms, resets timer on rapid re-click, and cleans up timer on unmount", async () => {
    const view = renderTrustBar({ market: "us" });
    const copyBtn = await screen.findByTestId("pipeline-trust-copy-btn");
    await screen.findByTestId("pipeline-engine-status");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Advance 1500ms -> still Copied, then click again to reset 2000ms timer
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(copyBtn).toHaveTextContent("Copy Status");

    // Trigger copy again, then unmount before 2000ms -> clearTimeout called cleanly
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");

    clearSpy.mockClear();
    view.unmount();
    expect(clearSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(3000);
      });
    }).not.toThrow();
    clearSpy.mockRestore();
  });

  it("10. handles clipboard false return, clipboard rejection, and post-unmount resolution safely without crashes or false Copied state", async () => {
    vi.mocked(tearSheet.copyTextToClipboard)
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard permission denied"));

    const view = renderTrustBar();
    const copyBtn = await screen.findByTestId("pipeline-trust-copy-btn");

    // Returns false -> stays Copy Status, no tick audio
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Status");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    // Rejects -> caught safely, stays Copy Status
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Status");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
    view.unmount();

    // Unmount while clipboard promise is still pending -> zero console errors
    const pendingCopy = createDeferred<boolean>();
    vi.mocked(tearSheet.copyTextToClipboard).mockReturnValueOnce(
      pendingCopy.promise,
    );
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const unmountView = renderTrustBar();
      const btn = await screen.findByTestId("pipeline-trust-copy-btn");
      fireEvent.click(btn);
      unmountView.unmount();
      await act(async () => {
        pendingCopy.resolve(true);
        await pendingCopy.promise;
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("11. exports HKEX offline engine status and failure breakdown cleanly on 1-click Copy Status", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        provider: "ollama",
        model: "qwen3.5:9b",
        latency_ms: 88,
        hint: "Start Ollama or switch provider.",
      }),
    );
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        reliability_pct: 70,
        completed_runs: 14,
        terminal_runs: 20,
        failed_runs: 6,
        recent_failed_tickers: ["0700.HK", "9988.HK"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 4,
            hint: "Start Ollama or switch provider.",
          },
          {
            category: "timeout",
            label: "Request timeout",
            count: 2,
            hint: "Use a faster model.",
          },
        ],
      }),
    );

    renderTrustBar({ market: "hk" });
    await screen.findByTestId("pipeline-engine-status");

    await act(async () => {
      fireEvent.click(screen.getByTestId("pipeline-trust-copy-btn"));
      await Promise.resolve();
    });

    const md = vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "";
    expect(md).toContain("## MarketPulse Pipeline Status (HKEX)");
    expect(md).toContain(
      "- **Live Engine:** Offline · Ollama · qwen3.5:9b · 88ms — Start Ollama or switch provider.",
    );
    expect(md).toContain("### Top Failure Breakdown");
    expect(md).toContain("- **Engine offline** (4) — Start Ollama or switch provider.");
    expect(md).toContain("- **Request timeout** (2) — Use a faster model.");
    expect(md).toContain("- **Affected Tickers:** 0700.HK, 9988.HK");
  });

  it("12. allows Copy Status while live engine probe is still checking (health=null) with clean Unchecked engine line", async () => {
    const pendingHealth = createDeferred<PipelineHealthResponse>();
    vi.mocked(api.fetchPipelineHealth).mockReturnValue(pendingHealth.promise);

    renderTrustBar({ market: "us" });
    await screen.findByTestId("pipeline-engine-checking");

    const copyBtn = screen.getByTestId("pipeline-trust-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    const md = vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "";
    expect(md).toContain("- **Live Engine:** Unchecked · Ollama · qwen3.5:9b");
    expect(copyBtn).toHaveTextContent("Copied");

    await act(async () => {
      pendingHealth.resolve(makeHealth());
      await pendingHealth.promise;
    });
  });
});

// ── Block 3: Expanded Failure Details Diagnostics & Action Links (3 tests) ───

describe("Cycle 242C — Block 3: Expanded Failure Details diagnostics summary & recovery actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        provider: "ollama",
        model: "qwen3.5:9b",
        latency_ms: 95,
        hint: "Start Ollama or switch provider.",
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("13. displays concise 1-line Primary cause summary with failure share %, bucket rows, and deduplicated affected tickers when expanded", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        reliability_pct: 70,
        completed_runs: 14,
        terminal_runs: 20,
        failed_runs: 6,
        recent_failed_tickers: ["NVDA", "0700.HK", "NVDA"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 4,
            hint: "Start Ollama or switch provider.",
          },
          {
            category: "timeout",
            label: "Request timeout",
            count: 2,
            hint: "Choose a faster model.",
          },
        ],
      }),
    );

    renderTrustBar();

    fireEvent.click(
      await screen.findByTestId("pipeline-trust-error-breakdown-toggle"),
    );

    const panel = screen.getByTestId("pipeline-trust-error-breakdown-list");
    const summary = within(panel).getByTestId("pipeline-trust-breakdown-summary");
    expect(summary).toHaveTextContent(
      "Primary cause: Engine offline (4/6 failed · 67%)",
    );
    expect(summary.className).toContain("tabular-nums");
    expect(countVisibleWords(summary)).toBeLessThanOrEqual(10);

    expect(
      within(panel).getByTestId("pipeline-trust-failed-tickers"),
    ).toHaveTextContent("Affected: NVDA, 0700.HK");
  });

  it("14. shows actionable /settings recovery link alongside Copy Diagnostics and Telemetry →, and omits /settings for generic errors", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({
        failed_runs: 3,
        recent_failed_tickers: ["0700.HK"],
        top_failures: [
          {
            category: "auth",
            label: "Invalid API key",
            count: 3,
            hint: "Update key in Settings.",
          },
        ],
      }),
    );

    const actionableView = renderTrustBar();
    fireEvent.click(
      await screen.findByTestId("pipeline-trust-error-breakdown-toggle"),
    );
    const panelA = screen.getByTestId("pipeline-trust-error-breakdown-list");
    expect(
      within(panelA).getByTestId("pipeline-trust-breakdown-settings-link"),
    ).toHaveAttribute("href", "/settings");
    expect(
      within(panelA).getByTestId("pipeline-trust-breakdown-copy-btn"),
    ).toHaveTextContent("Copy Diagnostics");
    expect(
      within(panelA).getByTestId("pipeline-trust-breakdown-telemetry-link"),
    ).toHaveAttribute("href", "/observability");
    actionableView.unmount();

    // Generic error -> no Settings link, keeps Copy Diagnostics & Telemetry →
    vi.mocked(api.fetchPipelineTrust).mockResolvedValueOnce(
      makeTrustSummary({
        failed_runs: 2,
        recent_failed_tickers: ["MSFT"],
        top_failures: [
          {
            category: "parse_error",
            label: "Schema mismatch",
            count: 2,
            hint: "Inspect payload in Telemetry.",
          },
        ],
      }),
    );

    renderTrustBar();
    fireEvent.click(
      await screen.findByTestId("pipeline-trust-error-breakdown-toggle"),
    );
    const panelB = screen.getByTestId("pipeline-trust-error-breakdown-list");
    expect(
      within(panelB).queryByTestId("pipeline-trust-breakdown-settings-link"),
    ).toBeNull();
    expect(
      within(panelB).getByTestId("pipeline-trust-breakdown-copy-btn"),
    ).toBeInTheDocument();
    expect(
      within(panelB).getByTestId("pipeline-trust-breakdown-telemetry-link"),
    ).toHaveAttribute("href", "/observability");
  });

  it("15. copies full failure diagnostics from expanded drawer button (including in compact mode) with single-SVG Copied feedback", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 3,
        completed_runs: 17,
        terminal_runs: 20,
        reliability_pct: 85,
        recent_failed_tickers: ["NVDA", "0700.HK"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 3,
            hint: "Start Ollama or switch provider.",
          },
        ],
      }),
    );

    renderTrustBar({ compact: true, market: "hk" });
    await screen.findByTestId("pipeline-trust-bar");
    expect(screen.queryByTestId("pipeline-trust-copy-btn")).toBeNull();

    fireEvent.click(
      screen.getByTestId("pipeline-trust-error-breakdown-toggle"),
    );

    const diagCopyBtn = screen.getByTestId("pipeline-trust-breakdown-copy-btn");
    expect(diagCopyBtn).toHaveTextContent("Copy Diagnostics");

    await act(async () => {
      fireEvent.click(diagCopyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const md = vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "";
    expect(md).toContain("## MarketPulse Pipeline Status (HKEX)");
    expect(md).toContain("### Top Failure Breakdown");
    expect(md).toContain("- **Engine offline** (3) — Start Ollama or switch provider.");
    expect(md).toContain("- **Affected Tickers:** NVDA, 0700.HK");

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(diagCopyBtn).toHaveTextContent("Copied");
    expect(diagCopyBtn.textContent).not.toContain("\u2713");
    expect(diagCopyBtn.querySelectorAll("svg")).toHaveLength(1);
  });
});

// ── Block 4: 13-Layer CI Fortress, Mobile & Privacy Audits (5 tests) ─────────

describe("Cycle 242C — Block 4: 13-Layer CI Fortress, mobile overflow & privacy audits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValue(
      new Error("503 Engine offline"),
    );
  });

  afterEach(() => {
    cleanup();
  });

  it("16. enforces Layers 1–12 statically on PipelineTrustBar.tsx (0 glass, 0 blur, 0 color-mix, 0 non-scrim /NN alpha tokens)", () => {
    const raw = fs.readFileSync(COMPONENT_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(DARK_950_ALPHA_RE);
      expect(content).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
      expect(Array.from(content.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE))).toEqual(
        [],
      );
    }
  });

  it("17. enforces Layer 13 statically on PipelineTrustBar.tsx (0 rgba, 0 hsla, 0 hex-alpha, 0 slash-alpha) and 0 setState inside useEffect", () => {
    const raw = fs.readFileSync(COMPONENT_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }

    const effectBlocks =
      stripped.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    expect(effectBlocks.length).toBeGreaterThanOrEqual(1);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });

  it("18. passes full 13-Layer rendered DOM audit across US & HKEX ready and Copied states with 0 nested interactives and 0 double checkmarks", async () => {
    const usView = renderTrustBar({ market: "us" });
    await screen.findByTestId("pipeline-engine-status");
    assertDomThirteenLayerClean(usView.container);

    await act(async () => {
      fireEvent.click(screen.getByTestId("pipeline-trust-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("pipeline-trust-copy-btn")).toHaveTextContent(
      "Copied",
    );
    assertDomThirteenLayerClean(usView.container);
    usView.unmount();

    const hkView = renderTrustBar({ market: "hk" });
    await screen.findByTestId("pipeline-engine-status");
    assertDomThirteenLayerClean(hkView.container);
  });

  it("19. passes full 13-Layer rendered DOM audit in Offline + Retry Alert + Expanded Failure Details + Copied state with print:hidden hygiene", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        provider: "ollama",
        hint: "Start Ollama or switch provider.",
      }),
    );
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 4,
        reliability_pct: 80,
        recent_failed_run_ids: ["f-1", "f-2"],
        recent_failed_tickers: ["NVDA", "0700.HK"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 3,
            hint: "Start Ollama.",
          },
          {
            category: "timeout",
            label: "Request timeout",
            count: 1,
            hint: "Pick a faster model.",
          },
        ],
      }),
    );

    const { container } = renderTrustBar({ market: "hk" });

    fireEvent.click(await screen.findByTestId("pipeline-trust-retry-btn"));
    await screen.findByTestId("pipeline-trust-retry-settings-link");

    fireEvent.click(screen.getByTestId("pipeline-trust-error-breakdown-toggle"));
    await screen.findByTestId("pipeline-trust-breakdown-summary");

    await act(async () => {
      fireEvent.click(screen.getByTestId("pipeline-trust-copy-btn"));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByTestId("pipeline-trust-copy-btn")).toHaveTextContent(
        "Copied",
      );
    });

    assertDomThirteenLayerClean(container);

    for (const testId of [
      "pipeline-health-refresh-btn",
      "pipeline-trust-retry-btn",
      "pipeline-trust-copy-btn",
      "pipeline-trust-telemetry-link",
      "pipeline-trust-retry-error",
      "pipeline-trust-error-breakdown-toggle",
      "pipeline-trust-breakdown-copy-btn",
    ]) {
      const el = screen.getByTestId(testId);
      expect(el.className).toContain("al-print-hide");
      expect(el.className).toContain("print:hidden");
    }
  });

  it("20. enforces mobile 390x844 zero-overflow classes (min-w-0 max-w-full flex-wrap) and strict zero private paths or handles", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 3,
        recent_failed_tickers: ["NVDA", "0700.HK"],
        top_failures: [
          {
            category: "offline",
            label: "Engine offline",
            count: 2,
            hint: "Start Ollama.",
          },
          {
            category: "timeout",
            label: "Request timeout",
            count: 1,
            hint: "Pick a faster model.",
          },
        ],
      }),
    );

    renderTrustBar();

    const bar = await screen.findByTestId("pipeline-trust-bar");
    const headerRow = bar.firstElementChild as HTMLElement;
    const copyBtn = screen.getByTestId("pipeline-trust-copy-btn");
    const utilityStrip = copyBtn.parentElement as HTMLElement;

    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(headerRow.className).toContain("flex-wrap");
    expect(utilityStrip.className).toContain("min-w-0");
    expect(utilityStrip.className).toContain("max-w-full");
    expect(utilityStrip.className).toContain("flex-wrap");

    fireEvent.click(screen.getByTestId("pipeline-trust-error-breakdown-toggle"));
    const panel = screen.getByTestId("pipeline-trust-error-breakdown-list");
    const summary = screen.getByTestId("pipeline-trust-breakdown-summary");
    expect(panel.className).toContain("min-w-0");
    expect(panel.className).toContain("max-w-full");
    expect(summary.className).toContain("min-w-0");
    expect(summary.className).toContain("break-words");

    for (const filePath of [COMPONENT_PATH, SELF_TEST_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK);
    }
  });
});
