/**
 * Token usage + cost estimation for a pipeline run.
 *
 * The backend records the input (prompt) and output (completion) tokens a run
 * consumed, plus the model that did the bulk of the analysis. We turn that into
 * a rough dollar estimate so users can see what a run costs.
 *
 * Prices are published per-1M-token rates (USD) and change over time, so every
 * figure here is an ESTIMATE. Self-hosted local models resolve to $0.00;
 * unknown models return null cost and the UI shows tokens only.
 */

export interface ModelPrice {
  /** USD per 1M input (prompt) tokens. */
  inputPerM: number;
  /** USD per 1M output (completion) tokens. */
  outputPerM: number;
}

const ZERO_COST_PRICE: ModelPrice = { inputPerM: 0, outputPerM: 0 };

/**
 * Matches generic Ollama `<family>:<quant/size>` local model tags (e.g.
 * `qwen3.5:9b`, `llama3.2:8b`, `gemma3:12b`, `deepseek-r1:14b`, `yi:34b-q4_k_m`).
 * Excludes slash-prefixed cloud aggregator ids such as `google/gemini-2.5-flash`.
 */
const OLLAMA_TAG_PATTERN =
  /^[a-z0-9._-]+:(?:[0-9]+(?:\.[0-9]+)?b|latest|fp16|q[0-9][a-z0-9_]*|instruct|chat|mini|small|medium|large)(?:[-a-z0-9._]*)?$/i;

/**
 * Substring-keyed price table. The first key that appears in the (lower-cased)
 * model id wins, so order from most specific to least specific. Rates are
 * approximate public list prices as of 2026 and are clearly labelled as
 * estimates in the UI.
 */
const MODEL_PRICES: Array<[match: string, price: ModelPrice]> = [
  // Self-hosted / local — no marginal API cost.
  ["ollama", ZERO_COST_PRICE],
  ["llama3.1", ZERO_COST_PRICE],
  ["llama3.2", ZERO_COST_PRICE],
  ["llama3.3", ZERO_COST_PRICE],
  ["llama3:", ZERO_COST_PRICE],
  ["qwen3.5", ZERO_COST_PRICE],
  ["qwen3", ZERO_COST_PRICE],
  ["qwen2.5:", ZERO_COST_PRICE],
  ["qwen2:", ZERO_COST_PRICE],
  ["gemma3", ZERO_COST_PRICE],
  ["gemma2", ZERO_COST_PRICE],
  ["phi4", ZERO_COST_PRICE],
  ["phi3", ZERO_COST_PRICE],
  ["mistral:", ZERO_COST_PRICE],
  ["deepseek-r1:", ZERO_COST_PRICE],
  // DeepSeek official API, cache-miss off-peak (peak hours are about 2x).
  // deepseek-flash is V4.1 Flash. More specific ids must come first.
  ["deepseek-v4-pro", { inputPerM: 0.66, outputPerM: 1.98 }],
  ["deepseek-v4-flash", { inputPerM: 0.15, outputPerM: 0.6 }],
  ["deepseek-flash", { inputPerM: 0.15, outputPerM: 0.6 }],
  ["deepseek-chat", { inputPerM: 0.15, outputPerM: 0.6 }],
  ["deepseek", { inputPerM: 0.15, outputPerM: 0.6 }],
  // OpenAI.
  ["gpt-4o-mini", { inputPerM: 0.15, outputPerM: 0.6 }],
  ["gpt-4o", { inputPerM: 2.5, outputPerM: 10 }],
  ["gpt-4.1-mini", { inputPerM: 0.4, outputPerM: 1.6 }],
  ["gpt-4.1", { inputPerM: 2, outputPerM: 8 }],
  // Anthropic.
  ["claude-3.5-haiku", { inputPerM: 0.8, outputPerM: 4 }],
  ["claude-3-5-haiku", { inputPerM: 0.8, outputPerM: 4 }],
  ["claude-3.5-sonnet", { inputPerM: 3, outputPerM: 15 }],
  ["claude", { inputPerM: 3, outputPerM: 15 }],
  // Google.
  ["gemini-2.5-pro", { inputPerM: 1.25, outputPerM: 10 }],
  ["gemini-2.5-flash", { inputPerM: 0.15, outputPerM: 0.6 }],
  ["gemini-2.0-flash", { inputPerM: 0.1, outputPerM: 0.4 }],
  ["gemini-1.5-flash", { inputPerM: 0.075, outputPerM: 0.3 }],
  ["gemini-1.5-pro", { inputPerM: 1.25, outputPerM: 5 }],
  ["gemini", { inputPerM: 0.1, outputPerM: 0.4 }],
  // Meta / Qwen via aggregators.
  ["llama-3.3-70b", { inputPerM: 0.12, outputPerM: 0.3 }],
  ["qwen-2.5-72b", { inputPerM: 0.35, outputPerM: 0.4 }],
];

/** Look up the price for a model id, or null when it is not in the table. */
export function priceForModel(model: string | null | undefined): ModelPrice | null {
  if (!model) return null;
  const id = model.trim().toLowerCase();
  if (!id) return null;
  for (const [match, price] of MODEL_PRICES) {
    if (id.includes(match)) return price;
  }
  if (OLLAMA_TAG_PATTERN.test(id)) {
    return ZERO_COST_PRICE;
  }
  return null;
}

