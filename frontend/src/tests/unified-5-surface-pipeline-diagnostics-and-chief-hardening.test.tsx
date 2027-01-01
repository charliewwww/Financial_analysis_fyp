/**
 * MarketPulse Historic Milestone Cycle 245 — Track 245B (364th Vitest Suite — EXACTLY 20 tests):
 *
 * - Block 1 — Backend `chief_strategist.py` Static Contracts (4 tests):
 *   1. Imports `_canonicalize_ticker` & `_is_valid_price` from `prediction_resolver`
 *      and canonicalizes tickers across `generate_verdict`, `_persist_verdict`,
 *      `_live_entry_price`, and `_price_for_ticker`.
 *   2. Defines hardened `_clamp_conviction(value, default=3)` and
 *      `_clamp_confidence(value, default=0.5)` rejecting `bool`/`NaN`/`+/-Inf`
 *      and clamping strictly into `[1, 5]` and `[0.0, 1.0]`.
 *   3. Wires `_clamp_conviction`, `_clamp_confidence`, `_optional_float`, and
 *      `_is_valid_price` on `price_at_verdict` / `target_price` / `stop_price`
 *      inside `generate_verdict` & `_persist_verdict`.
 *   4. Verifies `backend/tests/test_chief_strategist_hardening.py` exists with
 *      EXACTLY 5 pytest test functions covering all Track 245B invariants.
 *
 * - Block 2 — Unified 5-Surface Pipeline Diagnostics Parity Matrix (10 tests):
 *   5. Engine Offline parity (`ECONNREFUSED`) across all 5 surfaces (`NVDA` + `0700.HK`).
 *   6. Engine Offline parity (`503` & `Ollama`) across all 5 surfaces.
 *   7. Invalid API Key parity (`401` & `403`) across all 5 surfaces.
 *   8. Rate Limit parity (`429`) across all 5 surfaces.
 *   9. Model Timeout parity (`504`) across all 5 surfaces.
 *  10. Zero-failure / empty / generic fallback parity across all 5 surfaces.
 *  11. Privacy-safe secret & local-path redaction in `buildBatchFailureReportMarkdown` (`NVDA` + `0700.HK`).
 *  12. Privacy-safe secret & local-path redaction in `buildRunDockFailureMarkdown` (`NVDA` + `0700.HK`).
 *  13. Privacy-safe secret & local-path redaction in `buildOvernightFailureMarkdown` (`NVDA` + `0700.HK`).
 *  14. Dual-market US (`NVDA`) & HKEX (`0700.HK`) Markdown parity across
 *      `buildPipelineTrustMarkdown` & `buildPipelineRunTraceMarkdown`.
 *
 * - Block 3 — Unified 5-Surface 13-Layer CI Fortress & Privacy Guard (6 tests):
 *  15. Layers 1–5 (`0` `.al-glass`, `0` `backdrop-blur`/`backdrop-filter`, `0` color-mix,
 *      `0` `/10|/15|/20` & `dark:bg-*-950/`) across all 5 pipeline components.
 *  16. Layers 6–12 (`0` bracketed `[...]/NN` alpha & `0` non-scrim `/NN` alpha) across all 5 components.
 *  17. Layer 13a (`0` functional alpha `rgb-a` / `hsl-a` calls) across all 5 pipeline components & this suite.
 *  18. Layers 13b & 13c (`0` 8-digit/4-digit hex-alpha & `0` CSS Color Level 4
 *      slash-alpha) across all 5 pipeline components & this suite.
 *  19. Solid Light/Dark editorial craft, `'use client'` directives, & `0` duplicate
 *      checkmarks across all 5 pipeline components.
 *  20. Privacy & hygiene guard (`0` private handles, `0` local host paths, `0` duplicate
 *      checkmarks) across all 5 pipeline components, Track 245B backend files, & this suite.
 */

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildBatchFailureReportMarkdown,
  deriveBatchFailureHint,
  deriveBatchTopFailure,
  type BatchProgressView,
} from "@/components/BatchProgress";
import {
  buildOvernightFailureMarkdown,
  diagnoseOvernightFailures,
  type OvernightFailureBatchInput,
} from "@/components/overnight/OvernightDock";
import {
  buildPipelineRunTraceMarkdown,
  classifyClientPipelineError,
  diagnoseTriggerError,
} from "@/components/PipelineRunner";
import {
  buildPipelineTrustMarkdown,
  classifyTrustRetryError,
} from "@/components/PipelineTrustBar";
import {
  buildRunDockFailureMarkdown,
  classifyDockFailureError,
  diagnoseRunDockFailures,
} from "@/components/RunProgressDock";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
  RunSummary,
} from "@/types/api";

