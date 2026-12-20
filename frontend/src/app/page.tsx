"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Brain,
  Compass,
  FileSearch,
  Layers,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";

import { fetchLatestSignal } from "@/lib/api";
import { stripCitationTags } from "@/lib/citations";
import { useMarket, marketForTicker } from "@/lib/market-context";
import type { Signal, SignalCard } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MetricChip,
  Pill,
  type PillVariant,
  Term,
} from "@/components/primitives";

const STARTER_TICKERS: Record<"us" | "hk", readonly string[]> = {
  us: ["NVDA", "MSFT", "LLY", "TSLA", "TSM", "AMD"],
  hk: ["0700.HK", "9988.HK", "1299.HK", "0005.HK", "3690.HK"],
};

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "amber",
};

const HUB_CARDS = [
  {
    icon: Compass,
    hub: "Desk",
    title: "Decision Desk & Watchlist",
    href: "/tickers",
    subLinks: [
      { label: "Watchlist", href: "/list" },
      { label: "Sectors", href: "/sectors" },
    ],
    description:
      "Run the 4-analyst debate board on any US or HKEX symbol, inspect the weighted House Verdict, and track sector breadth.",
    cta: "Open Desk",
  },
  {
    icon: FileSearch,
    hub: "Research",
    title: "Signals, Memos & Supply Chain",
    href: "/signals",
    subLinks: [
      { label: "Reports", href: "/reports" },
      { label: "Supply Chain", href: "/supply-chain" },
    ],
    description:
      "Browse grounded signal cards with clickable PageIndex filing citations, archived full reports, and upstream-downstream ripple graphs.",
    cta: "Open Research",
  },
  {
    icon: TrendingUp,
    hub: "Performance",
    title: "Directional Accuracy & Track Record",
    href: "/performance",
    subLinks: [{ label: "Track Record", href: "/accuracy" }],
    description:
      "Audit active directional hit rates, coverage, Wilson 95% intervals, and 5-trading-day outcomes vs SPY and Hang Seng.",
    cta: "Open Performance",
  },
  {
    icon: Users,
    hub: "Analysts",
    title: "Specialist Desks & Custom Skills",
    href: "/agents",
    subLinks: [],
    description:
      "Configure Supply Chain, Value, Momentum, and Risk desks or author custom skill-backed analysts for the next board run.",
    cta: "Manage Analysts",
  },
  {
    icon: Activity,
    hub: "System",
    title: "Telemetry, Spend & Model Settings",
    href: "/observability",
    subLinks: [
      { label: "Token Spend", href: "/spend" },
      { label: "Model Settings", href: "/settings" },
    ],
    description:
      "Inspect stage latency, Hybrid RAG + PageIndex hit quality, token spend, and browser-local BYO API model configuration.",
    cta: "Open System",
  },
] as const;

const ENGINE_PILLARS = [
  {
    icon: Layers,
    label: "Hybrid BM25+ & Vector RRF",
    detail: "Fuses exact ticker/CJK lexical search with dense semantic recall.",
  },
  {
    icon: BookOpen,
    label: "PageIndex Tree Retrieval",
    detail: "Navigates SEC 10-K/10-Q headings to exact section paths & page quotes.",
  },
  {
    icon: Brain,
    label: "Zero-Lookahead Agent Memory",
    detail: "Recalls prior theses & calibrated lessons strictly filtered by cutoff date.",
  },
  {
    icon: ShieldCheck,
    label: "Programmatic Verification",
    detail: "Deterministic numerical, structural quality, and citation grounding gates.",
  },
] as const;

function confidenceToPct(value: number | null | undefined): number | null {
  if (value == null || Number.isNaN(value)) return null;
  const normalized = value <= 1 ? value * 100 : value * 10;
  return Math.max(0, Math.min(Math.round(normalized), 100));
}

