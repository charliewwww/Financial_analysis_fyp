"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  Printer,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

import { BacktestProofStrip } from "@/components/BacktestProofStrip";
import { BrandMark } from "@/components/BrandMark";
import * as api from "@/lib/api";
import type { BacktestProofResponse } from "@/lib/api";

/**
 * Audited fallback snapshot from `grand_60_ticker_5year_master_results.json`
 * used strictly while live API proof is loading or when the backend is offline.
 */
const AUDITED_60_STOCK_FALLBACK_PROOF: BacktestProofResponse = {
  available: true,
  source_file: "grand_60_ticker_5year_master_results.json",
  model_id: "gemini-helium-medium",
  universe_stocks: 60,
  years_covered: 5,
  total_evaluations: 1538,
  judgement_completion_pct: 100.0,
  validator_real_hallucinations: 0,
  overlay_20d: {
    hit_rate: 0.5217,
    net_excess_1x_pct: 0.71,
    net_excess_2x_pct: 0.4543,
    lo_sharpe: 0.97,
    ls_return_pct: 33.2447,
    ls_sharpe: 0.712,
    loto_passes: true,
    blinding_verdict: "NO_MEMORIZATION_ADVANTAGE_DETECTED",
    blinding_unblinded_hit: 0.5,
    blinding_blinded_hit: 0.5192,
  },
  pre_registered_20d: {
    n: 440,
    hit_rate: 0.5315,
    net_excess_1x_pct: 1.3489,
    ls_return_pct: 26.4552,
    loto_passes: true,
  },
  short_5d_note:
    "5d horizon is noise after frictions (overlay abstains on 94.9% of setups); 20d is the primary horizon.",
  prospective_ledger: {
    ok: true,
    predictions_checked: 16,
    settlements_checked: 0,
    ledger_head_hash_short: "52d4a4b7156e",
  },
  caveats: [
    "Backtest (2022–2026) is not statistically significant at p < 0.05 (20d net excess L1 p=0.16); research proof, not guaranteed alpha.",
    "US equities (15 bps) drive consistent 20d edge; HKEX (40 bps) shows +0.94% pooled 20d net excess driven by 0992.HK concentration (-0.26% ex-0992.HK).",
    "Live SHA-256 prospective ledger has 0/16 settled calls; sign-off requires >= 30 settled 20d cohorts.",
  ],
};

interface CycleArmRow {
  id: string;
  arm: string;
  badge: string;
  featured: boolean;
  years: readonly [string, string, string, string, string];
  pooledLs: string;
  sharpe: string;
  blindingLabel: string;
  blindingStatus: "pass" | "neutral" | "fail";
}

const FIVE_YEAR_CYCLE_ROWS: readonly CycleArmRow[] = [
  {
    id: "alpha-risk-overlay",
    arm: "Alpha-Risk-Overlay v2",
    badge: "5/5 positive",
    featured: true,
    years: ["+3.57%", "+0.51%", "+10.36%", "+10.69%", "+4.78%"],
    pooledLs: "+33.24%",
    sharpe: "+0.71",
    blindingLabel: "Pass (p=1.0)",
    blindingStatus: "pass",
  },
  {
    id: "single-llm",
    arm: "Single-LLM",
    badge: "3/5 positive",
    featured: false,
    years: ["-5.15%", "-5.02%", "+4.21%", "+10.90%", "+10.14%"],
    pooledLs: "+14.66%",
    sharpe: "+0.30",
    blindingLabel: "Pass (p=0.28)",
    blindingStatus: "neutral",
  },
  {
    id: "calibrated-quorum",
    arm: "Calibrated Quorum",
    badge: "4/5 positive",
    featured: false,
    years: ["+3.73%", "-3.81%", "+3.08%", "+20.30%", "+3.17%"],
    pooledLs: "+27.64%",
    sharpe: "+0.56",
    blindingLabel: "Failed (p=0.0192)",
    blindingStatus: "fail",
  },
];

interface ArchitectureDecision {
  id: string;
  index: string;
  title: string;
  summary: string;
}

