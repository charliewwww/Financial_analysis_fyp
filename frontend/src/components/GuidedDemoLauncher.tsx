"use client";

import Link from "next/link";
import { useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";

import {
  DEFAULT_GUIDED_DEMO_PERSONA,
  GUIDED_DEMO_PERSONAS,
  getGuidedDemoPersonaMeta,
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
  useGuidedDemoActive,
  useGuidedDemoPersona,
  type GuidedDemoPersonaId,
} from "@/lib/demo-workspace-seed";
import { playDeskSound } from "@/lib/desk-audio";
import { cn } from "@/lib/utils";

export interface GuidedDemoLauncherProps {
  variant?: "inline" | "banner";
  className?: string;
}

function getDemoCtaLabel(persona: GuidedDemoPersonaId): string {
  if (persona === "dividend-income") return "Try Guided Demo (HKEX Income)";
  if (persona === "us-growth") return "Try Guided Demo (US Swing)";
  return "Try Guided Demo (HK/US)";
}

export function GuidedDemoLauncher({
  variant = "inline",
  className,
}: GuidedDemoLauncherProps) {
  const demoActive = useGuidedDemoActive();
  const activePersonaId = useGuidedDemoPersona();
  const [selectedPersona, setSelectedPersona] = useState<GuidedDemoPersonaId>(
    DEFAULT_GUIDED_DEMO_PERSONA,
  );

  const selectedPersonaMeta = getGuidedDemoPersonaMeta(selectedPersona);
  const activePersonaMeta = getGuidedDemoPersonaMeta(activePersonaId);

  const activeJumpLinks: ReadonlyArray<{ label: string; href: string }> = [
    { label: "Portfolio Co-Pilot →", href: "/portfolio" },
    { label: "Discipline & Autopsy →", href: "/profile" },
    { label: "Decision Desk →", href: activePersonaMeta.deskHref },
  ];

  function handleSelectPersona(personaId: GuidedDemoPersonaId) {
    setSelectedPersona(personaId);
    playDeskSound("tick");
  }

  function handleLoadDemo() {
    seedGuidedHkUsDemoWorkspace({ persona: selectedPersona });
    playDeskSound("complete");
  }

  function handleHotSwapPersona(personaId: GuidedDemoPersonaId) {
    if (personaId === activePersonaMeta.id) return;
    seedGuidedHkUsDemoWorkspace({ persona: personaId });
    setSelectedPersona(personaId);
    playDeskSound("complete");
  }

  function handleResetDemo() {
    resetGuidedDemoWorkspace();
    setSelectedPersona(DEFAULT_GUIDED_DEMO_PERSONA);
    playDeskSound("tick");
  }

  return (
    <aside
      aria-label="Interactive HK and US guided demo launcher"
      data-testid="guided-demo-launcher"
      data-variant={variant}
      data-demo-active={demoActive ? "true" : "false"}
      data-demo-persona={demoActive ? activePersonaMeta.id : selectedPersonaMeta.id}
      className={cn(
        "al-print-hide print:hidden relative min-w-0 max-w-full overflow-hidden rounded-2xl border bg-white text-[var(--al-on-surface)] shadow-2xs dark:bg-[#161e2e]",
        demoActive
          ? "border-emerald-400 dark:border-emerald-700"
          : "border-[var(--al-outline)]",
        className,
      )}
    >
      {variant === "banner" ? (
        <div
          aria-hidden="true"
          className="h-[2px] w-full"
          style={{
            background: demoActive
              ? "linear-gradient(90deg, transparent 0%, var(--al-bullish) 35%, var(--al-gold) 70%, transparent 100%)"
              : "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
          }}
        />
      ) : null}

      <div
        className={cn(
          "min-w-0 max-w-full",
          variant === "banner"
            ? "px-4 py-4 sm:px-6 sm:py-4"
            : "px-4 py-3 sm:px-5 sm:py-3.5",
        )}
      >
        {!demoActive ? (
          <div className="flex min-w-0 max-w-full flex-col gap-3">
            <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span
                  aria-hidden="true"
                  data-testid="guided-demo-icon-medallion"
                  className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  <Sparkles className="size-3.5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  {variant === "banner" ? (
                    <div className="al-eyebrow">1-Click Interactive Test Drive</div>
                  ) : null}
                  <p className="break-words text-xs leading-5 text-[var(--al-on-surface-muted)] sm:text-[13px]">
                    Want to see the full HK/US Portfolio Co-Pilot, 5-day
                    Discipline Streak &amp; Autopsy Coach populated in 1 click?
                  </p>
                  <p
                    data-testid="guided-demo-trust-subtitle"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 break-words text-[11px] leading-4 tabular-nums text-[var(--al-on-surface-muted)]"
                  >
                    <span>
                      Audited across 60 US &amp; HKEX stocks · 5 years
                      (2022–2026) · 0 hallucinated claims
                    </span>
                    <Link
                      href="/showcase"
                      data-testid="guided-demo-showcase-link"
                      className="al-print-hide print:hidden whitespace-nowrap font-semibold text-[var(--al-on-surface)] underline underline-offset-4 transition-colors hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                    >
                      Explore showcase →
                    </Link>
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="load-guided-demo-btn"
                onClick={handleLoadDemo}
                className="al-gold-gradient al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 self-start rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:self-auto"
              >
                <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{getDemoCtaLabel(selectedPersona)}</span>
              </button>
            </div>

            <div
              data-testid="guided-demo-persona-bar"
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-2.5"
            >
              <div
                role="group"
                aria-label="Choose demo investor persona"
                data-testid="guided-demo-persona-group"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                {GUIDED_DEMO_PERSONAS.map((persona) => {
                  const isSelected = selectedPersona === persona.id;
                  return (
                    <button
                      key={persona.id}
                      type="button"
                      data-testid={`guided-demo-persona-${persona.id}`}
                      aria-pressed={isSelected}
                      title={`${persona.label} — ${persona.subtitle}`}
                      onClick={() => handleSelectPersona(persona.id)}
                      className={cn(
                        "al-print-hide print:hidden inline-flex min-w-0 max-w-full cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        isSelected
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                      )}
                    >
                      {persona.shortLabel}
                    </button>
                  );
                })}
              </div>

              <span
                data-testid="guided-demo-selected-preview"
                className="min-w-0 max-w-full break-words text-[11px] tabular-nums text-[var(--al-on-surface-muted)]"
              >
                {selectedPersonaMeta.label} · {selectedPersonaMeta.subtitle}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 max-w-full flex-col gap-3">
            <div className="flex min-w-0 max-w-full flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span
                  aria-hidden="true"
                  data-testid="guided-demo-status-dot"
                  className="inline-block size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: "var(--al-bullish)" }}
                />
                <span className="text-xs font-bold tracking-tight text-[var(--al-on-surface)] sm:text-[13px]">
                  Guided HK/US Demo Active
                </span>
                <span
                  data-testid="guided-demo-active-persona"
                  className="inline-flex max-w-full items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  {activePersonaMeta.label}
                </span>
                <span
                  data-testid="guided-demo-active-subtitle"
                  className="min-w-0 max-w-full break-words text-[11px] tabular-nums text-[var(--al-on-surface-muted)]"
                >
                  {activePersonaMeta.subtitle}
                </span>
              </div>

              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                {activeJumpLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="al-print-hide print:hidden inline-flex min-w-0 max-w-full items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  >
                    {item.label}
                  </Link>
                ))}

                <Link
                  href={activePersonaMeta.compareHref}
                  data-testid="guided-demo-compare-link"
                  className="al-print-hide print:hidden inline-flex min-w-0 max-w-full items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fcf2d2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710]"
                >
                  {activePersonaMeta.compareLabel}
                </Link>

                <button
                  type="button"
                  data-testid="reset-guided-demo-btn"
                  onClick={handleResetDemo}
                  className="al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-3 py-1 text-xs font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a]"
                >
                  <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
                  <span>Reset Demo</span>
                </button>
              </div>
            </div>

            <div
              role="group"
              aria-label="Switch active demo persona"
              data-testid="guided-demo-active-persona-switcher"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 border-t border-[var(--al-outline)] pt-2.5"
            >
              <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                Switch persona:
              </span>
              {GUIDED_DEMO_PERSONAS.map((persona) => {
                const isActive = activePersonaMeta.id === persona.id;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    data-testid={`guided-demo-switch-${persona.id}`}
                    aria-pressed={isActive}
                    data-active={isActive ? "true" : "false"}
                    title={
                      isActive
                        ? `${persona.label} (active)`
                        : `Switch demo to ${persona.label} — ${persona.subtitle}`
                    }
                    onClick={() => handleHotSwapPersona(persona.id)}
                    className={cn(
                      "al-print-hide print:hidden inline-flex min-w-0 max-w-full cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    {persona.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
