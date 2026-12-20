"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

const THEME_STORAGE_KEY = "marketpulse-theme";
const LEGACY_THEME_STORAGE_KEY = "alpha-lens-theme";

const listeners = new Set<() => void>();
let pendingSwitchRaf: number | null = null;

function readClientTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  try {
    const stored =
      window.localStorage.getItem(THEME_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Ignore storage access errors (e.g. private browsing restrictions).
  }
  if (document.documentElement.classList.contains("dark")) return "dark";
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "dark";
}

function getServerTheme(): Theme {
  return "dark";
}

function emitThemeChange() {
  listeners.forEach((listener) => listener());
}

function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === THEME_STORAGE_KEY ||
      event.key === LEGACY_THEME_STORAGE_KEY
    ) {
      emitThemeChange();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function applyThemeSynchronously(next: Theme) {
  const root = document.documentElement;
  if (pendingSwitchRaf !== null) {
    window.cancelAnimationFrame(pendingSwitchRaf);
    pendingSwitchRaf = null;
  }

  root.classList.add("al-theme-switching");
  root.classList.toggle("dark", next === "dark");
  // Force synchronous reflow so every glass surface, chip, header control,
  // and SVG commits the new palette on the exact same frame without transitions.
  void root.offsetHeight;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage write failures.
  }

  emitThemeChange();

  pendingSwitchRaf = window.requestAnimationFrame(() => {
    root.classList.remove("al-theme-switching");
    pendingSwitchRaf = null;
  });
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    readClientTheme,
    getServerTheme,
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const nextTheme: Theme = theme === "dark" ? "light" : "dark";

  return (
    <button
      type="button"
      aria-label="Toggle theme"
      title={`Switch to ${nextTheme} mode`}
      onClick={() => applyThemeSynchronously(nextTheme)}
      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-border bg-background/60 text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/40"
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
