import type {
  AccuracyStats,
  AgentCreateRequest,
  AgentSummary,
  ChiefVerdict,
  ChiefVerdictAccuracy,
  PaginatedResponse,
  PipelineHealthResponse,
  PipelineRun,
  PipelineTrustSummary,
  Prediction,
  ReportDetail,
  ReportSummary,
  RetryFailedRunsRequest,
  RetryFailedRunsResponse,
  RunFanoutRequest,
  RunFanoutResponse,
  RunRequest,
  RunSectorFanoutRequest,
  RunSectorSynthesisRequest,
  RunStartResponse,
  RunSummary,
  RunSynthesisResponse,
  Sector,
  Signal,
  SignalCard,
  SignalChatRequest,
  SignalChatResponse,
  UserDetail,
  UserUpdateRequest,
  WatchlistAddRequest,
  WatchlistItem,
} from "@/types/api";

import { readLlmCreds, withLlmCreds } from "@/lib/llm-creds";
import { emitRunProgressFailed, emitRunProgressStart } from "@/lib/run-dock-events";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const V1 = `${BASE}/api/v1`;

/** Cached company mark. The server stores the file so the list does not fetch it again. */
export function logoUrl(ticker: string): string {
  return `${V1}/logos/${encodeURIComponent(ticker)}`;
}

/** Default per-request timeout. Long enough for normal reads, short enough to fail fast. */
const DEFAULT_TIMEOUT_MS = 45_000;

/** A typed API error so callers can branch on HTTP status or detect network/timeout (status 0). */
export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  constructor(status: number, detail: string, message?: string) {
    super(message ?? detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

/** Turn a raw HTTP failure into a calm, human sentence (no stack traces in the UI). */
function friendlyHttpMessage(status: number, body: string): string {
  const trimmed = body.trim();
  if (status === 401 || status === 403) {
    return "You're not signed in, or this action isn't permitted.";
  }
  if (status === 404) {
    return "We couldn't find that — it may have been removed or never existed.";
  }
  if (status === 429) {
    return "The analysis service is rate-limited right now. Give it a moment and try again.";
  }
  if (status >= 500) {
    return "The server hit a problem completing this request. Please try again shortly.";
  }
  // 4xx with a useful body (e.g. validation detail) — surface it, but keep it short.
  return trimmed.length > 0 && trimmed.length < 240 ? trimmed : `Request failed (${status}).`;
}

type ApiInit = RequestInit & { timeoutMs?: number };

async function apiFetch<T>(path: string, init?: ApiInit): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...rest } = init ?? {};
  const controller = new AbortController();
  // Honour an upstream abort signal (e.g. React Query cancellation) alongside our timeout.
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", () => controller.abort(), { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${V1}${path}`, {
      ...rest,
      // Send the session cookie on every request (cross-origin :3000 → :8000).
      credentials: "include",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", ...(rest.headers ?? {}) },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new ApiError(res.status, friendlyHttpMessage(res.status, text));
    }
    // 204 No Content (e.g. DELETE) — nothing to parse.
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(0, "This took too long and was stopped. The server may be busy — try again.");
    }
    throw new ApiError(
      0,
      "Couldn't reach the analysis server. Check your connection (or that the backend is running) and try again."
    );
  } finally {
    clearTimeout(timer);
  }
}

// ── Signals ──────────────────────────────────────────────────────────────────

export interface ListSignalsParams {
  ticker?: string;
  signal?: Signal;
  signal_type?: string;
  agent_id?: number;
  market?: string;
  page?: number;
  page_size?: number;
}

export function fetchSignals(
  params: ListSignalsParams = {}
): Promise<PaginatedResponse<SignalCard>> {
  const qs = new URLSearchParams();
  if (params.ticker) qs.set("ticker", params.ticker);
  if (params.signal) qs.set("signal", params.signal);
  if (params.signal_type) qs.set("signal_type", params.signal_type);
  if (params.agent_id != null) qs.set("agent_id", String(params.agent_id));
  if (params.market) qs.set("market", params.market);
  if (params.page != null) qs.set("page", String(params.page));
  if (params.page_size != null) qs.set("page_size", String(params.page_size));
  const q = qs.toString();
  return apiFetch(`/signals/${q ? `?${q}` : ""}`);
}

export function fetchSignalCard(cardId: number): Promise<SignalCard> {
  return apiFetch(`/signals/${cardId}`);
}

export function fetchLatestSignal(ticker: string, agentId?: number): Promise<SignalCard> {
  const qs = agentId != null ? `?agent_id=${agentId}` : "";
  return apiFetch(`/signals/latest/${ticker}${qs}`);
}

