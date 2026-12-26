export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "marketpulse-theme";
const LEGACY_THEME_STORAGE_KEY = "alpha-lens-theme";
const THEME_CHANGE_EVENT = "marketpulse-theme-change";
const THEME_SWITCH_FALLBACK_MS = 60;

let pendingSwitchRaf: number | null = null;
let pendingSwitchTimeout: number | null = null;

function clearPendingSwitchHandles(): void {
  if (
    pendingSwitchRaf !== null &&
    typeof window !== "undefined" &&
    typeof window.cancelAnimationFrame === "function"
  ) {
    window.cancelAnimationFrame(pendingSwitchRaf);
  }
  pendingSwitchRaf = null;

  if (
    pendingSwitchTimeout !== null &&
    typeof window !== "undefined" &&
    typeof window.clearTimeout === "function"
  ) {
    window.clearTimeout(pendingSwitchTimeout);
  }
  pendingSwitchTimeout = null;
}

export function syncDocumentThemeAttrs(theme: Theme): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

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
  clearPendingSwitchHandles();

  root.classList.add("al-theme-switching");
  syncDocumentThemeAttrs(next);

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

  const hasRaf = typeof window.requestAnimationFrame === "function";
  const hasTimeout = typeof window.setTimeout === "function";

  if (!hasRaf && !hasTimeout) {
    root.classList.remove("al-theme-switching");
    return;
  }

  let finished = false;
  const finishSwitch = () => {
    if (finished) return;
    finished = true;
    clearPendingSwitchHandles();
    root.classList.remove("al-theme-switching");
  };

  if (hasRaf) {
    pendingSwitchRaf = window.requestAnimationFrame(() => {
      pendingSwitchRaf = null;
      finishSwitch();
    });
  }
  if (!finished && hasTimeout) {
    pendingSwitchTimeout = window.setTimeout(() => {
      pendingSwitchTimeout = null;
      finishSwitch();
    }, THEME_SWITCH_FALLBACK_MS);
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
        syncDocumentThemeAttrs(resolved);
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
