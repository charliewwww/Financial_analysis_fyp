import type { HorizonCall, HorizonMap } from "@/types/api";

const ORDER = [
  ["short", "S", "5 trading days"],
  ["medium", "M", "1–3 months"],
  ["long", "L", "6–12 months"],
] as const;

export function stanceLabel(stance: string | undefined): string {
  if (stance === "BUY") return "Buy";
  if (stance === "AVOID") return "Avoid";
  if (stance === "HOLD") return "Hold";
  return "No clear call";
}

export function stanceColor(stance: string | undefined): string {
  if (stance === "BUY") return "#15803d";
  if (stance === "AVOID") return "#b91c1c";
  if (stance === "HOLD") return "#a16207";
  return "#6b7280";
}

export function hasHorizonCall(horizons: HorizonMap | null | undefined): boolean {
  if (!horizons) return false;
  return ORDER.some(([key]) => horizons[key]?.stance);
}

export function HorizonBadges({ horizons }: { horizons?: HorizonMap | null }) {
  if (!hasHorizonCall(horizons)) return null;
  return (
    <span className="inline-flex gap-1">
      {ORDER.map(([key, letter]) => {
        const call = horizons?.[key];
        if (!call?.stance) return null;
        return (
          <span
            key={key}
            title={`${letter}: ${stanceLabel(call.stance)}`}
            className="rounded px-1 text-[10px] font-semibold"
            style={{ color: stanceColor(call.stance), border: "1px solid currentColor" }}
          >
            {letter}
          </span>
        );
      })}
    </span>
  );
}

export function HorizonCard({
  horizons,
  title = "By horizon",
}: {
  horizons?: HorizonMap | null;
  title?: string;
}) {
  if (!hasHorizonCall(horizons)) return null;
  return (
    <section className="al-glass space-y-3 p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg">{title}</h2>
        <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
          Not financial advice.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {ORDER.map(([key, letter, window]) => {
          const call: HorizonCall | undefined = horizons?.[key];
          if (!call?.stance) return null;
          return (
            <article key={key} className="rounded-xl border border-border p-3">
              <div className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                {letter} · {call.window || window}
              </div>
              <div className="mt-1 text-xl font-semibold" style={{ color: stanceColor(call.stance) }}>
                {stanceLabel(call.stance)}
              </div>
              {call.conviction ? (
                <div className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                  Conviction {call.conviction}/5
                </div>
              ) : null}
              {call.why ? <p className="mt-2 text-sm leading-6">{call.why}</p> : null}
              {call.invalidated_if ? (
                <p className="mt-2 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                  Invalidated if {call.invalidated_if}
                </p>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
