/**
 * Track 148A — Unit & component tests for `PipelineTopology`:
 * - Pure helper `summarizePipelineTopology`: pending (0%), mid-run running stage,
 *   all completed (100%), failed stage, multi-stage aggregate, and unknown/duplicate guard
 * - Calm-luxury opaque container (`pipeline-topology`) & default vs `compact` layouts
 * - Brushed-gold active running styling (Light & Dark, zero legacy blue)
 * - Solid opaque Light & Dark `pending`, `completed` (emerald), and `failed` (rose) states
 * - Live `data-status` & `aria-label` transitions on stage cards (`topology-stage-*`)
 * - Top `pipeline-topology-summary` progressbar attributes, completion counter, status labels & fill bar
 * - Optional per-stage `durationsByNode` `tabular-nums` badges (`topology-stage-duration-*`) via `formatDuration`
 * - Strict zero `.al-glass`, zero `backdrop-blur`, zero duplicate checkmarks, and mobile-safe CI guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  PipelineTopology,
  summarizePipelineTopology,
  type TopologyNodeState,
} from "@/components/PipelineTopology";
import { PIPELINE_STAGES, formatDuration } from "@/lib/pipeline-progress";

function allCompletedStates(): TopologyNodeState[] {
  return PIPELINE_STAGES.map((stage) => ({
    node: stage.id,
    status: "completed",
  }));
}

describe("Track 148A — summarizePipelineTopology pure helper", () => {
  it("returns 0% with zero active counts and null labels when all stages are pending or states is empty", () => {
    expect(summarizePipelineTopology([])).toEqual({
      totalStages: PIPELINE_STAGES.length,
      completedCount: 0,
      runningCount: 0,
      failedCount: 0,
      runningStageLabel: null,
      failedStageLabel: null,
      pct: 0,
    });

    const explicitPending: TopologyNodeState[] = PIPELINE_STAGES.map((stage) => ({
      node: stage.id,
      status: "pending",
    }));
    expect(summarizePipelineTopology(explicitPending)).toEqual({
      totalStages: 7,
      completedCount: 0,
      runningCount: 0,
      failedCount: 0,
      runningStageLabel: null,
      failedStageLabel: null,
      pct: 0,
    });
  });

  it("computes mid-run percentage with 0.4 running credit and exposes runningStageLabel", () => {
    const summary = summarizePipelineTopology([
      { node: "fetch", status: "completed" },
      { node: "summarize", status: "completed" },
      { node: "reflect", status: "completed" },
      { node: "analyze", status: "running" },
    ]);

    // (3 + 1 * 0.4) / 7 * 100 = 48.57 -> 49
    expect(summary).toEqual({
      totalStages: 7,
      completedCount: 3,
      runningCount: 1,
      failedCount: 0,
      runningStageLabel: "Analyst reasoning",
      failedStageLabel: null,
      pct: 49,
    });
  });

  it("returns 100% when all stages are completed", () => {
    expect(summarizePipelineTopology(allCompletedStates())).toEqual({
      totalStages: 7,
      completedCount: 7,
      runningCount: 0,
      failedCount: 0,
      runningStageLabel: null,
      failedStageLabel: null,
      pct: 100,
    });
  });

  it("reports failedCount and failedStageLabel cleanly when a stage fails", () => {
    const summary = summarizePipelineTopology([
      { node: "fetch", status: "completed" },
      { node: "summarize", status: "completed" },
      { node: "reflect", status: "failed" },
    ]);

    // (2 + 0) / 7 * 100 = 28.57 -> 29
    expect(summary).toEqual({
      totalStages: 7,
      completedCount: 2,
      runningCount: 0,
      failedCount: 1,
      runningStageLabel: null,
      failedStageLabel: "Coverage review",
      pct: 29,
    });
  });

  it("ignores unknown node IDs and deduplicates repeated stage entries cleanly", () => {
    const summary = summarizePipelineTopology([
      { node: "fetch", status: "running" },
      { node: "fetch", status: "completed" },
      { node: "fetch", status: "completed" },
      { node: "unknown_stage", status: "completed" },
      { node: "phantom_worker", status: "running" },
      { node: "bogus_error", status: "failed" },
    ]);

    // Only fetch=completed counts: 1 / 7 * 100 = 14.28 -> 14
    expect(summary).toEqual({
      totalStages: 7,
      completedCount: 1,
      runningCount: 0,
      failedCount: 0,
      runningStageLabel: null,
      failedStageLabel: null,
      pct: 14,
    });
  });

  it("caps non-terminal progress at 99% and tracks first running/failed labels in pipeline order", () => {
    const nearDone = summarizePipelineTopology([
      { node: "fetch", status: "completed" },
      { node: "summarize", status: "completed" },
      { node: "reflect", status: "completed" },
      { node: "analyze", status: "completed" },
      { node: "validate", status: "completed" },
      { node: "score", status: "completed" },
      { node: "save", status: "running" },
    ]);

    // (6 + 0.4) / 7 * 100 = 91.42 -> 91 (strictly <= 99)
    expect(nearDone.pct).toBe(91);
    expect(nearDone.runningStageLabel).toBe("Report packaging");

    const multiAggregate = summarizePipelineTopology([
      { node: "validate", status: "running" },
      { node: "summarize", status: "running" },
      { node: "score", status: "failed" },
      { node: "analyze", status: "failed" },
    ]);

    expect(multiAggregate.runningCount).toBe(2);
    expect(multiAggregate.failedCount).toBe(2);
    expect(multiAggregate.runningStageLabel).toBe("Signal extraction");
    expect(multiAggregate.failedStageLabel).toBe("Analyst reasoning");
    expect(multiAggregate.pct).toBe(Math.round(((0 + 2 * 0.4) / 7) * 100));
  });
});

describe("Track 148A — PipelineTopology component craft, summary bar & durations", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders default layout inside solid opaque container with all 7 stage cards, outputs, and intact aria-labels", () => {
    render(<PipelineTopology states={[]} />);

    const root = screen.getByTestId("pipeline-topology");
    expect(root.className).toContain("rounded-2xl");
    expect(root.className).toContain("border-[var(--al-outline)]");
    expect(root.className).toContain("bg-white");
    expect(root.className).toContain("dark:bg-[#161e2e]");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");
    expect(root.className).toContain("p-4");

    for (const [idx, stage] of PIPELINE_STAGES.entries()) {
      const card = screen.getByTestId(`topology-stage-${stage.id}`);
      expect(card).toHaveAttribute("data-status", "pending");
      expect(card).toHaveAttribute("aria-label", `${stage.label}: pending`);
      expect(card).toHaveTextContent(stage.label);
      expect(card).toHaveTextContent(stage.description);
      expect(card).toHaveTextContent(stage.output);
      expect(card).toHaveTextContent(String(idx + 1));
    }
  });

  it("renders compact layout with tighter spacing and omits verbose stage output boxes", () => {
    render(<PipelineTopology states={[]} compact />);

    const root = screen.getByTestId("pipeline-topology");
    expect(root.className).toContain("p-3");

    for (const stage of PIPELINE_STAGES) {
      const card = screen.getByTestId(`topology-stage-${stage.id}`);
      expect(card.className).toContain("min-h-24");
      expect(card).toHaveAttribute("aria-label", `${stage.label}: pending`);
      expect(card).toHaveTextContent(stage.label);
      expect(card).toHaveTextContent(stage.description);
      expect(card).not.toHaveTextContent(stage.output);
    }
  });

  it("styles active running stages with brushed-gold Light & Dark craft and zero legacy blue classes", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
        ]}
      />,
    );

    const runningCard = screen.getByTestId("topology-stage-summarize");
    expect(runningCard).toHaveAttribute("data-status", "running");
    expect(runningCard).toHaveAttribute(
      "aria-label",
      "Signal extraction: running",
    );
    expect(runningCard.className).toContain("border-[var(--al-gold)]");
    expect(runningCard.className).toContain("bg-[#fef9eb]");
    expect(runningCard.className).toContain("text-[#7c5a00]");
    expect(runningCard.className).toContain("dark:bg-[#241d0c]");
    expect(runningCard.className).toContain("dark:text-[#f5d57a]");
    expect(runningCard.className).not.toContain("bg-blue");
    expect(runningCard.className).not.toContain("border-blue");
    expect(runningCard.className).not.toContain("text-blue");
  });

  it("applies solid opaque Light & Dark styles for pending, completed (emerald), and failed (rose) stages", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "failed" },
          { node: "reflect", status: "pending" },
        ]}
      />,
    );

    const completedCard = screen.getByTestId("topology-stage-fetch");
    expect(completedCard).toHaveAttribute("data-status", "completed");
    expect(completedCard.className).toContain("border-emerald-500/45");
    expect(completedCard.className).toContain("bg-emerald-50");
    expect(completedCard.className).toContain("text-emerald-800");
    expect(completedCard.className).toContain("dark:bg-[#0f2922]");
    expect(completedCard.className).toContain("dark:text-emerald-200");

    const failedCard = screen.getByTestId("topology-stage-summarize");
    expect(failedCard).toHaveAttribute("data-status", "failed");
    expect(failedCard.className).toContain("border-rose-500/45");
    expect(failedCard.className).toContain("bg-rose-50");
    expect(failedCard.className).toContain("text-rose-800");
    expect(failedCard.className).toContain("dark:bg-[#2c1419]");
    expect(failedCard.className).toContain("dark:text-rose-200");

    const pendingCard = screen.getByTestId("topology-stage-reflect");
    expect(pendingCard).toHaveAttribute("data-status", "pending");
    expect(pendingCard.className).toContain("bg-slate-50");
    expect(pendingCard.className).toContain("dark:bg-[#0f172a]");
  });

  it("updates data-status, aria-label, and summary bar cleanly across live stage transitions", () => {
    const { rerender } = render(
      <PipelineTopology states={[{ node: "fetch", status: "pending" }]} />,
    );

    expect(screen.getByTestId("topology-stage-fetch")).toHaveAttribute(
      "data-status",
      "pending",
    );
    expect(screen.getByTestId("pipeline-topology-summary")).toHaveAttribute(
      "aria-valuenow",
      "0",
    );

    rerender(
      <PipelineTopology states={[{ node: "fetch", status: "running" }]} />,
    );
    expect(screen.getByTestId("topology-stage-fetch")).toHaveAttribute(
      "data-status",
      "running",
    );
    expect(screen.getByTestId("topology-stage-fetch")).toHaveAttribute(
      "aria-label",
      "Market intake: running",
    );
    expect(screen.getByTestId("pipeline-topology-summary")).toHaveAttribute(
      "aria-valuenow",
      "6",
    );

    rerender(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "failed" },
        ]}
      />,
    );
    expect(screen.getByTestId("topology-stage-fetch")).toHaveAttribute(
      "data-status",
      "completed",
    );
    expect(screen.getByTestId("topology-stage-summarize")).toHaveAttribute(
      "data-status",
      "failed",
    );
    expect(screen.getByTestId("topology-stage-summarize")).toHaveAttribute(
      "aria-label",
      "Signal extraction: failed",
    );
    expect(screen.getByTestId("pipeline-topology-summary")).toHaveAttribute(
      "aria-valuenow",
      "14",
    );
  });

  it("renders pipeline-topology-summary progressbar attributes, completion counter, status labels, and tones across lifecycle states", () => {
    const { rerender } = render(<PipelineTopology states={[]} />);

    const summary = screen.getByTestId("pipeline-topology-summary");
    expect(summary).toHaveAttribute("role", "progressbar");
    expect(summary).toHaveAttribute("aria-valuemin", "0");
    expect(summary).toHaveAttribute("aria-valuemax", "100");
    expect(summary).toHaveAttribute("aria-valuenow", "0");
    expect(summary).toHaveTextContent("0/7 stages completed");
    expect(summary).toHaveTextContent("Awaiting start");
    expect(summary).toHaveTextContent("0%");
    expect(screen.getByTestId("pipeline-topology-progress-fill")).toHaveStyle({
      width: "0%",
    });

    // Mid-run active state (gold tone)
    rerender(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "reflect", status: "running" },
        ]}
      />,
    );
    expect(summary).toHaveAttribute("aria-valuenow", "34");
    expect(summary).toHaveAttribute("data-tone", "gold");
    expect(summary).toHaveTextContent("2/7 stages completed");
    expect(summary).toHaveTextContent("Running: Coverage review");
    expect(summary).toHaveTextContent("34%");
    const goldFill = screen.getByTestId("pipeline-topology-progress-fill");
    expect(goldFill).toHaveStyle({ width: "34%" });
    expect(goldFill.className).toContain("bg-[var(--al-gold)]");

    // Failed state (rose tone)
    rerender(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "reflect", status: "completed" },
          { node: "analyze", status: "failed" },
        ]}
      />,
    );
    expect(summary).toHaveAttribute("aria-valuenow", "43");
    expect(summary).toHaveAttribute("data-tone", "rose");
    expect(summary).toHaveTextContent("3/7 stages completed");
    expect(summary).toHaveTextContent("Failed: Analyst reasoning");
    expect(
      screen.getByTestId("pipeline-topology-progress-fill").className,
    ).toContain("bg-rose-600");

    // All completed state (emerald tone)
    rerender(<PipelineTopology states={allCompletedStates()} />);
    expect(summary).toHaveAttribute("aria-valuenow", "100");
    expect(summary).toHaveAttribute("data-tone", "emerald");
    expect(summary).toHaveTextContent("7/7 stages completed");
    expect(summary).toHaveTextContent("Pipeline complete");
    expect(summary).toHaveTextContent("100%");
    const emeraldFill = screen.getByTestId("pipeline-topology-progress-fill");
    expect(emeraldFill).toHaveStyle({ width: "100%" });
    expect(emeraldFill.className).toContain("bg-emerald-600");
  });

  it("displays both active and failed stage labels in summary bar when aggregated multi-run states contain both", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
          { node: "validate", status: "failed" },
        ]}
      />,
    );

    const summary = screen.getByTestId("pipeline-topology-summary");
    expect(summary).toHaveAttribute("data-tone", "rose");
    expect(summary).toHaveTextContent("1/7 stages completed");
    expect(summary).toHaveTextContent(
      "Running: Signal extraction · Failed: Claim validation",
    );
  });

  it("renders crisp tabular-nums per-stage duration badges via formatDuration in both default and compact layouts", () => {
    const durations = {
      fetch: 1.4,
      summarize: 35,
      analyze: 150,
      save: 60,
    };

    const { rerender } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "completed" },
          { node: "analyze", status: "running" },
        ]}
        durationsByNode={durations}
      />,
    );

    const fetchDur = screen.getByTestId("topology-stage-duration-fetch");
    expect(fetchDur).toHaveTextContent(formatDuration(1.4));
    expect(fetchDur.className).toContain("tabular-nums");

    const summarizeDur = screen.getByTestId("topology-stage-duration-summarize");
    expect(summarizeDur).toHaveTextContent(formatDuration(35));
    expect(summarizeDur.className).toContain("tabular-nums");

    const analyzeDur = screen.getByTestId("topology-stage-duration-analyze");
    expect(analyzeDur).toHaveTextContent(formatDuration(150));

    const saveDur = screen.getByTestId("topology-stage-duration-save");
    expect(saveDur).toHaveTextContent(formatDuration(60));

    // Also rendered cleanly inside compact mode
    rerender(
      <PipelineTopology
        states={[{ node: "fetch", status: "completed" }]}
        durationsByNode={{ fetch: 42 }}
        compact
      />,
    );
    const compactCard = screen.getByTestId("topology-stage-fetch");
    expect(
      within(compactCard).getByTestId("topology-stage-duration-fetch"),
    ).toHaveTextContent(formatDuration(42));
  });

  it("omits duration badges when durationsByNode is omitted or values are null, undefined, 0, negative, NaN, or infinite", () => {
    const { rerender } = render(<PipelineTopology states={[]} />);
    for (const stage of PIPELINE_STAGES) {
      expect(
        screen.queryByTestId(`topology-stage-duration-${stage.id}`),
      ).toBeNull();
    }

    rerender(
      <PipelineTopology
        states={allCompletedStates()}
        durationsByNode={{
          fetch: null,
          summarize: undefined,
          reflect: 0,
          analyze: -12,
          validate: Number.NaN,
          score: Number.POSITIVE_INFINITY,
          save: Number.NEGATIVE_INFINITY,
          unknown_node: 25,
        }}
      />,
    );

    for (const stage of PIPELINE_STAGES) {
      expect(
        screen.queryByTestId(`topology-stage-duration-${stage.id}`),
      ).toBeNull();
    }
    expect(
      screen.queryByTestId("topology-stage-duration-unknown_node"),
    ).toBeNull();
  });

  it("enforces strict zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and mobile-safe classes in DOM and source", () => {
    const scenarios: TopologyNodeState[][] = [
      [],
      [
        { node: "fetch", status: "completed" },
        { node: "summarize", status: "running" },
        { node: "reflect", status: "failed" },
      ],
      allCompletedStates(),
    ];

    for (const scenario of scenarios) {
      const { container, unmount } = render(
        <PipelineTopology
          states={scenario}
          durationsByNode={{ fetch: 18, summarize: 95 }}
        />,
      );

      expect(container.querySelector(".al-glass")).toBeNull();
      expect(container.innerHTML).not.toContain("al-glass");
      expect(container.innerHTML).not.toContain("backdrop-blur");
      expect(container.textContent).not.toContain("✓✓");

      const root = screen.getByTestId("pipeline-topology");
      expect(root.className).toContain("min-w-0");
      expect(root.className).toContain("max-w-full");

      unmount();
    }

    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/PipelineTopology.tsx"),
      "utf8",
    );
    expect(source).not.toContain("al-glass");
    expect(source).not.toContain("backdrop-blur");
  });
});
