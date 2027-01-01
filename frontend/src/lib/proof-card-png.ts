/**
 * Viral Audited Research Proof sharing utilities for MarketPulse:
 * 1. `buildAuditedProofShareText(proof)` — crisp, zero-hype LinkedIn / WhatsApp /
 *    Markdown snippet built directly from live `BacktestProofResponse` metrics.
 * 2. `renderAuditedProofCardCanvas(proof)` & `downloadAuditedProofCardPng(proof)` —
 *    zero-dependency 1200×630 (@2× Retina 2400×1260 backing store) Museum-Editorial
 *    dark obsidian / brushed brass / ivory HTML5 Canvas 2D PNG card exporter with
 *    graceful non-throwing degradation in headless / JSDOM environments.
 */

import type { BacktestProofResponse } from "@/lib/api";

export const PROOF_CARD_WIDTH = 1200;
export const PROOF_CARD_HEIGHT = 630;
export const PROOF_CARD_RETINA_SCALE = 2;

export const PROOF_CARD_COMPLIANCE_FOOTER =
  "Research & Risk Intelligence · Not Investment Advice · Past Backtest != Future Results";

export interface AuditedProofAnnualInput {
  year: string | number;
  ls_return_pct?: number | null;
  lsReturnPct?: number | null;
  return_pct?: number | null;
  ls_sharpe?: number | null;
  lsSharpe?: number | null;
}

export interface AuditedProofAnnualPoint {
  year: string;
  lsReturnPct: number;
  lsSharpe: number | null;
}

export type AuditedProofPayload = BacktestProofResponse & {
  year_span?: string | null;
  yearly_ls_20d?:
    | readonly AuditedProofAnnualInput[]
    | Record<string, number>
    | null;
  annual_ls_20d?:
    | readonly AuditedProofAnnualInput[]
    | Record<string, number>
    | null;
  annual?: readonly AuditedProofAnnualInput[] | null;
  positive_years?: number | null;
  positive_years_total?: number | null;
  p_value_20d?: number | null;
};

export interface DownloadAuditedProofCardResult {
  ok: boolean;
  filename?: string;
  error?: string;
}

const FONT_SANS =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO =
  "'JetBrains Mono', 'SFMono-Regular', ui-monospace, Menlo, Monaco, Consolas, monospace";

/** Solid 6-digit hex Museum-Editorial palette matching MarketPulse share cards. */
const PALETTE = {
  bg: "#0c1322",
  panel: "#111a2e",
  panelDeep: "#0e1627",
  frame: "#1e293b",
  frameSoft: "#263449",
  gold: "#d4af37",
  goldBright: "#e7c664",
  goldDeep: "#b8860b",
  goldText: "#f0cf65",
  goldSoftBg: "#251f0e",
  goldSoftBorder: "#6b571d",
  ivory: "#f8fafc",
  textSecondary: "#cbd5e1",
  textMuted: "#94a3b8",
  textSubtle: "#64748b",
  emerald: "#10b981",
  emeraldText: "#34d399",
  emeraldBg: "#072a20",
  emeraldBorder: "#145c44",
  amber: "#f59e0b",
  amberText: "#fbbf24",
  amberBg: "#291d09",
  amberBorder: "#6b4c14",
  crimson: "#f43f5e",
  crimsonText: "#fb7185",
  crimsonBg: "#2b0f18",
  crimsonBorder: "#6e1f37",
} as const;

/**
 * Verified annual 20d Alpha-Risk-Overlay L/S returns from
 * `evals/backtest_results/grand_60_ticker_5year_master_results.json`
 * (`grand_840_regimes.unblinded_full_desk_alpha_overlay.20d.year.buckets`).
 * Used strictly as an optional-field fallback ONLY when the live payload matches
 * that exact canonical 60-stock 5-year artifact and omits `yearly_ls_20d`.
 */
