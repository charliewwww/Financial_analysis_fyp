"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Briefcase,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  KeyRound,
  Loader2,
  Moon,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { HubSubNav } from "@/components/HubSubNav";
import { Pill } from "@/components/primitives";
import * as api from "@/lib/api";
import type { LocalLlmRuntimeSnapshot, LocalOllamaModel } from "@/lib/api";
import type { PipelineHealthResponse } from "@/types/api";
import {
  playDeskSound,
  setDeskSoundEnabled,
  useDeskSoundEnabled,
} from "@/lib/desk-audio";
import { SYSTEM_SUB_NAV } from "@/lib/hub-nav";
import {
  EMPTY_LLM_CREDS,
  LLM_CREDS_STORAGE_KEY,
  clearLlmCreds,
  readLlmCreds,
  writeLlmCreds,
  type LlmCreds,
} from "@/lib/llm-creds";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { useMarket } from "@/lib/market-context";
import {
  usePersonalRiskProfile,
  type PersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  applyTheme,
  getServerThemeSnapshot,
  getThemeSnapshot,
  subscribeTheme,
  type Theme,
} from "@/lib/theme";
import { formatCostUsd, priceForModel } from "@/lib/token-cost";
import {
  createWorkspaceBackupSnapshot,
  type WorkspaceBackupCounts,
} from "@/lib/workspace-backup";
import { cn } from "@/lib/utils";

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

const BOARD_INPUT_TOKENS = 24_000;
const BOARD_OUTPUT_TOKENS = 4_800;

function hasCustomConfig(creds: LlmCreds): boolean {
  return Boolean(creds.apiKey.trim() || creds.baseUrl.trim() || creds.model.trim());
}

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

function isLocalEndpoint(baseUrl: string): boolean {
  const trimmed = baseUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return isLocalHostname(parsed.hostname);
  } catch {
    return false;
  }
}

function isOllamaLoopbackEndpoint(baseUrl: string): boolean {
  const trimmed = baseUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return isLocalHostname(parsed.hostname) && parsed.port === "11434";
  } catch {
    return /(?:localhost|127\.0\.0\.1):11434\b/i.test(trimmed);
  }
}

function isLocalModelId(model: string): boolean {
  const trimmed = model.trim().toLowerCase();
  if (!trimmed) return false;
  const price = priceForModel(trimmed);
  if (price !== null && price.inputPerM === 0 && price.outputPerM === 0) {
    return true;
  }
  return /^ollama\//.test(trimmed) || /^(qwen|llama)[\w.-]*:/.test(trimmed);
}

interface BoardCostEstimate {
  kind: "managed" | "local" | "priced" | "unpriced";
  costUsd: number | null;
  badgeLabel: string;
  detail: string;
}

function estimateBoardCost(creds: LlmCreds): BoardCostEstimate {
  const model = creds.model.trim();
  const baseUrl = creds.baseUrl.trim();

  if (!hasCustomConfig(creds)) {
    return {
      kind: "managed",
      costUsd: null,
      badgeLabel: "Managed",
      detail: "Built-in routing · $0 personal spend.",
    };
  }

  const localHost = isLocalEndpoint(baseUrl);
  const price = priceForModel(model);

  if (localHost || isLocalModelId(model)) {
    return {
      kind: "local",
      costUsd: 0,
      badgeLabel: "$0.00 · Local",
      detail: `${model || "Local model"} · $0.00 local spend.`,
    };
  }

  if (price !== null) {
    const cost =
      (BOARD_INPUT_TOKENS / 1_000_000) * price.inputPerM +
      (BOARD_OUTPUT_TOKENS / 1_000_000) * price.outputPerM;
    const formatted = formatCostUsd(cost);
    return {
      kind: "priced",
      costUsd: cost,
      badgeLabel: `~${formatted} / board`,
      detail: `$${price.inputPerM}/M in · $${price.outputPerM}/M out · ${model}`,
    };
  }

  if (!model) {
    return {
      kind: "unpriced",
      costUsd: null,
      badgeLabel: "Custom / unpriced",
      detail: "Enter a model ID to estimate cost.",
    };
  }

  return {
    kind: "unpriced",
    costUsd: null,
    badgeLabel: "Custom / unpriced",
    detail: `${model} · billed at provider rate.`,
  };
}

function estimatePresetCost(preset: ProviderPreset): BoardCostEstimate {
  if (preset.clearsAll) {
    return estimateBoardCost(EMPTY_LLM_CREDS);
  }
  return estimateBoardCost({
    apiKey: "",
    baseUrl: preset.baseUrl,
    model: preset.model,
  });
}

interface ReadinessCheck {
  id: "endpoint" | "model" | "apiKey" | "privacy";
  label: string;
  ok: boolean;
  message: string;
}

interface ReadinessReport {
  allPassed: boolean;
  checks: ReadinessCheck[];
}