export interface ChiefVerdictRiskOverlay {
  policy?: string;
  ticker?: string;
  market?: string;
  action: "BUY" | "SELL" | "HOLD" | "NO_EDGE" | string;
  conviction?: number;
  probability_up?: number | null;
  expected_move_pct?: number | null;
  horizon_days?: number;
  agreement?: string;
  deciding_reason?: string;
  summary?: string;
  dissent?: string;
  risk_assessment?: string;
  generated_at?: string;
  round_trip_cost_bps?: number | null;
  vix_level?: number | null;
  gating_passed: boolean;
  risk_gate_reason: string | null;
  overlay_metadata?: Record<string, unknown>;
}

export type ChiefVerdictWithOverlay = ChiefVerdict & {
  risk_overlay?: ChiefVerdictRiskOverlay | null;
};

export function fetchChiefVerdict(ticker: string): Promise<ChiefVerdictWithOverlay> {
  // The verdict is synthesised on demand by an LLM, so allow a generous window.
  return apiFetch(`/signals/verdict/${encodeURIComponent(ticker)}`, { timeoutMs: 120_000 });
}

export function fetchStoredChiefVerdict(
  ticker: string,
  verdictId?: number | null
): Promise<ChiefVerdict> {
  if (verdictId != null) {
    return apiFetch(`/signals/verdicts/stored/${verdictId}`);
  }
  return apiFetch(
    `/signals/verdicts/stored/latest/${encodeURIComponent(ticker.trim().toUpperCase())}`
  );
}

export function fetchChiefVerdictAccuracy(market?: string): Promise<ChiefVerdictAccuracy> {
  const qs = market ? `?market=${encodeURIComponent(market)}` : "";
  return apiFetch(`/signals/verdicts/accuracy${qs}`);
}

// ── Stage-2 Full Research Dossier & Audit Proof ──────────────────────────────

export interface DossierMetricItem {
  label: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "bull" | "bear" | "gold";
}

export interface DossierTable {
  title?: string;
  columns: string[];
  rows: string[][];
}

export interface DossierBulletItem {
  lead: string;
  detail: string;
  citation_ids?: number[];
  tone?: "neutral" | "bull" | "bear";
}

export interface DossierColumnCard {
  title: string;
  tone?: "neutral" | "bull" | "bear" | "gold";
  items: string[];
}

export interface DossierSection {
  id: string;
  title: string;
  summary: string;
  markdown: string;
  word_count: number;
  key_takeaway?: string;
  metrics?: DossierMetricItem[];
  tables?: DossierTable[];
  bullets?: DossierBulletItem[];
  columns?: DossierColumnCard[];
}

export interface DossierScenario {
  case: "Bull" | "Base" | "Bear";
  probability_pct: number;
  target_price: number | null;
  expected_return_pct: number | null;
  trigger: string;
  invalidation: string;
}

export interface DossierAuditClaim {
  claim: string;
  claimed_value: string;
  observed_value: string;
  delta: string;
  tolerance_rule: string;
  source: string;
  status: "VERIFIED" | "WARNING" | "UNVERIFIED";
}

export interface DossierEvidenceMathDimension {
  key: string;
  label: string;
  earned: number;
  max: number;
  note: string;
}

export interface DossierOutcomeReceipt {
  published_at: string;
  entry_price: number | null;
  exit_price: number | null;
  actual_change_pct: number | null;
  benchmark_ticker: string;
  benchmark_change_pct: number | null;
  excess_return_pct: number | null;
  correct: boolean | null;
  horizon_days: number;
  zero_lookahead_cutoff: string;
}

