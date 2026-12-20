"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Check,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";

import { HubSubNav } from "@/components/HubSubNav";
import { Pill } from "@/components/primitives";
import { SYSTEM_SUB_NAV } from "@/lib/hub-nav";
import {
  EMPTY_LLM_CREDS,
  LLM_CREDS_STORAGE_KEY,
  clearLlmCreds,
  readLlmCreds,
  writeLlmCreds,
  type LlmCreds,
} from "@/lib/llm-creds";

interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  requiresApiKey?: boolean;
  clearsAll?: boolean;
}

const PROVIDER_PRESETS: readonly ProviderPreset[] = [
  {
    id: "gemini",
    label: "Google Gemini (OpenAI-compat)",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    model: "gemini-2.5-flash",
    requiresApiKey: true,
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "google/gemini-2.5-flash",
    requiresApiKey: true,
  },
  {
    id: "ollama",
    label: "Local Ollama",
    baseUrl: "http://localhost:11434/v1",
    model: "qwen2.5:14b",
  },
  {
    id: "default",
    label: "Platform Default",
    baseUrl: "",
    model: "",
    clearsAll: true,
  },
];

const credsListeners = new Set<() => void>();

function notifyCredsChange() {
  credsListeners.forEach((listener) => listener());
}

function subscribeCreds(listener: () => void): () => void {
  credsListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      credsListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === LLM_CREDS_STORAGE_KEY) {
      notifyCredsChange();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    credsListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getClientCredsSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(LLM_CREDS_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getServerCredsSnapshot(): string {
  return "";
}

function formatHost(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  if (!trimmed) return "Platform endpoint";
  try {
    const parsed = new URL(trimmed);
    return parsed.host || trimmed;
  } catch {
    return trimmed;
  }
}

function hasCustomConfig(creds: LlmCreds): boolean {
  return Boolean(creds.apiKey.trim() || creds.baseUrl.trim() || creds.model.trim());
}

const INPUT_CLASS =
  "w-full min-w-0 rounded-xl border border-[var(--al-outline)] bg-background/50 px-3.5 py-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)]/25";

export default function SettingsPage() {
  const savedRaw = useSyncExternalStore(
    subscribeCreds,
    getClientCredsSnapshot,
    getServerCredsSnapshot,
  );

  const savedCreds = useMemo<LlmCreds>(() => {
    if (!savedRaw) return EMPTY_LLM_CREDS;
    return readLlmCreds();
  }, [savedRaw]);

  const [draft, setDraft] = useState<LlmCreds | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);

  const creds = draft ?? savedCreds;
  const customActive = hasCustomConfig(savedCreds);
  const hasUnsavedChanges =
    draft !== null &&
    (draft.apiKey.trim() !== savedCreds.apiKey.trim() ||
      draft.baseUrl.trim() !== savedCreds.baseUrl.trim() ||
      draft.model.trim() !== savedCreds.model.trim());

  const pendingKeyPreset =
    PROVIDER_PRESETS.find(
      (preset) =>
        preset.id === selectedPresetId &&
        preset.requiresApiKey &&
        creds.baseUrl.trim() === preset.baseUrl &&
        creds.model.trim() === preset.model,
    ) ?? null;

  const showPresetActivationHint =
    pendingKeyPreset !== null && (!creds.apiKey.trim() || hasUnsavedChanges);

  function update<K extends keyof LlmCreds>(key: K, value: string) {
    setDraft((prev) => ({ ...(prev ?? savedCreds), [key]: value }));
    setSavedNotice(false);
  }

  function applyPreset(preset: ProviderPreset) {
    if (preset.clearsAll) {
      setDraft({ ...EMPTY_LLM_CREDS });
      setSelectedPresetId(null);
    } else {
      setDraft((prev) => ({
        ...(prev ?? savedCreds),
        baseUrl: preset.baseUrl,
        model: preset.model,
      }));
      setSelectedPresetId(preset.requiresApiKey ? preset.id : null);
    }
    setSavedNotice(false);
  }

  function handleSave() {
    writeLlmCreds(creds);
    notifyCredsChange();
    setDraft(null);
    setSelectedPresetId(null);
    setSavedNotice(true);
  }

  function handleClear() {
    clearLlmCreds();
    notifyCredsChange();
    setDraft(null);
    setSelectedPresetId(null);
    setSavedNotice(false);
  }

  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 space-y-6">
      <HubSubNav items={SYSTEM_SUB_NAV} ariaLabel="System navigation" />

      <header className="flex items-start gap-3">
        <div
          className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border"
          style={{
            borderColor: "color-mix(in srgb, var(--al-gold) 35%, var(--al-outline))",
            background: "color-mix(in srgb, var(--al-gold) 10%, transparent)",
          }}
        >
          <KeyRound className="size-5" style={{ color: "var(--al-gold)" }} aria-hidden />
        </div>
        <div className="min-w-0">
          <div className="al-eyebrow">Provider &amp; Model Command</div>
          <h1 className="mt-0.5 text-2xl sm:text-3xl">Your API Keys &amp; Model</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Bring your own OpenAI-compatible LLM provider for analysis runs, or stay on
            the platform&apos;s managed default.
          </p>
        </div>
      </header>

      {/* Active Routing Status Banner */}
      <section
        aria-label="Active routing status"
        className="al-glass p-4 sm:p-5"
        style={{
          borderColor: customActive
            ? "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))"
            : "color-mix(in srgb, var(--al-green-bold) 35%, var(--al-outline))",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="al-eyebrow">Active routing</span>
            {customActive ? (
              <Pill variant="gold" className="normal-case">
                <Server className="size-3 shrink-0" aria-hidden />
                Custom Browser-Local Provider
              </Pill>
            ) : (
              <Pill variant="green" className="normal-case">
                <Sparkles className="size-3 shrink-0" aria-hidden />
                Platform Default
              </Pill>
            )}
          </div>

          {customActive ? (
            <Pill variant="green" className="normal-case">
              <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
              Key stored locally only
            </Pill>
          ) : (
            <Pill variant="gold" className="normal-case">
              Managed routing
            </Pill>
          )}
        </div>

        {customActive ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex max-w-full min-w-0 items-center gap-1.5">
              <Server
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
              <span className="shrink-0" style={{ color: "var(--al-on-surface-muted)" }}>
                Host:
              </span>
              <span className="truncate font-mono font-semibold text-foreground">
                {formatHost(savedCreds.baseUrl)}
              </span>
            </div>
            <div className="flex max-w-full min-w-0 items-center gap-1.5">
              <Cpu
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
              <span className="shrink-0" style={{ color: "var(--al-on-surface-muted)" }}>
                Model:
              </span>
              <span className="truncate font-mono font-semibold text-foreground">
                {savedCreds.model || "Provider default"}
              </span>
            </div>
          </div>
        ) : (
          <p className="mt-2.5 text-xs leading-relaxed" style={{ color: "var(--al-on-surface-muted)" }}>
            New runs automatically use MarketPulse&apos;s built-in provider and curated model
            routing. Pick a quick preset below or enter custom credentials to override.
          </p>
        )}
      </section>

      {/* Provider & Model Command Form */}
      <section className="al-glass p-4 sm:p-6">
        <div
          className="mb-5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed"
          style={{
            borderColor: "var(--al-outline)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          These credentials are stored{" "}
          <strong>only in this browser</strong>{" "}
          and attached to each run you start. They are never saved on the server and never
          written to logs. Leave them blank to use the platform&apos;s default provider.
          The tokens you spend are billed to your own account.
        </div>

        {/* One-Click Provider Quick Presets */}
        <div className="mb-5 space-y-2">
          <div className="al-eyebrow">Quick presets</div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Provider quick presets">
            {PROVIDER_PRESETS.map((preset) => {
              const isActive = preset.clearsAll
                ? !hasCustomConfig(creds)
                : creds.baseUrl.trim() === preset.baseUrl &&
                  creds.model.trim() === preset.model;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  data-active={isActive ? "true" : undefined}
                  aria-pressed={isActive}
                  className="al-chip-btn max-w-full text-left"
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {showPresetActivationHint && pendingKeyPreset ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
              style={{
                borderColor: "color-mix(in srgb, var(--al-gold) 40%, var(--al-outline))",
                background: "color-mix(in srgb, var(--al-gold) 10%, transparent)",
                color: "var(--al-on-surface)",
              }}
            >
              <KeyRound
                className="mt-0.5 size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
              <span>
                Preset selected — add your API key below and click Save to activate{" "}
                <strong className="font-semibold">{pendingKeyPreset.label}</strong>.
              </span>
            </div>
          ) : null}
        </div>

        <label className="mb-4 block">
          <span className="mb-1.5 block text-sm font-medium">API key</span>
          <div className="flex items-center gap-2">
            <input
              type={showKey ? "text" : "password"}
              value={creds.apiKey}
              onChange={(e) => update("apiKey", e.target.value)}
              placeholder="sk-..."
              autoComplete="off"
              spellCheck={false}
              className={INPUT_CLASS}
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--al-outline)] bg-background/50 text-muted-foreground outline-none transition-colors hover:border-[var(--al-gold)]/60 hover:text-foreground focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)]/25"
              aria-label={showKey ? "Hide API key" : "Show API key"}
            >
              {showKey ? (
                <EyeOff className="size-4" aria-hidden />
              ) : (
                <Eye className="size-4" aria-hidden />
              )}
            </button>
          </div>
        </label>

        <label className="mb-4 block">
          <span className="mb-1.5 block text-sm font-medium">
            Base URL{" "}
            <span style={{ color: "var(--al-on-surface-muted)" }}>(optional)</span>
          </span>
          <input
            type="text"
            value={creds.baseUrl}
            onChange={(e) => update("baseUrl", e.target.value)}
            placeholder="https://openrouter.ai/api/v1"
            autoComplete="off"
            spellCheck={false}
            className={INPUT_CLASS}
          />
          <span
            className="mt-1.5 block text-xs"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Any OpenAI-compatible endpoint. Defaults to the platform provider.
          </span>
        </label>

        <label className="mb-6 block">
          <span className="mb-1.5 block text-sm font-medium">
            Model{" "}
            <span style={{ color: "var(--al-on-surface-muted)" }}>(optional)</span>
          </span>
          <input
            type="text"
            value={creds.model}
            onChange={(e) => update("model", e.target.value)}
            placeholder="e.g. google/gemini-2.5-flash"
            autoComplete="off"
            spellCheck={false}
            className={INPUT_CLASS}
          />
          <span
            className="mt-1.5 block text-xs"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            When you supply your own key, you can name any model your provider offers —
            the curated allow-list no longer applies.
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSave}
            className="al-gold-gradient inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            <Save className="size-4" aria-hidden />
            Save
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="al-chip-btn rounded-xl px-4 py-2.5 text-sm"
          >
            <Trash2 className="size-4" aria-hidden />
            Clear
          </button>

          {savedNotice ? (
            <span
              className="inline-flex items-center gap-1.5 text-xs font-semibold"
              style={{ color: "var(--al-green-bold)" }}
            >
              <Check className="size-3.5" aria-hidden />
              Saved to this browser.
            </span>
          ) : hasUnsavedChanges ? (
            <span
              className="text-xs font-medium"
              style={{ color: "var(--al-amber-bold)" }}
            >
              Unsaved changes — click Save to apply.
            </span>
          ) : null}
        </div>
      </section>
    </div>
  );
}
