"""
Pydantic v2 schemas that mirror the internal dataclasses in models/state.py,
plus the new Phase 1 primary output type: SignalCardSchema.

Naming convention:
    Internal dataclass  →  API schema
    NodeExecution       →  NodeExecutionSchema
    Article             →  ArticleSchema
    PipelineState       →  PipelineStateSchema  (legacy sector analysis)
    —                   →  SignalCardSchema      (Phase 1+ primary output)
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


# ── Node Execution ─────────────────────────────────────────────────

class NodeExecutionSchema(BaseModel):
    """
    A single node's execution record.  Maps from NodeExecution in models/state.py.

    Raw LLM prompts and responses are intentionally excluded from the API
    response — they are large and contain internal system instructions.
    Use the /api/pipeline/runs/{run_id}/debug endpoint (future) for full traces.
    """

    model_config = ConfigDict(from_attributes=True)

    node_name: str
    started_at: str = ""
    finished_at: str = ""
    duration_seconds: float = 0.0
    status: Literal["pending", "running", "completed", "failed", "skipped"] = "pending"
    error: str | None = None
    input_keys: list[str] = Field(default_factory=list)
    output_keys: list[str] = Field(default_factory=list)
    llm_model: str | None = None
    llm_prompt_tokens: int = 0
    llm_completion_tokens: int = 0
    decision: str | None = None
    decision_reason: str | None = None


# ── Article ────────────────────────────────────────────────────────

class ArticleSchema(BaseModel):
    """A single news article. Maps from Article in models/state.py."""

    model_config = ConfigDict(from_attributes=True)

    title: str
    source: str
    link: str
    published: str
    raw_summary: str
    condensed_summary: str = ""
    relevance_tag: str = ""
    relevance_score: float = 0.0
    used_in_analysis: bool = True


# ── AI Prediction ──────────────────────────────────────────────────

class AIPredictionSchema(BaseModel):
    """
    Single-ticker price prediction produced by the analyze node.
    Stored in the predictions table and surfaced on the Predictions page.
    """

    ticker: str
    direction: str = ""            # "bullish" | "bearish" | "neutral"
    predicted_change_pct: str = "" # e.g. "+3% to +7%"
    reasoning: str = ""
    risk_level: str = ""           # "low" | "medium" | "high"


# ── Anomaly Alert ──────────────────────────────────────────────────

class AnomalyAlertSchema(BaseModel):
    """Auto-detected statistical anomaly from utils/anomaly_detection.py."""

    ticker: str = ""
    metric: str = ""
    value: Any = None
    threshold: Any = None
    message: str = ""


# ── Full Pipeline State ────────────────────────────────────────────

class PipelineStateSchema(BaseModel):
    """
    Complete snapshot of a pipeline run.

    Returned by:
        GET  /api/pipeline/runs/{run_id}

    This is the "source of truth" response that the frontend parses to
    render the analysis report, predictions, and node execution timeline.
    Raw article text and LLM prompts are intentionally excluded.
    """

    model_config = ConfigDict(from_attributes=True)

    # ── Identity ────────────────────────────────────────────────────
    run_id: str
    sector_id: str
    sector_name: str
    sector_tickers: list[str] = Field(default_factory=list)
    agent_id: int | None = None
    agent_name: str = "Supply Chain Analyst"
    created_at: str = ""
    pipeline_status: Literal["pending", "running", "completed", "failed"] = "pending"

    # ── Timing & Token Usage ─────────────────────────────────────
    total_duration_seconds: float = 0.0
    total_llm_prompt_tokens: int = 0
    total_llm_completion_tokens: int = 0

    # ── Node Outputs ─────────────────────────────────────────────
    news_summary: str = ""
    data_sufficiency: Literal["sufficient", "insufficient", "marginal", "unknown"] = "unknown"
    analysis_text: str = ""
    validation_text: str = ""
    validation_status: str = ""
    confidence_score: float = 0.0
    confidence_breakdown: dict[str, Any] = Field(default_factory=dict)
    reasoning_scores: dict[str, Any] = Field(default_factory=dict)

    # ── Structured Data ───────────────────────────────────────────
    articles: list[ArticleSchema] = Field(default_factory=list)
    ai_predictions: list[AIPredictionSchema] = Field(default_factory=list)
    anomaly_alerts: list[AnomalyAlertSchema] = Field(default_factory=list)

    # ── Provenance ────────────────────────────────────────────────
    node_executions: list[NodeExecutionSchema] = Field(default_factory=list)

    # ── Database ─────────────────────────────────────────────────
    report_id: int | None = None


# ══════════════════════════════════════════════════════════════════
# PHASE 1 PRIMARY OUTPUT — SignalCardSchema
# Replaces the long essay. Every field is independently verifiable.
# Maps 1:1 to the signal_cards table and the roadmap target JSON structure.
# ══════════════════════════════════════════════════════════════════

class NumericalClaimSchema(BaseModel):
    """
    A single verifiable numerical claim extracted from the analysis.

    e.g. {"claim": "CoWoS capacity +40%", "verified": true, "source": "TSMC IR"}

    Every numerical claim the LLM makes must be represented here.
    Unverified claims are NOT hidden — they surface as verified=False.
    This is what makes the Validation Loop work: you cannot hallucinate
    a structured field the same way you can bury a lie in prose.
    """

    claim: str
    verified: bool = False
    source: str = ""


class SupplyChainImpactSchema(BaseModel):
    """One supply-chain ripple effect entry on a signal card."""

    ticker: str
    direction: Literal["▲", "▼", "◆"] = "◆"
    reason: str = ""


class SignalSourceSchema(BaseModel):
    """A cited source backing the signal, with optional PageIndex / RAG provenance."""

    url: str = ""
    title: str = ""
    domain: str = ""   # e.g. "reuters.com" — derived from url by the pipeline
    summary: str = ""
    id: str | None = None
    source_type: str | None = None       # web | filing | market_data | macro | memory
    section_path: str | None = None      # e.g. "Item 7 > Management Discussion & Analysis"
    page_number: int | None = None       # PageIndex page anchor
    quote: str | None = None             # Verbatim supporting snippet
    retrieval_method: str | None = None  # hybrid_rrf | page_index | episodic_memory | live_snapshot
    published: str | None = None
    verified: bool | None = None


class SignalCardSchema(BaseModel):
    """
    Phase 1+ primary output type.

    This is what the Morning Brief, Board of Analysts, and Chat Desk all render.
    Returned by:
        GET  /api/signals/{id}
        GET  /api/signals?ticker=NVDA
        SSE  /api/pipeline/runs/{run_id}/stream  (inside SSEEvent.data on completion)

    Design principle: every field here is a testable assertion.
    The Validation Loop now operates on these fields — not on prose.
    """

    model_config = ConfigDict(from_attributes=True)

    id: int | None = None
    ticker: str
    run_id: str | None = None
    agent_id: int | None = None

    # ── Core verdict ─────────────────────────────────────────────
    signal: Literal["BULLISH", "BEARISH", "NEUTRAL"]
    conviction: int = Field(ge=1, le=5)
    one_line: str                   # single-sentence verdict shown in Morning Brief
    key_catalyst: str = ""          # top bullish driver
    key_risk: str = ""              # top bearish risk
    confidence: float = Field(ge=0.0, le=1.0)

    # True when the model explicitly stated a conviction; False when the
    # value is the pipeline's default-3 fallback (UI shows "not stated").
    conviction_stated: bool = True
    horizons: dict = Field(default_factory=dict)

    # ── Signal classification (Phase 2 — field present from Phase 1) ─
    # FUNDAMENTAL_SHIFT | MEDIA_NARRATIVE | TECHNICAL_ONLY
    signal_type: str | None = None
    validation_score: str = ""      # "3/4 claims verified"

    # ── Structured evidence ───────────────────────────────────────
    numerical_claims: list[NumericalClaimSchema] = Field(default_factory=list)
    sources: list[SignalSourceSchema] = Field(default_factory=list)
    supply_chain_impact: list[SupplyChainImpactSchema] = Field(default_factory=list)

    # ── Rich evidence detail (derived from raw_pipeline_state when present) ──
    analysis_text: str = ""
    news_summary: str = ""
    data_sufficiency: str = ""
    sufficiency_reasoning: str = ""
    anomaly_alerts: list[dict[str, Any]] = Field(default_factory=list)
    article_evidence: list[dict[str, Any]] = Field(default_factory=list)
    price_snapshot: list[dict[str, Any]] = Field(default_factory=list)
    technical_snapshot: list[dict[str, Any]] = Field(default_factory=list)
    reasoning_scores: dict[str, Any] = Field(default_factory=dict)
    confidence_breakdown: dict[str, Any] = Field(default_factory=dict)
    rag_metadata: dict[str, Any] = Field(default_factory=dict)

    # ── LLM token usage (per run) — powers the cost estimate in the UI ──
    llm_prompt_tokens: int = 0        # input tokens across all nodes
    llm_completion_tokens: int = 0    # output tokens across all nodes
    llm_model: str = ""               # model that did the bulk of the analysis

    # ── Metadata ──────────────────────────────────────────────────
    created_at: str = ""
    status: str = "active"


# ══════════════════════════════════════════════════════════════════
# Signal Evidence Chat
# ══════════════════════════════════════════════════════════════════

class SignalChatTurn(BaseModel):
    """A compact prior chat turn sent back to the evidence chat endpoint."""

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class SignalChatRequest(BaseModel):
    """Question payload for the evidence-scoped chat endpoint."""

    question: str = Field(min_length=3, max_length=1000)
    history: list[SignalChatTurn] = Field(default_factory=list, max_length=8)
    context: str | None = Field(default=None, max_length=4000)


class SignalChatCitation(BaseModel):
    """A source, claim, or system evidence item cited by a chat answer."""

    label: str
    source_type: Literal["source", "claim", "supply_chain", "snapshot", "analysis", "decision"] = "analysis"
    source: str = ""
    url: str | None = None
    quote: str = ""


class SignalChatResponse(BaseModel):
    """Grounded answer returned by the evidence chat endpoint."""

    answer: str
    citations: list[SignalChatCitation] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    grounded: bool = True
    suggested_questions: list[str] = Field(default_factory=list)


# ══════════════════════════════════════════════════════════════════
# Chief Strategist — per-ticker meta-verdict over all analysts
# ══════════════════════════════════════════════════════════════════

class ChiefVerdictAnalystView(BaseModel):
    """One analyst's input that the Chief Strategist weighed."""

    agent_id: int | None = None
    agent_name: str
    signal: str
    conviction: int
    one_line: str = ""