export interface DossierRawDataLocker {
  prices?: Array<Record<string, unknown>>;
  technicals?: Array<Record<string, unknown>>;
  filings?: Array<Record<string, unknown>>;
  news_macro?: Array<Record<string, unknown>>;
  specialist_cards?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface TickerDossier {
  id: number;
  ticker: string;
  consensus_signal: string;
  conviction: number;
  evidence_score_pct: number;
  executive_summary: string;
  full_markdown: string;
  sections: DossierSection[];
  scenarios: DossierScenario[];
  audit_claims: DossierAuditClaim[];
  evidence_math: DossierEvidenceMathDimension[];
  raw_data_locker: DossierRawDataLocker;
  outcome_receipt: DossierOutcomeReceipt | null;
  sources: SignalCard["sources"] extends infer S ? NonNullable<S> : never;
  source_card_ids: number[];
  model_used: string;
  generated_at: string;
}

export interface TickerDossierLookupResponse {
  exists: boolean;
  dossier: TickerDossier | null;
}

/** Build optional BYO LLM headers from browser-only localStorage credentials. */
export function buildLlmHeaders(): Record<string, string> {
  const creds = readLlmCreds();
  const headers: Record<string, string> = {};
  if (creds.apiKey) headers["X-LLM-API-Key"] = creds.apiKey;
  if (creds.baseUrl) headers["X-LLM-Base-URL"] = creds.baseUrl;
  if (creds.model) headers["X-LLM-Model"] = creds.model;
  return headers;
}

/**
 * Read-only lookup of the latest persisted Stage-2 dossier for a ticker.
 * The backend always returns HTTP 200 `{ exists, dossier }` so browsing tickers
 * prior to Stage-2 generation produces zero 404 console noise.
 */
export async function fetchTickerDossier(ticker: string): Promise<TickerDossier | null> {
  const symbol = ticker.trim().toUpperCase();
  if (!symbol) return null;
  const res = await apiFetch<TickerDossierLookupResponse>(
    `/signals/dossier/${encodeURIComponent(symbol)}`
  );
  return res?.exists && res.dossier ? res.dossier : null;
}

/** Trigger Stage-2 synthesis & persistence of a full institutional dossier + audit ledger. */
export function generateTickerDossier(ticker: string): Promise<TickerDossier> {
  const symbol = ticker.trim().toUpperCase();
  return apiFetch<TickerDossier>(`/signals/dossier/${encodeURIComponent(symbol)}`, {
    method: "POST",
    headers: buildLlmHeaders(),
    timeoutMs: 120_000,
  });
}

// ── Watchlist ("My Favourites") ───────────────────────────────────────────────

export function fetchWatchlist(): Promise<WatchlistItem[]> {
  return apiFetch("/watchlist");
}

export function addToWatchlist(body: WatchlistAddRequest): Promise<WatchlistItem> {
  return apiFetch("/watchlist", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function removeFromWatchlist(ticker: string): Promise<void> {
  const res = await fetch(`${V1}/watchlist/${encodeURIComponent(ticker)}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`${res.status} ${text}`);
  }
}

export function fetchAccuracyStats(market?: string): Promise<AccuracyStats> {
  const normalized =
    typeof market === "string" ? market.trim().toLowerCase() : "";
  const qs =
    normalized && normalized !== "all"
      ? `?market=${encodeURIComponent(normalized)}`
      : "";
  return apiFetch(`/signals/accuracy${qs}`);
}

export function fetchSignalPredictions(cardId: number): Promise<Prediction[]> {
  return apiFetch(`/signals/${cardId}/predictions`);
}

export function askSignalEvidence(
  cardId: number,
  body: SignalChatRequest
): Promise<SignalChatResponse> {
  return apiFetch(`/signals/${cardId}/chat`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ── Reports ───────────────────────────────────────────────────────────────────

export interface ListReportsParams {
  sector_id?: string;
  market?: string;
  page?: number;
  page_size?: number;
}

export function fetchReports(
  params: ListReportsParams = {}
): Promise<PaginatedResponse<ReportSummary>> {
  const qs = new URLSearchParams();
  if (params.sector_id) qs.set("sector_id", params.sector_id);
  if (params.market) qs.set("market", params.market);
  if (params.page != null) qs.set("page", String(params.page));
  if (params.page_size != null) qs.set("page_size", String(params.page_size));
  const q = qs.toString();
  return apiFetch(`/reports/${q ? `?${q}` : ""}`);
}

export function fetchReport(reportId: number): Promise<ReportDetail> {
  return apiFetch(`/reports/${reportId}`);
}

export function fetchReportPredictions(
  reportId: number
): Promise<Prediction[]> {
  return apiFetch(`/reports/${reportId}/predictions`);
}

// ── Pipeline ─────────────────────────────────────────────────────────────────

export interface ListRunsParams {
  ticker?: string;
  status?: string;
  page?: number;
  page_size?: number;
}

export function triggerRun(body: RunRequest): Promise<RunStartResponse> {
  const token = emitRunProgressStart({
    tickers: body.ticker ? [body.ticker] : [],
    analystCount: 1,
  });
  return apiFetch<RunStartResponse>("/pipeline/runs", {
    method: "POST",
    body: JSON.stringify(withLlmCreds(body)),
  }).catch((err) => {
    emitRunProgressFailed(token);
    throw err;
  });
}

export function triggerBoardRun(body: RunFanoutRequest): Promise<RunFanoutResponse> {
  const token = emitRunProgressStart({
    tickers: body.ticker ? [body.ticker] : [],
    analystCount: body.agent_ids?.length || 4,
  });
  return apiFetch<RunFanoutResponse>("/pipeline/runs/fanout", {
    method: "POST",
    body: JSON.stringify(withLlmCreds(body)),
  }).catch((err) => {
    emitRunProgressFailed(token);
    throw err;
  });
}

export function triggerSectorBoardRun(body: RunSectorFanoutRequest): Promise<RunFanoutResponse[]> {
  const token = emitRunProgressStart({
    tickers: body.sector_id ? [body.sector_id] : [],
    analystCount: body.agent_ids?.length || 4,
  });
  return apiFetch<RunFanoutResponse[]>("/pipeline/runs/sector-fanout", {
    method: "POST",
    body: JSON.stringify(withLlmCreds(body)),
  }).catch((err) => {
    emitRunProgressFailed(token);
    throw err;
  });
}

export function triggerSectorSynthesis(
  body: RunSectorSynthesisRequest
): Promise<RunSynthesisResponse> {
  const token = emitRunProgressStart({
    tickers: body.sector_id ? [body.sector_id] : [],
    analystCount: 1,
  });
  return apiFetch<RunSynthesisResponse>("/pipeline/runs/sector-synthesis", {
    method: "POST",
    body: JSON.stringify(withLlmCreds(body)),
  }).catch((err) => {
    emitRunProgressFailed(token);
    throw err;
  });
}

// ── Agents ──────────────────────────────────────────────────────────────────

export function fetchAgents(): Promise<AgentSummary[]> {
  return apiFetch("/agents");
}

export function createAgentSkill(body: AgentCreateRequest): Promise<AgentSummary> {
  return apiFetch("/agents", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function deleteAgent(agentId: number): Promise<void> {
  return apiFetch(`/agents/${agentId}`, { method: "DELETE" });
}

export function fetchRuns(
  params: ListRunsParams = {}
): Promise<PaginatedResponse<RunSummary>> {
  const qs = new URLSearchParams();
  if (params.ticker) qs.set("ticker", params.ticker);
  if (params.status) qs.set("status", params.status);
  if (params.page != null) qs.set("page", String(params.page));
  if (params.page_size != null) qs.set("page_size", String(params.page_size));
  const q = qs.toString();
  return apiFetch(`/pipeline/runs${q ? `?${q}` : ""}`);
}

export function fetchRun(runId: string): Promise<PipelineRun> {
  return apiFetch(`/pipeline/runs/${runId}`);
}

export function fetchPipelineTrust(
  market?: string | null
): Promise<PipelineTrustSummary> {
  const normalized = market?.trim().toLowerCase();
  const qs = normalized ? `?market=${encodeURIComponent(normalized)}` : "";
  return apiFetch<PipelineTrustSummary>(`/pipeline/trust${qs}`);
}

export function fetchPipelineHealth(
  force = false
): Promise<PipelineHealthResponse> {
  return apiFetch<PipelineHealthResponse>(
    `/pipeline/health?force=${force ? "true" : "false"}`
  );
}

export function retryFailedPipelineRuns(
  body: RetryFailedRunsRequest = {}
): Promise<RetryFailedRunsResponse> {
  return apiFetch<RetryFailedRunsResponse>("/pipeline/runs/retry-failed", {
    method: "POST",
    body: JSON.stringify(withLlmCreds(body)),
  });
}

/** Returns the full SSE URL for use with EventSource (not a fetch call). */
export function sseStreamUrl(runId: string): string {
  return `${V1}/pipeline/runs/${runId}/stream`;
}

// ── User Profile ──────────────────────────────────────────────────────────────

export function fetchMe(): Promise<UserDetail> {
  return apiFetch("/users/me");
}

export function updateMe(body: UserUpdateRequest): Promise<UserDetail> {
  return apiFetch("/users/me", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export interface AuthConfig {
  google_configured: boolean;
  dev_login_available: boolean;
}

/** Whether Google sign-in is wired up on the server (drives the login page UI). */
export function fetchAuthConfig(): Promise<AuthConfig> {
  return apiFetch("/auth/config");
}

/** Full-page URL that begins the Google sign-in redirect (navigate, don't fetch). */
export function googleLoginUrl(): string {
  return `${V1}/auth/login`;
}

/** Development-only: clears the signed-out marker and returns to the app. */
export function devLoginUrl(): string {
  return `${V1}/auth/dev-login`;
}

/** Revoke the current session server-side and clear the cookie. */
export function logout(): Promise<{ ok: boolean }> {
  return apiFetch("/auth/logout", { method: "POST" });
}

/** Result of the public email-only signup (request access) endpoint. */
export interface SignupResult {
  ok: boolean;
  status: "invited" | "waitlist";
  message: string;
}

/**
 * Public: submit an email to request access (the Create Account page).
 * Adds the email to the waitlist for an admin to approve. Does NOT create a
 * session — the user must sign in after approval.
 */
export function requestSignup(body: {
  email: string;
  name?: string | null;
}): Promise<SignupResult> {
  return apiFetch("/auth/signup", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ── Sectors ──────────────────────────────────────────────────────────────────

export function fetchSectors(): Promise<Sector[]> {
  return apiFetch("/sectors");
}

// ── Markets (US / HK) ─────────────────────────────────────────────────────────

export interface MarketBenchmark {
  ticker: string;
  name: string;
}

export interface MarketInfo {
  id: "us" | "hk";
  name: string;
  short_name: string;
  currency: string;
  benchmarks: MarketBenchmark[];
  quick_picks: string[];
}

export interface SectorMover {
  ticker: string;
  price: number | null;
  change_1w_pct: number | null;
  market_cap: number | null;
}

export interface SectorRead {
  id: string;
  name: string;
  instrument: {
    ticker: string;
    name: string;
    price: number | null;
    change_1w_pct: number | null;
    change_1m_pct: number | null;
  };
  cap_weighted_change_1w_pct: number | null;
  breadth: { advancers: number; decliners: number; total: number };
  constituent_count: number;
  top_movers: SectorMover[];
  bottom_movers: SectorMover[];
}

export interface MarketSectorsResponse {
  market: { id: string; name: string; currency: string };
  sectors: SectorRead[];
}

export function fetchMarkets(): Promise<MarketInfo[]> {
  return apiFetch("/markets");
}

export function fetchMarketSectors(market: string): Promise<MarketSectorsResponse> {
  return apiFetch(`/markets/sectors?market=${encodeURIComponent(market)}`);
}

export interface MarketSectorCatalogItem {
  id: string;
  name: string;
  instrument: string;
  instrument_name: string;
  constituents: string[];
}

export interface MarketSectorCatalogResponse {
  market: { id: string; name: string; currency: string };
  sectors: MarketSectorCatalogItem[];
}

/** Fast, price-free sector list for a market — drives the Stocks sector picker. */
export function fetchMarketSectorCatalog(market: string): Promise<MarketSectorCatalogResponse> {
  return apiFetch(`/markets/sector-catalog?market=${encodeURIComponent(market)}`);
}

export interface QuoteRow {
  ticker: string;
  sectors: string[];
  price: number | null;
  change_1d_pct: number | null;
  change_1w_pct: number | null;
  volume: number | null;
  error: string | null;
}

export interface MarketQuotesResponse {
  market: { id: string; name: string; currency: string };
  scanned_at: number;
  count: number;
  rows: QuoteRow[];
}

/** Compact prices for every tracked ticker in a market. No LLM. */
export function fetchMarketQuotes(
  market: string,
  opts: { refresh?: boolean } = {},
): Promise<MarketQuotesResponse> {
  const qs = new URLSearchParams({ market });
  if (opts.refresh) qs.set("refresh", "true");
  return apiFetch(`/markets/quotes?${qs.toString()}`, { timeoutMs: 90_000 });
}


export interface SupplyChainSummary {
  id: string;
  name: string;
  description?: string;
  market?: string;
}

export interface SupplyChainCompany {
  ticker: string;
  name: string;
  layer?: string | null;
  products: string[];
  supplies_to: string[];
  receives_from: string[];
  revenue_segments: Record<string, { pct: number; description?: string }>;
  cost_inputs: Record<string, { pct: number; source?: string }>;
}

export interface SupplyChainFlow {
  from: string;
  to: string;
  label?: string;
  value: number;
}

export interface SupplyChainData {
  id: string;
  name: string;
  description: string;
  chain_layers: Array<{ name: string; color?: string }>;
  companies: SupplyChainCompany[];
  key_flows: SupplyChainFlow[];
}

export function fetchSupplyChainSectors(market?: string): Promise<SupplyChainSummary[]> {
  return apiFetch(`/supply-chain${market ? `?market=${encodeURIComponent(market)}` : ""}`);
}

export function fetchSupplyChain(sectorId: string): Promise<SupplyChainData> {
  return apiFetch(`/supply-chain/${sectorId}`);
}

// ── System health ────────────────────────────────────────────────────────────

export interface SystemHealth {
  llm_provider: string;
  llm_model: string;
  llm_ready?: boolean;
  llm_latency_ms?: number;
  llm_hint?: string;
  deepseek_disabled?: boolean;
  llm_max_concurrency?: number;
  recovery_steps?: string[];
  langgraph_ok: boolean;
  chromadb_docs: number;
  fred_key_set: boolean;
  sec_edgar_configured: boolean;
}

export function fetchSystemHealth(): Promise<SystemHealth> {
  return apiFetch("/system/health");
}

export interface VectorDbCollection {
  name: string;
  count: number;
}

export interface VectorDbStats {
  total_docs: number;
  news_articles: number;
  collections: VectorDbCollection[];
}

export function fetchVectorDbStats(): Promise<VectorDbStats> {
  return apiFetch("/system/vectordb");
}

export interface ModelOption {
  id: string;
  label: string;
  provider: string;
}

export interface ModelCatalog {
  provider: string;
  default: string;
  options: ModelOption[];
}

export function fetchModelCatalog(): Promise<ModelCatalog> {
  return apiFetch("/system/models");
}

export interface LocalOllamaModel {
  name: string;
  size_gb: number | null;
  family: string | null;
}

export interface LocalLlmRuntimeSnapshot {
  reachable: boolean;
  base_url: string;
  server_provider: string;
  server_model: string;
  llm_max_concurrency: number;
  deepseek_disabled: boolean;
  models: LocalOllamaModel[];
  recommended_model?: string | null;
  ollama_hint?: string;
}

export function fetchLocalLlmRuntime(): Promise<LocalLlmRuntimeSnapshot> {
  return apiFetch<LocalLlmRuntimeSnapshot>("/llm/local-models");
}

// ── Admin (operator console) ──────────────────────────────────────────────────

export interface AllowlistEntry {
  email: string;
  role: string;
  note: string | null;
  invited_by: string | null;
  created_at: string | null;
}

export interface AccessRequest {
  email: string;
  name: string | null;
  status: string;
  requested_at: string | null;
  decided_at: string | null;
  decided_by: string | null;
}

export function fetchAllowlist(): Promise<AllowlistEntry[]> {
  return apiFetch("/admin/allowlist");
}

export function addAllowlist(body: {
  email: string;
  role?: "user" | "admin";
  note?: string | null;
}): Promise<AllowlistEntry> {
  return apiFetch("/admin/allowlist", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function removeAllowlist(email: string): Promise<void> {
  return apiFetch(`/admin/allowlist/${encodeURIComponent(email)}`, {
    method: "DELETE",
  });
}

export function fetchAccessRequests(status?: string): Promise<AccessRequest[]> {
  return apiFetch(
    `/admin/access-requests${status ? `?status=${encodeURIComponent(status)}` : ""}`
  );
}

export function approveAccessRequest(email: string): Promise<AllowlistEntry> {
  return apiFetch(`/admin/access-requests/${encodeURIComponent(email)}/approve`, {
    method: "POST",
  });
}

export function denyAccessRequest(email: string): Promise<{ ok: boolean }> {
  return apiFetch(`/admin/access-requests/${encodeURIComponent(email)}/deny`, {
    method: "POST",
  });
}

export function fetchUsers(): Promise<UserDetail[]> {
  return apiFetch("/admin/users");
}

export function setUserRole(
  email: string,
  role: "user" | "admin"
): Promise<UserDetail> {
  return apiFetch(`/admin/users/${encodeURIComponent(email)}/role`, {
    method: "POST",
    body: JSON.stringify({ role }),
  });
}

export function suspendUser(email: string): Promise<UserDetail> {
  return apiFetch(`/admin/users/${encodeURIComponent(email)}/suspend`, {
    method: "POST",
  });
}

export function reactivateUser(email: string): Promise<UserDetail> {
  return apiFetch(`/admin/users/${encodeURIComponent(email)}/reactivate`, {
    method: "POST",
  });
}

// ── Evaluations ──────────────────────────────────────────────────────────────

export function fetchAblation(): Promise<Record<string, unknown>> {
  return apiFetch("/evaluations/ablation");
}

export interface PerformanceBreakdown {
  key: string;
  n: number;
  correct: number;
  hit_rate: number | null;
}

export interface PerformanceCall {
  id: number;
  source: string;
  ticker: string;
  agent_name: string | null;
  direction: string | null;
  conviction: number | null;
  change_pct: number | null;
  excess_return_pct: number | null;
  correct: boolean | null;
  created_at: string | null;
  signal_card_id: number | null;
  verdict_id?: number | null;
  market: string;
}

export interface OutcomeBadge {
  status: "pending" | "hit" | "miss" | "unscored";
  return_pct: number | null;
  direction: string | null;
  source: string;
  signal_card_id: number | null;
}

export interface PerformanceReport {
  horizon_trading_days: number | null;
  meaningful_min: number;
  meaningful: boolean;
  counts: {
    calls: number;
    scored: number;
    pending: number;
    correct: number;
    directional_scored?: number;
    directional_correct?: number;
    neutral_scored?: number;
    neutral_correct?: number;
    abstained?: number;
  };
  hit_rate: number | null;
  directional_hit_rate?: number | null;
  directional_wilson_low?: number | null;
  directional_wilson_high?: number | null;
  directional_p_value?: number | null;
  neutral_hit_rate?: number | null;
  coverage_rate?: number | null;
  wilson_low: number | null;
  wilson_high: number | null;
  p_value_vs_coin: number | null;
  significant: boolean;
  avg_followed_return_pct: number | null;
  median_followed_return_pct: number | null;
  avg_excess_followed_pct: number | null;
  baselines: {
    coin_flip: number;
    always_up: number | null;
    momentum: number | null;
    benchmark_avg_pct: number | null;
  };
  brier_score: number | null;
  information_coefficient: number | null;
  calibration: { bucket: string; n: number; avg_predicted: number; actual_up_rate: number }[];
  by_agent: PerformanceBreakdown[];
  by_source: PerformanceBreakdown[];
  by_market: PerformanceBreakdown[];
  equity_curve: { date: string | null; equity: number }[];
  max_drawdown_pct: number;
  sharpe: number | null;
  turnover: number;
  cost_per_correct_usd: number | null;
  estimated_cost_usd: number | null;
  alerts: string[];
  latest: Record<string, OutcomeBadge>;
  calls: PerformanceCall[];
}

export function fetchPerformance(params: {
  market?: string;
  source?: string;
  agent?: string;
  date_from?: string;
  date_to?: string;
  horizon?: string;
} = {}): Promise<PerformanceReport> {
  const query = new URLSearchParams();
  if (params.market) query.set("market", params.market);
  if (params.source && params.source !== "all") query.set("source", params.source);
  if (params.agent) query.set("agent", params.agent);
  if (params.date_from) query.set("date_from", params.date_from);
  if (params.date_to) query.set("date_to", params.date_to);
  if (params.horizon && params.horizon !== "all") query.set("horizon", params.horizon);
  const suffix = query.toString() ? `?${query}` : "";
  return apiFetch(`/evaluations/performance${suffix}`);
}

export interface BacktestProofOverlay20d {
  hit_rate: number | null;
  net_excess_1x_pct: number | null;
  net_excess_2x_pct: number | null;
  lo_sharpe: number | null;
  ls_return_pct: number | null;
  ls_sharpe: number | null;
  loto_passes: boolean | null;
  blinding_verdict: string | null;
  blinding_unblinded_hit: number | null;
  blinding_blinded_hit: number | null;
}

export interface BacktestProofPreRegistered20d {
  n: number;
  hit_rate: number | null;
  net_excess_1x_pct: number | null;
  ls_return_pct: number | null;
  loto_passes: boolean | null;
}

export interface BacktestProofProspectiveLedger {
  ok: boolean;
  predictions_checked: number;
  settlements_checked: number;
  ledger_head_hash_short: string | null;
}

export interface BacktestProofResponse {
  available: boolean;
  source_file: string | null;
  model_id: string | null;
  universe_stocks: number;
  years_covered: number;
  total_evaluations: number;
  judgement_completion_pct: number | null;
  validator_real_hallucinations: number | null;
  overlay_20d: BacktestProofOverlay20d | null;
  pre_registered_20d: BacktestProofPreRegistered20d | null;
  short_5d_note: string;
  prospective_ledger: BacktestProofProspectiveLedger;
  caveats: string[];
}

export function fetchBacktestProof(): Promise<BacktestProofResponse> {
  return apiFetch("/performance/backtest-proof");
}

export function resolveOutcomes(): Promise<{
  predictions_resolved: number;
  verdicts_resolved: number;
  lessons_updated: boolean;
}> {
  return apiFetch("/evaluations/resolve", { method: "POST", timeoutMs: 120_000 });
}

export function fetchDetailedAccuracy(): Promise<Record<string, unknown>> {
  return apiFetch("/evaluations/accuracy-detailed");
}

export interface BatchPreflight {
  stocks: number;
  analysts: number;
  runs: number;
  eta_seconds: number;
  estimated_cost_usd: number | null;
  note: string;
  exempt_from_daily_quota: boolean;
  exempt_from_active_cap: boolean;
}

export interface BatchItemView {
  ticker: string;
  status: string;
  error?: string | null;
}

export interface PipelineBatchView {
  id: string;
  status: string;
  stock_count: number;
  running_count: number;
  done_count: number;
  failed_count: number;
  skipped_count: number;
  eta_seconds: number | null;
  spend_usd: number | null;
  preflight: BatchPreflight;
  digest: { ticker: string; horizon: string; from: string | null; to: string; kind: string }[];
  failures: { ticker: string; error: string }[];
  items: BatchItemView[];
}

export function previewBatch(body: {
  tickers: string[];
  agent_ids?: number[];
  cost_per_run?: number | null;
  skip_if_recent_hours?: number;
}): Promise<BatchPreflight> {
  return apiFetch("/pipeline/batches/preview", {
    method: "POST",
    body: JSON.stringify(withLlmCreds(body)),
  });
}

export function createBatch(body: {
  tickers: string[];
  agent_ids?: number[];
  skip_if_recent_hours?: number;
  cost_per_run?: number | null;
}): Promise<PipelineBatchView> {
  const token = emitRunProgressStart({
    tickers: body.tickers ?? [],
    analystCount: body.agent_ids?.length || 4,
  });
  return apiFetch<PipelineBatchView>("/pipeline/batches", {
    method: "POST",
    body: JSON.stringify(withLlmCreds(body)),
  }).catch((err) => {
    emitRunProgressFailed(token);
    throw err;
  });
}

export function fetchBatch(id: string): Promise<PipelineBatchView> {
  return apiFetch(`/pipeline/batches/${id}`);
}

export function cancelBatch(id: string): Promise<PipelineBatchView> {
  return apiFetch(`/pipeline/batches/${id}/cancel`, { method: "POST" });
}

export function retryBatch(id: string): Promise<PipelineBatchView> {
  const token = emitRunProgressStart({
    tickers: ["BATCH"],
    analystCount: 1,
  });
  return apiFetch<PipelineBatchView>(`/pipeline/batches/${id}/retry`, {
    method: "POST",
    body: JSON.stringify(withLlmCreds({})),
  }).catch((err) => {
    emitRunProgressFailed(token);
    throw err;
  });
}

export interface ObservabilitySummary {
  stages: {
    node_name: string;
    n: number;
    avg_seconds: number | null;
    avg_slot_wait_ms: number | null;
    prompt_tokens: number | null;
    completion_tokens: number | null;
    failures: number | null;
  }[];
  runs: number;
  refetch_count: number;
  refetch_rate: number | null;
  articles_per_card: number | null;
  avg_retrieval_hits: number | null;
  avg_same_ticker_share: number | null;
  accuracy: { horizon_days: number; direction: string | null; n: number; correct: number }[];
  empty: boolean;
  total_stage_runs?: number;
  total_stage_failures?: number;
  stage_reliability_pct?: number | null;
  top_failing_stage?: {
    node_name: string;
    failures: number;
    n: number;
    failure_rate_pct: number;
  } | null;
}

export function fetchObservability(): Promise<ObservabilitySummary> {
  return apiFetch("/observability/summary");
}

export async function downloadObservabilityCsv(path: string, filename: string): Promise<void> {
  const res = await fetch(`${V1}${path}`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error("The CSV could not be downloaded.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

// ── Live Earnings & Dividend Event-Risk Catalysts ────────────────────────────

export type CatalystEventRiskLevel =
  | "imminent"
  | "approaching"
  | "dividend_soon"
  | "clear";

export interface MarketCatalystItem {
  ticker: string;
  earnings_date: string | null;
  days_to_earnings: number | null;
  is_earnings_estimate: boolean;
  eps_estimate_avg: number | null;
  eps_estimate_low: number | null;
  eps_estimate_high: number | null;
  revenue_estimate_avg: number | null;
  ex_dividend_date: string | null;
  dividend_date: string | null;
  days_to_dividend: number | null;
  event_risk_level: CatalystEventRiskLevel;
}

export interface MarketCatalystsResponse {
  as_of: string;
  items: MarketCatalystItem[];
}

export function fetchMarketCatalysts(
  tickers: string[],
): Promise<MarketCatalystsResponse> {
  const cleaned = Array.from(
    new Set(
      tickers
        .map((t) => t.trim().toUpperCase())
        .filter((t) => t.length > 0),
    ),
  ).slice(0, 20);
  if (cleaned.length === 0) {
    return Promise.resolve({ as_of: new Date().toISOString(), items: [] });
  }
  const params = new URLSearchParams({ tickers: cleaned.join(",") });
  return apiFetch<MarketCatalystsResponse>(
    `/markets/catalysts?${params.toString()}`,
  );
}

// ── Live Cross-Market Overnight Macro Regime Tape ────────────────────────────

export type MarketRegimeLabel = "risk_on" | "neutral" | "cautious" | "risk_off";

export interface MarketRegimeIndex {
  symbol: string;
  label: string;
  market: "us" | "hk" | "vol";
  last: number | null;
  change_1d_pct: number | null;
  change_5d_pct: number | null;
}

export interface MarketRegimeResponse {
  as_of: string;
  regime: MarketRegimeLabel;
  regime_label: string;
  regime_note: string;
  vix_level: number | null;
  indices: MarketRegimeIndex[];
}

export function fetchMarketRegime(): Promise<MarketRegimeResponse> {
  return apiFetch<MarketRegimeResponse>("/markets/regime");
}

// ── Live USD/HKD FX Rate (Cross-Border Exposure Lens) ────────────────────────

export interface MarketFxResponse {
  pair: string;
  rate: number;
  inverse_rate: number;
  as_of: string;
  source: "yfinance" | "fallback" | string;
  cached: boolean;
}

export async function fetchMarketFx(): Promise<MarketFxResponse> {
  return apiFetch<MarketFxResponse>("/markets/fx");
}