/** True iff the model resolves to a zero-marginal-cost local / self-hosted rate. */
export function isLocalZeroCostModel(model: string | null | undefined): boolean {
  const price = priceForModel(model);
  return price !== null && price.inputPerM === 0 && price.outputPerM === 0;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  model: string;
  /** Estimated USD cost, or null when the model price is unknown. */
  estimatedCostUsd: number | null;
}

/** Build a TokenUsage summary from a signal card's fields. */
export function computeTokenUsage(input: {
  llm_prompt_tokens?: number | null;
  llm_completion_tokens?: number | null;
  llm_model?: string | null;
}): TokenUsage {
  const promptTokens = Math.max(0, Math.round(input.llm_prompt_tokens ?? 0));
  const completionTokens = Math.max(0, Math.round(input.llm_completion_tokens ?? 0));
  const model = (input.llm_model ?? "").trim();
  const price = priceForModel(model);
  const estimatedCostUsd = price
    ? (promptTokens / 1_000_000) * price.inputPerM +
      (completionTokens / 1_000_000) * price.outputPerM
    : null;
  return {
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    model,
    estimatedCostUsd,
  };
}

/** True when a card carries any token accounting worth displaying. */
export function hasTokenUsage(usage: TokenUsage): boolean {
  return usage.totalTokens > 0;
}

/** Compact human token count, e.g. 12345 → "12,345", 1500000 → "1.5M". */
export function formatTokens(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  return n.toLocaleString("en-US");
}

export interface SpendSource {
  id: number;
  ticker: string;
  created_at: string;
  llm_prompt_tokens?: number | null;
  llm_completion_tokens?: number | null;
  llm_model?: string | null;
}

export interface SpendLine {
  id: number;
  ticker: string;
  createdAt: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number | null;
  recorded: boolean;
}

export interface SpendSummary {
  lines: SpendLine[];
  recordedRuns: number;
  unrecordedRuns: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** Sum of estimates for runs whose model has a price. 0 when none do. */
  estimatedCostUsd: number;
  hasUnknownPrice: boolean;
}

/** Roll signal cards into a newest-first spend ledger. */
export function summarizeSpend(cards: SpendSource[]): SpendSummary {
  const lines = cards
    .map((card) => {
      const usage = computeTokenUsage(card);
      return {
        id: card.id,
        ticker: card.ticker,
        createdAt: card.created_at,
        model: usage.model,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        estimatedCostUsd: usage.estimatedCostUsd,
        recorded: usage.totalTokens > 0,
      };
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id - a.id));

  let promptTokens = 0;
  let completionTokens = 0;
  let estimatedCostUsd = 0;
  let recordedRuns = 0;
  let hasUnknownPrice = false;
  for (const line of lines) {
    if (!line.recorded) continue;
    recordedRuns += 1;
    promptTokens += line.promptTokens;
    completionTokens += line.completionTokens;
    if (line.estimatedCostUsd == null) hasUnknownPrice = true;
    else estimatedCostUsd += line.estimatedCostUsd;
  }

  return {
    lines,
    recordedRuns,
    unrecordedRuns: lines.length - recordedRuns,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    estimatedCostUsd,
    hasUnknownPrice,
  };
}

export interface LiveSpend {
  label: string;
  detail: string;
  hasUsage: boolean;
  estimatedCostUsd: number | null;
}

/** One running or finished analysis, for the progress dock and run page. */
export function formatLiveSpend(input: {
  llm_prompt_tokens?: number | null;
  llm_completion_tokens?: number | null;
  llm_model?: string | null;
}): LiveSpend {
  const usage = computeTokenUsage(input);
  if (!hasTokenUsage(usage)) {
    return {
      label: "Pending",
      detail: "Shows after the first model step finishes",
      hasUsage: false,
      estimatedCostUsd: null,
    };
  }
  return {
    label: formatCostUsd(usage.estimatedCostUsd),
    detail: `${formatTokens(usage.promptTokens)} in · ${formatTokens(usage.completionTokens)} out${usage.model ? ` · ${usage.model}` : ""}`,
    hasUsage: true,
    estimatedCostUsd: usage.estimatedCostUsd,
  };
}

/** Sum of several runs on the analysis board. */
export function formatBatchSpend(
  runs: Array<{
    llm_prompt_tokens?: number | null;
    llm_completion_tokens?: number | null;
    llm_model?: string | null;
  }>
): LiveSpend {
  let promptTokens = 0;
  let completionTokens = 0;
  let estimatedCostUsd = 0;
  let priced = false;
  let hasUsage = false;
  for (const run of runs) {
    const usage = computeTokenUsage(run);
    if (!hasTokenUsage(usage)) continue;
    hasUsage = true;
    promptTokens += usage.promptTokens;
    completionTokens += usage.completionTokens;
    if (usage.estimatedCostUsd != null) {
      priced = true;
      estimatedCostUsd += usage.estimatedCostUsd;
    }
  }
  if (!hasUsage) {
    return formatLiveSpend({});
  }
  return {
    label: priced ? formatCostUsd(estimatedCostUsd) : "n/a",
    detail: `${formatTokens(promptTokens + completionTokens)} tokens · estimate`,
    hasUsage: true,
    estimatedCostUsd: priced ? estimatedCostUsd : null,
  };
}

/** Format an estimated cost. Tiny non-zero costs show more precision. */
export function formatCostUsd(cost: number | null): string {
  if (cost == null) return "n/a";
  if (cost === 0) return "$0.00";
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
}