class ChiefVerdictResponse(BaseModel):
    """The Chief Strategist's single house call across all analysts for a ticker."""

    ticker: str
    action: Literal["BUY", "SELL", "HOLD", "NO_EDGE"]
    probability_up: float | None = None
    expected_move_pct: float | None = None
    horizon_days: int = 5
    target_price: float | None = None
    stop_price: float | None = None
    conviction: int = Field(ge=1, le=5)
    deciding_reason: str = ""
    summary: str = ""
    agreement: Literal["aligned", "mixed", "split"] = "mixed"
    dissent: str = ""
    risk_assessment: str = ""
    analysts: list[ChiefVerdictAnalystView] = Field(default_factory=list)
    generated_at: str = ""
    horizons: dict = Field(default_factory=dict)
    risk_overlay: dict[str, Any] | None = None


class ChiefVerdictRecord(BaseModel):
    """A persisted Chief Strategist verdict with its accountability outcome."""

    id: int
    ticker: str
    run_id: str | None = None
    action: str
    conviction: int | None = None
    deciding_reason: str = ""
    summary: str = ""
    agreement: str = ""
    dissent: str = ""
    risk_assessment: str = ""
    analyst_count: int = 0
    price_at_verdict: float | None = None
    price_1w_later: float | None = None
    actual_change_1w: float | None = None
    checked_at: str | None = None
    verdict_correct: bool | None = None
    created_at: str = ""


