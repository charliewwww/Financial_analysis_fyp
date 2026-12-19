"use client";

import { useQuery } from "@tanstack/react-query";

import { downloadObservabilityCsv, fetchObservability } from "@/lib/api";
import { ErrorState } from "@/components/StateMessage";
import { HubSubNav } from "@/components/HubSubNav";
import { SYSTEM_SUB_NAV } from "@/lib/hub-nav";
import { Skeleton } from "@/components/ui/skeleton";

function num(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return "—";
  return value.toFixed(digits);
}

export default function ObservabilityPage() {
  const report = useQuery({
    queryKey: ["observability"],
    queryFn: fetchObservability,
  });

  if (report.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (report.isError || !report.data) {
    return <ErrorState detail="The operator report could not be loaded." onRetry={() => report.refetch()} />;
  }
  const data = report.data;
  return (
    <div className="space-y-6">
      <HubSubNav items={SYSTEM_SUB_NAV} ariaLabel="System navigation" />
      <header>
        <div className="al-eyebrow">Operator</div>
        <h1 className="mt-1 text-3xl md:text-4xl">Observability</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          Stage time, cost, failures, news and retrieval quality, and accuracy by horizon.
          This is an operations view, not financial advice.
        </p>
      </header>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="al-chip-btn"
          onClick={() => downloadObservabilityCsv("/observability/stage-metrics.csv", "run_stage_metrics.csv")}
        >
          Export stage metrics CSV
        </button>
        <button
          type="button"
          className="al-chip-btn"
          onClick={() => downloadObservabilityCsv("/observability/run-stats.csv", "run_stats.csv")}
        >
          Export run stats CSV
        </button>
      </div>
      {data.empty ? (
        <p className="rounded-xl border border-border px-3 py-2 text-sm">
          No stage metrics yet. They appear after the next finished run.
        </p>
      ) : null}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Runs with stats" value={String(data.runs)} />
        <Metric label="Refetch rate" value={data.refetch_rate == null ? "—" : `${(data.refetch_rate * 100).toFixed(0)}%`} />
        <Metric label="Articles per card" value={num(data.articles_per_card)} />
        <Metric label="Same-ticker share" value={data.avg_same_ticker_share == null ? "—" : `${(data.avg_same_ticker_share * 100).toFixed(0)}%`} />
      </section>
      <section className="al-glass space-y-2 p-4">
        <h2 className="text-lg">Stage time and cost</h2>
        {data.stages.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>No stages recorded.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr style={{ color: "var(--al-on-surface-muted)" }}>
                  <th className="py-1 pr-3">Stage</th>
                  <th className="py-1 pr-3">Avg seconds</th>
                  <th className="py-1 pr-3">Slot wait</th>
                  <th className="py-1 pr-3">Tokens</th>
                  <th className="py-1">Failures</th>
                </tr>
              </thead>
              <tbody>
                {data.stages.map((stage) => (
                  <tr key={stage.node_name} className="border-t border-border">
                    <td className="py-1 pr-3">{stage.node_name}</td>
                    <td className="py-1 pr-3 tabular-nums">{num(stage.avg_seconds)}</td>
                    <td className="py-1 pr-3 tabular-nums">{num(stage.avg_slot_wait_ms, 0)} ms</td>
                    <td className="py-1 pr-3 tabular-nums">{(stage.prompt_tokens ?? 0) + (stage.completion_tokens ?? 0)}</td>
                    <td className="py-1 tabular-nums">{stage.failures ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="al-glass space-y-2 p-4">
        <h2 className="text-lg">Accuracy by horizon</h2>
        {data.accuracy.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            No scored calls yet. Medium and long stay pending until their window closes.
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {data.accuracy.map((row) => (
              <li key={`${row.horizon_days}-${row.direction}`}>
                {row.horizon_days}d {row.direction || "unset"}: {row.correct}/{row.n}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="al-glass p-4">
      <div className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