// ── File Paths & Permanent 13-Layer CI Fortress Patterns ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const FRONTEND_ROOT = path.resolve(SRC_ROOT, "..");
const REPO_ROOT = path.resolve(FRONTEND_ROOT, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const CHIEF_STRATEGIST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "chief_strategist.py",
);
const CHIEF_STRATEGIST_HARDENING_TEST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_chief_strategist_hardening.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "unified-5-surface-pipeline-diagnostics-and-chief-hardening.test.tsx",
);

const FIVE_PIPELINE_SURFACES = [
  {
    name: "PipelineTrustBar.tsx",
    filePath: path.join(COMPONENTS_ROOT, "PipelineTrustBar.tsx"),
  },
  {
    name: "PipelineRunner.tsx",
    filePath: path.join(COMPONENTS_ROOT, "PipelineRunner.tsx"),
  },
  {
    name: "BatchProgress.tsx",
    filePath: path.join(COMPONENTS_ROOT, "BatchProgress.tsx"),
  },
  {
    name: "RunProgressDock.tsx",
    filePath: path.join(COMPONENTS_ROOT, "RunProgressDock.tsx"),
  },
  {
    name: "overnight/OvernightDock.tsx",
    filePath: path.join(COMPONENTS_ROOT, "overnight", "OvernightDock.tsx"),
  },
] as const;

// Layers 1–13 Fortress Regexes (constructed dynamically where needed so suite itself stays 100% clean)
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
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const LAYER_12B_ANY_BG_BORDER_RING_DIVIDE_ALPHA_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,2})\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rgba", "hsla"].join("|")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

// Dynamically assembled privacy & hygiene tokens
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

// Dynamically assembled synthetic leak fixtures for redaction tests
const SYNTHETIC_WIN_SECRET_PATH = [
  "C:",
  ["Us", "ers"].join(""),
  "analyst-demo",
  "marketpulse",
  ".env",
].join("\\");
const SYNTHETIC_MAC_SECRET_PATH = [
  "",
  ["Us", "ers"].join(""),
  "analyst-demo",
  "workspace",
  "config.json",
].join("/");
const SYNTHETIC_LINUX_SECRET_PATH = [
  "",
  ["ho", "me"].join(""),
  "analyst-demo",
  "secrets.yaml",
].join("/");
const SYNTHETIC_SK_KEY = ["sk", "proj", "Alpha9876543210Secret"].join("-");
const SYNTHETIC_BEARER = ["Bearer", "tok_live_9988776655443322"].join(" ");
const SYNTHETIC_API_KEY_ASSIGN = [
  "api_key",
  "mp_secret_1234567890",
].join("=");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

const DEFAULT_BATCH_PREFLIGHT = {
  stocks: 3,
  analysts: 4,
  runs: 12,
  eta_seconds: 90,
  estimated_cost_usd: 0.04,
  note: "Ready to run",
  exempt_from_daily_quota: false,
  exempt_from_active_cap: false,
};

function makeFailedBatch(
  errorMsg: string,
  tickers: string[] = ["NVDA", "0700.HK"],
): BatchProgressView {
  return {
    id: "batch-245b-01",
    status: "failed",
    stock_count: tickers.length + 1,
    running_count: 0,
    done_count: 1,
    skipped_count: 0,
    failed_count: tickers.length,
    eta_seconds: null,
    spend_usd: 0.04,
    preflight: DEFAULT_BATCH_PREFLIGHT,
    digest: [],
    failures: tickers.map((ticker) => ({ ticker, error: errorMsg })),
    items: [
      {
        ticker: "MSFT",
        status: "done",
        error: null,
      },
      ...tickers.map((ticker) => ({
        ticker,
        status: "failed",
        error: errorMsg,
      })),
    ],
  };
}

function makeFailedRuns(
  errorMsg: string,
  tickers: string[] = ["NVDA", "0700.HK"],
): RunSummary[] {
  return tickers.map((ticker, idx) => ({
    run_id: `run-245b-${idx + 1}`,
    ticker,
    sector_id: ticker.endsWith(".HK") ? "hk_tech" : "ai_semiconductors",
    agent_id: idx + 1,
    agent_name: idx === 0 ? "Supply Chain Analyst" : "Value Analyst",
    status: "failed",
    current_node: "analyze",
    error: errorMsg,
    created_at: "2026-12-25T10:00:00Z",
    started_at: "2026-12-25T10:00:01Z",
    finished_at: "2026-12-25T10:00:12Z",
    signal_card_id: null,
  }));
}

