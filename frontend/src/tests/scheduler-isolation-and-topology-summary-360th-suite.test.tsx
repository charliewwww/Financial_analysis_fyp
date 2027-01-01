/**
 * MarketPulse Cycle 244 — Track 244A (`360th` Vitest Suite Landmark, EXACTLY `20` tests):
 * Scheduler Transaction Isolation & Safety Contracts (`backend/app/services/scheduler.py`)
 * + `<PipelineTopology />` Stage Status Summary Pill (`pipeline-topology-summary-pill`)
 * + Full 13-Layer CI Hygiene Fortress, Mobile `390×844` Wrap Safety & Privacy Audits.
 *
 * - Block 1 — `backend/app/services/scheduler.py` Isolation & Safety Contracts (5 tests):
 *   1. Two isolated `async with engine.begin() as db:` transactions inside
 *      `run_resolution_cycle()`, each guarded by its own `try / except Exception as exc:`.
 *   2. Preserved summary keys (`predictions_resolved`, `verdicts_resolved`, `lessons_updated`)
 *      plus additive `"errors"` list formatting `"predictions: <TypeName>"` and `"verdicts: <TypeName>"`.
 *   3. `_safe_reap()` clamping `timeout_minutes = max(1, int(settings.stale_run_timeout_minutes or 1))`
 *      for both `older_than_minutes` and human-readable `reason`.
 *   4. `stop_scheduler(app)` guarding `scheduler.shutdown(wait=False)` inside `try / except Exception:`
 *      and clearing `app.state.scheduler = None` in `finally`.
 *   5. `backend/tests/test_scheduler_isolation_and_safety.py` inventory (strictly 5 pytest tests).
 *
 * - Block 2 — `<PipelineTopology />` Stage Status Summary Pill & Helper (10 tests):
 *   6. Idle / pending states render neutral slate `Ready · 7 stages` pill.
 *   7. Active running stage renders solid brushed-gold `Running <StageLabel>…` pill.
 *   8. Failed stage (`validate`) renders solid rose `Failed at Claim validation` pill.
 *   9. Failed strictly outranks running and picks earliest failed stage in pipeline order.
 *  10. All-completed without `durationsByNode` renders solid emerald `All 7 stages clean`.
 *  11. All-completed with finite positive `durationsByNode` appends formatted total duration.
 *  12. Non-finite, zero, negative, null, undefined, and unknown-node durations filtered cleanly.
 *  13. Partial completion, duplicate last-write-wins collapse, and live lifecycle rerenders.
 *  14. Pure helper `resolvePipelineTopologySummaryPill` branch & sum accuracy.
 *  15. Compact mode preserves `pipeline-topology-summary-pill` alongside header badges.
 *
 * - Block 3 — 13-Layer CI Fortress, Mobile `390×844` Wrap Safety & Privacy (5 tests):
 *  16. Static 13-Layer CI Hygiene Fortress audit on `PipelineTopology.tsx` (raw & stripped).
 *  17. Non-vacuous positive & negative regex proofs for all 13 Fortress guard layers.
 *  18. Rendered DOM 13-Layer CI Fortress audit across all 5 states (default & compact).
 *  19. Zero nested interactives & mobile `390×844` wrap safety (`min-w-0 max-w-full flex-wrap`).
 *  20. Privacy & hygiene check (`0` host paths, `0` personal handles, `0` duplicate checkmarks).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  PipelineTopology,
  resolvePipelineTopologySummaryPill,
  summarizePipelineTopology,
  type TopologyNodeState,
} from "@/components/PipelineTopology";
import { PIPELINE_STAGES, formatDuration } from "@/lib/pipeline-progress";

// ── File Paths ───────────────────────────────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");
const SCHEDULER_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "scheduler.py",
);
const SCHEDULER_PYTEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_scheduler_isolation_and_safety.py",
);
const PIPELINE_TOPOLOGY_PATH = path.join(
  SRC_ROOT,
  "components",
  "PipelineTopology.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "scheduler-isolation-and-topology-summary-360th-suite.test.tsx",
);

// ── 13-Layer CI Hygiene Fortress Regexes (built without leaking raw tokens) ──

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
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|from|to|via)-\[(?:var\([^)]+\)|#[0-9a-fA-F]+)\]\/\d+\b/;
const LAYER_12B_ANY_SURFACE_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECKMARK_CHAR = "\u2713";
const DOUBLE_CHECK = [CHECKMARK_CHAR, CHECKMARK_CHAR].join("");

function stripTsCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function allCompletedStates(): TopologyNodeState[] {
  return PIPELINE_STAGES.map((stage) => ({
    node: stage.id,
    status: "completed",
  }));
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const elements = [
    root,
    ...Array.from(root.querySelectorAll<HTMLElement>("*")),
  ];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    for (const value of [cls, styleAttr]) {
      expect(value).not.toMatch(AL_GLASS_RE);
      expect(value).not.toMatch(BACKDROP_BLUR_RE);
      expect(value).not.toMatch(BACKDROP_FILTER_RE);
      expect(value).not.toMatch(COLOR_MIX_RE);
      expect(value).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
      expect(value).not.toMatch(LAYER_12B_ANY_SURFACE_ALPHA_RE);
      expect(value).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(value).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(value).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }
  }
}

afterEach(() => {
  cleanup();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend scheduler.py Isolation & Safety Contracts (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — scheduler.py transaction isolation & shutdown safety contracts (5 tests)", () => {
  it("1. isolates prediction_resolver and accuracy_resolver into two separate engine.begin() transactions with independent try/except guards", () => {
    const src = fs.readFileSync(SCHEDULER_PY_PATH, "utf8");
    const cycleStart = src.indexOf("async def run_resolution_cycle");
    const cycleEnd = src.indexOf("async def _safe_cycle");
    expect(cycleStart).toBeGreaterThan(-1);
    expect(cycleEnd).toBeGreaterThan(cycleStart);

    const cycleBody = src.slice(cycleStart, cycleEnd);
    const txMatches = cycleBody.match(/async with engine\.begin\(\) as db:/g);
    expect(txMatches).toHaveLength(2);

    const exceptMatches = cycleBody.match(/except Exception as exc:/g);
    expect(exceptMatches).toHaveLength(2);

    const firstTxIdx = cycleBody.indexOf("async with engine.begin() as db:");
    const secondTxIdx = cycleBody.indexOf(
      "async with engine.begin() as db:",
      firstTxIdx + 1,
    );
    const predIdx = cycleBody.indexOf(
      "prediction_resolver.resolve_predictions(db)",
    );
    const verdictIdx = cycleBody.indexOf("accuracy_resolver.run_resolution(db)");

    expect(predIdx).toBeGreaterThan(firstTxIdx);
    expect(predIdx).toBeLessThan(secondTxIdx);
    expect(verdictIdx).toBeGreaterThan(secondTxIdx);
  });

  it("2. preserves existing summary keys and records additive typed errors for both steps", () => {
    const src = fs.readFileSync(SCHEDULER_PY_PATH, "utf8");
    const cycleBody = src.slice(
      src.indexOf("async def run_resolution_cycle"),
      src.indexOf("async def _safe_cycle"),
    );

    expect(cycleBody).toContain('"predictions_resolved": predictions_resolved');
    expect(cycleBody).toContain('"verdicts_resolved": verdicts_resolved');
    expect(cycleBody).toContain('"lessons_updated": lessons_updated');
    expect(cycleBody).toContain('"errors": errors');
    expect(cycleBody).toContain('f"predictions: {type(exc).__name__}"');
    expect(cycleBody).toContain('f"verdicts: {type(exc).__name__}"');
  });

  it("3. clamps stale_run_timeout_minutes to >= 1 inside _safe_reap before calling fail_stale_runs", () => {
    const src = fs.readFileSync(SCHEDULER_PY_PATH, "utf8");
    const reapStart = src.indexOf("async def _safe_reap");
    const reapEnd = src.indexOf("def start_scheduler");
    expect(reapStart).toBeGreaterThan(-1);
    expect(reapEnd).toBeGreaterThan(reapStart);

    const reapBody = src.slice(reapStart, reapEnd);
    expect(reapBody).toContain(
      "timeout_minutes = max(1, int(settings.stale_run_timeout_minutes or 1))",
    );
    expect(reapBody).toContain("older_than_minutes=timeout_minutes");
    expect(reapBody).toContain('f"{timeout_minutes} minutes');
    expect(reapBody).not.toContain(
      "older_than_minutes=settings.stale_run_timeout_minutes",
    );
  });

  it("4. guards scheduler.shutdown(wait=False) inside try/except and clears app.state.scheduler = None in finally", () => {
    const src = fs.readFileSync(SCHEDULER_PY_PATH, "utf8");
    const stopStart = src.indexOf("def stop_scheduler");
    expect(stopStart).toBeGreaterThan(-1);

    const stopBody = src.slice(stopStart);
    expect(stopBody).toContain('getattr(app.state, "scheduler", None)');
    expect(stopBody).toContain("scheduler.shutdown(wait=False)");
    expect(stopBody).toContain("except Exception:");
    expect(stopBody).toContain("finally:");
    expect(stopBody).toContain("app.state.scheduler = None");
    expect(stopBody.indexOf("app.state.scheduler = None")).toBeGreaterThan(
      stopBody.indexOf("finally:"),
    );
  });

  it("5. pairs scheduler.py with strictly 5 dedicated backend pytest cases in test_scheduler_isolation_and_safety.py", () => {
    expect(fs.existsSync(SCHEDULER_PYTEST_PATH)).toBe(true);
    const pytestSrc = fs.readFileSync(SCHEDULER_PYTEST_PATH, "utf8");
    const testDefs = pytestSrc.match(/^(?:async\s+)?def test_[a-z0-9_]+\(/gm);
    expect(testDefs).toHaveLength(5);
    expect(pytestSrc).toContain("predictions: RuntimeError");
    expect(pytestSrc).toContain("verdicts: ValueError");
    expect(pytestSrc).toContain("_safe_reap");
    expect(pytestSrc).toContain("stop_scheduler");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — PipelineTopology Stage Status Summary Pill (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — PipelineTopology Stage Status Summary Pill & duration sum (10 tests)", () => {
  it("6. renders solid neutral slate 'Ready · 7 stages' summary pill when all stages are pending or empty", () => {
    const { rerender } = render(<PipelineTopology states={[]} />);

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill).toHaveAttribute("data-status", "pending");
    expect(pill).toHaveTextContent(`Ready · ${PIPELINE_STAGES.length} stages`);
    expect(pill.className).toContain("border-[var(--al-outline)]");
    expect(pill.className).toContain("bg-slate-50");
    expect(pill.className).toContain("text-slate-700");
    expect(pill.className).toContain("dark:border-slate-700");
    expect(pill.className).toContain("dark:bg-[#0f172a]");
    expect(pill.className).toContain("dark:text-slate-200");

    rerender(
      <PipelineTopology
        states={PIPELINE_STAGES.map((stage) => ({
          node: stage.id,
          status: "pending",
        }))}
      />,
    );
    expect(screen.getByTestId("pipeline-topology-summary-pill")).toHaveTextContent(
      "Ready · 7 stages",
    );
  });

  it("7. renders solid brushed-gold 'Running <StageLabel>…' summary pill when a stage is actively running", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "analyze", status: "running" },
        ]}
      />,
    );

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill).toHaveAttribute("data-status", "running");
    expect(pill).toHaveTextContent("Running Analyst reasoning…");
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");
  });

  it("8. renders solid rose 'Failed at <StageLabel>' summary pill when claim validation fails", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "reflect", status: "completed" },
          { node: "analyze", status: "completed" },
          { node: "validate", status: "failed" },
        ]}
      />,
    );

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill).toHaveAttribute("data-status", "failed");
    expect(pill).toHaveTextContent("Failed at Claim validation");
    expect(pill.className).toContain("border-rose-300");
    expect(pill.className).toContain("bg-rose-50");
    expect(pill.className).toContain("text-rose-700");
    expect(pill.className).toContain("dark:border-rose-800");
    expect(pill.className).toContain("dark:bg-[#2c1419]");
    expect(pill.className).toContain("dark:text-rose-200");
  });

  it("9. prioritizes failed over running and picks the earliest failed stage in pipeline order", () => {
    const { rerender } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
          { node: "validate", status: "failed" },
        ]}
      />,
    );

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill).toHaveAttribute("data-status", "failed");
    expect(pill).toHaveTextContent("Failed at Claim validation");

    rerender(
      <PipelineTopology
        states={[
          { node: "score", status: "failed" },
          { node: "analyze", status: "failed" },
          { node: "save", status: "running" },
        ]}
      />,
    );
    expect(pill).toHaveAttribute("data-status", "failed");
    expect(pill).toHaveTextContent("Failed at Analyst reasoning");
  });

  it("10. renders solid emerald 'All 7 stages clean' without trailing duration when durationsByNode is absent", () => {
    render(<PipelineTopology states={allCompletedStates()} />);

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill).toHaveAttribute("data-status", "completed");
    expect(pill.textContent).toBe("All 7 stages clean");
    expect(pill.className).toContain("border-emerald-300");
    expect(pill.className).toContain("bg-emerald-50");
    expect(pill.className).toContain("text-emerald-800");
    expect(pill.className).toContain("dark:border-emerald-800");
    expect(pill.className).toContain("dark:bg-[#0f2922]");
    expect(pill.className).toContain("dark:text-emerald-200");
  });

  it("11. appends formatted total duration ('All 7 stages clean · <totalDuration>') when finite positive durationsByNode values exist", () => {
    const { rerender } = render(
      <PipelineTopology
        states={allCompletedStates()}
        durationsByNode={{
          fetch: 10,
          summarize: 20,
          reflect: 15,
          analyze: 60,
          validate: 20,
          score: 5,
          save: 5,
        }}
      />,
    );

    // 10 + 20 + 15 + 60 + 20 + 5 + 5 = 135s -> 2m 15s
    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill).toHaveAttribute("data-status", "completed");
    expect(pill.textContent).toBe(
      `All 7 stages clean · ${formatDuration(135)}`,
    );
    expect(pill.className).toContain("tabular-nums");

    // Sub-minute total (25s)
    rerender(
      <PipelineTopology
        states={allCompletedStates()}
        durationsByNode={{ fetch: 10, save: 15 }}
      />,
    );
    expect(pill.textContent).toBe(`All 7 stages clean · ${formatDuration(25)}`);

    // Hour+ total (3900s -> 1h 5m)
    rerender(
      <PipelineTopology
        states={allCompletedStates()}
        durationsByNode={{ analyze: 3600, validate: 300 }}
      />,
    );
    expect(pill.textContent).toBe(
      `All 7 stages clean · ${formatDuration(3900)}`,
    );
  });

  it("12. ignores zero, negative, NaN, infinite, null, undefined, and unknown-node durations cleanly", () => {
    const { rerender } = render(
      <PipelineTopology
        states={allCompletedStates()}
        durationsByNode={{
          fetch: 0,
          summarize: -18,
          reflect: Number.NaN,
          analyze: Number.POSITIVE_INFINITY,
          validate: Number.NEGATIVE_INFINITY,
          score: null,
          save: undefined,
          phantom_stage: 999,
        }}
      />,
    );

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill.textContent).toBe("All 7 stages clean");

    // Mix of valid known stages + invalid entries + unknown stage
    rerender(
      <PipelineTopology
        states={allCompletedStates()}
        durationsByNode={{
          fetch: 12,
          summarize: -5,
          reflect: Number.NaN,
          analyze: 33,
          validate: Number.POSITIVE_INFINITY,
          phantom_stage: 600,
        }}
      />,
    );
    expect(pill.textContent).toBe(`All 7 stages clean · ${formatDuration(45)}`);
  });

  it("13. handles partial completion, duplicate last-write-wins collapse, and live lifecycle rerender transitions", () => {
    const { rerender } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "running" },
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
        ]}
      />,
    );

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill).toHaveAttribute("data-status", "pending");
    expect(pill).toHaveTextContent("2/7 stages done");

    rerender(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "reflect", status: "running" },
        ]}
      />,
    );
    expect(pill).toHaveAttribute("data-status", "running");
    expect(pill).toHaveTextContent("Running Coverage review…");

    rerender(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "reflect", status: "failed" },
        ]}
      />,
    );
    expect(pill).toHaveAttribute("data-status", "failed");
    expect(pill).toHaveTextContent("Failed at Coverage review");

    rerender(
      <PipelineTopology
        states={allCompletedStates()}
        durationsByNode={{ fetch: 14, analyze: 46 }}
      />,
    );
    expect(pill).toHaveAttribute("data-status", "completed");
    expect(pill).toHaveTextContent(`All 7 stages clean · ${formatDuration(60)}`);
  });

  it("14. verifies resolvePipelineTopologySummaryPill pure helper across all 5 state branches", () => {
    expect(
      resolvePipelineTopologySummaryPill(summarizePipelineTopology([])),
    ).toEqual({
      tone: "pending",
      label: "Ready · 7 stages",
      totalDurationSeconds: null,
    });

    expect(
      resolvePipelineTopologySummaryPill(
        summarizePipelineTopology([{ node: "fetch", status: "completed" }]),
      ),
    ).toEqual({
      tone: "pending",
      label: "1/7 stages done",
      totalDurationSeconds: null,
    });

    expect(
      resolvePipelineTopologySummaryPill(
        summarizePipelineTopology([{ node: "score", status: "running" }]),
      ),
    ).toEqual({
      tone: "running",
      label: "Running Trust scoring…",
      totalDurationSeconds: null,
    });

    expect(
      resolvePipelineTopologySummaryPill(
        summarizePipelineTopology([
          { node: "fetch", status: "running" },
          { node: "save", status: "failed" },
        ]),
        { fetch: 8 },
      ),
    ).toEqual({
      tone: "failed",
      label: "Failed at Report packaging",
      totalDurationSeconds: 8,
    });

    expect(
      resolvePipelineTopologySummaryPill(
        summarizePipelineTopology(allCompletedStates()),
        { fetch: 15, save: 25, unknown_extra: 100 },
      ),
    ).toEqual({
      tone: "completed",
      label: `All 7 stages clean · ${formatDuration(40)}`,
      totalDurationSeconds: 40,
    });
  });

  it("15. keeps pipeline-topology-summary-pill visible in compact mode alongside the X/Y stages badge", () => {
    render(
      <PipelineTopology
        compact
        states={allCompletedStates()}
        durationsByNode={{ fetch: 12, analyze: 78 }}
      />,
    );

    const summary = screen.getByTestId("pipeline-topology-summary");
    expect(summary).toHaveTextContent("7/7 stages completed");

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill).toBeInTheDocument();
    expect(pill).toHaveAttribute("data-status", "completed");
    expect(pill).toHaveTextContent(`All 7 stages clean · ${formatDuration(90)}`);
    expect(screen.queryByTestId("topology-stage-output-fetch")).toBeNull();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — 13-Layer CI Fortress, Mobile Wrap Safety & Privacy Audits (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — 13-Layer CI Fortress, mobile 390×844 wrap safety & privacy (5 tests)", () => {
  it("16. enforces all 13 CI Hygiene Fortress layers and zero useEffect in PipelineTopology.tsx (raw & comment-stripped)", () => {
    const raw = fs.readFileSync(PIPELINE_TOPOLOGY_PATH, "utf8");
    const stripped = stripTsCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
      expect(content).not.toMatch(LAYER_12B_ANY_SURFACE_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }

    expect(stripped).not.toMatch(/\buseEffect\s*\(/);
  });

  it("17. proves non-vacuous positive and negative regex behavior across all 13 CI Fortress layers", () => {
    const glassSample = ["al", "glass"].join("-");
    const blurSample = `${["backdrop", "blur"].join("-")}-md`;
    const colorMixSample = `${["color", "mix"].join("-")}(in srgb, white 50%, transparent)`;
    const rgbaSample = `${["rg", "ba"].join("")}(184, 134, 11, 0.2)`;
    const hslaSample = `${["hs", "la"].join("")}(42, 80%, 50%, 0.4)`;
    const hex8Sample = `${"#"}fef9eb80`;
    const hex4Sample = `${"#"}fff8`;
    const slashAlphaSample = "rgb(15 23 42 / 0.5)";

    expect(AL_GLASS_RE.test(glassSample)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(blurSample)).toBe(true);
    expect(COLOR_MIX_RE.test(colorMixSample)).toBe(true);
    expect(LAYER_12A_BRACKET_ALPHA_RE.test(" border-[var(--al-gold)]/40")).toBe(
      true,
    );
    expect(LAYER_12B_ANY_SURFACE_ALPHA_RE.test(" bg-rose-50/80")).toBe(true);
    expect(LAYER_13A_RGBA_HSLA_RE.test(rgbaSample)).toBe(true);
    expect(LAYER_13A_RGBA_HSLA_RE.test(hslaSample)).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test(hex8Sample)).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test(hex4Sample)).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test(slashAlphaSample)).toBe(true);

    const solidPillClasses =
      "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200";
    expect(AL_GLASS_RE.test(solidPillClasses)).toBe(false);
    expect(BACKDROP_BLUR_RE.test(solidPillClasses)).toBe(false);
    expect(COLOR_MIX_RE.test(solidPillClasses)).toBe(false);
    expect(LAYER_12A_BRACKET_ALPHA_RE.test(solidPillClasses)).toBe(false);
    expect(LAYER_12B_ANY_SURFACE_ALPHA_RE.test(solidPillClasses)).toBe(false);
    expect(LAYER_13A_RGBA_HSLA_RE.test(solidPillClasses)).toBe(false);
    expect(LAYER_13B_HEX_ALPHA_RE.test(solidPillClasses)).toBe(false);
    expect(LAYER_13C_SLASH_ALPHA_RE.test(solidPillClasses)).toBe(false);
  });

  it("18. passes full 13-Layer rendered DOM audit across idle, running, failed, partial, and completed renders (default & compact)", () => {
    const scenarios: Array<{
      states: TopologyNodeState[];
      durationsByNode?: Record<string, number>;
      compact?: boolean;
    }> = [
      { states: [] },
      {
        states: [
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
        ],
        durationsByNode: { fetch: 18 },
      },
      {
        states: [
          { node: "fetch", status: "completed" },
          { node: "validate", status: "failed" },
        ],
        durationsByNode: { fetch: 12, validate: 22 },
      },
      {
        states: [{ node: "fetch", status: "completed" }],
        compact: true,
      },
      {
        states: allCompletedStates(),
        durationsByNode: { fetch: 10, analyze: 120, save: 15 },
      },
      {
        states: allCompletedStates(),
        durationsByNode: { fetch: 10, analyze: 120, save: 15 },
        compact: true,
      },
    ];

    for (const scenario of scenarios) {
      const { container, unmount } = render(
        <PipelineTopology
          states={scenario.states}
          durationsByNode={scenario.durationsByNode}
          compact={scenario.compact}
        />,
      );
      assertDomThirteenLayerClean(container);
      unmount();
    }
  });

  it("19. enforces zero nested interactives and mobile 390×844 wrap safety across header and summary pill", () => {
    const { container } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "analyze", status: "running" },
        ]}
        durationsByNode={{ fetch: 24 }}
      />,
    );

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);

    const pill = screen.getByTestId("pipeline-topology-summary-pill");
    expect(pill.className).toContain("min-w-0");
    expect(pill.className).toContain("max-w-full");
    expect(pill.className).toContain("tabular-nums");
    expect(pill.querySelector("span")?.className).toContain("truncate");

    const badgeRow = pill.parentElement;
    expect(badgeRow?.className).toContain("flex-wrap");
    expect(badgeRow?.className).toContain("min-w-0");
    expect(badgeRow?.className).toContain("max-w-full");
  });

  it("20. enforces strict privacy & hygiene (zero local paths, personal handles, or duplicate checkmarks) across all Track 244A files", () => {
    expect(`prefix ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [
      SCHEDULER_PY_PATH,
      SCHEDULER_PYTEST_PATH,
      PIPELINE_TOPOLOGY_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows host path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${base} macOS host path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux host path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});
