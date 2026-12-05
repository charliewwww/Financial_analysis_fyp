"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";

import { fetchSignals } from "@/lib/api";
import type { SignalCard } from "@/types/api";
import {
  formatCostUsd,
  formatTokens,
  summarizeSpend,
  type SpendLine,
  type SpendSummary,
} from "@/lib/token-cost";

async function fetchAllSignals(): Promise<SignalCard[]> {
  const all: SignalCard[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  while (all.length < total && page <= 30) {
    const response = await fetchSignals({ page, page_size: 100 });
    total = response.total;
    all.push(...response.items);
    if (response.items.length === 0) break;
    page += 1;
  }
  return all;
}

function isSameDay(iso: string, now: Date): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

function sumCost(lines: SpendLine[]): number {
  return lines.reduce((sum, line) => sum + (line.estimatedCostUsd ?? 0), 0);
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function TotalCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <section className="al-glass p-4">
      <div className="al-eyebrow">{label}</div>
      <div className="mt-1 text-2xl font-semibold tracking-tight">{value}</div>
      <p className="mt-1 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
        {detail}
      </p>
    </section>
  );
}

function RunRow({ line }: { line: SpendLine }) {
  return (
    <li className="rounded-xl border border-border px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/signals/${line.id}`} className="font-mono text-sm font-semibold hover:underline">
            {line.ticker}
          </Link>
          <div className="mt-0.5 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            {formatWhen(line.createdAt)}
            {line.model ? ` · ${line.model}` : ""}
          </div>
        </div>
        <div className="shrink-0 text-right text-sm font-semibold">
          {line.recorded ? formatCostUsd(line.estimatedCostUsd) : "Not recorded"}
        </div>
      </div>
      {line.recorded ? (
        <div className="mt-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
          {formatTokens(line.promptTokens)} in · {formatTokens(line.completionTokens)} out
        </div>
      ) : null}
    </li>
  );
}

export function SpendBoard() {
  const signals = useQuery({
    queryKey: ["signals", "spend"],
    queryFn: fetchAllSignals,
  });

  const summary: SpendSummary | null = signals.data ? summarizeSpend(signals.data) : null;
  const now = new Date();
  const todayLines = summary?.lines.filter((line) => line.recorded && isSameDay(line.createdAt, now)) ?? [];
  const todayCost = sumCost(todayLines);

  return (
    <div className="space-y-6">
      <header className="flex items-start gap-3">
        <Receipt className="mt-1 size-6 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
        <div>
          <div className="al-eyebrow">Usage</div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Run spend</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Estimated model cost for each finished analysis. DeepSeek Flash is priced at the
            published cache-miss off-peak rate ($0.15 / 1M input, $0.60 / 1M output). Peak hours
            are about twice that. This is a guide, not the invoice on your DeepSeek account.
          </p>
        </div>
      </header>

      {signals.isLoading ? (
        <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
          Adding up runs…
        </p>
      ) : null}
      {signals.isError ? (
        <p className="text-sm text-red-600">Couldn’t load run history.</p>
      ) : null}

      {summary ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <TotalCard
              label="All recorded runs"
              value={formatCostUsd(summary.estimatedCostUsd)}
              detail={`${summary.recordedRuns} run${summary.recordedRuns === 1 ? "" : "s"} · ${formatTokens(summary.totalTokens)} tokens`}
            />
            <TotalCard
              label="Today"
              value={formatCostUsd(todayCost)}
              detail={`${todayLines.length} run${todayLines.length === 1 ? "" : "s"} finished today`}
            />
            <TotalCard
              label="Tokens"
              value={formatTokens(summary.totalTokens)}
              detail={`${formatTokens(summary.promptTokens)} in · ${formatTokens(summary.completionTokens)} out`}
            />
          </div>

          {summary.unrecordedRuns > 0 ? (
            <p className="text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
              {summary.unrecordedRuns} earlier run{summary.unrecordedRuns === 1 ? "" : "s"} finished
              before token totals were saved, so they show as not recorded and are left out of the total.
            </p>
          ) : null}
          {summary.hasUnknownPrice ? (
            <p className="text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
              Some runs used a model without a price in this table. Their tokens are counted; their
              dollars are not.
            </p>
          ) : null}

          {summary.lines.length === 0 ? (
            <section className="al-glass p-6 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
              No analysis runs yet. Start one from Stocks and it will show up here.
            </section>
          ) : (
            <ul className="space-y-2">
              {summary.lines.map((line) => (
                <RunRow key={line.id} line={line} />
              ))}
            </ul>
          )}
        </>
      ) : null}
    </div>
  );
}