function makeFailedOvernightBatch(
  errorMsg: string,
  tickers: string[] = ["NVDA", "0700.HK"],
): OvernightFailureBatchInput {
  return {
    id: "overnight-245b-01",
    running: false,
    status: "failed",
    mode: "once",
    tickers,
    completedRuns: 1,
    failedRuns: tickers.length,
    skippedCount: 0,
    items: [
      { ticker: "MSFT", status: "done", error: null },
      ...tickers.map((ticker) => ({
        ticker,
        status: "failed",
        error: errorMsg,
      })),
    ],
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — BACKEND `chief_strategist.py` STATIC CONTRACTS (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend chief_strategist.py Static Contracts (4 tests)", () => {
  const serviceSource = fs.readFileSync(CHIEF_STRATEGIST_PY_PATH, "utf8");

  // 1
  it("1. imports _canonicalize_ticker and _is_valid_price from prediction_resolver and canonicalizes tickers on verdict entry points", () => {
    expect(serviceSource).toMatch(
      /from\s+app\.services\.prediction_resolver\s+import\s+[\s\S]*_canonicalize_ticker[\s\S]*_is_valid_price/,
    );
    expect(serviceSource).toContain("symbol = _canonicalize_ticker(ticker)");
    expect(serviceSource).toContain("canonical = _canonicalize_ticker(symbol)");
    expect(serviceSource).toContain(
      'canonical_symbol = _canonicalize_ticker(symbol) or str(symbol or "").strip().upper()',
    );
  });

  // 2
  it("2. defines _clamp_conviction and _clamp_confidence rejecting bool/NaN/+/-Inf and clamping strictly to [1, 5] and [0.0, 1.0]", () => {
    expect(serviceSource).toMatch(
      /def\s+_clamp_conviction\s*\(\s*value:\s*Any,\s*default:\s*int\s*=\s*3\s*\)\s*->\s*int:/,
    );
    expect(serviceSource).toMatch(
      /def\s+_clamp_confidence\s*\(\s*value:\s*Any,\s*default:\s*float\s*=\s*0\.5\s*\)\s*->\s*float:/,
    );
    expect(serviceSource).toContain("import math");
    expect(serviceSource).toContain("isinstance(value, bool)");
    expect(serviceSource).toContain("math.isfinite(number)");
    expect(serviceSource).toContain("max(1, min(5, int(round(number))))");
    expect(serviceSource).toContain("max(0.0, min(1.0, number))");
  });

  // 3
  it("3. wires _clamp_conviction, _clamp_confidence, and _is_valid_price across generate_verdict and _persist_verdict", () => {
    expect(serviceSource).toContain(
      'conviction=_clamp_conviction(data.get("conviction"))',
    );
    expect(serviceSource).toContain("_clamp_confidence(raw_prob)");
    expect(serviceSource).toContain("_clamp_confidence(card.confidence, default=0.0)");
    expect(serviceSource).toContain(
      "safe_price = float(price) if _is_valid_price(price) else None",
    );
    expect(serviceSource).toContain('"price_at_verdict": safe_price');
    expect(serviceSource).toContain(
      "target_price=raw_target if _is_valid_price(raw_target) else None",
    );
    expect(serviceSource).toContain(
      "stop_price=raw_stop if _is_valid_price(raw_stop) else None",
    );
  });

  // 4
  it("4. verifies backend/tests/test_chief_strategist_hardening.py exists with EXACTLY 5 pytest test functions", () => {
    expect(fs.existsSync(CHIEF_STRATEGIST_HARDENING_TEST_PY_PATH)).toBe(true);
    const testSource = fs.readFileSync(
      CHIEF_STRATEGIST_HARDENING_TEST_PY_PATH,
      "utf8",
    );
    const testDefs = testSource.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm);
    expect(testDefs).not.toBeNull();
    expect(testDefs).toHaveLength(5);

    expect(testSource).toContain("_clamp_conviction");
    expect(testSource).toContain("_clamp_confidence");
    expect(testSource).toContain("_extract_json_object");
    expect(testSource).toContain("0700.HK");
    expect(testSource).toContain("_sanitize_verdict_text");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — UNIFIED 5-SURFACE PIPELINE DIAGNOSTICS PARITY MATRIX (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Unified 5-Surface Pipeline Diagnostics Parity Matrix (10 tests)", () => {
  // 5
  it("5. Engine Offline parity (ECONNREFUSED): all 5 surfaces classify local connection refusal consistently across NVDA & 0700.HK", () => {
    const errText =
      "ConnectError: [Errno 111] ECONNREFUSED 127.0.0.1:11434 — cannot connect to local engine";

    // Surface 1: PipelineTrustBar
    const trustDiag = classifyTrustRetryError(errText);
    expect(trustDiag.category).toBe("offline");
    expect(trustDiag.showSettingsLink).toBe(true);
    expect(trustDiag.message).toMatch(/engine offline/i);

    // Surface 2: PipelineRunner
    const runnerDiag = classifyClientPipelineError(errText);
    expect(runnerDiag.label).toBe("Engine offline");
    expect(runnerDiag.hint).toMatch(/ollama|settings/i);
    const triggerDiag = diagnoseTriggerError(new Error(errText));
    expect(triggerDiag.classified).toBe(true);
    expect(triggerDiag.label).toBe("Engine offline");

    // Surface 3: BatchProgress
    const batchDiag = deriveBatchTopFailure(makeFailedBatch(errText));
    expect(batchDiag).not.toBeNull();
    expect(batchDiag?.category).toBe("provider_offline");
    expect(batchDiag?.showSettings).toBe(true);
    expect(deriveBatchFailureHint(makeFailedBatch(errText))).toMatch(
      /engine offline/i,
    );

    // Surface 4: RunProgressDock
    const dockDiag = diagnoseRunDockFailures(makeFailedRuns(errText));
    expect(dockDiag).not.toBeNull();
    expect(dockDiag?.category).toBe("offline");
    expect(dockDiag?.showSettings).toBe(true);
    expect(classifyDockFailureError(errText).category).toBe("engine_offline");

    // Surface 5: OvernightDock
    const overnightDiag = diagnoseOvernightFailures(
      makeFailedOvernightBatch(errText),
    );
    expect(overnightDiag).not.toBeNull();
    expect(overnightDiag?.category).toBe("offline");
    expect(overnightDiag?.showSettings).toBe(true);
  });

  // 6
  it("6. Engine Offline parity (503 & Ollama): all 5 surfaces classify 503 Service Unavailable & Ollama unreachable consistently", () => {
    const http503Offline =
      "HTTP 503 Service Unavailable — engine offline (provider unreachable)";
    const ollamaDown = "Ollama daemon is not running on local port";

    for (const sample of [http503Offline, ollamaDown]) {
      expect(classifyTrustRetryError(sample).category).toBe("offline");
      expect(classifyClientPipelineError(sample).label).toBe("Engine offline");
      expect(
        deriveBatchTopFailure(makeFailedBatch(sample))?.category,
      ).toBe("provider_offline");
      expect(
        diagnoseRunDockFailures(makeFailedRuns(sample))?.category,
      ).toBe("offline");
      expect(
        diagnoseOvernightFailures(makeFailedOvernightBatch(sample))?.category,
      ).toBe("offline");
    }

    // Explicit HTTP 503 status-code trigger diagnosis on PipelineRunner
    const apiErr503 = Object.assign(new Error("Upstream unavailable"), {
      status: 503,
    });
    expect(diagnoseTriggerError(apiErr503).label).toBe("Engine offline");
  });

  // 7
  it("7. Invalid API Key parity (401 / 403): all 5 surfaces classify auth failures consistently with Settings recovery", () => {
    const authSamples = [
      "HTTP 401 Unauthorized: invalid_api_key provided",
      "HTTP 403 Forbidden: API key authentication failed",
    ];

    for (const sample of authSamples) {
      const trustDiag = classifyTrustRetryError(sample);
      expect(trustDiag.category).toBe("auth");
      expect(trustDiag.showSettingsLink).toBe(true);

      const runnerDiag = classifyClientPipelineError(sample);
      expect(runnerDiag.label).toBe("Invalid API key");
      expect(runnerDiag.hint).toMatch(/settings/i);

      const batchDiag = deriveBatchTopFailure(makeFailedBatch(sample));
      expect(batchDiag?.category).toBe("auth");
      expect(batchDiag?.showSettings).toBe(true);

      const dockDiag = diagnoseRunDockFailures(makeFailedRuns(sample));
      expect(dockDiag?.category).toBe("auth");
      expect(dockDiag?.showSettings).toBe(true);

      const overnightDiag = diagnoseOvernightFailures(
        makeFailedOvernightBatch(sample),
      );
      expect(overnightDiag?.category).toBe("auth");
      expect(overnightDiag?.showSettings).toBe(true);
    }

    const apiErr401 = Object.assign(new Error("Request rejected"), {
      status: 401,
    });
    expect(diagnoseTriggerError(apiErr401).label).toBe("Invalid API key");
  });

  // 8
  it("8. Rate Limit parity (429): all 5 surfaces classify 429 / Too Many Requests consistently with backoff or model-switch hint", () => {
    const rateLimitMsg = "HTTP 429 Too Many Requests: rate limit exceeded";

    const trustDiag = classifyTrustRetryError(rateLimitMsg);
    expect(trustDiag.category).toBe("rate_limit");
    expect(trustDiag.message).toMatch(/rate limit/i);

    const runnerDiag = classifyClientPipelineError(rateLimitMsg);
    expect(runnerDiag.label).toBe("Rate limit");
    expect(
      diagnoseTriggerError(
        Object.assign(new Error("Slow down"), { status: 429 }),
      ).label,
    ).toBe("Rate limit");

    const batchDiag = deriveBatchTopFailure(makeFailedBatch(rateLimitMsg));
    expect(batchDiag?.category).toBe("rate_limit");
    expect(deriveBatchFailureHint(makeFailedBatch(rateLimitMsg))).toMatch(
      /rate limit/i,
    );

    const dockDiag = diagnoseRunDockFailures(makeFailedRuns(rateLimitMsg));
    expect(dockDiag?.category).toBe("rate_limit");
    expect(classifyDockFailureError(rateLimitMsg).category).toBe("rate_limit");

    const overnightDiag = diagnoseOvernightFailures(
      makeFailedOvernightBatch(rateLimitMsg),
    );
    expect(overnightDiag?.category).toBe("rate_limit");
    expect(overnightDiag?.hint).toMatch(/wait|model/i);
  });

  // 9
  it("9. Model Timeout parity (504): all 5 surfaces classify 504 Gateway Timeout consistently with Settings recovery", () => {
    const timeoutMsg = "HTTP 504 Gateway Timeout — upstream model timed out";

    const trustDiag = classifyTrustRetryError(timeoutMsg);
    expect(trustDiag.category).toBe("timeout");
    expect(trustDiag.showSettingsLink).toBe(true);

    const runnerDiag = classifyClientPipelineError(timeoutMsg);
    expect(runnerDiag.label).toBe("Timeout");
    expect(
      diagnoseTriggerError(
        Object.assign(new Error("Gateway error"), { status: 504 }),
      ).label,
    ).toBe("Timeout");

    const batchDiag = deriveBatchTopFailure(makeFailedBatch(timeoutMsg));
    expect(batchDiag?.category).toBe("timeout");
    expect(batchDiag?.showSettings).toBe(true);

    const dockDiag = diagnoseRunDockFailures(makeFailedRuns(timeoutMsg));
    expect(dockDiag?.category).toBe("timeout");
    expect(dockDiag?.showSettings).toBe(true);
    expect(classifyDockFailureError(timeoutMsg).category).toBe("timeout");

    const overnightDiag = diagnoseOvernightFailures(
      makeFailedOvernightBatch(timeoutMsg),
    );
    expect(overnightDiag?.category).toBe("timeout");
    expect(overnightDiag?.showSettings).toBe(true);
  });

  // 10
  it("10. Zero-failure & generic fallback parity: clean batches/runs return null/empty cleanly and generic fallbacks never leak raw stack jargon", () => {
    const cleanBatch: BatchProgressView = {
      id: "batch-clean-245b",
      status: "completed",
      stock_count: 2,
      running_count: 0,
      done_count: 2,
      skipped_count: 0,
      failed_count: 0,
      eta_seconds: null,
      spend_usd: 0.02,
      preflight: DEFAULT_BATCH_PREFLIGHT,
      digest: [],
      failures: [],
      items: [
        { ticker: "NVDA", status: "done", error: null },
        { ticker: "0700.HK", status: "done", error: null },
      ],
    };
    const cleanRuns: RunSummary[] = [
      {
        run_id: "run-clean-1",
        ticker: "NVDA",
        sector_id: "ai_semiconductors",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        status: "completed",
        current_node: "done",
        error: null,
        created_at: "2026-12-25T10:00:00Z",
        started_at: "2026-12-25T10:00:01Z",
        finished_at: "2026-12-25T10:00:15Z",
        signal_card_id: 101,
      },
    ];
    const cleanOvernight: OvernightFailureBatchInput = {
      id: "overnight-clean-1",
      running: false,
      status: "completed",
      completedRuns: 2,
      failedRuns: 0,
      skippedCount: 0,
      items: [
        { ticker: "NVDA", status: "done", error: null },
        { ticker: "0700.HK", status: "done", error: null },
      ],
    };

    expect(deriveBatchTopFailure(cleanBatch)).toBeNull();
    expect(diagnoseRunDockFailures(cleanRuns)).toBeNull();
    expect(buildRunDockFailureMarkdown(cleanRuns)).toBe("");
    expect(diagnoseOvernightFailures(cleanOvernight)).toBeNull();
    expect(buildOvernightFailureMarkdown(cleanOvernight)).toBe("");

    // Generic fallback behavior on empty / unrecognized inputs
    expect(classifyTrustRetryError("").category).toBe("generic");
    expect(classifyClientPipelineError("").label).toBe("Run failed");
    const stackFallback = diagnoseTriggerError(
      new Error("Traceback (most recent call last): HTTP 500 internal error"),
    );
    expect(stackFallback.classified).toBe(false);
    expect(stackFallback.message).toBe("Could not queue the run.");
  });

  // 11
  it("11. Privacy-safe secret & local-path redaction in buildBatchFailureReportMarkdown (NVDA & 0700.HK)", () => {
    const leakyWinError = `HTTP 401 loading ${SYNTHETIC_WIN_SECRET_PATH} with ${SYNTHETIC_SK_KEY} and ${SYNTHETIC_BEARER}`;
    const leakyPosixError = `HTTP 401 reading ${SYNTHETIC_MAC_SECRET_PATH} (${SYNTHETIC_API_KEY_ASSIGN}) from ${SYNTHETIC_LINUX_SECRET_PATH}`;

    const batch: BatchProgressView = {
      id: "batch-redact-245b",
      status: "failed",
      stock_count: 3,
      running_count: 0,
      done_count: 1,
      skipped_count: 0,
      failed_count: 2,
      eta_seconds: null,
      spend_usd: 0.03,
      preflight: DEFAULT_BATCH_PREFLIGHT,
      digest: [],
      failures: [
        { ticker: "NVDA", error: leakyWinError },
        { ticker: "0700.HK", error: leakyPosixError },
      ],
      items: [
        { ticker: "MSFT", status: "done", error: null },
        { ticker: "NVDA", status: "failed", error: leakyWinError },
        { ticker: "0700.HK", status: "failed", error: leakyPosixError },
      ],
    };

    const md = buildBatchFailureReportMarkdown(batch);
    expect(md).toContain("# MarketPulse Batch Failure Report");
    expect(md).toContain("**NVDA**");
    expect(md).toContain("**0700.HK**");
    expect(md).toContain("[redacted-path]");
    expect(md).toContain("[redacted-secret]");
    expect(md).not.toContain(SYNTHETIC_WIN_SECRET_PATH);
    expect(md).not.toContain(SYNTHETIC_MAC_SECRET_PATH);
    expect(md).not.toContain(SYNTHETIC_LINUX_SECRET_PATH);
    expect(md).not.toContain(SYNTHETIC_SK_KEY);
    expect(md).not.toContain(SYNTHETIC_BEARER);
    expect(md).not.toContain(SYNTHETIC_API_KEY_ASSIGN);
  });

  // 12
  it("12. Privacy-safe secret & local-path redaction in buildRunDockFailureMarkdown (NVDA & 0700.HK)", () => {
    const runs: RunSummary[] = [
      {
        ...makeFailedRuns("", ["NVDA"])[0],
        error: `HTTP 401 Unauthorized reading ${SYNTHETIC_WIN_SECRET_PATH} (${SYNTHETIC_SK_KEY})`,
      },
      {
        ...makeFailedRuns("", ["0700.HK"])[0],
        run_id: "run-245b-hk-2",
        error: `HTTP 403 Forbidden using ${SYNTHETIC_BEARER} at ${SYNTHETIC_MAC_SECRET_PATH} & ${SYNTHETIC_LINUX_SECRET_PATH}`,
      },
    ];

    const md = buildRunDockFailureMarkdown(runs);
    expect(md).toContain("# MarketPulse Run Failure Diagnostics");
    expect(md).toContain("**NVDA: 1 failed**");
    expect(md).toContain("**0700.HK: 1 failed**");
    expect(md).toContain("Invalid API key");
    expect(md).toContain("[redacted-path]");
    expect(md).toContain("[redacted-secret]");
    expect(md).not.toContain(SYNTHETIC_WIN_SECRET_PATH);
    expect(md).not.toContain(SYNTHETIC_MAC_SECRET_PATH);
    expect(md).not.toContain(SYNTHETIC_LINUX_SECRET_PATH);
    expect(md).not.toContain(SYNTHETIC_SK_KEY);
    expect(md).not.toContain(SYNTHETIC_BEARER);
  });

  // 13
  it("13. Privacy-safe secret & local-path redaction in buildOvernightFailureMarkdown (NVDA & 0700.HK)", () => {
    const overnight: OvernightFailureBatchInput = {
      id: "overnight-redact-245b",
      running: false,
      status: "partial",
      completedRuns: 2,
      failedRuns: 2,
      skippedCount: 1,
      items: [
        {
          ticker: "NVDA",
          status: "failed",
          error: `503 offline loading ${SYNTHETIC_WIN_SECRET_PATH} with ${SYNTHETIC_SK_KEY}`,
        },
        {
          ticker: "0700.HK",
          status: "failed",
          error: `503 offline reading ${SYNTHETIC_LINUX_SECRET_PATH} (${SYNTHETIC_BEARER}, ${SYNTHETIC_API_KEY_ASSIGN})`,
        },
      ],
    };

    const md = buildOvernightFailureMarkdown(overnight);
    expect(md).toContain("# MarketPulse Overnight Failure Diagnostics");
    expect(md).toContain("2 completed · 2 failed · 1 skipped");
    expect(md).toContain("Engine offline");
    expect(md).toContain("**NVDA**");
    expect(md).toContain("**0700.HK**");
    expect(md).toContain("[redacted-path]");
    expect(md).toContain("[redacted-secret]");
    expect(md).not.toContain(SYNTHETIC_WIN_SECRET_PATH);
    expect(md).not.toContain(SYNTHETIC_LINUX_SECRET_PATH);
    expect(md).not.toContain(SYNTHETIC_SK_KEY);
    expect(md).not.toContain(SYNTHETIC_BEARER);
    expect(md).not.toContain(SYNTHETIC_API_KEY_ASSIGN);
  });

  // 14
  it("14. Dual-market US (NVDA) & HKEX (0700.HK) Markdown parity across buildPipelineTrustMarkdown & buildPipelineRunTraceMarkdown", () => {
    const usTrust: PipelineTrustSummary = {
      judgement_rate_pct: 94.5,
      judged_runs: 19,
      completed_runs: 20,
      directional_rate_pct: 85.0,
      directional_cards: 17,
      total_cards: 20,
      reliability_pct: 90.9,
      terminal_runs: 22,
      failed_runs: 2,
      active_runs: 0,
      accuracy_pct: 75.0,
      accuracy_correct: 9,
      accuracy_scored: 12,
      accuracy_pending: 4,
      avg_excess_return_pct: 1.8,
      top_failures: [
        {
          category: "offline",
          label: "Engine offline",
          count: 2,
          hint: "Start Ollama or switch provider in Settings.",
        },
      ],
      recent_failed_run_ids: ["r-us-1", "r-us-2"],
      recent_failed_tickers: ["NVDA", "MSFT"],
      provider_name: "ollama",
      provider_model: "qwen2.5:14b",
    };

    const hkTrust: PipelineTrustSummary = {
      ...usTrust,
      recent_failed_tickers: ["0700.HK", "9988.HK"],
      top_failures: [
        {
          category: "timeout",
          label: "Model timeout",
          count: 1,
          hint: "Retry or pick a faster model.",
        },
      ],
      failed_runs: 1,
    };

    const offlineHealth: PipelineHealthResponse = {
      ok: false,
      provider: "ollama",
      model: "qwen2.5:14b",
      latency_ms: 14,
      category: "offline",
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
    };

    const usMd = buildPipelineTrustMarkdown({
      trust: usTrust,
      health: offlineHealth,
      market: "us",
    });
    expect(usMd).toContain("## MarketPulse Pipeline Status (US)");
    expect(usMd).toContain("### Top Failure Breakdown");
    expect(usMd).toContain("**Affected Tickers:** NVDA, MSFT");
    expect(usMd).toContain("Offline · Ollama · qwen2.5:14b");

    const hkMd = buildPipelineTrustMarkdown({
      trust: hkTrust,
      health: { ...offlineHealth, ok: true, hint: "" },
      market: "hk",
    });
    expect(hkMd).toContain("## MarketPulse Pipeline Status (HKEX)");
    expect(hkMd).toContain("### Top Failure Breakdown");
    expect(hkMd).toContain("**Affected Tickers:** 0700.HK, 9988.HK");
    expect(hkMd).toContain("Ready · Ollama · qwen2.5:14b");

    const hkTraceMd = buildPipelineRunTraceMarkdown({
      runId: "run-trace-hk-245b",
      ticker: "0700.HK",
      status: "failed",
      progressPct: 60,
      stageStates: [
        { node: "fetch_data", status: "completed" },
        { node: "analyze", status: "failed" },
      ],
      durationsByNode: { fetch_data: 3.2 },
      spendLabel: "$0.01",
      error: "Engine offline — start Ollama or switch provider in Settings.",
    });
    expect(hkTraceMd).toContain("# MarketPulse Pipeline Run Trace — 0700.HK");
    expect(hkTraceMd).toContain("- **Status:** failed (60%)");
    expect(hkTraceMd).toContain("> **Error:** Engine offline");

    for (const md of [usMd, hkMd, hkTraceMd]) {
      expect(md).not.toContain(FORBIDDEN_WIN_PATH);
      expect(md).not.toContain(FORBIDDEN_MAC_PATH);
      expect(md).not.toContain(FORBIDDEN_HOME_PATH);
      expect(md.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — UNIFIED 5-SURFACE 13-LAYER CI FORTRESS & PRIVACY GUARD (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Unified 5-Surface 13-Layer CI Fortress & Privacy Guard (6 tests)", () => {
  const loadedSurfaces = FIVE_PIPELINE_SURFACES.map((entry) => {
    const raw = fs.readFileSync(entry.filePath, "utf8");
    return {
      ...entry,
      raw,
      stripped: stripCommentsPreserveLines(raw),
    };
  });

  // 15
  it("15. Layers 1–5: enforces 0 al-glass, 0 backdrop blur/filter, 0 color-mix, 0 /10|/15|/20 & dark-950 alpha across all 5 pipeline components", () => {
    expect(loadedSurfaces).toHaveLength(5);

    for (const surface of loadedSurfaces) {
      for (const content of [surface.stripped, surface.raw]) {
        expect(content, `${surface.name} .al-glass`).not.toMatch(AL_GLASS_RE);
        expect(content, `${surface.name} backdrop-blur`).not.toMatch(
          BACKDROP_BLUR_RE,
        );
        expect(content, `${surface.name} backdrop-filter`).not.toMatch(
          BACKDROP_FILTER_RE,
        );
        expect(content, `${surface.name} color-mix`).not.toMatch(COLOR_MIX_RE);
        expect(content, `${surface.name} /10|/15|/20`).not.toMatch(
          TRANSLUCENT_10_15_20_RE,
        );
        expect(content, `${surface.name} dark:bg-*-950/`).not.toMatch(
          DARK_950_TRANSLUCENT_RE,
        );
      }
    }
  });

  // 16
  it("16. Layers 6–12: enforces 0 bracketed [...]/NN alpha and 0 non-scrim bg/border/ring/divide /NN alpha across all 5 pipeline components", () => {
    for (const surface of loadedSurfaces) {
      expect(surface.stripped, `${surface.name} Layer 12A`).not.toMatch(
        LAYER_12A_BRACKET_ALPHA_RE,
      );
      expect(surface.raw, `${surface.name} Layer 12A raw`).not.toMatch(
        LAYER_12A_BRACKET_ALPHA_RE,
      );

      const badTokens: string[] = [];
      for (const line of surface.stripped.split(/\r?\n/)) {
        for (const match of line.matchAll(
          LAYER_12B_ANY_BG_BORDER_RING_DIVIDE_ALPHA_GLOBAL_RE,
        )) {
          const token = match[1] ?? "";
          if (!ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
            badTokens.push(token);
          }
        }
      }
      expect(badTokens, `${surface.name} Layer 12B`).toEqual([]);
    }
  });

  // 17
  it("17. Layer 13a: enforces strictly 0 functional rgba / hsla alpha calls across all 5 pipeline components and this 364th Vitest suite", () => {
    const selfRaw = fs.readFileSync(SELF_SUITE_PATH, "utf8");
    const targets = [
      ...loadedSurfaces.map((s) => ({
        name: s.name,
        raw: s.raw,
        stripped: s.stripped,
      })),
      {
        name: path.basename(SELF_SUITE_PATH),
        raw: selfRaw,
        stripped: stripCommentsPreserveLines(selfRaw),
      },
    ];

    for (const target of targets) {
      expect(target.stripped, `${target.name} Layer 13A stripped`).not.toMatch(
        LAYER_13A_RGBA_HSLA_RE,
      );
      expect(target.raw, `${target.name} Layer 13A raw`).not.toMatch(
        LAYER_13A_RGBA_HSLA_RE,
      );
    }
  });

  // 18
  it("18. Layers 13b & 13c: enforces 0 8-digit/4-digit hex-alpha and 0 CSS Color Level 4 slash-alpha across all 5 pipeline components and this suite", () => {
    const selfRaw = fs.readFileSync(SELF_SUITE_PATH, "utf8");
    const targets = [
      ...loadedSurfaces.map((s) => ({
        name: s.name,
        raw: s.raw,
        stripped: s.stripped,
      })),
      {
        name: path.basename(SELF_SUITE_PATH),
        raw: selfRaw,
        stripped: stripCommentsPreserveLines(selfRaw),
      },
    ];

    for (const target of targets) {
      expect(target.stripped, `${target.name} Layer 13B`).not.toMatch(
        LAYER_13B_HEX_ALPHA_RE,
      );
      expect(target.raw, `${target.name} Layer 13B raw`).not.toMatch(
        LAYER_13B_HEX_ALPHA_RE,
      );
      expect(target.stripped, `${target.name} Layer 13C`).not.toMatch(
        LAYER_13C_SLASH_ALPHA_RE,
      );
      expect(target.raw, `${target.name} Layer 13C raw`).not.toMatch(
        LAYER_13C_SLASH_ALPHA_RE,
      );
    }
  });

  // 19
  it("19. enforces solid Light/Dark editorial craft, 'use client' directives, and 0 duplicate checkmarks across all 5 pipeline components", () => {
    for (const surface of loadedSurfaces) {
      expect(surface.raw, `${surface.name} use client`).toMatch(
        /^\s*["']use client["'];?/,
      );
      expect(surface.raw, `${surface.name} Light solid surface`).toMatch(
        /\bbg-white\b/,
      );
      expect(surface.raw, `${surface.name} Dark solid surface`).toMatch(
        /\bdark:bg-\[#(?:161e2e|0f172a|1e293b)\]/,
      );
      expect(surface.raw, `${surface.name} duplicate checkmark`).not.toContain(
        DOUBLE_CHECK,
      );
    }
  });

  // 20
  it("20. enforces privacy & hygiene guard (0 private handles, 0 local host paths, 0 duplicate checkmarks) across all 5 surfaces and Track 245B files", () => {
    // Non-vacuous positive checks
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`path ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`mark ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    const auditedPaths = [
      ...FIVE_PIPELINE_SURFACES.map((s) => s.filePath),
      CHIEF_STRATEGIST_PY_PATH,
      CHIEF_STRATEGIST_HARDENING_TEST_PY_PATH,
      SELF_SUITE_PATH,
    ];

    for (const filePath of auditedPaths) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.relative(REPO_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});
