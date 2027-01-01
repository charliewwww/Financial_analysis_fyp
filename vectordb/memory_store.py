"""
Persistent Multi-Tier Agent Memory Store with Strict Point-in-Time (Zero-Lookahead) Isolation.

Pure Python 3.12 stdlib only (plus `vectordb.hybrid_retriever`). Supports:
  - Tier 1 (Episodic Memory): Past analyst theses, signals, convictions, catalysts,
    invalidations, and post-horizon realized outcomes + lessons.
  - Tier 2 (Semantic Memory): Durable ticker-level facts (`supply_chain`, `valuation`,
    `risk`, `catalyst_pattern`, `calibration`) with confidence and provenance.

CRITICAL ZERO-LOOKAHEAD INVARIANTS (when `as_of_date` is supplied):
  1. Never return an `EpisodicMemory` with `created_at[:10] > as_of_date[:10]`.
  2. Never leak unsettled outcomes: if `created_at + settlement_days > as_of_date`
     (default 7 calendar days for a 5-trading-day horizon), return a copy with
     `outcome_change_pct=None`, `outcome_correct=None`, and `lesson=""` — and
     score BM25 relevance ONLY on the masked fields so future lessons cannot even
     influence ranking!
  3. Never return a `SemanticFact` created or updated after `as_of_date`.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import tempfile
import threading
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from vectordb.hybrid_retriever import BM25Index, parse_date


# ── Constants ──────────────────────────────────────────────────────

VALID_SEMANTIC_CATEGORIES: frozenset[str] = frozenset({
    "supply_chain",
    "valuation",
    "risk",
    "catalyst_pattern",
    "calibration",
})

DEFAULT_SETTLEMENT_DAYS = 11  # Holiday-safe calendar buffer for 5 trading days
PIT_SETTLEMENT_BUFFER_DAYS = 11


# ── Dataclasses ────────────────────────────────────────────────────

@dataclass
class EpisodicMemory:
    """Record of a past analyst call, reasoning thesis, and optional settled outcome."""

    memory_id: str
    ticker: str
    agent_name: str
    created_at: str
    signal: str
    conviction: int | float
    thesis: str
    catalyst: str
    invalidation: str
    outcome_change_pct: float | None = None
    outcome_correct: bool | None = None
    lesson: str = ""
    source_refs: list[str] = field(default_factory=list)
    settled_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> EpisodicMemory:
        return cls(
            memory_id=str(data.get("memory_id") or ""),
            ticker=str(data.get("ticker") or "").upper(),
            agent_name=str(data.get("agent_name") or ""),
            created_at=str(data.get("created_at") or ""),
            signal=str(data.get("signal") or ""),
            conviction=data.get("conviction", 0),
            thesis=str(data.get("thesis") or ""),
            catalyst=str(data.get("catalyst") or ""),
            invalidation=str(data.get("invalidation") or ""),
            outcome_change_pct=(
                float(data["outcome_change_pct"])
                if data.get("outcome_change_pct") is not None
                else None
            ),
            outcome_correct=(
                bool(data["outcome_correct"])
                if data.get("outcome_correct") is not None
                else None
            ),
            lesson=str(data.get("lesson") or ""),
            source_refs=[str(r) for r in (data.get("source_refs") or [])],
            settled_at=str(data.get("settled_at") or ""),
        )


@dataclass
class SemanticFact:
    """Durable ticker-level structured knowledge with provenance & confidence."""

    fact_id: str
    ticker: str
    category: str  # "supply_chain" | "valuation" | "risk" | "catalyst_pattern" | "calibration"
    fact: str
    source: str
    confidence: float = 0.7
    created_at: str = ""
    updated_at: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> SemanticFact:
        return cls(
            fact_id=str(data.get("fact_id") or ""),
            ticker=str(data.get("ticker") or "").upper(),
            category=str(data.get("category") or "supply_chain"),
            fact=str(data.get("fact") or ""),
            source=str(data.get("source") or ""),
            confidence=float(data.get("confidence", 0.7)),
            created_at=str(data.get("created_at") or ""),
            updated_at=str(data.get("updated_at") or ""),
        )


# ── Store Implementation ───────────────────────────────────────────

class AgentMemoryStore:
    """
    Persistent or in-memory two-tier agent memory store (Episodic + Semantic)
    with strict point-in-time (zero-lookahead) isolation and BM25+ recall.
    """

    def __init__(
        self,
        path: str | Path | None = None,
        *,
        settlement_days: int = DEFAULT_SETTLEMENT_DAYS,
    ) -> None:
        self.path: Path | None = Path(path) if path is not None else None
        self.settlement_days: int = max(0, int(settlement_days))
        self._lock = threading.RLock()
        self._episodes: dict[str, EpisodicMemory] = {}
        self._facts: dict[str, SemanticFact] = {}

        if self.path is not None and self.path.exists():
            self._load()

    # ── Persistence ────────────────────────────────────────────

    def _load(self) -> None:
        if self.path is None or not self.path.exists():
            return
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return
        if not isinstance(raw, dict):
            return

        for item in raw.get("episodes") or []:
            if isinstance(item, dict):
                ep = EpisodicMemory.from_dict(item)
                if ep.memory_id:
                    self._episodes[ep.memory_id] = ep

        for item in raw.get("facts") or []:
            if isinstance(item, dict):
                fact = SemanticFact.from_dict(item)
                if fact.fact_id:
                    self._facts[fact.fact_id] = fact

    def _save(self) -> None:
        if self.path is None:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "version": 1,
            "updated_at": datetime.now(timezone.utc).isoformat()[:19],
            "episodes": [ep.to_dict() for ep in self._episodes.values()],
            "facts": [f.to_dict() for f in self._facts.values()],
        }
        serialized = json.dumps(payload, ensure_ascii=False, indent=2)
        # Atomic write via temp file in same directory so concurrent readers stay safe
        fd, tmp_name = tempfile.mkstemp(
            dir=str(self.path.parent),
            prefix=".mem_",
            suffix=".tmp",
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(serialized)
            os.replace(tmp_name, self.path)
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise

    # ── Write Operations ───────────────────────────────────────

    def add_episode(self, episode: EpisodicMemory) -> str:
        """Idempotent upsert of an `EpisodicMemory` keyed by `memory_id`."""
        with self._lock:
            mem_id = str(episode.memory_id or "").strip()
            if not mem_id:
                seed = f"{episode.ticker}|{episode.agent_name}|{episode.created_at}|{episode.thesis}"
                mem_id = "ep_" + hashlib.sha1(seed.encode("utf-8", errors="ignore")).hexdigest()[:12]

            stored = EpisodicMemory(
                memory_id=mem_id,
                ticker=str(episode.ticker or "").strip().upper(),
                agent_name=str(episode.agent_name or "").strip(),
                created_at=str(episode.created_at or "").strip(),
                signal=str(episode.signal or "").strip().upper(),
                conviction=episode.conviction,
                thesis=str(episode.thesis or "").strip(),
                catalyst=str(episode.catalyst or "").strip(),
                invalidation=str(episode.invalidation or "").strip(),
                outcome_change_pct=(
                    float(episode.outcome_change_pct)
                    if episode.outcome_change_pct is not None
                    else None
                ),
                outcome_correct=(
                    bool(episode.outcome_correct)
                    if episode.outcome_correct is not None
                    else None
                ),
                lesson=str(episode.lesson or "").strip(),
                source_refs=[str(r) for r in (episode.source_refs or [])],
                settled_at=str(episode.settled_at or "").strip(),
            )
            self._episodes[mem_id] = stored
            self._save()
            return mem_id

    def resolve_episode(
        self,
        memory_id: str,
        *,
        outcome_change_pct: float,
        outcome_correct: bool | None,
        lesson: str = "",
        settled_at: str = "",
    ) -> bool:
        """Record realized outcome & post-mortem lesson on an existing episode."""
        with self._lock:
            ep = self._episodes.get(str(memory_id or "").strip())
            if ep is None:
                return False
            ep.outcome_change_pct = float(outcome_change_pct)
            ep.outcome_correct = bool(outcome_correct) if outcome_correct is not None else None
            if lesson is not None:
                ep.lesson = str(lesson).strip()
            if settled_at:
                ep.settled_at = str(settled_at).strip()
            self._save()
            return True

    def upsert_fact(self, fact: SemanticFact) -> str:
        """Idempotent upsert of a `SemanticFact` keyed by `fact_id`."""
        with self._lock:
            fid = str(fact.fact_id or "").strip()
            if not fid:
                seed = f"{fact.ticker}|{fact.category}|{fact.fact}"
                fid = "fact_" + hashlib.sha1(seed.encode("utf-8", errors="ignore")).hexdigest()[:12]

            existing = self._facts.get(fid)
            created_at = str(fact.created_at or "").strip()
            if not created_at and existing is not None:
                created_at = existing.created_at
            updated_at = str(fact.updated_at or "").strip()

            clamped_conf = max(0.0, min(1.0, float(fact.confidence)))
            stored = SemanticFact(
                fact_id=fid,
                ticker=str(fact.ticker or "").strip().upper(),
                category=str(fact.category or "supply_chain").strip().lower(),
                fact=str(fact.fact or "").strip(),
                source=str(fact.source or "").strip(),
                confidence=round(clamped_conf, 4),
                created_at=created_at,
                updated_at=updated_at,
            )
            self._facts[fid] = stored
            self._save()
            return fid

    # ── Recall Operations (Strict PIT Isolation) ───────────────

    def _is_after_cutoff(
        self,
        iso_str: str,
        cutoff_date: date | None,
        cutoff_iso: str = "",
    ) -> bool:
        """Return True if `iso_str` is strictly after `cutoff` — failing CLOSED
        whenever a PIT cutoff is active and `iso_str` is blank or unparseable."""
        cutoff_text = str(cutoff_iso or "").strip()
        if cutoff_date is None and not cutoff_text:
            return False
        effective_cutoff = cutoff_date if cutoff_date is not None else parse_date(cutoff_text)
        if effective_cutoff is None:
            # Active cutoff string is unparseable -> fail closed
            return True
        raw = str(iso_str or "").strip()
        if not raw:
            return True
        dt = parse_date(raw)
        if dt is None:
            return True
        return dt > effective_cutoff

    def _mask_episode_for_pit(
        self,
        ep: EpisodicMemory,
        cutoff_date: date | None,
    ) -> EpisodicMemory:
        """
        Return a defensive copy of `ep`, masking outcome fields whenever the
        episode's settlement extends past `cutoff_date`. Uses explicit
        `settled_at` if present (failing closed if unparseable), otherwise a
        conservative holiday-safe buffer of at least `PIT_SETTLEMENT_BUFFER_DAYS`
        calendar days.
        """
        mask_outcome = False
        if cutoff_date is not None:
            settled_raw = str(getattr(ep, "settled_at", "") or "").strip()
            if settled_raw:
                settled_dt = parse_date(settled_raw)
                if settled_dt is None or settled_dt > cutoff_date:
                    mask_outcome = True
            else:
                ep_dt = parse_date(ep.created_at)
                effective_days = max(int(self.settlement_days), PIT_SETTLEMENT_BUFFER_DAYS)
                if ep_dt is None:
                    # Conservative: if creation date is unparseable under PIT, mask outcome
                    mask_outcome = True
                elif ep_dt + timedelta(days=effective_days) > cutoff_date:
                    mask_outcome = True

        return EpisodicMemory(
            memory_id=ep.memory_id,
            ticker=ep.ticker,
            agent_name=ep.agent_name,
            created_at=ep.created_at,
            signal=ep.signal,
            conviction=ep.conviction,
            thesis=ep.thesis,
            catalyst=ep.catalyst,
            invalidation=ep.invalidation,
            outcome_change_pct=None if mask_outcome else ep.outcome_change_pct,
            outcome_correct=None if mask_outcome else ep.outcome_correct,
            lesson="" if mask_outcome else ep.lesson,
            source_refs=list(ep.source_refs),
            settled_at="" if mask_outcome else ep.settled_at,
        )

    def recall_episodic(
        self,
        ticker: str,
        *,
        query: str = "",
        agent_name: str | None = None,
        as_of_date: str | None = None,
        limit: int = 5,
    ) -> list[EpisodicMemory]:
        """
        Recall prior analyst episodes for `ticker` with strict zero-lookahead isolation.

        - Excludes any episode with `created_at[:10] > as_of_date[:10]`.
        - Masks `outcome_change_pct`, `outcome_correct`, and `lesson` when
          `created_at + settlement_days > as_of_date` so future outcomes never leak.
        - Ranks surviving (masked) episodes by BM25+ relevance + recency.
        """
        if limit <= 0:
            return []

        wanted_ticker = str(ticker or "").strip().upper()
        wanted_agent = str(agent_name or "").strip().lower()
        cutoff_iso = str(as_of_date or "").strip()
        cutoff_date = parse_date(cutoff_iso) if cutoff_iso else None

        with self._lock:
            episodes_snapshot = list(self._episodes.values())

        # Step 1: Filter & apply PIT outcome masking BEFORE scoring
        candidates: list[EpisodicMemory] = []
        for ep in episodes_snapshot:
            if wanted_ticker and wanted_ticker != "*" and ep.ticker != wanted_ticker:
                continue
            if wanted_agent and ep.agent_name.lower() != wanted_agent:
                continue
            if self._is_after_cutoff(ep.created_at, cutoff_date, cutoff_iso):
                continue
            candidates.append(self._mask_episode_for_pit(ep, cutoff_date))

        if not candidates:
            return []

        # Step 2: Compute BM25+ relevance strictly on masked text (no lookahead leak!)
        bm25_scores: dict[str, float] = {}
        clean_query = str(query or "").strip()
        if clean_query:
            idx = BM25Index()
            docs = [
                {
                    "doc_id": ep.memory_id,
                    "title": f"{ep.ticker} {ep.agent_name} {ep.signal}",
                    "text": " ".join(
                        p for p in (ep.thesis, ep.catalyst, ep.invalidation, ep.lesson) if p
                    ),
                }
                for ep in candidates
            ]
            idx.add_documents(docs)
            for hit in idx.search(clean_query, top_k=len(candidates)):
                bm25_scores[hit["doc_id"]] = float(hit.get("bm25_score") or 0.0)

        max_bm25 = max(bm25_scores.values(), default=0.0)

        # Anchor recency at as_of_date (or newest candidate date when live/unbounded)
        ref_dt = cutoff_date
        if ref_dt is None:
            parsed_dates = [d for ep in candidates if (d := parse_date(ep.created_at)) is not None]
            ref_dt = max(parsed_dates) if parsed_dates else datetime.now(timezone.utc).date()

        ln2 = math.log(2.0)

        def _rank_key(ep: EpisodicMemory) -> tuple[float, str]:
            ep_dt = parse_date(ep.created_at)
            if ep_dt is None:
                recency = 0.4
            else:
                age_days = max(0.0, float((ref_dt - ep_dt).days))
                recency = math.exp(-ln2 * age_days / 30.0)

            if clean_query and max_bm25 > 0.0:
                norm_bm25 = bm25_scores.get(ep.memory_id, 0.0) / max_bm25
                combined = 0.70 * norm_bm25 + 0.30 * recency
            else:
                combined = recency
            return (combined, ep.created_at)

        candidates.sort(key=_rank_key, reverse=True)
        return candidates[:limit]

    def recall_semantic(
        self,
        ticker: str,
        *,
        query: str = "",
        category: str | None = None,
        as_of_date: str | None = None,
        limit: int = 6,
    ) -> list[SemanticFact]:
        """
        Recall durable semantic facts for `ticker` with strict `as_of_date` isolation.

        Excludes any fact whose `created_at` or `updated_at` is strictly after `as_of_date`.
        Ranks by BM25+ relevance + confidence + recency.
        """
        if limit <= 0:
            return []

        wanted_ticker = str(ticker or "").strip().upper()
        wanted_cat = str(category or "").strip().lower()
        cutoff_iso = str(as_of_date or "").strip()
        cutoff_date = parse_date(cutoff_iso) if cutoff_iso else None

        with self._lock:
            facts_snapshot = list(self._facts.values())

        candidates: list[SemanticFact] = []
        for f in facts_snapshot:
            if wanted_ticker and wanted_ticker != "*" and f.ticker != wanted_ticker:
                continue
            if wanted_cat and f.category.lower() != wanted_cat:
                continue
            if self._is_after_cutoff(f.created_at, cutoff_date, cutoff_iso):
                continue
            if str(f.updated_at or "").strip() and self._is_after_cutoff(
                f.updated_at, cutoff_date, cutoff_iso
            ):
                continue
            # Defensive copy
            candidates.append(SemanticFact(**f.to_dict()))

        if not candidates:
            return []

        bm25_scores: dict[str, float] = {}
        clean_query = str(query or "").strip()
        if clean_query:
            idx = BM25Index()
            docs = [
                {
                    "doc_id": f.fact_id,
                    "title": f"{f.ticker} {f.category} {f.source}",
                    "text": f.fact,
                }
                for f in candidates
            ]
            idx.add_documents(docs)
            for hit in idx.search(clean_query, top_k=len(candidates)):
                bm25_scores[hit["doc_id"]] = float(hit.get("bm25_score") or 0.0)

        max_bm25 = max(bm25_scores.values(), default=0.0)

        ref_dt = cutoff_date
        if ref_dt is None:
            parsed_dates = [
                d for f in candidates
                if (d := parse_date(f.updated_at or f.created_at)) is not None
            ]
            ref_dt = max(parsed_dates) if parsed_dates else datetime.now(timezone.utc).date()

        ln2 = math.log(2.0)

        def _rank_key(f: SemanticFact) -> tuple[float, float]:
            f_dt = parse_date(f.updated_at or f.created_at)
            if f_dt is None:
                recency = 0.5
            else:
                age_days = max(0.0, float((ref_dt - f_dt).days))
                recency = math.exp(-ln2 * age_days / 60.0)

            conf = max(0.0, min(1.0, float(f.confidence)))
            if clean_query and max_bm25 > 0.0:
                norm_bm25 = bm25_scores.get(f.fact_id, 0.0) / max_bm25
                combined = 0.60 * norm_bm25 + 0.25 * conf + 0.15 * recency
            else:
                combined = 0.65 * conf + 0.35 * recency
            return (combined, conf)

        candidates.sort(key=_rank_key, reverse=True)
        return candidates[:limit]

    # ── Prompt Formatting & Citation Records ───────────────────

    def format_for_prompt(
        self,
        ticker: str,
        *,
        query: str = "",
        agent_name: str | None = None,
        as_of_date: str | None = None,
    ) -> tuple[str, list[dict[str, Any]]]:
        """
        Format recalled episodic & semantic memories for prompt injection AND
        return structured source records so memory items can be cited & verified
        just like news/SEC filing sources.

        Returns:
            `(markdown_context, source_records)`
        """
        episodes = self.recall_episodic(
            ticker,
            query=query,
            agent_name=agent_name,
            as_of_date=as_of_date,
            limit=5,
        )
        facts = self.recall_semantic(
            ticker,
            query=query,
            as_of_date=as_of_date,
            limit=6,
        )

        if not episodes and not facts:
            return ("", [])

        ticker_u = str(ticker or "").strip().upper()
        lines: list[str] = [f"## AGENT MEMORY — {ticker_u}"]
        if as_of_date:
            lines[0] += f" (as of {str(as_of_date)[:10]})"
        lines.append("")

        records: list[dict[str, Any]] = []

        if episodes:
            lines.append("### Prior Theses & Outcomes (Episodic Memory)")
            for rank, ep in enumerate(episodes, start=1):
                date_label = ep.created_at[:10] if ep.created_at else "undated"
                outcome_str = ""
                if ep.outcome_change_pct is not None:
                    verdict = (
                        "CORRECT" if ep.outcome_correct is True
                        else "INCORRECT" if ep.outcome_correct is False
                        else "SETTLED"
                    )
                    outcome_str = f" | Outcome: {ep.outcome_change_pct:+.1f}% ({verdict})"

                lines.append(
                    f"- **[{date_label} · {ep.agent_name}]** {ep.signal} "
                    f"(Conviction {ep.conviction}/5){outcome_str}"
                )
                lines.append(f"  - Thesis: {ep.thesis}")
                if ep.catalyst:
                    lines.append(f"  - Catalyst: {ep.catalyst}")
                if ep.invalidation:
                    lines.append(f"  - Invalidation: {ep.invalidation}")
                if ep.lesson:
                    lines.append(f"  - Lesson: {ep.lesson}")

                quote_parts = [ep.thesis]
                if outcome_str:
                    quote_parts.append(outcome_str.lstrip(" |"))
                if ep.lesson:
                    quote_parts.append(f"Lesson: {ep.lesson}")
                quote = " ".join(quote_parts).strip()[:220]

                full_text = " ".join(
                    p for p in (
                        f"Signal: {ep.signal} ({ep.conviction}/5).",
                        f"Thesis: {ep.thesis}",
                        f"Catalyst: {ep.catalyst}" if ep.catalyst else "",
                        f"Invalidation: {ep.invalidation}" if ep.invalidation else "",
                        outcome_str.lstrip(" |") if outcome_str else "",
                        f"Lesson: {ep.lesson}" if ep.lesson else "",
                    ) if p
                )

                score = round(max(0.35, 0.90 - 0.08 * (rank - 1)), 4)
                records.append({
                    "doc_id": f"episodic:{ep.memory_id}",
                    "memory_id": ep.memory_id,
                    "source_type": "episodic_memory",
                    "retrieval_method": "episodic_memory",
                    "ticker": ep.ticker,
                    "agent_name": ep.agent_name,
                    "title": f"{ep.ticker} {ep.agent_name} ({date_label}): {ep.signal} ({ep.conviction}/5)",
                    "url": "",
                    "domain": "agent_memory",
                    "section_path": f"Episodic Memory > {ep.agent_name}",
                    "page_number": None,
                    "quote": quote,
                    "text": full_text,
                    "published": date_label if date_label != "undated" else "",
                    "score": score,
                    "signal": ep.signal,
                    "conviction": ep.conviction,
                    "outcome_change_pct": ep.outcome_change_pct,
                    "outcome_correct": ep.outcome_correct,
                    "lesson": ep.lesson,
                    "source_refs": list(ep.source_refs),
                })
            lines.append("")

        if facts:
            lines.append("### Durable Ticker Knowledge (Semantic Memory)")
            for fact in facts:
                pub_label = (fact.updated_at or fact.created_at)[:10]
                date_suffix = f", {pub_label}" if pub_label else ""
                lines.append(
                    f"- **[{fact.category}]** {fact.fact} "
                    f"*(source: {fact.source or 'internal'}{date_suffix}, "
                    f"confidence: {fact.confidence:.0%})*"
                )
                records.append({
                    "doc_id": f"semantic:{fact.fact_id}",
                    "fact_id": fact.fact_id,
                    "source_type": "semantic_memory",
                    "retrieval_method": "semantic_memory",
                    "ticker": fact.ticker,
                    "category": fact.category,
                    "title": f"{fact.ticker} [{fact.category}] ({fact.source or 'internal'})",
                    "url": "",
                    "domain": "agent_memory",
                    "section_path": f"Semantic Memory > {fact.category}",
                    "page_number": None,
                    "quote": fact.fact[:220],
                    "text": fact.fact,
                    "published": pub_label,
                    "score": round(float(fact.confidence), 4),
                    "confidence": fact.confidence,
                    "source": fact.source,
                })
            lines.append("")

        return ("\n".join(lines).strip(), records)

    # ── Diagnostics / Stats ────────────────────────────────────

    def stats(self) -> dict[str, Any]:
        """Return summary statistics for the memory store."""
        with self._lock:
            episodes = list(self._episodes.values())
            facts = list(self._facts.values())

        resolved = sum(1 for e in episodes if e.outcome_change_pct is not None)
        tickers = sorted({e.ticker for e in episodes if e.ticker} | {f.ticker for f in facts if f.ticker})
        by_cat: dict[str, int] = {}
        for f in facts:
            by_cat[f.category] = by_cat.get(f.category, 0) + 1

        return {
            "total_episodes": len(episodes),
            "resolved_episodes": resolved,
            "unresolved_episodes": len(episodes) - resolved,
            "total_facts": len(facts),
            "tickers": tickers,
            "facts_by_category": by_cat,
            "persistent": self.path is not None,
            "path": str(self.path) if self.path is not None else None,
        }


__all__ = [
    "VALID_SEMANTIC_CATEGORIES",
    "DEFAULT_SETTLEMENT_DAYS",
    "PIT_SETTLEMENT_BUFFER_DAYS",
    "EpisodicMemory",
    "SemanticFact",
    "AgentMemoryStore",
]