const ARCHITECTURE_DECISIONS: readonly ArchitectureDecision[] = [
  {
    id: "horizon-20d",
    index: "01",
    title: "20d Signal Horizon > 5d Noise",
    summary:
      "Every LLM arm lost at 5d after 15/40 bps frictions. The 20d horizon captures durable multi-week repricing.",
  },
  {
    id: "structured-pit",
    index: "02",
    title: "Structured PIT Data Beat Raw 8-K Prose",
    summary:
      "60-pair causal ablation proved raw SEC 8-K prose cut 20d returns (-1.04% ITT drop). Structured facts won.",
  },
  {
    id: "role-separated-gate",
    index: "03",
    title: "Role-Separated Risk Gate Passed Blinding",
    summary:
      "Decoupling alpha specialists from an independent VIX and cost gate held blinding clean (p=1.0 vs Quorum p=0.0192).",
  },
];

function isNegativeMetric(value: string): boolean {
  return value.trim().startsWith("-");
}

export default function ShowcasePage() {
  const proofQuery = useQuery<BacktestProofResponse | null>({
    queryKey: ["performance-backtest-proof"],
    queryFn: async () => {
      if (typeof api.fetchBacktestProof !== "function") {
        return null;
      }
      const res = await api.fetchBacktestProof();
      return res ?? null;
    },
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const liveProof = proofQuery.data?.available ? proofQuery.data : null;
  const effectiveProof = liveProof ?? AUDITED_60_STOCK_FALLBACK_PROOF;
  const proofSourceLabel = liveProof
    ? "Live API verified"
    : proofQuery.isPending
      ? "Syncing live telemetry…"
      : "Audited 60-stock snapshot";

  return (
    <article
      data-testid="showcase-page"
      className="mx-auto w-full min-w-0 max-w-6xl space-y-8 px-4 py-6 sm:space-y-10 sm:py-10 print:max-w-none print:space-y-4 print:px-0 print:py-0"
    >
      {/* Editorial Top Bar — crisp standalone when logged-out, unobtrusive inside AppChrome */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-3 border-b border-[var(--al-outline)] pb-4 print:pb-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={24} aria-hidden />
          <span className="font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse
          </span>
          <span className="inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
            60-Stock 5Y Audit
          </span>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-3 print:hidden">
          <nav
            aria-label="Showcase quick navigation"
            className="flex min-w-0 flex-wrap items-center gap-3 text-xs font-semibold"
          >
            <Link
              href="/performance"
              className="text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              Track Record
            </Link>
            <span aria-hidden="true" className="text-[var(--al-outline)]">
              ·
            </span>
            <Link
              href="/plans"
              data-testid="showcase-nav-plans"
              className="text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              Plans
            </Link>
            <span aria-hidden="true" className="text-[var(--al-outline)]">
              ·
            </span>
            <Link
              href="/login"
              className="text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              Sign in
            </Link>
          </nav>

          <button
            type="button"
            data-testid="showcase-print-btn"
            onClick={() => window.print()}
            className="al-print-hide inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] print:hidden"
          >
            <Printer className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Print Brief</span>
          </button>
        </div>
      </div>

      {/* 1. Above-the-Fold Hero (<45 words) */}
      <section
        data-testid="showcase-hero"
        className="al-print-block min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 shadow-[var(--al-shadow-premium)] sm:p-9 dark:bg-[#161e2e] print:p-4 print:shadow-none"
      >
        <p className="al-eyebrow" style={{ color: "var(--al-gold)" }}>
          US &amp; HKEX Multi-Agent Research Desk
        </p>

        <h1 className="mt-3 max-w-3xl font-heading text-3xl font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-4xl print:mt-1.5 print:text-2xl">
          Four AI Specialists. One Audited Risk Overlay. Zero Hallucinated
          Numbers.
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--al-on-surface-muted)] sm:text-base print:mt-1.5 print:text-xs">
          Point-in-time equity research audited across 60 liquid stocks and 5
          full market cycles.
        </p>

        <div className="mt-6 flex min-w-0 max-w-full flex-wrap items-center gap-3 print:hidden">
          <Link
            href="/"
            data-testid="showcase-cta-workspace"
            className="al-gold-gradient inline-flex min-w-0 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <span>Open Live Workspace</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>

          <Link
            href="/performance"
            data-testid="showcase-cta-audit"
            className="inline-flex min-w-0 items-center gap-2 rounded-full border border-[var(--al-outline)] bg-slate-50 px-5 py-2.5 text-sm font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:hover:bg-[#1e293b]"
          >
            <span>Inspect 60-Stock Audit</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 2. Live Audited Proof Strip */}
      <section
        data-testid="showcase-proof-strip-section"
        aria-label="Live Audited Proof Strip"
        className="al-print-block min-w-0 max-w-full space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <span className="al-eyebrow">Live Backtest &amp; Ledger Proof</span>
          <span
            data-testid="showcase-proof-source-badge"
            className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
          >
            {proofSourceLabel}
          </span>
        </div>
        <BacktestProofStrip proof={effectiveProof} />
      </section>

      {/* 3. 5-Year Cycle Proof Table (2022–2026) */}
      <section
        data-testid="showcase-cycle-table-section"
        aria-labelledby="cycle-proof-heading"
        className="al-print-block min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-5 shadow-[var(--al-shadow-premium)] sm:p-6 dark:bg-[#161e2e] print:p-4 print:shadow-none"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="al-eyebrow">Full-Market-Cycle Audit (2022–2026)</p>
            <h2
              id="cycle-proof-heading"
              className="mt-1 font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
            >
              5-Year Annual 20d Long/Short Proof
            </h2>
          </div>
          <span className="text-xs tabular-nums text-[var(--al-on-surface-muted)]">
            N=840 canonical cells · 60 disjoint stocks · 15/40 bps friction
          </span>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--al-outline)]">
          <table
            data-testid="showcase-cycle-table"
            className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm"
          >
            <thead>
              <tr className="border-b border-[var(--al-outline)] bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]">
                <th className="px-3.5 py-2.5">Strategy (20d L/S)</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2022</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2023</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2024</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2025</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2026</th>
                <th className="px-3 py-2.5 text-right tabular-nums">Pooled</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">
                  L/S Sharpe
                </th>
                <th className="px-3.5 py-2.5 text-right">Blinding (264p)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--al-outline)]">
              {FIVE_YEAR_CYCLE_ROWS.map((row) => (
                <tr
                  key={row.id}
                  data-testid={`showcase-cycle-row-${row.id}`}
                  className={
                    row.featured
                      ? "bg-[#fef9eb] dark:bg-[#241d0c]"
                      : "bg-white dark:bg-[#161e2e]"
                  }
                >
                  <td className="px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={
                          row.featured
                            ? "font-bold text-[var(--al-on-surface)]"
                            : "font-semibold text-[var(--al-on-surface)]"
                        }
                      >
                        {row.arm}
                      </span>
                      <span
                        className={
                          row.featured
                            ? "inline-flex items-center rounded-full border border-[var(--al-gold)] bg-white px-2 py-0.5 text-[10px] font-bold text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a]"
                            : "inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
                        }
                      >
                        {row.badge}
                      </span>
                    </div>
                  </td>
                  {row.years.map((val, idx) => (
                    <td
                      key={`${row.id}-${idx}`}
                      className={
                        isNegativeMetric(val)
                          ? "px-2.5 py-3 text-right font-mono tabular-nums text-rose-700 dark:text-rose-300"
                          : "px-2.5 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-300"
                      }
                    >
                      {val}
                    </td>
                  ))}
                  <td className="px-3 py-3 text-right font-mono font-bold tabular-nums text-[var(--al-on-surface)]">
                    {row.pooledLs}
                  </td>
                  <td className="px-2.5 py-3 text-right font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                    {row.sharpe}
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    {row.blindingStatus === "pass" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300">
                        <ShieldCheck
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        {row.blindingLabel}
                      </span>
                    ) : row.blindingStatus === "fail" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300">
                        <ShieldAlert
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        {row.blindingLabel}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]">
                        {row.blindingLabel}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-xs leading-5 text-[var(--al-on-surface-muted)]">
          Alpha-Risk-Overlay v2 is the sole strategy positive across all 5
          calendar years (5/5) while passing 264-pair anonymization blinding
          (p=1.0). Calibrated Quorum failed blinding (p=0.0192), indicating
          memorization risk.
        </p>
      </section>

      {/* 4. 3 Empirical Architecture Decisions (<25 words per card) */}
      <section
        data-testid="showcase-architecture-section"
        aria-labelledby="architecture-decisions-heading"
        className="min-w-0 max-w-full space-y-4"
      >
        <div>
          <p className="al-eyebrow">Empirical Engineering</p>
          <h2
            id="architecture-decisions-heading"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
          >
            Three Decisions Backed by Controlled Ablations
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3 print:grid-cols-3 print:gap-3">
          {ARCHITECTURE_DECISIONS.map((card) => (
            <div
              key={card.id}
              data-testid={`showcase-decision-${card.id}`}
              className="al-print-block flex min-w-0 flex-col justify-between rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-5 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] print:p-3.5 print:shadow-none"
            >
              <div>
                <span className="inline-flex items-center rounded-md border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
                  {card.index}
                </span>
                <h3 className="mt-3 font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  {card.title}
                </h3>
                <p className="mt-2 text-xs leading-5 text-[var(--al-on-surface-muted)]">
                  {card.summary}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Two-Audience Value Strip */}
      <section
        data-testid="showcase-audience-section"
        aria-labelledby="audience-heading"
        className="min-w-0 max-w-full space-y-4"
      >
        <div>
          <p className="al-eyebrow">Built For Discipline</p>
          <h2
            id="audience-heading"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
          >
            One Engine. Two Research Workflows.
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2 print:gap-3">
          <div
            data-testid="showcase-audience-investors"
            className="al-print-block min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] print:p-4 print:shadow-none"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
                <TrendingUp className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="al-eyebrow">Individual Research</p>
                <h3 className="font-heading text-lg font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  Busy US &amp; HKEX Investors
                </h3>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5 text-sm text-[var(--al-on-surface-muted)]">
              <li className="flex items-start gap-2">
                <Clock
                  className="mt-0.5 size-4 shrink-0 text-[var(--al-gold)]"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    5-minute daily brief
                  </strong>{" "}
                  distilling 4 specialist stances and risk gates.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-[var(--al-gold)]"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    HKEX Rule 501 tick precision
                  </strong>{" "}
                  with board-lot sizing and stamp-duty reality.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <FileCheck2
                  className="mt-0.5 size-4 shrink-0 text-[var(--al-gold)]"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    Verified source citations
                  </strong>{" "}
                  linked directly to SEC and HKEX filings.
                </span>
              </li>
            </ul>
          </div>

          <div
            data-testid="showcase-audience-institutional"
            className="al-print-block min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] print:p-4 print:shadow-none"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] dark:bg-[#0f172a]">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="al-eyebrow">Enterprise Deployment</p>
                <h3 className="font-heading text-lg font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  Institutional &amp; On-Prem Teams
                </h3>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5 text-sm text-[var(--al-on-surface-muted)]">
              <li className="flex items-start gap-2">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    Air-gapped Ollama &amp; BYO Gemini
                  </strong>{" "}
                  for local zero-egress execution or private cloud API keys.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <FileCheck2
                  className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    SHA-256 tamper-evident ledger
                  </strong>{" "}
                  sealing every prospective signal before market open.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    9,978 automated CI tests
                  </strong>{" "}
                  enforcing numeric grounding and security invariants.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 6. Honest Research Disclaimer (SFC Type 4 safe — section preserved in print PDF) */}
      <section
        aria-label="Research and compliance disclaimer"
        data-testid="showcase-honest-footer"
        className="al-print-block min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-slate-50 p-5 text-xs leading-5 text-[var(--al-on-surface-muted)] dark:bg-[#0f172a] print:p-3.5"
      >
        <p className="font-semibold text-[var(--al-on-surface)]">
          Research &amp; Risk Intelligence Only — Not Regulated Investment
          Advice
        </p>
        <p className="mt-1.5">
          MarketPulse is an educational and point-in-time research tool and does
          not provide regulated investment advice (including SFC Type 4 advising
          on securities) or personalized recommendations to buy, sell, or hold
          any security. Pooled 20d excess return significance is p=0.16 (not
          statistically significant at p &lt; 0.05); historical backtests across
          2022–2026 do not guarantee future results. Always conduct independent
          due diligence and consult a licensed advisor.
        </p>
      </section>
    </article>
  );
}