function evaluateConfiguration(creds: LlmCreds): ReadinessReport {
  const apiKey = creds.apiKey.trim();
  const baseUrl = creds.baseUrl.trim();
  const model = creds.model.trim();
  const custom = hasCustomConfig(creds);

  const checks: ReadinessCheck[] = [];

  if (!custom) {
    checks.push(
      {
        id: "endpoint",
        label: "Endpoint URL",
        ok: true,
        message: "Platform managed endpoint active (no custom Base URL required).",
      },
      {
        id: "model",
        label: "Model identifier",
        ok: true,
        message: "Curated platform model routing active.",
      },
      {
        id: "apiKey",
        label: "API key readiness",
        ok: true,
        message: "Managed platform credentials active — personal API key optional.",
      },
    );
  } else {
    // 1. Endpoint URL syntax + safe transport
    let endpointIsLocal = false;
    let parsedHost = "";
    if (!baseUrl) {
      checks.push({
        id: "endpoint",
        label: "Endpoint URL",
        ok: true,
        message: "Optional Base URL omitted — falls back to platform endpoint.",
      });
    } else {
      try {
        const parsed = new URL(baseUrl);
        parsedHost = parsed.host || parsed.hostname;
        endpointIsLocal = isLocalHostname(parsed.hostname);
        if (parsed.protocol === "https:") {
          checks.push({
            id: "endpoint",
            label: "Endpoint URL",
            ok: true,
            message: `Valid HTTPS endpoint (${parsedHost}).`,
          });
        } else if (parsed.protocol === "http:" && endpointIsLocal) {
          checks.push({
            id: "endpoint",
            label: "Endpoint URL",
            ok: true,
            message: `Local loopback endpoint verified (${parsedHost}).`,
          });
        } else if (parsed.protocol === "http:") {
          checks.push({
            id: "endpoint",
            label: "Endpoint URL",
            ok: false,
            message: `Use https:// for remote host (${parsedHost}); plain http:// is only safe for localhost / 127.0.0.1.`,
          });
        } else {
          checks.push({
            id: "endpoint",
            label: "Endpoint URL",
            ok: false,
            message: `Unsupported protocol (${parsed.protocol}) — use https:// or http://localhost:11434/v1.`,
          });
        }
      } catch {
        checks.push({
          id: "endpoint",
          label: "Endpoint URL",
          ok: false,
          message: "Invalid URL syntax — expected https://... or http://localhost:11434/v1.",
        });
      }
    }

    // 2. Model identifier present
    if (model) {
      checks.push({
        id: "model",
        label: "Model identifier",
        ok: true,
        message: `Model configured: ${model}`,
      });
    } else {
      checks.push({
        id: "model",
        label: "Model identifier",
        ok: false,
        message: "Model ID missing — specify a model (e.g. gemini-2.5-flash or qwen2.5:14b).",
      });
    }

    // 3. API key check (cloud host vs keyless local Ollama)
    const keylessLocalOk = endpointIsLocal || (!baseUrl && isLocalModelId(model));
    if (keylessLocalOk) {
      checks.push({
        id: "apiKey",
        label: "API key readiness",
        ok: true,
        message: apiKey
          ? "Local Ollama endpoint ready (optional bearer token provided)."
          : "Keyless OK — local Ollama endpoint requires no API key.",
      });
    } else if (!apiKey) {
      checks.push({
        id: "apiKey",
        label: "API key readiness",
        ok: false,
        message: parsedHost
          ? `API key missing for cloud host (${parsedHost}) — add your key before running.`
          : "API key missing for custom cloud configuration — add your key before running.",
      });
    } else if (/\s/.test(apiKey)) {
      checks.push({
        id: "apiKey",
        label: "API key readiness",
        ok: false,
        message: "API key contains whitespace — paste the raw secret token only.",
      });
    } else {
      checks.push({
        id: "apiKey",
        label: "API key readiness",
        ok: true,
        message: "API key present for cloud host (masked in UI, never sent to third parties).",
      });
    }
  }

  // 4. Zero-server-persistence check
  let storageAvailable = false;
  if (typeof window !== "undefined") {
    try {
      void window.localStorage.getItem(LLM_CREDS_STORAGE_KEY);
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
  }
  checks.push({
    id: "privacy",
    label: "Zero server persistence",
    ok: storageAvailable,
    message: storageAvailable
      ? "Browser-local storage verified — keys stay on this device and are never saved server-side."
      : "Browser localStorage is blocked — credentials cannot persist across reloads.",
  });

  return {
    allPassed: checks.every((check) => check.ok),
    checks,
  };
}

function resolveLocalLlmProbe(): (() => Promise<LocalLlmRuntimeSnapshot>) | null {
  try {
    const fn = api.fetchLocalLlmRuntime;
    return typeof fn === "function" ? fn : null;
  } catch {
    return null;
  }
}

function resolvePipelineHealthProbe():
  | ((force?: boolean) => Promise<PipelineHealthResponse>)
  | null {
  try {
    const fn = api.fetchPipelineHealth;
    return typeof fn === "function" ? fn : null;
  } catch {
    return null;
  }
}

type SettingsTabId = "engine" | "workspace";

interface SettingsTabSpec {
  id: SettingsTabId;
  label: string;
  testId: string;
}

const SETTINGS_TABS: readonly SettingsTabSpec[] = [
  {
    id: "engine",
    label: "Model & Engine",
    testId: "settings-tab-engine",
  },
  {
    id: "workspace",
    label: "Workspace & Costs",
    testId: "settings-tab-workspace",
  },
] as const;

const DEFAULT_LOCAL_OLLAMA_MODEL = "qwen3.5:9b";
const OLLAMA_SERVE_COMMAND = "ollama serve";
const OLLAMA_PULL_DEFAULT_COMMAND = `ollama pull ${DEFAULT_LOCAL_OLLAMA_MODEL}`;

type LocalModelsWithGuidance = LocalLlmRuntimeSnapshot & {
  recommended_model?: string | null;
  ollama_hint?: string | null;
};

function resolveRecommendedLocalModel(
  runtime: LocalLlmRuntimeSnapshot | null,
): string | null {
  if (!runtime?.reachable || runtime.models.length === 0) return null;
  const extended = runtime as LocalModelsWithGuidance;
  const backendRecommended =
    typeof extended.recommended_model === "string"
      ? extended.recommended_model.trim()
      : "";
  if (backendRecommended) {
    return backendRecommended;
  }
  const serverModel = runtime.server_model?.trim() ?? "";
  if (serverModel && runtime.models.some((m) => m.name === serverModel)) {
    return serverModel;
  }
  return runtime.models[0]?.name?.trim() || null;
}

function resolveOllamaGuidanceHint(
  runtime: LocalLlmRuntimeSnapshot | null,
): string {
  if (!runtime) return "";
  const extended = runtime as LocalModelsWithGuidance;
  const backendHint =
    typeof extended.ollama_hint === "string" ? extended.ollama_hint.trim() : "";
  if (backendHint) {
    return backendHint;
  }
  if (!runtime.reachable) {
    return "Ollama is offline — run 'ollama serve' or select a cloud provider above.";
  }
  if (runtime.models.length === 0) {
    return `Ollama is reachable, but no models are installed yet (run: ${OLLAMA_PULL_DEFAULT_COMMAND}).`;
  }
  return "";
}

function buildLocalOllamaEnvSnippet(modelName: string): string {
  const resolvedModel = modelName.trim() || DEFAULT_LOCAL_OLLAMA_MODEL;
  return [
    "# MarketPulse — Zero-Key $0.00 Local Ollama Setup",
    "# SEC EDGAR filings & 6-indicator macro fallback work out of the box (no paid keys required)",
    "LLM_PROVIDER=ollama",
    "OLLAMA_BASE_URL=http://127.0.0.1:11434/v1",
    `REASONING_MODEL=${resolvedModel}`,
    `FAST_MODEL=${resolvedModel}`,
    "DISABLE_DEEPSEEK=1",
  ].join("\n");
}

function copyWithFocusedTextareaFallback(text: string): boolean {
  if (typeof document === "undefined" || !text) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

function formatBoardEstimateUsd(value: number): string {
  return formatCostUsd(Math.max(0, value));
}

type MonthlyBoardsPace = 10 | 30 | 60 | 150;

const MONTHLY_BOARDS_PACES: readonly MonthlyBoardsPace[] = [10, 30, 60, 150] as const;

function formatMonthlyEstimateUsd(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  if (safe === 0) return "$0.00";
  if (safe < 0.01) return `$${safe.toFixed(4)}`;
  if (safe >= 1000) {
    return `$${safe.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `$${safe.toFixed(2)}`;
}

interface DeskDiagnosticsInput {
  isCustomRouting: boolean;
  host: string;
  model: string;
  hasApiKey: boolean;
  boardCostBadge: string;
  localRuntime: LocalLlmRuntimeSnapshot | null;
  market: "us" | "hk";
  theme: Theme;
  audioEnabled: boolean;
  riskProfile: PersonalRiskProfile;
  counts: WorkspaceBackupCounts;
}

function buildDeskDiagnosticsMarkdown(input: DeskDiagnosticsInput): string {
  const {
    isCustomRouting,
    host,
    model,
    hasApiKey,
    boardCostBadge,
    localRuntime,
    market,
    theme,
    audioEnabled,
    riskProfile,
    counts,
  } = input;

  const routingMode = isCustomRouting
    ? "Custom Browser-Local Provider"
    : "Platform Default";
  const activeModel = model.trim() || "Platform default";
  const apiKeyStatus = hasApiKey
    ? "Configured (redacted · browser-local only)"
    : "Not set (managed / local)";

  const recommendedLocalModel = resolveRecommendedLocalModel(localRuntime);
  const serverRuntimeLines = localRuntime
    ? [
        `- **Server Provider / Model:** ${localRuntime.server_provider} · ${localRuntime.server_model}`,
        `- **Concurrency:** ${localRuntime.llm_max_concurrency} ${localRuntime.llm_max_concurrency === 1 ? "slot" : "slots"}`,
        `- **Local Ollama:** ${
          localRuntime.reachable
            ? `Ollama live · ${localRuntime.models.length} ${localRuntime.models.length === 1 ? "local model" : "local models"}`
            : "Ollama offline"
        }`,
        `- **Recommended Local Model:** ${recommendedLocalModel ?? "None detected"}`,
      ]
    : [
        "- **Status:** Not probed / offline",
        "- **Recommended Local Model:** None detected",
      ];

  const activeMarketLabel = market === "hk" ? "HKEX Hong Kong" : "US Equities";
  const activeThemeLabel = theme === "dark" ? "Dark" : "Light";
  const audioLabel = audioEnabled ? "ON" : "Muted";
  const riskBudgetLabel = `${riskProfile.defaultRiskPct}% risk · ${riskProfile.maxSingleNameCapPct}% cap`;

  return [
    "# MarketPulse Desk Diagnostics",
    "",
    "## Active Routing & Board Cost",
    `- **Routing Mode:** ${routingMode}`,
    `- **Host:** ${host}`,
    `- **Model:** ${activeModel}`,
    `- **API Key:** ${apiKeyStatus}`,
    `- **Est. 4-Desk Board Cost (~29k tok):** ${boardCostBadge}`,
    "",
    "## Server Runtime & Local Ollama",
    ...serverRuntimeLines,
    "",
    "## Desk Preferences",
    `- **Active Market:** ${activeMarketLabel}`,
    `- **Active Theme:** ${activeThemeLabel}`,
    `- **Opt-In Desk Audio:** ${audioLabel}`,
    `- **Preferred Broker:** ${riskProfile.preferredBroker}`,
    `- **Risk Budget:** ${riskBudgetLabel}`,
    "",
    "## 9-Store Workspace Inventory",
    `- **Holdings:** ${counts.holdings}`,
    `- **Journal Trades:** ${counts.trades}`,
    `- **Streak Days:** ${counts.streakDays}`,
    `- **Armed Alerts:** ${counts.alerts}`,
    `- **Pinned Ideas:** ${counts.pinnedTickers}`,
    `- **Private Notes:** ${counts.tickerNotes}`,
    `- **Custom Desk Weights:** ${counts.hasCustomDeskWeights ? "Yes" : "No"}`,
  ].join("\n");
}

type AuditionCueId = "tick" | "arm" | "complete";

interface DeskAudioCueSpec {
  id: AuditionCueId;
  testId: string;
  label: string;
  playingLabel: string;
}

const DESK_AUDIO_CUES: readonly DeskAudioCueSpec[] = [
  {
    id: "tick",
    testId: "settings-sound-test-tick",
    label: "Preview Tick (880Hz)",
    playingLabel: "Playing: Tick",
  },
  {
    id: "arm",
    testId: "settings-sound-test-arm",
    label: "Preview Arm Alert (660→990Hz)",
    playingLabel: "Playing: Arm Alert",
  },
  {
    id: "complete",
    testId: "settings-sound-test-complete",
    label: "Preview Complete Triad (C–E–G)",
    playingLabel: "Playing: Complete Triad",
  },
] as const;

const INPUT_CLASS =
  "w-full min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition-colors placeholder:text-slate-500 focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:placeholder:text-slate-400";

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { market } = useMarket();
  const riskProfile = usePersonalRiskProfile();
  const audioEnabled = useDeskSoundEnabled();
  const activeTheme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  const savedRaw = useSyncExternalStore(
    subscribeCreds,
    getClientCredsSnapshot,
    getServerCredsSnapshot,
  );

  const savedCreds = useMemo<LlmCreds>(() => {
    if (!savedRaw) return EMPTY_LLM_CREDS;
    return readLlmCreds();
  }, [savedRaw]);

  const [activeTab, setActiveTab] = useState<SettingsTabId>("engine");
  const [testingEngine, setTestingEngine] = useState(false);
  const [draft, setDraft] = useState<LlmCreds | null>(null);
  const [monthlyBoardsPace, setMonthlyBoardsPace] = useState<MonthlyBoardsPace>(30);
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [readiness, setReadiness] = useState<ReadinessReport | null>(null);
  const [copiedOllamaEnv, setCopiedOllamaEnv] = useState(false);
  const [copiedOllamaCmd, setCopiedOllamaCmd] = useState(false);
  const [copiedDiagnostics, setCopiedDiagnostics] = useState(false);
  const [resetUiNotice, setResetUiNotice] = useState(false);
  const [quickOllamaConfirmedModel, setQuickOllamaConfirmedModel] = useState<string | null>(null);
  const [activeAuditionCue, setActiveAuditionCue] = useState<AuditionCueId | null>(null);
  const [showMutedAuditionHint, setShowMutedAuditionHint] = useState(false);
  const copyOllamaEnvTimerRef = useRef<number | null>(null);
  const copyOllamaCmdTimerRef = useRef<number | null>(null);
  const copyDiagnosticsTimerRef = useRef<number | null>(null);
  const resetUiTimerRef = useRef<number | null>(null);
  const quickOllamaTimerRef = useRef<number | null>(null);
  const auditionCueTimerRef = useRef<number | null>(null);
  const tabButtonRefs = useRef<Record<SettingsTabId, HTMLButtonElement | null>>({
    engine: null,
    workspace: null,
  });
  const mountedRef = useRef(true);
  const presetMagneticProps = useMagneticPointerProps<HTMLButtonElement>();
  const estimatorMagneticProps = useMagneticPointerProps<HTMLElement>();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyOllamaEnvTimerRef.current != null) {
        window.clearTimeout(copyOllamaEnvTimerRef.current);
        copyOllamaEnvTimerRef.current = null;
      }
      if (copyOllamaCmdTimerRef.current != null) {
        window.clearTimeout(copyOllamaCmdTimerRef.current);
        copyOllamaCmdTimerRef.current = null;
      }
      if (copyDiagnosticsTimerRef.current != null) {
        window.clearTimeout(copyDiagnosticsTimerRef.current);
        copyDiagnosticsTimerRef.current = null;
      }
      if (resetUiTimerRef.current != null) {
        window.clearTimeout(resetUiTimerRef.current);
        resetUiTimerRef.current = null;
      }
      if (quickOllamaTimerRef.current != null) {
        window.clearTimeout(quickOllamaTimerRef.current);
        quickOllamaTimerRef.current = null;
      }
      if (auditionCueTimerRef.current != null) {
        window.clearTimeout(auditionCueTimerRef.current);
        auditionCueTimerRef.current = null;
      }
    };
  }, []);

  const localLlmProbeFn = resolveLocalLlmProbe();
  const canProbeLocalLlm = localLlmProbeFn !== null;
  const localRuntimeQuery = useQuery<LocalLlmRuntimeSnapshot | null>({
    queryKey: ["llm-local-models"],
    queryFn: async () => {
      const probe = resolveLocalLlmProbe();
      if (!probe) return null;
      try {
        const snapshot = await probe();
        return snapshot ?? null;
      } catch {
        return null;
      }
    },
    enabled: canProbeLocalLlm,
    staleTime: 30_000,
    retry: false,
  });
  const localRuntime = localRuntimeQuery.data ?? null;

  const pipelineHealthProbeFn = resolvePipelineHealthProbe();
  const canProbePipelineHealth = pipelineHealthProbeFn !== null;
  const pipelineHealthQuery = useQuery<PipelineHealthResponse | null>({
    queryKey: ["pipeline-health"],
    queryFn: async () => {
      const probe = resolvePipelineHealthProbe();
      if (!probe) return null;
      try {
        const snapshot = await probe(false);
        return snapshot ?? null;
      } catch {
        return null;
      }
    },
    enabled: canProbePipelineHealth,
    staleTime: 30_000,
    retry: false,
  });
  const engineHealth = pipelineHealthQuery.data ?? null;

  const detectedLocalModel = useMemo<string | null>(
    () => resolveRecommendedLocalModel(localRuntime),
    [localRuntime],
  );
  const recommendedLocalModel = detectedLocalModel;
  const targetOllamaBaseUrl =
    localRuntime?.base_url?.trim() || "http://127.0.0.1:11434/v1";
  const ollamaGuidanceHint = useMemo<string>(
    () => resolveOllamaGuidanceHint(localRuntime),
    [localRuntime],
  );
  const ollamaRecoveryCommand = localRuntime
    ? !localRuntime.reachable
      ? OLLAMA_SERVE_COMMAND
      : localRuntime.models.length === 0
        ? OLLAMA_PULL_DEFAULT_COMMAND
        : ""
    : "";

  const providerPresets = useMemo<readonly ProviderPreset[]>(() => {
    const detectedBaseUrl =
      localRuntime?.reachable && localRuntime.base_url.trim()
        ? localRuntime.base_url.trim()
        : null;

    if (!detectedLocalModel) return PROVIDER_PRESETS;
    return PROVIDER_PRESETS.map((preset) =>
      preset.id === "ollama"
        ? {
            ...preset,
            baseUrl: detectedBaseUrl ?? preset.baseUrl,
            model: detectedLocalModel,
          }
        : preset,
    );
  }, [detectedLocalModel, localRuntime]);

  const creds = draft ?? savedCreds;
  const isRecommendedLocalActive =
    Boolean(recommendedLocalModel) &&
    creds.model.trim() === recommendedLocalModel &&
    (creds.baseUrl.trim() === targetOllamaBaseUrl ||
      isOllamaLoopbackEndpoint(creds.baseUrl));
  const customActive = hasCustomConfig(savedCreds);
  const hasUnsavedChanges =
    draft !== null &&
    (draft.apiKey.trim() !== savedCreds.apiKey.trim() ||
      draft.baseUrl.trim() !== savedCreds.baseUrl.trim() ||
      draft.model.trim() !== savedCreds.model.trim());

  const liveCostEstimate = useMemo(() => estimateBoardCost(creds), [creds]);

  const activeOllamaModel = useMemo<string>(() => {
    const configuredModel = creds.model.trim();
    const matchesDetectedModel =
      Boolean(configuredModel) &&
      Boolean(localRuntime?.models.some((m) => m.name === configuredModel));
    if (
      configuredModel &&
      (isLocalEndpoint(creds.baseUrl) ||
        isLocalModelId(configuredModel) ||
        matchesDetectedModel)
    ) {
      return configuredModel;
    }
    if (detectedLocalModel) {
      return detectedLocalModel;
    }
    if (
      localRuntime?.server_provider?.trim().toLowerCase() === "ollama" &&
      localRuntime.server_model?.trim()
    ) {
      return localRuntime.server_model.trim();
    }
    return DEFAULT_LOCAL_OLLAMA_MODEL;
  }, [creds.baseUrl, creds.model, detectedLocalModel, localRuntime]);

  const handleCopyLocalOllamaEnv = useCallback(async () => {
    const snippet = buildLocalOllamaEnvSnippet(activeOllamaModel);
    if (!snippet) return;
    playDeskSound("tick");

    let copied = false;
    try {
      copied = await copyTextToClipboard(snippet);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(snippet);
    }

    if (!mountedRef.current) return;
    setCopiedOllamaEnv(true);
    if (copyOllamaEnvTimerRef.current != null) {
      window.clearTimeout(copyOllamaEnvTimerRef.current);
    }
    copyOllamaEnvTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedOllamaEnv(false);
      }
      copyOllamaEnvTimerRef.current = null;
    }, 2000);
  }, [activeOllamaModel]);

  const handleCopyOllamaCommand = useCallback(async () => {
    if (!ollamaRecoveryCommand) return;
    playDeskSound("tick");

    let copied = false;
    try {
      copied = await copyTextToClipboard(ollamaRecoveryCommand);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(ollamaRecoveryCommand);
    }

    if (!mountedRef.current) return;
    setCopiedOllamaCmd(true);
    if (copyOllamaCmdTimerRef.current != null) {
      window.clearTimeout(copyOllamaCmdTimerRef.current);
    }
    copyOllamaCmdTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedOllamaCmd(false);
      }
      copyOllamaCmdTimerRef.current = null;
    }, 2000);
  }, [ollamaRecoveryCommand]);

  const pendingKeyPreset =
    providerPresets.find(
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
    setReadiness(null);
  }

  function applyPreset(preset: ProviderPreset) {
    playDeskSound("tick");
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
    setReadiness(null);
  }

  function applyLocalOllamaModel(model: LocalOllamaModel) {
    playDeskSound("tick");
    setDraft((prev) => ({
      ...(prev ?? savedCreds),
      baseUrl: targetOllamaBaseUrl,
      model: model.name,
    }));
    setSelectedPresetId(null);
    setSavedNotice(false);
    setReadiness(null);
  }

  function handleUseRecommendedOllamaModel() {
    if (!recommendedLocalModel) return;
    playDeskSound("tick");
    setDraft((prev) => ({
      ...(prev ?? savedCreds),
      baseUrl: targetOllamaBaseUrl,
      model: recommendedLocalModel,
    }));
    setSelectedPresetId(null);
    setSavedNotice(false);
    setReadiness(null);
  }

  function handleVerifyConfiguration() {
    playDeskSound("tick");
    setReadiness(evaluateConfiguration(creds));
  }

  function handleSelectMonthlyPace(pace: MonthlyBoardsPace) {
    playDeskSound("tick");
    setMonthlyBoardsPace(pace);
  }

  function handleSelectSettingsTab(nextTab: SettingsTabId) {
    if (nextTab === activeTab) return;
    setActiveTab(nextTab);
    playDeskSound("tick");
  }

  function handleSettingsTabKeyDown(
    event: React.KeyboardEvent<HTMLDivElement>,
  ) {
    const currentIdx = SETTINGS_TABS.findIndex((tab) => tab.id === activeTab);
    if (currentIdx === -1) return;

    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % SETTINGS_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx =
        (currentIdx - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = SETTINGS_TABS.length - 1;
    }

    if (nextIdx === null) return;
    event.preventDefault();
    const target = SETTINGS_TABS[nextIdx];
    handleSelectSettingsTab(target.id);
    tabButtonRefs.current[target.id]?.focus();
  }

  async function handleTestEngineConnection() {
    if (testingEngine) return;
    const probe = resolvePipelineHealthProbe();
    if (!probe) return;
    playDeskSound("tick");
    setTestingEngine(true);
    void queryClient.cancelQueries({ queryKey: ["pipeline-health"] });
    try {
      const fresh = await probe(true);
      if (mountedRef.current) {
        queryClient.setQueryData<PipelineHealthResponse | null>(
          ["pipeline-health"],
          fresh ?? {
            ok: false,
            provider: engineHealth?.provider ?? "unknown",
            model: engineHealth?.model ?? "",
            latency_ms: 0,
            category: "unreachable",
            label: "Engine Offline",
            hint: "No health response returned.",
          },
        );
        if (fresh?.ok) {
          playDeskSound("complete");
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        const hint =
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : "Backend unreachable — check Ollama or API key.";
        queryClient.setQueryData<PipelineHealthResponse | null>(
          ["pipeline-health"],
          {
            ok: false,
            provider: engineHealth?.provider ?? "unknown",
            model: engineHealth?.model ?? "",
            latency_ms: 0,
            category: "unreachable",
            label: "Engine Offline",
            hint,
          },
        );
      }
    } finally {
      if (mountedRef.current) {
        setTestingEngine(false);
      }
    }
  }

  function handleSelectTheme(nextTheme: Theme) {
    if (nextTheme === activeTheme) return;
    playDeskSound("tick");
    applyTheme(nextTheme);
  }

  function handleQuickUseLocalOllama() {
    const ollamaPreset =
      providerPresets.find((preset) => preset.id === "ollama") ??
      PROVIDER_PRESETS.find((preset) => preset.id === "ollama")!;
    const nextCreds: LlmCreds = {
      apiKey: "",
      baseUrl: ollamaPreset.baseUrl,
      model: ollamaPreset.model,
    };
    writeLlmCreds(nextCreds);
    notifyCredsChange();
    setDraft(null);
    setSelectedPresetId(null);
    setReadiness(null);
    setSavedNotice(true);
    setQuickOllamaConfirmedModel(ollamaPreset.model);
    playDeskSound("complete");
    if (quickOllamaTimerRef.current != null) {
      window.clearTimeout(quickOllamaTimerRef.current);
    }
    quickOllamaTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setQuickOllamaConfirmedModel(null);
      }
      quickOllamaTimerRef.current = null;
    }, 3500);
  }

  function handleSave() {
    writeLlmCreds(creds);
    notifyCredsChange();
    setDraft(null);
    setSelectedPresetId(null);
    setSavedNotice(true);
    playDeskSound("complete");
  }

  function handleClear() {
    playDeskSound("tick");
    clearLlmCreds();
    notifyCredsChange();
    setDraft(null);
    setSelectedPresetId(null);
    setSavedNotice(false);
    setReadiness(null);
    setQuickOllamaConfirmedModel(null);
  }

  function handleToggleDeskAudio() {
    const next = !audioEnabled;
    setDeskSoundEnabled(next);
    setShowMutedAuditionHint(false);
    if (!next) {
      if (auditionCueTimerRef.current != null) {
        window.clearTimeout(auditionCueTimerRef.current);
        auditionCueTimerRef.current = null;
      }
      setActiveAuditionCue(null);
    }
  }

  const handleCopyDiagnostics = useCallback(async () => {
    const { counts } = createWorkspaceBackupSnapshot();
    const markdown = buildDeskDiagnosticsMarkdown({
      isCustomRouting: hasCustomConfig(creds),
      host: formatHost(creds.baseUrl),
      model: creds.model,
      hasApiKey: Boolean(creds.apiKey.trim()),
      boardCostBadge: liveCostEstimate.badgeLabel,
      localRuntime,
      market,
      theme: activeTheme,
      audioEnabled,
      riskProfile,
      counts,
    });
    if (!markdown) return;
    playDeskSound("tick");

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!mountedRef.current) return;
    setCopiedDiagnostics(true);
    if (copyDiagnosticsTimerRef.current != null) {
      window.clearTimeout(copyDiagnosticsTimerRef.current);
    }
    copyDiagnosticsTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedDiagnostics(false);
      }
      copyDiagnosticsTimerRef.current = null;
    }, 2000);
  }, [
    activeTheme,
    audioEnabled,
    creds,
    liveCostEstimate.badgeLabel,
    localRuntime,
    market,
    riskProfile,
  ]);

  function handleResetUiAndAudioDefaults() {
    if (audioEnabled) {
      playDeskSound("tick");
    }
    setDeskSoundEnabled(false);
    if (auditionCueTimerRef.current != null) {
      window.clearTimeout(auditionCueTimerRef.current);
      auditionCueTimerRef.current = null;
    }
    setActiveAuditionCue(null);
    setShowMutedAuditionHint(false);
    applyTheme("light");

    setResetUiNotice(true);
    if (resetUiTimerRef.current != null) {
      window.clearTimeout(resetUiTimerRef.current);
    }
    resetUiTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setResetUiNotice(false);
      }
      resetUiTimerRef.current = null;
    }, 2500);
  }

  function handleAuditionCue(cueId: AuditionCueId) {
    if (!audioEnabled) {
      setActiveAuditionCue(null);
      setShowMutedAuditionHint(true);
      return;
    }

    setShowMutedAuditionHint(false);
    playDeskSound(cueId);
    setActiveAuditionCue(cueId);

    if (auditionCueTimerRef.current != null) {
      window.clearTimeout(auditionCueTimerRef.current);
    }
    auditionCueTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setActiveAuditionCue(null);
      }
      auditionCueTimerRef.current = null;
    }, 1500);
  }

  const activeCueMeta = audioEnabled
    ? (DESK_AUDIO_CUES.find((cue) => cue.id === activeAuditionCue) ?? null)
    : null;
  const visibleMutedAuditionHint = !audioEnabled && showMutedAuditionHint;
  const activeMarketLabel = market === "hk" ? "HKEX Hong Kong" : "US Equities";
  const activeAccountBaseLabel =
    market === "hk"
      ? `HK$${riskProfile.hkAccountHkd.toLocaleString("en-US")} base`
      : `$${riskProfile.usAccountUsd.toLocaleString("en-US")} base`;

  const engineModelSummary = engineHealth
    ? engineHealth.model?.trim() || engineHealth.provider?.trim() || ""
    : "";
  const engineLatencyLabel =
    engineHealth && Number.isFinite(engineHealth.latency_ms)
      ? `${Math.round(engineHealth.latency_ms)} ms`
      : null;

  const liveEngineState: "checking" | "ready" | "offline" | "unavailable" =
    testingEngine
      ? "checking"
      : engineHealth
        ? engineHealth.ok
          ? "ready"
          : "offline"
        : !canProbePipelineHealth
          ? "unavailable"
          : pipelineHealthQuery.isPending
            ? "checking"
            : "offline";

  const liveReadyPillText = useMemo(() => {
    if (!engineHealth?.ok) return "Engine Ready";
    const parts: string[] = ["Engine Ready"];
    const provider = engineHealth.provider?.trim();
    if (provider) parts.push(provider);
    if (Number.isFinite(engineHealth.latency_ms) && engineHealth.latency_ms > 0) {
      parts.push(`${Math.round(engineHealth.latency_ms)}ms`);
    }
    return parts.join(" · ");
  }, [engineHealth]);

  const liveOfflineHint = engineHealth?.hint?.trim() ?? "";
  const liveOfflinePillText = liveOfflineHint
    ? `Engine Offline · ${liveOfflineHint}`
    : "Engine Offline";

  const showQuickOllamaBtn =
    liveEngineState === "offline" &&
    !isOllamaLoopbackEndpoint(savedCreds.baseUrl);

  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 space-y-5 overflow-x-clip">
      <HubSubNav items={SYSTEM_SUB_NAV} ariaLabel="System navigation" />

      <header className="flex min-w-0 items-start gap-3">
        <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]">
          <KeyRound className="size-5" style={{ color: "var(--al-gold)" }} aria-hidden />
        </div>
        <div className="min-w-0">
          <div className="al-eyebrow">Provider &amp; Model Command</div>
          <h1 className="mt-0.5 text-2xl sm:text-3xl">Your API Keys &amp; Model</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            Configure your AI engine and API keys.
          </p>
        </div>
      </header>

      {/* Live Engine Health Banner + 1-Click Test Connection */}
      <section
        data-testid="settings-engine-health-bar"
        aria-label="Live engine health"
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-3.5 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] sm:px-4"
      >
        <div
          role="status"
          aria-live="polite"
          data-testid="settings-engine-health-status"
          data-engine-ok={
            testingEngine
              ? "checking"
              : engineHealth
                ? engineHealth.ok
                  ? "true"
                  : "false"
                : !canProbePipelineHealth
                  ? "unavailable"
                  : pipelineHealthQuery.isPending
                    ? "pending"
                    : "false"
          }
          className="flex min-w-0 max-w-full flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-xs"
        >
          {testingEngine ? (
            <>
              <span
                data-testid="settings-engine-status-dot"
                className="size-2 shrink-0 rounded-full bg-amber-500"
                aria-hidden
              />
              <span className="font-semibold text-[#7c5a00] dark:text-[#f5d57a]">
                Testing connection…
              </span>
            </>
          ) : engineHealth?.ok === true ? (
            <>
              <span
                data-testid="settings-engine-status-dot"
                className="size-2 shrink-0 rounded-full bg-emerald-500"
                aria-hidden
              />
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                Engine Ready
              </span>
              {engineModelSummary ? (
                <span className="min-w-0 break-all font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {`· ${engineModelSummary}`}
                </span>
              ) : null}
              {engineLatencyLabel ? (
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {`· ${engineLatencyLabel}`}
                </span>
              ) : null}
            </>
          ) : engineHealth?.ok === false ? (
            <>
              <span
                data-testid="settings-engine-status-dot"
                className="size-2 shrink-0 rounded-full bg-rose-500"
                aria-hidden
              />
              <span className="font-semibold text-rose-700 dark:text-rose-300">
                Engine Offline
              </span>
              {engineHealth.hint?.trim() ? (
                <span className="min-w-0 break-words text-rose-700 dark:text-rose-200">
                  {`· ${engineHealth.hint.trim()}`}
                </span>
              ) : null}
            </>
          ) : !canProbePipelineHealth ? (
            <>
              <span
                data-testid="settings-engine-status-dot"
                className="size-2 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500"
                aria-hidden
              />
              <span className="font-medium text-slate-600 dark:text-slate-300">
                Engine probe unavailable
              </span>
            </>
          ) : pipelineHealthQuery.isPending ? (
            <>
              <span
                data-testid="settings-engine-status-dot"
                className="size-2 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500"
                aria-hidden
              />
              <span className="font-medium text-slate-600 dark:text-slate-300">
                Checking engine…
              </span>
            </>
          ) : (
            <>
              <span
                data-testid="settings-engine-status-dot"
                className="size-2 shrink-0 rounded-full bg-rose-500"
                aria-hidden
              />
              <span className="font-semibold text-rose-700 dark:text-rose-300">
                Engine Offline
              </span>
              <span className="min-w-0 break-words text-rose-700 dark:text-rose-200">
                · Backend unreachable.
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          data-testid="settings-test-engine-btn"
          aria-busy={testingEngine}
          disabled={!canProbePipelineHealth || testingEngine}
          onClick={() => void handleTestEngineConnection()}
          className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2cc] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
        >
          {testingEngine ? (
            <>
              <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
              <span>Testing…</span>
            </>
          ) : (
            <>
              <Activity className="size-3.5 shrink-0" aria-hidden />
              <span>Test Connection</span>
            </>
          )}
        </button>
      </section>

      {/* Clean 2-Tab Workspace Bar */}
      <div
        data-testid="settings-workspace-tabs"
        role="tablist"
        aria-label="Settings sections"
        onKeyDown={handleSettingsTabKeyDown}
        className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-1.5 shadow-xs dark:bg-[#161e2e]"
      >
        {SETTINGS_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabButtonRefs.current[tab.id] = node;
              }}
              id={`settings-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`settings-tabpanel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              data-testid={tab.testId}
              data-active={isActive ? "true" : "false"}
              onClick={() => handleSelectSettingsTab(tab.id)}
              className={
                isActive
                  ? "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2 text-xs font-semibold text-[#7c5a00] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] sm:text-sm"
                  : "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-transparent bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors duration-150 hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:text-white sm:text-sm"
              }
            >
              {tab.id === "engine" ? (
                <Cpu className="size-3.5 shrink-0" aria-hidden />
              ) : (
                <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "engine" ? (
        <div
          id="settings-tabpanel-engine"
          data-testid="settings-tabpanel-engine"
          data-active-tab="engine"
          role="tabpanel"
          aria-labelledby="settings-tab-engine"
          className="min-w-0 space-y-5"
        >
          {/* Active Routing Status Banner */}
          <section
            aria-label="Active routing status"
            className={cn(
              "min-w-0 max-w-full rounded-[var(--al-radius-card)] border bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5",
              customActive
                ? "border-[var(--al-gold)]"
                : "border-emerald-300 dark:border-emerald-800",
            )}
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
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
              <p className="mt-2 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                Built-in routing active. Select a preset below.
              </p>
            )}

            {/* Live Engine Quick-Recovery Strip */}
            <div
              data-testid="settings-live-recovery-strip"
              className="mt-3 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] pt-3"
            >
              <span
                data-testid="settings-live-engine-pill"
                data-status={liveEngineState}
                role="status"
                aria-live="polite"
                className={cn(
                  "inline-flex min-w-0 max-w-full items-center gap-1.5 break-words rounded-full border px-2.5 py-1 text-xs font-semibold leading-snug",
                  liveEngineState === "ready"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                    : liveEngineState === "offline"
                      ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300"
                      : "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200",
                )}
              >
                {liveEngineState === "checking"
                  ? "Checking engine…"
                  : liveEngineState === "ready"
                    ? liveReadyPillText
                    : liveEngineState === "offline"
                      ? liveOfflinePillText
                      : "Engine probe unavailable"}
              </span>

              <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2">
                {quickOllamaConfirmedModel ? (
                  <span
                    data-testid="settings-quick-ollama-confirmed"
                    role="status"
                    aria-live="polite"
                    className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                  >
                    <Check className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">
                      Local Ollama active · {quickOllamaConfirmedModel}
                    </span>
                  </span>
                ) : null}

                {showQuickOllamaBtn ? (
                  <button
                    type="button"
                    data-testid="settings-quick-ollama-btn"
                    onClick={handleQuickUseLocalOllama}
                    className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:bg-[#123326]"
                  >
                    <Cpu className="size-3.5 shrink-0" aria-hidden />
                    <span>Use Local Ollama ($0)</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  data-testid="settings-live-probe-btn"
                  aria-busy={testingEngine}
                  disabled={!canProbePipelineHealth || testingEngine}
                  onClick={() => void handleTestEngineConnection()}
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2cc] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
                >
                  {testingEngine ? (
                    <>
                      <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
                      <span>Testing…</span>
                    </>
                  ) : (
                    <>
                      <Activity className="size-3.5 shrink-0" aria-hidden />
                      <span>Test Live Engine</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Active Server Runtime & Local Ollama Probe */}
          <section
            data-testid="settings-local-ollama-probe"
            aria-label="Active Server Runtime & Local Ollama Probe"
            className={cn(
              "min-w-0 max-w-full space-y-3.5 overflow-hidden rounded-[var(--al-radius-card)] border bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5",
              localRuntime?.reachable
                ? "border-emerald-300 dark:border-emerald-800"
                : "border-[var(--al-outline)]",
            )}
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Radio
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span className="al-eyebrow">Local Ollama Runtime</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playDeskSound("tick");
                  void localRuntimeQuery.refetch();
                }}
                disabled={!canProbeLocalLlm || localRuntimeQuery.isFetching}
                className="al-chip-btn shrink-0 rounded-xl px-2.5 py-1 text-xs"
              >
                <RefreshCw
                  className={`size-3 shrink-0 ${localRuntimeQuery.isFetching ? "animate-spin" : ""}`}
                  aria-hidden
                />
                Refresh probe
              </button>
            </div>

            {localRuntime ? (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Pill variant="gold" className="max-w-full min-w-0 normal-case">
                  <span className="truncate">
                    Server: {localRuntime.server_provider} · {localRuntime.server_model}
                  </span>
                </Pill>
                <Pill variant="gray" className="normal-case tabular-nums">
                  Concurrency: {localRuntime.llm_max_concurrency}{" "}
                  {localRuntime.llm_max_concurrency === 1 ? "slot" : "slots"}
                </Pill>
                {localRuntime.reachable ? (
                  <Pill variant="green" className="normal-case tabular-nums">
                    <span
                      className="inline-block size-2 shrink-0 rounded-full bg-emerald-500"
                      aria-hidden
                    />
                    Ollama live · {localRuntime.models.length}{" "}
                    {localRuntime.models.length === 1 ? "local model" : "local models"}
                  </Pill>
                ) : (
                  <Pill variant="gray" className="normal-case">
                    Ollama offline
                  </Pill>
                )}
                {localRuntime.deepseek_disabled === true ? (
                  <span
                    data-testid="settings-zero-deepseek-guard-pill"
                    className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 tabular-nums dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                  >
                    <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">
                      Zero-DeepSeek Guard · $0.00 Cloud
                    </span>
                  </span>
                ) : null}
              </div>
            ) : null}

            {localRuntime?.reachable && localRuntime.models.length > 0 ? (
              <div className="space-y-2">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground">
                    Detected local models
                  </span>
                  {recommendedLocalModel ? (
                    isRecommendedLocalActive ? (
                      <span
                        data-testid="settings-recommended-active-badge"
                        className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                      >
                        <Check className="size-3 shrink-0" aria-hidden />
                        <span className="truncate">Active Recommended</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid="settings-use-recommended-ollama-btn"
                        onClick={handleUseRecommendedOllamaModel}
                        className="al-print-hide print:hidden inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf2cc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
                      >
                        <Sparkles className="size-3 shrink-0" aria-hidden />
                        <span className="truncate">
                          Use Recommended ({recommendedLocalModel})
                        </span>
                      </button>
                    )
                  ) : (
                    <span
                      className="text-[11px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Click to apply model.
                    </span>
                  )}
                </div>
                <div
                  className="flex min-w-0 flex-wrap gap-2"
                  role="group"
                  aria-label="Detected local Ollama models"
                >
                  {localRuntime.models.map((model) => {
                    const isSelected =
                      creds.model.trim() === model.name &&
                      creds.baseUrl.trim() === targetOllamaBaseUrl;
                    return (
                      <button
                        key={model.name}
                        type="button"
                        data-testid={`settings-ollama-model-${model.name}`}
                        data-active={isSelected ? "true" : undefined}
                        aria-pressed={isSelected}
                        onClick={() => applyLocalOllamaModel(model)}
                        className="al-chip-btn max-w-full min-w-0 flex-wrap whitespace-normal rounded-xl px-3 py-1.5 text-left"
                      >
                        <span className="break-all font-mono font-semibold">{model.name}</span>
                        <span className="tabular-nums opacity-85">
                          {" "}
                          {model.size_gb != null
                            ? `· ${model.size_gb.toFixed(1)} GB · $0.00`
                            : "· $0.00"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : localRuntime?.reachable ? (
              <div
                data-testid="settings-ollama-guidance-banner"
                data-guidance-mode="no-models"
                role="status"
                aria-live="polite"
                className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-amber-900 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-200"
              >
                <div className="flex min-w-0 max-w-full flex-1 items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <p className="min-w-0 break-words text-xs font-medium leading-snug">
                    {ollamaGuidanceHint}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="settings-copy-ollama-cmd-btn"
                  onClick={() => void handleCopyOllamaCommand()}
                  title={`Copy command: ${ollamaRecoveryCommand}`}
                  className={
                    copiedOllamaCmd
                      ? "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-700 bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                      : "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--al-outline)] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                  }
                >
                  {copiedOllamaCmd ? (
                    <>
                      <Check className="size-3.5 shrink-0" aria-hidden />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5 shrink-0" aria-hidden />
                      <span>Copy Command</span>
                    </>
                  )}
                </button>
              </div>
            ) : localRuntime ? (
              <div className="min-w-0 space-y-2">
                <p
                  className="break-words text-xs leading-relaxed"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Local Ollama not detected on this host — start Ollama or choose a cloud preset
                  below.
                </p>
                <div
                  data-testid="settings-ollama-guidance-banner"
                  data-guidance-mode="offline"
                  role="status"
                  aria-live="polite"
                  className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-rose-900 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
                >
                  <div className="flex min-w-0 max-w-full flex-1 items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <p className="min-w-0 break-words text-xs font-medium leading-snug">
                      {ollamaGuidanceHint}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="settings-copy-ollama-cmd-btn"
                    onClick={() => void handleCopyOllamaCommand()}
                    title={`Copy command: ${ollamaRecoveryCommand}`}
                    className={
                      copiedOllamaCmd
                        ? "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-700 bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                        : "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--al-outline)] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                    }
                  >
                    {copiedOllamaCmd ? (
                      <>
                        <Check className="size-3.5 shrink-0" aria-hidden />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5 shrink-0" aria-hidden />
                        <span>Copy Command</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : canProbeLocalLlm && localRuntimeQuery.isPending ? (
              <p
                className="text-xs leading-relaxed"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Probing local Ollama runtime…
              </p>
            ) : (
              <p
                className="break-words text-xs leading-relaxed"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Local Ollama not detected on this host — start Ollama or choose a cloud preset
                below.
              </p>
            )}

            {/* Zero-Key $0.00 Local Proof & Quick-Copy Strip */}
            <div
              data-testid="settings-ollama-proof-strip"
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 dark:border-emerald-800 dark:bg-[#0d241b]"
            >
              <p
                className="min-w-[min(100%,14rem)] max-w-full flex-1 break-words text-xs leading-relaxed"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                <strong className="font-semibold text-foreground">
                  Zero-key $0.00 proof:
                </strong>{" "}
                91% evidence on 0700.HK (6/6 HK$ claims) · 89% on NVDA (7/7 claims, live SEC
                filings + 6 macro indicators)
              </p>
              <button
                type="button"
                data-testid="settings-copy-ollama-env-btn"
                onClick={() => void handleCopyLocalOllamaEnv()}
                title={`Copy zero-key .env snippet (${activeOllamaModel})`}
                className={cn(
                  "al-chip-btn max-w-full shrink-0 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  copiedOllamaEnv &&
                    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
                )}
                style={
                  copiedOllamaEnv
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                      }
                    : undefined
                }
              >
                {copiedOllamaEnv ? (
                  <span>✓ Copied .env</span>
                ) : (
                  <>
                    <Copy className="size-3.5 shrink-0" aria-hidden />
                    <span>Copy Local .env</span>
                  </>
                )}
              </button>
            </div>

            {/* Queue Latency & Concurrency Note */}
            <div
              className="flex min-w-0 flex-col gap-2.5 border-t pt-3 sm:flex-row sm:items-center sm:justify-between"
              style={{ borderColor: "var(--al-outline)" }}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <SlidersHorizontal
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                  Queue Latency &amp; Concurrency
                </div>
                <p
                  className="break-words text-xs"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {localRuntime
                    ? `${localRuntime.llm_max_concurrency} concurrent LLM ${localRuntime.llm_max_concurrency === 1 ? "slot" : "slots"} active.`
                    : "Shared server LLM concurrency slots active."}
                </p>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
                <Link
                  href="/observability"
                  className="al-chip-btn max-w-full whitespace-normal text-left no-underline"
                >
                  Inspect Queue Latency →
                </Link>
                <Link
                  href="/spend"
                  className="al-chip-btn max-w-full whitespace-normal text-left no-underline"
                >
                  Inspect Spend →
                </Link>
              </div>
            </div>
          </section>

          {/* Provider & Model Command Form */}
          <section className="min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-6">
            <div
              className="mb-4 rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                borderColor: "var(--al-outline)",
                color: "var(--al-on-surface-muted)",
              }}
            >
              Keys stay <strong>local in this browser</strong> only.
            </div>

            {/* One-Click Provider Quick Presets */}
            <div className="mb-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="al-eyebrow">Quick presets</div>
                <span
                  className="text-[11px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Est. 4-desk board (~29k tok)
                </span>
              </div>
              <div
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                role="group"
                aria-label="Provider quick presets"
              >
                {providerPresets.map((preset) => {
                  const isActive = preset.clearsAll
                    ? !hasCustomConfig(creds)
                    : creds.baseUrl.trim() === preset.baseUrl &&
                      creds.model.trim() === preset.model;
                  const presetCost = estimatePresetCost(preset);
                  const isActiveGoldBadge = isActive && presetCost.kind !== "local";
                  const badgeStyle =
                    presetCost.kind === "local"
                      ? isActive
                        ? { background: "#064e3b", color: "#d1fae5" }
                        : { background: "var(--al-green-bg)", color: "var(--al-green-fg)" }
                      : isActive
                        ? undefined
                        : presetCost.kind === "managed"
                          ? { background: "var(--al-gold-container)", color: "var(--al-gold)" }
                          : { background: "var(--al-gray-bg)", color: "var(--al-on-surface)" };
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`settings-preset-${preset.id}`}
                      {...presetMagneticProps}
                      onClick={() => applyPreset(preset)}
                      data-active={isActive ? "true" : undefined}
                      aria-pressed={isActive}
                      className="al-chip-btn al-magnetic-card flex w-full min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl px-3 py-2 text-left"
                    >
                      <span className="min-w-0 break-words font-semibold">{preset.label}</span>
                      <span
                        data-testid={`settings-preset-badge-${preset.id}`}
                        className={
                          isActiveGoldBadge
                            ? "shrink-0 rounded-full border border-[#5f4300] bg-[#7c5a00] px-2 py-0.5 text-[11px] font-bold text-[#fffbeb] tabular-nums dark:border-[#9e7715] dark:bg-[#2a2008] dark:text-[#fde68a]"
                            : "shrink-0 rounded-full border border-transparent px-2 py-0.5 text-[11px] font-bold tabular-nums"
                        }
                        style={badgeStyle}
                      >
                        {presetCost.badgeLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
              {showPresetActivationHint && pendingKeyPreset ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2 text-xs text-[var(--al-on-surface)] dark:bg-[#241d0c]"
                >
                  <KeyRound
                    className="mt-0.5 size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                  <span>
                    Add API key and Save for{" "}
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
                  className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--al-outline)] bg-slate-50 text-muted-foreground outline-none transition-colors hover:border-[var(--al-gold)] hover:bg-slate-100 hover:text-foreground focus:border-[var(--al-gold)] focus:ring-2 focus:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:hover:bg-[#1e293b]"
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
                OpenAI-compatible endpoint URL.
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
                Any model ID your provider supports.
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSave}
                className="al-gold-gradient inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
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
                  Saved locally.
                </span>
              ) : hasUnsavedChanges ? (
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--al-amber-bold)" }}
                >
                  Unsaved changes — click Save.
                </span>
              ) : null}
            </div>
          </section>
        </div>
      ) : (
        <div
          id="settings-tabpanel-workspace"
          data-testid="settings-tabpanel-workspace"
          data-active-tab="workspace"
          role="tabpanel"
          aria-labelledby="settings-tab-workspace"
          className="min-w-0 space-y-5"
        >
          {/* Routing Readiness & Cost Preview */}
          <section
            data-testid="settings-cost-estimator-card"
            aria-label="Routing Readiness & Cost Preview"
            {...estimatorMagneticProps}
            className={`al-magnetic-card min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5 ${
              liveCostEstimate.kind === "local"
                ? "border-emerald-300 dark:border-emerald-800"
                : "border-[var(--al-gold)]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Calculator
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                <span className="al-eyebrow">Routing Readiness &amp; Cost Preview</span>
              </div>
              <button
                type="button"
                onClick={handleVerifyConfiguration}
                className="al-chip-btn shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-foreground"
              >
                <ShieldCheck
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden
                />
                Verify Configuration
              </button>
            </div>

            <div
              className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
              style={{
                borderColor: "var(--al-outline)",
                background: "var(--al-surface-card)",
              }}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-xs font-semibold text-foreground">
                    Est. 4-desk board (~29k tok)
                  </span>
                  <span
                    className="font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    24k in + 4.8k out
                  </span>
                </div>
                <p
                  className="mt-0.5 break-words text-[11px] leading-relaxed"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {liveCostEstimate.detail}
                </p>
              </div>
              <div className="shrink-0" data-testid="live-board-cost-estimate">
                {liveCostEstimate.costUsd !== null ? (
                  <Pill
                    variant={liveCostEstimate.kind === "local" ? "green" : "gold"}
                    className="normal-case tabular-nums font-bold"
                  >
                    {liveCostEstimate.kind === "priced" ? "~" : ""}
                    <AnimatedNumber
                      value={liveCostEstimate.costUsd}
                      format={formatBoardEstimateUsd}
                      testId="live-board-cost-odometer"
                    />
                    {liveCostEstimate.kind === "local" ? " · Local" : " / board"}
                  </Pill>
                ) : (
                  <Pill
                    variant={liveCostEstimate.kind === "managed" ? "green" : "amber"}
                    className="normal-case font-bold"
                  >
                    {liveCostEstimate.badgeLabel}
                  </Pill>
                )}
              </div>
            </div>

            <div
              data-testid="settings-monthly-pace-strip"
              className="mt-2.5 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--al-outline)] bg-white px-3 py-2.5 dark:bg-[#161e2e]"
            >
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  Est. monthly pace
                </span>
                <div
                  role="group"
                  aria-label="Monthly board run pace"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {MONTHLY_BOARDS_PACES.map((pace) => {
                    const isSelected = monthlyBoardsPace === pace;
                    return (
                      <button
                        key={pace}
                        type="button"
                        data-testid={`settings-pace-${pace}`}
                        data-active={isSelected ? "true" : "false"}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectMonthlyPace(pace)}
                        className={
                          isSelected
                            ? "inline-flex cursor-pointer items-center rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "inline-flex cursor-pointer items-center rounded-lg border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600 tabular-nums transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:text-white"
                        }
                      >
                        {pace}/mo
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                data-testid="settings-monthly-cost-readout"
                className="flex min-w-0 max-w-full flex-col items-start gap-1 sm:items-end"
              >
                {liveCostEstimate.kind === "local" ? (
                  <>
                    <Pill variant="green" className="normal-case tabular-nums font-bold">
                      $0.00 / mo · Local
                    </Pill>
                    <span className="text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                      {monthlyBoardsPace} boards/mo · zero cloud API spend
                    </span>
                  </>
                ) : liveCostEstimate.kind === "priced" && liveCostEstimate.costUsd !== null ? (
                  <>
                    <Pill variant="gold" className="normal-case tabular-nums font-bold">
                      ~
                      <AnimatedNumber
                        value={liveCostEstimate.costUsd * monthlyBoardsPace}
                        format={formatMonthlyEstimateUsd}
                        testId="settings-monthly-cost-odometer"
                      />
                      {" / mo"}
                    </Pill>
                    <span className="text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                      {monthlyBoardsPace} boards/mo · est. cloud API spend
                    </span>
                  </>
                ) : liveCostEstimate.kind === "managed" ? (
                  <>
                    <Pill variant="green" className="normal-case tabular-nums font-bold">
                      Server quota · {monthlyBoardsPace} boards/mo
                    </Pill>
                    <span className="text-[11px] text-slate-600 dark:text-slate-300">
                      Managed platform routing
                    </span>
                  </>
                ) : (
                  <>
                    <Pill variant="amber" className="normal-case tabular-nums font-bold">
                      Custom pricing · {monthlyBoardsPace} boards/mo
                    </Pill>
                    <span className="text-[11px] text-slate-600 dark:text-slate-300">
                      Billed at your provider&apos;s rate
                    </span>
                  </>
                )}
              </div>
            </div>

            {readiness ? (
              <div
                role="region"
                aria-label="Configuration verification results"
                aria-live="polite"
                className={`mt-3 rounded-xl border px-3 py-2.5 ${
                  readiness.allPassed
                    ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]"
                    : "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-[#241d0c]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Pill
                    variant={readiness.allPassed ? "green" : "amber"}
                    className="normal-case font-bold"
                  >
                    {readiness.allPassed ? (
                      <CheckCircle2 className="size-3 shrink-0" aria-hidden />
                    ) : (
                      <AlertTriangle className="size-3 shrink-0" aria-hidden />
                    )}
                    {readiness.allPassed ? "Ready to run" : "Action needed"}
                  </Pill>
                  <span
                    className="text-[11px]"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Local check · zero secrets sent.
                  </span>
                </div>

                <ul className="mt-2.5 space-y-1.5 text-xs">
                  {readiness.checks.map((check) => (
                    <li key={check.id} className="flex items-start gap-2 min-w-0">
                      {check.ok ? (
                        <CheckCircle2
                          className="mt-0.5 size-3.5 shrink-0"
                          style={{ color: "var(--al-green-bold)" }}
                          aria-hidden
                        />
                      ) : (
                        <AlertTriangle
                          className="mt-0.5 size-3.5 shrink-0"
                          style={{ color: "var(--al-amber-bold)" }}
                          aria-hidden
                        />
                      )}
                      <div className="min-w-0 leading-relaxed">
                        <span className="font-semibold text-foreground">{check.label}:</span>{" "}
                        <span
                          className="break-words"
                          style={{
                            color: check.ok
                              ? "var(--al-on-surface-muted)"
                              : "var(--al-on-surface)",
                          }}
                        >
                          {check.message}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* Desk Experience, Theme, Audio Sound-Check & Active Workspace Preferences */}
          <section
            data-testid="settings-desk-experience-card"
            aria-label="Desk Experience and Active Workspace Preferences"
            className="min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex min-w-0 items-start gap-3">
              <div
                className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                aria-hidden
              >
                <Headphones className="size-4 shrink-0" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="al-eyebrow">Desk Experience &amp; Preferences</div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">
                  Theme, Audio &amp; Workspace Defaults
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Audio cues, workspace defaults, diagnostics, and reset.
                </p>
              </div>
            </div>

            {/* Compact Surface Theme Row */}
            <div
              data-testid="settings-theme-strip"
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 dark:bg-[#1e293b]"
            >
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Surface Theme
              </span>
              <div
                role="group"
                aria-label="Surface theme"
                className="flex min-w-0 flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  data-testid="settings-theme-light-btn"
                  aria-pressed={activeTheme === "light"}
                  onClick={() => handleSelectTheme("light")}
                  className={
                    activeTheme === "light"
                      ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white"
                  }
                >
                  <Sun className="size-3.5 shrink-0" aria-hidden />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  data-testid="settings-theme-dark-btn"
                  aria-pressed={activeTheme === "dark"}
                  onClick={() => handleSelectTheme("dark")}
                  className={
                    activeTheme === "dark"
                      ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-[var(--al-gold)] hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-300 dark:hover:text-white"
                  }
                >
                  <Moon className="size-3.5 shrink-0" aria-hidden />
                  <span>Dark</span>
                </button>
              </div>
            </div>

            {/* Desk Audio Control & 3-Cue Sound-Check Palette */}
            <div
              data-testid="settings-audio-palette"
              className="min-w-0 space-y-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#1e293b] sm:p-4"
            >
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 sm:text-sm">
                    Opt-In Desk Audio Cues
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Local Web Audio · muted by default.
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="settings-audio-toggle-btn"
                  aria-pressed={audioEnabled}
                  onClick={handleToggleDeskAudio}
                  className={
                    audioEnabled
                      ? "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-slate-500"
                  }
                >
                  {audioEnabled ? (
                    <Volume2 className="size-3.5 shrink-0" aria-hidden />
                  ) : (
                    <VolumeX className="size-3.5 shrink-0" aria-hidden />
                  )}
                  <span>{audioEnabled ? "Desk Audio: ON" : "Desk Audio: Muted"}</span>
                </button>
              </div>

              <div
                role="group"
                aria-label="Desk audio cue sound check"
                className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3"
              >
                {DESK_AUDIO_CUES.map((cue) => {
                  const isPlaying = activeCueMeta?.id === cue.id;
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      data-testid={cue.testId}
                      data-active={isPlaying ? "true" : "false"}
                      aria-pressed={isPlaying}
                      title={
                        audioEnabled
                          ? cue.label
                          : "Enable Desk Audio above to audition tactile cues"
                      }
                      onClick={() => handleAuditionCue(cue.id)}
                      className={
                        isPlaying
                          ? "flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-2 text-left text-xs font-semibold text-[#7c5a00] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : audioEnabled
                            ? "flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-[var(--al-outline)] bg-white px-3 py-2 text-left text-xs font-semibold text-slate-800 transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-100 dark:hover:border-[var(--al-gold)]"
                            : "flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl border border-[var(--al-outline)] bg-white px-3 py-2 text-left text-xs font-semibold text-slate-500 transition-colors hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-slate-400 dark:hover:border-slate-500"
                      }
                    >
                      <Play className="size-3 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words leading-snug">{cue.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeCueMeta ? (
                <div role="status" aria-live="polite" className="flex min-w-0 items-center">
                  <span
                    data-testid="settings-audio-playing-badge"
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  >
                    <Volume2 className="size-3 shrink-0" aria-hidden />
                    <span>{activeCueMeta.playingLabel}</span>
                  </span>
                </div>
              ) : visibleMutedAuditionHint ? (
                <p
                  role="status"
                  aria-live="polite"
                  data-testid="settings-audio-muted-hint"
                  className="rounded-lg border border-[var(--al-outline)] bg-white px-3 py-1.5 text-xs text-slate-700 dark:bg-[#161e2e] dark:text-slate-200"
                >
                  Enable Desk Audio above to audition tactile cues
                </p>
              ) : null}
            </div>

            {/* Live Active Desk Defaults Strip */}
            <div data-testid="settings-workspace-defaults" className="min-w-0 space-y-3">
              <div className="al-eyebrow">Active Desk Defaults</div>

              <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div
                  data-testid="settings-default-market-tile"
                  className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#1e293b]"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <Globe className="size-3.5 shrink-0 text-[var(--al-gold)]" aria-hidden />
                    <span className="truncate">Active Desk Market</span>
                  </div>
                  <div className="mt-1 break-words text-sm font-bold text-slate-900 dark:text-slate-100">
                    {activeMarketLabel}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {market === "hk" ? "HKD · HKEX" : "USD · US Cash"}
                  </div>
                </div>

                <div
                  data-testid="settings-default-broker-tile"
                  className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#1e293b]"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <Briefcase className="size-3.5 shrink-0 text-[var(--al-gold)]" aria-hidden />
                    <span className="truncate">Preferred Broker &amp; Fee Engine</span>
                  </div>
                  <div className="mt-1 break-words text-sm font-bold text-slate-900 dark:text-slate-100">
                    {riskProfile.preferredBroker}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {riskProfile.customized ? "Personal rule synced" : "Default fee schedule"}
                  </div>
                </div>

                <div
                  data-testid="settings-default-risk-tile"
                  className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#1e293b]"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <SlidersHorizontal
                      className="size-3.5 shrink-0 text-[var(--al-gold)]"
                      aria-hidden
                    />
                    <span className="truncate">Risk Budget &amp; Single-Name Cap</span>
                  </div>
                  <div className="mt-1 break-words text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {riskProfile.defaultRiskPct}% risk · {riskProfile.maxSingleNameCapPct}% cap
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                    {activeAccountBaseLabel}
                  </div>
                </div>
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-2.5 pt-0.5">
                <Link
                  href="/profile#risk-defaults"
                  data-testid="settings-link-risk-defaults"
                  className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 no-underline transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                >
                  Tune Risk &amp; Broker Rules →
                </Link>
                <Link
                  href="/profile#workspace-backup"
                  data-testid="settings-link-workspace-backup"
                  className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 no-underline transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                >
                  9-Store Workspace Backup →
                </Link>
              </div>
            </div>

            {/* Footer Utility Strip: Desk Diagnostics Copy & Safe UI/Audio Reset */}
            <div
              data-testid="settings-desk-utilities-strip"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5 border-t border-[var(--al-outline)] pt-3.5"
            >
              <button
                type="button"
                data-testid="settings-copy-diagnostics-btn"
                onClick={() => void handleCopyDiagnostics()}
                className={
                  copiedDiagnostics
                    ? "inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                    : "inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                }
              >
                {copiedDiagnostics ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden />
                    <span>Copied diagnostics</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 shrink-0" aria-hidden />
                    <span>Copy Desk Diagnostics (.md)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="settings-reset-ui-btn"
                onClick={handleResetUiAndAudioDefaults}
                className="inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
              >
                <RotateCcw className="size-3.5 shrink-0" aria-hidden />
                <span>Reset UI &amp; Audio Defaults</span>
              </button>

              {resetUiNotice ? (
                <span
                  data-testid="settings-reset-ui-notice"
                  role="status"
                  aria-live="polite"
                  className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-xs font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  <Check className="size-3.5 shrink-0" aria-hidden />
                  <span>UI &amp; audio reset · data untouched</span>
                </span>
              ) : null}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