class ChiefVerdictAccuracy(BaseModel):
    """Aggregate track record for the Chief Strategist's house calls."""

    total: int = 0
    checked: int = 0
    correct: int = 0
    hit_rate: float | None = None
    buy_calls: int = 0
    sell_calls: int = 0
    hold_calls: int = 0
    no_edge_calls: int = 0
    recent: list[ChiefVerdictRecord] = Field(default_factory=list)


# ══════════════════════════════════════════════════════════════════
# Stage-2 Full Research Dossier & Audit Proof Ledger
# ══════════════════════════════════════════════════════════════════


class DossierMetricItem(BaseModel):
    """Single KPI tile displayed in a structured Tear-Sheet section."""

    label: str
    value: str
    sub: str = ""
    tone: Literal["neutral", "bull", "bear", "gold"] = "neutral"


class DossierTable(BaseModel):
    """Structured institutional table inside a Tear-Sheet section (cells may include [N] citations)."""

    title: str = ""
    columns: list[str] = Field(default_factory=list)
    rows: list[list[str]] = Field(default_factory=list)


class DossierBulletItem(BaseModel):
    """Concise scannable action bullet with optional inline citation IDs."""

    lead: str
    detail: str
    citation_ids: list[int] = Field(default_factory=list)
    tone: Literal["neutral", "bull", "bear"] = "neutral"


