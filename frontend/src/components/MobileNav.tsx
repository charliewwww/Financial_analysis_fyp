"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

import {
  HUB_NAV_LINKS,
  TOOLS_NAV_LINKS,
  isHubActive,
  isToolItemActive,
} from "@/components/AppNav";

/**
 * MobileNav — hamburger button + slide-in drawer for narrow viewports.
 * Mirrors the 4-step primary navigation + separated WORKSPACE TOOLS section.
 */
export function MobileNav() {
  const pathname = usePathname() || "/";
  const [openedPath, setOpenedPath] = React.useState<string | null>(null);
  const open = openedPath === pathname;

  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenedPath(null);
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label="Open navigation menu"
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        onClick={() => setOpenedPath(pathname)}
        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-background/70 transition-all duration-150 hover:border-[var(--al-gold)]/50 hover:bg-muted/50 active:scale-95"
      >
        <Menu className="size-5" aria-hidden />
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[80] md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <button
              type="button"
              aria-label="Close navigation menu"
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
              onClick={() => setOpenedPath(null)}
            />
            <nav
              id="mobile-nav-drawer"
              className="absolute inset-y-0 right-0 flex h-dvh w-[min(19.5rem,86vw)] flex-col gap-1.5 overflow-y-auto border-l border-border p-4 shadow-2xl"
              style={{ background: "var(--background)" }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-heading font-extrabold tracking-tight text-base">
                  MarketPulse
                </span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setOpenedPath(null)}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border transition-all hover:border-[var(--al-gold)]/50 hover:bg-muted/50 active:scale-95"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>

              {/* 4 Primary Destinations */}
              <div className="space-y-1">
                {HUB_NAV_LINKS.map((item) => {
                  const active = isHubActive(pathname, item);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpenedPath(null)}
                      className={
                        active
                          ? "flex items-start gap-3 rounded-xl border border-border bg-muted/80 px-3 py-2.5 text-foreground shadow-2xs"
                          : "flex items-start gap-3 rounded-xl border border-transparent px-3 py-2.5 text-muted-foreground transition-all hover:border-border/60 hover:bg-muted/40 hover:text-foreground"
                      }
                    >
                      <Icon
                        className="mt-0.5 size-4 shrink-0"
                        style={active ? { color: "var(--al-gold)" } : undefined}
                        aria-hidden
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">{item.label}</div>
                        <div className="text-xs leading-4 text-muted-foreground">{item.description}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* Clearly Separated Workspace Tools Section (includes Plans & Proof at bottom) */}
              <div
                className="mt-3 border-t pt-3"
                style={{ borderColor: "var(--al-outline)" }}
              >
                <div className="al-eyebrow px-3 pb-2">Workspace Tools</div>
                <div className="space-y-1">
                  {TOOLS_NAV_LINKS.map((item) => {
                    const active = isToolItemActive(pathname, item.href);
                    const Icon = item.icon;
                    const isPlans = item.group === "plans";
                    return (
                      <div
                        key={item.href}
                        className={isPlans ? "mt-2 border-t pt-2" : undefined}
                        style={isPlans ? { borderColor: "var(--al-outline)" } : undefined}
                      >
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setOpenedPath(null)}
                          className={
                            active
                              ? "flex items-start gap-3 rounded-xl border border-border bg-muted/80 px-3 py-2 text-foreground shadow-2xs"
                              : "flex items-start gap-3 rounded-xl border border-transparent px-3 py-2 text-muted-foreground transition-all hover:border-border/60 hover:bg-muted/40 hover:text-foreground"
                          }
                        >
                          <Icon
                            className="mt-0.5 size-4 shrink-0"
                            style={
                              active || isPlans
                                ? { color: "var(--al-gold)" }
                                : undefined
                            }
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold">{item.label}</div>
                            <div className="text-xs leading-4 text-muted-foreground">{item.description}</div>
                          </div>
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>
            </nav>
          </div>,
          document.body,
        )}
    </div>
  );
}