const VERIFIED_60STOCK_5Y_ANNUAL_LS: readonly AuditedProofAnnualPoint[] = [
  { year: "2022", lsReturnPct: 3.5714, lsSharpe: 0.791 },
  { year: "2023", lsReturnPct: 0.5116, lsSharpe: 0.18 },
  { year: "2024", lsReturnPct: 10.3558, lsSharpe: 1.326 },
  { year: "2025", lsReturnPct: 10.6923, lsSharpe: 1.896 },
  { year: "2026", lsReturnPct: 4.7807, lsSharpe: 0.394 },
];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function fmtRatePct(value: number | null | undefined, digits = 1): string {
  if (!isFiniteNumber(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

function fmtPct(value: number | null | undefined, digits = 0): string {
  if (!isFiniteNumber(value)) return "—";
  return `${Number(value.toFixed(digits))}%`;
}

function fmtSignedPct(value: number | null | undefined, digits = 2): string {
  if (!isFiniteNumber(value)) return "—";
  const rounded = Number(value.toFixed(digits));
  const normalized = rounded === 0 ? 0 : rounded;
  const sign = normalized > 0 ? "+" : "";
  return `${sign}${normalized.toFixed(digits)}%`;
}

function fmtSharpe(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return "—";
  return value.toFixed(2);
}

function formatBlindingVerdict(verdict: string | null | undefined): string {
  const normalized = (verdict ?? "").trim().toUpperCase();
  if (normalized === "NO_MEMORIZATION_ADVANTAGE_DETECTED") {
    return "0 Memorization";
  }
  if (!normalized) return "Unchecked";
  if (normalized.includes("NOT_STATISTICALLY_SIGNIFICANT")) {
    return "No Sig. Bias";
  }
  return "Bias Flagged";
}

function normalizeAnnualSource(
  raw:
    | readonly AuditedProofAnnualInput[]
    | Record<string, number>
    | null
    | undefined,
): AuditedProofAnnualPoint[] {
  if (!raw) return [];
  const points: AuditedProofAnnualPoint[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const year = String(item.year ?? "").trim();
      if (!year) continue;
      const ret = isFiniteNumber(item.ls_return_pct)
        ? item.ls_return_pct
        : isFiniteNumber(item.lsReturnPct)
          ? item.lsReturnPct
          : isFiniteNumber(item.return_pct)
            ? item.return_pct
            : null;
      if (ret === null) continue;
      const sharpe = isFiniteNumber(item.ls_sharpe)
        ? item.ls_sharpe
        : isFiniteNumber(item.lsSharpe)
          ? item.lsSharpe
          : null;
      points.push({ year, lsReturnPct: ret, lsSharpe: sharpe });
    }
  } else if (typeof raw === "object") {
    for (const [yearKey, val] of Object.entries(raw)) {
      const year = yearKey.trim();
      if (!year || !isFiniteNumber(val)) continue;
      points.push({ year, lsReturnPct: val, lsSharpe: null });
    }
  }

  return points.sort((a, b) => a.year.localeCompare(b.year));
}

function matchesCanonical60Stock5YearArtifact(
  proof: AuditedProofPayload,
): boolean {
  const lsRet = proof.overlay_20d?.ls_return_pct;
  return (
    proof.source_file === "grand_60_ticker_5year_master_results.json" &&
    proof.universe_stocks === 60 &&
    proof.years_covered === 5 &&
    proof.total_evaluations === 1538 &&
    isFiniteNumber(lsRet) &&
    Math.abs(lsRet - 33.2447) < 0.05
  );
}

/**
 * Extract sorted annual 20d L/S returns from live payload fields
 * (`yearly_ls_20d` / `annual_ls_20d` / `annual`). Falls back cleanly to
 * verified 60-stock annual buckets strictly when the payload matches the
 * canonical 60-stock 5-year master artifact and omits those optional fields;
 * returns `[]` for all other payloads lacking annual data.
 */
export function extractAuditedAnnualLs(
  proof: AuditedProofPayload,
): AuditedProofAnnualPoint[] {
  const hasExplicitAnnualField =
    proof.yearly_ls_20d !== undefined ||
    proof.annual_ls_20d !== undefined ||
    proof.annual !== undefined;

  if (hasExplicitAnnualField) {
    const raw = proof.yearly_ls_20d ?? proof.annual_ls_20d ?? proof.annual;
    return normalizeAnnualSource(raw);
  }

  if (matchesCanonical60Stock5YearArtifact(proof)) {
    return VERIFIED_60STOCK_5Y_ANNUAL_LS.map((pt) => ({ ...pt }));
  }

  return [];
}

function extractYearSpan(
  proof: AuditedProofPayload,
  annual: readonly AuditedProofAnnualPoint[],
): string | null {
  if (typeof proof.year_span === "string" && proof.year_span.trim()) {
    return proof.year_span.trim();
  }
  if (annual.length >= 2) {
    return `${annual[0].year}–${annual[annual.length - 1].year}`;
  }
  if (Array.isArray(proof.caveats)) {
    for (const caveat of proof.caveats) {
      if (typeof caveat !== "string") continue;
      const match = caveat.match(/\b((?:19|20)\d{2})\s*[–-]\s*((?:19|20)\d{2})\b/);
      if (match) {
        return `${match[1]}–${match[2]}`;
      }
    }
  }
  return null;
}

function extractPositiveYearSummary(
  proof: AuditedProofPayload,
  annual: readonly AuditedProofAnnualPoint[],
): { positive: number; total: number } | null {
  if (annual.length > 0) {
    const positive = annual.filter((pt) => pt.lsReturnPct > 0).length;
    return { positive, total: annual.length };
  }
  if (
    isFiniteNumber(proof.positive_years) &&
    isFiniteNumber(proof.positive_years_total) &&
    proof.positive_years_total > 0
  ) {
    return {
      positive: Math.max(0, Math.round(proof.positive_years)),
      total: Math.max(1, Math.round(proof.positive_years_total)),
    };
  }
  return null;
}

function extractPValueClause(proof: AuditedProofPayload): string | null {
  if (isFiniteNumber(proof.p_value_20d)) {
    return `p=${proof.p_value_20d.toFixed(2)}`;
  }
  if (Array.isArray(proof.caveats)) {
    for (const caveat of proof.caveats) {
      if (typeof caveat !== "string") continue;
      const match = caveat.match(/\bp\s*=\s*([0-9]+(?:\.[0-9]+)?)/i);
      if (match) {
        return `p=${match[1]}`;
      }
    }
  }
  return null;
}

function buildScopeSummary(
  proof: AuditedProofPayload,
  yearSpan: string | null,
): string {
  const parts: string[] = [];
  if (isFiniteNumber(proof.universe_stocks) && proof.universe_stocks > 0) {
    parts.push(`${Math.round(proof.universe_stocks)} Stocks`);
  }
  if (isFiniteNumber(proof.years_covered) && proof.years_covered > 0) {
    const y = Math.round(proof.years_covered);
    parts.push(yearSpan ? `${y}Y (${yearSpan})` : `${y}Y`);
  } else if (yearSpan) {
    parts.push(yearSpan);
  }
  if (isFiniteNumber(proof.total_evaluations) && proof.total_evaluations > 0) {
    parts.push(`${Math.round(proof.total_evaluations).toLocaleString("en-US")} Evals`);
  }
  return parts.join(" · ") || "Multi-Year Research Audit";
}

/**
 * Deterministic PNG download filename derived from live payload scope
 * (e.g. `marketpulse-audited-proof-60stocks-5y.png`).
 */
export function auditedProofCardFilename(proof: AuditedProofPayload): string {
  const tokens: string[] = ["marketpulse-audited-proof"];
  if (isFiniteNumber(proof.universe_stocks) && proof.universe_stocks > 0) {
    tokens.push(`${Math.round(proof.universe_stocks)}stocks`);
  }
  if (isFiniteNumber(proof.years_covered) && proof.years_covered > 0) {
    tokens.push(`${Math.round(proof.years_covered)}y`);
  }
  return `${tokens.join("-")}.png`;
}

/**
 * Build a crisp, zero-hype, ready-to-paste LinkedIn / WhatsApp / Markdown
 * audited research proof snippet directly from the live `proof` payload.
 */
export function buildAuditedProofShareText(proof: AuditedProofPayload): string {
  const annual = extractAuditedAnnualLs(proof);
  const yearSpan = extractYearSpan(proof, annual);
  const posYears = extractPositiveYearSummary(proof, annual);
  const pClause = extractPValueClause(proof);
  const overlay = proof.overlay_20d;
  const prereg = proof.pre_registered_20d;
  const ledger = proof.prospective_ledger;

  const scopeLine = buildScopeSummary(proof, yearSpan);
  const modelSuffix =
    typeof proof.model_id === "string" && proof.model_id.trim()
      ? ` · Model: ${proof.model_id.trim()}`
      : "";

  const lines: string[] = [
    "MarketPulse — Audited Research Proof",
    `Scope: ${scopeLine}${modelSuffix}`,
    "",
  ];

  if (overlay) {
    const overlayParts: string[] = [
      `1x Net Excess ${fmtSignedPct(overlay.net_excess_1x_pct, 2)}`,
    ];
    if (isFiniteNumber(overlay.net_excess_2x_pct)) {
      overlayParts.push(`2x ${fmtSignedPct(overlay.net_excess_2x_pct, 2)}`);
    }
    if (isFiniteNumber(overlay.hit_rate)) {
      overlayParts.push(`${fmtRatePct(overlay.hit_rate, 1)} hit`);
    }
    if (isFiniteNumber(overlay.ls_return_pct)) {
      const sharpeBits: string[] = [];
      if (isFiniteNumber(overlay.ls_sharpe)) {
        sharpeBits.push(`L/S Sharpe ${fmtSharpe(overlay.ls_sharpe)}`);
      }
      if (isFiniteNumber(overlay.lo_sharpe)) {
        sharpeBits.push(`L/O Sharpe ${fmtSharpe(overlay.lo_sharpe)}`);
      }
      const sharpeSuffix =
        sharpeBits.length > 0 ? ` (${sharpeBits.join("; ")})` : "";
      overlayParts.push(
        `L/S ${fmtSignedPct(overlay.ls_return_pct, 1)}${sharpeSuffix}`,
      );
    }
    lines.push(`• 20d Alpha-Risk-Overlay: ${overlayParts.join(" · ")}`);
  }

  if (posYears) {
    const annualTape =
      annual.length > 0
        ? ` (${annual.map((pt) => `${pt.year} ${fmtSignedPct(pt.lsReturnPct, 1)}`).join(" · ")})`
        : "";
    const lotoBit =
      overlay?.loto_passes != null
        ? ` · Grand LOTO ${overlay.loto_passes ? "Pass" : "Fail"}`
        : "";
    lines.push(
      `• Calendar Stability: ${posYears.positive}/${posYears.total} positive L/S years${annualTape}${lotoBit}`,
    );
  } else if (overlay?.loto_passes != null) {
    lines.push(
      `• Breadth Audit: Grand LOTO ${overlay.loto_passes ? "Pass" : "Fail"}`,
    );
  }

  if (prereg) {
    const preParts: string[] = [];
    if (isFiniteNumber(prereg.net_excess_1x_pct)) {
      preParts.push(`1x ${fmtSignedPct(prereg.net_excess_1x_pct, 2)}`);
    }
    if (isFiniteNumber(prereg.ls_return_pct)) {
      preParts.push(`${fmtSignedPct(prereg.ls_return_pct, 1)} L/S`);
    }
    if (isFiniteNumber(prereg.hit_rate)) {
      preParts.push(`${fmtRatePct(prereg.hit_rate, 1)} hit`);
    }
    if (prereg.loto_passes != null) {
      preParts.push(prereg.loto_passes ? "LOTO Pass" : "LOTO Fail");
    }
    lines.push(
      `• Pre-Registered 20d (N=${Math.round(prereg.n)}): ${preParts.join(" · ")}`,
    );
  }

  const auditBits: string[] = [];
  if (overlay?.blinding_verdict) {
    const blindDetail =
      isFiniteNumber(overlay.blinding_unblinded_hit) &&
      isFiniteNumber(overlay.blinding_blinded_hit)
        ? ` (U ${fmtRatePct(overlay.blinding_unblinded_hit, 1)} vs B ${fmtRatePct(overlay.blinding_blinded_hit, 1)})`
        : "";
    auditBits.push(
      `Blinding: ${formatBlindingVerdict(overlay.blinding_verdict)}${blindDetail}`,
    );
  }
  if (isFiniteNumber(proof.judgement_completion_pct)) {
    auditBits.push(`${fmtPct(proof.judgement_completion_pct, 0)} completion`);
  }
  if (isFiniteNumber(proof.validator_real_hallucinations)) {
    const h = Math.max(0, Math.round(proof.validator_real_hallucinations));
    auditBits.push(
      `${h} real ${h === 1 ? "hallucination" : "hallucinations"} (Validator audited)`,
    );
  }
  if (auditBits.length > 0) {
    lines.push(`• Integrity & Validation: ${auditBits.join(" · ")}`);
  }

  if (ledger) {
    const ledgerState = ledger.ok ? "SHA-256 Verified" : "Unverified";
    const hashBit = ledger.ledger_head_hash_short
      ? ` · #${ledger.ledger_head_hash_short}`
      : "";
    lines.push(
      `• Prospective Ledger: ${ledgerState} (${ledger.predictions_checked} sealed · ${ledger.settlements_checked} settled${hashBit})`,
    );
  }

  lines.push("");

  const primaryCaveat =
    Array.isArray(proof.caveats) &&
    typeof proof.caveats[0] === "string" &&
    proof.caveats[0].trim().length > 0
      ? proof.caveats[0].trim()
      : pClause
        ? `Historical backtest is not statistically significant at p < 0.05 (20d net excess ${pClause}); research proof, not guaranteed alpha.`
        : "Historical backtest is research proof only, not statistically guaranteed alpha.";

  lines.push(`Honest caveat: ${primaryCaveat}`);
  lines.push(PROOF_CARD_COMPLIANCE_FOOTER);

  return lines.join("\n");
}

// ── HTML5 Canvas 2D Drawing Primitives ───────────────────────────────────────

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    width: number;
    height: number;
    radius: number;
    fill?: string;
    stroke?: string;
    lineWidth?: number;
  },
): void {
  traceRoundedRect(
    ctx,
    params.x,
    params.y,
    params.width,
    params.height,
    params.radius,
  );
  if (params.fill) {
    ctx.fillStyle = params.fill;
    ctx.fill();
  }
  if (params.stroke) {
    ctx.strokeStyle = params.stroke;
    ctx.lineWidth = params.lineWidth ?? 1;
    ctx.stroke();
  }
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (!collapsed) return "";
  if (typeof ctx.measureText !== "function") return collapsed;
  if (ctx.measureText(collapsed).width <= maxWidth) return collapsed;

  let truncated = collapsed;
  while (truncated.length > 1) {
    truncated = truncated.slice(0, -1).trimEnd();
    if (ctx.measureText(`${truncated}…`).width <= maxWidth) {
      return `${truncated}…`;
    }
  }
  return "…";
}

function measureWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  fallbackCharWidth = 7.5,
): number {
  if (typeof ctx.measureText === "function") {
    const measured = ctx.measureText(text).width;
    if (isFiniteNumber(measured) && measured > 0) return measured;
  }
  return text.length * fallbackCharWidth;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    height: number;
    text: string;
    font: string;
    fill: string;
    stroke: string;
    color: string;
    padX?: number;
    alignRight?: boolean;
  },
): { x: number; width: number } {
  ctx.font = params.font;
  const padX = params.padX ?? 14;
  const textWidth = measureWidth(ctx, params.text, 7);
  const width = Math.ceil(textWidth + padX * 2);
  const drawX = params.alignRight ? params.x - width : params.x;

  drawRoundedBox(ctx, {
    x: drawX,
    y: params.y,
    width,
    height: params.height,
    radius: params.height / 2,
    fill: params.fill,
    stroke: params.stroke,
    lineWidth: 1,
  });

  ctx.fillStyle = params.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(params.text, drawX + width / 2, params.y + params.height / 2 + 0.5);

  return { x: drawX, width };
}

function drawKpiCard(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    width: number;
    height: number;
    eyebrow: string;
    value: string;
    valueColor: string;
    accentColor: string;
    borderColor: string;
    subLine1: string;
    subLine1Color: string;
    subLine2: string;
  },
): void {
  drawRoundedBox(ctx, {
    x: params.x,
    y: params.y,
    width: params.width,
    height: params.height,
    radius: 12,
    fill: PALETTE.panel,
    stroke: params.borderColor,
    lineWidth: 1.2,
  });

  // Top accent rule
  drawRoundedBox(ctx, {
    x: params.x + 18,
    y: params.y,
    width: params.width - 36,
    height: 3,
    radius: 1.5,
    fill: params.accentColor,
  });

  const innerX = params.x + 20;
  const innerW = params.width - 40;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  ctx.font = `700 11px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textMuted;
  ctx.fillText(fitText(ctx, params.eyebrow, innerW), innerX, params.y + 30);

  ctx.font = `800 32px ${FONT_MONO}`;
  ctx.fillStyle = params.valueColor;
  ctx.fillText(fitText(ctx, params.value, innerW), innerX, params.y + 78);

  // Subtle internal hairline divider
  ctx.beginPath();
  ctx.moveTo(innerX, params.y + 98);
  ctx.lineTo(params.x + params.width - 20, params.y + 98);
  ctx.strokeStyle = PALETTE.frame;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = `700 12.5px ${FONT_MONO}`;
  ctx.fillStyle = params.subLine1Color;
  ctx.fillText(fitText(ctx, params.subLine1, innerW), innerX, params.y + 123);

  ctx.font = `500 12px ${FONT_SANS}`;
  ctx.fillStyle = PALETTE.textMuted;
  ctx.fillText(fitText(ctx, params.subLine2, innerW), innerX, params.y + 145);
}

/**
 * Render the 1200×630 (@2× Retina 2400×1260 backing store) Museum-Editorial
 * Audited Research Proof card onto a fresh HTML5 Canvas element.
 * Returns `null` cleanly when `document` or Canvas 2D context is unavailable.
 */
export function renderAuditedProofCardCanvas(
  proof: AuditedProofPayload,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;

  let canvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    canvas = document.createElement("canvas");
    canvas.width = PROOF_CARD_WIDTH * PROOF_CARD_RETINA_SCALE;
    canvas.height = PROOF_CARD_HEIGHT * PROOF_CARD_RETINA_SCALE;
    if (typeof canvas.getContext === "function") {
      ctx = canvas.getContext("2d");
    }
  } catch {
    return null;
  }

  if (!ctx) return null;

  const annual = extractAuditedAnnualLs(proof);
  const yearSpan = extractYearSpan(proof, annual);
  const posYears = extractPositiveYearSummary(proof, annual);
  const pClause = extractPValueClause(proof);
  const overlay = proof.overlay_20d;
  const prereg = proof.pre_registered_20d;
  const ledger = proof.prospective_ledger;
  const scopeText = buildScopeSummary(proof, yearSpan);

  ctx.save();
  if (typeof ctx.scale === "function") {
    ctx.scale(PROOF_CARD_RETINA_SCALE, PROOF_CARD_RETINA_SCALE);
  }

  // ── Background & Museum-Editorial Frame ──────────────────────────────────
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, PROOF_CARD_WIDTH, PROOF_CARD_HEIGHT);

  if (typeof ctx.createRadialGradient === "function") {
    ctx.save();
    ctx.globalAlpha = 0.08;
    const ambient = ctx.createRadialGradient(
      PROOF_CARD_WIDTH * 0.86,
      56,
      10,
      PROOF_CARD_WIDTH * 0.86,
      56,
      520,
    );
    ambient.addColorStop(0, PALETTE.gold);
    ambient.addColorStop(1, PALETTE.bg);
    ctx.fillStyle = ambient;
    ctx.fillRect(0, 0, PROOF_CARD_WIDTH, PROOF_CARD_HEIGHT);
    ctx.restore();
  }

  drawRoundedBox(ctx, {
    x: 1,
    y: 1,
    width: PROOF_CARD_WIDTH - 2,
    height: PROOF_CARD_HEIGHT - 2,
    radius: 14,
    stroke: PALETTE.frame,
    lineWidth: 1.5,
  });

  // Top brushed-brass accent bar
  if (typeof ctx.createLinearGradient === "function") {
    const barGrad = ctx.createLinearGradient(0, 0, PROOF_CARD_WIDTH, 0);
    barGrad.addColorStop(0, PALETTE.goldDeep);
    barGrad.addColorStop(0.5, PALETTE.goldBright);
    barGrad.addColorStop(1, PALETTE.gold);
    ctx.fillStyle = barGrad;
  } else {
    ctx.fillStyle = PALETTE.gold;
  }
  ctx.fillRect(0, 0, PROOF_CARD_WIDTH, 4);

  // ── Zone 1: Top Brand Bar ────────────────────────────────────────────────
  ctx.beginPath();
  ctx.moveTo(56, 37);
  ctx.lineTo(63, 44);
  ctx.lineTo(56, 51);
  ctx.lineTo(49, 44);
  ctx.closePath();
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `800 15px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText("MARKETPULSE", 74, 44.5);

  drawPill(ctx, {
    x: 204,
    y: 31,
    height: 26,
    text: "AUDITED RESEARCH PROOF",
    font: `700 11px ${FONT_MONO}`,
    fill: PALETTE.goldSoftBg,
    stroke: PALETTE.goldSoftBorder,
    color: PALETTE.goldText,
    padX: 13,
  });

  drawPill(ctx, {
    x: 1152,
    y: 30,
    height: 28,
    text: scopeText,
    font: `600 12px ${FONT_MONO}`,
    fill: PALETTE.panel,
    stroke: PALETTE.frameSoft,
    color: PALETTE.ivory,
    padX: 16,
    alignRight: true,
  });

  ctx.beginPath();
  ctx.moveTo(48, 74);
  ctx.lineTo(1152, 74);
  ctx.strokeStyle = PALETTE.frame;
  ctx.lineWidth = 1;
  ctx.stroke();

  // ── Zone 2: Editorial Masthead Subtitle ──────────────────────────────────
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 25px ${FONT_SANS}`;
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText("Alpha-Risk-Overlay · 20d Audited Track Record", 48, 112);

  const subtitleBits: string[] = ["Zero-Lookahead Out-of-Sample Evaluation"];
  if (typeof proof.model_id === "string" && proof.model_id.trim()) {
    subtitleBits.push(`Model: ${proof.model_id.trim()}`);
  }
  if (overlay?.loto_passes != null) {
    subtitleBits.push(`Grand LOTO: ${overlay.loto_passes ? "Pass" : "Fail"}`);
  }
  ctx.font = `500 13px ${FONT_SANS}`;
  ctx.fillStyle = PALETTE.textMuted;
  ctx.fillText(fitText(ctx, subtitleBits.join(" · "), 760), 48, 136);

  if (pClause) {
    ctx.textAlign = "right";
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.textSecondary;
    ctx.fillText(
      `Honest Significance: ${pClause} (Research Proof)`,
      1152,
      136,
    );
  }

  // ── Zone 3: 4 Clean KPI Cards ────────────────────────────────────────────
  const kpiY = 156;
  const kpiH = 166;
  const kpiW = 264;
  const kpiGap = 16;
  const kpiX = (idx: number) => 48 + idx * (kpiW + kpiGap);

  // KPI 1: 20d Net Excess
  const netEx1x = overlay?.net_excess_1x_pct;
  const netExPos = isFiniteNumber(netEx1x) && netEx1x >= 0;
  drawKpiCard(ctx, {
    x: kpiX(0),
    y: kpiY,
    width: kpiW,
    height: kpiH,
    eyebrow: "20D NET EXCESS (1X)",
    value: fmtSignedPct(netEx1x, 2),
    valueColor: isFiniteNumber(netEx1x)
      ? netExPos
        ? PALETTE.emeraldText
        : PALETTE.crimsonText
      : PALETTE.ivory,
    accentColor: isFiniteNumber(netEx1x)
      ? netExPos
        ? PALETTE.emerald
        : PALETTE.crimson
      : PALETTE.gold,
    borderColor: isFiniteNumber(netEx1x)
      ? netExPos
        ? PALETTE.emeraldBorder
        : PALETTE.crimsonBorder
      : PALETTE.frame,
    subLine1: isFiniteNumber(overlay?.net_excess_2x_pct)
      ? `2x Friction: ${fmtSignedPct(overlay?.net_excess_2x_pct, 2)}`
      : "Standard 1x friction",
    subLine1Color: PALETTE.textSecondary,
    subLine2: `${fmtRatePct(overlay?.hit_rate, 1)} Dir. Hit · L/O ${fmtSharpe(overlay?.lo_sharpe)} Sh`,
  });

  // KPI 2: 20d L/S Return & Sharpe
  const lsRet = overlay?.ls_return_pct;
  const lsPos = isFiniteNumber(lsRet) && lsRet >= 0;
  drawKpiCard(ctx, {
    x: kpiX(1),
    y: kpiY,
    width: kpiW,
    height: kpiH,
    eyebrow: "20D L/S RETURN & SHARPE",
    value: fmtSignedPct(lsRet, 1),
    valueColor: isFiniteNumber(lsRet)
      ? lsPos
        ? PALETTE.goldText
        : PALETTE.crimsonText
      : PALETTE.ivory,
    accentColor: PALETTE.gold,
    borderColor: PALETTE.goldSoftBorder,
    subLine1: `L/S Sharpe ${fmtSharpe(overlay?.ls_sharpe)} · L/O ${fmtSharpe(overlay?.lo_sharpe)}`,
    subLine1Color: PALETTE.goldText,
    subLine2: prereg
      ? `Pre-Reg N=${Math.round(prereg.n)} · ${fmtSignedPct(prereg.ls_return_pct, 1)} L/S`
      : "Compounded 20d long/short",
  });

  // KPI 3: Calendar Years Positive (or Completion & LOTO when annual data omitted)
  if (posYears) {
    const allPositive = posYears.positive === posYears.total;
    drawKpiCard(ctx, {
      x: kpiX(2),
      y: kpiY,
      width: kpiW,
      height: kpiH,
      eyebrow: "CALENDAR YEARS POSITIVE",
      value: `${posYears.positive}/${posYears.total} Yrs`,
      valueColor: allPositive ? PALETTE.emeraldText : PALETTE.ivory,
      accentColor: allPositive ? PALETTE.emerald : PALETTE.gold,
      borderColor: allPositive ? PALETTE.emeraldBorder : PALETTE.frame,
      subLine1: allPositive
        ? "Every calendar year positive"
        : `${posYears.positive} of ${posYears.total} positive L/S years`,
      subLine1Color: allPositive ? PALETTE.emeraldText : PALETTE.textSecondary,
      subLine2: `Completion ${fmtPct(proof.judgement_completion_pct, 0)} · LOTO ${
        overlay?.loto_passes === true
          ? "Pass"
          : overlay?.loto_passes === false
            ? "Fail"
            : "—"
      }`,
    });
  } else {
    const lotoPass = overlay?.loto_passes === true;
    drawKpiCard(ctx, {
      x: kpiX(2),
      y: kpiY,
      width: kpiW,
      height: kpiH,
      eyebrow: "COMPLETION & BREADTH",
      value: fmtPct(proof.judgement_completion_pct, 0),
      valueColor: PALETTE.emeraldText,
      accentColor: lotoPass ? PALETTE.emerald : PALETTE.gold,
      borderColor: lotoPass ? PALETTE.emeraldBorder : PALETTE.frame,
      subLine1: `Grand LOTO: ${
        overlay?.loto_passes === true
          ? "Pass"
          : overlay?.loto_passes === false
            ? "Fail"
            : "Unchecked"
      }`,
      subLine1Color: lotoPass ? PALETTE.emeraldText : PALETTE.textSecondary,
      subLine2: prereg
        ? `Pre-Reg 20d: ${fmtRatePct(prereg.hit_rate, 1)} hit (N=${Math.round(prereg.n)})`
        : "Zero-lookahead discipline",
    });
  }

  // KPI 4: Blinding & Hallucinations
  const hallucinations = isFiniteNumber(proof.validator_real_hallucinations)
    ? Math.max(0, Math.round(proof.validator_real_hallucinations))
    : null;
  const blindingLabel = formatBlindingVerdict(overlay?.blinding_verdict);
  const blindingClean =
    blindingLabel === "0 Memorization" &&
    (hallucinations === null || hallucinations === 0);
  const blindSub =
    isFiniteNumber(overlay?.blinding_unblinded_hit) &&
    isFiniteNumber(overlay?.blinding_blinded_hit)
      ? `${blindingLabel} · ${fmtRatePct(overlay?.blinding_unblinded_hit, 1)} vs ${fmtRatePct(overlay?.blinding_blinded_hit, 1)}`
      : `${blindingLabel} · Blinded audit`;
  const realHallucinationLabel =
    hallucinations !== null
      ? `${hallucinations} real ${hallucinations === 1 ? "hallucination" : "hallucinations"}`
      : "Validator audited";

  drawKpiCard(ctx, {
    x: kpiX(3),
    y: kpiY,
    width: kpiW,
    height: kpiH,
    eyebrow: "BLINDING & HALLUCINATIONS",
    value: hallucinations !== null ? `${hallucinations} Real` : "Audited",
    valueColor: blindingClean ? PALETTE.emeraldText : PALETTE.amberText,
    accentColor: blindingClean ? PALETTE.emerald : PALETTE.amber,
    borderColor: blindingClean ? PALETTE.emeraldBorder : PALETTE.amberBorder,
    subLine1: realHallucinationLabel,
    subLine1Color: blindingClean ? PALETTE.emeraldText : PALETTE.amberText,
    subLine2: blindSub,
  });

  // ── Zone 4: 5-Year Annual L/S Bar Chart Strip (or Graceful Fallback) ────
  const stripX = 48;
  const stripY = 340;
  const stripW = 1104;
  const stripH = 198;

  drawRoundedBox(ctx, {
    x: stripX,
    y: stripY,
    width: stripW,
    height: stripH,
    radius: 12,
    fill: PALETTE.panel,
    stroke: PALETTE.frame,
    lineWidth: 1.2,
  });

  if (annual.length > 0) {
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(
      "ANNUAL 20D LONG/SHORT RETURN BY CALENDAR YEAR",
      stripX + 22,
      stripY + 28,
    );

    ctx.textAlign = "right";
    ctx.font = `600 11.5px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.textSecondary;
    const positiveCount = annual.filter((pt) => pt.lsReturnPct > 0).length;
    ctx.fillText(
      `${positiveCount}/${annual.length} Calendar Years Positive · 1x Net Friction`,
      stripX + stripW - 22,
      stripY + 28,
    );

    const chartLeft = stripX + 24;
    const chartWidth = stripW - 48;
    const colGap = 16;
    const cols = annual.slice(0, 7);
    const colW = (chartWidth - colGap * Math.max(0, cols.length - 1)) / cols.length;

    const maxAbs = Math.max(
      1,
      ...cols.map((pt) => Math.abs(pt.lsReturnPct)),
    );
    const hasNegatives = cols.some((pt) => pt.lsReturnPct < 0);

    const trackTop = stripY + 44;
    const trackH = 136;
    const baselineY = hasNegatives ? trackTop + 74 : trackTop + 98;
    const maxPosBarH = hasNegatives ? 46 : 68;
    const maxNegBarH = 34;

    cols.forEach((pt, idx) => {
      const cx = chartLeft + idx * (colW + colGap);
      const isPositive = pt.lsReturnPct >= 0;

      // Subtle card column track
      drawRoundedBox(ctx, {
        x: cx,
        y: trackTop,
        width: colW,
        height: trackH,
        radius: 8,
        fill: PALETTE.panelDeep,
        stroke: PALETTE.frame,
        lineWidth: 1,
      });

      // Baseline axis
      ctx.beginPath();
      ctx.moveTo(cx + 14, baselineY);
      ctx.lineTo(cx + colW - 14, baselineY);
      ctx.strokeStyle = PALETTE.frameSoft;
      ctx.lineWidth = 1;
      ctx.stroke();

      const ratio = Math.min(1, Math.abs(pt.lsReturnPct) / maxAbs);
      const barW = Math.min(84, Math.max(36, colW - 56));
      const barX = cx + (colW - barW) / 2;

      if (isPositive) {
        const barH = pt.lsReturnPct > 0 ? Math.max(8, Math.round(ratio * maxPosBarH)) : 2;
        const barY = baselineY - barH;
        drawRoundedBox(ctx, {
          x: barX,
          y: barY,
          width: barW,
          height: barH,
          radius: 4,
          fill: idx === cols.length - 1 ? PALETTE.gold : PALETTE.emerald,
        });

        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.font = `700 13px ${FONT_MONO}`;
        ctx.fillStyle =
          idx === cols.length - 1 ? PALETTE.goldText : PALETTE.emeraldText;
        ctx.fillText(fmtSignedPct(pt.lsReturnPct, 1), cx + colW / 2, barY - 8);
      } else {
        const barH = Math.max(8, Math.round(ratio * maxNegBarH));
        drawRoundedBox(ctx, {
          x: barX,
          y: baselineY,
          width: barW,
          height: barH,
          radius: 4,
          fill: PALETTE.crimson,
        });

        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.font = `700 13px ${FONT_MONO}`;
        ctx.fillStyle = PALETTE.crimsonText;
        ctx.fillText(
          fmtSignedPct(pt.lsReturnPct, 1),
          cx + colW / 2,
          baselineY - 8,
        );
      }

      // Calendar year label
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.font = `800 13px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.ivory;
      ctx.fillText(pt.year, cx + colW / 2, trackTop + trackH - 12);
    });
  } else {
    // Graceful fallback strip when `yearly_ls_20d` / annual array is omitted
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 11px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(
      "PRE-REGISTERED & FRICTION STRESS AUDIT BREAKDOWN",
      stripX + 22,
      stripY + 28,
    );

    ctx.textAlign = "right";
    ctx.font = `600 11.5px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText(
      "Live Payload Metrics · No Synthetic Annual Extrapolation",
      stripX + stripW - 22,
      stripY + 28,
    );

    const boxes = [
      {
        title: "PRE-REGISTERED 20D",
        headline: prereg
          ? `N=${Math.round(prereg.n)} · ${fmtSignedPct(prereg.ls_return_pct, 1)} L/S`
          : "Not attached",
        detail: prereg
          ? `${fmtRatePct(prereg.hit_rate, 1)} hit · 1x ${fmtSignedPct(prereg.net_excess_1x_pct, 2)} · LOTO ${
              prereg.loto_passes ? "Pass" : "Fail"
            }`
          : "Optional cohort omitted in payload",
      },
      {
        title: "FRICTION STRESS & LOTO",
        headline: `1x ${fmtSignedPct(overlay?.net_excess_1x_pct, 2)} · 2x ${fmtSignedPct(overlay?.net_excess_2x_pct, 2)}`,
        detail: `Grand LOTO: ${
          overlay?.loto_passes === true
            ? "Pass"
            : overlay?.loto_passes === false
              ? "Fail"
              : "Unchecked"
        } · Completion ${fmtPct(proof.judgement_completion_pct, 0)}`,
      },
      {
        title: "METHODOLOGY HONESTY",
        headline: pClause ? `20d Excess ${pClause}` : "Research Proof Only",
        detail:
          Array.isArray(proof.caveats) && proof.caveats[0]
            ? proof.caveats[0]
            : "5d horizon is noise after frictions; 20d is primary.",
      },
    ];

    const innerGap = 16;
    const innerW = (stripW - 48 - innerGap * 2) / 3;
    boxes.forEach((box, idx) => {
      const bx = stripX + 24 + idx * (innerW + innerGap);
      const by = stripY + 46;
      const bh = 132;
      drawRoundedBox(ctx, {
        x: bx,
        y: by,
        width: innerW,
        height: bh,
        radius: 10,
        fill: PALETTE.panelDeep,
        stroke: PALETTE.frame,
        lineWidth: 1,
      });

      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.font = `700 10.5px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.goldText;
      ctx.fillText(box.title, bx + 18, by + 30);

      ctx.font = `800 18px ${FONT_MONO}`;
      ctx.fillStyle = PALETTE.ivory;
      ctx.fillText(fitText(ctx, box.headline, innerW - 36), bx + 18, by + 68);

      ctx.font = `500 12px ${FONT_SANS}`;
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText(fitText(ctx, box.detail, innerW - 36), bx + 18, by + 102);
    });
  }

  // ── Zone 5: Bottom Integrity & Compliance Bar ────────────────────────────
  ctx.beginPath();
  ctx.moveTo(48, 558);
  ctx.lineTo(1152, 558);
  ctx.strokeStyle = PALETTE.frame;
  ctx.lineWidth = 1;
  ctx.stroke();

  const ledgerOk = Boolean(ledger?.ok);
  const badge = drawPill(ctx, {
    x: 48,
    y: 576,
    height: 28,
    text: ledgerOk ? "SHA-256 Verified Ledger" : "Prospective Ledger Unverified",
    font: `700 11.5px ${FONT_MONO}`,
    fill: ledgerOk ? PALETTE.emeraldBg : PALETTE.panel,
    stroke: ledgerOk ? PALETTE.emeraldBorder : PALETTE.frameSoft,
    color: ledgerOk ? PALETTE.emeraldText : PALETTE.textMuted,
    padX: 14,
  });

  if (ledger) {
    const hashBit = ledger.ledger_head_hash_short
      ? ` · #${ledger.ledger_head_hash_short}`
      : "";
    const ledgerDetail = `${ledger.predictions_checked} sealed · ${ledger.settlements_checked} settled${hashBit}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `600 11.5px ${FONT_MONO}`;
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText(
      fitText(ctx, ledgerDetail, 340),
      badge.x + badge.width + 12,
      590,
    );
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = `500 11.5px ${FONT_SANS}`;
  ctx.fillStyle = PALETTE.textMuted;
  ctx.fillText(PROOF_CARD_COMPLIANCE_FOOTER, 1152, 590);

  ctx.restore();
  return canvas;
}

function revokeObjectUrlSafely(url: string): void {
  try {
    if (
      typeof URL !== "undefined" &&
      typeof URL.revokeObjectURL === "function"
    ) {
      URL.revokeObjectURL(url);
    }
  } catch {
    /* ignore revoke failures */
  }
}

function triggerPngBlobDownload(blob: Blob, filename: string): boolean {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    window.setTimeout(() => {
      revokeObjectUrlSafely(objectUrl);
    }, 1000);
  }
  return true;
}

function pngDataUrlToBlob(dataUrl: string): Blob | null {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1 || typeof atob !== "function") return null;
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  if (!header.includes("image/png") || !header.includes(";base64")) {
    return null;
  }
  try {
    const binary = atob(dataUrl.slice(commaIdx + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: "image/png" });
  } catch {
    return null;
  }
}

/**
 * Render and trigger download of the 1200×630 (@2× Retina) Audited Research
 * Proof PNG card (`marketpulse-audited-proof-60stocks-5y.png`). Never throws:
 * returns `{ ok, filename, error }` cleanly in browser and headless/JSDOM
 * environments.
 */
export async function downloadAuditedProofCardPng(
  proof: AuditedProofPayload,
): Promise<DownloadAuditedProofCardResult> {
  const filename = auditedProofCardFilename(proof);

  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      ok: false,
      filename,
      error: "Browser environment unavailable for PNG export.",
    };
  }

  const canvas = renderAuditedProofCardCanvas(proof);
  if (!canvas) {
    return {
      ok: false,
      filename,
      error: "HTML5 Canvas 2D context unavailable.",
    };
  }

  let pngBlob: Blob | null = null;
  if (typeof canvas.toBlob === "function") {
    pngBlob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((blob) => resolve(blob), "image/png");
      } catch {
        resolve(null);
      }
    });
  }

  if (!pngBlob && typeof canvas.toDataURL === "function") {
    try {
      const dataUrl = canvas.toDataURL("image/png");
      pngBlob = pngDataUrlToBlob(dataUrl);
    } catch {
      pngBlob = null;
    }
  }

  if (!pngBlob) {
    return {
      ok: false,
      filename,
      error: "Unable to encode PNG image.",
    };
  }

  try {
    const downloaded = triggerPngBlobDownload(pngBlob, filename);
    if (!downloaded) {
      return {
        ok: false,
        filename,
        error: "Browser Blob download unavailable.",
      };
    }
    return { ok: true, filename };
  } catch {
    return {
      ok: false,
      filename,
      error: "Failed to trigger PNG download.",
    };
  }
}
