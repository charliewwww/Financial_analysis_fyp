/**
 * MarketPulse Cycle 243 — Track 243C (`359th` Vitest Suite, EXACTLY `20` tests):
 * `RunProgressDock` Instant Actionable Failure Recovery & 1-Click `Copy Failures`
 * Diagnostics (`diagnoseRunDockFailures`, `buildRunDockFailureMarkdown`, solid
 * rose recovery strip, conditional `Settings ->` link, solid emerald 2s `Copied`
 * confirmation, unmount & clipboard safety, and 13-Layer CI Fortress static +
 * rendered DOM audits).
 *
 * - Block 1 — Pure `diagnoseRunDockFailures(runs)` Classifier (6 tests)
 * - Block 2 — Pure `buildRunDockFailureMarkdown(runs)` Formatter & Redaction (5 tests)
 * - Block 3 — Rendered `<RunProgressDock />` Recovery Strip & `Copy Failures` (7 tests)
 * - Block 4 — Full 13-Layer CI Fortress Static + Rendered DOM & Privacy Audits (2 tests)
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  RunProgressDock,
  buildRunDockFailureMarkdown,
  diagnoseRunDockFailures,
} from "@/components/RunProgressDock";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { emitRunProgressStart } from "@/lib/run-dock-events";
import * as tearSheet from "@/lib/tear-sheet";
import type { RunStatus, RunSummary } from "@/types/api";

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchRuns: vi.fn(),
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
    copyTextToClipboard: vi.fn(async () => true),
  };
});

// ── Paths & 13-Layer CI Fortress Regexes ─────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const RUN_DOCK_PATH = path.join(SRC_ROOT, "components", "RunProgressDock.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "run-progress-dock-failure-recovery-and-copy.test.tsx",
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
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const LAYER_12B_ANY_ALPHA_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const LAYER_13A_RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const HOME_SEG = ["Us", "ers"].join("");
const LINUX_SEG = ["ho", "me"].join("");
const FORBIDDEN_WIN_PATH = ["C:", HOME_SEG].join("\\");
const FORBIDDEN_MAC_PATH = ["", HOME_SEG, ""].join("/");
const FORBIDDEN_HOME_PATH = ["", LINUX_SEG, ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const SINGLE_CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK = [SINGLE_CHECK_GLYPH, SINGLE_CHECK_GLYPH].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(SINGLE_CHECK_GLYPH);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const html = root.innerHTML;
  expect(html).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  expect(html).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  expect(html).not.toMatch(COLOR_MIX_RE);
  expect(html).not.toMatch(AL_GLASS_RE);
  expect(html).not.toMatch(BACKDROP_BLUR_RE);
  expect(html).not.toMatch(BACKDROP_FILTER_RE);

  let foundLightSurface = false;
  let foundDarkSurface = false;

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    if (/\bbg-white\b/.test(cls)) foundLightSurface = true;
    if (/(?:^|\s)dark:bg-\[#(?:161e2e|2a1219|1e293b)\](?=\s|$)/.test(cls)) {
      foundDarkSurface = true;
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
    expect(cls).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);

    for (const match of ` ${cls} `.matchAll(LAYER_12B_ANY_ALPHA_GLOBAL_RE)) {
      throw new Error(
        `Unexpected /NN alpha token "${match[1]}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }

  expect(foundLightSurface).toBe(true);
  expect(foundDarkSurface).toBe(true);
}

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

function makeRun(
  runId: string,
  ticker: string,
  status: RunStatus,
  error: string | null = null,
  overrides: Partial<RunSummary> = {},
): RunSummary {
  const nowIso = new Date().toISOString();
  const isActive = status === "pending" || status === "running";
  return {
    run_id: runId,
    ticker,
    sector_id: ticker.endsWith(".HK") ? "china_internet" : "ai_semiconductors",
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    status,
    current_node: status === "running" ? "analyze" : "publish",
    error,
    created_at: nowIso,
    started_at: nowIso,
    finished_at: isActive ? null : nowIso,
    signal_card_id: status === "completed" ? 243 : null,
    ...overrides,
  };
}

function makeTwelveRunOfflineBatch(): RunSummary[] {
  const tickers = ["NVDA", "LLY", "MSFT"] as const;
  const out: RunSummary[] = [];
  for (const ticker of tickers) {
    for (let i = 1; i <= 4; i += 1) {
      out.push(
        makeRun(
          `r-offline-${ticker}-${i}`,
          ticker,
          "failed",
          "HTTP 503 Service Unavailable: Cannot connect to local engine (Ollama connection refused on 127.0.0.1:11434)",
        ),
      );
    }
  }
  return out;
}

let activeQueryClients: QueryClient[] = [];

function renderDock() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeQueryClients.push(qc);
  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <RunProgressDock />
      </QueryClientProvider>,
    ),
  };
}

function mockRunsResponse(items: RunSummary[]) {
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items,
    total: items.length,
    page: 1,
    page_size: 48,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  mockRunsResponse([]);
});

afterEach(() => {
  cleanup();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PURE `diagnoseRunDockFailures(runs)` CLASSIFIER (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Pure diagnoseRunDockFailures(runs) classifier", () => {
  // 1
  it("1. returns null when runs are empty or contain zero failed runs", () => {
    expect(diagnoseRunDockFailures([])).toBeNull();
    expect(
      diagnoseRunDockFailures([
        makeRun("r-1", "NVDA", "running", null),
        makeRun("r-2", "0700.HK", "pending", null),
        makeRun("r-3", "MSFT", "completed", null),
      ]),
    ).toBeNull();
  });

  // 2
  it("2. classifies offline, Ollama, HTTP 503, and connection refused errors as offline with showSettings=true", () => {
    const samples = [
      "HTTP 503 Service Unavailable",
      "Ollama daemon is not running",
      "ECONNREFUSED 127.0.0.1:11434",
      "WinError 10061: No connection could be made",
      "Cannot connect to local engine",
      "Provider offline — unreachable host",
    ];
    for (const msg of samples) {
      expect(
        diagnoseRunDockFailures([makeRun("r-off", "NVDA", "failed", msg)]),
        `Expected offline diagnosis for "${msg}"`,
      ).toEqual({
        category: "offline",
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
        showSettings: true,
      });
    }
  });

  // 3
  it("3. classifies HTTP 401/403, invalid API key, and DISABLE_DEEPSEEK errors as auth with showSettings=true", () => {
    const samples = [
      "HTTP 401 Unauthorized: invalid API key",
      "HTTP 403 Forbidden: API key revoked",
      "Missing OPENAI_API_KEY credential",
      "Authentication failed for upstream provider",
      "DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled",
    ];
    for (const msg of samples) {
      expect(
        diagnoseRunDockFailures([makeRun("r-auth", "0700.HK", "failed", msg)]),
        `Expected auth diagnosis for "${msg}"`,
      ).toEqual({
        category: "auth",
        label: "Invalid API key",
        hint: "Verify your provider key in Settings.",
        showSettings: true,
      });
    }
  });

  // 4
  it("4. classifies HTTP 429, rate limit, quota, and overloaded errors as rate_limit with showSettings=true", () => {
    const samples = [
      "HTTP 429 Too Many Requests",
      "Provider rate limit exceeded",
      "Monthly quota exhausted",
      "Upstream model overloaded",
      "Insufficient credit balance on key",
    ];
    for (const msg of samples) {
      expect(
        diagnoseRunDockFailures([makeRun("r-429", "LLY", "failed", msg)]),
        `Expected rate_limit diagnosis for "${msg}"`,
      ).toEqual({
        category: "rate_limit",
        label: "Rate limit",
        hint: "Wait 30s or switch to a free/local model.",
        showSettings: true,
      });
    }
  });

  // 5
  it("5. classifies HTTP 504, model timeout, timed out, and deadline errors as timeout with showSettings=true", () => {
    const samples = [
      "HTTP 504 Gateway Timeout",
      "Model request timed out after 120s",
      "Ollama generation timed out while streaming",
      "Inference deadline exceeded",
    ];
    for (const msg of samples) {
      expect(
        diagnoseRunDockFailures([makeRun("r-504", "MSFT", "failed", msg)]),
        `Expected timeout diagnosis for "${msg}"`,
      ).toEqual({
        category: "timeout",
        label: "Model timeout",
        hint: "Retry or switch to a faster model in Settings.",
        showSettings: true,
      });
    }
  });

  // 6
  it("6. classifies unknown/null errors as generic (showSettings=false), reads error_message fallback, and picks dominant specific cause", () => {
    expect(
      diagnoseRunDockFailures([
        makeRun("r-gen-1", "NVDA", "failed", "Unexpected JSON parse mismatch"),
      ]),
    ).toEqual({
      category: "generic",
      label: "Run failed",
      hint: "Check engine health and retry failed runs.",
      showSettings: false,
    });
    expect(
      diagnoseRunDockFailures([makeRun("r-gen-2", "AAPL", "failed", null)]),
    ).toMatchObject({ category: "generic", showSettings: false });

    // Reads legacy `error_message` payload when `error` is null
    const legacyPayload = {
      ...makeRun("r-legacy", "0700.HK", "failed", null),
      error_message: "401 Unauthorized: invalid API key",
    } as RunSummary;
    expect(diagnoseRunDockFailures([legacyPayload])).toMatchObject({
      category: "auth",
      label: "Invalid API key",
      showSettings: true,
    });

    // Prefers dominant specific cause over generic fallbacks and minor specific errors
    const mixedBatch = [
      makeRun("r-m1", "NVDA", "failed", null),
      makeRun("r-m2", "LLY", "failed", "Unexpected runtime error"),
      makeRun("r-m3", "MSFT", "failed", "HTTP 504 gateway timeout"),
      makeRun("r-m4", "0700.HK", "failed", "HTTP 429 rate limit exceeded"),
      makeRun("r-m5", "9988.HK", "failed", "HTTP 429 too many requests"),
    ];
    expect(diagnoseRunDockFailures(mixedBatch)).toMatchObject({
      category: "rate_limit",
      label: "Rate limit",
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — PURE `buildRunDockFailureMarkdown(runs)` FORMATTER (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Pure buildRunDockFailureMarkdown(runs) formatter & redaction", () => {
  // 7
  it("7. returns an empty string when runs are empty or contain no failed runs", () => {
    expect(buildRunDockFailureMarkdown([])).toBe("");
    expect(
      buildRunDockFailureMarkdown([
        makeRun("r-ok-1", "NVDA", "completed", null),
        makeRun("r-live-1", "0700.HK", "running", null),
      ]),
    ).toBe("");
  });

  // 8
  it("8. formats multi-ticker US + HKEX failure batch with total counts, per-ticker grouping, top diagnosis, and deduplicated reasons", () => {
    const runs: RunSummary[] = [
      ...makeTwelveRunOfflineBatch(),
      makeRun(
        "r-hk-1",
        "0700.HK",
        "failed",
        "Analyst step stopped: HTTP 503 Service Unavailable: Cannot connect to local engine (Ollama connection refused on 127.0.0.1:11434).. The run ended here instead of sitting on this stage. Start it again.",
      ),
      makeRun(
        "r-hk-2",
        "0700.HK",
        "failed",
        "HTTP 503 Service Unavailable: Cannot connect to local engine (Ollama connection refused on 127.0.0.1:11434)",
      ),
    ];

    const md = buildRunDockFailureMarkdown(runs);
    expect(md).toContain("# MarketPulse Run Failure Diagnostics");
    expect(md).toContain("14 failed across 4 tickers");
    expect(md).toContain(
      "**Diagnosis:** Engine offline — Start Ollama or switch provider in Settings.",
    );
    expect(md).toContain("NVDA: 4 failed");
    expect(md).toContain("LLY: 4 failed");
    expect(md).toContain("MSFT: 4 failed");
    expect(md).toContain("0700.HK: 2 failed");
    expect(md).toContain(
      "HTTP 503 Service Unavailable: Cannot connect to local engine (Ollama connection refused on 127.0.0.1:11434) (×14)",
    );
    expect(md).not.toContain("Analyst step stopped:");
  });

  // 9
  it("9. reports partial-batch ratio (X of Y runs failed) and omits completed/running tickers from failed ticker counts", () => {
    const mixed: RunSummary[] = [
      makeRun("r-ok", "AAPL", "completed", null),
      makeRun("r-run", "TSM", "running", null),
      makeRun("r-f1", "NVDA", "failed", "HTTP 429 rate limit exceeded"),
      makeRun("r-f2", "NVDA", "failed", "HTTP 429 rate limit exceeded"),
      makeRun("r-f3", "0700.HK", "failed", "HTTP 429 rate limit exceeded"),
    ];

    const md = buildRunDockFailureMarkdown(mixed);
    expect(md).toContain("3 of 5 runs failed across 2 tickers");
    expect(md).toContain("NVDA: 2 failed");
    expect(md).toContain("0700.HK: 1 failed");
    expect(md).not.toContain("AAPL:");
    expect(md).not.toContain("TSM:");
  });

  // 10
  it("10. redacts Windows, macOS, and Linux local paths as well as Bearer tokens and API keys cleanly", () => {
    const winPath = ["C:", HOME_SEG, "analyst", "repo", "runner.py"].join("\\");
    const macPath = ["", HOME_SEG, "desk", "marketpulse", "engine.py"].join("/");
    const linuxPath = ["", LINUX_SEG, "ops", "service", "worker.py"].join("/");
    const openaiSecret = ["sk", "proj", "AlphaSecret987654321"].join("-");
    const bearerSecret = ["Bearer", "eyJhbGciOiJIUzI1NiJ9.payload.sig"].join(" ");
    const kvSecret = ["api_key", "superSecretKey42"].join("=");

    const runs = [
      makeRun(
        "r-sec-1",
        "NVDA",
        "failed",
        `401 Unauthorized at ${winPath} using ${openaiSecret} and ${bearerSecret}`,
      ),
      makeRun(
        "r-sec-2",
        "0700.HK",
        "failed",
        `401 Forbidden from ${macPath} and ${linuxPath} (${kvSecret})`,
      ),
    ];

    const md = buildRunDockFailureMarkdown(runs);
    expect(md).toContain("[redacted-path]");
    expect(md).toContain("[redacted-secret]");
    expect(md).not.toContain(winPath);
    expect(md).not.toContain(macPath);
    expect(md).not.toContain(linuxPath);
    expect(md).not.toContain(openaiSecret);
    expect(md).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(md).not.toContain("superSecretKey42");
    expect(md).toContain(
      "**Diagnosis:** Invalid API key — Verify your provider key in Settings.",
    );
  });

  // 11
  it("11. caps overly long reasons, caps >5 unique errors and >20 tickers with overflow notices, and handles null errors", () => {
    const longReason = `Upstream worker failed: ${"x".repeat(220)}`;
    const manyRuns: RunSummary[] = Array.from({ length: 22 }, (_, idx) =>
      makeRun(
        `r-cap-${idx}`,
        `SYM${idx + 1}`,
        "failed",
        idx === 0 ? longReason : `Distinct error code #${idx + 1} encountered`,
      ),
    );

    const md = buildRunDockFailureMarkdown(manyRuns);
    expect(md).toContain("22 failed across 22 tickers");
    expect(md).toContain("SYM20: 1 failed");
    expect(md).not.toContain("SYM21: 1 failed");
    expect(md).toContain("…and 2 more affected tickers.");
    expect(md).toContain("…and 17 more unique errors.");
    expect(md).toContain("…");

    const nullErrorMd = buildRunDockFailureMarkdown([
      makeRun("r-null", "NVDA", "failed", null),
    ]);
    expect(nullErrorMd).toContain("_No engine error detail recorded._");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — RENDERED <RunProgressDock /> RECOVERY STRIP & COPY (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <RunProgressDock /> failure recovery strip & Copy Failures", () => {
  // 12
  it("12. hides recovery strip, settings recovery link, and Copy Failures on pure running or completed-only batches", async () => {
    // 1. Active running batch -> zero failure noise
    mockRunsResponse([
      makeRun("r-run-1", "NVDA", "running", null),
      makeRun("r-run-2", "0700.HK", "pending", null),
    ]);
    const runningView = renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(screen.queryByTestId("run-dock-failure-recovery-strip")).toBeNull();
    expect(screen.queryByTestId("run-dock-settings-recovery-link")).toBeNull();
    expect(screen.queryByTestId("run-dock-copy-failures-btn")).toBeNull();
    runningView.unmount();

    // 2. Completed-only batch (expanded from compact pill) -> zero failure noise
    mockRunsResponse([
      makeRun("r-ok-1", "NVDA", "completed", null),
      makeRun("r-ok-2", "0700.HK", "completed", null),
    ]);
    renderDock();
    await screen.findByTestId("run-dock-compact-pill");
    fireEvent.click(screen.getByTestId("run-dock-expand-btn"));
    expect(screen.getByTestId("run-progress-dock")).toBeInTheDocument();
    expect(screen.queryByTestId("run-dock-failure-recovery-strip")).toBeNull();
    expect(screen.queryByTestId("run-dock-settings-recovery-link")).toBeNull();
    expect(screen.queryByTestId("run-dock-copy-failures-btn")).toBeNull();
  });

  // 13
  it("13. renders solid rose recovery strip with 1-line diagnosis, Settings -> link, and Copy Failures pill on a 12-run failure batch", async () => {
    mockRunsResponse(makeTwelveRunOfflineBatch());

    renderDock();

    expect(await screen.findByText("12 runs failed")).toBeInTheDocument();
    const strip = screen.getByTestId("run-dock-failure-recovery-strip");
    expect(strip).toHaveAttribute("data-diagnosis-category", "offline");
    expect(strip).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );
    expect(strip).toHaveTextContent(
      "Engine offline · Start Ollama or switch provider in Settings.",
    );

    const settingsLink = within(strip).getByTestId(
      "run-dock-settings-recovery-link",
    );
    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.closest("button")).toBeNull();

    const copyBtn = within(strip).getByTestId("run-dock-copy-failures-btn");
    expect(copyBtn.tagName).toBe("BUTTON");
    expect(copyBtn).toHaveTextContent("Copy Failures");
    expect(copyBtn.closest("a")).toBeNull();
    expect(settingsLink.parentElement).toBe(copyBtn.parentElement);
  });

  // 14
  it("14. shows run-dock-settings-recovery-link when showSettings=true and omits it when showSettings=false (generic error)", async () => {
    // 1. Auth error -> showSettings=true
    mockRunsResponse([
      makeRun("r-auth-ui", "0700.HK", "failed", "401 Unauthorized: invalid API key"),
    ]);
    const authView = renderDock();
    const authStrip = await screen.findByTestId(
      "run-dock-failure-recovery-strip",
    );
    expect(authStrip).toHaveAttribute("data-diagnosis-category", "auth");
    expect(authStrip).toHaveTextContent(
      "Invalid API key · Verify your provider key in Settings.",
    );
    expect(
      within(authStrip).getByTestId("run-dock-settings-recovery-link"),
    ).toHaveAttribute("href", "/settings");
    expect(
      within(authStrip).getByTestId("run-dock-copy-failures-btn"),
    ).toBeInTheDocument();
    authView.unmount();

    // 2. Generic unknown error -> showSettings=false (link omitted, Copy Failures kept)
    mockRunsResponse([
      makeRun(
        "r-generic-ui",
        "NVDA",
        "failed",
        "Unexpected JSON payload structure",
      ),
    ]);
    renderDock();
    const genericStrip = await screen.findByTestId(
      "run-dock-failure-recovery-strip",
    );
    expect(genericStrip).toHaveAttribute("data-diagnosis-category", "generic");
    expect(genericStrip).toHaveTextContent(
      "Run failed · Check engine health and retry failed runs.",
    );
    expect(
      within(genericStrip).queryByTestId("run-dock-settings-recovery-link"),
    ).toBeNull();
    expect(
      within(genericStrip).getByTestId("run-dock-copy-failures-btn"),
    ).toBeInTheDocument();
  });

  // 15
  it("15. Copy Failures copies privacy-safe Markdown, plays tick cue, switches to solid emerald single-SVG Copied for 2s, and resets", async () => {
    const failedBatch = [
      ...makeTwelveRunOfflineBatch(),
      makeRun("r-hk-copy", "0700.HK", "failed", "HTTP 503 Ollama offline"),
    ];
    mockRunsResponse(failedBatch);

    renderDock();
    const copyBtn = await screen.findByTestId("run-dock-copy-failures-btn");
    expect(copyBtn).toHaveTextContent("Copy Failures");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(
      buildRunDockFailureMarkdown(failedBatch),
    );
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    // Solid emerald single-SVG <Check /> Copied state with zero literal ✓
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveAttribute("aria-label", "Copied failure diagnostics");
    expect(copyBtn.textContent).not.toContain(SINGLE_CHECK_GLYPH);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveClass(
      "border-emerald-600",
      "bg-emerald-600",
      "text-white",
    );

    // Remains Copied at 1999ms, resets cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Failures");
    expect(copyBtn).toHaveAttribute(
      "aria-label",
      "Copy failure diagnostics as Markdown",
    );
  });

  // 16
  it("16. handles clipboard rejection and false return safely without throwing, flipping to Copied, or playing tick", async () => {
    mockRunsResponse([
      makeRun("r-clip-err", "NVDA", "failed", "HTTP 429 rate limit exceeded"),
    ]);

    renderDock();
    const copyBtn = await screen.findByTestId("run-dock-copy-failures-btn");

    // Case A: copyTextToClipboard rejects
    vi.mocked(tearSheet.copyTextToClipboard).mockRejectedValueOnce(
      new Error("Clipboard permission denied"),
    );
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Failures");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("tick");

    // Case B: copyTextToClipboard returns false
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Failures");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("tick");
  });

  // 17
  it("17. cleans up Copy Failures 2000ms timer on unmount, isolates state from Copy Summary, and resets on fresh batch launch", async () => {
    mockRunsResponse([
      makeRun("r-iso-1", "NVDA", "failed", "HTTP 504 gateway timeout"),
      makeRun("r-iso-2", "0700.HK", "failed", "HTTP 504 gateway timeout"),
    ]);

    const { unmount } = renderDock();
    const copyFailuresBtn = await screen.findByTestId(
      "run-dock-copy-failures-btn",
    );
    const copySummaryBtn = screen.getByTestId("run-dock-copy-summary-btn");

    vi.useFakeTimers();

    // Clicking Copy Failures does NOT affect Copy Summary
    await act(async () => {
      fireEvent.click(copyFailuresBtn);
      await Promise.resolve();
    });
    expect(copyFailuresBtn).toHaveTextContent("Copied");
    expect(copySummaryBtn).toHaveTextContent("Copy Summary");

    // Launching a fresh optimistic batch resets Copied state cleanly
    act(() => {
      emitRunProgressStart({ tickers: ["AAPL"], analystCount: 1 });
    });
    expect(screen.getByTestId("run-dock-copy-failures-btn")).toHaveTextContent(
      "Copy Failures",
    );

    // Click again then unmount before 2000ms -> clears timeout without throwing
    await act(async () => {
      fireEvent.click(screen.getByTestId("run-dock-copy-failures-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("run-dock-copy-failures-btn")).toHaveTextContent(
      "Copied",
    );

    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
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

  // 18
  it("18. renders recovery strip with mobile 390x844 safe wrapping and print-hidden controls during mixed active + failed batches", async () => {
    mockRunsResponse([
      makeRun("r-mix-live", "NVDA", "running", null),
      makeRun("r-mix-fail", "0700.HK", "failed", "HTTP 503 engine offline"),
    ]);

    renderDock();
    const strip = await screen.findByTestId("run-dock-failure-recovery-strip");
    expect(strip).toHaveClass("min-w-0", "max-w-full");
    expect(strip).toHaveTextContent(
      "Engine offline · Start Ollama or switch provider in Settings.",
    );

    const copyBtn = within(strip).getByTestId("run-dock-copy-failures-btn");
    const actionRow = copyBtn.parentElement as HTMLElement;
    expect(actionRow).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(copyBtn).toHaveClass("max-w-full", "shrink-0", "whitespace-nowrap");

    const settingsLink = within(strip).getByTestId(
      "run-dock-settings-recovery-link",
    );
    expect(settingsLink).toHaveClass(
      "max-w-full",
      "shrink-0",
      "whitespace-nowrap",
    );
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — 13-LAYER CI FORTRESS STATIC + RENDERED DOM AUDITS (2 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — 13-Layer CI Fortress static + rendered DOM & privacy audits", () => {
  // 19
  it("19. static 13-Layer CI Fortress, React effect, and privacy audit on RunProgressDock.tsx and this 359th test suite", () => {
    const rawDock = fs.readFileSync(RUN_DOCK_PATH, "utf8");
    const strippedDock = stripTsxComments(rawDock);

    for (const source of [rawDock, strippedDock]) {
      expect(source).not.toMatch(AL_GLASS_RE);
      expect(source).not.toMatch(BACKDROP_BLUR_RE);
      expect(source).not.toMatch(BACKDROP_FILTER_RE);
      expect(source).not.toMatch(COLOR_MIX_RE);
      expect(source).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
      expect(source).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(source).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(source).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }

    // Zero non-scrim /NN Tailwind alpha utilities in RunProgressDock.tsx
    expect(
      Array.from(strippedDock.matchAll(LAYER_12B_ANY_ALPHA_GLOBAL_RE)),
    ).toEqual([]);

    // Zero synchronous setState directly inside a useEffect body
    expect(strippedDock).not.toMatch(
      /useEffect\s*\(\s*\(\)\s*=>\s*\{\s*set[A-Z]\w*\s*\(/,
    );

    // Zero private host paths, handles, or duplicate checkmarks across owned files
    const selfRaw = fs.readFileSync(SELF_SUITE_PATH, "utf8");
    for (const [label, content] of [
      ["RunProgressDock.tsx", rawDock],
      ["run-progress-dock-failure-recovery-and-copy.test.tsx", selfRaw],
    ] as const) {
      expect(content, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content, `${label} Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(content.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(content, `${label} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });

  // 20
  it("20. rendered DOM 13-Layer CI Fortress audit across offline, generic, and Copied solid emerald states (US + HKEX)", async () => {
    // State A: 12-run US + HKEX offline batch -> resting & Copied solid emerald state
    mockRunsResponse([
      ...makeTwelveRunOfflineBatch(),
      makeRun("r-audit-hk", "0700.HK", "failed", "HTTP 503 Ollama offline"),
    ]);

    const offlineView = renderDock();
    const dock = await screen.findByTestId("run-progress-dock");
    expect(
      within(dock).getByTestId("run-dock-failure-recovery-strip"),
    ).toBeInTheDocument();
    assertDomThirteenLayerClean(offlineView.container);

    const copyBtn = within(dock).getByTestId("run-dock-copy-failures-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");
    assertDomThirteenLayerClean(offlineView.container);
    offlineView.unmount();

    // State B: generic failed run (showSettings=false)
    mockRunsResponse([
      makeRun("r-audit-gen", "0700.HK", "failed", "Unexpected parser mismatch"),
    ]);
    const genericView = renderDock();
    await screen.findByTestId("run-dock-failure-recovery-strip");
    assertDomThirteenLayerClean(genericView.container);
  });
});
