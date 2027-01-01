"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  ImageDown,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import * as api from "@/lib/api";
import type {
  BacktestProofResponse,
  ChiefVerdictRiskOverlay,
} from "@/lib/api";
import {
  buildAuditedProofShareText,
  downloadAuditedProofCardPng,
} from "@/lib/proof-card-png";
import { cn } from "@/lib/utils";

const RISK_GATE_LABELS: Record<string, string> = {
  high_vix_gate: "High VIX",
  cost_hurdle_gate: "Cost Hurdle",
  risk_officer_veto: "Risk Veto",
  insufficient_alpha_quorum: "Low Quorum",
  alpha_opposition: "Alpha Split",
  alpha_tie: "Alpha Tie",
  insufficient_alpha_weighted_share: "Low Consensus",
  low_alpha_conviction: "Low Conviction",
  no_alpha_directional_votes: "No Direction",
  no_alpha_panel: "No Alpha Panel",
};

const ACTIVE_RISK_BLOCK_REASONS = new Set([
  "high_vix_gate",
  "cost_hurdle_gate",
  "risk_officer_veto",
]);

export function formatRiskGateReason(reason: string | null | undefined): string {
  const key = (reason ?? "").trim().toLowerCase();
  if (!key) return "No Edge";
  const mapped = RISK_GATE_LABELS[key];
  if (mapped) return mapped;
  return key
    .replace(/_gate$/, "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function fmtRatePct(value: number | null | undefined, digits = 1): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

function fmtPct(value: number | null | undefined, digits = 1): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${Number(value.toFixed(digits))}%`;
}

function fmtSignedPct(value: number | null | undefined, digits = 2): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const rounded = Number(value.toFixed(digits));
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(digits)}%`;
}

function fmtSharpe(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `${value.toFixed(2)} Sh`;
}

function formatBlindingSummary(
  verdict: string | null | undefined,
  locale: "en" | "zh" = "en",
): string {
  const normalized = (verdict ?? "").trim().toUpperCase();
  if (normalized === "NO_MEMORIZATION_ADVANTAGE_DETECTED") {
    return locale === "zh" ? "零記憶偏差" : "0 Memorization";
  }
  if (!normalized) return locale === "zh" ? "未核查" : "Unchecked";
  if (normalized.includes("NOT_STATISTICALLY_SIGNIFICANT")) {
    return locale === "zh" ? "無顯著偏差" : "No Sig. Bias";
  }
  return locale === "zh" ? "偵測到偏差" : "Bias Flagged";
}

export interface BacktestProofStripProps {
  /** Optional pre-loaded proof payload (bypasses network fetch when supplied). */
  proof?: BacktestProofResponse | null;
  /** Display language for strip chrome and labels (defaults to `"en"`). */
  locale?: "en" | "zh";
  className?: string;
}

function getBacktestProofFetcher():
  | (() => Promise<BacktestProofResponse>)
  | null {
  try {
    if (!("fetchBacktestProof" in api)) return null;
    const fn = api.fetchBacktestProof;
    return typeof fn === "function" ? fn : null;
  } catch {
    return null;
  }
}

/**
 * Concise, muted institutional strip surfacing audited multi-year backtest proof
 * and live Track 2 SHA-256 prospective ledger verification.
 */
export function BacktestProofStrip({
  proof: injectedProof,
  locale = "en",
  className,
}: BacktestProofStripProps) {
  const isZh = locale === "zh";
  const [expanded, setExpanded] = React.useState(false);
  const [copyStatus, setCopyStatus] = React.useState<"idle" | "copied" | "error">(
    "idle",
  );
  const [pngStatus, setPngStatus] = React.useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [pngError, setPngError] = React.useState<string | null>(null);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pngTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const detailsId = React.useId();
  const hasInjected = injectedProof !== undefined;
  const fetcher = hasInjected ? null : getBacktestProofFetcher();
  const canFetch = fetcher !== null;

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (pngTimerRef.current !== null) {
        clearTimeout(pngTimerRef.current);
        pngTimerRef.current = null;
      }
    };
  }, []);

  const query = useQuery<BacktestProofResponse | null>({
    queryKey: ["performance-backtest-proof"],
    queryFn: async () => {
      const fn = getBacktestProofFetcher();
      if (!fn) return null;
      const res = await fn();
      return res ?? null;
    },
    enabled: canFetch,
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const data = hasInjected ? injectedProof : query.data;
  if (!data || !data.available) {
    return null;
  }

  const handleCopyProof = async () => {
    const shareText = buildAuditedProofShareText(data);
    let copied = false;
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(shareText);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = shareText;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copied =
          typeof document.execCommand === "function"
            ? document.execCommand("copy")
            : false;
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    setCopyStatus(copied ? "copied" : "error");
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopyStatus("idle");
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleDownloadPng = async () => {
    setPngStatus("saving");
    setPngError(null);
    const result = await downloadAuditedProofCardPng(data);
    if (result.ok) {
      setPngStatus("saved");
      if (pngTimerRef.current !== null) {
        clearTimeout(pngTimerRef.current);
      }
      pngTimerRef.current = setTimeout(() => {
        setPngStatus("idle");
        pngTimerRef.current = null;
      }, 2200);
      return;
    }

    setPngStatus("error");
    setPngError(result.error ?? "PNG export unavailable.");
    if (pngTimerRef.current !== null) {
      clearTimeout(pngTimerRef.current);
    }
    pngTimerRef.current = setTimeout(() => {
      setPngStatus("idle");
      setPngError(null);
      pngTimerRef.current = null;
    }, 2600);
  };

  const overlay = data.overlay_20d;
  const prereg = data.pre_registered_20d;
  const ledger = data.prospective_ledger;

  const judgementValue = fmtPct(data.judgement_completion_pct, 0);
  const hallucinationSub =
    typeof data.validator_real_hallucinations === "number" &&
    Number.isFinite(data.validator_real_hallucinations)
      ? isZh
        ? `${data.validator_real_hallucinations} 宗真實幻覺`
        : `${data.validator_real_hallucinations} hallucinations`
      : isZh
        ? "驗證器已核查"
        : "Validator audited";

  const overlayHeadline = overlay
    ? `${fmtRatePct(overlay.hit_rate, 1)} / ${fmtSharpe(overlay.lo_sharpe)}`
    : "—";
  const overlaySub = overlay
    ? `1x ${fmtSignedPct(overlay.net_excess_1x_pct, 2)} · L/S ${fmtSignedPct(overlay.ls_return_pct, 1)}`
    : isZh
      ? "20 日週期"
      : "20d horizon";

  const blindingHeadline = formatBlindingSummary(
    overlay?.blinding_verdict,
    locale,
  );
  const blindingSub =
    overlay?.blinding_unblinded_hit != null && overlay?.blinding_blinded_hit != null
      ? isZh
        ? `未盲 ${fmtRatePct(overlay.blinding_unblinded_hit, 1)} vs 盲測 ${fmtRatePct(overlay.blinding_blinded_hit, 1)}`
        : `U ${fmtRatePct(overlay.blinding_unblinded_hit, 1)} vs B ${fmtRatePct(overlay.blinding_blinded_hit, 1)}`
      : isZh
        ? "盲測對照"
        : "Blinded control";

  const ledgerVerified = Boolean(ledger?.ok);
  const ledgerPending = ledger
    ? Math.max(0, ledger.predictions_checked - ledger.settlements_checked)
    : 0;
  const ledgerSub = ledger
    ? isZh
      ? `${ledger.predictions_checked} 已封存 · ${
          ledger.settlements_checked > 0
            ? ledgerPending > 0
              ? `${ledger.settlements_checked} 已結算 · ${ledgerPending} 待結算`
              : `${ledger.settlements_checked} 已結算`
            : `${ledgerPending} 待結算`
        }${ledger.ledger_head_hash_short ? ` · #${ledger.ledger_head_hash_short}` : ""}`
      : `${ledger.predictions_checked} sealed · ${ledger.settlements_checked} settled${
          ledger.ledger_head_hash_short ? ` · #${ledger.ledger_head_hash_short}` : ""
        }`
    : isZh
      ? "Track 2 前瞻帳本"
      : "Track 2 ledger";

  const scopeBits = isZh
    ? [
        data.universe_stocks > 0 ? `${data.universe_stocks} 股` : null,
        data.years_covered > 0 ? `${data.years_covered} 年` : null,
        data.total_evaluations > 0
          ? `${data.total_evaluations.toLocaleString("en-US")} 次評估`
          : null,
      ].filter(Boolean)
    : [
        data.universe_stocks > 0 ? `${data.universe_stocks} stocks` : null,
        data.years_covered > 0 ? `${data.years_covered}Y` : null,
        data.total_evaluations > 0
          ? `${data.total_evaluations.toLocaleString("en-US")} evals`
          : null,
      ].filter(Boolean);

  return (
    <section
      data-testid="backtest-proof-strip"
      aria-label={isZh ? "實證回測紀錄" : "Audited Backtest Proof"}
      className={cn(
        "min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5 sm:p-4",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="al-eyebrow">
            {isZh ? "實證回測" : "Audited Proof"}
          </span>
          {scopeBits.length > 0 ? (
            <span
              className="text-xs tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {scopeBits.join(" · ")}
            </span>
          ) : null}
        </div>

        <div className="al-print-hide flex shrink-0 flex-wrap items-center gap-1.5 print:hidden">
          <button
            type="button"
            data-testid="backtest-proof-copy-btn"
            aria-label={isZh ? "複製實證回測摘要" : "Copy audited proof summary"}
            onClick={() => void handleCopyProof()}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              copyStatus === "copied"
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                : copyStatus === "error"
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#2a1f0b] dark:text-amber-200"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-2)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
            )}
          >
            {copyStatus === "copied" ? (
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
            ) : copyStatus === "error" ? (
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {copyStatus === "copied"
                ? isZh
                  ? "已複製"
                  : "Copied"
                : copyStatus === "error"
                  ? isZh
                    ? "複製失敗"
                    : "Copy failed"
                  : isZh
                    ? "複製摘要"
                    : "Copy proof"}
            </span>
          </button>

          <button
            type="button"
            data-testid="backtest-proof-png-btn"
            aria-label={
              isZh ? "下載實證回測 PNG 圖卡" : "Download audited proof PNG card"
            }
            disabled={pngStatus === "saving"}
            title={pngError ?? undefined}
            onClick={() => void handleDownloadPng()}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:cursor-not-allowed",
              pngStatus === "saved"
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                : pngStatus === "error"
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#2a1f0b] dark:text-amber-200"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-2)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
            )}
          >
            {pngStatus === "saved" ? (
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
            ) : pngStatus === "error" ? (
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ImageDown className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {pngStatus === "saved"
                ? isZh
                  ? "已儲存"
                  : "Saved"
                : pngStatus === "error"
                  ? isZh
                    ? "下載失敗"
                    : "PNG failed"
                  : isZh
                    ? "PNG 圖卡"
                    : "PNG card"}
            </span>
          </button>

          <button
            type="button"
            data-testid="backtest-proof-toggle"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <span>
              {expanded
                ? isZh
                  ? "收起"
                  : "Hide"
                : isZh
                  ? "詳情"
                  : "Details"}
            </span>
            <ChevronDown
              className={cn(
                "size-3.5 shrink-0 transition-transform duration-150",
                expanded && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div
          data-testid="backtest-proof-tile"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-2)] px-3 py-2.5"
        >
          <div
            className="text-[11px] font-medium"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {isZh ? "判斷覆蓋率" : "Judgement Rate"}
          </div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-[var(--al-on-surface)]">
            {judgementValue}
          </div>
          <div
            className="mt-0.5 truncate text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {hallucinationSub}
          </div>
        </div>

        <div
          data-testid="backtest-proof-tile"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-2)] px-3 py-2.5"
        >
          <div
            className="text-[11px] font-medium"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {isZh ? "20 日風控疊層" : "20d Overlay"}
          </div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-[var(--al-on-surface)]">
            {overlayHeadline}
          </div>
          <div
            className="mt-0.5 truncate text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {overlaySub}
          </div>
        </div>

        <div
          data-testid="backtest-proof-tile"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-2)] px-3 py-2.5"
        >
          <div
            className="text-[11px] font-medium"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {isZh ? "無前視盲測" : "Blinding"}
          </div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-[var(--al-on-surface)]">
            {blindingHeadline}
          </div>
          <div
            className="mt-0.5 truncate text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {blindingSub}
          </div>
        </div>

        <div
          data-testid="backtest-proof-tile"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-2)] px-3 py-2.5"
        >
          <div
            className="text-[11px] font-medium"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {isZh ? "前瞻帳本" : "Prospective Ledger"}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-base font-semibold tabular-nums">
            {ledgerVerified ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                <span>{isZh ? "SHA-256 已驗證" : "SHA-256 Verified"}</span>
              </span>
            ) : (
              <span className="text-[var(--al-on-surface-muted)]">
                {isZh ? "未驗證" : "Unverified"}
              </span>
            )}
          </div>
          <div
            className="mt-0.5 truncate font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {ledgerSub}
          </div>
        </div>
      </div>

      {expanded ? (
        <div
          id={detailsId}
          data-testid="backtest-proof-details"
          className="mt-3 space-y-2.5 border-t border-[var(--al-outline)] pt-3 text-xs"
        >
          {prereg ? (
            <div
              data-testid="backtest-proof-prereg"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-2)] px-3 py-2 tabular-nums"
            >
              <span className="font-semibold text-[var(--al-on-surface)]">
                {isZh
                  ? `預註冊 20 日 (N=${prereg.n})`
                  : `Pre-registered 20d (N=${prereg.n})`}
              </span>
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                {fmtRatePct(prereg.hit_rate, 1)} {isZh ? "命中" : "hit"}
              </span>
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                1x {fmtSignedPct(prereg.net_excess_1x_pct, 2)}
              </span>
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                {fmtSignedPct(prereg.ls_return_pct, 1)} L/S
              </span>
              {prereg.loto_passes != null ? (
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    prereg.loto_passes
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                      : "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200",
                  )}
                >
                  {prereg.loto_passes
                    ? isZh
                      ? "LOTO 通過"
                      : "LOTO Pass"
                    : isZh
                      ? "LOTO 未通過"
                      : "LOTO Fail"}
                </span>
              ) : null}
            </div>
          ) : null}

          {data.short_5d_note ? (
            <p
              data-testid="backtest-proof-5d-note"
              className="leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {data.short_5d_note}
            </p>
          ) : null}

          {Array.isArray(data.caveats) && data.caveats.length > 0 ? (
            <div className="space-y-1">
              {isZh ? (
                <div className="font-semibold text-[var(--al-on-surface)]">
                  實證限制及風險提示
                </div>
              ) : null}
              <ul
                data-testid="backtest-proof-caveats"
                className="list-disc space-y-1 pl-4 leading-5"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {data.caveats.map((caveat, idx) => (
                  <li key={idx}>{caveat}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px]"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {data.model_id ? (
              <span>
                {isZh ? `模型：${data.model_id}` : `Model: ${data.model_id}`}
              </span>
            ) : null}
            {overlay?.net_excess_2x_pct != null ? (
              <span>
                {isZh
                  ? `2x 淨超額：${fmtSignedPct(overlay.net_excess_2x_pct, 2)}`
                  : `2x NetEx: ${fmtSignedPct(overlay.net_excess_2x_pct, 2)}`}
              </span>
            ) : null}
            {overlay?.loto_passes != null ? (
              <span>
                {isZh
                  ? `全組 LOTO：${overlay.loto_passes ? "通過" : "未通過"}`
                  : `Grand LOTO: ${overlay.loto_passes ? "Pass" : "Fail"}`}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export interface RiskOverlayGatePillProps {
  overlay?: ChiefVerdictRiskOverlay | null;
  className?: string;
}

/**
 * Compact, muted pill surfacing live Alpha-Risk-Overlay gate status on
 * Chief Verdict displays. Renders nothing when `overlay` is absent.
 */
export function RiskOverlayGatePill({
  overlay,
  className,
}: RiskOverlayGatePillProps) {
  if (!overlay) return null;

  const passed = Boolean(overlay.gating_passed);
  const reasonKey = (overlay.risk_gate_reason ?? "").trim().toLowerCase();
  const reasonLabel = formatRiskGateReason(overlay.risk_gate_reason);
  const isActiveRiskBlock = !passed && ACTIVE_RISK_BLOCK_REASONS.has(reasonKey);

  const label = passed
    ? "Risk Overlay · Clear"
    : `Risk Overlay · Gated (${reasonLabel})`;

  const tooltipParts: string[] = [];
  if (typeof overlay.deciding_reason === "string" && overlay.deciding_reason.trim()) {
    tooltipParts.push(overlay.deciding_reason.trim());
  }
  if (typeof overlay.vix_level === "number" && Number.isFinite(overlay.vix_level)) {
    tooltipParts.push(`VIX ${overlay.vix_level.toFixed(1)}`);
  }
  if (
    typeof overlay.round_trip_cost_bps === "number" &&
    Number.isFinite(overlay.round_trip_cost_bps)
  ) {
    tooltipParts.push(`${Math.round(overlay.round_trip_cost_bps)} bps`);
  }
  const calProb = overlay.overlay_metadata?.calibrated_probability_up;
  if (typeof calProb === "number" && Number.isFinite(calProb)) {
    tooltipParts.push(`Cal P(up) ${(calProb * 100).toFixed(1)}%`);
  }

  const toneClass = passed
    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
    : isActiveRiskBlock
      ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#2a1f0b] dark:text-amber-200"
      : "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200";

  return (
    <span
      data-testid="risk-overlay-gate-pill"
      data-overlay-status={passed ? "clear" : "gated"}
      data-gate-reason={overlay.risk_gate_reason ?? "none"}
      title={tooltipParts.length > 0 ? tooltipParts.join(" · ") : label}
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums",
        toneClass,
        className,
      )}
    >
      {passed ? (
        <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}
