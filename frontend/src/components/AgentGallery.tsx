"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  Crown,
  FilePenLine,
  PlayCircle,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import * as api from "@/lib/api";
import type { PerformanceBreakdown } from "@/lib/api";
import { sortAgents } from "@/lib/agent-catalog";
import { useMarket } from "@/lib/market-context";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Pill } from "@/components/primitives";
import { cn } from "@/lib/utils";

const MIN_INSTRUCTIONS_CHARS = 40;

function getFetchPerformanceFn(): typeof api.fetchPerformance | null {
  try {
    const fn = api.fetchPerformance;
    return typeof fn === "function" ? fn : null;
  } catch {
    return null;
  }
}

function resolveHitRate(stat: PerformanceBreakdown | undefined): number | null {
  if (!stat || stat.n <= 0) return null;
  if (typeof stat.hit_rate === "number" && Number.isFinite(stat.hit_rate)) {
    return Math.max(0, Math.min(1, stat.hit_rate));
  }
  return Math.max(0, Math.min(1, stat.correct / stat.n));
}

function hitRatePalette(hitRate: number): { bar: string; fg: string } {
  if (hitRate >= 0.6) {
    return { bar: "var(--al-bullish)", fg: "var(--al-green-fg)" };
  }
  if (hitRate >= 0.45) {
    return { bar: "var(--al-amber-bold)", fg: "var(--al-amber-fg)" };
  }
  return { bar: "var(--al-bearish)", fg: "var(--al-red-fg)" };
}

function agentRoleMeta(
  name: string,
  isBuiltin: boolean,
): {
  roleLabel: string;
  icon: LucideIcon;
  accent: string;
} {
  const lower = name.toLowerCase();
  if (lower.includes("supply")) {
    return {
      roleLabel: "Supply Chain Desk",
      icon: Workflow,
      accent: "var(--al-sector-optical)",
    };
  }
  if (lower.includes("value")) {
    return {
      roleLabel: "Value & Fundamentals",
      icon: Scale,
      accent: "var(--al-sector-ai)",
    };
  }
  if (lower.includes("momentum")) {
    return {
      roleLabel: "Momentum & Technicals",
      icon: Activity,
      accent: "var(--al-green-bold)",
    };
  }
  if (lower.includes("risk")) {
    return {
      roleLabel: "Risk & Governance",
      icon: ShieldAlert,
      accent: "var(--al-amber-bold)",
    };
  }
  return {
    roleLabel: isBuiltin ? "Specialist Analyst" : "Custom Skill Lane",
    icon: Sparkles,
    accent: "var(--al-gold)",
  };
}