function LiveSignalPreview({ card, ticker }: { card: SignalCard | null; ticker: string }) {
  if (!card) {
    return (
      <div className="al-glass flex flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="al-eyebrow">Latest signal · {ticker}</div>
              <h2 className="mt-1 text-lg">Ready for first coverage</h2>
            </div>
            <Pill variant="gray">standby</Pill>
          </div>
          <p className="mt-3 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Run a multi-analyst board or seed demo data to preview a live{" "}
            <Term name="signal card">signal card</Term> with verified PageIndex citations right here.
          </p>
        </div>
        <div className="mt-4">
          <Link href={`/tickers?ticker=${encodeURIComponent(ticker)}`}>
            <Button className="al-gold-gradient rounded-full px-4">
              <Sparkles data-icon="inline-start" className="size-4" aria-hidden />
              Analyze {ticker}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const pct = confidenceToPct(card.confidence) ?? 0;
  const sourceCount = card.sources?.length ?? 0;

  return (
    <Link
      href={`/signals/${card.id}`}
      className="al-glass al-card-interactive group flex flex-col justify-between p-5"
    >
      <div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="al-eyebrow">Latest verified signal</div>
            <div className="mt-1 flex items-center gap-2">
              <h2 className="font-mono text-xl font-extrabold tracking-tight">{card.ticker}</h2>
              <ArrowUpRight
                className="size-4 opacity-50 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-1.5">
            <Pill variant={SIGNAL_VARIANT[card.signal]}>{card.signal.toLowerCase()}</Pill>
            {card.validation_score ? (
              <Pill variant={card.validation_score.toUpperCase().includes("PASS") ? "green" : "amber"}>
                {card.validation_score.toLowerCase()}
              </Pill>
            ) : null}
          </div>
        </div>

        {card.one_line ? (
          <p className="mt-3 text-sm leading-6">{stripCitationTags(card.one_line)}</p>
        ) : null}

        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          {card.key_catalyst ? (
            <div className="rounded-xl border border-border/70 bg-background/40 p-3">
              <div className="al-eyebrow">Catalyst</div>
              <p className="mt-1 line-clamp-2 leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                {stripCitationTags(card.key_catalyst)}
              </p>
            </div>
          ) : null}
          {card.key_risk ? (
            <div className="rounded-xl border border-border/70 bg-background/40 p-3">
              <div className="al-eyebrow">Invalidation risk</div>
              <p className="mt-1 line-clamp-2 leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                {stripCitationTags(card.key_risk)}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
        <MetricChip
          label="Conviction"
          value={card.conviction_stated === false ? "not stated" : `${card.conviction ?? 3}/5`}
        />
        <MetricChip label="Evidence" value={`${pct}%`} />
        <MetricChip label="Sources" value={`${sourceCount}`} />
      </div>
    </Link>
  );
}

export default function HomePage() {
  const router = useRouter();
  const { market, setMarket } = useMarket();
  const [symbolInput, setSymbolInput] = useState("");

  const previewTicker = market === "hk" ? "0700.HK" : "NVDA";
  const starterSymbols = STARTER_TICKERS[market];

  const demo = useQuery({
    queryKey: ["landing", "demo-signal", previewTicker],
    queryFn: () => fetchLatestSignal(previewTicker),
    retry: false,
    staleTime: 60_000,
  });

  function handleTickerJump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = symbolInput.trim().toUpperCase().replace(/\s+/g, "");
    if (!cleaned) return;
    setMarket(marketForTicker(cleaned));
    router.push(`/tickers?ticker=${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="space-y-8">
      {/* Executive Command Header + Instant Ticker Jump */}
      <section className="al-glass relative overflow-hidden p-6 md:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
          }}
        />
        <div className="grid gap-6 lg:grid-cols-[1.25fr_0.95fr] lg:items-end">
          <div className="space-y-4">
            <div
              className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold"
              style={{
                borderColor: "color-mix(in srgb, var(--al-gold) 35%, var(--al-outline))",
                background: "color-mix(in srgb, var(--al-gold) 8%, transparent)",
                color: "var(--al-gold)",
              }}
            >
              <Sparkles className="size-3.5" aria-hidden />
              Multi-Analyst Research Desk · US &amp; HKEX
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
              Institutional equity debate — with every citation verified.
            </h1>

            <p className="max-w-2xl text-sm leading-6 md:text-base" style={{ color: "var(--al-on-surface-muted)" }}>
              Four specialist AI desks debate each stock using Hybrid RAG, hierarchical PageIndex filing retrieval,
              and zero-lookahead memory, then grade every directional call against 5-trading-day closes.
            </p>
          </div>

          {/* Instant ticker jump bar */}
          <div className="space-y-3 rounded-2xl border border-border/80 bg-background/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="al-eyebrow">Quick Desk Launch</span>
              <span className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
                Press{" "}
                <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                  ⌘K
                </kbd>{" "}
                anywhere
              </span>
            </div>

            <form onSubmit={handleTickerJump} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
                  style={{ color: "var(--al-on-surface-muted)" }}
                  aria-hidden
                />
                <input
                  type="text"
                  value={symbolInput}
                  onChange={(e) => setSymbolInput(e.target.value)}
                  placeholder={market === "hk" ? "Jump to ticker (e.g. 0700.HK, 9988.HK)" : "Jump to ticker (e.g. NVDA, MSFT, LLY)"}
                  aria-label="Jump to ticker symbol"
                  className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 font-mono text-sm focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
                />
              </div>
              <Button type="submit" className="al-gold-gradient shrink-0 rounded-xl px-4">
                Analyze
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              {starterSymbols.map((sym) => (
                <Link
                  key={sym}
                  href={`/tickers?ticker=${encodeURIComponent(sym)}`}
                  className="al-chip-btn font-mono"
                >
                  {sym}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Live Signal Preview + Verification Architecture */}
      <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        {demo.isLoading ? (
          <Skeleton className="h-64 rounded-2xl" />
        ) : (
          <LiveSignalPreview card={demo.data ?? null} ticker={previewTicker} />
        )}

        <div className="al-glass flex flex-col justify-between p-5">
          <div>
            <div className="al-eyebrow">Verification stack</div>
            <h2 className="mt-1 text-lg">Built to be audited, not guessed</h2>
            <ul className="mt-4 space-y-3">
              {ENGINE_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <li key={pillar.label} className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-background/70"
                      style={{ color: "var(--al-gold)" }}
                    >
                      <Icon className="size-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{pillar.label}</div>
                      <p className="text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                        {pillar.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 pt-2 border-t border-border/70">
            <Link href="/performance">
              <Button variant="outline" size="sm" className="rounded-full">
                View directional track record
              </Button>
            </Link>
            <Link href="/observability">
              <Button variant="ghost" size="sm" className="rounded-full">
                Inspect telemetry
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Streamlined 5-Hub Workspaces */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="al-eyebrow">Workspaces</div>
            <h2 className="mt-1 text-xl">Five focused hubs, zero clutter</h2>
          </div>
          <span className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            Every sub-tool is grouped inside its hub navigation bar
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {HUB_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.href}
                className="al-glass al-card-interactive group flex flex-col justify-between p-5"
              >
                <Link href={card.href} className="block space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="flex size-9 items-center justify-center rounded-xl border border-border bg-background/80 transition-colors group-hover:border-[var(--al-gold)]/45"
                      style={{ color: "var(--al-gold)" }}
                    >
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <ArrowUpRight
                      className="size-4 opacity-40 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden
                    />
                  </div>
                  <div className="al-eyebrow pt-1">{card.hub}</div>
                  <h3 className="text-base font-bold leading-snug">{card.title}</h3>
                  <p className="text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
                    {card.description}
                  </p>
                </Link>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <Link
                    href={card.href}
                    className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                    style={{ color: "var(--al-gold)" }}
                  >
                    {card.cta}
                    <ArrowRight className="size-3" aria-hidden />
                  </Link>
                  {card.subLinks.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {card.subLinks.map((sub) => (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          className="rounded-full border border-border/80 px-2 py-0.5 text-[11px] font-medium transition-colors hover:border-[var(--al-gold)]/45 hover:text-foreground"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {sub.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
