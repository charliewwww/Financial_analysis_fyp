"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import {
  getServerThemeSnapshot,
  getThemeSnapshot,
  subscribeTheme,
  toggleTheme,
  type Theme,
} from "@/lib/theme";

export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const nextTheme: Theme = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      data-testid="theme-toggle-btn"
      aria-label="Toggle theme"
      aria-pressed={theme === "dark"}
      title={`Switch to ${nextTheme} mode`}
      onClick={() => {
        playDeskSound("tick");
        toggleTheme();
      }}
      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-border bg-white text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/40 dark:bg-[#161e2e] dark:hover:bg-[#1e293b] print:hidden"
      suppressHydrationWarning
    >
      {theme === "dark" ? (
        <Sun className="size-4" aria-hidden />
      ) : (
        <Moon className="size-4" aria-hidden />
      )}
    </button>
  );
}