export function AgentGallery() {
  const { market } = useMarket();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [skillContent, setSkillContent] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  const agents = useQuery({
    queryKey: ["agents"],
    queryFn: () => api.fetchAgents(),
    retry: false,
    staleTime: 60_000,
  });

  const fetchPerformanceFn = getFetchPerformanceFn();

  const performance = useQuery({
    queryKey: ["agent-performance", market],
    queryFn: async () =>
      fetchPerformanceFn
        ? (await fetchPerformanceFn({ market, source: "analyst", horizon: "5" })) ?? null
        : null,
    enabled: fetchPerformanceFn !== null,
    retry: false,
    staleTime: 60_000,
  });

  const items = useMemo(
    () => sortAgents(agents.data ?? []),
    [agents.data],
  );

  const statsByAgent = useMemo(() => {
    const map = new Map<string, PerformanceBreakdown>();
    const rows = performance.data?.by_agent ?? [];
    for (const row of rows) {
      if (!row?.key) continue;
      map.set(row.key.trim().toLowerCase(), row);
    }
    return map;
  }, [performance.data?.by_agent]);

  const topDesks = useMemo(() => {
    const candidates: Array<{ id: number; rate: number; n: number }> = [];
    for (const agent of items) {
      const stat = statsByAgent.get(agent.name.trim().toLowerCase());
      const rate = resolveHitRate(stat);
      if (!stat || stat.n < 1 || rate == null || rate < 0.5) continue;
      candidates.push({ id: agent.id, rate, n: stat.n });
    }

    if (candidates.length === 0) {
      return { ids: new Set<number>(), isTied: false };
    }

    const maxRate = Math.max(...candidates.map((c) => c.rate));
    const rateLeaders = candidates.filter((c) => Math.abs(c.rate - maxRate) < 1e-9);
    const maxCount = Math.max(...rateLeaders.map((c) => c.n));
    const leaders = rateLeaders.filter((c) => c.n === maxCount);

    return {
      ids: new Set(leaders.map((c) => c.id)),
      isTied: leaders.length > 1,
    };
  }, [items, statsByAgent]);

  const counts = useMemo(() => {
    let builtin = 0;
    let custom = 0;
    for (const agent of items) {
      if (agent.is_builtin) builtin += 1;
      else custom += 1;
    }
    return { builtin, custom };
  }, [items]);

  const createSkill = useMutation({
    mutationFn: () => {
      const cleanName = name.trim();
      return api.createAgentSkill({
        name: cleanName,
        description: description.trim() || null,
        skill_name: `${cleanName} Skill`,
        skill_type: "domain",
        skill_content: skillContent.trim(),
      });
    },
    onSuccess: () => {
      setName("");
      setDescription("");
      setSkillContent("");
      queryClient.invalidateQueries({ queryKey: ["agents"] });
    },
  });

  const removeAgent = useMutation({
    mutationFn: (agentId: number) => api.deleteAgent(agentId),
    onSettled: () => {
      setPendingDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["agents"] });
    },
  });

  const trimmedSkillLen = skillContent.trim().length;
  const canCreate =
    name.trim().length >= 3 &&
    trimmedSkillLen >= MIN_INSTRUCTIONS_CHARS &&
    !createSkill.isPending;

  function submitSkill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreate) return;
    createSkill.mutate();
  }

  function handleDelete(agentId: number, agentName: string) {
    if (removeAgent.isPending) return;
    const confirmed = window.confirm(
      `Delete "${agentName}"? This removes your custom analyst and its skill. This can't be undone.`,
    );
    if (!confirmed) return;
    setPendingDeleteId(agentId);
    removeAgent.mutate(agentId);
  }

  const inputClass = cn(
    "h-10 w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 text-sm",
    "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
    "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="al-eyebrow">Analyst gallery</span>
            {items.length > 0 ? (
              <>
                <Pill variant="gold" className="normal-case tabular-nums">
                  {counts.builtin} Built-in
                </Pill>
                {counts.custom > 0 ? (
                  <Pill variant="green" className="normal-case tabular-nums">
                    {counts.custom} Custom
                  </Pill>
                ) : null}
              </>
            ) : null}
          </div>
          <h1 className="mt-1 text-3xl md:text-4xl">Agents</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Built-in specialist desks are seeded by the backend registry and reused across Decision Desk runs.
            Add custom skill-backed analysts below to expand your coverage.
          </p>
        </div>
        <Link href="/tickers">
          <Button
            size="lg"
            className="al-gold-gradient rounded-full border-0 px-5 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985]"
          >
            <PlayCircle data-icon="inline-start" className="size-4" aria-hidden />
            Test on ticker
          </Button>
        </Link>
      </header>

      {agents.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : agents.isError ? (
        <div className="al-glass flex flex-col items-center gap-3 p-8 text-center">
          <p className="text-sm font-semibold">Couldn&apos;t load analysts.</p>
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            The backend didn&apos;t respond. No data is shown to avoid displaying anything inaccurate.
          </p>
          <Button
            variant="outline"
            className="rounded-full px-4 active:scale-[0.985]"
            onClick={() => agents.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="al-glass flex flex-col items-center gap-2 p-8 text-center">
          <Sparkles className="size-6" style={{ color: "var(--al-gold)" }} aria-hidden />
          <p className="text-sm font-semibold">No analysts yet.</p>
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Create your first custom analyst below to get started.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((agent) => {
            const role = agentRoleMeta(agent.name, agent.is_builtin);
            const RoleIcon = role.icon;
            const isDeleting = removeAgent.isPending && pendingDeleteId === agent.id;
            const stat = statsByAgent.get(agent.name.trim().toLowerCase());
            const hitRate = resolveHitRate(stat);
            const hasScoredCalls = stat != null && stat.n > 0 && hitRate != null;
            const hitPct = hitRate != null ? hitRate * 100 : 0;
            const palette = hitRate != null ? hitRatePalette(hitRate) : null;
            const isTopDesk = topDesks.ids.has(agent.id);
            const isUniqueTopDesk = isTopDesk && !topDesks.isTied;

            return (
              <article
                key={agent.id}
                className={cn(
                  "al-glass al-card-interactive group relative flex min-h-[228px] flex-col overflow-hidden p-5",
                  isTopDesk && "border-[var(--al-gold)]/45",
                )}
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-[2px] opacity-80 transition-opacity duration-150 group-hover:opacity-100"
                  style={{ background: isUniqueTopDesk ? "var(--al-gold)" : role.accent }}
                />

                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] shadow-2xs transition-transform duration-150 group-hover:scale-[1.03]"
                      style={{ color: role.accent }}
                    >
                      <RoleIcon className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <div className="al-section-title truncate text-base">{agent.name}</div>
                      <div
                        className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {role.roleLabel}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {isTopDesk ? (
                      <span
                        data-testid="top-performing-desk-badge"
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide"
                        style={{
                          backgroundColor: "var(--al-gold-container)",
                          color: "var(--al-gold)",
                          borderColor:
                            "color-mix(in srgb, var(--al-gold) 38%, transparent)",
                        }}
                      >
                        <Crown className="size-3 shrink-0" aria-hidden />
                        {topDesks.isTied ? "Top Performing (Tied)" : "Top Performing Desk"}
                      </span>
                    ) : null}
                    <Pill variant={agent.is_builtin ? "gold" : "green"} className="shrink-0 normal-case">
                      {agent.is_builtin ? "Built-in" : "Custom"}
                    </Pill>
                  </div>
                </div>

                <p className="mt-3.5 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
                  {agent.description ?? "Specialist MarketPulse analyst."}
                </p>

                {/* Desk Track-Record Strip */}
                <div
                  data-testid="agent-track-record-strip"
                  className="mt-4 mb-3.5 rounded-xl border border-[var(--al-outline)]/75 bg-[var(--al-surface-elevated)]/70 px-3 py-2.5"
                >
                  {hasScoredCalls && palette ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                          5d track record
                        </span>
                        <div className="flex items-baseline gap-1.5 tabular-nums font-mono text-[11px]">
                          <span className="font-bold" style={{ color: palette.fg }}>
                            {`${hitPct.toFixed(1)}% hit`}
                          </span>
                          <span className="text-[var(--al-on-surface-muted)]" aria-hidden>
                            ·
                          </span>
                          <span className="text-[var(--al-on-surface-muted)]">
                            {`${stat.correct}/${stat.n} scored`}
                          </span>
                        </div>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`${agent.name} 5d hit rate`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(hitPct)}
                        className="h-1 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                      >
                        <div
                          className="al-bar-fill-smooth h-full rounded-full"
                          style={{
                            width: `${hitPct.toFixed(1)}%`,
                            backgroundColor: palette.bar,
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--al-on-surface-muted)]">
                          5d track record
                        </span>
                        <span
                          className="inline-flex items-center rounded-full border border-[var(--al-outline)] px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: "var(--al-gray-bg)",
                            color: "var(--al-gray-fg)",
                          }}
                        >
                          Awaiting 5d scored calls
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="h-1 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                      />
                    </div>
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between gap-3 border-t border-[var(--al-outline)]/70 pt-3.5">
                  <span className="font-mono text-xs tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
                    Agent #{agent.id}
                  </span>
                  <div className="flex items-center gap-2">
                    {!agent.is_builtin ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(agent.id, agent.name)}
                        disabled={isDeleting}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-full border border-transparent px-2.5 py-1 text-xs font-semibold text-destructive",
                          "transition-all duration-150 hover:border-destructive/30 hover:bg-destructive/10 active:scale-[0.985]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40 disabled:pointer-events-none disabled:opacity-50",
                        )}
                        aria-label={`Delete ${agent.name}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                        {isDeleting ? "Deleting" : "Delete"}
                      </button>
                    ) : null}
                    <Link
                      href="/tickers"
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
                        "transition-all duration-150 hover:bg-[var(--al-gold-container)]/60",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                      )}
                      style={{ color: "var(--al-gold)" }}
                    >
                      Open board
                      <ArrowRight
                        className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {removeAgent.isError ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          {removeAgent.error instanceof Error ? removeAgent.error.message : "Could not delete agent."}
        </p>
      ) : null}

      <section className="al-glass relative overflow-hidden p-5 pb-16 sm:p-6 sm:pb-6">
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ background: "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)" }}
        />

        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="flex items-center gap-3">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/70"
              style={{ color: "var(--al-gold)" }}
            >
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div>
              <div className="al-section-title text-base">Agent maker</div>
              <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
                Create a custom skill-backed analyst lane for the Decision Desk.
              </p>
            </div>
          </div>
          <Pill variant="green" className="normal-case">Custom agent</Pill>
        </div>

        <form onSubmit={submitSkill} className="mt-5 grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold" htmlFor="agent-name">
                Agent name
              </label>
              <input
                id="agent-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
                placeholder="Options Flow Analyst"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold" htmlFor="agent-description">
                Description
              </label>
              <input
                id="agent-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className={inputClass}
                placeholder="Tracks volatility, flow, and positioning."
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-sm font-semibold" htmlFor="skill-content">
                  Agent instructions
                </label>
                <span
                  className="font-mono text-[11px] tabular-nums"
                  style={{
                    color:
                      trimmedSkillLen >= MIN_INSTRUCTIONS_CHARS
                        ? "var(--al-bullish)"
                        : "var(--al-on-surface-muted)",
                  }}
                >
                  {trimmedSkillLen}/{MIN_INSTRUCTIONS_CHARS} min
                </span>
              </div>
              <textarea
                id="skill-content"
                value={skillContent}
                onChange={(event) => setSkillContent(event.target.value)}
                className={cn(
                  "min-h-32 w-full resize-y rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-2.5 text-sm leading-6",
                  "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
                  "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                )}
                placeholder="Focus on options volume, implied volatility, dealer gamma, and how positioning changes the next market move."
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p
                className="text-xs font-medium"
                style={{
                  color: createSkill.isSuccess ? "var(--al-bullish)" : "var(--al-on-surface-muted)",
                }}
              >
                {createSkill.isSuccess
                  ? "Agent created. It will join the next board run."
                  : "Minimum 40 characters."}
              </p>
              <Button
                type="submit"
                size="lg"
                className="al-gold-gradient self-start rounded-full border-0 px-5 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985] sm:self-auto"
                disabled={!canCreate}
              >
                <FilePenLine data-icon="inline-start" className="size-4" aria-hidden />
                {createSkill.isPending ? "Creating…" : "Create agent"}
              </Button>
            </div>
            {createSkill.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {createSkill.error instanceof Error ? createSkill.error.message : "Could not create skill."}
              </p>
            ) : null}
          </div>
        </form>
      </section>
    </div>
  );
}
