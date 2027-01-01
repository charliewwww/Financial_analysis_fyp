import * as React from "react";
import { cn } from "@/lib/utils";

export interface ThesisBannerProps {
  /** Eyebrow label, e.g. "Investment thesis" or "Today's read". */
  label?: string;
  children: React.ReactNode;
  className?: string;
  /** Optional test identifier forwarded to the root `<section data-testid=...>`. */
  testId?: string;
}

/**
 * ThesisBanner — leading quote block at the top of a report or signal
 * detail page. Gold left rail + tinted editorial wash. Ports the
 * "thesis banner" element from ui/page_reports.py.
 */
export function ThesisBanner({
  label = "Investment thesis",
  children,
  className,
  testId,
}: ThesisBannerProps) {
  return (
    <section
      className={cn("al-thesis-banner min-w-0 max-w-full", className)}
      role="note"
      data-testid={testId}
    >
      <div className="al-thesis-banner-label break-words">{label}</div>
      <div className="al-thesis-banner-text break-words">{children}</div>
    </section>
  );
}
