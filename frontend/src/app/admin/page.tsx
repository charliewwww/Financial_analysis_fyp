import Link from "next/link";
import { Activity, ArrowRight, Users, Workflow } from "lucide-react";

const SECTIONS = [
  {
    href: "/admin/access",
    title: "Access management",
    blurb: "Approve waitlisted people, manage invites, and suspend accounts.",
    icon: Users,
  },
  {
    href: "/admin/pipeline",
    title: "Pipeline",
    blurb: "Trigger a sector run and watch the LangGraph stream live.",
    icon: Workflow,
  },
  {
    href: "/admin/system",
    title: "System health",
    blurb: "LLM provider, vector store, and external API configuration.",
    icon: Activity,
  },
] as const;

const RELATED_TOOLS = [
  {
    href: "/observability",
    label: "Telemetry",
  },
  {
    href: "/settings",
    label: "Model Settings",
  },
] as const;

export default function AdminHome() {
  return (
    <div className="min-w-0 max-w-full space-y-6">
      <header className="min-w-0">
        <div className="al-eyebrow">Operator console</div>
        <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
          Admin
        </h1>
        <p
          className="mt-1 text-sm"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          Tools that are intentionally hidden from normal users. Everything
          here is read-mostly, but actions taken affect production data.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.href}
              href={s.href}
              className="group al-card-interactive flex min-w-0 max-w-full flex-col justify-between gap-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] bg-white p-5 shadow-[var(--al-shadow-premium)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#161e2e]"
            >
              <div className="min-w-0 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[var(--al-gold)]/40 bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    aria-hidden="true"
                  >
                    <Icon className="size-5" />
                  </span>
                  <ArrowRight
                    className="size-4 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
                    aria-hidden="true"
                  />
                </div>
                <div className="al-section-title text-base">{s.title}</div>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {s.blurb}
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      <section
        aria-label="Related operator tools"
        className="min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white px-5 py-4 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="al-eyebrow">Related operator tools</span>
          <div
            data-testid="admin-related-links"
            className="flex flex-wrap items-center gap-2"
          >
            {RELATED_TOOLS.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/50 hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#0f172a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
              >
                <span>{tool.label}</span>
                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
