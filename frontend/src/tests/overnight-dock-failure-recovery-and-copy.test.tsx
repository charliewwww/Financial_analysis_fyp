/**
 * MarketPulse Cycle 244 — Track 244C (`362nd` Vitest Suite, EXACTLY `20` tests):
 * `OvernightDock` Actionable Failure Diagnosis, Conditional Settings Recovery Link,
 * and 1-Click `Copy Failures` Diagnostics (`diagnoseOvernightFailures`,
 * `buildOvernightFailureMarkdown`, solid rose recovery strip, conditional
 * `Settings ->` link, solid emerald 2s `Copied` confirmation, unmount & clipboard
 * safety, mobile 390x844 safe wrapping, and 13-Layer CI Fortress static + rendered
 * DOM audits).
 *
 * - Block 1 — Pure `diagnoseOvernightFailures(batch)` Classifier (6 tests)
 * - Block 2 — Pure `buildOvernightFailureMarkdown(batch)` Formatter & Redaction (5 tests)
 * - Block 3 — Rendered `<OvernightDock />` Recovery Strip & `Copy Failures` (7 tests)
 * - Block 4 — Full 13-Layer CI Fortress Static + Rendered DOM & Privacy Audits (2 tests)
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OvernightStatus } from "@/components/overnight/OvernightContext";
import {
  OvernightDock,
  buildOvernightFailureMarkdown,
  diagnoseOvernightFailures,
  type OvernightFailureBatchInput,
} from "@/components/overnight/OvernightDock";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

const { mockUseOvernight } = vi.hoisted(() => ({
  mockUseOvernight: vi.fn(),
}));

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

vi.mock("@/components/overnight/OvernightContext", () => ({
  useOvernight: () => mockUseOvernight(),
}));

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
const OVERNIGHT_DOCK_PATH = path.join(
  SRC_ROOT,
  "components",
  "overnight",
  "OvernightDock.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "overnight-dock-failure-recovery-and-copy.test.tsx",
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

// ── Test Fixtures ────────────────────────────────────────────────────────────

const IDLE_STATUS: OvernightStatus = {
  running: false,
  mode: null,
  label: null,
  tickers: [],
  currentTicker: null,
  currentIndex: 0,
  cycle: 0,
  completedRuns: 0,
  failedRuns: 0,
  startedAt: null,
  lastError: null,
};

function makeStatus(overrides: Partial<OvernightStatus> = {}): OvernightStatus {
  return {
    ...IDLE_STATUS,
    ...overrides,
  };
}

function makeBatch(
  overrides: Partial<OvernightFailureBatchInput> = {},
): OvernightFailureBatchInput {
  return {
    id: "overnight-244c",
    status: "failed",
    completedCount: 1,
    failedCount: 2,
    skippedCount: 1,
    items: [
      { ticker: "MSFT", status: "done", error: null },
      { ticker: "AAPL", status: "skipped", error: "Scanned recently" },
      {
        ticker: "NVDA",
        status: "failed",
        error: "HTTP 503 Service Unavailable: Ollama connection refused on 127.0.0.1:11434",
      },
      {
        ticker: "0700.HK",
        status: "failed",
        error: "Ollama daemon unreachable",
      },
    ],
    error: null,
    ...overrides,
  };
}

function mockStatus(status: OvernightStatus) {
  mockUseOvernight.mockReturnValue({
    status,
    start: vi.fn(),
    stop: vi.fn(),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  mockStatus(makeStatus());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PURE `diagnoseOvernightFailures(batch)` CLASSIFIER (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Pure diagnoseOvernightFailures(batch) classifier", () => {
  // 1
  it("1. returns null for null/undefined, idle status, or healthy batches with zero failures", () => {
    expect(diagnoseOvernightFailures(null)).toBeNull();
    expect(diagnoseOvernightFailures(undefined)).toBeNull();
    expect(diagnoseOvernightFailures(IDLE_STATUS)).toBeNull();
    expect(
      diagnoseOvernightFailures(
        makeStatus({
          running: true,
          mode: "loop",
          tickers: ["NVDA", "0700.HK"],
          currentTicker: "NVDA",
          completedRuns: 3,
          failedRuns: 0,
          lastError: null,
        }),
      ),
    ).toBeNull();
    expect(
      diagnoseOvernightFailures({
        id: "ok-batch",
        status: "completed",
        completedCount: 2,
        failedCount: 0,
        skippedCount: 0,
        items: [
          { ticker: "NVDA", status: "done", error: null },
          { ticker: "0700.HK", status: "queued", error: null },
        ],
      }),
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
        diagnoseOvernightFailures(
          makeBatch({
            items: [{ ticker: "NVDA", status: "failed", error: msg }],
          }),
        ),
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
  it("3. classifies HTTP 401/403, invalid API key, authentication failure, and DISABLE_DEEPSEEK as auth with showSettings=true", () => {
    const samples = [
      "HTTP 401 Unauthorized: invalid API key",
      "HTTP 403 Forbidden: API key revoked",
      "Missing OPENAI_API_KEY credential",
      "Authentication failed for upstream provider",
      "DeepSeek LLM calls are blocked because DISABLE_DEEPSEEK is enabled",
    ];
    for (const msg of samples) {
      expect(
        diagnoseOvernightFailures(
          makeBatch({
            items: [{ ticker: "0700.HK", status: "failed", error: msg }],
          }),
        ),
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
  it("4. classifies HTTP 429, rate limit, quota, credit, and overloaded errors as rate_limit with showSettings=true", () => {
    const samples = [
      "HTTP 429 Too Many Requests",
      "Provider rate limit exceeded",
      "Monthly quota exhausted",
      "Upstream model overloaded",
      "Insufficient credit balance on key",
    ];
    for (const msg of samples) {
      expect(
        diagnoseOvernightFailures(
          makeBatch({
            items: [{ ticker: "LLY", status: "failed", error: msg }],
          }),
        ),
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
        diagnoseOvernightFailures(
          makeBatch({
            items: [{ ticker: "MSFT", status: "failed", error: msg }],
          }),
        ),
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
  it("6. classifies unknown/null errors as generic (showSettings=false), picks dominant specific cause, and falls back to batch.error / lastError", () => {
    expect(
      diagnoseOvernightFailures(
        makeBatch({
          items: [
            {
              ticker: "NVDA",
              status: "failed",
              error: "Unexpected JSON parse mismatch",
            },
          ],
          error: null,
        }),
      ),
    ).toEqual({
      category: "generic",
      label: "Batch failed",
      hint: "Check engine health and retry failed stocks.",
      showSettings: false,
    });

    expect(
      diagnoseOvernightFailures(
        makeStatus({
          running: false,
          mode: "once",
          tickers: ["NVDA"],
          failedRuns: 2,
          lastError: null,
        }),
      ),
    ).toMatchObject({
      category: "generic",
      label: "Batch failed",
      showSettings: false,
    });

    // Batch-level error fallback when failed items have null/generic error
    expect(
      diagnoseOvernightFailures(
        makeBatch({
          items: [{ ticker: "0700.HK", status: "failed", error: null }],
          error: "HTTP 504 gateway timeout on upstream worker",
        }),
      ),
    ).toMatchObject({
      category: "timeout",
      label: "Model timeout",
      showSettings: true,
    });

    // OvernightStatus lastError fallback
    expect(
      diagnoseOvernightFailures(
        makeStatus({
          running: false,
          mode: "loop",
          tickers: ["NVDA", "0700.HK"],
          failedRuns: 1,
          lastError: "401 Unauthorized: invalid API key",
        }),
      ),
    ).toMatchObject({
      category: "auth",
      label: "Invalid API key",
      showSettings: true,
    });

    // Dominant specific category beats generic & minor categories
    expect(
      diagnoseOvernightFailures(
        makeBatch({
          items: [
            { ticker: "AAPL", status: "failed", error: null },
            { ticker: "LLY", status: "failed", error: "Unexpected runtime error" },
            { ticker: "MSFT", status: "failed", error: "HTTP 504 gateway timeout" },
            { ticker: "NVDA", status: "failed", error: "HTTP 429 rate limit exceeded" },
            { ticker: "0700.HK", status: "failed", error: "HTTP 429 too many requests" },
          ],
        }),
      ),
    ).toMatchObject({
      category: "rate_limit",
      label: "Rate limit",
      showSettings: true,
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — PURE `buildOvernightFailureMarkdown(batch)` FORMATTER (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Pure buildOvernightFailureMarkdown(batch) formatter & redaction", () => {
  // 7
  it("7. returns empty string for null/undefined, idle status, or healthy batches with zero failures", () => {
    expect(buildOvernightFailureMarkdown(null)).toBe("");
    expect(buildOvernightFailureMarkdown(undefined)).toBe("");
    expect(buildOvernightFailureMarkdown(IDLE_STATUS)).toBe("");
    expect(
      buildOvernightFailureMarkdown(
        makeStatus({
          running: false,
          mode: "once",
          tickers: ["NVDA", "0700.HK"],
          completedRuns: 4,
          failedRuns: 0,
          lastError: null,
        }),
      ),
    ).toBe("");
  });

  // 8
  it("8. formats US + HKEX failed batch with batch ID, status, counts, top diagnosis, and deduplicated failed-ticker bullets", () => {
    const md = buildOvernightFailureMarkdown(
      makeBatch({
        id: "batch-overnight-244c",
        status: "failed",
        completedCount: 1,
        failedCount: 3,
        skippedCount: 1,
        items: [
          { ticker: "MSFT", status: "done", error: null },
          { ticker: "AAPL", status: "skipped", error: "Recent scan" },
          { ticker: "NVDA", status: "failed", error: "" },
          {
            ticker: "nvda",
            status: "failed",
            error: "Analyst step stopped: HTTP 503 Service Unavailable: Ollama offline.. The run ended here instead of sitting on this stage. Start it again.",
          },
          {
            ticker: "0700.HK",
            status: "failed",
            error: "HTTP 503 Service Unavailable: Ollama offline",
          },
        ],
        failures: [
          { ticker: "0700.HK", error: "HTTP 503 Service Unavailable: Ollama offline" },
        ],
      }),
    );

    expect(md).toContain("# MarketPulse Overnight Failure Diagnostics");
    expect(md).toContain("- **Batch ID:** `batch-overnight-244c`");
    expect(md).toContain("- **Status:** failed");
    expect(md).toContain("- **Counts:** 1 completed · 3 failed · 1 skipped");
    expect(md).toContain(
      "- **Diagnosis:** Engine offline — Start Ollama or switch provider in Settings.",
    );
    expect(md).toContain("## Failed Tickers (2)");
    expect(md).toContain(
      "- **NVDA**: HTTP 503 Service Unavailable: Ollama offline",
    );
    expect(md).toContain(
      "- **0700.HK**: HTTP 503 Service Unavailable: Ollama offline",
    );
    expect(md.match(/\*\*NVDA\*\*/gi)).toHaveLength(1);
    expect(md.match(/\*\*0700\.HK\*\*/g)).toHaveLength(1);
    expect(md).not.toContain("MSFT");
    expect(md).not.toContain("AAPL");
    expect(md).not.toContain("Analyst step stopped:");
  });

  // 9
  it("9. formats plain OvernightStatus sessions with auto-derived ID, status, deduplicated US + HKEX tickers, and batch-level fallback", () => {
    const statusMd = buildOvernightFailureMarkdown(
      makeStatus({
        running: false,
        mode: "once",
        tickers: ["NVDA", "nvda", "0700.HK", "0700.hk"],
        completedRuns: 2,
        failedRuns: 2,
        startedAt: 1_760_000_000_000,
        lastError: "HTTP 429 rate limit exceeded",
      }),
    );

    expect(statusMd).toContain("- **Batch ID:** `overnight-1760000000000`");
    expect(statusMd).toContain("- **Status:** partial");
    expect(statusMd).toContain(
      "- **Counts:** 2 completed · 2 failed · 0 skipped",
    );
    expect(statusMd).toContain(
      "- **Diagnosis:** Rate limit — Wait 30s or switch to a free/local model.",
    );
    expect(statusMd).toContain("## Failed Tickers (2)");
    expect(statusMd).toContain("- **NVDA**: HTTP 429 rate limit exceeded");
    expect(statusMd).toContain("- **0700.HK**: HTTP 429 rate limit exceeded");

    // Batch-level error with empty ticker list preserves sanitized error bullet
    const batchOnlyMd = buildOvernightFailureMarkdown({
      id: "batch-top-err",
      status: "failed",
      failedCount: 1,
      items: [],
      error: "HTTP 504 gateway timeout on scheduler",
    });
    expect(batchOnlyMd).toContain("## Failed Tickers (0)");
    expect(batchOnlyMd).toContain(
      "- **Batch**: HTTP 504 gateway timeout on scheduler",
    );
  });

  // 10
  it("10. redacts Windows, macOS, and Linux local paths plus Bearer tokens and API keys cleanly", () => {
    const winPath = ["C:", HOME_SEG, "analyst", "repo", "runner.py"].join("\\");
    const macPath = ["", HOME_SEG, "desk", "marketpulse", "engine.py"].join("/");
    const linuxPath = ["", LINUX_SEG, "ops", "service", "worker.py"].join("/");
    const openaiSecret = ["sk", "proj", "AlphaSecret987654321"].join("-");
    const bearerSecret = ["Bearer", "eyJhbGciOiJIUzI1NiJ9.payload.sig"].join(" ");
    const kvSecret = ["api_key", "superSecretKey42"].join("=");

    const md = buildOvernightFailureMarkdown(
      makeBatch({
        id: `batch-at-${winPath}`,
        items: [
          {
            ticker: "NVDA",
            status: "failed",
            error: `401 Unauthorized at ${winPath} using ${openaiSecret} and ${bearerSecret}`,
          },
          {
            ticker: "0700.HK",
            status: "failed",
            error: `401 Forbidden from ${macPath} and ${linuxPath} (${kvSecret})`,
          },
        ],
      }),
    );

    expect(md).toContain("[redacted-path]");
    expect(md).toContain("[redacted-secret]");
    expect(md).not.toContain(FORBIDDEN_WIN_PATH);
    expect(md).not.toContain(FORBIDDEN_MAC_PATH);
    expect(md).not.toContain(FORBIDDEN_HOME_PATH);
    expect(md).not.toContain(openaiSecret);
    expect(md).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(md).not.toContain("superSecretKey42");
    expect(md).toContain(
      "- **Diagnosis:** Invalid API key — Verify your provider key in Settings.",
    );
  });

  // 11
  it("11. caps overly long reasons at <= 180 chars with ellipsis, caps >25 failed tickers with overflow notice, and handles empty errors safely", () => {
    const longReason = `Upstream provider crash: ${"detail_chunk ".repeat(24)}`;
    const manyItems = Array.from({ length: 28 }, (_, idx) => ({
      ticker:
        idx % 2 === 0
          ? `US${idx + 1}`
          : `${String(idx + 1).padStart(4, "0")}.HK`,
      status: "failed" as const,
      error: idx === 0 ? longReason : `Error detail #${idx + 1}`,
    }));

    const md = buildOvernightFailureMarkdown(
      makeBatch({
        completedCount: Number.NaN,
        failedCount: 28,
        skippedCount: -3,
        items: manyItems,
      }),
    );

    expect(md).toContain("- **Counts:** 0 completed · 28 failed · 0 skipped");
    expect(md).toContain("## Failed Tickers (28)");
    expect(md).toContain("- _…and 3 more failed tickers._");
    expect(md).not.toContain("**US27**");

    const firstBullet = md
      .split("\n")
      .find((line) => line.startsWith("- **US1**: "));
    expect(firstBullet).toBeDefined();
    const reasonText = (firstBullet ?? "").slice("- **US1**: ".length);
    expect(reasonText.length).toBeLessThanOrEqual(180);
    expect(reasonText.endsWith("…")).toBe(true);

    const noDetailMd = buildOvernightFailureMarkdown({
      id: "batch-empty-err",
      failedCount: 2,
      items: [],
      error: null,
    });
    expect(noDetailMd).toContain("- _No per-ticker error details recorded._");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — RENDERED <OvernightDock /> RECOVERY STRIP & COPY (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <OvernightDock /> failure recovery strip & Copy Failures", () => {
  // 12
  it("12. hides recovery strip, Settings link, and Copy Failures cleanly on healthy running and completed-only overnight sessions", () => {
    // 1. Cleanly running overnight batch
    mockStatus(
      makeStatus({
        running: true,
        mode: "loop",
        label: "US + HK Night Sweep",
        tickers: ["NVDA", "0700.HK"],
        currentTicker: "NVDA",
        currentIndex: 0,
        cycle: 1,
        completedRuns: 2,
        failedRuns: 0,
        startedAt: Date.now() - 25_000,
        lastError: null,
      }),
    );
    const runningView = render(<OvernightDock />);
    expect(screen.getByTestId("overnight-dock")).toBeInTheDocument();
    expect(
      screen.queryByTestId("overnight-dock-failure-recovery-strip"),
    ).toBeNull();
    expect(
      screen.queryByTestId("overnight-dock-settings-recovery-link"),
    ).toBeNull();
    expect(
      screen.queryByTestId("overnight-dock-copy-failures-btn"),
    ).toBeNull();
    runningView.unmount();

    // 2. Cleanly completed batch (expanded from pill)
    mockStatus(
      makeStatus({
        running: false,
        mode: "once",
        tickers: ["NVDA", "0700.HK"],
        completedRuns: 4,
        failedRuns: 0,
        startedAt: Date.now() - 60_000,
        lastError: null,
      }),
    );
    render(<OvernightDock />);
    fireEvent.click(screen.getByTestId("overnight-dock-toggle-btn"));
    expect(screen.getByTestId("overnight-dock")).toBeInTheDocument();
    expect(
      screen.queryByTestId("overnight-dock-failure-recovery-strip"),
    ).toBeNull();
    expect(
      screen.queryByTestId("overnight-dock-settings-recovery-link"),
    ).toBeNull();
    expect(
      screen.queryByTestId("overnight-dock-copy-failures-btn"),
    ).toBeNull();
  });

  // 13
  it("13. renders solid rose recovery strip with label · hint, non-nested Settings -> link, and Copy Failures pill on offline failure", () => {
    mockStatus(
      makeStatus({
        running: false,
        mode: "once",
        label: "Overnight Core Desk",
        tickers: ["NVDA", "0700.HK"],
        completedRuns: 1,
        failedRuns: 2,
        startedAt: 1_760_000_000_000,
        lastError:
          "HTTP 503 Service Unavailable: Cannot connect to local engine (Ollama connection refused on 127.0.0.1:11434)",
      }),
    );

    render(<OvernightDock />);

    const strip = screen.getByTestId("overnight-dock-failure-recovery-strip");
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
      "overnight-dock-settings-recovery-link",
    );
    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.closest("button")).toBeNull();

    const copyBtn = within(strip).getByTestId(
      "overnight-dock-copy-failures-btn",
    );
    expect(copyBtn.tagName).toBe("BUTTON");
    expect(copyBtn).toHaveTextContent("Copy Failures");
    expect(copyBtn.closest("a")).toBeNull();
    expect(settingsLink.parentElement).toBe(copyBtn.parentElement);
  });

  // 14
  it("14. shows overnight-dock-settings-recovery-link when showSettings=true and omits it when showSettings=false (generic error)", () => {
    // 1. Auth error -> showSettings=true
    mockStatus(
      makeStatus({
        running: false,
        mode: "once",
        tickers: ["0700.HK"],
        completedRuns: 0,
        failedRuns: 1,
        startedAt: 1_760_000_001_000,
        lastError: "HTTP 401 Unauthorized: invalid API key",
      }),
    );
    const authView = render(<OvernightDock />);
    const authStrip = screen.getByTestId(
      "overnight-dock-failure-recovery-strip",
    );
    expect(authStrip).toHaveAttribute("data-diagnosis-category", "auth");
    expect(authStrip).toHaveTextContent(
      "Invalid API key · Verify your provider key in Settings.",
    );
    expect(
      within(authStrip).getByTestId("overnight-dock-settings-recovery-link"),
    ).toHaveAttribute("href", "/settings");
    expect(
      within(authStrip).getByTestId("overnight-dock-copy-failures-btn"),
    ).toBeInTheDocument();
    authView.unmount();

    // 2. Generic failure (failedRuns > 0, no provider error) -> showSettings=false
    mockStatus(
      makeStatus({
        running: false,
        mode: "once",
        tickers: ["NVDA", "0700.HK"],
        completedRuns: 1,
        failedRuns: 1,
        startedAt: 1_760_000_002_000,
        lastError: "Unexpected JSON schema mismatch",
      }),
    );
    render(<OvernightDock />);
    const genericStrip = screen.getByTestId(
      "overnight-dock-failure-recovery-strip",
    );
    expect(genericStrip).toHaveAttribute("data-diagnosis-category", "generic");
    expect(genericStrip).toHaveTextContent(
      "Batch failed · Check engine health and retry failed stocks.",
    );
    expect(
      within(genericStrip).queryByTestId(
        "overnight-dock-settings-recovery-link",
      ),
    ).toBeNull();
    expect(
      within(genericStrip).getByTestId("overnight-dock-copy-failures-btn"),
    ).toBeInTheDocument();
  });

  // 15
  it("15. Copy Failures copies privacy-safe Markdown, plays tick, switches to solid emerald single-SVG Copied for 2s, and resets", async () => {
    const failedStatus = makeStatus({
      running: false,
      mode: "once",
      label: "US + HK Night Sweep",
      tickers: ["NVDA", "0700.HK"],
      completedRuns: 1,
      failedRuns: 2,
      startedAt: 1_760_000_003_000,
      lastError: "HTTP 503 Ollama offline",
    });
    mockStatus(failedStatus);

    render(<OvernightDock />);
    const copyBtn = screen.getByTestId("overnight-dock-copy-failures-btn");
    expect(copyBtn).toHaveTextContent("Copy Failures");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(
      buildOvernightFailureMarkdown(failedStatus),
    );
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    // Solid emerald single-SVG <Check /> Copied state with zero literal checkmark
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveAttribute(
      "aria-label",
      "Copied overnight failure diagnostics",
    );
    expect(copyBtn.textContent).not.toContain(SINGLE_CHECK_GLYPH);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn).toHaveClass(
      "border-emerald-600",
      "bg-emerald-600",
      "text-white",
    );

    // Still Copied at 1999ms, resets cleanly at 2000ms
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
      "Copy overnight failure diagnostics as Markdown",
    );
  });

  // 16
  it("16. handles clipboard rejection and false return safely without throwing, flipping to Copied, or playing tick", async () => {
    mockStatus(
      makeStatus({
        running: false,
        mode: "once",
        tickers: ["NVDA"],
        completedRuns: 0,
        failedRuns: 1,
        startedAt: 1_760_000_004_000,
        lastError: "HTTP 429 rate limit exceeded",
      }),
    );

    render(<OvernightDock />);
    const copyBtn = screen.getByTestId("overnight-dock-copy-failures-btn");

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
  it("17. cleans up 2000ms timer on unmount, isolates state from Copy Summary, and resets cleanly on new session", async () => {
    const firstSession = makeStatus({
      running: false,
      mode: "once",
      tickers: ["NVDA", "0700.HK"],
      completedRuns: 1,
      failedRuns: 1,
      startedAt: 1_760_000_005_000,
      lastError: "HTTP 504 gateway timeout",
    });
    mockStatus(firstSession);

    const { rerender, unmount } = render(<OvernightDock />);
    const copyFailuresBtn = screen.getByTestId(
      "overnight-dock-copy-failures-btn",
    );
    const copySummaryBtn = screen.getByTestId("overnight-dock-copy-btn");

    vi.useFakeTimers();

    // Clicking Copy Failures does NOT affect Copy Summary
    await act(async () => {
      fireEvent.click(copyFailuresBtn);
      await Promise.resolve();
    });
    expect(copyFailuresBtn).toHaveTextContent("Copied");
    expect(copySummaryBtn).toHaveTextContent("Copy Summary");

    // New session signature resets Copied state from pure render derivation
    mockStatus(
      makeStatus({
        ...firstSession,
        startedAt: 1_760_000_099_000,
        lastError: "HTTP 503 Ollama offline",
      }),
    );
    rerender(<OvernightDock />);
    expect(
      screen.getByTestId("overnight-dock-copy-failures-btn"),
    ).toHaveTextContent("Copy Failures");

    // Click again then unmount before 2000ms -> clears timeout without throwing
    await act(async () => {
      fireEvent.click(screen.getByTestId("overnight-dock-copy-failures-btn"));
      await Promise.resolve();
    });
    expect(
      screen.getByTestId("overnight-dock-copy-failures-btn"),
    ).toHaveTextContent("Copied");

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
  it("18. renders mobile 390x844 safe wrapping and print-hidden recovery actions during active mixed running + failed sessions", () => {
    mockStatus(
      makeStatus({
        running: true,
        mode: "loop",
        tickers: ["NVDA", "0700.HK"],
        currentTicker: "0700.HK",
        currentIndex: 1,
        cycle: 2,
        completedRuns: 2,
        failedRuns: 1,
        startedAt: Date.now() - 35_000,
        lastError: "HTTP 503 Ollama offline",
      }),
    );

    render(<OvernightDock />);

    // Existing error banner preserved alongside new recovery strip
    expect(screen.getByTestId("overnight-dock-error")).toHaveTextContent(
      "HTTP 503 Ollama offline",
    );

    const strip = screen.getByTestId("overnight-dock-failure-recovery-strip");
    expect(strip).toHaveClass("min-w-0", "max-w-full");
    expect(strip).toHaveTextContent(
      "Engine offline · Start Ollama or switch provider in Settings.",
    );

    const copyBtn = within(strip).getByTestId(
      "overnight-dock-copy-failures-btn",
    );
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
      "overnight-dock-settings-recovery-link",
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
  it("19. static 13-Layer CI Fortress, React effect, and privacy audit on OvernightDock.tsx and this 362nd test suite", () => {
    const rawDock = fs.readFileSync(OVERNIGHT_DOCK_PATH, "utf8");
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

    // Zero non-scrim /NN Tailwind alpha utilities in OvernightDock.tsx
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
      ["OvernightDock.tsx", rawDock],
      ["overnight-dock-failure-recovery-and-copy.test.tsx", selfRaw],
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
  it("20. rendered DOM 13-Layer CI Fortress audit across offline, Copied solid emerald, and generic states (US + HKEX)", async () => {
    // State A: US + HKEX offline batch -> resting & solid emerald Copied state
    mockStatus(
      makeStatus({
        running: false,
        mode: "once",
        label: "US + HKEX Night Batch",
        tickers: ["NVDA", "0700.HK"],
        completedRuns: 1,
        failedRuns: 2,
        startedAt: 1_760_000_010_000,
        lastError: "HTTP 503 Ollama offline",
      }),
    );

    const offlineView = render(<OvernightDock />);
    const dock = screen.getByTestId("overnight-dock");
    expect(
      within(dock).getByTestId("overnight-dock-failure-recovery-strip"),
    ).toBeInTheDocument();
    assertDomThirteenLayerClean(offlineView.container);

    const copyBtn = within(dock).getByTestId(
      "overnight-dock-copy-failures-btn",
    );
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");
    assertDomThirteenLayerClean(offlineView.container);
    offlineView.unmount();

    // State B: generic failed overnight batch (showSettings=false)
    mockStatus(
      makeStatus({
        running: false,
        mode: "once",
        tickers: ["0700.HK"],
        completedRuns: 0,
        failedRuns: 1,
        startedAt: 1_760_000_020_000,
        lastError: "Unexpected parser mismatch",
      }),
    );
    const genericView = render(<OvernightDock />);
    expect(
      screen.getByTestId("overnight-dock-failure-recovery-strip"),
    ).toBeInTheDocument();
    assertDomThirteenLayerClean(genericView.container);
  });
});
