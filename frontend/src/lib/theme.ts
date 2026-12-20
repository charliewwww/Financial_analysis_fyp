export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "marketpulse-theme";
const LEGACY_THEME_STORAGE_KEY = "alpha-lens-theme";
const THEME_CHANGE_EVENT = "marketpulse-theme-change";

let pendingSwitchRaf: number | null = null;

function readStoredTheme(): Theme | null {
  if (typeof window === "undefined") return null;
  try {
    const stored =
      window.localStorage.getItem(THEME_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") {
      return stored;
    }
  } catch {
    // Ignore storage access errors (e.g. private browsing restrictions).
  }
  return null;
}

export function getServerThemeSnapshot(): Theme {
  return "dark";
}

export function getThemeSnapshot(): Theme {
  if (typeof document === "undefined") {
    return getServerThemeSnapshot();
  }
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyTheme(next: Theme): void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }

  const root = document.documentElement;
  if (
    pendingSwitchRaf !== null &&
    typeof window.cancelAnimationFrame === "function"
  ) {
    window.cancelAnimationFrame(pendingSwitchRaf);
    pendingSwitchRaf = null;
  }

  root.classList.add("al-theme-switching");
  root.classList.toggle("dark", next === "dark");

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage quota / privacy mode errors.
  }

  // Force synchronous reflow so every glass surface, chip, header control,
  // and SVG commits the new palette on the exact same frame without transitions.
  void root.offsetHeight;

  window.dispatchEvent(
    new CustomEvent<Theme>(THEME_CHANGE_EVENT, { detail: next }),
  );

  if (typeof window.requestAnimationFrame === "function") {
    pendingSwitchRaf = window.requestAnimationFrame(() => {
      root.classList.remove("al-theme-switching");
      pendingSwitchRaf = null;
    });
  } else {
    root.classList.remove("al-theme-switching");
  }
}

export function toggleTheme(): Theme {
  const next: Theme = getThemeSnapshot() === "dark" ? "light" : "dark";
  applyTheme(next);
  return next;
}

export function subscribeTheme(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const onThemeChange = () => {
    listener();
  };

  const onStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === THEME_STORAGE_KEY ||
      event.key === LEGACY_THEME_STORAGE_KEY
    ) {
      if (typeof document !== "undefined") {
        const fromEvent =
          event.newValue === "light" || event.newValue === "dark"
            ? event.newValue
            : null;
        const resolved =
          fromEvent ??
          readStoredTheme() ??
          (typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light");
        document.documentElement.classList.toggle("dark", resolved === "dark");
      }
      listener();
    }
  };

  window.addEventListener(THEME_CHANGE_EVENT, onThemeChange);
  window.addEventListener("storage", onStorage);

  let observer: MutationObserver | null = null;
  if (
    typeof MutationObserver !== "undefined" &&
    typeof document !== "undefined"
  ) {
    let lastDark = document.documentElement.classList.contains("dark");
    observer = new MutationObserver(() => {
      const nextDark = document.documentElement.classList.contains("dark");
      if (nextDark !== lastDark) {
        lastDark = nextDark;
        listener();
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange);
    window.removeEventListener("storage", onStorage);
    observer?.disconnect();
  };
}
