"use client";

import { useState } from "react";

import * as api from "@/lib/api";
import { cn } from "@/lib/utils";

const SAFE_TICKER_RE = /^[A-Z0-9][A-Z0-9.\-]{0,15}$/;
const HKEX_SHORT_CODE_RE = /^(\d{1,4})\.HK$/;

export type TickerLogoSize = "xs" | "sm" | "md" | "lg";

export interface TickerLogoProps {
  ticker: string;
  /** Optional company name for accessible alt text when decorative is false. */
  name?: string;
  /** Preset square badge dimensions. Defaults to "sm" (24px). */
  size?: TickerLogoSize;
  /** Decorative by default (alt="" / aria-hidden="true") when paired with visible ticker text. */
  decorative?: boolean;
  className?: string;
}

const SIZE_STYLES: Record<TickerLogoSize, { box: string; px: number }> = {
  xs: { box: "size-5 rounded text-[9px]", px: 20 },
  sm: { box: "size-6 rounded-md text-[10px]", px: 24 },
  md: { box: "size-8 rounded-lg text-[11px]", px: 32 },
  lg: { box: "size-10 rounded-xl text-xs", px: 40 },
};

/**
 * Canonicalize US and HKEX ticker symbols for logo URLs so browser image cache
 * hits coalesce cleanly across shorthand and 4-digit padded HKEX aliases
 * (e.g. "700.hk" -> "0700.HK", "5.hk" -> "0005.HK", "nvda" -> "NVDA").
 * Rejects path-traversal sequences and invalid characters with "".
 */
export function canonicalizeLogoTicker(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed || trimmed.includes("..") || trimmed.includes("/") || trimmed.includes("\\")) {
    return "";
  }
  const normalized = trimmed.replace(/\s+/g, "").toUpperCase();
  if (!normalized || normalized.includes("..") || !SAFE_TICKER_RE.test(normalized)) {
    return "";
  }
  const hkMatch = HKEX_SHORT_CODE_RE.exec(normalized);
  if (hkMatch) {
    return `${hkMatch[1].padStart(4, "0")}.HK`;
  }
  return normalized;
}

function resolveLogoUrl(canonical: string): string {
  try {
    if (typeof api.logoUrl === "function") {
      return api.logoUrl(canonical);
    }
  } catch {
    /* Fall back cleanly when a test partially mocks "@/lib/api" without logoUrl. */
  }
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
  return `${base}/api/v1/logos/${encodeURIComponent(canonical)}`;
}

/** Build the canonical backend logo URL, or null when the ticker is invalid. */
export function buildCanonicalLogoUrl(ticker: string): string | null {
  const canonical = canonicalizeLogoTicker(ticker);
  if (!canonical) {
    return null;
  }
  return resolveLogoUrl(canonical);
}

/** Derive a concise 1–2 character monogram for the solid editorial fallback tile. */
export function getTickerMonogram(ticker: string): string {
  const canonical = canonicalizeLogoTicker(ticker);
  if (!canonical) {
    return "?";
  }
  if (canonical.endsWith(".HK")) {
    const stem = canonical.slice(0, -3).replace(/^0+/, "") || "0";
    return stem.slice(0, 2);
  }
  const base = canonical.split(".")[0] ?? canonical;
  const alnum = base.replace(/[^A-Z0-9]/g, "");
  return (alnum || canonical).slice(0, 2);
}

/**
 * Canonical company mark with instant HKEX cache-coalesced URL normalization
 * and a crisp solid Light/Dark editorial monogram fallback on image load error.
 */
export function TickerLogo({
  ticker,
  name,
  size = "sm",
  decorative = true,
  className,
}: TickerLogoProps) {
  const canonical = canonicalizeLogoTicker(ticker);
  const src = canonical ? resolveLogoUrl(canonical) : null;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const sizing = SIZE_STYLES[size];
  const isHkex = canonical.endsWith(".HK");
  const showFallback = !src || failedSrc === src;
  const label = name && canonical ? `${name} (${canonical}) logo` : canonical ? `${canonical} logo` : "Company logo";

  if (showFallback) {
    return (
      <span
        role={decorative ? undefined : "img"}
        aria-hidden={decorative ? "true" : undefined}
        aria-label={decorative ? undefined : label}
        title={decorative ? undefined : label}
        data-testid="ticker-logo-fallback"
        data-canonical-ticker={canonical || undefined}
        data-market={isHkex ? "hk" : "us"}
        className={cn(
          "inline-flex shrink-0 select-none items-center justify-center border font-mono font-bold uppercase leading-none tracking-tight tabular-nums",
          sizing.box,
          isHkex
            ? "border-[#d9b45b] bg-[#fef9eb] text-[#7c5a00] dark:border-[#9e771b] dark:bg-[#241d0c] dark:text-[#f5d57a]"
            : "border-slate-300 bg-slate-100 text-slate-800 dark:border-[#2c3a4f] dark:bg-[#1e293b] dark:text-slate-100",
          className,
        )}
      >
        {getTickerMonogram(canonical)}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={decorative ? "" : label}
      aria-hidden={decorative ? "true" : undefined}
      width={sizing.px}
      height={sizing.px}
      loading="lazy"
      decoding="async"
      data-testid="ticker-logo-img"
      data-canonical-ticker={canonical}
      data-market={isHkex ? "hk" : "us"}
      onError={() => setFailedSrc(src)}
      className={cn(
        "shrink-0 border border-slate-200 bg-white object-contain p-0.5 dark:border-[#2c3a4f] dark:bg-white",
        sizing.box,
        className,
      )}
    />
  );
}