class DossierColumnCard(BaseModel):
    """One side of a 2-column comparison block (e.g., Bull Catalysts vs Bear Risks)."""

    title: str
    tone: Literal["neutral", "bull", "bear", "gold"] = "neutral"
    items: list[str] = Field(default_factory=list)


class DossierSection(BaseModel):
    """One structured Tear-Sheet section of a Stage-2 equity research dossier."""

    id: str
    title: str
    summary: str = ""
    markdown: str
    word_count: int = 0
    key_takeaway: str = ""
    metrics: list[DossierMetricItem] = Field(default_factory=list)
    tables: list[DossierTable] = Field(default_factory=list)
    bullets: list[DossierBulletItem] = Field(default_factory=list)
    columns: list[DossierColumnCard] = Field(default_factory=list)


class DossierScenario(BaseModel):
    """Quantitative Bull / Base / Bear scenario anchored to real price levels."""

    case: Literal["Bull", "Base", "Bear"]
    probability_pct: int = Field(ge=0, le=100)
    target_price: float | None = None
    expected_return_pct: float | None = None
    trigger: str = ""
    invalidation: str = ""


class DossierAuditClaim(BaseModel):
    """Deterministic claim-by-claim verification row against observed Stage-1 data."""

    claim: str
    claimed_value: str
    observed_value: str
    delta: str
    tolerance_rule: str
    source: str
    status: Literal["VERIFIED", "WARNING", "UNVERIFIED"] = "VERIFIED"


class DossierEvidenceMathDimension(BaseModel):
    """One dimension of the 7-dimension evidence score formula (max 10.0 pts)."""

    key: str
    label: str
    earned: float
    max: float
    note: str = ""


class DossierOutcomeReceipt(BaseModel):
    """Honest point-in-time 5-trading-day outcome receipt with zero lookahead."""

    published_at: str
    entry_price: float | None = None
    exit_price: float | None = None
    actual_change_pct: float | None = None
    benchmark_ticker: str = "SPY"
    benchmark_change_pct: float | None = None
    excess_return_pct: float | None = None
    correct: bool | None = None
    horizon_days: int = 5
    zero_lookahead_cutoff: str = ""


class TickerDossierResponse(BaseModel):
    """Persisted Stage-2 institutional equity research dossier & audit proof."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    ticker: str
    consensus_signal: str
    conviction: float
    evidence_score_pct: int = Field(ge=0, le=100)
    executive_summary: str = ""
    full_markdown: str = ""
    sections: list[DossierSection] = Field(default_factory=list)
    scenarios: list[DossierScenario] = Field(default_factory=list)
    audit_claims: list[DossierAuditClaim] = Field(default_factory=list)
    evidence_math: list[DossierEvidenceMathDimension] = Field(default_factory=list)
    raw_data_locker: dict[str, Any] = Field(default_factory=dict)
    outcome_receipt: DossierOutcomeReceipt | None = None
    sources: list[SignalSourceSchema] = Field(default_factory=list)
    source_card_ids: list[int] = Field(default_factory=list)
    model_used: str = ""
    generated_at: str = ""


class TickerDossierLookupResponse(BaseModel):
    """Read-only lookup envelope for GET /api/v1/signals/dossier/{ticker} (always 200 OK)."""

    exists: bool = False
    dossier: TickerDossierResponse | None = None


