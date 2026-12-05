"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/tickers", label: "Stocks" },
  { href: "/list", label: "List" },
  { href: "/supply-chain", label: "Supply Chain" },
  { href: "/agents", label: "Analysts" },
  { href: "/accuracy", label: "Track Record" },
  { href: "/performance", label: "Performance" },
  { href: "/spend", label: "Spend" },
  { href: "/observability", label: "Observability" },
  { href: "/settings", label: "Settings" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * MobileNav — hamburger button + slide-in drawer for narrow viewports.
 *
 * Replaces the previous horizontal-scrolling nav row. Closes on link tap,
 * outside click, route change, and Escape; locks body scroll while open.
 */
export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  // Close whenever the route changes.
  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Escape to close + lock body scroll while open.
  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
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
        onClick={() => setOpen(true)}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background/60 hover:bg-muted/40 transition-colors"
      >
        <Menu className="size-5" aria-hidden />
      </button>

      {open &&
        createPortal(
        <div className="fixed inset-0 z-[80] md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          {/* Drawer. Portaled to body so the header's backdrop-blur does not
              trap position:fixed and let the links spill onto the page. */}
          <nav
            id="mobile-nav-drawer"
            className="absolute inset-y-0 right-0 flex h-dvh w-[min(18rem,86vw)] flex-col gap-1 overflow-y-auto border-l border-border p-4 shadow-2xl"
            style={{ background: "var(--background)" }}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-heading font-extrabold tracking-tight text-base">
                MarketPulse
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border hover:bg-muted/40 transition-colors"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            {NAV_LINKS.map(({ href, label }) => {
              const active = isActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={
                    active
                      ? "rounded-lg bg-muted px-3 py-2.5 text-sm font-semibold text-foreground"
                      : "rounded-lg px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-colors"
                  }
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>,
        document.body,
      )}
    </div>
  );
}
